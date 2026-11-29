import {
  evaluateIntervalOverlap,
  parseDateTimeToMs,
  validateTimeBoundaries,
  BookingInterval,
  isBookingActive
} from './schedulingEngine';
import { ScheduleSession, ScheduleConflictIssue } from '../types';

export interface ScheduleValidationReport {
  valid: boolean;
  conflictFreeVerified: boolean;
  issues: ScheduleConflictIssue[];
  errors: string[];
  totalActivityMinutes: number;
  totalBreakMinutes: number;
}

/**
 * Normalizes a time string into strict HH:MM 24h format.
 */
export function normalizeTimeHHMM(timeStr: string): string {
  const cleaned = String(timeStr || '').trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid time format "${timeStr}". Expected HH:MM.`);
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Out-of-range time "${timeStr}".`);
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Validates an AI-generated or organizer-edited multi-session event schedule:
 * 1. Every session has valid startTime < endTime.
 * 2. Every session falls within the outer [eventStartTime, eventEndTime] window (if provided).
 * 3. No two sessions in the SAME venue overlap (consecutive back-to-back sessions ARE allowed).
 * 4. Optional check against active Firestore bookings for any matching venueId on that date.
 */
export function validateEventScheduleSessions(
  date: string,
  eventStartTime: string,
  eventEndTime: string,
  rawSessions: ScheduleSession[],
  existingBookings: BookingInterval[] = [],
  ignoreEventId?: string
): ScheduleValidationReport {
  const issues: ScheduleConflictIssue[] = [];
  const errors: string[] = [];

  if (!Array.isArray(rawSessions) || rawSessions.length === 0) {
    return {
      valid: false,
      conflictFreeVerified: false,
      issues: [],
      errors: ['Schedule must include at least one session.'],
      totalActivityMinutes: 0,
      totalBreakMinutes: 0
    };
  }

  const eventBounds = validateTimeBoundaries(date, eventStartTime, eventEndTime);
  if (!eventBounds.valid) {
    return {
      valid: false,
      conflictFreeVerified: false,
      issues: [],
      errors: [eventBounds.error || 'Invalid overall event window.'],
      totalActivityMinutes: 0,
      totalBreakMinutes: 0
    };
  }

  const parsedSessions: Array<{
    index: number;
    session: ScheduleSession;
    startMs: number;
    endMs: number;
    durationMinutes: number;
    venueKey: string;
  }> = [];

  let totalActivityMinutes = 0;
  let totalBreakMinutes = 0;

  for (let i = 0; i < rawSessions.length; i++) {
    const s = rawSessions[i];
    if (!s.activityName?.trim() || !s.venue?.trim() || !s.responsibleCoordinator?.trim()) {
      errors.push(`Session #${i + 1} is missing activityName, venue, or responsibleCoordinator.`);
      continue;
    }

    const bounds = validateTimeBoundaries(date, s.startTime, s.endTime);
    if (!bounds.valid) {
      errors.push(`Session "${s.activityName}": ${bounds.error}`);
      continue;
    }

    if (bounds.startMs < eventBounds.startMs || bounds.endMs > eventBounds.endMs) {
      errors.push(
        `Session "${s.activityName}" (${s.startTime}-${s.endTime}) falls outside event window (${eventStartTime}-${eventEndTime}).`
      );
    }

    if (s.sessionType === 'break') {
      totalBreakMinutes += bounds.durationMinutes;
    } else {
      totalActivityMinutes += bounds.durationMinutes;
    }

    parsedSessions.push({
      index: i,
      session: s,
      startMs: bounds.startMs,
      endMs: bounds.endMs,
      durationMinutes: bounds.durationMinutes,
      venueKey: (s.venueId || s.venue).trim().toLowerCase()
    });
  }

  // Pairwise overlap detection for sessions sharing the same venue
  for (let i = 0; i < parsedSessions.length; i++) {
    for (let j = i + 1; j < parsedSessions.length; j++) {
      const a = parsedSessions[i];
      const b = parsedSessions[j];

      if (a.venueKey !== b.venueKey) continue;

      const overlap = evaluateIntervalOverlap(a.startMs, a.endMs, b.startMs, b.endMs, 0);
      if (overlap.hasOverlap) {
        const reason = `Venue "${a.session.venue}" has overlapping sessions: "${a.session.activityName}" (${a.session.startTime}-${a.session.endTime}) and "${b.session.activityName}" (${b.session.startTime}-${b.session.endTime}).`;
        issues.push({
          sessionIndexA: a.index,
          sessionIndexB: b.index,
          venue: a.session.venue,
          timeRange: `${a.session.startTime}-${a.session.endTime} vs ${b.session.startTime}-${b.session.endTime}`,
          reason
        });
        errors.push(reason);
      }
    }
  }

  // Cross-check against active Firestore venue bookings (if venueId matches)
  const nowMs = Date.now();
  for (const ps of parsedSessions) {
    if (!ps.session.venueId) continue;
    const venueBookings = existingBookings.filter(
      b => b.venueId === ps.session.venueId && b.date === date && b.id !== ignoreEventId && isBookingActive(b, nowMs)
    );
    for (const bk of venueBookings) {
      try {
        const bStartMs = parseDateTimeToMs(bk.date, bk.startTime);
        const bEndMs = parseDateTimeToMs(bk.date, bk.endTime);
        const overlap = evaluateIntervalOverlap(ps.startMs, ps.endMs, bStartMs, bEndMs, 0);
        if (overlap.hasOverlap) {
          const reason = `Session "${ps.session.activityName}" in ${ps.session.venue} conflicts with active campus booking "${bk.title}" (${bk.startTime}-${bk.endTime}).`;
          issues.push({
            sessionIndexA: ps.index,
            venue: ps.session.venue,
            timeRange: `${bk.startTime}-${bk.endTime}`,
            reason
          });
          errors.push(reason);
        }
      } catch {
        // Ignore unparseable legacy bookings
      }
    }
  }

  return {
    valid: errors.length === 0 && issues.length === 0,
    conflictFreeVerified: issues.length === 0 && errors.length === 0,
    issues,
    errors,
    totalActivityMinutes,
    totalBreakMinutes
  };
}
