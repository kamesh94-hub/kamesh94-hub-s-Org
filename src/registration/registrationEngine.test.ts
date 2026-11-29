/**
 * Comprehensive Unit and Concurrency Test Suite for Event Registration Engine
 */

import {
  validateEventRegistration,
  validateRegistrationCancellation,
  registrationLockManager,
  RegistrationEvent,
  RegistrationStudent,
  ExistingRegistration
} from './registrationEngine';

let testCount = 0;
let passedCount = 0;

function assert(condition: boolean, testName: string, details?: any) {
  testCount++;
  if (condition) {
    passedCount++;
    console.log(`  ✓ [PASS] ${testName}`);
  } else {
    console.error(`  ✗ [FAIL] ${testName}`, details || '');
    throw new Error(`Test failed: ${testName}`);
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('--- RUNNING STUDENT EVENT REGISTRATION ENGINE TESTS ---');
  console.log('======================================================\n');

  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const baseEvent: RegistrationEvent = {
    id: 'evt_tech_1',
    title: 'National AI Hackathon',
    date: futureDate,
    status: 'approved',
    maxCapacity: 10,
    registeredCount: 0
  };

  const studentA: RegistrationStudent = {
    uid: 'user_aarav',
    name: 'Aarav Patel',
    studentId: '2024-AIDS-042',
    email: 'aarav.patel@student.campusflow.edu',
    department: 'AI & Data Science'
  };

  const studentB: RegistrationStudent = {
    uid: 'user_priya',
    name: 'Priya Sharma',
    studentId: '2024-CS-108',
    email: 'priya.sharma@student.campusflow.edu',
    department: 'Computer Science'
  };

  // TEST 1: Valid initial registration
  console.log('Group 1: Basic Eligibility & Validation');
  {
    const res = validateEventRegistration(baseEvent, studentA, []);
    assert(res.allowed === true, 'Test 1.1: Valid registration for open event is allowed');
    assert(res.availableSeats === 10, 'Test 1.2: Correct available seats reported');
  }

  // TEST 2: Reject unapproved or closed events
  {
    const pendingEvent = { ...baseEvent, status: 'pending' };
    const res = validateEventRegistration(pendingEvent, studentA, []);
    assert(res.allowed === false && res.errorCode === 'EVENT_NOT_OPEN', 'Test 2.1: Rejects registration for pending events');

    const rejectedEvent = { ...baseEvent, status: 'rejected' };
    const res2 = validateEventRegistration(rejectedEvent, studentA, []);
    assert(res2.allowed === false && res2.errorCode === 'EVENT_NOT_OPEN', 'Test 2.2: Rejects registration for rejected events');

    const closedEvent = { ...baseEvent, registrationOpen: false };
    const res3 = validateEventRegistration(closedEvent, studentA, []);
    assert(res3.allowed === false && res3.errorCode === 'EVENT_NOT_OPEN', 'Test 2.3: Rejects registration when registrationOpen is false');
  }

  // TEST 3: Reject missing/blank input
  {
    const invalidStudent = { ...studentA, studentId: '' };
    const res = validateEventRegistration(baseEvent, invalidStudent, []);
    assert(res.allowed === false && res.errorCode === 'INVALID_INPUT', 'Test 3.1: Rejects blank roll number');
  }

  // TEST 4: Duplicate Prevention
  console.log('\nGroup 2: Duplicate Prevention');
  {
    const existing: ExistingRegistration[] = [
      {
        id: 'reg_1',
        eventId: 'evt_tech_1',
        studentId: '2024-AIDS-042',
        studentEmail: 'aarav.patel@student.campusflow.edu',
        studentUid: 'user_aarav',
        studentName: 'Aarav Patel',
        checkedIn: false,
        registeredAt: '2026-10-12 10:00'
      }
    ];

    // Same student ID
    const res1 = validateEventRegistration(baseEvent, studentA, existing);
    assert(res1.allowed === false && res1.errorCode === 'DUPLICATE_REGISTRATION', 'Test 4.1: Rejects duplicate studentId');

    // Case-insensitive student ID
    const res2 = validateEventRegistration(baseEvent, { ...studentA, studentId: '2024-aids-042' }, existing);
    assert(res2.allowed === false && res2.errorCode === 'DUPLICATE_REGISTRATION', 'Test 4.2: Case-insensitive duplicate studentId rejected');

    // Same email, different studentId
    const res3 = validateEventRegistration(baseEvent, { ...studentA, studentId: 'DIFFERENT-ID' }, existing);
    assert(res3.allowed === false && res3.errorCode === 'DUPLICATE_REGISTRATION', 'Test 4.3: Duplicate email rejected');

    // Same uid
    const res4 = validateEventRegistration(baseEvent, { ...studentA, studentId: 'DIFF-ID', email: 'diff@edu.com' }, existing);
    assert(res4.allowed === false && res4.errorCode === 'DUPLICATE_REGISTRATION', 'Test 4.4: Duplicate UID rejected');

    // Different student allowed
    const res5 = validateEventRegistration(baseEvent, studentB, existing);
    assert(res5.allowed === true, 'Test 4.5: Distinct second student is allowed');
  }

  // TEST 5: Capacity Enforcement
  console.log('\nGroup 3: Capacity Enforcement');
  {
    const smallEvent: RegistrationEvent = {
      ...baseEvent,
      maxCapacity: 2,
      registeredCount: 2
    };
    const res1 = validateEventRegistration(smallEvent, studentB, []);
    assert(res1.allowed === false && res1.errorCode === 'CAPACITY_REACHED', 'Test 5.1: Rejects registration when capacity is full');

    const oneSeatEvent: RegistrationEvent = {
      ...baseEvent,
      maxCapacity: 2,
      registeredCount: 1
    };
    const res2 = validateEventRegistration(oneSeatEvent, studentB, []);
    assert(res2.allowed === true && res2.availableSeats === 1, 'Test 5.2: Allows registration when 1 seat left');

    // Stale registeredCount (0) but existing registrations already fill capacity (1)
    const staleEvent: RegistrationEvent = {
      ...baseEvent,
      maxCapacity: 1,
      registeredCount: 0
    };
    const existingOne: ExistingRegistration[] = [{
      id: 'reg_x',
      eventId: staleEvent.id,
      studentId: 'OTHER-01',
      studentEmail: 'other@campusflow.edu',
      studentName: 'Other Student',
      checkedIn: false,
      registeredAt: '2026-10-12 10:00'
    }];
    const res3 = validateEventRegistration(staleEvent, studentB, existingOne);
    assert(res3.allowed === false && res3.errorCode === 'CAPACITY_REACHED', 'Test 5.3: Enforces capacity from live registration records even if registeredCount is stale');
  }

  // TEST 6: Cancellation Policy
  console.log('\nGroup 4: Cancellation Policy & Student Isolation');
  {
    const regRecord: ExistingRegistration = {
      id: 'reg_100',
      eventId: 'evt_tech_1',
      studentId: '2024-AIDS-042',
      studentEmail: 'aarav.patel@student.campusflow.edu',
      studentUid: 'user_aarav',
      studentName: 'Aarav Patel',
      checkedIn: false,
      registeredAt: '2026-10-12 10:00'
    };

    // Owner can cancel
    const cancelOwn = validateRegistrationCancellation(regRecord, { uid: 'user_aarav', email: 'aarav.patel@student.campusflow.edu' }, baseEvent);
    assert(cancelOwn.allowed === true, 'Test 6.1: Student can cancel their own registration');

    // Admin can cancel
    const adminCancel = validateRegistrationCancellation(regRecord, { uid: 'admin_1', role: 'admin' }, baseEvent);
    assert(adminCancel.allowed === true, 'Test 6.2: Admin can cancel registration');

    // Other student CANNOT cancel
    const imposterCancel = validateRegistrationCancellation(regRecord, { uid: 'user_priya', email: 'priya@edu.com', role: 'student' }, baseEvent);
    assert(imposterCancel.allowed === false && imposterCancel.errorCode === 'UNAUTHORIZED', 'Test 6.3: Student cannot cancel other student\'s registration');

    // Cannot cancel after check-in
    const checkedInReg = { ...regRecord, checkedIn: true };
    const checkedInCancel = validateRegistrationCancellation(checkedInReg, { uid: 'user_aarav' }, baseEvent);
    assert(checkedInCancel.allowed === false && checkedInCancel.errorCode === 'ALREADY_CHECKED_IN', 'Test 6.4: Rejects cancellation if already checked in');

    // Cannot cancel for past event
    const pastEvent: RegistrationEvent = { ...baseEvent, date: '2020-01-01' };
    const pastCancel = validateRegistrationCancellation(regRecord, { uid: 'user_aarav' }, pastEvent);
    assert(pastCancel.allowed === false && pastCancel.errorCode === 'EVENT_PAST', 'Test 6.5: Rejects cancellation for past event');

    // Event disallowing student cancellation
    const noCancelEvent: RegistrationEvent = { ...baseEvent, allowCancellation: false };
    const noCancelRes = validateRegistrationCancellation(regRecord, { uid: 'user_aarav', role: 'student' }, noCancelEvent);
    assert(noCancelRes.allowed === false && noCancelRes.errorCode === 'CANCELLATION_DISALLOWED', 'Test 6.6: Rejects student cancellation when event disallows cancellation');
  }

  // TEST 7: Concurrent Registration Race Conditions
  console.log('\nGroup 5: Concurrency & Race Condition Simulation');
  {
    // Simulate event with only 3 seats available, with 10 students attempting simultaneous registration
    const limitedEvent: RegistrationEvent = {
      id: 'evt_race_1',
      title: 'Exclusive Robotics Masterclass',
      date: futureDate,
      status: 'approved',
      maxCapacity: 3,
      registeredCount: 0
    };

    const registeredRoster: ExistingRegistration[] = [];

    // Launch 10 simultaneous registration attempts through lock manager
    const attempts = Array.from({ length: 10 }, (_, i) => ({
      uid: `student_${i}`,
      name: `Student ${i}`,
      studentId: `2024-ENG-${100 + i}`,
      email: `student${i}@campusflow.edu`,
      department: 'Robotics'
    }));

    const results = await Promise.all(
      attempts.map(student =>
        registrationLockManager.acquireLock(limitedEvent.id, async () => {
          // Inside locked critical section:
          const validation = validateEventRegistration(limitedEvent, student, registeredRoster);
          if (validation.allowed) {
            limitedEvent.registeredCount++;
            registeredRoster.push({
              id: `reg_${Date.now()}_${student.studentId}`,
              eventId: limitedEvent.id,
              studentId: student.studentId,
              studentEmail: student.email,
              studentUid: student.uid,
              studentName: student.name,
              checkedIn: false,
              registeredAt: new Date().toISOString()
            });
            return { success: true, studentId: student.studentId };
          }
          return { success: false, error: validation.errorCode, studentId: student.studentId };
        })
      )
    );

    const successfulAttempts = results.filter(r => r.success);
    const rejectedAttempts = results.filter(r => !r.success);

    assert(successfulAttempts.length === 3, 'Test 7.1: Exactly 3 out of 10 concurrent attempts succeeded (capacity obeyed)');
    assert(rejectedAttempts.length === 7, 'Test 7.2: Exactly 7 concurrent attempts were rejected');
    assert(rejectedAttempts.every(r => r.error === 'CAPACITY_REACHED'), 'Test 7.3: All rejected attempts received CAPACITY_REACHED error');
    assert(limitedEvent.registeredCount === 3, 'Test 7.4: Final event registeredCount is precisely 3');
  }

  // TEST 8: Concurrent Duplicate Race Condition
  {
    const dupEvent: RegistrationEvent = {
      id: 'evt_dup_race',
      title: 'Cloud DevOps Workshop',
      date: futureDate,
      status: 'approved',
      maxCapacity: 100,
      registeredCount: 0
    };

    const roster: ExistingRegistration[] = [];

    // 5 concurrent attempts for the exact same student
    const duplicateAttempts = Array.from({ length: 5 }, () => studentA);

    const dupResults = await Promise.all(
      duplicateAttempts.map(student =>
        registrationLockManager.acquireLock(dupEvent.id, async () => {
          const validation = validateEventRegistration(dupEvent, student, roster);
          if (validation.allowed) {
            dupEvent.registeredCount++;
            roster.push({
              id: `reg_dup_${student.studentId}`,
              eventId: dupEvent.id,
              studentId: student.studentId,
              studentEmail: student.email,
              studentUid: student.uid,
              studentName: student.name,
              checkedIn: false,
              registeredAt: new Date().toISOString()
            });
            return { success: true };
          }
          return { success: false, error: validation.errorCode };
        })
      )
    );

    const dupSuccess = dupResults.filter(r => r.success);
    const dupRejections = dupResults.filter(r => !r.success);

    assert(dupSuccess.length === 1, 'Test 8.1: Exactly 1 out of 5 concurrent duplicate attempts succeeded');
    assert(dupRejections.length === 4, 'Test 8.2: Exactly 4 concurrent duplicate attempts were rejected');
    assert(dupRejections.every(r => r.error === 'DUPLICATE_REGISTRATION'), 'Test 8.3: All rejections flagged as DUPLICATE_REGISTRATION');
  }

  console.log('\n======================================================');
  console.log(`--- ALL ${passedCount}/${testCount} REGISTRATION ENGINE TESTS PASSED ---`);
  console.log('======================================================\n');
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
