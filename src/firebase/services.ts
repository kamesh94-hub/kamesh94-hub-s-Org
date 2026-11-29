import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  increment,
  writeBatch
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './config';
import { 
  CampusEvent, 
  Venue, 
  Registration, 
  AppNotification, 
  User, 
  EventStatus,
  UserRole,
  AIEventPlan,
  EventSchedule,
  EventBudget,
  VolunteerAllocationPlan,
  FeedbackEntry,
  FeedbackAnalysisSummary
} from '../types';

// ==========================================
// 1. USERS COLLECTION
// ==========================================
export async function getUserProfile(uid: string): Promise<User | null> {
  const path = `users/${uid}`;
  try {
    const docRef = doc(db, 'users', uid);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return snap.data() as User;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(user: User): Promise<void> {
  const path = `users/${user.id}`;
  try {
    const docRef = doc(db, 'users', user.id);
    await setDoc(docRef, {
      ...user,
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// 2. VENUES COLLECTION
// ==========================================
export function subscribeToVenues(
  onUpdate: (venues: Venue[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'venues';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const venues: Venue[] = [];
      snapshot.forEach(docSnap => {
        venues.push({ ...docSnap.data(), id: docSnap.id } as Venue);
      });
      onUpdate(venues);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function seedVenuesIfEmpty(initialVenues: Venue[]): Promise<void> {
  const path = 'venues';
  try {
    const snap = await getDocs(collection(db, path));
    if (snap.empty) {
      const batch = writeBatch(db);
      initialVenues.forEach(v => {
        const ref = doc(db, 'venues', v.id);
        batch.set(ref, {
          ...v,
          availabilityStatus: v.currentStatus || 'available'
        });
      });
      await batch.commit();
      console.log('Initial campus venues seeded into Firestore');
    }
  } catch (error) {
    // Non-fatal if seeding fails due to permissions
    console.warn('Venue seed check:', error);
  }
}

// ==========================================
// 3. EVENTS COLLECTION
// ==========================================
export function subscribeToEvents(
  onUpdate: (events: CampusEvent[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'events';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const events: CampusEvent[] = [];
      snapshot.forEach(docSnap => {
        events.push({ ...docSnap.data(), id: docSnap.id } as CampusEvent);
      });
      onUpdate(events);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createEvent(eventData: Omit<CampusEvent, 'id' | 'createdAt' | 'registeredCount'>, authorUid: string): Promise<string> {
  const eventId = `evt_${Date.now()}`;
  const path = `events/${eventId}`;

  try {
    const newEvent: CampusEvent = {
      ...eventData,
      id: eventId,
      registeredCount: 0,
      createdAt: new Date().toISOString(),
      tags: eventData.tags || [eventData.category, eventData.department.split(' ')[0]]
    };

    await setDoc(doc(db, 'events', eventId), {
      ...newEvent,
      createdBy: authorUid,
      createdTimestamp: serverTimestamp()
    });

    // Also record event approval submission
    await recordEventApproval({
      eventId,
      reviewerUid: authorUid,
      reviewerName: eventData.facultyCoordinator || 'Submitter',
      reviewerRole: 'faculty',
      decision: 'pending',
      comments: 'Event requisition submitted for administrative review',
      reviewedAt: new Date().toISOString()
    });

    // Notify admins
    await createNotification({
      recipientUid: 'all',
      title: 'New Event Requisition',
      message: `"${eventData.title}" requested for ${eventData.venueName} on ${eventData.date}.`,
      timestamp: 'Just now',
      type: 'approval',
      read: false,
      eventId
    });

    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEventStatus(
  eventId: string, 
  status: EventStatus, 
  reviewer: { uid: string; name: string; role: 'admin' | 'faculty' },
  reason?: string
): Promise<void> {
  const path = `events/${eventId}`;
  try {
    const updateData: Record<string, unknown> = {
      status,
      updatedAt: new Date().toISOString(),
      updatedTimestamp: serverTimestamp()
    };
    if (reason) {
      updateData.rejectionReason = reason;
    }

    await updateDoc(doc(db, 'events', eventId), updateData);

    // Record formal approval audit entry
    await recordEventApproval({
      eventId,
      reviewerUid: reviewer.uid,
      reviewerName: reviewer.name,
      reviewerRole: reviewer.role,
      decision: status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'in_review',
      comments: reason || `Event status changed to ${status}`,
      reviewedAt: new Date().toISOString()
    });

    // Dispatch notification
    await createNotification({
      recipientUid: 'all',
      title: `Event ${status.toUpperCase()}`,
      message: `Event requisition #${eventId} was marked ${status} by ${reviewer.name}.${reason ? ` Reason: ${reason}` : ''}`,
      timestamp: 'Just now',
      type: status === 'approved' ? 'approval' : 'alert',
      read: false,
      eventId
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedEventsIfEmpty(initialEvents: CampusEvent[], adminUid: string): Promise<void> {
  const path = 'events';
  try {
    const snap = await getDocs(collection(db, path));
    if (snap.empty) {
      const batch = writeBatch(db);
      initialEvents.forEach(e => {
        const ref = doc(db, 'events', e.id);
        batch.set(ref, {
          ...e,
          createdBy: adminUid,
          createdTimestamp: serverTimestamp()
        });
      });
      await batch.commit();
      console.log('Initial campus events seeded into Firestore');
    }
  } catch (error) {
    console.warn('Event seed check:', error);
  }
}

// ==========================================
// 4. REGISTRATIONS COLLECTION
// ==========================================
export function subscribeToRegistrations(
  onUpdate: (registrations: Registration[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'registrations';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const registrations: Registration[] = [];
      snapshot.forEach(docSnap => {
        registrations.push({ ...docSnap.data(), id: docSnap.id } as Registration);
      });
      onUpdate(registrations);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createRegistration(
  event: CampusEvent,
  student: { uid: string; name: string; studentId: string; email: string; department: string }
): Promise<Registration> {
  const regId = `reg_${Date.now()}`;
  const path = `registrations/${regId}`;
  const qrCodeValue = `CAMPUSFLOW-${event.id.toUpperCase()}-${student.studentId.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`;

  try {
    const registration: Registration = {
      id: regId,
      eventId: event.id,
      eventTitle: event.title,
      eventDate: event.date,
      venueName: event.venueName,
      studentName: student.name,
      studentId: student.studentId,
      studentEmail: student.email,
      department: student.department,
      registeredAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      qrCodeValue,
      checkedIn: false
    };

    // Write registration document with studentUid
    await setDoc(doc(db, 'registrations', regId), {
      ...registration,
      studentUid: student.uid,
      attendanceStatus: 'pending',
      registrationTimestamp: serverTimestamp()
    });

    // Atomically increment registeredCount on the event
    await updateDoc(doc(db, 'events', event.id), {
      registeredCount: increment(1)
    });

    return registration;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==========================================
// 5. ATTENDANCE COLLECTION
// ==========================================
export async function checkInStudentPass(
  registration: Registration,
  checkedInByUid: string,
  method: 'qr_scanner' | 'manual_roll' = 'qr_scanner'
): Promise<void> {
  const regPath = `registrations/${registration.id}`;
  const attId = `att_${Date.now()}`;
  const attPath = `attendance/${attId}`;

  try {
    const newCheckedState = !registration.checkedIn;
    const timestampStr = new Date().toISOString().replace('T', ' ').slice(0, 16);

    // Update registration document
    await updateDoc(doc(db, 'registrations', registration.id), {
      checkedIn: newCheckedState,
      attendanceStatus: newCheckedState ? 'checked_in' : 'pending',
      checkedInAt: newCheckedState ? timestampStr : null
    });

    if (newCheckedState) {
      // Create attendance audit record
      await setDoc(doc(db, 'attendance', attId), {
        id: attId,
        eventId: registration.eventId,
        registrationId: registration.id,
        studentId: registration.studentId,
        studentName: registration.studentName,
        checkedInBy: checkedInByUid,
        checkedInAt: timestampStr,
        createdTimestamp: serverTimestamp(),
        method
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, regPath);
  }
}

// ==========================================
// 6. EVENT APPROVALS COLLECTION
// ==========================================
export interface EventApprovalData {
  eventId: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerRole: 'faculty' | 'admin';
  decision: 'approved' | 'rejected' | 'in_review' | 'pending';
  comments: string;
  reviewedAt: string;
}

export async function recordEventApproval(data: EventApprovalData): Promise<void> {
  const approvalId = `appr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const path = `event_approvals/${approvalId}`;
  try {
    await setDoc(doc(db, 'event_approvals', approvalId), {
      id: approvalId,
      ...data,
      createdTimestamp: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ==========================================
// 7. NOTIFICATIONS COLLECTION
// ==========================================
export function subscribeToNotifications(
  userUid: string,
  onUpdate: (notifications: AppNotification[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'notifications';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: AppNotification[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data.recipientUid === userUid || data.recipientUid === 'all' || !data.recipientUid) {
          list.push({ ...data, id: docSnap.id } as AppNotification);
        }
      });
      // Sort newest first
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createNotification(notif: Omit<AppNotification, 'id'> & { recipientUid?: string }): Promise<void> {
  const notifId = `notif_${Date.now()}`;
  const path = `notifications/${notifId}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      ...notif,
      id: notifId,
      recipientUid: notif.recipientUid || 'all',
      createdTimestamp: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedRegistrationsIfEmpty(initialRegs: Registration[]): Promise<void> {
  const path = 'registrations';
  try {
    const snap = await getDocs(collection(db, path));
    if (snap.empty) {
      const batch = writeBatch(db);
      initialRegs.forEach(r => {
        const ref = doc(db, 'registrations', r.id);
        batch.set(ref, {
          ...r,
          studentUid: 'user_student',
          attendanceStatus: r.checkedIn ? 'checked_in' : 'pending',
          registrationTimestamp: serverTimestamp()
        });
      });
      await batch.commit();
      console.log('Initial registrations seeded into Firestore');
    }
  } catch (error) {
    console.warn('Registration seed check:', error);
  }
}

export async function seedNotificationsIfEmpty(initialNotifs: AppNotification[]): Promise<void> {
  const path = 'notifications';
  try {
    const snap = await getDocs(collection(db, path));
    if (snap.empty) {
      const batch = writeBatch(db);
      initialNotifs.forEach(n => {
        const ref = doc(db, 'notifications', n.id);
        batch.set(ref, {
          ...n,
          recipientUid: 'all',
          createdTimestamp: serverTimestamp()
        });
      });
      await batch.commit();
      console.log('Initial notifications seeded into Firestore');
    }
  } catch (error) {
    console.warn('Notifications seed check:', error);
  }
}

// ==========================================
// 8. AI PLANS COLLECTION
// ==========================================
export function subscribeToAIPlans(
  onUpdate: (plans: AIEventPlan[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'ai_plans';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: AIEventPlan[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as AIEventPlan));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

// ==========================================
// 9. EVENT SCHEDULES COLLECTION
// ==========================================
export function subscribeToEventSchedules(
  onUpdate: (schedules: EventSchedule[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'event_schedules';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: EventSchedule[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as EventSchedule));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

// ==========================================
// 10. BUDGETS COLLECTION
// ==========================================
export function subscribeToBudgets(
  onUpdate: (budgets: EventBudget[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'budgets';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: EventBudget[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as EventBudget));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

// ==========================================
// 11. VOLUNTEERS COLLECTION
// ==========================================
export function subscribeToVolunteerPlans(
  onUpdate: (plans: VolunteerAllocationPlan[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'volunteers';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: VolunteerAllocationPlan[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as VolunteerAllocationPlan));
      list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

// ==========================================
// 12. FEEDBACK & ANALYSES COLLECTIONS
// ==========================================
export function subscribeToFeedback(
  onUpdate: (entries: FeedbackEntry[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'feedback';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: FeedbackEntry[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as FeedbackEntry));
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      // Do not throw uncaught if student role is restricted by security rules
      console.warn('Feedback listener:', error?.message || error);
    }
  );
}

export function subscribeToFeedbackAnalyses(
  onUpdate: (analyses: FeedbackAnalysisSummary[]) => void,
  onError?: (err: Error) => void
) {
  const path = 'feedback_analyses';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list: FeedbackAnalysisSummary[] = [];
      snapshot.forEach(d => list.push({ ...d.data(), id: d.id } as FeedbackAnalysisSummary));
      list.sort((a, b) => (b.analyzedAt || '').localeCompare(a.analyzedAt || ''));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error as Error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}


