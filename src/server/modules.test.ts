import assert from 'node:assert/strict';
import { validateEventScheduleSessions } from '../scheduling/smartScheduleValidator';
import { BUDGET_CATEGORIES, computeVerifiedBudgetMetrics, validateBudgetSavePayload } from '../budget/budgetEngine';
import { VOLUNTEER_TEAMS, normalizeVolunteerTeams, validateVolunteerApproval } from '../volunteers/volunteerEngine';
import { computeFeedbackStats, sanitizeFeedbackSubmission } from '../feedback/feedbackEngine';

console.log('Running CampusFlow AI Smart Modules Unit Tests...\n');

// 1. Smart Schedule Validator Tests
(() => {
  const date = '2026-12-10';
  const conflictFree = validateEventScheduleSessions(date, '09:00', '17:00', [
    {
      id: 's1',
      startTime: '09:00',
      endTime: '11:00',
      activityName: 'Inauguration',
      description: 'Opening keynote',
      venue: 'Auditorium',
      venueId: 'v_1',
      responsibleCoordinator: 'Prof. Sen',
      sessionType: 'keynote'
    },
    {
      id: 's2',
      startTime: '11:00',
      endTime: '11:30',
      activityName: 'Tea Break',
      description: 'Refreshments',
      venue: 'Auditorium',
      venueId: 'v_1',
      responsibleCoordinator: 'Hospitality Team',
      sessionType: 'break'
    }
  ]);
  assert.equal(conflictFree.valid, true, 'Consecutive non-overlapping sessions should pass');
  assert.equal(conflictFree.totalActivityMinutes, 120);
  assert.equal(conflictFree.totalBreakMinutes, 30);

  const overlapping = validateEventScheduleSessions(date, '09:00', '17:00', [
    {
      id: 's1',
      startTime: '09:00',
      endTime: '11:30',
      activityName: 'Track A',
      description: 'AI Track',
      venue: 'Auditorium',
      venueId: 'v_1',
      responsibleCoordinator: 'Prof. Sen'
    },
    {
      id: 's2',
      startTime: '11:00',
      endTime: '12:30',
      activityName: 'Track B',
      description: 'Cloud Track',
      venue: 'Auditorium',
      venueId: 'v_1',
      responsibleCoordinator: 'Prof. Kumar'
    }
  ]);
  assert.equal(overlapping.valid, false, 'Overlapping sessions in same venue must fail');
  assert.equal(overlapping.issues.length, 1);

  const outOfBounds = validateEventScheduleSessions(date, '09:00', '16:00', [
    {
      id: 's1',
      startTime: '15:30',
      endTime: '17:00',
      activityName: 'Closing',
      description: 'Valedictory',
      venue: 'Auditorium',
      venueId: 'v_1',
      responsibleCoordinator: 'Dean'
    }
  ]);
  assert.equal(outOfBounds.valid, false, 'Session ending after event window must fail');
  console.log('✓ Smart Schedule validation tests passed');
})();

// 2. Budget Intelligence Engine Tests
(() => {
  const result = computeVerifiedBudgetMetrics(75000, [
    { key: 'venue', allocatedAmount: 15000, notes: 'Main hall' },
    { key: 'food_refreshments', allocatedAmount: 22500, notes: 'Lunch' },
    { key: 'prizes', allocatedAmount: 20000, notes: 'Winners' }
  ]);

  assert.equal(result.items.length, BUDGET_CATEGORIES.length, 'All 9 canonical categories must be present');
  assert.equal(result.totalAllocated, 57500);
  assert.equal(result.remainingBudget, 17500);
  assert.equal(result.withinBudget, true);

  const overspent = computeVerifiedBudgetMetrics(50000, [
    { key: 'venue', allocatedAmount: 30000, notes: 'Hall' },
    { key: 'technical_equipment', allocatedAmount: 25000, notes: 'LED Wall' }
  ]);
  assert.equal(overspent.withinBudget, false);
  assert.equal(overspent.remainingBudget, -5000);

  const capped = computeVerifiedBudgetMetrics(
    50000,
    [
      { key: 'venue', allocatedAmount: 30000 },
      { key: 'technical_equipment', allocatedAmount: 25000 }
    ],
    { enforceCapNormalization: true }
  );
  assert.equal(capped.withinBudget, true);
  assert.ok(capped.totalAllocated <= 50000);

  assert.equal(
    validateBudgetSavePayload({ eventTitle: 'AI Summit', totalBudgetLimit: 50000, items: capped.items }).valid,
    true
  );
  console.log('✓ Budget intelligence math & validation tests passed');
})();

// 3. Volunteer Management Engine Tests
(() => {
  const normalized = normalizeVolunteerTeams([
    {
      teamKey: 'registration',
      recommendedCount: 6,
      responsibilities: ['Badge desk', 'QR verify'],
      assignedVolunteers: [{ name: 'Riya', studentId: '2024-CS-10', roleLead: true }]
    }
  ]);
  assert.equal(normalized.teams.length, VOLUNTEER_TEAMS.length, 'All 7 canonical teams must be normalized');
  assert.equal(normalized.teams[0].assignedVolunteers.length, 1);

  const studentAttempt = validateVolunteerApproval(
    { eventTitle: 'Tech Fest', teams: normalized.teams },
    'student'
  );
  assert.equal(studentAttempt.allowed, false, 'Students cannot approve volunteer allocations');

  const facultyApproval = validateVolunteerApproval(
    { eventTitle: 'Tech Fest', teams: normalized.teams },
    'faculty'
  );
  assert.equal(facultyApproval.allowed, true);
  console.log('✓ Volunteer allocation & organizer approval gate tests passed');
})();

// 4. Feedback Sanitization & Stats Tests
(() => {
  const res = sanitizeFeedbackSubmission({
    eventId: 'evt_1',
    eventTitle: 'HackCampus 2026',
    rating: 5,
    organizationRating: 5,
    venueRating: 4,
    comment: 'Great mentors and smooth check-in!',
    studentUid: 'user_student'
  });
  assert.equal(res.valid, true);
  assert.ok(res.sanitized);
  assert.equal('studentName' in res.sanitized!, false, 'Anonymous feedback must strip studentName');
  assert.equal('studentEmail' in res.sanitized!, false, 'Anonymous feedback must strip studentEmail');
  assert.equal(res.sanitized!.rating, 5);

  const stats = computeFeedbackStats([
    {
      id: 'f1',
      eventId: 'evt_1',
      eventTitle: 'HackCampus',
      rating: 5,
      organizationRating: 5,
      venueRating: 5,
      comment: 'Awesome',
      createdAt: ''
    },
    {
      id: 'f2',
      eventId: 'evt_1',
      eventTitle: 'HackCampus',
      rating: 3,
      organizationRating: 3,
      venueRating: 3,
      comment: 'Long queues',
      createdAt: ''
    }
  ]);
  assert.equal(stats.totalResponses, 2);
  assert.equal(stats.averageRating, 4);
  assert.equal(stats.sentimentBreakdownFromRatings.positive, 50);
  assert.equal(stats.sentimentBreakdownFromRatings.neutral, 50);
  console.log('✓ Feedback sanitization & analytics stats tests passed');
})();

console.log('\nAll CampusFlow AI Smart Module unit tests passed!');
