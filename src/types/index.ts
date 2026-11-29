export type UserRole = 'student' | 'faculty' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  avatar: string;
  studentId?: string;
  designation?: string;
  phone?: string;
  registeredEvents: string[]; // event IDs
}

export type EventStatus = 'approved' | 'pending' | 'in_review' | 'rejected' | 'completed' | 'cancelled' | 'expired';

export type EventCategory =
  | 'Technical'
  | 'Cultural'
  | 'Sports'
  | 'Workshop'
  | 'Conference'
  | 'Hackathon'
  | 'Guest Lecture'
  | 'Webinar';

export interface CampusEvent {
  id: string;
  title: string;
  department: string;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  expectedAttendance: number;
  maxCapacity: number;
  registeredCount: number;
  venueId: string;
  venueName: string;
  description: string;
  equipment: string[];
  facultyCoordinator: string;
  facultyEmail: string;
  coordinatorId?: string;
  organizer: string;
  status: EventStatus;
  bannerUrl: string;
  budget?: number;
  rejectionReason?: string;
  holdExpiresAt?: number | null;
  cleanupBufferMinutes?: number;
  approvedBy?: string;
  approvedAt?: string;
  registrationOpen?: boolean;
  allowCancellation?: boolean;
  createdAt: string;
  createdBy?: string;
  createdTimestamp?: any;
  tags?: string[];
}

export interface Venue {
  id: string;
  name: string;
  building: string;
  venueType?: string;
  capacity: number;
  facilities: string[];
  equipment?: string[];
  cleanupBufferMinutes?: number;
  currentStatus: 'available' | 'reserved' | 'maintenance';
  availabilityStatus?: 'available' | 'reserved' | 'maintenance';
  image: string;
  incharge: string;
  contactNumber: string;
}

export interface Registration {
  id: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  venueName: string;
  studentName: string;
  studentId: string;
  studentUid?: string;
  studentEmail: string;
  department: string;
  registeredAt: string;
  registrationTimestamp?: any;
  qrCodeValue: string;
  attendanceStatus?: 'pending' | 'checked_in';
  checkedIn: boolean;
  checkedInAt?: string | null;
  checkedInBy?: string | null;
  attendanceMethod?: 'qr_scanner' | 'manual_roll' | null;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'approval' | 'conflict' | 'info' | 'alert';
  read: boolean;
  eventId?: string;
  actionUrl?: string;
}

// ============================================================================
// MODULE 2: INTELLIGENT AI EVENT PLANNER (12 STRUCTURED FIELDS)
// ============================================================================
export type AIPlanSectionKey =
  | 'title'
  | 'category'
  | 'description'
  | 'objectives'
  | 'targetParticipants'
  | 'duration'
  | 'venueRequirements'
  | 'requiredResources'
  | 'activitiesAndCompetitions'
  | 'organizingCommittee'
  | 'volunteerRequirements'
  | 'riskManagement';

export interface AIEventPlan {
  id: string;
  prompt: string;
  title: string;
  category: EventCategory;
  description: string;
  objectives: string[];
  targetParticipants: string;
  expectedParticipants: number;
  duration: string;
  venueRequirements: string;
  recommendedVenueId?: string;
  recommendedVenueName?: string;
  requiredResources: string[];
  activitiesAndCompetitions: string[];
  organizingCommittee: string[];
  volunteerRequirements: string[];
  riskManagement: string[];
  estimatedBudgetInr: number;
  department?: string;
  suggestedDate?: string;
  startTime?: string;
  endTime?: string;
  status: 'draft' | 'saved' | 'published';
  publishedEventId?: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MODULE 3: AI SMART SCHEDULING SYSTEM
// ============================================================================
export interface ScheduleSession {
  id: string;
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  activityName: string;
  description: string;
  venue: string;
  venueId?: string;
  responsibleCoordinator: string;
  sessionType?: 'keynote' | 'workshop' | 'competition' | 'break' | 'logistics' | 'ceremony';
}

export interface ScheduleConflictIssue {
  sessionIndexA: number;
  sessionIndexB?: number;
  venue: string;
  timeRange: string;
  reason: string;
}

export interface EventSchedule {
  id: string;
  eventId?: string;
  eventTitle: string;
  date: string;
  startTime: string;
  endTime: string;
  participants: number;
  breakDurationMinutes: number;
  sessions: ScheduleSession[];
  conflictFreeVerified: boolean;
  conflictsDetected?: ScheduleConflictIssue[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MODULE 4: AI BUDGET INTELLIGENCE
// ============================================================================
export type BudgetCategoryKey =
  | 'venue'
  | 'food_refreshments'
  | 'transportation'
  | 'certificates'
  | 'decorations'
  | 'technical_equipment'
  | 'marketing'
  | 'prizes'
  | 'emergency_reserve';

export interface BudgetLineItem {
  key: BudgetCategoryKey;
  category: string;
  allocatedAmount: number;
  percentage: number;
  rationale: string;
  notes?: string;
}

export interface EventBudget {
  id: string;
  eventId?: string;
  eventTitle: string;
  category: EventCategory | string;
  durationHours: number;
  expectedParticipants: number;
  totalBudgetLimit: number;
  totalAllocated: number;
  remainingBudget: number;
  utilizationPercentage: number;
  withinBudget: boolean;
  facilitiesRequested: string[];
  items: BudgetLineItem[];
  recommendations: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MODULE 5: AI VOLUNTEER MANAGEMENT
// ============================================================================
export type VolunteerTeamKey =
  | 'registration'
  | 'technical_support'
  | 'hospitality'
  | 'stage_management'
  | 'marketing'
  | 'documentation'
  | 'crowd_management';

export interface AssignedVolunteer {
  name: string;
  studentId?: string;
  email?: string;
  roleLead?: boolean;
}

export interface VolunteerTeamPlan {
  teamKey: VolunteerTeamKey;
  teamName: string;
  recommendedCount: number;
  shiftWindow: string;
  responsibilities: string[];
  skillsRequired: string[];
  assignedVolunteers: AssignedVolunteer[];
  notes?: string;
}

export interface VolunteerAllocationPlan {
  id: string;
  eventId?: string;
  eventTitle: string;
  expectedParticipants: number;
  totalVolunteersRequired: number;
  teams: VolunteerTeamPlan[];
  approvalStatus: 'ai_proposed' | 'organizer_reviewed' | 'approved';
  approvedBy?: string;
  approvedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// MODULE 6 & 7: FEEDBACK & CHATBOT
// ============================================================================
export interface FeedbackEntry {
  id: string;
  eventId: string;
  eventTitle: string;
  studentUid?: string;
  studentDepartment?: string;
  rating: number; // 1 - 5
  organizationRating: number; // 1 - 5
  venueRating: number; // 1 - 5
  comment: string;
  highlights?: string;
  issuesFaced?: string;
  createdAt: string;
}

export interface FeedbackAnalysisSummary {
  id: string;
  eventId: string;
  eventTitle: string;
  totalResponses: number;
  averageRating: number;
  averageOrganizationRating: number;
  averageVenueRating: number;
  sentimentDistribution: {
    positive: number;
    neutral: number;
    negative: number;
  };
  positiveHighlights: string[];
  negativeHighlights: string[];
  commonComplaints: string[];
  organizationIssues: string[];
  improvementSuggestions: string[];
  executiveSummary: string;
  analyzedAt: string;
  analyzedBy?: string;
}

export interface ChatbotSourceRef {
  type: 'event' | 'venue' | 'schedule' | 'registration';
  id: string;
  label: string;
}

export interface ChatbotTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: ChatbotSourceRef[];
  timestamp: string;
}

export interface AIPlanResult {
  extractedRequirements: {
    title: string;
    category: EventCategory;
    department: string;
    expectedAttendance: number;
    recommendedDuration: string;
    targetAudience: string;
    keyThemes: string[];
  };
  suggestedSchedule: Array<{
    time: string;
    activity: string;
    speakerOrLead: string;
    notes: string;
  }>;
  venueRecommendations: Array<{
    venueId: string;
    venueName: string;
    fitScore: number;
    fitReason: string;
    capacityMatch: string;
  }>;
  detectedConflicts: Array<{
    severity: 'high' | 'medium' | 'low';
    message: string;
    recommendation: string;
  }>;
  equipmentChecklist: string[];
  budgetEstimate: {
    low: number;
    high: number;
    items: Array<{ category: string; amount: number }>;
  };
}

export type PageId =
  | 'login'
  | 'student-dashboard'
  | 'faculty-dashboard'
  | 'admin-dashboard'
  | 'create-event'
  | 'ai-planner'
  | 'venue-calendar'
  | 'timetable'
  | 'budget-planner'
  | 'volunteers'
  | 'feedback'
  | 'event-registration'
  | 'attendance'
  | 'notifications'
  | 'analytics';
