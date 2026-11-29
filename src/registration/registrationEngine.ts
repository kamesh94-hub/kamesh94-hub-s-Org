/**
 * CampusFlow AI - Student Event Registration Engine
 *
 * Implements authoritative server-side validation for:
 * 1. Approved / open event status enforcement
 * 2. Strict capacity limit enforcement
 * 3. Duplicate registration prevention across studentId, email, and uid
 * 4. Concurrency lock management for simultaneous registration attempts
 * 5. Cancellation rules (pre-event, pre-check-in ownership checks)
 * 6. Attendance verification auditing
 */

export interface RegistrationStudent {
  uid?: string;
  name: string;
  studentId: string;
  email: string;
  department: string;
}

export interface RegistrationEvent {
  id: string;
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  venueId?: string;
  venueName?: string;
  status: string;
  maxCapacity: number;
  registeredCount: number;
  registrationOpen?: boolean;
  allowCancellation?: boolean;
}

export interface ExistingRegistration {
  id: string;
  eventId: string;
  studentId: string;
  studentEmail: string;
  studentUid?: string;
  studentName: string;
  checkedIn: boolean;
  checkedInAt?: string | null;
  registeredAt: string;
}

export interface RegistrationValidationResult {
  allowed: boolean;
  errorCode?: 'EVENT_NOT_OPEN' | 'CAPACITY_REACHED' | 'DUPLICATE_REGISTRATION' | 'INVALID_INPUT' | 'EVENT_EXPIRED';
  errorMessage?: string;
  availableSeats?: number;
}

export interface CancellationValidationResult {
  allowed: boolean;
  errorCode?: 'NOT_FOUND' | 'UNAUTHORIZED' | 'ALREADY_CHECKED_IN' | 'EVENT_PAST' | 'CANCELLATION_DISALLOWED';
  errorMessage?: string;
}

/**
 * Validates whether a student can register for an event
 */
export function validateEventRegistration(
  event: RegistrationEvent,
  student: RegistrationStudent,
  existingEventRegistrations: ExistingRegistration[]
): RegistrationValidationResult {
  // 1. Input sanitization
  if (!student.name?.trim() || !student.studentId?.trim() || !student.email?.trim()) {
    return {
      allowed: false,
      errorCode: 'INVALID_INPUT',
      errorMessage: 'Student full name, roll number/student ID, and email are required.'
    };
  }

  // 2. Event status check
  if (event.status !== 'approved' || event.registrationOpen === false) {
    return {
      allowed: false,
      errorCode: 'EVENT_NOT_OPEN',
      errorMessage: `Event "${event.title}" is currently "${event.status}" and not open for student registration.`
    };
  }

  // 3. Duplicate prevention
  const normStudentId = student.studentId.trim().toLowerCase();
  const normEmail = student.email.trim().toLowerCase();
  const studentUid = student.uid?.trim();

  const isDuplicate = existingEventRegistrations.some(reg => {
    if (reg.eventId !== event.id) return false;
    const sameId = reg.studentId?.trim().toLowerCase() === normStudentId;
    const sameEmail = reg.studentEmail?.trim().toLowerCase() === normEmail;
    const sameUid = studentUid && reg.studentUid && reg.studentUid.trim() === studentUid;
    return sameId || sameEmail || sameUid;
  });

  if (isDuplicate) {
    return {
      allowed: false,
      errorCode: 'DUPLICATE_REGISTRATION',
      errorMessage: `Student (${student.name} - ${student.studentId}) is already registered for "${event.title}".`
    };
  }

  // 4. Capacity limit enforcement
  const currentCount = Math.max(Number(event.registeredCount) || 0, existingEventRegistrations.length);
  const maxCapacity = Number(event.maxCapacity) || 0;

  if (currentCount >= maxCapacity) {
    return {
      allowed: false,
      errorCode: 'CAPACITY_REACHED',
      errorMessage: `Registration closed: Event has reached its maximum allocated capacity of ${maxCapacity} attendees.`,
      availableSeats: 0
    };
  }

  return {
    allowed: true,
    availableSeats: Math.max(0, maxCapacity - currentCount)
  };
}

/**
 * Validates whether a registration can be cancelled according to event rules
 */
export function validateRegistrationCancellation(
  registration: ExistingRegistration | null | undefined,
  requestingUser: { uid?: string; email?: string; studentId?: string; role?: string },
  event?: RegistrationEvent | null,
  referenceDate?: string
): CancellationValidationResult {
  if (!registration) {
    return {
      allowed: false,
      errorCode: 'NOT_FOUND',
      errorMessage: 'Registration pass record was not found.'
    };
  }

  // Ownership / authorization verification
  const isOwner = (
    (requestingUser.uid && registration.studentUid && requestingUser.uid === registration.studentUid) ||
    (requestingUser.email && registration.studentEmail?.toLowerCase() === requestingUser.email.toLowerCase()) ||
    (requestingUser.studentId && registration.studentId?.toLowerCase() === requestingUser.studentId.toLowerCase())
  );

  const isPrivilegedStaff = requestingUser.role === 'admin' || requestingUser.role === 'faculty';

  if (!isOwner && !isPrivilegedStaff) {
    return {
      allowed: false,
      errorCode: 'UNAUTHORIZED',
      errorMessage: 'Permission denied: Students are not permitted to modify or cancel registrations belonging to other students.'
    };
  }

  // Event policy rule: Check if event explicitly disallows cancellation
  if (event?.allowCancellation === false && !isPrivilegedStaff) {
    return {
      allowed: false,
      errorCode: 'CANCELLATION_DISALLOWED',
      errorMessage: 'Event rules do not permit student self-cancellation for this event.'
    };
  }

  // Check-in restriction: Once attendee has checked into venue, pass cannot be cancelled
  if (registration.checkedIn) {
    return {
      allowed: false,
      errorCode: 'ALREADY_CHECKED_IN',
      errorMessage: 'Cannot cancel registration: Attendee has already checked in at the event venue.'
    };
  }

  // Event timing rule: Cannot cancel if event date has already passed
  if (event?.date) {
    const today = referenceDate || new Date().toISOString().slice(0, 10);
    if (event.date < today) {
      return {
        allowed: false,
        errorCode: 'EVENT_PAST',
        errorMessage: 'Cannot cancel registration for an event that has already concluded.'
      };
    }
  }

  return {
    allowed: true
  };
}

/**
 * In-Memory Mutex Lock Manager for Event Registrations
 * Guarantees that concurrent requests for the same event execute sequentially,
 * preventing race conditions on capacity counters and duplicate registrations.
 */
class RegistrationLockManager {
  private activeLocks = new Map<string, Promise<void>>();

  async acquireLock<T>(eventId: string, callback: () => Promise<T>): Promise<T> {
    while (this.activeLocks.has(eventId)) {
      await this.activeLocks.get(eventId);
    }

    let releaseLock: () => void = () => {};
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    this.activeLocks.set(eventId, lockPromise);

    try {
      return await callback();
    } finally {
      this.activeLocks.delete(eventId);
      releaseLock();
    }
  }
}

export const registrationLockManager = new RegistrationLockManager();
