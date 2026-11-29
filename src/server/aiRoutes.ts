import { Express, Request, Response } from 'express';
import { Type, Schema } from '@google/genai';
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  serverTimestamp
} from 'firebase/firestore';
import {
  AIServiceError,
  GEMINI_MODEL,
  generateGroundedText,
  generateStructuredJson,
  isGeminiConfigured
} from './aiService';
import { enforceRateLimit, resolveRequestUser, sanitizeStringArray, sanitizeText } from './security';
import {
  AIEventPlan,
  AIPlanSectionKey,
  ChatbotSourceRef,
  EventBudget,
  EventCategory,
  EventSchedule,
  FeedbackAnalysisSummary,
  FeedbackEntry,
  ScheduleSession,
  VolunteerAllocationPlan
} from '../types';
import { BUDGET_CATEGORIES, computeVerifiedBudgetMetrics, validateBudgetSavePayload } from '../budget/budgetEngine';
import { VOLUNTEER_TEAMS, normalizeVolunteerTeams, validateVolunteerApproval } from '../volunteers/volunteerEngine';
import { validateEventScheduleSessions } from '../scheduling/smartScheduleValidator';
import { computeFeedbackStats, sanitizeFeedbackSubmission } from '../feedback/feedbackEngine';
import {
  DEFAULT_CLEANUP_BUFFER_MINUTES,
  DEFAULT_HOLD_EXPIRY_MINUTES,
  validateBookingAvailability,
  venueLockManager
} from '../scheduling/schedulingEngine';

interface RouteDeps {
  db: Firestore;
  fetchLiveVenues: () => Promise<any[]>;
  fetchLiveEvents: () => Promise<any[]>;
  fetchLiveRegistrations: (eventId?: string) => Promise<any[]>;
}

function handleRouteError(res: Response, err: any, fallbackMessage: string) {
  if (err instanceof AIServiceError) {
    res.status(err.statusCode).json({
      success: false,
      errorCode: err.code,
      geminiConfigured: isGeminiConfigured(),
      error: err.message
    });
    return;
  }
  const statusCode = Number(err?.statusCode) || 500;
  console.error(fallbackMessage, err?.message || err);
  res.status(statusCode).json({
    success: false,
    errorCode: statusCode === 401 ? 'UNAUTHORIZED' : statusCode === 403 ? 'FORBIDDEN' : 'SERVER_ERROR',
    error: err?.message || fallbackMessage
  });
}

const VALID_CATEGORIES: EventCategory[] = [
  'Technical',
  'Cultural',
  'Sports',
  'Workshop',
  'Conference',
  'Hackathon',
  'Guest Lecture',
  'Webinar'
];

function normalizeCategory(cat: unknown): EventCategory {
  const s = String(cat || '').trim().toLowerCase();
  const matched = VALID_CATEGORIES.find((c) => c.toLowerCase() === s);
  return matched || 'Technical';
}

const EVENT_PLAN_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    category: { type: Type.STRING },
    department: { type: Type.STRING },
    description: { type: Type.STRING },
    objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
    targetParticipants: { type: Type.STRING },
    expectedParticipants: { type: Type.NUMBER },
    duration: { type: Type.STRING },
    suggestedDate: { type: Type.STRING },
    startTime: { type: Type.STRING },
    endTime: { type: Type.STRING },
    venueRequirements: { type: Type.STRING },
    recommendedVenueId: { type: Type.STRING },
    requiredResources: { type: Type.ARRAY, items: { type: Type.STRING } },
    activitiesAndCompetitions: { type: Type.ARRAY, items: { type: Type.STRING } },
    organizingCommittee: { type: Type.ARRAY, items: { type: Type.STRING } },
    volunteerRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
    riskManagement: { type: Type.ARRAY, items: { type: Type.STRING } },
    estimatedBudgetInr: { type: Type.NUMBER }
  },
  required: [
    'title',
    'category',
    'description',
    'objectives',
    'targetParticipants',
    'expectedParticipants',
    'duration',
    'venueRequirements',
    'requiredResources',
    'activitiesAndCompetitions',
    'organizingCommittee',
    'volunteerRequirements',
    'riskManagement',
    'estimatedBudgetInr'
  ]
};

export function registerAIRoutes(app: Express, deps: RouteDeps) {
  const { db, fetchLiveVenues, fetchLiveEvents, fetchLiveRegistrations } = deps;

  // --------------------------------------------------------------------------
  // AI Health / Status (never exposes secret values)
  // --------------------------------------------------------------------------
  app.get('/api/ai/status', (_req: Request, res: Response) => {
    const configured = isGeminiConfigured();
    res.json({
      success: true,
      geminiConfigured: configured,
      model: GEMINI_MODEL,
      message: configured
        ? `Server-side Gemini integration active (${GEMINI_MODEL}).`
        : 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Secrets to enable AI generation.'
    });
  });

  // --------------------------------------------------------------------------
  // MODULE 2: INTELLIGENT AI EVENT PLANNER
  // --------------------------------------------------------------------------
  app.post('/api/ai/plan', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_plan', 15)) return;

    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const promptText = sanitizeText(req.body?.prompt, 2500);
      if (promptText.length < 10) {
        res.status(400).json({
          success: false,
          error: 'Please enter an event requirement description of at least 10 characters.'
        });
        return;
      }

      const venues = await fetchLiveVenues();
      const venueSummary = venues.map((v) => ({
        id: v.id,
        name: v.name,
        building: v.building,
        capacity: v.capacity,
        status: v.availabilityStatus || v.currentStatus,
        facilities: v.facilities || v.equipment || []
      }));

      const todayStr = new Date().toISOString().slice(0, 10);
      const defaultFutureDate = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);

      const generated = await generateStructuredJson<Omit<AIEventPlan, 'id' | 'status' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>>({
        namespace: 'event_plan_v1',
        bypassCache: Boolean(req.body?.bypassCache),
        cachePayload: { promptText },
        systemInstruction:
          'You are an expert university event architect for CampusFlow AI. Generate complete, realistic, actionable college event blueprints grounded in the supplied campus venues. Use Indian Rupees (INR) for estimatedBudgetInr unless another currency is explicitly requested. Never invent venue IDs outside the provided list.',
        prompt: `Today's date is ${todayStr}.
Available Campus Venues:
${JSON.stringify(venueSummary, null, 2)}

Organizer Requirements:
"${promptText}"

Produce a complete 12-part structured college event plan:
1. title
2. category (one of: Technical, Cultural, Sports, Workshop, Conference, Hackathon, Guest Lecture, Webinar)
3. description (detailed executive summary)
4. objectives (array of 3-5 measurable outcomes)
5. targetParticipants (clear audience eligibility description) + expectedParticipants (integer)
6. duration (human-readable duration plus suggestedDate YYYY-MM-DD >= ${defaultFutureDate}, startTime HH:MM, endTime HH:MM)
7. venueRequirements (and pick best matching recommendedVenueId from the provided list)
8. requiredResources (array of AV, technical, logistics items)
9. activitiesAndCompetitions (array of sessions, competitions, tracks)
10. organizingCommittee (array of faculty/student committee roles & responsibilities)
11. volunteerRequirements (array of volunteer teams & headcount needs)
12. riskManagement (array of concrete safety, backup power, medical, crowd, and contingency mitigations)`,
        responseSchema: EVENT_PLAN_SCHEMA,
        validate: (parsed) => {
          if (!parsed || typeof parsed !== 'object' || !parsed.title || !parsed.description) {
            throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'Generated event plan missed mandatory fields.');
          }
          const matchedVenue =
            venues.find((v) => v.id === parsed.recommendedVenueId) ||
            venues.find((v) => (v.capacity || 0) >= (Number(parsed.expectedParticipants) || 100)) ||
            venues[0];

          return {
            prompt: promptText,
            title: sanitizeText(parsed.title, 180),
            category: normalizeCategory(parsed.category),
            department: sanitizeText(parsed.department, 120) || user?.department || 'Computer Science & Engineering',
            description: sanitizeText(parsed.description, 2000),
            objectives: sanitizeStringArray(parsed.objectives, 10, 300),
            targetParticipants: sanitizeText(parsed.targetParticipants, 300),
            expectedParticipants: Math.max(10, Math.min(5000, Math.round(Number(parsed.expectedParticipants) || 150))),
            duration: sanitizeText(parsed.duration, 120) || '1 Day (09:30 - 17:00)',
            suggestedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.suggestedDate || ''))
              ? String(parsed.suggestedDate)
              : defaultFutureDate,
            startTime: /^\d{2}:\d{2}$/.test(String(parsed.startTime || '')) ? String(parsed.startTime) : '09:30',
            endTime: /^\d{2}:\d{2}$/.test(String(parsed.endTime || '')) ? String(parsed.endTime) : '17:00',
            venueRequirements: sanitizeText(parsed.venueRequirements, 500),
            recommendedVenueId: matchedVenue?.id,
            recommendedVenueName: matchedVenue?.name,
            requiredResources: sanitizeStringArray(parsed.requiredResources, 20, 200),
            activitiesAndCompetitions: sanitizeStringArray(parsed.activitiesAndCompetitions, 20, 250),
            organizingCommittee: sanitizeStringArray(parsed.organizingCommittee, 15, 250),
            volunteerRequirements: sanitizeStringArray(parsed.volunteerRequirements, 15, 250),
            riskManagement: sanitizeStringArray(parsed.riskManagement, 15, 300),
            estimatedBudgetInr: Math.max(0, Math.round(Number(parsed.estimatedBudgetInr) || 50000))
          };
        }
      });

      const nowIso = new Date().toISOString();
      const plan: AIEventPlan = {
        id: `plan_${Date.now()}`,
        ...generated,
        status: 'draft',
        createdBy: user?.uid || 'staff',
        createdByName: user?.name || 'Organizer',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      res.json({ success: true, plan });
    } catch (err) {
      handleRouteError(res, err, 'AI Event Plan generation error:');
    }
  });

  // Regenerate a single section of an existing plan
  app.post('/api/ai/plan/regenerate-section', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_plan_section', 25)) return;

    try {
      await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const sectionKey = req.body?.sectionKey as AIPlanSectionKey;
      const currentPlan = req.body?.plan as Partial<AIEventPlan>;
      const customNote = sanitizeText(req.body?.instruction, 400);

      const allowedSections: AIPlanSectionKey[] = [
        'title',
        'category',
        'description',
        'objectives',
        'targetParticipants',
        'duration',
        'venueRequirements',
        'requiredResources',
        'activitiesAndCompetitions',
        'organizingCommittee',
        'volunteerRequirements',
        'riskManagement'
      ];

      if (!allowedSections.includes(sectionKey) || !currentPlan?.title) {
        res.status(400).json({ success: false, error: 'Valid sectionKey and current plan context are required.' });
        return;
      }

      const arraySections: AIPlanSectionKey[] = [
        'objectives',
        'requiredResources',
        'activitiesAndCompetitions',
        'organizingCommittee',
        'volunteerRequirements',
        'riskManagement'
      ];
      const isArray = arraySections.includes(sectionKey);

      const schema: Schema = isArray
        ? {
            type: Type.OBJECT,
            properties: {
              items: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ['items']
          }
        : {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING }
            },
            required: ['text']
          };

      const regenerated = await generateStructuredJson<string | string[]>({
        namespace: 'event_plan_section',
        bypassCache: true,
        systemInstruction:
          'You are refining one specific section of a university event blueprint. Keep it fresh, specific, realistic, and consistent with the event context.',
        prompt: `Event Context:
Title: ${sanitizeText(currentPlan.title, 180)}
Category: ${sanitizeText(currentPlan.category, 60)}
Expected Participants: ${Number(currentPlan.expectedParticipants) || 150}
Original Prompt: ${sanitizeText(currentPlan.prompt, 600)}
Description: ${sanitizeText(currentPlan.description, 800)}

Section to regenerate: "${sectionKey}"
${customNote ? `Organizer refinement guidance: "${customNote}"` : 'Provide an improved, higher-clarity alternative.'}`,
        responseSchema: schema,
        validate: (parsed) => {
          if (isArray) {
            const items = sanitizeStringArray(parsed?.items, 20, 300);
            if (items.length === 0) {
              throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'Regenerated section returned an empty list.');
            }
            return items;
          }
          const text = sanitizeText(parsed?.text, 2000);
          if (!text) {
            throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'Regenerated section returned empty text.');
          }
          return sectionKey === 'category' ? normalizeCategory(text) : text;
        }
      });

      res.json({ success: true, sectionKey, value: regenerated });
    } catch (err) {
      handleRouteError(res, err, 'Regenerate section error:');
    }
  });

  // List saved AI plans
  app.get('/api/ai/plans', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'ai_plans'));
      const plans: AIEventPlan[] = [];
      snap.forEach((d) => plans.push({ ...d.data(), id: d.id } as AIEventPlan));
      plans.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ success: true, plans });
    } catch (err) {
      handleRouteError(res, err, 'Failed to load AI plans:');
    }
  });

  // Save or update an AI plan in Firestore
  app.post('/api/ai/plans', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const incoming = req.body?.plan as Partial<AIEventPlan>;
      if (!incoming?.title?.trim() || !incoming?.description?.trim()) {
        res.status(400).json({ success: false, error: 'Plan title and description are required to save.' });
        return;
      }

      const planId = sanitizeText(incoming.id, 80) || `plan_${Date.now()}`;
      const nowIso = new Date().toISOString();

      const savedPlan: AIEventPlan = {
        id: planId,
        prompt: sanitizeText(incoming.prompt, 2500) || incoming.title,
        title: sanitizeText(incoming.title, 180),
        category: normalizeCategory(incoming.category),
        description: sanitizeText(incoming.description, 2000),
        objectives: sanitizeStringArray(incoming.objectives, 12, 300),
        targetParticipants: sanitizeText(incoming.targetParticipants, 300) || 'University Students',
        expectedParticipants: Math.max(10, Math.round(Number(incoming.expectedParticipants) || 100)),
        duration: sanitizeText(incoming.duration, 120) || '1 Day',
        venueRequirements: sanitizeText(incoming.venueRequirements, 500) || 'Main Seminar Hall',
        recommendedVenueId: sanitizeText(incoming.recommendedVenueId, 60) || undefined,
        recommendedVenueName: sanitizeText(incoming.recommendedVenueName, 160) || undefined,
        requiredResources: sanitizeStringArray(incoming.requiredResources, 20, 200),
        activitiesAndCompetitions: sanitizeStringArray(incoming.activitiesAndCompetitions, 20, 250),
        organizingCommittee: sanitizeStringArray(incoming.organizingCommittee, 15, 250),
        volunteerRequirements: sanitizeStringArray(incoming.volunteerRequirements, 15, 250),
        riskManagement: sanitizeStringArray(incoming.riskManagement, 15, 300),
        estimatedBudgetInr: Math.max(0, Math.round(Number(incoming.estimatedBudgetInr) || 0)),
        department: sanitizeText(incoming.department, 120) || user?.department || 'Computer Science & Engineering',
        suggestedDate: sanitizeText(incoming.suggestedDate, 20) || undefined,
        startTime: sanitizeText(incoming.startTime, 10) || undefined,
        endTime: sanitizeText(incoming.endTime, 10) || undefined,
        status: incoming.status === 'published' ? 'published' : 'saved',
        publishedEventId: incoming.publishedEventId,
        createdBy: incoming.createdBy || user?.uid || 'staff',
        createdByName: incoming.createdByName || user?.name || 'Organizer',
        createdAt: incoming.createdAt || nowIso,
        updatedAt: nowIso
      };

      await setDoc(doc(db, 'ai_plans', planId), {
        ...savedPlan,
        updatedTimestamp: serverTimestamp()
      });

      res.status(201).json({ success: true, plan: savedPlan });
    } catch (err) {
      handleRouteError(res, err, 'Failed to save AI event plan:');
    }
  });

  // Publish an AI plan into live Events (runs scheduling validation + lock!)
  app.post('/api/ai/plans/:id/publish', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const planId = sanitizeText(req.params.id, 80);
      const planSnap = await getDoc(doc(db, 'ai_plans', planId));
      const planData = planSnap.exists() ? (planSnap.data() as AIEventPlan) : (req.body?.plan as AIEventPlan | undefined);

      if (!planData || !planData.title) {
        res.status(404).json({ success: false, error: 'Event plan not found.' });
        return;
      }

      const venueId = sanitizeText(req.body?.venueId || planData.recommendedVenueId, 60) || 'v_1';
      const date = sanitizeText(req.body?.date || planData.suggestedDate, 20) ||
        new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10);
      const startTime = sanitizeText(req.body?.startTime || planData.startTime, 10) || '09:30';
      const endTime = sanitizeText(req.body?.endTime || planData.endTime, 10) || '17:00';

      const publishResult = await venueLockManager.acquireLock(venueId, date, async () => {
        const venues = await fetchLiveVenues();
        const events = await fetchLiveEvents();
        const venue = venues.find((v) => v.id === venueId) || venues[0];

        const validation = validateBookingAvailability(
          venue,
          date,
          startTime,
          endTime,
          planData.expectedParticipants || 100,
          events,
          venues,
          { cleanupBufferMinutes: venue?.cleanupBufferMinutes ?? DEFAULT_CLEANUP_BUFFER_MINUTES }
        );

        if (!validation.isAvailable) {
          return {
            success: false,
            statusCode: 409,
            error: validation.rejectionReason || 'Venue conflict detected during publish.',
            validation
          };
        }

        const newEventId = `evt_${Date.now()}`;
        const isAdmin = user?.role === 'admin';
        const eventStatus = isAdmin ? 'approved' : 'pending';
        const holdExpiresAt = isAdmin ? null : Date.now() + DEFAULT_HOLD_EXPIRY_MINUTES * 60 * 1000;

        const newEvent = {
          id: newEventId,
          title: planData.title,
          department: planData.department || user?.department || 'Computer Science & Engineering',
          category: normalizeCategory(planData.category),
          date,
          startTime,
          endTime,
          expectedAttendance: planData.expectedParticipants || 100,
          maxCapacity: venue?.capacity || 500,
          registeredCount: 0,
          venueId: venue.id,
          venueName: venue.name,
          description: planData.description,
          equipment: (planData.requiredResources || []).slice(0, 8),
          facultyCoordinator: user?.name || 'Event Coordinator',
          facultyEmail: user?.email || 'coordinator@campusflow.edu',
          coordinatorId: user?.uid,
          organizer: 'CampusFlow AI Blueprint',
          status: eventStatus,
          holdExpiresAt,
          registrationOpen: isAdmin,
          allowCancellation: true,
          budget: planData.estimatedBudgetInr || 0,
          bannerUrl: '',
          createdAt: new Date().toISOString(),
          createdBy: user?.uid || 'staff',
          createdTimestamp: serverTimestamp(),
          tags: [planData.category, 'AI Blueprint']
        };

        await setDoc(doc(db, 'events', newEventId), newEvent);
        await setDoc(
          doc(db, 'ai_plans', planId),
          {
            ...planData,
            id: planId,
            status: 'published',
            publishedEventId: newEventId,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );

        return {
          success: true,
          statusCode: 201,
          event: newEvent,
          publishedStatus: eventStatus
        };
      });

      if (!publishResult.success) {
        res.status(publishResult.statusCode || 409).json(publishResult);
        return;
      }

      res.status(201).json(publishResult);
    } catch (err) {
      handleRouteError(res, err, 'Failed to publish AI event plan:');
    }
  });

  // --------------------------------------------------------------------------
  // MODULE 3: AI SMART SCHEDULING SYSTEM
  // --------------------------------------------------------------------------
  app.post('/api/ai/schedule/generate', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_schedule', 15)) return;

    try {
      await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const eventTitle = sanitizeText(req.body?.eventTitle, 180);
      const eventId = sanitizeText(req.body?.eventId, 80) || undefined;
      const date = sanitizeText(req.body?.date, 20);
      const startTime = sanitizeText(req.body?.startTime, 10);
      const endTime = sanitizeText(req.body?.endTime, 10);
      const participants = Math.max(10, Math.round(Number(req.body?.participants) || 150));
      const breakDurationMinutes = Math.max(0, Math.min(120, Math.round(Number(req.body?.breakDurationMinutes) || 15)));
      const activitiesInput = sanitizeText(req.body?.activities, 1200);
      const sessionRequirements = sanitizeText(req.body?.sessionRequirements, 800);
      const selectedVenueIds = sanitizeStringArray(req.body?.venueIds, 6, 60);

      if (!eventTitle || !date || !startTime || !endTime || startTime >= endTime) {
        res.status(400).json({
          success: false,
          error: 'Event title, valid date, and startTime < endTime are required.'
        });
        return;
      }

      const venues = await fetchLiveVenues();
      const events = await fetchLiveEvents();
      const targetVenues =
        selectedVenueIds.length > 0
          ? venues.filter((v) => selectedVenueIds.includes(v.id))
          : venues.filter((v) => (v.availabilityStatus || v.currentStatus) !== 'maintenance' && v.capacity >= participants).slice(0, 3);

      const venuesForPrompt = (targetVenues.length > 0 ? targetVenues : venues.slice(0, 3)).map((v) => ({
        id: v.id,
        name: v.name,
        capacity: v.capacity
      }));

      const scheduleSchema: Schema = {
        type: Type.OBJECT,
        properties: {
          sessions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                activityName: { type: Type.STRING },
                description: { type: Type.STRING },
                venue: { type: Type.STRING },
                venueId: { type: Type.STRING },
                responsibleCoordinator: { type: Type.STRING },
                sessionType: { type: Type.STRING }
              },
              required: ['startTime', 'endTime', 'activityName', 'description', 'venue', 'responsibleCoordinator']
            }
          }
        },
        required: ['sessions']
      };

      const rawSessions = await generateStructuredJson<ScheduleSession[]>({
        namespace: 'smart_schedule_v1',
        bypassCache: Boolean(req.body?.bypassCache),
        cachePayload: {
          eventTitle,
          date,
          startTime,
          endTime,
          participants,
          breakDurationMinutes,
          activitiesInput,
          sessionRequirements,
          venuesForPrompt
        },
        systemInstruction:
          'You are CampusFlow AI Smart Scheduler. Generate an exact, non-overlapping chronological event timetable in 24-hour HH:MM format. STRICT RULE: Never overlap two sessions in the same venue. Every session must satisfy startTime < endTime and stay inside the overall [eventStartTime, eventEndTime] boundary.',
        prompt: `Event: ${eventTitle}
Date: ${date}
Overall Window: ${startTime} to ${endTime}
Expected Participants: ${participants}
Configured Break Duration: ${breakDurationMinutes} minutes between major tracks/meals
Available Venues: ${JSON.stringify(venuesForPrompt)}
Requested Activities: ${activitiesInput || 'Inauguration, Keynote, Technical/Hands-on Track, Networking Break, Valedictory'}
Session Requirements: ${sessionRequirements || 'Balanced pacing with clear breaks and assigned coordinator roles'}

Generate structured sessions with startTime (HH:MM), endTime (HH:MM), activityName, description, venue, venueId (matching Available Venues), responsibleCoordinator, and sessionType (keynote|workshop|competition|break|logistics|ceremony).`,
        responseSchema: scheduleSchema,
        validate: (parsed) => {
          if (!Array.isArray(parsed?.sessions) || parsed.sessions.length === 0) {
            throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'AI did not generate any schedule sessions.');
          }
          return parsed.sessions.map((s: any, idx: number) => {
            const matchedVenue = venues.find((v) => v.id === s.venueId || v.name === s.venue);
            return {
              id: `sess_${Date.now()}_${idx}`,
              startTime: sanitizeText(s.startTime, 10),
              endTime: sanitizeText(s.endTime, 10),
              activityName: sanitizeText(s.activityName, 160),
              description: sanitizeText(s.description, 400),
              venue: matchedVenue?.name || sanitizeText(s.venue, 120),
              venueId: matchedVenue?.id || sanitizeText(s.venueId, 60) || undefined,
              responsibleCoordinator: sanitizeText(s.responsibleCoordinator, 120),
              sessionType: (['keynote', 'workshop', 'competition', 'break', 'logistics', 'ceremony'].includes(s.sessionType)
                ? s.sessionType
                : 'workshop') as ScheduleSession['sessionType']
            };
          });
        }
      });

      const validation = validateEventScheduleSessions(date, startTime, endTime, rawSessions, events, eventId);

      res.json({
        success: true,
        scheduleDraft: {
          eventId,
          eventTitle,
          date,
          startTime,
          endTime,
          participants,
          breakDurationMinutes,
          sessions: rawSessions,
          conflictFreeVerified: validation.conflictFreeVerified,
          conflictsDetected: validation.issues
        },
        validation
      });
    } catch (err) {
      handleRouteError(res, err, 'Smart schedule generation error:');
    }
  });

  app.get('/api/ai/schedules', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'event_schedules'));
      const schedules: EventSchedule[] = [];
      snap.forEach((d) => schedules.push({ ...d.data(), id: d.id } as EventSchedule));
      schedules.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ success: true, schedules });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch saved schedules:');
    }
  });

  app.post('/api/ai/schedule/save', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const payload = req.body?.schedule as Partial<EventSchedule>;
      if (!payload?.eventTitle || !payload?.date || !payload?.startTime || !payload?.endTime || !Array.isArray(payload.sessions)) {
        res.status(400).json({ success: false, error: 'Complete schedule metadata and sessions array are required.' });
        return;
      }

      const events = await fetchLiveEvents();
      const validation = validateEventScheduleSessions(
        payload.date,
        payload.startTime,
        payload.endTime,
        payload.sessions,
        events,
        payload.eventId
      );

      if (!validation.valid) {
        res.status(409).json({
          success: false,
          error: 'Schedule validation failed due to overlapping venue sessions or invalid time bounds.',
          validation
        });
        return;
      }

      const scheduleId = sanitizeText(payload.id, 80) || `sched_${Date.now()}`;
      const nowIso = new Date().toISOString();

      const docData: EventSchedule = {
        id: scheduleId,
        eventId: payload.eventId,
        eventTitle: sanitizeText(payload.eventTitle, 180),
        date: sanitizeText(payload.date, 20),
        startTime: sanitizeText(payload.startTime, 10),
        endTime: sanitizeText(payload.endTime, 10),
        participants: Math.max(1, Math.round(Number(payload.participants) || 100)),
        breakDurationMinutes: Math.max(0, Math.round(Number(payload.breakDurationMinutes) || 15)),
        sessions: payload.sessions,
        conflictFreeVerified: true,
        conflictsDetected: [],
        createdBy: payload.createdBy || user?.uid || 'staff',
        createdAt: payload.createdAt || nowIso,
        updatedAt: nowIso
      };

      await setDoc(doc(db, 'event_schedules', scheduleId), {
        ...docData,
        updatedTimestamp: serverTimestamp()
      });

      res.status(201).json({ success: true, schedule: docData, validation });
    } catch (err) {
      handleRouteError(res, err, 'Failed to save event schedule:');
    }
  });

  // --------------------------------------------------------------------------
  // MODULE 4: AI BUDGET INTELLIGENCE
  // --------------------------------------------------------------------------
  app.post('/api/ai/budget/generate', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_budget', 15)) return;

    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const eventTitle = sanitizeText(req.body?.eventTitle, 180);
      const eventId = sanitizeText(req.body?.eventId, 80) || undefined;
      const totalBudgetLimit = Math.round(Number(req.body?.totalBudgetLimit) || 0);
      const expectedParticipants = Math.max(10, Math.round(Number(req.body?.expectedParticipants) || 100));
      const category = sanitizeText(req.body?.category, 80) || 'Technical';
      const durationHours = Math.max(1, Math.min(120, Math.round(Number(req.body?.durationHours) || 8)));
      const facilitiesRequested = sanitizeStringArray(req.body?.facilitiesRequested, 15, 120);

      if (!eventTitle || totalBudgetLimit <= 0) {
        res.status(400).json({
          success: false,
          error: 'Event title and a positive total budget limit (INR) are required.'
        });
        return;
      }

      const budgetSchema: Schema = {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                allocatedAmount: { type: Type.NUMBER },
                rationale: { type: Type.STRING }
              },
              required: ['key', 'allocatedAmount', 'rationale']
            }
          },
          recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ['items', 'recommendations']
      };

      const aiDraft = await generateStructuredJson<{ items: any[]; recommendations: string[] }>({
        namespace: 'budget_v1',
        bypassCache: Boolean(req.body?.bypassCache),
        cachePayload: {
          eventTitle,
          totalBudgetLimit,
          expectedParticipants,
          category,
          durationHours,
          facilitiesRequested
        },
        systemInstruction:
          'You are a university finance and procurement planner. Allocate an itemized event budget in Indian Rupees (INR) across ALL 9 mandatory category keys without exceeding totalBudgetLimit. Always reserve 5-10% in emergency_reserve.',
        prompt: `Event Title: ${eventTitle}
Category: ${category}
Total Budget Cap: ₹${totalBudgetLimit}
Expected Participants: ${expectedParticipants}
Duration: ${durationHours} hours
Facilities Requested: ${facilitiesRequested.join(', ') || 'Standard AV & Hall'}

Allocate exact integer amounts across ALL 9 category keys:
${BUDGET_CATEGORIES.map((c) => `- ${c.key} (${c.label})`).join('\n')}

Keep total sum <= ${totalBudgetLimit}. Provide realistic rationale per category and 3-5 cost optimization recommendations.`,
        responseSchema: budgetSchema,
        validate: (parsed) => {
          if (!Array.isArray(parsed?.items) || parsed.items.length === 0) {
            throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'AI did not return itemized budget allocations.');
          }
          return {
            items: parsed.items,
            recommendations: sanitizeStringArray(parsed.recommendations, 8, 300)
          };
        }
      });

      // Programmatic calculation & cap verification (never trust LLM arithmetic)
      const verified = computeVerifiedBudgetMetrics(totalBudgetLimit, aiDraft.items, {
        enforceCapNormalization: true
      });

      const nowIso = new Date().toISOString();
      const budget: EventBudget = {
        id: `bud_${Date.now()}`,
        eventId,
        eventTitle,
        category,
        durationHours,
        expectedParticipants,
        totalBudgetLimit,
        totalAllocated: verified.totalAllocated,
        remainingBudget: verified.remainingBudget,
        utilizationPercentage: verified.utilizationPercentage,
        withinBudget: verified.withinBudget,
        facilitiesRequested,
        items: verified.items,
        recommendations: aiDraft.recommendations,
        createdBy: user?.uid || 'staff',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      res.json({ success: true, budget });
    } catch (err) {
      handleRouteError(res, err, 'AI Budget generation error:');
    }
  });

  app.get('/api/budgets', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'budgets'));
      const budgets: EventBudget[] = [];
      snap.forEach((d) => budgets.push({ ...d.data(), id: d.id } as EventBudget));
      budgets.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ success: true, budgets });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch budgets:');
    }
  });

  app.post('/api/ai/budget/save', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const incoming = req.body?.budget as Partial<EventBudget>;
      const check = validateBudgetSavePayload(incoming || {});
      if (!check.valid) {
        res.status(400).json({ success: false, error: check.error });
        return;
      }

      // Recompute all totals & percentages deterministically server-side
      const verified = computeVerifiedBudgetMetrics(
        Number(incoming.totalBudgetLimit),
        incoming.items || [],
        { enforceCapNormalization: false }
      );

      if (!verified.withinBudget) {
        res.status(400).json({
          success: false,
          error: `Allocated total (₹${verified.totalAllocated.toLocaleString()}) exceeds budget limit (₹${Number(
            incoming.totalBudgetLimit
          ).toLocaleString()}) by ₹${Math.abs(verified.remainingBudget).toLocaleString()}.`
        });
        return;
      }

      const budgetId = sanitizeText(incoming.id, 80) || `bud_${Date.now()}`;
      const nowIso = new Date().toISOString();

      const saved: EventBudget = {
        id: budgetId,
        eventId: incoming.eventId,
        eventTitle: sanitizeText(incoming.eventTitle, 180),
        category: sanitizeText(incoming.category, 80) || 'Technical',
        durationHours: Math.max(1, Math.round(Number(incoming.durationHours) || 8)),
        expectedParticipants: Math.max(1, Math.round(Number(incoming.expectedParticipants) || 100)),
        totalBudgetLimit: Math.round(Number(incoming.totalBudgetLimit)),
        totalAllocated: verified.totalAllocated,
        remainingBudget: verified.remainingBudget,
        utilizationPercentage: verified.utilizationPercentage,
        withinBudget: verified.withinBudget,
        facilitiesRequested: sanitizeStringArray(incoming.facilitiesRequested, 15, 120),
        items: verified.items,
        recommendations: sanitizeStringArray(incoming.recommendations, 10, 300),
        createdBy: incoming.createdBy || user?.uid || 'staff',
        createdAt: incoming.createdAt || nowIso,
        updatedAt: nowIso
      };

      await setDoc(doc(db, 'budgets', budgetId), {
        ...saved,
        updatedTimestamp: serverTimestamp()
      });

      res.status(201).json({ success: true, budget: saved });
    } catch (err) {
      handleRouteError(res, err, 'Failed to save budget:');
    }
  });

  // --------------------------------------------------------------------------
  // MODULE 5: AI VOLUNTEER MANAGEMENT
  // --------------------------------------------------------------------------
  app.post('/api/ai/volunteers/generate', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_volunteers', 15)) return;

    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const eventTitle = sanitizeText(req.body?.eventTitle, 180);
      const eventId = sanitizeText(req.body?.eventId, 80) || undefined;
      const expectedParticipants = Math.max(10, Math.round(Number(req.body?.expectedParticipants) || 150));
      const venueName = sanitizeText(req.body?.venueName, 160) || 'Campus Auditorium';
      const eventScope = sanitizeText(req.body?.eventScope, 1000) || '';

      if (!eventTitle) {
        res.status(400).json({ success: false, error: 'Event title is required.' });
        return;
      }

      const volunteerSchema: Schema = {
        type: Type.OBJECT,
        properties: {
          teams: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                teamKey: { type: Type.STRING },
                recommendedCount: { type: Type.NUMBER },
                shiftWindow: { type: Type.STRING },
                responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                skillsRequired: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: ['teamKey', 'recommendedCount', 'shiftWindow', 'responsibilities', 'skillsRequired']
            }
          }
        },
        required: ['teams']
      };

      const aiDraft = await generateStructuredJson<{ teams: any[] }>({
        namespace: 'volunteers_v1',
        bypassCache: Boolean(req.body?.bypassCache),
        cachePayload: { eventTitle, expectedParticipants, venueName, eventScope },
        systemInstruction:
          'You are a university student-volunteer operations coordinator. Recommend balanced, practical volunteer team sizes, shift timings, responsibilities, and skill requirements across all 7 operational teams.',
        prompt: `Event Title: ${eventTitle}
Expected Participants: ${expectedParticipants}
Venue: ${venueName}
Scope / Activities: ${eventScope || 'Standard multi-track campus event'}

Generate allocations for ALL 7 required teamKey values:
${VOLUNTEER_TEAMS.map((t) => `- ${t.key} (${t.label})`).join('\n')}`,
        responseSchema: volunteerSchema,
        validate: (parsed) => {
          if (!Array.isArray(parsed?.teams) || parsed.teams.length === 0) {
            throw new AIServiceError('INVALID_AI_SCHEMA', 502, 'AI did not generate volunteer team suggestions.');
          }
          return parsed;
        }
      });

      const normalized = normalizeVolunteerTeams(aiDraft.teams);
      const nowIso = new Date().toISOString();

      const plan: VolunteerAllocationPlan = {
        id: `vol_${Date.now()}`,
        eventId,
        eventTitle,
        expectedParticipants,
        totalVolunteersRequired: normalized.totalVolunteersRequired,
        teams: normalized.teams,
        approvalStatus: 'ai_proposed',
        createdBy: user?.uid || 'staff',
        createdAt: nowIso,
        updatedAt: nowIso
      };

      res.json({ success: true, volunteerPlan: plan });
    } catch (err) {
      handleRouteError(res, err, 'AI Volunteer generation error:');
    }
  });

  app.get('/api/volunteers', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'volunteers'));
      const plans: VolunteerAllocationPlan[] = [];
      snap.forEach((d) => plans.push({ ...d.data(), id: d.id } as VolunteerAllocationPlan));
      plans.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      res.json({ success: true, volunteerPlans: plans });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch volunteer plans:');
    }
  });

  app.post('/api/ai/volunteers/approve', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const incoming = req.body?.volunteerPlan as Partial<VolunteerAllocationPlan>;
      const check = validateVolunteerApproval(incoming || {}, user?.role);
      if (!check.allowed) {
        res.status(403).json({ success: false, error: check.error });
        return;
      }

      const normalized = normalizeVolunteerTeams(incoming.teams || []);
      const planId = sanitizeText(incoming.id, 80) || `vol_${Date.now()}`;
      const nowIso = new Date().toISOString();

      const approvedPlan: VolunteerAllocationPlan = {
        id: planId,
        eventId: incoming.eventId,
        eventTitle: sanitizeText(incoming.eventTitle, 180),
        expectedParticipants: Math.max(10, Math.round(Number(incoming.expectedParticipants) || 100)),
        totalVolunteersRequired: normalized.totalVolunteersRequired,
        teams: normalized.teams,
        approvalStatus: 'approved',
        approvedBy: user?.name || 'Organizer',
        approvedAt: nowIso,
        createdBy: incoming.createdBy || user?.uid || 'staff',
        createdAt: incoming.createdAt || nowIso,
        updatedAt: nowIso
      };

      await setDoc(doc(db, 'volunteers', planId), {
        ...approvedPlan,
        updatedTimestamp: serverTimestamp()
      });

      res.status(201).json({ success: true, volunteerPlan: approvedPlan });
    } catch (err) {
      handleRouteError(res, err, 'Failed to approve volunteer allocation:');
    }
  });

  // --------------------------------------------------------------------------
  // MODULE 6: CONTEXT-AWARE RETRIEVAL CHATBOT
  // --------------------------------------------------------------------------
  app.post('/api/ai/chatbot', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_chatbot', 30)) return;

    try {
      const user = await resolveRequestUser(req, db, { requireAuth: false });
      const question = sanitizeText(req.body?.question, 1000);
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

      if (!question) {
        res.status(400).json({ success: false, error: 'Question cannot be empty.' });
        return;
      }

      const [events, venues, schedSnap] = await Promise.all([
        fetchLiveEvents(),
        fetchLiveVenues(),
        getDocs(collection(db, 'event_schedules'))
      ]);

      const isStaff = user?.role === 'admin' || user?.role === 'faculty';
      // Students only see approved/completed campus events; staff see all
      const visibleEvents = events
        .filter((e) => isStaff || e.status === 'approved' || e.status === 'completed')
        .map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category,
          department: e.department,
          date: e.date,
          startTime: e.startTime,
          endTime: e.endTime,
          venueId: e.venueId,
          venueName: e.venueName,
          status: e.status,
          registeredCount: e.registeredCount,
          maxCapacity: e.maxCapacity,
          registrationOpen: e.registrationOpen !== false,
          allowCancellation: e.allowCancellation !== false,
          facultyCoordinator: e.facultyCoordinator,
          description: e.description
        }));

      const visibleVenues = venues.map((v) => ({
        id: v.id,
        name: v.name,
        building: v.building,
        capacity: v.capacity,
        status: v.availabilityStatus || v.currentStatus,
        facilities: v.facilities || v.equipment || []
      }));

      const schedules: any[] = [];
      schedSnap.forEach((d) => {
        const s = d.data();
        schedules.push({
          id: d.id,
          eventTitle: s.eventTitle,
          date: s.date,
          sessions: (s.sessions || []).map((sess: any) => ({
            time: `${sess.startTime}-${sess.endTime}`,
            activityName: sess.activityName,
            venue: sess.venue,
            coordinator: sess.responsibleCoordinator
          }))
        });
      });

      // Only fetch the active student's OWN registrations (never expose other students' data!)
      let ownRegistrations: any[] = [];
      if (user?.uid) {
        const allRegs = await fetchLiveRegistrations();
        ownRegistrations = allRegs
          .filter(
            (r) =>
              (r.studentUid && r.studentUid === user.uid) ||
              (user.email && r.studentEmail?.toLowerCase() === user.email.toLowerCase()) ||
              (user.studentId && r.studentId?.toLowerCase() === user.studentId.toLowerCase())
          )
          .map((r) => ({
            eventId: r.eventId,
            eventTitle: r.eventTitle,
            eventDate: r.eventDate,
            venueName: r.venueName,
            checkedIn: r.checkedIn,
            registeredAt: r.registeredAt
          }));
      }

      const retrievedContext = {
        currentUserRole: user?.role || 'guest',
        eventsCount: visibleEvents.length,
        events: visibleEvents,
        venues: visibleVenues,
        schedules,
        myRegistrations: ownRegistrations
      };

      const historyText = history
        .map((h: any) => `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${sanitizeText(h.text, 500)}`)
        .join('\n');

      const reply = await generateGroundedText({
        systemInstruction: `You are CampusFlow Assistant, a retrieval-grounded college event Q&A assistant.
STRICT GROUNDING RULES:
1. Answer ONLY using the Retrieved Firestore Records provided below.
2. NEVER invent event dates, registration fees, eligibility rules, speakers, venues, or capacities that are not explicitly present in the retrieved records.
3. If the requested fact is not in the retrieved records, explicitly state: "That information is not currently recorded in the published CampusFlow event database."
4. Respect privacy: only discuss the active user's own registrations (myRegistrations) and public/approved event details.
5. Keep answers concise, accurate, and well-structured.`,
        prompt: `Retrieved Firestore Records (Live Context):
${JSON.stringify(retrievedContext, null, 2)}

${historyText ? `Recent Conversation:\n${historyText}\n\n` : ''}User Question: "${question}"`
      });

      // Build source citations matching words in reply or question
      const sources: ChatbotSourceRef[] = [];
      const qLower = `${question} ${reply}`.toLowerCase();
      for (const e of visibleEvents) {
        if (qLower.includes(e.title.toLowerCase().slice(0, 12))) {
          sources.push({ type: 'event', id: e.id, label: e.title });
        }
      }
      for (const v of visibleVenues) {
        if (qLower.includes(v.name.toLowerCase().split(' ')[0])) {
          sources.push({ type: 'venue', id: v.id, label: v.name });
        }
      }

      res.json({
        success: true,
        reply,
        sources: sources.slice(0, 5),
        recordsInspected: {
          events: visibleEvents.length,
          venues: visibleVenues.length,
          schedules: schedules.length,
          ownRegistrations: ownRegistrations.length
        }
      });
    } catch (err) {
      handleRouteError(res, err, 'Chatbot error:');
    }
  });

  // --------------------------------------------------------------------------
  // MODULE 7: FEEDBACK & AI SENTIMENT ANALYSIS
  // --------------------------------------------------------------------------
  app.get('/api/feedback', async (req: Request, res: Response) => {
    try {
      const user = await resolveRequestUser(req, db, { requireAuth: false });
      const eventIdFilter = sanitizeText(req.query.eventId as string, 80);

      const coll = collection(db, 'feedback');
      const snap = eventIdFilter
        ? await getDocs(query(coll, where('eventId', '==', eventIdFilter)))
        : await getDocs(coll);

      const allEntries: FeedbackEntry[] = [];
      snap.forEach((d) => allEntries.push({ ...d.data(), id: d.id } as FeedbackEntry));
      allEntries.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      const stats = computeFeedbackStats(allEntries);
      const isStaff = user?.role === 'admin' || user?.role === 'faculty';

      // Protect student privacy: students only see their own submitted raw comments + aggregate scores
      const visibleEntries = isStaff
        ? allEntries.map(({ studentUid, ...rest }) => rest)
        : allEntries.filter((e) => user?.uid && e.studentUid === user.uid);

      res.json({
        success: true,
        stats,
        entries: visibleEntries
      });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch feedback:');
    }
  });

  app.post('/api/feedback', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'feedback_submit', 20)) return;

    try {
      const user = await resolveRequestUser(req, db, { requireAuth: true });
      const sanitized = sanitizeFeedbackSubmission({
        eventId: req.body?.eventId,
        eventTitle: req.body?.eventTitle,
        studentUid: user?.uid,
        studentDepartment: user?.department || req.body?.studentDepartment,
        rating: req.body?.rating,
        organizationRating: req.body?.organizationRating,
        venueRating: req.body?.venueRating,
        comment: req.body?.comment,
        highlights: req.body?.highlights,
        issuesFaced: req.body?.issuesFaced
      });

      if (!sanitized.valid || !sanitized.sanitized) {
        res.status(400).json({ success: false, error: sanitized.error });
        return;
      }

      const feedbackId = `fb_${Date.now()}`;
      const entry: FeedbackEntry = {
        id: feedbackId,
        ...sanitized.sanitized,
        createdAt: new Date().toISOString()
      };

      await setDoc(doc(db, 'feedback', feedbackId), {
        ...entry,
        createdTimestamp: serverTimestamp()
      });

      res.status(201).json({ success: true, entry });
    } catch (err) {
      handleRouteError(res, err, 'Failed to submit feedback:');
    }
  });

  app.get('/api/ai/feedback/summaries', async (_req: Request, res: Response) => {
    try {
      const snap = await getDocs(collection(db, 'feedback_analyses'));
      const summaries: FeedbackAnalysisSummary[] = [];
      snap.forEach((d) => summaries.push({ ...d.data(), id: d.id } as FeedbackAnalysisSummary));
      summaries.sort((a, b) => (b.analyzedAt || '').localeCompare(a.analyzedAt || ''));
      res.json({ success: true, summaries });
    } catch (err) {
      handleRouteError(res, err, 'Failed to fetch feedback analyses:');
    }
  });

  app.post('/api/ai/feedback/analyze', async (req: Request, res: Response) => {
    if (!enforceRateLimit(req, res, 'ai_feedback', 12)) return;

    try {
      const user = await resolveRequestUser(req, db, {
        requireAuth: true,
        allowedRoles: ['admin', 'faculty']
      });

      const eventId = sanitizeText(req.body?.eventId, 80) || 'all';
      const eventTitle = sanitizeText(req.body?.eventTitle, 180) || 'All Campus Events';

      const coll = collection(db, 'feedback');
      const snap =
        eventId !== 'all' ? await getDocs(query(coll, where('eventId', '==', eventId))) : await getDocs(coll);

      const entries: FeedbackEntry[] = [];
      snap.forEach((d) => entries.push({ ...d.data(), id: d.id } as FeedbackEntry));

      if (entries.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No student feedback responses recorded yet for this selection. Collect at least 1 response first.'
        });
        return;
      }

      const stats = computeFeedbackStats(entries);

      // Strip any student identifier before sending to Gemini
      const anonymizedResponses = entries.map((e, idx) => ({
        responseNumber: idx + 1,
        eventTitle: e.eventTitle,
        department: e.studentDepartment || 'General',
        rating: e.rating,
        organizationRating: e.organizationRating,
        venueRating: e.venueRating,
        comment: e.comment,
        highlights: e.highlights || '',
        issuesFaced: e.issuesFaced || ''
      }));

      const analysisSchema: Schema = {
        type: Type.OBJECT,
        properties: {
          sentimentDistribution: {
            type: Type.OBJECT,
            properties: {
              positive: { type: Type.NUMBER },
              neutral: { type: Type.NUMBER },
              negative: { type: Type.NUMBER }
            },
            required: ['positive', 'neutral', 'negative']
          },
          positiveHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          negativeHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          commonComplaints: { type: Type.ARRAY, items: { type: Type.STRING } },
          organizationIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvementSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          executiveSummary: { type: Type.STRING }
        },
        required: [
          'sentimentDistribution',
          'positiveHighlights',
          'negativeHighlights',
          'commonComplaints',
          'organizationIssues',
          'improvementSuggestions',
          'executiveSummary'
        ]
      };

      const aiAnalysis = await generateStructuredJson<any>({
        namespace: 'feedback_analysis_v1',
        bypassCache: Boolean(req.body?.bypassCache),
        cachePayload: { eventId, count: entries.length, latest: entries[0]?.createdAt },
        systemInstruction:
          'You are an academic quality-assurance analyst. Analyze anonymized post-event student feedback strictly from the supplied comments without exposing or inventing personal student details. Ensure positive + neutral + negative percentages sum to 100.',
        prompt: `Target Event: ${eventTitle}
Total Responses: ${stats.totalResponses}
Average Overall Rating: ${stats.averageRating}/5
Average Organization Rating: ${stats.averageOrganizationRating}/5
Average Venue Rating: ${stats.averageVenueRating}/5

Anonymized Student Responses:
${JSON.stringify(anonymizedResponses, null, 2)}`,
        responseSchema: analysisSchema,
        validate: (parsed) => {
          const s = parsed?.sentimentDistribution || {};
          const rawPos = Math.max(0, Number(s.positive) || 0);
          const rawNeu = Math.max(0, Number(s.neutral) || 0);
          const rawNeg = Math.max(0, Number(s.negative) || 0);
          const sum = rawPos + rawNeu + rawNeg;

          const normPos = sum > 0 ? Math.round((rawPos / sum) * 100) : stats.sentimentBreakdownFromRatings.positive;
          const normNeu = sum > 0 ? Math.round((rawNeu / sum) * 100) : stats.sentimentBreakdownFromRatings.neutral;
          const normNeg = Math.max(0, 100 - normPos - normNeu);

          return {
            sentimentDistribution: { positive: normPos, neutral: normNeu, negative: normNeg },
            positiveHighlights: sanitizeStringArray(parsed?.positiveHighlights, 8, 250),
            negativeHighlights: sanitizeStringArray(parsed?.negativeHighlights, 8, 250),
            commonComplaints: sanitizeStringArray(parsed?.commonComplaints, 8, 250),
            organizationIssues: sanitizeStringArray(parsed?.organizationIssues, 8, 250),
            improvementSuggestions: sanitizeStringArray(parsed?.improvementSuggestions, 8, 250),
            executiveSummary: sanitizeText(parsed?.executiveSummary, 1000) || 'Analysis complete.'
          };
        }
      });

      const analysisId = `fba_${eventId}_${Date.now()}`;
      const summary: FeedbackAnalysisSummary = {
        id: analysisId,
        eventId,
        eventTitle,
        totalResponses: stats.totalResponses,
        averageRating: stats.averageRating,
        averageOrganizationRating: stats.averageOrganizationRating,
        averageVenueRating: stats.averageVenueRating,
        sentimentDistribution: aiAnalysis.sentimentDistribution,
        positiveHighlights: aiAnalysis.positiveHighlights,
        negativeHighlights: aiAnalysis.negativeHighlights,
        commonComplaints: aiAnalysis.commonComplaints,
        organizationIssues: aiAnalysis.organizationIssues,
        improvementSuggestions: aiAnalysis.improvementSuggestions,
        executiveSummary: aiAnalysis.executiveSummary,
        analyzedAt: new Date().toISOString(),
        analyzedBy: user?.name || 'Organizer'
      };

      await setDoc(doc(db, 'feedback_analyses', analysisId), {
        ...summary,
        createdTimestamp: serverTimestamp()
      });

      res.json({ success: true, summary });
    } catch (err) {
      handleRouteError(res, err, 'AI Feedback Analysis error:');
    }
  });
}
