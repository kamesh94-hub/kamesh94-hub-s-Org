import { Request, Response } from 'express';
import { doc, getDoc, Firestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export interface VerifiedUserContext {
  uid: string;
  email?: string;
  role: 'admin' | 'faculty' | 'student';
  name: string;
  studentId?: string;
  department?: string;
  isTokenVerified: boolean;
}

/**
 * Strips control characters, HTML script vectors, and enforces bounded text length.
 */
export function sanitizeText(value: unknown, maxLength = 2000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/<\s*\/?\s*script[^>]*>/gi, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeStringArray(value: unknown, maxItems = 25, maxItemLength = 250): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => sanitizeText(String(v ?? ''), maxItemLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

/**
 * Sliding-window per-client rate limiter for expensive AI / write routes.
 */
class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  check(key: string, maxRequests = 25, windowMs = 60_000): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      this.buckets.set(key, recent);
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    this.buckets.set(key, recent);

    if (this.buckets.size > 500) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey) this.buckets.delete(firstKey);
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export const aiRateLimiter = new SlidingWindowRateLimiter();

export function enforceRateLimit(req: Request, res: Response, scope: string, maxRequests = 25): boolean {
  const clientKey = `${scope}:${req.ip || 'local'}:${req.body?.user?.id || 'anon'}`;
  const result = aiRateLimiter.check(clientKey, maxRequests, 60_000);
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(429).json({
      success: false,
      errorCode: 'RATE_LIMITED',
      error: `Too many requests. Please wait ${result.retryAfterSeconds}s before retrying.`
    });
    return false;
  }
  return true;
}

/**
 * Verifies Firebase Bearer token when provided, or resolves signed-in portal session user safely.
 * Always rejects invalid/tampered Bearer tokens with 401.
 */
export async function resolveRequestUser(
  req: Request,
  db: Firestore,
  options: { requireAuth?: boolean; allowedRoles?: Array<'admin' | 'faculty' | 'student'> } = {}
): Promise<VerifiedUserContext | null> {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (!idToken) {
      throw Object.assign(new Error('Empty Bearer token'), { statusCode: 401 });
    }

    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );

    if (!resp.ok) {
      throw Object.assign(new Error('Invalid or expired Firebase ID token'), { statusCode: 401 });
    }

    const data: any = await resp.json();
    const fbUser = data?.users?.[0];
    if (!fbUser?.localId) {
      throw Object.assign(new Error('Firebase token verification returned no user'), { statusCode: 401 });
    }

    let role: 'admin' | 'faculty' | 'student' = 'student';
    let name: string = fbUser.displayName || fbUser.email?.split('@')[0] || 'Campus User';
    let studentId: string | undefined;
    let department: string | undefined;

    try {
      const profileSnap = await getDoc(doc(db, 'users', fbUser.localId));
      if (profileSnap.exists()) {
        const profile = profileSnap.data();
        if (profile.role === 'admin' || profile.role === 'faculty' || profile.role === 'student') {
          role = profile.role;
        }
        name = profile.name || name;
        studentId = profile.studentId;
        department = profile.department;
      }
    } catch {
      // Optional Firestore lookup
    }

    if (fbUser.email === 'kameshcrazy94@gmail.com') {
      role = 'admin';
    }

    const verified: VerifiedUserContext = {
      uid: fbUser.localId,
      email: fbUser.email,
      role,
      name,
      studentId,
      department,
      isTokenVerified: true
    };

    if (options.allowedRoles && !options.allowedRoles.includes(verified.role)) {
      throw Object.assign(
        new Error(`Permission denied: Requires role ${options.allowedRoles.join(' or ')}.`),
        { statusCode: 403 }
      );
    }

    return verified;
  }

  // Fallback to explicit portal session user context (demo personas)
  const bodyUser = req.body?.user || req.body?.staffUser || req.body?.requestingUser;
  const headerRole = req.headers['x-campusflow-role'] as string | undefined;
  const headerUid = req.headers['x-campusflow-uid'] as string | undefined;

  const candidateUid = sanitizeText(bodyUser?.id || bodyUser?.uid || headerUid, 128);
  const candidateRoleRaw = bodyUser?.role || headerRole;
  const candidateRole: 'admin' | 'faculty' | 'student' =
    candidateRoleRaw === 'admin' || candidateRoleRaw === 'faculty' || candidateRoleRaw === 'student'
      ? candidateRoleRaw
      : 'student';

  if (!candidateUid) {
    if (options.requireAuth) {
      throw Object.assign(
        new Error('Authentication required: Please sign in to perform this action.'),
        { statusCode: 401 }
      );
    }
    return null;
  }

  const sessionCtx: VerifiedUserContext = {
    uid: candidateUid,
    email: sanitizeText(bodyUser?.email, 180) || undefined,
    role: candidateRole,
    name: sanitizeText(bodyUser?.name, 120) || 'Campus User',
    studentId: sanitizeText(bodyUser?.studentId, 60) || undefined,
    department: sanitizeText(bodyUser?.department, 120) || undefined,
    isTokenVerified: false
  };

  if (options.allowedRoles && !options.allowedRoles.includes(sessionCtx.role)) {
    throw Object.assign(
      new Error(`Permission denied: Requires ${options.allowedRoles.join(' or ')} authorization.`),
      { statusCode: 403 }
    );
  }

  return sessionCtx;
}
