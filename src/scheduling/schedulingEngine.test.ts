/**
 * CampusFlow AI - Comprehensive Test Suite for Venue Scheduling Engine
 *
 * Covers all boundary cases, interval geometries, buffer rules, hold expirations,
 * admin approval re-checks, and concurrent simultaneous booking race-condition tests.
 */

import { 
  validateBookingAvailability, 
  validateTimeBoundaries,
  isBookingActive,
  evaluateIntervalOverlap,
  venueLockManager,
  SchedulingVenue,
  BookingInterval,
  DEFAULT_HOLD_EXPIRY_MINUTES
} from './schedulingEngine';

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passedTests++;
    console.log(`  ✓ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function runAllTests() {
  console.log('\n======================================================');
  console.log('RUNNING VENUE SCHEDULING ENGINE BOUNDARY & RACE TESTS');
  console.log('======================================================\n');

  const testVenue: SchedulingVenue = {
    id: 'v_auditorium',
    name: 'Dr. APJ Abdul Kalam Grand Auditorium',
    building: 'Central Admin Complex',
    capacity: 500,
    availabilityStatus: 'available',
    facilities: ['Acoustic PA', 'Dual 4K Laser Projectors'],
    cleanupBufferMinutes: 0
  };

  const altVenue: SchedulingVenue = {
    id: 'v_sports',
    name: 'Indoor Sports Arena',
    building: 'Pavilion',
    capacity: 800,
    availabilityStatus: 'available',
    facilities: ['PA System'],
    cleanupBufferMinutes: 0
  };

  const allVenues = [testVenue, altVenue];

  // -------------------------------------------------------------------------
  // TEST 1: Valid Non-Conflicting Booking
  // -------------------------------------------------------------------------
  console.log('--- Test Suite 1: Basic Valid Availability ---');
  {
    const existing: BookingInterval[] = [
      {
        id: 'b1',
        title: 'Morning Symposium',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '09:00',
        endTime: '11:00',
        status: 'approved'
      }
    ];

    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '14:00',
      '16:00',
      200,
      existing,
      allVenues
    );

    assert(result.isAvailable === true, 'Valid booking in open slot is marked available');
    assert(result.status === 'available', 'Status is "available"');
    assert(result.conflicts.length === 0, 'No conflicts reported');
  }

  // -------------------------------------------------------------------------
  // TEST 2: End Time Not Later Than Start Time (Requirement 5)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 2: Time Boundary Enforcements ---');
  {
    const resEqual = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '10:00',
      100,
      [],
      allVenues
    );
    assert(resEqual.isAvailable === false, 'Rejects booking where start == end');
    assert(resEqual.status === 'invalid_time', 'Rejection status is "invalid_time"');

    const resEarlier = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '14:00',
      '12:00',
      100,
      [],
      allVenues
    );
    assert(resEarlier.isAvailable === false, 'Rejects booking where end < start');
    assert(resEarlier.status === 'invalid_time', 'Rejection status is "invalid_time"');
  }

  // -------------------------------------------------------------------------
  // TEST 3: Capacity Exceeded (Requirement 6)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 3: Capacity Guardrails ---');
  {
    const resOverCapacity = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '12:00',
      600, // Venue capacity is 500
      [],
      allVenues
    );
    assert(resOverCapacity.isAvailable === false, 'Rejects booking exceeding venue capacity');
    assert(resOverCapacity.status === 'capacity_exceeded', 'Status is "capacity_exceeded"');
    assert(resOverCapacity.suggestedAlternativeVenues.length > 0, 'Suggests alternative venue with sufficient capacity');
    assert(resOverCapacity.suggestedAlternativeVenues[0].venueId === 'v_sports', 'Correctly suggests Indoor Sports Arena (capacity 800)');
  }

  // -------------------------------------------------------------------------
  // TEST 4: Exact Identical Slot Clash (Requirement 2 & 3)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 4: Overlap Classifications ---');
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_exact',
        title: 'Keynote Lecture',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '10:00',
        endTime: '12:00',
        status: 'approved'
      }
    ];

    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '12:00',
      200,
      existing,
      allVenues
    );
    assert(result.isAvailable === false, 'Rejects exact identical time slot');
    assert(result.conflicts[0]?.overlapType === 'exact', 'Identifies overlapType as "exact"');
  }

  // -------------------------------------------------------------------------
  // TEST 5: Contained Within Existing Booking (Requirement 3)
  // -------------------------------------------------------------------------
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_outer',
        title: 'Full Day Hackathon',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '09:00',
        endTime: '17:00',
        status: 'approved'
      }
    ];

    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '11:00',
      '13:00',
      100,
      existing,
      allVenues
    );
    assert(result.isAvailable === false, 'Rejects booking contained within existing booking');
    assert(result.conflicts[0]?.overlapType === 'contained', 'Identifies overlapType as "contained"');
  }

  // -------------------------------------------------------------------------
  // TEST 6: Candidate Encloses Existing Booking (Requirement 3)
  // -------------------------------------------------------------------------
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_inner',
        title: 'Midday Seminar',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '12:00',
        endTime: '13:00',
        status: 'approved'
      }
    ];

    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '15:00',
      100,
      existing,
      allVenues
    );
    assert(result.isAvailable === false, 'Rejects booking that completely encloses existing booking');
    assert(result.conflicts[0]?.overlapType === 'contains', 'Identifies overlapType as "contains"');
  }

  // -------------------------------------------------------------------------
  // TEST 7: Partial Overlap at Start (Requirement 3)
  // -------------------------------------------------------------------------
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_afternoon',
        title: 'Afternoon Gala',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '13:00',
        endTime: '16:00',
        status: 'approved'
      }
    ];

    // Candidate starts before (12:00) and ends inside (14:00)
    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '12:00',
      '14:00',
      100,
      existing,
      allVenues
    );
    assert(result.isAvailable === false, 'Rejects partial start overlap');
    assert(result.conflicts[0]?.overlapType === 'partial_start', 'Identifies overlapType as "partial_start"');
  }

  // -------------------------------------------------------------------------
  // TEST 8: Partial Overlap at End (Requirement 3)
  // -------------------------------------------------------------------------
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_afternoon',
        title: 'Afternoon Gala',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '13:00',
        endTime: '16:00',
        status: 'approved'
      }
    ];

    // Candidate starts inside (15:00) and ends after (17:00)
    const result = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '15:00',
      '17:00',
      100,
      existing,
      allVenues
    );
    assert(result.isAvailable === false, 'Rejects partial end overlap');
    assert(result.conflicts[0]?.overlapType === 'partial_end', 'Identifies overlapType as "partial_end"');
  }

  // -------------------------------------------------------------------------
  // TEST 9: Consecutive Back-to-Back Bookings (Requirement 4)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 5: Consecutive Bookings & Cleanup Buffers ---');
  {
    const existing: BookingInterval[] = [
      {
        id: 'b_slot1',
        title: 'Session 1',
        venueId: 'v_auditorium',
        date: '2026-10-25',
        startTime: '09:00',
        endTime: '11:00',
        status: 'approved'
      }
    ];

    // Without cleanup buffer (0 minutes), candidate starts exactly at 11:00
    const resNoBuffer = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '11:00',
      '13:00',
      100,
      existing,
      allVenues,
      { cleanupBufferMinutes: 0 }
    );
    assert(resNoBuffer.isAvailable === true, 'Allows consecutive booking starting exactly when prior ends (buffer = 0)');

    // With cleanup buffer of 15 minutes, candidate at 11:00 touches the 15-min turnover window!
    const resWithBuffer = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '11:00',
      '13:00',
      100,
      existing,
      allVenues,
      { cleanupBufferMinutes: 15 }
    );
    assert(resWithBuffer.isAvailable === false, 'Rejects consecutive booking when 15-minute cleanup buffer is violated');
    assert(resWithBuffer.conflicts[0]?.overlapType === 'buffer_conflict', 'Identifies overlapType as "buffer_conflict"');

    // With cleanup buffer of 15 minutes, candidate starting at 11:15 is ALLOWED!
    const resBufferHonored = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '11:15',
      '13:00',
      100,
      existing,
      allVenues,
      { cleanupBufferMinutes: 15 }
    );
    assert(resBufferHonored.isAvailable === true, 'Allows booking after 15-minute cleanup buffer is fully satisfied');
  }

  // -------------------------------------------------------------------------
  // TEST 10: Temporary Hold Expiration Policy (Requirements 7 & 8)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 6: Temporary Hold & Expiration Policy ---');
  {
    const simulatedNow = 1700000000000;
    const expiredTimestamp = simulatedNow - (10 * 60 * 1000); // Expired 10 mins ago
    const activeTimestamp = simulatedNow + (20 * 60 * 1000);  // Still valid for 20 mins

    const expiredBooking: BookingInterval = {
      id: 'b_expired_hold',
      title: 'Abandoned Hold',
      venueId: 'v_auditorium',
      date: '2026-10-25',
      startTime: '10:00',
      endTime: '12:00',
      status: 'pending',
      holdExpiresAt: expiredTimestamp
    };

    assert(isBookingActive(expiredBooking, simulatedNow) === false, 'Expired pending hold is recognized as inactive');

    const resOverExpired = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '12:00',
      100,
      [expiredBooking],
      allVenues,
      { currentTimeMs: simulatedNow }
    );
    assert(resOverExpired.isAvailable === true, 'Allows new booking when existing pending hold has expired');

    const activeHoldBooking: BookingInterval = {
      id: 'b_active_hold',
      title: 'In-Review Hold',
      venueId: 'v_auditorium',
      date: '2026-10-25',
      startTime: '10:00',
      endTime: '12:00',
      status: 'pending',
      holdExpiresAt: activeTimestamp
    };

    assert(isBookingActive(activeHoldBooking, simulatedNow) === true, 'Unexpired pending hold is recognized as active');

    const resOverActiveHold = validateBookingAvailability(
      testVenue,
      '2026-10-25',
      '10:00',
      '12:00',
      100,
      [activeHoldBooking],
      allVenues,
      { currentTimeMs: simulatedNow }
    );
    assert(resOverActiveHold.isAvailable === false, 'Blocks new booking when unexpired temporary hold is active');
    assert(resOverActiveHold.conflicts[0]?.isTemporaryHold === true, 'Identifies conflict as temporary hold');
  }

  // -------------------------------------------------------------------------
  // TEST 11: Admin Approval Re-check (Requirement 9)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 7: Admin Approval Re-validation ---');
  {
    // Scenario: Admin attempts to approve booking "pending_req"
    // Case A: No intervening approved conflicts -> Approval succeeds
    const pendingReq: BookingInterval = {
      id: 'pending_req',
      title: 'Robotics Workshop',
      venueId: 'v_auditorium',
      date: '2026-10-25',
      startTime: '14:00',
      endTime: '16:00',
      status: 'pending'
    };

    const recheckResultPass = validateBookingAvailability(
      testVenue,
      pendingReq.date,
      pendingReq.startTime,
      pendingReq.endTime,
      150,
      [pendingReq],
      allVenues,
      { ignoreBookingId: pendingReq.id }
    );
    assert(recheckResultPass.isAvailable === true, 'Admin re-check passes when no intervening conflicts exist');

    // Case B: In the interim, another approved booking took the slot!
    const competingApproved: BookingInterval = {
      id: 'intervening_approved',
      title: 'Dean Special Convocation',
      venueId: 'v_auditorium',
      date: '2026-10-25',
      startTime: '13:30',
      endTime: '15:30',
      status: 'approved'
    };

    const recheckResultFail = validateBookingAvailability(
      testVenue,
      pendingReq.date,
      pendingReq.startTime,
      pendingReq.endTime,
      150,
      [pendingReq, competingApproved],
      allVenues,
      { ignoreBookingId: pendingReq.id }
    );
    assert(recheckResultFail.isAvailable === false, 'Admin re-check detects intervening conflict and rejects approval');
    assert(recheckResultFail.conflicts[0]?.eventId === 'intervening_approved', 'Pins exact conflicting event in admin report');
  }

  // -------------------------------------------------------------------------
  // TEST 12: Concurrency & Simultaneous Booking Race Condition (Requirement 10)
  // -------------------------------------------------------------------------
  console.log('\n--- Test Suite 8: Concurrent Simultaneous Booking Race Condition ---');
  {
    // We simulate 10 users hitting the reservation endpoint simultaneously for the exact same slot!
    const sharedDbBookings: BookingInterval[] = [];
    const concurrentAttempts = 10;
    const results: { userIndex: number; success: boolean; error?: string }[] = [];

    const simulatedBookingTask = async (userIndex: number) => {
      // Each user requests the exact same venue, date, and time
      return venueLockManager.acquireLock('v_auditorium', '2026-10-28', async () => {
        // Critical section: Validate availability against latest shared bookings
        const validation = validateBookingAvailability(
          testVenue,
          '2026-10-28',
          '10:00',
          '12:00',
          150,
          sharedDbBookings,
          allVenues
        );

        if (!validation.isAvailable) {
          return { userIndex, success: false, error: validation.rejectionReason || 'Unavailable' };
        }

        // Simulate atomic write to database
        const newBooking: BookingInterval = {
          id: `book_user_${userIndex}`,
          title: `Event by User ${userIndex}`,
          venueId: 'v_auditorium',
          date: '2026-10-28',
          startTime: '10:00',
          endTime: '12:00',
          status: 'pending',
          holdExpiresAt: Date.now() + (30 * 60 * 1000)
        };
        sharedDbBookings.push(newBooking);

        return { userIndex, success: true };
      });
    };

    // Fire all 10 requests at the exact same millisecond using Promise.all
    const promises = Array.from({ length: concurrentAttempts }, (_, i) => simulatedBookingTask(i));
    const settled = await Promise.all(promises);

    const successCount = settled.filter(s => s.success).length;
    const rejectedCount = settled.filter(s => !s.success).length;

    assert(successCount === 1, `Exactly ONE concurrent booking succeeded (got ${successCount})`);
    assert(rejectedCount === 9, `All other 9 concurrent attempts were safely rejected (got ${rejectedCount})`);
    assert(sharedDbBookings.length === 1, 'Shared database contains exactly 1 booking record');
  }

  console.log('\n======================================================');
  console.log(`TEST SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('======================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAllTests().catch(err => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
