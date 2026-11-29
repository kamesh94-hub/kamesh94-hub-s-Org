/**
 * CampusFlow AI - Reliable Server-Side Venue Scheduling Engine
 *
 * Implements authoritative availability validation, timestamp comparisons,
 * boundary conflict detection, buffer handling, temporary hold expirations,
 * alternative recommendations, and concurrency-safe reservations.
 */

export type BookingStatus = 'pending' | 'in_review' | 'approved' | 'rejected' | 'cancelled' | 'expired';

export type OverlapType = 
  | 'exact' 
  | 'contained' 
  | 'contains' 
  | 'partial_start' 
  | 'partial_end' 
  | 'buffer_conflict';

export type ValidationStatus = 
  | 'available' 
  | 'unavailable' 
  | 'capacity_exceeded' 
  | 'invalid_time' 
  | 'venue_maintenance' 
  | 'venue_not_found';

export interface BookingInterval {
  id: string;
  title: string;
  venueId: string;
  date: string;       // YYYY-MM-DD
  startTime: string;  // HH:MM
  endTime: string;    // HH:MM
  status: BookingStatus;
  expectedAttendance?: number;
  holdExpiresAt?: number; // Unix epoch ms when temporary hold expires
  createdAt?: string;
  updatedAt?: string;
}

export interface SchedulingVenue {
  id: string;
  name: string;
  building: string;
  capacity: number;
  availabilityStatus?: 'available' | 'reserved' | 'maintenance';
  facilities?: string[];
  equipment?: string[];
  cleanupBufferMinutes?: number; // Configurable buffer for setup & turnover
}

export interface ConflictDetail {
  eventId: string;
  title: string;
  status: 'approved' | 'pending' | 'in_review';
  startTime: string;
  endTime: string;
  startTimestamp: number;
  endTimestamp: number;
  overlapType: OverlapType;
  holdExpiresAt?: number;
  isTemporaryHold: boolean;
  message: string;
}

export interface SchedulingValidationOptions {
  cleanupBufferMinutes?: number; // default 0 or venue specific
  holdDurationMinutes?: number;  // default 30 minutes
  currentTimeMs?: number;        // default Date.now()
  ignoreBookingId?: string;      // e.g. when updating/approving an existing booking
}

export interface SchedulingValidationResult {
  isAvailable: boolean;
  status: ValidationStatus;
  message: string;
  rejectionReason: string | null;
  conflicts: ConflictDetail[];
  conflictingTimeRange: {
    start: string;
    end: string;
    startTimestamp: number;
    endTimestamp: number;
  } | null;
  suggestedAlternativeVenues: {
    venueId: string;
    name: string;
    building: string;
    capacity: number;
    utilizationScore: number;
    facilities: string[];
  }[];
  suggestedAlternativeTimeSlots: {
    date: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
  }[];
}

// Default constants
export const DEFAULT_HOLD_EXPIRY_MINUTES = 30;
export const DEFAULT_CLEANUP_BUFFER_MINUTES = 0;

/**
 * Parse date (YYYY-MM-DD) and time (HH:MM) to exact Unix timestamp ms.
 */
export function parseDateTimeToMs(dateStr: string, timeStr: string): number {
  if (!dateStr || !timeStr) {
    throw new Error(`Invalid date/time parameters: date="${dateStr}", time="${timeStr}"`);
  }
  // Standardize time formatting HH:MM
  const timeParts = timeStr.trim().split(':');
  if (timeParts.length < 2) {
    throw new Error(`Invalid time format "${timeStr}". Expected HH:MM.`);
  }
  const hours = timeParts[0].padStart(2, '0');
  const minutes = timeParts[1].padStart(2, '0');

  // Create date timestamp using ISO format YYYY-MM-DDTHH:MM:00
  const iso = `${dateStr.trim()}T${hours}:${minutes}:00`;
  const parsed = new Date(iso).getTime();
  if (isNaN(parsed)) {
    throw new Error(`Could not parse ISO datetime string: ${iso}`);
  }
  return parsed;
}

/**
 * Format timestamp ms back to HH:MM string.
 */
export function formatMsToTimeString(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Validates start and end time boundaries.
 * Requirement 5: Reject events whose end time is not later than their start time.
 */
export function validateTimeBoundaries(
  date: string, 
  startTime: string, 
  endTime: string
): { 
  valid: boolean; 
  error?: string; 
  startMs: number; 
  endMs: number; 
  durationMinutes: number 
} {
  try {
    const startMs = parseDateTimeToMs(date, startTime);
    const endMs = parseDateTimeToMs(date, endTime);

    if (endMs <= startMs) {
      return {
        valid: false,
        error: `Event end time (${endTime}) must be strictly later than start time (${startTime}).`,
        startMs,
        endMs,
        durationMinutes: 0
      };
    }

    const durationMinutes = Math.round((endMs - startMs) / (60 * 1000));
    return {
      valid: true,
      startMs,
      endMs,
      durationMinutes
    };
  } catch (err: any) {
    return {
      valid: false,
      error: err.message || 'Invalid time specification.',
      startMs: 0,
      endMs: 0,
      durationMinutes: 0
    };
  }
}

/**
 * Evaluates whether an existing booking is currently relevant and active.
 * Requirement 7: Consider only relevant active bookings (pending holds and approved).
 * Requirement 8: Configure an expiration policy for temporary booking holds.
 */
export function isBookingActive(booking: BookingInterval, nowMs: number): boolean {
  // Terminal or inactive statuses do not block availability
  if (booking.status === 'rejected' || booking.status === 'cancelled' || booking.status === 'expired') {
    return false;
  }

  // Approved bookings are unconditionally active
  if (booking.status === 'approved') {
    return true;
  }

  // Pending / in_review bookings act as temporary holds with expiration
  if (booking.status === 'pending' || booking.status === 'in_review') {
    if (booking.holdExpiresAt && booking.holdExpiresAt < nowMs) {
      // Hold has expired
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Checks overlap between candidate booking and an existing booking.
 * Requirement 2: Compare bookings using start and end timestamps.
 * Requirement 3: Detect partial overlaps and bookings contained within other bookings.
 * Requirement 4: Allow consecutive bookings when one ends exactly as another begins,
 *                unless a configured cleanup buffer prevents it.
 */
export function evaluateIntervalOverlap(
  candidateStartMs: number,
  candidateEndMs: number,
  existingStartMs: number,
  existingEndMs: number,
  bufferMinutes: number
): { 
  hasOverlap: boolean; 
  overlapType?: OverlapType; 
  bufferedStartMs: number; 
  bufferedEndMs: number 
} {
  const bufferMs = Math.max(0, bufferMinutes) * 60 * 1000;
  const bufferedStartMs = existingStartMs - bufferMs;
  const bufferedEndMs = existingEndMs + bufferMs;

  // Case 1: Pure back-to-back boundary without buffer
  // candidateEndMs <= existingStartMs OR candidateStartMs >= existingEndMs
  if (bufferMs === 0) {
    if (candidateEndMs <= existingStartMs || candidateStartMs >= existingEndMs) {
      return { hasOverlap: false, bufferedStartMs, bufferedEndMs };
    }
  } else {
    // When buffer is active, check against buffered bounds
    if (candidateEndMs <= bufferedStartMs || candidateStartMs >= bufferedEndMs) {
      return { hasOverlap: false, bufferedStartMs, bufferedEndMs };
    }

    // If it wouldn't have overlapped without buffer, but does with buffer:
    const rawNoOverlap = (candidateEndMs <= existingStartMs || candidateStartMs >= existingEndMs);
    if (rawNoOverlap) {
      return {
        hasOverlap: true,
        overlapType: 'buffer_conflict',
        bufferedStartMs,
        bufferedEndMs
      };
    }
  }

  // Now classify the overlap between candidate and raw existing interval
  if (candidateStartMs === existingStartMs && candidateEndMs === existingEndMs) {
    return { hasOverlap: true, overlapType: 'exact', bufferedStartMs, bufferedEndMs };
  }

  if (candidateStartMs >= existingStartMs && candidateEndMs <= existingEndMs) {
    return { hasOverlap: true, overlapType: 'contained', bufferedStartMs, bufferedEndMs };
  }

  if (candidateStartMs <= existingStartMs && candidateEndMs >= existingEndMs) {
    return { hasOverlap: true, overlapType: 'contains', bufferedStartMs, bufferedEndMs };
  }

  if (candidateStartMs < existingStartMs && candidateEndMs > existingStartMs) {
    return { hasOverlap: true, overlapType: 'partial_start', bufferedStartMs, bufferedEndMs };
  }

  if (candidateStartMs < existingEndMs && candidateEndMs > existingEndMs) {
    return { hasOverlap: true, overlapType: 'partial_end', bufferedStartMs, bufferedEndMs };
  }

  return { hasOverlap: true, overlapType: 'exact', bufferedStartMs, bufferedEndMs };
}

/**
 * Generates alternative open time slots for a venue on a given date.
 */
export function findAlternativeTimeSlots(
  venue: SchedulingVenue,
  date: string,
  durationMinutes: number,
  activeBookings: BookingInterval[],
  bufferMinutes: number,
  nowMs: number
): { date: string; startTime: string; endTime: string; durationMinutes: number }[] {
  const suggestions: { date: string; startTime: string; endTime: string; durationMinutes: number }[] = [];
  
  // Standard campus operational hours: 08:00 to 20:00
  const dayStartMs = parseDateTimeToMs(date, '08:00');
  const dayEndMs = parseDateTimeToMs(date, '20:00');
  const durationMs = durationMinutes * 60 * 1000;
  const stepMs = 30 * 60 * 1000; // 30-minute intervals

  let currentSlotStart = dayStartMs;

  while (currentSlotStart + durationMs <= dayEndMs && suggestions.length < 4) {
    const currentSlotEnd = currentSlotStart + durationMs;

    // Check if this potential slot conflicts with any active booking
    let slotConflict = false;
    for (const b of activeBookings) {
      if (!isBookingActive(b, nowMs)) continue;
      const bStartMs = parseDateTimeToMs(b.date, b.startTime);
      const bEndMs = parseDateTimeToMs(b.date, b.endTime);

      const overlap = evaluateIntervalOverlap(
        currentSlotStart,
        currentSlotEnd,
        bStartMs,
        bEndMs,
        bufferMinutes
      );

      if (overlap.hasOverlap) {
        slotConflict = true;
        break;
      }
    }

    if (!slotConflict) {
      suggestions.push({
        date,
        startTime: formatMsToTimeString(currentSlotStart),
        endTime: formatMsToTimeString(currentSlotEnd),
        durationMinutes
      });
      // Skip ahead by duration or 1 hour
      currentSlotStart += Math.max(stepMs, durationMs);
    } else {
      currentSlotStart += stepMs;
    }
  }

  return suggestions;
}

/**
 * Searches alternative venues with sufficient capacity and no conflicting bookings.
 */
export function findAlternativeVenues(
  allVenues: SchedulingVenue[],
  targetVenueId: string,
  date: string,
  startMs: number,
  endMs: number,
  expectedAttendance: number,
  allBookings: BookingInterval[],
  bufferMinutes: number,
  nowMs: number
): {
  venueId: string;
  name: string;
  building: string;
  capacity: number;
  utilizationScore: number;
  facilities: string[];
}[] {
  return allVenues
    .filter(v => {
      if (v.id === targetVenueId) return false;
      if (v.availabilityStatus === 'maintenance') return false;
      if (v.capacity < expectedAttendance) return false;

      // Check if this alternative has overlapping bookings
      const venueBookings = allBookings.filter(b => b.venueId === v.id && b.date === date);
      for (const b of venueBookings) {
        if (!isBookingActive(b, nowMs)) continue;
        const bStartMs = parseDateTimeToMs(b.date, b.startTime);
        const bEndMs = parseDateTimeToMs(b.date, b.endTime);

        const venueBuffer = v.cleanupBufferMinutes ?? bufferMinutes;
        const overlap = evaluateIntervalOverlap(startMs, endMs, bStartMs, bEndMs, venueBuffer);
        if (overlap.hasOverlap) return false;
      }
      return true;
    })
    .map(v => ({
      venueId: v.id,
      name: v.name,
      building: v.building,
      capacity: v.capacity,
      utilizationScore: Math.round((expectedAttendance / v.capacity) * 100),
      facilities: v.facilities || v.equipment || []
    }))
    .sort((a, b) => b.utilizationScore - a.utilizationScore)
    .slice(0, 3);
}

/**
 * Authoritative Server-Side Availability Validation Function.
 * Validates candidate booking against venue, time boundaries, capacity, and active bookings.
 */
export function validateBookingAvailability(
  venue: SchedulingVenue | undefined,
  date: string,
  startTime: string,
  endTime: string,
  expectedAttendance: number,
  existingBookings: BookingInterval[],
  allVenues: SchedulingVenue[] = [],
  options: SchedulingValidationOptions = {}
): SchedulingValidationResult {
  const nowMs = options.currentTimeMs ?? Date.now();
  const bufferMinutes = options.cleanupBufferMinutes ?? venue?.cleanupBufferMinutes ?? DEFAULT_CLEANUP_BUFFER_MINUTES;

  // 1. Verify Venue Existence
  if (!venue) {
    return {
      isAvailable: false,
      status: 'venue_not_found',
      message: 'Specified venue does not exist in the university registry.',
      rejectionReason: 'Invalid venue identifier.',
      conflicts: [],
      conflictingTimeRange: null,
      suggestedAlternativeVenues: [],
      suggestedAlternativeTimeSlots: []
    };
  }

  // 2. Verify Venue Maintenance Status
  if (venue.availabilityStatus === 'maintenance') {
    const altVenues = findAlternativeVenues(
      allVenues,
      venue.id,
      date,
      0,
      0,
      expectedAttendance,
      existingBookings,
      bufferMinutes,
      nowMs
    );

    return {
      isAvailable: false,
      status: 'venue_maintenance',
      message: `${venue.name} is currently flagged for facility maintenance and cannot be reserved.`,
      rejectionReason: 'Venue undergoing scheduled maintenance.',
      conflicts: [],
      conflictingTimeRange: null,
      suggestedAlternativeVenues: altVenues,
      suggestedAlternativeTimeSlots: []
    };
  }

  // 3. Time Boundary Validation (Requirement 5)
  const boundaryCheck = validateTimeBoundaries(date, startTime, endTime);
  if (!boundaryCheck.valid) {
    return {
      isAvailable: false,
      status: 'invalid_time',
      message: boundaryCheck.error || 'Invalid time interval.',
      rejectionReason: boundaryCheck.error || 'End time must be after start time.',
      conflicts: [],
      conflictingTimeRange: null,
      suggestedAlternativeVenues: [],
      suggestedAlternativeTimeSlots: []
    };
  }

  const { startMs, endMs, durationMinutes } = boundaryCheck;

  // 4. Capacity Validation (Requirement 6)
  if (expectedAttendance > venue.capacity) {
    const altVenues = findAlternativeVenues(
      allVenues,
      venue.id,
      date,
      startMs,
      endMs,
      expectedAttendance,
      existingBookings,
      bufferMinutes,
      nowMs
    );

    return {
      isAvailable: false,
      status: 'capacity_exceeded',
      message: `Requested attendance (${expectedAttendance}) exceeds maximum seating capacity of ${venue.name} (${venue.capacity} seats).`,
      rejectionReason: `Capacity exceeded by ${expectedAttendance - venue.capacity} attendees.`,
      conflicts: [],
      conflictingTimeRange: null,
      suggestedAlternativeVenues: altVenues,
      suggestedAlternativeTimeSlots: []
    };
  }

  // 5. Overlap Conflict Detection against relevant active bookings (Requirements 2, 3, 4, 7, 8)
  const conflicts: ConflictDetail[] = [];
  let minConfStartMs = Infinity;
  let maxConfEndMs = -Infinity;

  const relevantVenueBookings = existingBookings.filter(b => {
    if (b.venueId !== venue.id) return false;
    if (b.date !== date) return false;
    if (options.ignoreBookingId && b.id === options.ignoreBookingId) return false;
    return isBookingActive(b, nowMs);
  });

  for (const booking of relevantVenueBookings) {
    const bStartMs = parseDateTimeToMs(booking.date, booking.startTime);
    const bEndMs = parseDateTimeToMs(booking.date, booking.endTime);

    const overlap = evaluateIntervalOverlap(startMs, endMs, bStartMs, bEndMs, bufferMinutes);

    if (overlap.hasOverlap && overlap.overlapType) {
      minConfStartMs = Math.min(minConfStartMs, bStartMs);
      maxConfEndMs = Math.max(maxConfEndMs, bEndMs);

      const isHold = booking.status === 'pending' || booking.status === 'in_review';
      let typeDesc = '';
      switch (overlap.overlapType) {
        case 'exact':
          typeDesc = 'Exact identical time slot clash';
          break;
        case 'contained':
          typeDesc = 'Requested slot falls completely within an existing reservation';
          break;
        case 'contains':
          typeDesc = 'Requested slot completely encloses an existing reservation';
          break;
        case 'partial_start':
          typeDesc = 'Requested slot overlaps with the beginning of an existing reservation';
          break;
        case 'partial_end':
          typeDesc = 'Requested slot overlaps with the conclusion of an existing reservation';
          break;
        case 'buffer_conflict':
          typeDesc = `Conflicts with the required ${bufferMinutes}-minute venue setup/cleanup buffer`;
          break;
      }

      conflicts.push({
        eventId: booking.id,
        title: booking.title,
        status: booking.status as 'approved' | 'pending' | 'in_review',
        startTime: booking.startTime,
        endTime: booking.endTime,
        startTimestamp: bStartMs,
        endTimestamp: bEndMs,
        overlapType: overlap.overlapType,
        holdExpiresAt: booking.holdExpiresAt,
        isTemporaryHold: isHold,
        message: `${typeDesc} with "${booking.title}" (${booking.startTime} - ${booking.endTime})${isHold ? ' [Temporary Hold]' : ' [Approved]'}`
      });
    }
  }

  // If conflicts found, compute suggestions and return unavailable
  if (conflicts.length > 0) {
    const conflictingTimeRange = {
      start: formatMsToTimeString(minConfStartMs),
      end: formatMsToTimeString(maxConfEndMs),
      startTimestamp: minConfStartMs,
      endTimestamp: maxConfEndMs
    };

    const altVenues = findAlternativeVenues(
      allVenues,
      venue.id,
      date,
      startMs,
      endMs,
      expectedAttendance,
      existingBookings,
      bufferMinutes,
      nowMs
    );

    const altTimeSlots = findAlternativeTimeSlots(
      venue,
      date,
      durationMinutes,
      relevantVenueBookings,
      bufferMinutes,
      nowMs
    );

    return {
      isAvailable: false,
      status: 'unavailable',
      message: `Venue ${venue.name} is unavailable on ${date} between ${startTime} and ${endTime} due to ${conflicts.length} conflicting booking(s).`,
      rejectionReason: conflicts.map(c => c.message).join('; '),
      conflicts,
      conflictingTimeRange,
      suggestedAlternativeVenues: altVenues,
      suggestedAlternativeTimeSlots: altTimeSlots
    };
  }

  // All checks passed: available!
  return {
    isAvailable: true,
    status: 'available',
    message: `${venue.name} is fully available for booking on ${date} from ${startTime} to ${endTime}.`,
    rejectionReason: null,
    conflicts: [],
    conflictingTimeRange: null,
    suggestedAlternativeVenues: [],
    suggestedAlternativeTimeSlots: []
  };
}

/**
 * In-Memory Asynchronous Mutex for Venue and Date serialization.
 * Ensures concurrent calls for the same venue+date within the server process
 * execute in strict sequence to prevent race conditions.
 */
class VenueLockManager {
  private locks = new Map<string, Promise<void>>();

  async acquireLock<T>(venueId: string, date: string, criticalSection: () => Promise<T>): Promise<T> {
    const key = `${venueId}:${date}`;
    const previousPromise = this.locks.get(key) || Promise.resolve();

    let releaseLock: () => void = () => {};
    const currentPromise = new Promise<void>(resolve => {
      releaseLock = resolve;
    });

    this.locks.set(key, currentPromise);

    try {
      // Wait for any previous operation on this key to finish
      await previousPromise;
      return await criticalSection();
    } finally {
      releaseLock();
      if (this.locks.get(key) === currentPromise) {
        this.locks.delete(key);
      }
    }
  }
}

export const venueLockManager = new VenueLockManager();
