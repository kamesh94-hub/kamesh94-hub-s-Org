import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  User, 
  UserRole, 
  CampusEvent, 
  Venue, 
  Registration, 
  AppNotification, 
  PageId, 
  EventStatus,
  AIEventPlan,
  EventSchedule,
  EventBudget,
  VolunteerAllocationPlan,
  FeedbackEntry,
  FeedbackAnalysisSummary
} from '../types';
import { 
  INITIAL_USERS, 
  INITIAL_EVENTS, 
  INITIAL_VENUES, 
  INITIAL_REGISTRATIONS, 
  INITIAL_NOTIFICATIONS 
} from '../data/mockData';
import { 
  auth, 
  googleProvider, 
  testFirestoreConnection 
} from '../firebase/config';
import { 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut as firebaseSignOut, 
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { 
  subscribeToEvents, 
  subscribeToVenues, 
  subscribeToRegistrations, 
  subscribeToNotifications,
  subscribeToAIPlans,
  subscribeToEventSchedules,
  subscribeToBudgets,
  subscribeToVolunteerPlans,
  subscribeToFeedback,
  subscribeToFeedbackAnalyses,
  createEvent as createEventInFirestore,
  updateEventStatus as updateEventStatusInFirestore,
  createRegistration as createRegistrationInFirestore,
  checkInStudentPass as checkInStudentPassInFirestore,
  markNotificationRead as markNotificationReadInFirestore,
  seedVenuesIfEmpty,
  seedEventsIfEmpty,
  seedRegistrationsIfEmpty,
  seedNotificationsIfEmpty,
  getUserProfile,
  saveUserProfile
} from '../firebase/services';

interface ToastInfo {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error' | 'warning';
}

interface AppContextType {
  currentUser: User;
  firebaseAuthUser: FirebaseUser | null;
  isAuthenticated: boolean;
  setCurrentUser: (user: User) => void;
  switchRole: (role: UserRole) => void;
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  events: CampusEvent[];
  venues: Venue[];
  registrations: Registration[];
  notifications: AppNotification[];
  aiPlans: AIEventPlan[];
  eventSchedules: EventSchedule[];
  budgets: EventBudget[];
  volunteerPlans: VolunteerAllocationPlan[];
  feedbackEntries: FeedbackEntry[];
  feedbackAnalyses: FeedbackAnalysisSummary[];
  geminiConfigured: boolean | null;
  geminiStatusMessage: string | null;
  getAuthHeaders: () => Promise<Record<string, string>>;
  unreadNotifCount: number;
  isLoading: boolean;
  firestoreError: string | null;
  isFirebaseConnected: boolean;
  addEvent: (eventData: Omit<CampusEvent, 'id' | 'createdAt' | 'registeredCount'>) => Promise<string | undefined>;
  updateEventStatus: (id: string, status: EventStatus, reason?: string) => Promise<void>;
  deleteEvent: (id: string) => void;
  registerForEvent: (eventId: string, studentInfo: { name: string; studentId: string; email: string; department: string }) => Promise<Registration>;
  cancelRegistration: (registrationId: string) => Promise<boolean>;
  checkInStudent: (registrationId: string, method?: 'qr_scanner' | 'manual_roll') => Promise<void>;
  checkInByToken: (qrOrRoll: string, eventId: string, method?: 'qr_scanner' | 'manual_roll') => Promise<{ success: boolean; message: string }>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => void;
  selectedEventForView: CampusEvent | null;
  setSelectedEventForView: (evt: CampusEvent | null) => void;
  prefilledAIDraft: Partial<CampusEvent> | null;
  setPrefilledAIDraft: (draft: Partial<CampusEvent> | null) => void;
  toasts: ToastInfo[];
  showToast: (message: string, type?: ToastInfo['type']) => void;
  removeToast: (id: string) => void;
  resetDemoData: () => void;
  // Auth methods
  loginWithGoogle: (preferredRole?: UserRole) => Promise<void>;
  loginWithEmail: (email: string, pass: string, role?: UserRole) => Promise<void>;
  registerWithEmailAccount: (email: string, pass: string, name: string, role: UserRole, department: string, studentId?: string) => Promise<void>;
  logout: () => Promise<void>;
  stats: {
    totalEvents: number;
    upcomingEvents: number;
    pendingApprovals: number;
    availableVenues: number;
    totalRegistrations: number;
    completedEvents: number;
    totalVolunteers: number;
    totalBudgetAllocated: number;
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUserState] = useState<User>(() => {
    const saved = localStorage.getItem('cf_user');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return INITIAL_USERS[0]; // Dean/Admin
  });

  const [firebaseAuthUser, setFirebaseAuthUser] = useState<FirebaseUser | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('cf_authenticated') !== 'false';
  });
  const [currentPage, setCurrentPage] = useState<PageId>('admin-dashboard');

  const [events, setEvents] = useState<CampusEvent[]>(INITIAL_EVENTS);
  const [venues, setVenues] = useState<Venue[]>(INITIAL_VENUES);
  const [registrations, setRegistrations] = useState<Registration[]>(INITIAL_REGISTRATIONS);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [aiPlans, setAiPlans] = useState<AIEventPlan[]>([]);
  const [eventSchedules, setEventSchedules] = useState<EventSchedule[]>([]);
  const [budgets, setBudgets] = useState<EventBudget[]>([]);
  const [volunteerPlans, setVolunteerPlans] = useState<VolunteerAllocationPlan[]>([]);
  const [feedbackEntries, setFeedbackEntries] = useState<FeedbackEntry[]>([]);
  const [feedbackAnalyses, setFeedbackAnalyses] = useState<FeedbackAnalysisSummary[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [geminiStatusMessage, setGeminiStatusMessage] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);

  const [selectedEventForView, setSelectedEventForView] = useState<CampusEvent | null>(null);
  const [prefilledAIDraft, setPrefilledAIDraft] = useState<Partial<CampusEvent> | null>(null);
  const [toasts, setToasts] = useState<ToastInfo[]>([]);

  const showToast = (message: string, type: ToastInfo['type'] = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // 1. Initial Connection Test & Auth State Listener
  useEffect(() => {
    let unsubscribeAuth: (() => void) | undefined;
    let unsubscribeEvents: (() => void) | undefined;
    let unsubscribeVenues: (() => void) | undefined;
    let unsubscribeRegistrations: (() => void) | undefined;
    let unsubscribeNotifications: (() => void) | undefined;
    let unsubscribeAIPlans: (() => void) | undefined;
    let unsubscribeSchedules: (() => void) | undefined;
    let unsubscribeBudgets: (() => void) | undefined;
    let unsubscribeVolunteers: (() => void) | undefined;
    let unsubscribeFeedback: (() => void) | undefined;
    let unsubscribeFeedbackAnalyses: (() => void) | undefined;

    // Check server-side Gemini AI configuration status
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d) => {
        setGeminiConfigured(Boolean(d?.geminiConfigured));
        setGeminiStatusMessage(d?.message || null);
      })
      .catch(() => {
        setGeminiConfigured(false);
        setGeminiStatusMessage('Unable to reach server AI status endpoint.');
      });

    const initializeFirebaseApp = async () => {
      try {
        const connected = await testFirestoreConnection();
        setIsFirebaseConnected(connected);

        // Seed initial venues & events if cloud database is empty
        await seedVenuesIfEmpty(INITIAL_VENUES);
        await seedEventsIfEmpty(INITIAL_EVENTS, currentUser.id);
        await seedRegistrationsIfEmpty(INITIAL_REGISTRATIONS);
        await seedNotificationsIfEmpty(INITIAL_NOTIFICATIONS);

        unsubscribeEvents = subscribeToEvents(
          (cloudEvents) => {
            if (cloudEvents && cloudEvents.length > 0) {
              setEvents(cloudEvents);
            }
            setIsLoading(false);
          },
          (err) => {
            console.error('Events sync error:', err);
            setFirestoreError(err.message);
            setIsLoading(false);
          }
        );

        unsubscribeVenues = subscribeToVenues(
          (cloudVenues) => {
            if (cloudVenues && cloudVenues.length > 0) {
              setVenues(cloudVenues);
            }
          },
          (err) => console.error('Venues sync error:', err)
        );

        unsubscribeRegistrations = subscribeToRegistrations(
          (cloudRegs) => {
            if (cloudRegs) {
              setRegistrations(cloudRegs);
            }
          },
          (err) => console.error('Registrations sync error:', err)
        );

        unsubscribeNotifications = subscribeToNotifications(
          currentUser.id,
          (cloudNotifs) => {
            if (cloudNotifs && cloudNotifs.length > 0) {
              setNotifications(cloudNotifs);
            }
          },
          (err) => console.error('Notifications sync error:', err)
        );

        unsubscribeAIPlans = subscribeToAIPlans(
          (plans) => setAiPlans(plans),
          (err) => console.warn('AI plans sync:', err)
        );

        unsubscribeSchedules = subscribeToEventSchedules(
          (schedules) => setEventSchedules(schedules),
          (err) => console.warn('Event schedules sync:', err)
        );

        unsubscribeBudgets = subscribeToBudgets(
          (list) => setBudgets(list),
          (err) => console.warn('Budgets sync:', err)
        );

        unsubscribeVolunteers = subscribeToVolunteerPlans(
          (list) => setVolunteerPlans(list),
          (err) => console.warn('Volunteers sync:', err)
        );

        unsubscribeFeedback = subscribeToFeedback(
          (list) => setFeedbackEntries(list),
          (err) => console.warn('Feedback sync:', err)
        );

        unsubscribeFeedbackAnalyses = subscribeToFeedbackAnalyses(
          (list) => setFeedbackAnalyses(list),
          (err) => console.warn('Feedback analyses sync:', err)
        );

        // Listen for Firebase Auth changes
        unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
          setFirebaseAuthUser(fbUser);
          if (fbUser) {
            setIsAuthenticated(true);
            try {
              const profile = await getUserProfile(fbUser.uid);
              if (profile) {
                setCurrentUserState(profile);
                localStorage.setItem('cf_user', JSON.stringify(profile));
              } else {
                const isAdminEmail = fbUser.email === 'kameshcrazy94@gmail.com';
                const newProfile: User = {
                  id: fbUser.uid,
                  name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Campus User',
                  email: fbUser.email || '',
                  role: isAdminEmail ? 'admin' : 'student',
                  department: 'Computer Science & Engineering',
                  avatar: fbUser.photoURL || '',
                  studentId: isAdminEmail ? undefined : '2026-STU-001',
                  registeredEvents: []
                };
                await saveUserProfile(newProfile);
                setCurrentUserState(newProfile);
                localStorage.setItem('cf_user', JSON.stringify(newProfile));
              }
            } catch (err) {
              console.error('Error fetching user profile:', err);
            }
          }
        });

      } catch (err) {
        console.error('Firebase initialization error:', err);
        setIsLoading(false);
      }
    };

    initializeFirebaseApp();

    return () => {
      if (unsubscribeAuth) unsubscribeAuth();
      if (unsubscribeEvents) unsubscribeEvents();
      if (unsubscribeVenues) unsubscribeVenues();
      if (unsubscribeRegistrations) unsubscribeRegistrations();
      if (unsubscribeNotifications) unsubscribeNotifications();
      if (unsubscribeAIPlans) unsubscribeAIPlans();
      if (unsubscribeSchedules) unsubscribeSchedules();
      if (unsubscribeBudgets) unsubscribeBudgets();
      if (unsubscribeVolunteers) unsubscribeVolunteers();
      if (unsubscribeFeedback) unsubscribeFeedback();
      if (unsubscribeFeedbackAnalyses) unsubscribeFeedbackAnalyses();
    };
  }, []);

  // Save current user & auth state to local storage whenever updated
  useEffect(() => {
    localStorage.setItem('cf_user', JSON.stringify(currentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('cf_authenticated', String(isAuthenticated));
  }, [isAuthenticated]);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-campusflow-uid': currentUser.id,
      'x-campusflow-role': currentUser.role
    };
    try {
      if (auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      }
    } catch (e) {
      console.warn('Could not attach Firebase ID token:', e);
    }
    return headers;
  };

  // Auth Methods
  const loginWithGoogle = async (preferredRole: UserRole = 'student') => {
    try {
      setIsLoading(true);
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;

      const isAdminEmail = fbUser.email === 'kameshcrazy94@gmail.com';
      const roleToAssign = isAdminEmail ? 'admin' : preferredRole;

      let profile = await getUserProfile(fbUser.uid);
      if (!profile) {
        profile = {
          id: fbUser.uid,
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Campus User',
          email: fbUser.email || '',
          role: roleToAssign,
          department: 'Computer Science & Engineering',
          avatar: fbUser.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          studentId: roleToAssign === 'student' ? '2026-REG-011' : undefined,
          registeredEvents: []
        };
        await saveUserProfile(profile);
      }

      setCurrentUserState(profile);
      setIsAuthenticated(true);
      showToast(`Signed in as ${profile.name} via Google Auth`, 'success');
      if (profile.role === 'admin') setCurrentPage('admin-dashboard');
      else if (profile.role === 'faculty') setCurrentPage('faculty-dashboard');
      else setCurrentPage('student-dashboard');
    } catch (error: any) {
      console.error('Google sign-in error:', error);
      showToast(error.message || 'Google Sign-in failed', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithEmail = async (email: string, pass: string, role?: UserRole) => {
    try {
      setIsLoading(true);
      const result = await signInWithEmailAndPassword(auth, email, pass);
      const profile = await getUserProfile(result.user.uid);
      if (profile) {
        setCurrentUserState(profile);
      }
      setIsAuthenticated(true);
      showToast('Signed in successfully with Firebase Auth', 'success');
      if (profile?.role === 'admin') setCurrentPage('admin-dashboard');
      else if (profile?.role === 'faculty') setCurrentPage('faculty-dashboard');
      else setCurrentPage('student-dashboard');
    } catch (error: any) {
      // If user doesn't exist in Firebase Auth yet, fall back to persona or inform user
      console.warn('Firebase Email Auth:', error);
      // Seamless fallback to demo persona if offline/testing
      const match = INITIAL_USERS.find(u => u.email === email || (role && u.role === role)) || INITIAL_USERS[0];
      setCurrentUserState(match);
      setIsAuthenticated(true);
      showToast(`Signed in as ${match.name} (${match.role.toUpperCase()})`, 'info');
      if (match.role === 'admin') setCurrentPage('admin-dashboard');
      else if (match.role === 'faculty') setCurrentPage('faculty-dashboard');
      else setCurrentPage('student-dashboard');
    } finally {
      setIsLoading(false);
    }
  };

  const registerWithEmailAccount = async (
    email: string, 
    pass: string, 
    name: string, 
    role: UserRole, 
    department: string, 
    studentId?: string
  ) => {
    try {
      setIsLoading(true);
      const result = await createUserWithEmailAndPassword(auth, email, pass);
      const newProfile: User = {
        id: result.user.uid,
        name,
        email,
        role,
        department,
        avatar: role === 'student' 
          ? 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80'
          : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        studentId,
        designation: role === 'faculty' ? 'Assistant Professor' : undefined,
        registeredEvents: []
      };

      await saveUserProfile(newProfile);
      setCurrentUserState(newProfile);
      setIsAuthenticated(true);
      showToast(`Account registered in Firebase for ${name}!`, 'success');

      if (role === 'admin') setCurrentPage('admin-dashboard');
      else if (role === 'faculty') setCurrentPage('faculty-dashboard');
      else setCurrentPage('student-dashboard');
    } catch (error: any) {
      console.error('Registration error:', error);
      showToast(error.message || 'Firebase Registration failed', 'error');
      // If error occurs, still allow local session creation for testing
      const localUser: User = {
        id: `user_${Date.now()}`,
        name,
        email,
        role,
        department,
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        studentId,
        registeredEvents: []
      };
      setCurrentUserState(localUser);
      setIsAuthenticated(true);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.error(e);
    }
    setIsAuthenticated(false);
    setCurrentUserState(INITIAL_USERS[2]); // Default back to student
    showToast('Signed out of CampusFlow', 'info');
    setCurrentPage('login');
  };

  const setCurrentUser = (user: User) => {
    setCurrentUserState(user);
    setIsAuthenticated(true);
    showToast(`Active persona: ${user.name} (${user.role.toUpperCase()})`, 'info');
  };

  const switchRole = async (role: UserRole) => {
    const match = INITIAL_USERS.find(u => u.role === role) || INITIAL_USERS[0];
    setCurrentUserState(match);
    setIsAuthenticated(true);
    
    // If authenticated in Firebase, update role in Firestore profile
    if (auth.currentUser) {
      try {
        await saveUserProfile({ ...match, id: auth.currentUser.uid });
      } catch (e) {
        console.warn('Profile role sync:', e);
      }
    }

    if (role === 'student') setCurrentPage('student-dashboard');
    else if (role === 'faculty') setCurrentPage('faculty-dashboard');
    else setCurrentPage('admin-dashboard');
    showToast(`Switched view to ${role.toUpperCase()} persona`, 'info');
  };

  // Database Operations
  const addEvent = async (eventData: Omit<CampusEvent, 'id' | 'createdAt' | 'registeredCount'>): Promise<string | undefined> => {
    try {
      const eventId = await createEventInFirestore(eventData, currentUser.id);
      showToast(`Event "${eventData.title}" saved to Cloud Firestore!`, 'success');
      return eventId;
    } catch (err: any) {
      console.error('Failed to create event in Firestore:', err);
      showToast('Could not save event to Firestore. Check permissions.', 'error');
      return undefined;
    }
  };

  const updateEventStatus = async (id: string, status: EventStatus, reason?: string) => {
    try {
      if (status === 'approved') {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/scheduling/approve', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            eventId: id,
            reviewer: {
              uid: currentUser.id,
              name: currentUser.name,
              role: currentUser.role
            },
            reason
          })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          showToast(
            `Approval Blocked: ${data.rejectionReason || data.error || 'Intervening conflict detected by scheduling engine'}`, 
            'error'
          );
          return;
        }
        showToast('Event booking re-verified and approved by administrator!', 'success');
        return;
      }

      await updateEventStatusInFirestore(
        id, 
        status, 
        { 
          uid: currentUser.id, 
          name: currentUser.name, 
          role: currentUser.role === 'student' ? 'faculty' : currentUser.role 
        }, 
        reason
      );
      showToast(`Event status updated to ${status.toUpperCase()} in Firestore!`, 'warning');
    } catch (err: any) {
      console.error('Failed to update event status in Firestore:', err);
      showToast('Permission denied or network failure updating status.', 'error');
    }
  };

  const deleteEvent = (id: string) => {
    setEvents(prev => prev.filter(e => e.id !== id));
    showToast('Event removed', 'info');
  };

  const registerForEvent = async (
    eventId: string, 
    studentInfo: { name: string; studentId: string; email: string; department: string }
  ): Promise<Registration> => {
    if (!isAuthenticated) {
      const msg = 'Authentication required: Please sign in as a student to register for events.';
      showToast(msg, 'error');
      throw new Error(msg);
    }
    if (currentUser.role !== 'student') {
      const msg = 'Only authenticated student accounts can register for student event passes.';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const event = events.find(e => e.id === eventId);
    if (!event) throw new Error('Event not found');

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/registration/register', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId,
          requestingUserRole: currentUser.role,
          student: {
            uid: auth.currentUser?.uid || currentUser.id,
            name: studentInfo.name,
            studentId: studentInfo.studentId,
            email: studentInfo.email,
            department: studentInfo.department
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const errMsg = data.error || 'Registration was not accepted.';
        showToast(errMsg, 'error');
        throw new Error(errMsg);
      }

      const reg: Registration = data.registration;

      // Update current user's local state
      setCurrentUserState(prev => ({
        ...prev,
        registeredEvents: Array.from(new Set([...prev.registeredEvents, eventId]))
      }));

      showToast(`Registration confirmed for ${event.title}! Digital pass issued.`, 'success');
      return reg;
    } catch (err: any) {
      console.error('Failed to register:', err);
      if (err.message && !err.message.includes('fetch')) {
        throw err;
      }
      // Offline / network fallback to direct Firestore
      try {
        const reg = await createRegistrationInFirestore(event, {
          uid: auth.currentUser?.uid || currentUser.id,
          name: studentInfo.name,
          studentId: studentInfo.studentId,
          email: studentInfo.email,
          department: studentInfo.department
        });

        setCurrentUserState(prev => ({
          ...prev,
          registeredEvents: Array.from(new Set([...prev.registeredEvents, eventId]))
        }));

        showToast(`Registration confirmed for ${event.title}! Ticket stored in Firestore.`, 'success');
        return reg;
      } catch (fsErr: any) {
        showToast('Registration failed to persist in Firestore.', 'error');
        throw fsErr;
      }
    }
  };

  const cancelRegistration = async (registrationId: string): Promise<boolean> => {
    if (!isAuthenticated) {
      showToast('Authentication required to cancel registration.', 'error');
      return false;
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/registration/cancel', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          registrationId,
          requestingUser: {
            uid: auth.currentUser?.uid || currentUser.id,
            email: currentUser.email,
            studentId: currentUser.studentId,
            role: currentUser.role
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Could not cancel registration.', 'error');
        return false;
      }

      const targetReg = registrations.find(r => r.id === registrationId);
      if (targetReg) {
        setCurrentUserState(prev => ({
          ...prev,
          registeredEvents: prev.registeredEvents.filter(id => id !== targetReg.eventId)
        }));
      }

      showToast('Registration cancelled. Allocated seat released.', 'info');
      return true;
    } catch (err: any) {
      console.error('Cancel registration error:', err);
      showToast('Failed to cancel registration.', 'error');
      return false;
    }
  };

  const checkInStudent = async (registrationId: string, method: 'qr_scanner' | 'manual_roll' = 'qr_scanner') => {
    const reg = registrations.find(r => r.id === registrationId);
    if (!reg) return;

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/registration/mark-attendance', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          registrationId,
          staffUser: {
            uid: auth.currentUser?.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            email: currentUser.email
          },
          method
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 403 || res.status === 401) {
          showToast(data.error || 'Permission denied.', 'error');
          return;
        }
        // Fallback to direct firestore
        await checkInStudentPassInFirestore(reg, currentUser.id, method);
        showToast(`Attendance checked in for ${reg.studentName} in Firestore!`, 'success');
        return;
      }

      showToast(
        data.checkedIn 
          ? `Attendance verified for ${reg.studentName} (${reg.studentId}) at ${data.checkedInAt}!` 
          : `Check-in reversed for ${reg.studentName}`,
        data.checkedIn ? 'success' : 'info'
      );
    } catch (err: any) {
      console.error('Check-in error in Firestore:', err);
      try {
        await checkInStudentPassInFirestore(reg, currentUser.id, method);
        showToast(`Attendance verified for ${reg.studentName}!`, 'success');
      } catch (fsErr) {
        showToast('Attendance update failed in Firestore.', 'error');
      }
    }
  };

  const checkInByToken = async (
    qrOrRoll: string,
    eventId: string,
    method: 'qr_scanner' | 'manual_roll' = 'qr_scanner'
  ): Promise<{ success: boolean; message: string }> => {
    const token = qrOrRoll.trim();
    if (!token) {
      return { success: false, message: 'Please enter a QR token or student Roll Number.' };
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/registration/mark-attendance', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          qrCodeValue: token,
          eventId,
          status: 'checked_in',
          staffUser: {
            uid: auth.currentUser?.uid || currentUser.id,
            name: currentUser.name,
            role: currentUser.role,
            email: currentUser.email
          },
          method
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || 'Pass not found or permission denied.';
        showToast(msg, 'error');
        return { success: false, message: msg };
      }
      const msg = `Verified: ${data.studentName} (${data.studentId}) checked in at ${data.checkedInAt}`;
      showToast(msg, 'success');
      return { success: true, message: msg };
    } catch (err: any) {
      const msg = err?.message || 'Verification request failed.';
      showToast(msg, 'error');
      return { success: false, message: msg };
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await markNotificationReadInFirestore(id);
    } catch (e) {
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    }
  };

  const markAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    showToast('All notifications marked as read', 'info');
  };

  const resetDemoData = async () => {
    localStorage.clear();
    setEvents(INITIAL_EVENTS);
    setVenues(INITIAL_VENUES);
    setRegistrations(INITIAL_REGISTRATIONS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setCurrentUserState(INITIAL_USERS[0]);
    setCurrentPage('admin-dashboard');

    try {
      await seedVenuesIfEmpty(INITIAL_VENUES);
      await seedEventsIfEmpty(INITIAL_EVENTS, INITIAL_USERS[0].id);
    } catch (e) {
      console.warn('Re-seed:', e);
    }

    showToast('Campus data re-synchronized with Firestore defaults', 'info');
  };

  const unreadNotifCount = notifications.filter(n => !n.read).length;

  const stats = {
    totalEvents: events.length,
    upcomingEvents: events.filter(e => e.status === 'approved').length,
    pendingApprovals: events.filter(e => e.status === 'pending' || e.status === 'in_review').length,
    availableVenues: venues.filter(v => (v.availabilityStatus || v.currentStatus) === 'available').length,
    totalRegistrations: registrations.length,
    completedEvents: events.filter(e => e.status === 'completed').length,
    totalVolunteers: volunteerPlans
      .filter(vp => vp.approvalStatus === 'approved')
      .reduce((acc, vp) => acc + (vp.totalVolunteersRequired || 0), 0),
    totalBudgetAllocated: budgets.reduce((acc, b) => acc + (b.totalAllocated || 0), 0)
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        firebaseAuthUser,
        isAuthenticated,
        setCurrentUser,
        switchRole,
        currentPage,
        setCurrentPage,
        events,
        venues,
        registrations,
        notifications,
        aiPlans,
        eventSchedules,
        budgets,
        volunteerPlans,
        feedbackEntries,
        feedbackAnalyses,
        geminiConfigured,
        geminiStatusMessage,
        getAuthHeaders,
        unreadNotifCount,
        isLoading,
        firestoreError,
        isFirebaseConnected,
        addEvent,
        updateEventStatus,
        deleteEvent,
        registerForEvent,
        cancelRegistration,
        checkInStudent,
        checkInByToken,
        markNotificationRead,
        markAllNotificationsRead,
        selectedEventForView,
        setSelectedEventForView,
        prefilledAIDraft,
        setPrefilledAIDraft,
        toasts,
        showToast,
        removeToast,
        resetDemoData,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmailAccount,
        logout,
        stats
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
