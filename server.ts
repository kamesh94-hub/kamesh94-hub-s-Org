import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import dotenv from 'dotenv';
import { GoogleGenAI, Type, FunctionDeclaration } from '@google/genai';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  getDocs, 
  getDoc, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc,
  increment,
  query,
  where,
  serverTimestamp 
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';
import { INITIAL_VENUES, INITIAL_EVENTS } from './src/data/mockData';
import { 
  validateBookingAvailability, 
  venueLockManager, 
  DEFAULT_HOLD_EXPIRY_MINUTES, 
  DEFAULT_CLEANUP_BUFFER_MINUTES,
  SchedulingVenue,
  BookingInterval
} from './src/scheduling/schedulingEngine';
import {
  validateEventRegistration,
  validateRegistrationCancellation,
  registrationLockManager,
  RegistrationEvent,
  RegistrationStudent,
  ExistingRegistration
} from './src/registration/registrationEngine';
import {
  AIServiceError,
  GEMINI_MODEL,
  executeWithRetry,
  getGeminiClientOrThrow,
  isGeminiConfigured
} from './src/server/aiService';
import { registerAIRoutes } from './src/server/aiRoutes';
import { enforceRateLimit, resolveRequestUser, sanitizeText } from './src/server/security';

dotenv.config();

const app = express();
app.use(express.json({ limit: '1mb' }));

// Initialize Firebase in server context
const fbApp = initializeApp(firebaseConfig, 'serverApp');
const db = getFirestore(fbApp, firebaseConfig.firestoreDatabaseId);

// ============================================================================
// 9 APPLICATION TOOLS FOR CAMPUSFLOW EVENT AGENT
// ============================================================================

interface ToolExecution {
  toolName: string;
  arguments: any;
  result: any;
  timestamp: string;
}

// College scheduling constraints (dynamic relative to current calendar window)
const offsetDate = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const COLLEGE_CONSTRAINTS = [
  {
    name: 'End-Semester Examination Period',
    startDate: offsetDate(2),
    endDate: offsetDate(4),
    restriction: 'No high-volume sound amplification permitted adjacent to academic classrooms between 09:00 and 13:00.'
  },
  {
    name: 'Annual Convocation Rehearsal Schedule',
    startDate: offsetDate(20),
    endDate: offsetDate(22),
    venueId: 'v_1',
    restriction: 'Dr. APJ Abdul Kalam Grand Auditorium reserved exclusively for academic robe distribution and state rehearsal.'
  },
  {
    name: 'HVAC Scheduled Maintenance',
    startDate: offsetDate(14),
    endDate: offsetDate(16),
    venueId: 'v_6',
    restriction: 'Mech Studio ventilation overhaul; high-current machinery offline.'
  }
];

// Helper: fetch current live venues from Firestore or fallback
async function fetchLiveVenues() {
  try {
    const snap = await getDocs(collection(db, 'venues'));
    if (!snap.empty) {
      const list: any[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id }));
      return list;
    }
  } catch (e) {
    console.warn('Server: Firestore venues fetch fallback:', e);
  }
  return INITIAL_VENUES;
}

// Helper: fetch current live events from Firestore or fallback
async function fetchLiveEvents() {
  try {
    const snap = await getDocs(collection(db, 'events'));
    if (!snap.empty) {
      const list: any[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id }));
      return list;
    }
  } catch (e) {
    console.warn('Server: Firestore events fetch fallback:', e);
  }
  return INITIAL_EVENTS;
}

// Helper: fetch current live registrations from Firestore
async function fetchLiveRegistrations(eventId?: string): Promise<ExistingRegistration[]> {
  try {
    const coll = collection(db, 'registrations');
    const snap = eventId ? await getDocs(query(coll, where('eventId', '==', eventId))) : await getDocs(coll);
    if (!snap.empty) {
      const list: ExistingRegistration[] = [];
      snap.forEach(d => list.push({ ...d.data(), id: d.id } as ExistingRegistration));
      return list;
    }
  } catch (e) {
    console.warn('Server: Firestore registrations fetch fallback:', e);
  }
  return [];
}

// Tool 1: parseEventRequest
async function toolParseEventRequest(args: { query: string }) {
  const q = (args.query || '').toLowerCase();
  
  // Extract attendees
  const numMatch = args.query.match(/\b([1-9][0-9]{1,3})\b(?:\s*(?:students|attendees|participants|people|delegates))?/i);
  const expectedParticipants = numMatch ? parseInt(numMatch[1], 10) : null;

  // Extract department
  let department = 'Computer Science & Engineering';
  if (q.includes('drone') || q.includes('robot') || q.includes('mech')) department = 'Mechanical & Mechatronics';
  else if (q.includes('cultural') || q.includes('music') || q.includes('dance')) department = 'Student Affairs & Cultural Committee';
  else if (q.includes('sports') || q.includes('basketball')) department = 'Physical Education & Athletics';
  else if (q.includes('quantum') || q.includes('electronic') || q.includes('hardware')) department = 'Electronics & Communication';
  else if (q.includes('management') || q.includes('business') || q.includes('startup')) department = 'School of Management & E-Cell';

  // Extract date (YYYY-MM-DD)
  const dateMatch = args.query.match(/\b(202[6-9]-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))\b/);
  const date = dateMatch ? dateMatch[1] : null;

  // Extract times
  let startTime = '09:30';
  let endTime = '16:30';
  const timeRangeMatch = args.query.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:to|-)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
  if (timeRangeMatch) {
    // Normalization can occur if requested
  }

  // Extract category
  let category = 'Technical';
  if (q.includes('hackathon') || q.includes('hack')) category = 'Hackathon';
  else if (q.includes('cultural') || q.includes('fest') || q.includes('concert')) category = 'Cultural';
  else if (q.includes('sports') || q.includes('tournament')) category = 'Sports';
  else if (q.includes('workshop') || q.includes('hands-on')) category = 'Workshop';
  else if (q.includes('lecture') || q.includes('talk')) category = 'Guest Lecture';
  else if (q.includes('conference') || q.includes('summit')) category = 'Conference';

  // Extract equipment
  const equipment: string[] = [];
  if (q.includes('projector') || q.includes('screen')) equipment.push('Dual 4K Laser Projectors');
  if (q.includes('sound') || q.includes('mic') || q.includes('audio')) equipment.push('Acoustic PA Sound System', 'Wireless Lapel & Handheld Microphones');
  if (q.includes('lan') || q.includes('wifi') || q.includes('internet')) equipment.push('High-Speed Dedicated Gigabit LAN');
  if (q.includes('light') || q.includes('stage')) equipment.push('Stage Spotlights & DMX Lighting');
  if (q.includes('power') || q.includes('sockets')) equipment.push('Heavy Duty Extension Power Strips');

  // Title extraction
  let eventName = 'Campus Technical Symposium 2026';
  if (category === 'Hackathon') eventName = 'Agentic AI 36-Hour National Hackathon';
  else if (category === 'Cultural') eventName = 'Resonance Annual Inter-College Cultural Gala';
  else if (category === 'Workshop') eventName = 'Applied Hands-On Engineering Workshop';
  else if (category === 'Guest Lecture') eventName = 'Distinguished Academic Keynote Lecture';

  const missingFields: string[] = [];
  if (!date) missingFields.push('Event Date');
  if (!expectedParticipants) missingFields.push('Expected Participant Count');

  return {
    eventName,
    department,
    category,
    date: date || 'Needs confirmation',
    startTime,
    endTime,
    expectedParticipants: expectedParticipants || 150,
    venueRequirements: expectedParticipants && expectedParticipants > 300 ? 'Large Auditorium / Open Area' : 'Seminar / Computing Hall',
    equipmentRequirements: equipment.length > 0 ? equipment : ['Acoustic PA Sound System', 'Dual 4K Laser Projectors'],
    coordinator: 'Prof. Ananya Sen',
    isComplete: missingFields.length === 0,
    missingFields
  };
}

// Tool 2: getAvailableVenues
async function toolGetAvailableVenues(args: { minCapacity: number; venueType?: string }) {
  const venues = await fetchLiveVenues();
  const minCap = args.minCapacity || 50;

  const filtered = venues.filter(v => {
    const isOnline = (v.availabilityStatus || v.currentStatus) !== 'maintenance';
    const capacityOk = (v.capacity || 0) >= minCap;
    return isOnline && capacityOk;
  });

  return {
    matchingVenues: filtered.map(v => ({
      venueId: v.id,
      name: v.name,
      building: v.building,
      capacity: v.capacity,
      status: v.availabilityStatus || v.currentStatus,
      facilities: v.facilities || v.equipment || []
    })),
    totalCount: filtered.length
  };
}

// Tool 3: checkVenueAvailability
async function toolCheckVenueAvailability(args: { venueId: string; date: string; startTime: string; endTime: string }) {
  const events = await fetchLiveEvents();
  const venues = await fetchLiveVenues();
  const venue = venues.find(v => v.id === args.venueId);

  const validation = validateBookingAvailability(
    venue,
    args.date,
    args.startTime,
    args.endTime,
    100,
    events,
    venues
  );

  return {
    isAvailable: validation.isAvailable,
    status: validation.status,
    venueName: venue?.name || 'Unknown Venue',
    capacity: venue?.capacity || 0,
    conflictingBookings: validation.conflicts.map(c => ({
      eventId: c.eventId,
      title: c.title,
      time: `${c.startTime} - ${c.endTime}`,
      overlapType: c.overlapType,
      isTemporaryHold: c.isTemporaryHold,
      status: c.status
    })),
    conflictingTimeRange: validation.conflictingTimeRange,
    suggestedAlternativeVenues: validation.suggestedAlternativeVenues,
    suggestedAlternativeTimeSlots: validation.suggestedAlternativeTimeSlots,
    reason: validation.rejectionReason || 'Venue is available for booking.'
  };
}

// Tool 4: detectSchedulingConflicts
async function toolDetectSchedulingConflicts(args: { venueId: string; date: string; startTime: string; endTime: string; department?: string }) {
  const availability = await toolCheckVenueAvailability({
    venueId: args.venueId,
    date: args.date,
    startTime: args.startTime,
    endTime: args.endTime
  });

  // Check college policy constraints
  const matchingConstraints = COLLEGE_CONSTRAINTS.filter(c => {
    const inRange = args.date >= c.startDate && args.date <= c.endDate;
    const venueMatches = !c.venueId || c.venueId === args.venueId;
    return inRange && venueMatches;
  });

  return {
    hasConflicts: !availability.isAvailable || matchingConstraints.length > 0,
    venueConflicts: availability.conflictingBookings,
    conflictingTimeRange: availability.conflictingTimeRange,
    campusConstraints: matchingConstraints.map(c => ({
      constraintName: c.name,
      restriction: c.restriction
    })),
    recommendation: availability.isAvailable && matchingConstraints.length === 0 
      ? 'No scheduling conflicts or institutional constraints detected.' 
      : 'Conflicts detected. Suggest reallocating to an alternative hall or date.'
  };
}

// Tool 5: suggestAlternativeVenues
async function toolSuggestAlternativeVenues(args: { requiredCapacity: number; date: string; startTime: string; endTime: string; equipment?: string[] }) {
  const venues = await fetchLiveVenues();
  const events = await fetchLiveEvents();
  const targetVenue = venues.find(v => (v.capacity || 0) >= args.requiredCapacity) || venues[0];

  const validation = validateBookingAvailability(
    targetVenue,
    args.date,
    args.startTime,
    args.endTime,
    args.requiredCapacity,
    events,
    venues
  );

  return {
    alternatives: validation.suggestedAlternativeVenues,
    count: validation.suggestedAlternativeVenues.length,
    alternativeTimeSlots: validation.suggestedAlternativeTimeSlots,
    message: validation.suggestedAlternativeVenues.length > 0 
      ? `Found ${validation.suggestedAlternativeVenues.length} open campus alternative(s).` 
      : 'No alternatives with sufficient capacity found on this date.'
  };
}

// Tool 6: generateEventTimetable
async function toolGenerateEventTimetable(args: { eventName: string; date: string; startTime: string; endTime: string; requestedActivities?: string[] }) {
  const schedule = [
    { time: '09:00 - 09:45', session: 'Registration & Participant Check-in Desk', lead: 'Student Logistics Desk', location: 'Entrance Lobby' },
    { time: '09:45 - 10:30', session: 'Inaugural Address & University Welcome', lead: 'Dean & Faculty Coordinator', location: 'Main Stage' },
    { time: '10:30 - 12:30', session: 'Session 1: Keynote Presentations & Technical Briefing', lead: 'Invited Keynote Speaker', location: 'Hall Podia' },
    { time: '12:30 - 13:30', session: 'High Tea & Networking Luncheon', lead: 'Hospitality Committee', location: 'Campus Dining Courtyard' },
    { time: '13:30 - 16:00', session: 'Session 2: Hands-on Track / Hackathon / Group Activity', lead: 'Mentors & Track Leads', location: 'Breakout Arena' },
    { time: '16:00 - 16:45', session: 'Valedictory, Judge Feedback & Award Ceremony', lead: 'Organizing Committee', location: 'Main Stage' }
  ];

  return {
    eventName: args.eventName,
    date: args.date,
    totalDuration: `${args.startTime} to ${args.endTime}`,
    schedule,
    breakdownNote: 'Schedule balanced with breaks to prevent attendee fatigue.'
  };
}

// Tool 7: createEventRequest
async function toolCreateEventRequest(args: { 
  title: string; 
  department: string; 
  category: string; 
  date: string; 
  startTime: string; 
  endTime: string; 
  expectedAttendance: number; 
  venueId: string; 
  description: string; 
  equipment?: string[]; 
  facultyCoordinator: string; 
  facultyEmail: string; 
  userUid?: string;
}) {
  return venueLockManager.acquireLock(args.venueId, args.date, async () => {
    const venues = await fetchLiveVenues();
    const events = await fetchLiveEvents();
    const venue = venues.find(v => v.id === args.venueId) || venues[0];

    const validation = validateBookingAvailability(
      venue,
      args.date,
      args.startTime,
      args.endTime,
      args.expectedAttendance,
      events,
      venues
    );

    if (!validation.isAvailable) {
      return {
        success: false,
        conflict: true,
        rejectionReason: validation.rejectionReason,
        conflicts: validation.conflicts,
        conflictingTimeRange: validation.conflictingTimeRange,
        suggestedAlternativeVenues: validation.suggestedAlternativeVenues,
        suggestedAlternativeTimeSlots: validation.suggestedAlternativeTimeSlots,
        message: `Booking rejected by scheduling engine: ${validation.rejectionReason}`
      };
    }

    const newId = `evt_${Date.now()}`;
    const docRef = doc(db, 'events', newId);
    const holdDurationMs = DEFAULT_HOLD_EXPIRY_MINUTES * 60 * 1000;
    const holdExpiresAt = Date.now() + holdDurationMs;

    const eventPayload = {
      id: newId,
      title: args.title,
      department: args.department,
      category: args.category || 'Technical',
      date: args.date,
      startTime: args.startTime,
      endTime: args.endTime,
      expectedAttendance: args.expectedAttendance,
      maxCapacity: venue.capacity,
      registeredCount: 0,
      venueId: venue.id,
      venueName: venue.name,
      description: args.description,
      equipment: args.equipment || ['Acoustic PA Sound System'],
      facultyCoordinator: args.facultyCoordinator || 'Prof. Ananya Sen',
      facultyEmail: args.facultyEmail || 'ananya.sen@cse.campusflow.edu',
      organizer: 'Campus AI Agent Requisition',
      status: 'pending',
      holdExpiresAt,
      bannerUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop&q=80',
      createdAt: new Date().toISOString(),
      createdBy: args.userUid || 'agent_generated',
      createdTimestamp: serverTimestamp()
    };

    try {
      await setDoc(docRef, eventPayload);
      return {
        success: true,
        eventId: newId,
        status: 'pending',
        venueName: venue.name,
        holdExpiresAt,
        message: `Draft event request "${args.title}" successfully saved to Cloud Firestore with ID ${newId}. Slot held for ${DEFAULT_HOLD_EXPIRY_MINUTES} minutes.`
      };
    } catch (error: any) {
      console.error('Server Firestore write error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to write event document to Cloud Firestore.'
      };
    }
  });
}

// Tool 8: submitForApproval
async function toolSubmitForApproval(args: { eventId: string; userUid?: string; userName?: string; comments?: string }) {
  const approvalId = `appr_${Date.now()}`;
  try {
    // Record approval audit document
    await setDoc(doc(db, 'event_approvals', approvalId), {
      id: approvalId,
      eventId: args.eventId,
      reviewerUid: args.userUid || 'faculty_coordinator',
      reviewerName: args.userName || 'Event Convenor',
      reviewerRole: 'faculty',
      decision: 'in_review',
      comments: args.comments || 'Requisition submitted to Dean Academic Affairs for official booking.',
      reviewedAt: new Date().toISOString(),
      createdTimestamp: serverTimestamp()
    });

    // Update event status to in_review
    await updateDoc(doc(db, 'events', args.eventId), {
      status: 'in_review'
    });

    return {
      success: true,
      approvalId,
      status: 'in_review',
      message: `Event #${args.eventId} submitted to Dean approval queue.`
    };
  } catch (e: any) {
    return {
      success: false,
      error: e.message,
      message: 'Failed to update approval workflow in Firestore.'
    };
  }
}

// Tool 9: getEventStatus
async function toolGetEventStatus(args: { eventId: string }) {
  try {
    const snap = await getDoc(doc(db, 'events', args.eventId));
    if (snap.exists()) {
      const data = snap.data();
      return {
        found: true,
        eventId: snap.id,
        title: data.title,
        status: data.status,
        venueName: data.venueName,
        date: data.date,
        time: `${data.startTime} - ${data.endTime}`,
        facultyCoordinator: data.facultyCoordinator,
        registeredCount: data.registeredCount,
        rejectionReason: data.rejectionReason || null
      };
    }
  } catch (e) {
    console.warn('Get event status error:', e);
  }

  const events = await fetchLiveEvents();
  const localMatch = events.find(e => e.id === args.eventId);
  if (localMatch) {
    return {
      found: true,
      eventId: localMatch.id,
      title: localMatch.title,
      status: localMatch.status,
      venueName: localMatch.venueName,
      date: localMatch.date,
      time: `${localMatch.startTime} - ${localMatch.endTime}`
    };
  }

  return { found: false, message: `Event ID ${args.eventId} not found.` };
}

// Function Declarations for Gemini
const functionDeclarations: FunctionDeclaration[] = [
  {
    name: 'parseEventRequest',
    description: 'Extract event parameters (name, department, date, start time, end time, participants, venue needs, equipment) from natural language.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Natural language description of the requested event' }
      },
      required: ['query']
    }
  },
  {
    name: 'getAvailableVenues',
    description: 'Retrieve real venues from Firestore that meet requested capacity and venue type requirements.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        minCapacity: { type: Type.NUMBER, description: 'Minimum required audience seating capacity' },
        venueType: { type: Type.STRING, description: 'Optional venue category (Auditorium, Seminar Hall, Arena, Studio)' }
      },
      required: ['minCapacity']
    }
  },
  {
    name: 'checkVenueAvailability',
    description: 'Check whether a campus venue has any approved or active booking overlapping the requested date and time interval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        venueId: { type: Type.STRING, description: 'Unique venue ID' },
        date: { type: Type.STRING, description: 'Event date in YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Start time in HH:MM' },
        endTime: { type: Type.STRING, description: 'End time in HH:MM' }
      },
      required: ['venueId', 'date', 'startTime', 'endTime']
    }
  },
  {
    name: 'detectSchedulingConflicts',
    description: 'Detect overlapping venue bookings and check configurable college scheduling constraints (such as exam weeks, convocation rehearsals, or maintenance periods).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        venueId: { type: Type.STRING, description: 'Target venue ID' },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Start time in HH:MM' },
        endTime: { type: Type.STRING, description: 'End time in HH:MM' },
        department: { type: Type.STRING, description: 'Hosting department name' }
      },
      required: ['venueId', 'date', 'startTime', 'endTime']
    }
  },
  {
    name: 'suggestAlternativeVenues',
    description: 'Recommend alternative campus venues with sufficient capacity and required facilities when the primary venue is unavailable.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        requiredCapacity: { type: Type.NUMBER, description: 'Required minimum seating' },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Start time in HH:MM' },
        endTime: { type: Type.STRING, description: 'End time in HH:MM' }
      },
      required: ['requiredCapacity', 'date', 'startTime', 'endTime']
    }
  },
  {
    name: 'generateEventTimetable',
    description: 'Generate a chronological draft schedule using event duration, requested activities, breaks, and available time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventName: { type: Type.STRING, description: 'Name of the event' },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Start time in HH:MM' },
        endTime: { type: Type.STRING, description: 'End time in HH:MM' }
      },
      required: ['eventName', 'date', 'startTime', 'endTime']
    }
  },
  {
    name: 'createEventRequest',
    description: 'Save a draft event request into the Cloud Firestore events collection after validating information.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Official event title' },
        department: { type: Type.STRING, description: 'Academic department' },
        category: { type: Type.STRING, description: 'Category (Technical, Cultural, Sports, Workshop, etc.)' },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD' },
        startTime: { type: Type.STRING, description: 'Start time in HH:MM' },
        endTime: { type: Type.STRING, description: 'End time in HH:MM' },
        expectedAttendance: { type: Type.NUMBER, description: 'Expected attendees' },
        venueId: { type: Type.STRING, description: 'Allocated venue ID' },
        description: { type: Type.STRING, description: 'Event description' },
        facultyCoordinator: { type: Type.STRING, description: 'Faculty coordinator name' },
        facultyEmail: { type: Type.STRING, description: 'Faculty email' }
      },
      required: ['title', 'department', 'date', 'startTime', 'endTime', 'expectedAttendance', 'venueId']
    }
  },
  {
    name: 'submitForApproval',
    description: 'Submit an event request to the appropriate administrative review and signoff workflow.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'Target event ID to submit' },
        comments: { type: Type.STRING, description: 'Remarks or endorsement rationale' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'getEventStatus',
    description: 'Retrieve current status and approval logs of an event from Cloud Firestore.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'Target event ID' }
      },
      required: ['eventId']
    }
  }
];

// Execute tool dispatch
async function executeTool(name: string, args: any, user: any): Promise<any> {
  switch (name) {
    case 'parseEventRequest':
      return await toolParseEventRequest(args);
    case 'getAvailableVenues':
      return await toolGetAvailableVenues(args);
    case 'checkVenueAvailability':
      return await toolCheckVenueAvailability(args);
    case 'detectSchedulingConflicts':
      return await toolDetectSchedulingConflicts(args);
    case 'suggestAlternativeVenues':
      return await toolSuggestAlternativeVenues(args);
    case 'generateEventTimetable':
      return await toolGenerateEventTimetable(args);
    case 'createEventRequest':
      return await toolCreateEventRequest({ ...args, userUid: user?.id });
    case 'submitForApproval':
      return await toolSubmitForApproval({ ...args, userUid: user?.id, userName: user?.name });
    case 'getEventStatus':
      return await toolGetEventStatus(args);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

const AGENT_SYSTEM_INSTRUCTION = `
You are "CampusFlow Event Agent", an authoritative, AI-powered College Event Management Agent for a premier university campus.
Your job is to assist faculty and students in structuring, checking availability, and scheduling college events.

CRITICAL OPERATIONAL RULES:
1. Always call application tools to retrieve real database data (venues, bookings, conflicts). NEVER invent venue availability or capacities.
2. Ask follow-up questions when the event date, duration, or participant count is missing.
3. Check venue availability and detect scheduling conflicts before recommending a booking.
4. Detect overlapping time intervals correctly. Reject bookings that exceed venue capacity.
5. Provide available alternatives when a venue is occupied or under maintenance.
6. Clearly distinguish AI suggestions from confirmed administrator bookings.
7. You DO NOT approve an event by yourself (only authorized administrators can approve). You submit events as 'pending' or 'in_review'.
8. Validate all tool inputs and handle errors gracefully.

MANDATORY FINAL RESPONSE FORMAT:
You MUST structure your final answer clearly addressing all 8 points:
1. Understanding of the request: (Brief summary of what the user wants to host)
2. Extracted event details: (Title, department, date, time window, expected participants, required equipment)
3. Venue availability: (Real availability status from checkVenueAvailability)
4. Scheduling conflicts: (Overlaps or campus policy constraints detected)
5. Recommended venue: (Primary recommendation or alternative with capacity fit percentage)
6. Draft timetable: (Chronological milestones, sessions, and breaks)
7. Missing information: (Any details still required from the user, or "None")
8. Next action required: (Concrete next step, e.g. "Draft requisition created #evt_xxx awaiting Dean signoff" or "Confirm date to book")
`;

// ============================================================================
// API ENDPOINTS
// ============================================================================

app.post('/api/agent/chat', async (req: Request, res: Response) => {
  if (!enforceRateLimit(req, res, 'agent_chat', 20)) return;

  const message = sanitizeText(req.body?.message, 2500);
  const history = req.body?.history;

  if (!message) {
    res.status(400).json({ success: false, error: 'Message is required' });
    return;
  }

  const toolExecutions: ToolExecution[] = [];

  try {
    const user = await resolveRequestUser(req, db, { requireAuth: false });
    const ai = getGeminiClientOrThrow();

    // Build turn contents
    const contents: any[] = [];
    if (Array.isArray(history)) {
      for (const turn of history.slice(-6)) {
        const turnText = sanitizeText(turn?.text, 2000);
        if (turnText) {
          contents.push({
            role: turn.role === 'model' || turn.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: turnText }]
          });
        }
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: message }]
    });

    // Step 1: Initial call with function declarations using gemini-4-hydrogen + retry
    let response = await executeWithRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction: AGENT_SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations }]
        }
      })
    );

    // Tool execution loop (up to 4 steps)
    let loopCount = 0;
    while (response.functionCalls && response.functionCalls.length > 0 && loopCount < 4) {
      loopCount++;
      const functionCalls = response.functionCalls;
      const functionResponseParts: any[] = [];

      for (const call of functionCalls) {
        const callName = call.name || 'unknown';
        const callArgs = call.args || {};
        const callId = call.id;

        try {
          // Enforce authenticated user for all write operations
          if ((callName === 'createEventRequest' || callName === 'submitForApproval') && !user?.uid) {
            throw new Error('Authentication required: Sign in to create or submit event requisitions.');
          }
          const result = await executeTool(callName, callArgs, user ? { ...user, id: user.uid } : undefined);
          toolExecutions.push({
            toolName: callName,
            arguments: callArgs,
            result,
            timestamp: new Date().toLocaleTimeString()
          });

          functionResponseParts.push({
            functionResponse: {
              name: callName,
              response: { result },
              ...(callId ? { id: callId } : {})
            }
          });
        } catch (toolErr: any) {
          toolExecutions.push({
            toolName: callName,
            arguments: callArgs,
            result: { error: toolErr.message },
            timestamp: new Date().toLocaleTimeString()
          });

          functionResponseParts.push({
            functionResponse: {
              name: callName,
              response: { error: toolErr.message },
              ...(callId ? { id: callId } : {})
            }
          });
        }
      }

      if (response.candidates?.[0]?.content) {
        contents.push(response.candidates[0].content);
      }
      contents.push({
        role: 'user',
        parts: functionResponseParts
      });

      response = await executeWithRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents,
          config: {
            systemInstruction: AGENT_SYSTEM_INSTRUCTION,
            tools: [{ functionDeclarations }]
          }
        })
      );
    }

    let replyText = (response.text || '').trim();
    if (!replyText) {
      const finalPromptContents = [
        ...contents,
        {
          role: 'user',
          parts: [{
            text: 'All required tool data has been collected. Provide your final response strictly following the 8 mandatory points based only on the tool results.'
          }]
        }
      ];
      const finalSummary = await executeWithRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: finalPromptContents,
          config: {
            systemInstruction: AGENT_SYSTEM_INSTRUCTION
          }
        })
      );
      replyText = (finalSummary.text || '').trim();
    }

    if (!replyText) {
      throw new AIServiceError('EMPTY_AI_RESPONSE', 502, 'Gemini agent completed tool calls without returning a summary.');
    }

    res.json({
      success: true,
      reply: replyText,
      toolCalls: toolExecutions,
      geminiConfigured: true,
      model: GEMINI_MODEL
    });
  } catch (error: any) {
    if (error instanceof AIServiceError) {
      res.status(error.statusCode).json({
        success: false,
        errorCode: error.code,
        geminiConfigured: isGeminiConfigured(),
        error: error.message,
        toolCalls: toolExecutions
      });
      return;
    }
    console.error('Agent chat error:', error?.message || error);
    res.status(502).json({
      success: false,
      errorCode: 'GEMINI_AGENT_FAILED',
      geminiConfigured: isGeminiConfigured(),
      error: error?.message || 'Agent processing failed',
      toolCalls: toolExecutions
    });
  }
});

// Tool direct endpoint
app.post('/api/agent/tools/:toolName', async (req: Request, res: Response) => {
  const toolName = String(req.params.toolName);
  const { args } = req.body;
  try {
    const isWriteTool = toolName === 'createEventRequest' || toolName === 'submitForApproval';
    const user = await resolveRequestUser(req, db, {
      requireAuth: isWriteTool,
      allowedRoles: isWriteTool ? ['admin', 'faculty'] : undefined
    });
    const result = await executeTool(toolName, args || {}, user ? { ...user, id: user.uid } : undefined);
    res.json({ success: true, toolName, result });
  } catch (e: any) {
    const statusCode = Number(e?.statusCode) || 500;
    res.status(statusCode).json({ success: false, error: e.message });
  }
});

// ============================================================================
// DEDICATED VENUE SCHEDULING ENGINE ENDPOINTS
// ============================================================================

// 1. Authoritative Server-Side Availability Validation
app.post('/api/scheduling/validate-availability', async (req: Request, res: Response) => {
  try {
    const { 
      venueId, 
      date, 
      startTime, 
      endTime, 
      expectedAttendance, 
      cleanupBufferMinutes, 
      ignoreBookingId 
    } = req.body;

    const venues = await fetchLiveVenues();
    const events = await fetchLiveEvents();
    const venue = venues.find(v => v.id === venueId);

    const result = validateBookingAvailability(
      venue,
      date,
      startTime,
      endTime,
      expectedAttendance || 100,
      events,
      venues,
      {
        cleanupBufferMinutes: cleanupBufferMinutes ?? venue?.cleanupBufferMinutes ?? DEFAULT_CLEANUP_BUFFER_MINUTES,
        ignoreBookingId
      }
    );

    res.json(result);
  } catch (err: any) {
    console.error('validate-availability error:', err);
    res.status(500).json({ error: 'Validation failed', message: err.message });
  }
});

// 2. Concurrency-Controlled Atomic Reservation
app.post('/api/scheduling/reserve', async (req: Request, res: Response) => {
  const { eventData, cleanupBufferMinutes, holdDurationMinutes } = req.body;

  if (!eventData || !eventData.venueId || !eventData.date || !eventData.startTime || !eventData.endTime) {
    res.status(400).json({ error: 'Missing required event fields (venueId, date, startTime, endTime)' });
    return;
  }

  const venueId = eventData.venueId;
  const date = eventData.date;

  try {
    const user = await resolveRequestUser(req, db, {
      requireAuth: true,
      allowedRoles: ['admin', 'faculty', 'student']
    });
    // Acquire safe server-side concurrency lock per venue + date
    const reservationResult = await venueLockManager.acquireLock(venueId, date, async () => {
      const venues = await fetchLiveVenues();
      const events = await fetchLiveEvents();
      const venue = venues.find(v => v.id === venueId);

      // Validate availability with latest live database state
      const validation = validateBookingAvailability(
        venue,
        date,
        eventData.startTime,
        eventData.endTime,
        eventData.expectedAttendance || 100,
        events,
        venues,
        {
          cleanupBufferMinutes: cleanupBufferMinutes ?? venue?.cleanupBufferMinutes ?? DEFAULT_CLEANUP_BUFFER_MINUTES,
          holdDurationMinutes: holdDurationMinutes ?? DEFAULT_HOLD_EXPIRY_MINUTES
        }
      );

      if (!validation.isAvailable) {
        return {
          success: false,
          conflict: true,
          status: validation.status,
          rejectionReason: validation.rejectionReason,
          validation
        };
      }

      // Concurrency check passed: create reservation record
      const newId = `evt_${Date.now()}`;
      const docRef = doc(db, 'events', newId);
      const holdDuration = (holdDurationMinutes ?? DEFAULT_HOLD_EXPIRY_MINUTES) * 60 * 1000;
      const isAdminUser = user?.role === 'admin' || user?.email === 'kameshcrazy94@gmail.com';
      const status = isAdminUser ? 'approved' : 'pending';
      const holdExpiresAt = isAdminUser ? null : (Date.now() + holdDuration);

      const payload = {
        ...eventData,
        id: newId,
        maxCapacity: venue?.capacity || eventData.maxCapacity || 500,
        venueName: venue?.name || eventData.venueName || 'Campus Venue',
        registeredCount: 0,
        status,
        holdExpiresAt,
        createdAt: new Date().toISOString(),
        createdBy: user?.uid || 'campus_user',
        createdTimestamp: serverTimestamp()
      };

      await setDoc(docRef, payload);

      // Record approval audit doc
      const approvalId = `appr_${Date.now()}`;
      await setDoc(doc(db, 'event_approvals', approvalId), {
        id: approvalId,
        eventId: newId,
        reviewerUid: user?.uid || 'submitter',
        reviewerName: user?.name || 'Requisition Submitter',
        reviewerRole: user?.role || 'faculty',
        decision: status === 'approved' ? 'approved' : 'pending',
        comments: isAdminUser 
          ? 'Direct administrative booking confirmed via scheduling engine' 
          : `Requisition hold placed; expires in ${holdDurationMinutes ?? DEFAULT_HOLD_EXPIRY_MINUTES}m awaiting Dean review`,
        reviewedAt: new Date().toISOString(),
        createdTimestamp: serverTimestamp()
      });

      // Broad notification
      const notifId = `notif_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: 'all',
        title: isAdminUser ? 'Event Confirmed & Booked' : 'New Venue Booking Hold',
        message: `"${eventData.title}" ${isAdminUser ? 'officially confirmed' : 'temporarily held'} for ${venue?.name} on ${date}.`,
        timestamp: 'Just now',
        type: 'approval',
        read: false,
        eventId: newId,
        createdTimestamp: serverTimestamp()
      });

      return {
        success: true,
        eventId: newId,
        status,
        holdExpiresAt,
        validation
      };
    });

    if (!reservationResult.success) {
      res.status(409).json(reservationResult);
      return;
    }

    res.status(201).json(reservationResult);
  } catch (err: any) {
    console.error('Reservation error:', err);
    res.status(500).json({ error: 'Reservation failed', message: err.message });
  }
});

// 3. Admin Approval Re-Verification Endpoint (Requirement 9)
app.post('/api/scheduling/approve', async (req: Request, res: Response) => {
  const { eventId, reviewer, reason, cleanupBufferMinutes } = req.body;

  if (!eventId) {
    res.status(400).json({ error: 'eventId is required' });
    return;
  }

  try {
    const verifiedAdmin = await resolveRequestUser(req, db, {
      requireAuth: true,
      allowedRoles: ['admin']
    });
    const eventSnap = await getDoc(doc(db, 'events', eventId));
    if (!eventSnap.exists()) {
      res.status(404).json({ error: `Event ${eventId} not found in database.` });
      return;
    }

    const eventData = eventSnap.data();
    const venueId = eventData.venueId;
    const date = eventData.date;

    // Check availability again when an administrator approves a request (Requirement 9)
    const approvalResult = await venueLockManager.acquireLock(venueId, date, async () => {
      const venues = await fetchLiveVenues();
      const events = await fetchLiveEvents();
      const venue = venues.find(v => v.id === venueId);

      const validation = validateBookingAvailability(
        venue,
        date,
        eventData.startTime,
        eventData.endTime,
        eventData.expectedAttendance || 100,
        events,
        venues,
        {
          ignoreBookingId: eventId,
          cleanupBufferMinutes: cleanupBufferMinutes ?? venue?.cleanupBufferMinutes ?? DEFAULT_CLEANUP_BUFFER_MINUTES
        }
      );

      if (!validation.isAvailable) {
        return {
          success: false,
          conflict: true,
          rejectionReason: 'Intervening booking conflict detected during administrative re-verification.',
          validation
        };
      }

      // Re-verification passed: update status to approved and clear temporary hold
      await updateDoc(doc(db, 'events', eventId), {
        status: 'approved',
        holdExpiresAt: null,
        rejectionReason: null,
        approvedBy: verifiedAdmin?.name || reviewer?.name || 'Administrator',
        approvedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        updatedTimestamp: serverTimestamp()
      });

      // Record approval audit record
      const approvalId = `appr_${Date.now()}`;
      await setDoc(doc(db, 'event_approvals', approvalId), {
        id: approvalId,
        eventId,
        reviewerUid: verifiedAdmin?.uid || reviewer?.uid || 'admin',
        reviewerName: verifiedAdmin?.name || reviewer?.name || 'Dean of Academic Affairs',
        reviewerRole: 'admin',
        decision: 'approved',
        comments: reason || 'Booking approved following strict server-side re-verification',
        reviewedAt: new Date().toISOString(),
        createdTimestamp: serverTimestamp()
      });

      // Notification
      const notifId = `notif_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: 'all',
        title: 'Event Booking Officially Approved',
        message: `"${eventData.title}" in ${eventData.venueName} has been officially confirmed by the administration.`,
        timestamp: 'Just now',
        type: 'approval',
        read: false,
        eventId,
        createdTimestamp: serverTimestamp()
      });

      return {
        success: true,
        eventId,
        status: 'approved',
        validation
      };
    });

    if (!approvalResult.success) {
      res.status(409).json(approvalResult);
      return;
    }

    res.json(approvalResult);
  } catch (err: any) {
    const statusCode = Number(err?.statusCode) || 500;
    console.error('Approval re-verification error:', err?.message || err);
    res.status(statusCode).json({ error: 'Approval processing failed', message: err.message });
  }
});

// ============================================================================
// STUDENT EVENT REGISTRATION SYSTEM ENDPOINTS
// ============================================================================

interface VerifiedAuthContext {
  uid: string;
  email?: string;
  role?: string;
  name?: string;
  studentId?: string;
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedAuthContext | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      }
    );
    if (!resp.ok) {
      throw new Error('Invalid or expired Firebase ID token');
    }
    const data: any = await resp.json();
    const fbUser = data?.users?.[0];
    if (!fbUser?.localId) {
      throw new Error('Firebase token verification returned no user');
    }

    let role: string | undefined;
    let name: string | undefined = fbUser.displayName;
    let studentId: string | undefined;
    try {
      const profileSnap = await getDoc(doc(db, 'users', fbUser.localId));
      if (profileSnap.exists()) {
        const profile = profileSnap.data();
        role = profile.role;
        name = profile.name || name;
        studentId = profile.studentId;
      }
    } catch {
      // Profile lookup optional
    }

    if (fbUser.email === 'kameshcrazy94@gmail.com') {
      role = 'admin';
    }

    return {
      uid: fbUser.localId,
      email: fbUser.email,
      role,
      name,
      studentId
    };
  } catch (err: any) {
    throw new Error(err?.message || 'Unauthorized: Invalid authentication token');
  }
}

// 1. Concurrency-Controlled Event Registration (Enforces auth, status, duplicates, capacity)
app.post('/api/registration/register', async (req: Request, res: Response) => {
  let verifiedAuth: VerifiedAuthContext | null = null;
  try {
    verifiedAuth = await verifyFirebaseBearerToken(req);
  } catch (authErr: any) {
    res.status(401).json({ success: false, error: authErr.message || 'Authentication failed' });
    return;
  }

  const { eventId, student, requestingUserRole } = req.body;

  if (!eventId || !student || !student.name || !student.studentId || !student.email) {
    res.status(400).json({ 
      success: false, 
      error: 'Missing required registration parameters (eventId, student.name, student.studentId, student.email)' 
    });
    return;
  }

  // Require an authenticated student identity
  const effectiveUid = verifiedAuth?.uid || student.uid;
  const effectiveRole = verifiedAuth?.role || requestingUserRole || 'student';
  if (!effectiveUid) {
    res.status(401).json({
      success: false,
      error: 'Authentication required: Please sign in as a student to register for events.'
    });
    return;
  }
  if (effectiveRole !== 'student') {
    res.status(403).json({
      success: false,
      error: 'Only authenticated student accounts can register for student event passes.'
    });
    return;
  }

  const verifiedStudent: RegistrationStudent = {
    uid: effectiveUid,
    name: student.name.trim(),
    studentId: (verifiedAuth?.studentId && verifiedAuth.studentId.trim()) ? verifiedAuth.studentId.trim() : student.studentId.trim(),
    email: (verifiedAuth?.email && verifiedAuth.email.trim()) ? verifiedAuth.email.trim() : student.email.trim(),
    department: (student.department || 'General').trim()
  };

  try {
    const result = await registrationLockManager.acquireLock(eventId, async () => {
      // 1. Fetch live event document
      const eventRef = doc(db, 'events', eventId);
      const eventSnap = await getDoc(eventRef);
      let eventData: RegistrationEvent;

      if (!eventSnap.exists()) {
        const fallbackEvent = INITIAL_EVENTS.find(e => e.id === eventId);
        if (!fallbackEvent) {
          return { success: false, status: 404, error: `Event #${eventId} not found.` };
        }
        await setDoc(eventRef, { ...fallbackEvent, createdTimestamp: serverTimestamp() });
        eventData = fallbackEvent as unknown as RegistrationEvent;
      } else {
        eventData = eventSnap.data() as RegistrationEvent;
      }

      // 2. Fetch current registrations for this event to verify capacity and duplicate
      const currentRegistrations = await fetchLiveRegistrations(eventId);

      // 3. Authoritative server-side validation
      const validation = validateEventRegistration(eventData, verifiedStudent, currentRegistrations);
      if (!validation.allowed) {
        return {
          success: false,
          status: 409,
          errorCode: validation.errorCode,
          error: validation.errorMessage,
          availableSeats: validation.availableSeats
        };
      }

      // 4. Create new registration document with deterministic clean ID
      const regId = `reg_${eventId}_${verifiedStudent.studentId.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 16);
      const qrCodeValue = `CAMPUSFLOW-${eventId.toUpperCase()}-${verifiedStudent.studentId.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`;

      const regPayload: any = {
        id: regId,
        eventId: eventData.id,
        eventTitle: eventData.title,
        eventDate: eventData.date,
        venueName: eventData.venueName || 'Campus Venue',
        studentName: verifiedStudent.name,
        studentId: verifiedStudent.studentId,
        studentUid: verifiedStudent.uid,
        studentEmail: verifiedStudent.email,
        department: verifiedStudent.department,
        registeredAt: nowIso,
        registrationTimestamp: serverTimestamp(),
        qrCodeValue,
        checkedIn: false,
        attendanceStatus: 'pending',
        checkedInAt: null
      };

      await setDoc(doc(db, 'registrations', regId), regPayload);

      // 5. Atomically increment registered count on event
      await updateDoc(eventRef, {
        registeredCount: increment(1),
        updatedAt: new Date().toISOString()
      });

      // 6. User confirmation notification
      const notifId = `notif_reg_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: verifiedStudent.uid || 'all',
        title: 'Event Registration Confirmed',
        message: `Your seat has been confirmed for "${eventData.title}". Digital Pass ID: ${qrCodeValue}`,
        timestamp: 'Just now',
        type: 'info',
        read: false,
        eventId,
        createdTimestamp: serverTimestamp()
      });

      return {
        success: true,
        status: 201,
        registration: regPayload,
        remainingSeats: Math.max(0, (eventData.maxCapacity || 0) - ((eventData.registeredCount || 0) + 1))
      };
    });

    if (!result.success) {
      res.status(result.status || 400).json(result);
      return;
    }

    res.status(201).json(result);
  } catch (err: any) {
    console.error('Registration processing error:', err);
    res.status(500).json({ success: false, error: 'Registration failed', message: err.message });
  }
});

// 2. Cancellation Endpoint with Event Rules Validation & Seat Release
app.post('/api/registration/cancel', async (req: Request, res: Response) => {
  let verifiedAuth: VerifiedAuthContext | null = null;
  try {
    verifiedAuth = await verifyFirebaseBearerToken(req);
  } catch (authErr: any) {
    res.status(401).json({ success: false, error: authErr.message || 'Authentication failed' });
    return;
  }

  const { registrationId, requestingUser } = req.body;

  if (!registrationId || (!requestingUser && !verifiedAuth)) {
    res.status(400).json({ success: false, error: 'registrationId and authenticated requestingUser are required' });
    return;
  }

  const effectiveUser = {
    uid: verifiedAuth?.uid || requestingUser?.uid,
    email: verifiedAuth?.email || requestingUser?.email,
    studentId: verifiedAuth?.studentId || requestingUser?.studentId,
    role: verifiedAuth?.role || requestingUser?.role
  };

  if (!effectiveUser.uid && !effectiveUser.email && !effectiveUser.studentId) {
    res.status(401).json({ success: false, error: 'Authentication required to cancel registration.' });
    return;
  }

  try {
    const regRef = doc(db, 'registrations', registrationId);
    const regSnap = await getDoc(regRef);

    if (!regSnap.exists()) {
      res.status(404).json({ success: false, error: 'Registration record not found.' });
      return;
    }

    const regData = regSnap.data() as ExistingRegistration;
    const eventSnap = await getDoc(doc(db, 'events', regData.eventId));
    const eventData = eventSnap.exists() ? (eventSnap.data() as RegistrationEvent) : null;

    // Validate cancellation eligibility & ownership rules
    const validation = validateRegistrationCancellation(regData, effectiveUser, eventData);
    if (!validation.allowed) {
      res.status(403).json({
        success: false,
        errorCode: validation.errorCode,
        error: validation.errorMessage
      });
      return;
    }

    // Acquire lock on event to update count safely
    await registrationLockManager.acquireLock(regData.eventId, async () => {
      // Delete registration doc
      await deleteDoc(regRef);

      // Decrement event registeredCount safely
      if (eventSnap.exists()) {
        const currentCount = eventData?.registeredCount || 1;
        const newCount = Math.max(0, currentCount - 1);
        await updateDoc(doc(db, 'events', regData.eventId), {
          registeredCount: newCount,
          updatedAt: new Date().toISOString()
        });
      }

      // Record cancellation audit notification
      const notifId = `notif_cancel_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid: effectiveUser.uid || 'all',
        title: 'Registration Cancelled',
        message: `Registration for "${regData.studentName}" was cancelled and the seat has been released.`,
        timestamp: 'Just now',
        type: 'info',
        read: false,
        eventId: regData.eventId,
        createdTimestamp: serverTimestamp()
      });
    });

    res.json({
      success: true,
      message: 'Registration cancelled successfully and seat released.'
    });
  } catch (err: any) {
    console.error('Cancellation error:', err);
    res.status(500).json({ success: false, error: 'Cancellation failed', message: err.message });
  }
});

// 3. Authorized Attendance Marking by Event Staff (QR token or Registration ID / Roll call)
app.post('/api/registration/mark-attendance', async (req: Request, res: Response) => {
  let verifiedAuth: VerifiedAuthContext | null = null;
  try {
    verifiedAuth = await verifyFirebaseBearerToken(req);
  } catch (authErr: any) {
    res.status(401).json({ success: false, error: authErr.message || 'Authentication failed' });
    return;
  }

  const { registrationId, qrCodeValue, eventId, staffUser, method, status } = req.body;

  if ((!registrationId && !qrCodeValue) || (!staffUser && !verifiedAuth)) {
    res.status(400).json({ success: false, error: 'registrationId (or qrCodeValue) and authorized staffUser are required.' });
    return;
  }

  const effectiveRole = verifiedAuth?.role || staffUser?.role;
  const effectiveEmail = verifiedAuth?.email || staffUser?.email;
  const effectiveUid = verifiedAuth?.uid || staffUser?.uid;
  const effectiveName = verifiedAuth?.name || staffUser?.name || effectiveUid;

  // Only authorized staff (faculty or admin) can mark attendance
  const isAuthorized = effectiveRole === 'faculty' || effectiveRole === 'admin' || effectiveEmail === 'kameshcrazy94@gmail.com';
  if (!isAuthorized) {
    res.status(403).json({
      success: false,
      error: 'Permission denied: Only faculty coordinators or administrative staff can record verified attendance.'
    });
    return;
  }

  try {
    let targetRegId = registrationId;
    let regSnap = targetRegId ? await getDoc(doc(db, 'registrations', targetRegId)) : null;

    if ((!regSnap || !regSnap.exists()) && qrCodeValue) {
      const normalizedToken = String(qrCodeValue).trim().toLowerCase();
      const regs = await fetchLiveRegistrations(eventId);
      const match = regs.find(
        (r: any) =>
          String(r.qrCodeValue || '').trim().toLowerCase() === normalizedToken ||
          String(r.studentId || '').trim().toLowerCase() === normalizedToken
      );
      if (match) {
        targetRegId = match.id;
        regSnap = await getDoc(doc(db, 'registrations', targetRegId));
      }
    }

    if (!regSnap || !regSnap.exists() || !targetRegId) {
      res.status(404).json({ success: false, error: 'Registration pass not found for the provided ID or QR token.' });
      return;
    }

    const regRef = doc(db, 'registrations', targetRegId);
    const regData = regSnap.data();
    const shouldCheckIn = status !== undefined ? status === 'checked_in' : !regData.checkedIn;
    const timestampStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

    await updateDoc(regRef, {
      checkedIn: shouldCheckIn,
      attendanceStatus: shouldCheckIn ? 'checked_in' : 'pending',
      checkedInAt: shouldCheckIn ? timestampStr : null,
      checkedInBy: shouldCheckIn ? effectiveName : null,
      attendanceMethod: shouldCheckIn ? (method || 'qr_scanner') : null
    });

    if (shouldCheckIn) {
      const attId = `att_${Date.now()}`;
      await setDoc(doc(db, 'attendance', attId), {
        id: attId,
        eventId: regData.eventId,
        registrationId: targetRegId,
        studentId: regData.studentId,
        studentName: regData.studentName,
        studentEmail: regData.studentEmail,
        department: regData.department,
        checkedInBy: effectiveUid,
        checkedInByName: effectiveName,
        checkedInAt: timestampStr,
        createdTimestamp: serverTimestamp(),
        method: method || 'qr_scanner'
      });
    }

    res.json({
      success: true,
      registrationId: targetRegId,
      checkedIn: shouldCheckIn,
      checkedInAt: shouldCheckIn ? timestampStr : null,
      studentName: regData.studentName,
      studentId: regData.studentId
    });
  } catch (err: any) {
    console.error('Attendance recording error:', err);
    res.status(500).json({ success: false, error: 'Attendance recording failed', message: err.message });
  }
});

// 4. Authorized Participant Roster Export Endpoint (JSON or CSV)
app.get('/api/registration/roster/:eventId', async (req: Request, res: Response) => {
  let verifiedAuth: VerifiedAuthContext | null = null;
  try {
    verifiedAuth = await verifyFirebaseBearerToken(req);
  } catch (authErr: any) {
    res.status(401).json({ success: false, error: authErr.message || 'Authentication failed' });
    return;
  }

  const eventId = String(req.params.eventId);
  const userRole = verifiedAuth?.role || (req.query.role as string);
  const format = (req.query.format as string) || 'json';

  if (userRole !== 'faculty' && userRole !== 'admin') {
    res.status(403).json({ success: false, error: 'Only faculty coordinators and administrators can export participant rosters.' });
    return;
  }

  try {
    const registrations = await fetchLiveRegistrations(eventId);
    if (format === 'csv') {
      const header = 'Registration ID,Event ID,Student Name,Roll Number,Email,Department,Registered At,Attendance Status,Checked In At,QR Token\n';
      const rows = registrations.map((r: any) =>
        `"${r.id}","${r.eventId}","${r.studentName || ''}","${r.studentId || ''}","${r.studentEmail || ''}","${r.department || ''}","${r.registeredAt || ''}","${r.checkedIn ? 'CHECKED_IN' : 'PENDING'}","${r.checkedInAt || 'N/A'}","${r.qrCodeValue || ''}"`
      ).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="roster_${eventId}.csv"`);
      res.send(header + rows);
      return;
    }

    res.json({ success: true, count: registrations.length, roster: registrations });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Register Modular AI Intelligence, Scheduling, Budget, Volunteers, Chatbot & Feedback Routes
registerAIRoutes(app, {
  db,
  fetchLiveVenues,
  fetchLiveEvents,
  fetchLiveRegistrations
});

// Mount Vite middleware in development or serve static in production
const PORT = 3000;

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusFlow AI Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
