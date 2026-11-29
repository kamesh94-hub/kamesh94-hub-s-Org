import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Badge } from '../components/common/Badge';
import { DigitalPassModal } from '../components/common/DigitalPassModal';
import { EventDetailModal } from '../components/common/EventDetailModal';
import { CampusEvent, Registration } from '../types';
import { EVENT_CATEGORIES } from '../data/mockData';
import { 
  Ticket, Search, Calendar, MapPin, CheckCircle2, 
  Sparkles, AlertCircle, User as UserIcon, Mail, Hash,
  QrCode, Trash2, Lock, LogIn, ShieldAlert
} from 'lucide-react';

export const StudentRegistrationPage: React.FC = () => {
  const { 
    events, 
    currentUser, 
    isAuthenticated,
    switchRole,
    setCurrentPage,
    registerForEvent, 
    cancelRegistration,
    selectedEventForView, 
    setSelectedEventForView,
    registrations,
    showToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [registeringEvent, setRegisteringEvent] = useState<CampusEvent | null>(null);
  const [createdPass, setCreatedPass] = useState<Registration | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Student details form state in registration modal, synced when currentUser changes
  const [studentName, setStudentName] = useState(currentUser.name || '');
  const [studentId, setStudentId] = useState(currentUser.studentId || '');
  const [studentEmail, setStudentEmail] = useState(currentUser.email || '');
  const [department, setDepartment] = useState(currentUser.department || '');
  const [dietary, setDietary] = useState('Vegetarian');

  useEffect(() => {
    setStudentName(currentUser.name || '');
    setStudentId(currentUser.studentId || '');
    setStudentEmail(currentUser.email || '');
    setDepartment(currentUser.department || '');
  }, [currentUser]);

  const isStudentAccount = isAuthenticated && currentUser.role === 'student';
  const todayStr = new Date().toISOString().slice(0, 10);

  // Only display approved events that are open for registration
  const openEvents = events.filter(e => e.status === 'approved' && e.registrationOpen !== false);

  const filteredEvents = openEvents.filter(e => {
    if (searchQuery && !e.title.toLowerCase().includes(searchQuery.toLowerCase()) && !e.description.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (selectedCat !== 'all' && e.category !== selectedCat) return false;
    return true;
  });

  const handleOpenRegistrationModal = (event: CampusEvent) => {
    if (!isAuthenticated) {
      showToast('Please sign in with your student account to register for events.', 'warning');
      setCurrentPage('login');
      return;
    }
    if (currentUser.role !== 'student') {
      showToast('Switch to a Student account to register for event passes.', 'warning');
      return;
    }
    setRegisteringEvent(event);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringEvent || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const newRegistration = await registerForEvent(registeringEvent.id, {
        name: studentName,
        studentId,
        email: studentEmail,
        department
      });

      setRegisteringEvent(null);
      setCreatedPass(newRegistration);
    } catch (err) {
      console.error('Registration submission error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getExistingRegistration = (eventId: string): Registration | undefined => {
    return registrations.find(r => r.eventId === eventId && (
      (r.studentUid && currentUser.id && r.studentUid === currentUser.id) ||
      (currentUser.email && r.studentEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
      (currentUser.studentId && r.studentId?.toLowerCase() === currentUser.studentId.toLowerCase())
    ));
  };

  const isEnrolled = (eventId: string) => {
    return Boolean(getExistingRegistration(eventId)) || currentUser.registeredEvents.includes(eventId);
  };

  const handleQuickCancel = async (reg: Registration) => {
    setCancellingId(reg.id);
    try {
      await cancelRegistration(reg.id);
    } finally {
      setCancellingId(null);
    }
  };

  const identityLocked = isStudentAccount && Boolean(currentUser.studentId) && Boolean(currentUser.email);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#0B2545] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <Ticket className="h-3.5 w-3.5 text-cyan-400" />
            Student Enrollment Desk
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Official Campus Event Registration
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Browse published, approved events open for enrollment. Instant verifiable digital pass issuance.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-950/80 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 self-start md:self-auto">
          <Sparkles className="h-4 w-4 text-cyan-400" />
          <span>Active Passes: <strong className="text-cyan-300">{registrations.filter(r => (currentUser.id && r.studentUid === currentUser.id) || (currentUser.email && r.studentEmail?.toLowerCase() === currentUser.email.toLowerCase())).length}</strong></span>
        </div>
      </div>

      {/* Authentication / Role Notice Banner */}
      {!isAuthenticated ? (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Sign in with your authenticated student account to register for events and receive your QR pass.</span>
          </div>
          <button
            onClick={() => setCurrentPage('login')}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 self-start sm:self-auto transition"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In to Register
          </button>
        </div>
      ) : currentUser.role !== 'student' && (
        <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-cyan-400 shrink-0" />
            <span>You are currently browsing as <strong className="uppercase">{currentUser.role}</strong> ({currentUser.name}). Only authenticated student accounts can register for student passes.</span>
          </div>
          <button
            onClick={() => switchRole('student')}
            className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shrink-0 self-start sm:self-auto transition"
          >
            Switch to Student Account
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workshops, conferences, hackathons..."
            className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400 transition"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedCat('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              selectedCat === 'all'
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            All Categories
          </button>
          {EVENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                selectedCat === cat
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Event Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredEvents.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 bg-slate-900/60 rounded-2xl border border-slate-800">
            No approved events open for registration match your search criteria.
          </div>
        ) : (
          filteredEvents.map((event) => {
            const existingReg = getExistingRegistration(event.id);
            const alreadyRegistered = isEnrolled(event.id);
            const liveCount = Math.max(
              event.registeredCount || 0,
              registrations.filter(r => r.eventId === event.id).length
            );
            const isFull = liveCount >= event.maxCapacity;
            const remainingSeats = Math.max(0, event.maxCapacity - liveCount);
            const percentFilled = event.maxCapacity > 0 ? Math.min(100, Math.round((liveCount / event.maxCapacity) * 100)) : 100;
            const canCancelDirect = Boolean(
              existingReg &&
              !existingReg.checkedIn &&
              event.allowCancellation !== false &&
              event.date >= todayStr
            );

            return (
              <div
                key={event.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-cyan-500/40 rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 group"
              >
                {/* Banner Thumbnail */}
                <div className="relative h-44 overflow-hidden">
                  <img
                    src={event.bannerUrl}
                    alt={event.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3">
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md text-cyan-300 border border-cyan-500/30">
                      {event.category}
                    </span>
                  </div>
                  <div className="absolute top-3 right-3">
                    <Badge status={event.status} size="sm" />
                  </div>
                </div>

                {/* Event Body */}
                <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-400 font-medium">
                      {event.department}
                    </p>
                    <h3 
                      onClick={() => setSelectedEventForView(event)}
                      className="text-base font-bold text-white group-hover:text-cyan-300 transition-colors cursor-pointer line-clamp-2"
                    >
                      {event.title}
                    </h3>

                    <div className="space-y-1.5 text-xs text-slate-300 pt-1">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-cyan-400" />
                        <span>{event.date} • {event.startTime} - {event.endTime}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                        <span className="truncate">{event.venueName}</span>
                      </div>
                    </div>
                  </div>

                  {/* Seat capacity bar */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">
                        Registered: <strong className="text-white">{liveCount} / {event.maxCapacity}</strong>
                      </span>
                      <span className={`font-bold ${remainingSeats === 0 ? 'text-rose-400' : 'text-cyan-300'}`}>
                        {remainingSeats} seats left
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          percentFilled >= 90
                            ? 'bg-rose-500'
                            : percentFilled >= 70
                            ? 'bg-amber-400'
                            : 'bg-cyan-500'
                        }`}
                        style={{ width: `${percentFilled}%` }}
                      />
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="pt-2 space-y-2">
                    {alreadyRegistered ? (
                      <>
                        <div className="w-full py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2">
                          <CheckCircle2 className="h-4 w-4" />
                          Registered & Pass Issued
                        </div>
                        {existingReg && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => setCreatedPass(existingReg)}
                              className="flex-1 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold flex items-center justify-center gap-1 transition"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              View Pass
                            </button>
                            {canCancelDirect && (
                              <button
                                onClick={() => handleQuickCancel(existingReg)}
                                disabled={cancellingId === existingReg.id}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 text-rose-300 border border-rose-500/30 text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {cancellingId === existingReg.id ? 'Cancelling...' : 'Cancel'}
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    ) : isFull ? (
                      <div className="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 font-semibold text-xs flex items-center justify-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        Capacity Reached (Registration Closed)
                      </div>
                    ) : !isAuthenticated ? (
                      <button
                        onClick={() => setCurrentPage('login')}
                        className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-500/30 text-amber-300 font-bold text-xs transition flex items-center justify-center gap-2"
                      >
                        <LogIn className="h-4 w-4" />
                        Sign In to Register
                      </button>
                    ) : currentUser.role !== 'student' ? (
                      <button
                        onClick={() => switchRole('student')}
                        className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 text-cyan-300 font-bold text-xs transition flex items-center justify-center gap-2"
                      >
                        <Ticket className="h-4 w-4" />
                        Switch to Student to Register
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenRegistrationModal(event)}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs transition shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2"
                      >
                        <Ticket className="h-4 w-4" />
                        Register for Pass
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Registration Modal Dialog */}
      {registeringEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                  Seat Reservation Form
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {registeringEvent.title}
                </h3>
              </div>
              <button
                onClick={() => setRegisteringEvent(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Student Full Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Roll / PRN Number</span>
                    {identityLocked && <Lock className="h-3 w-3 text-cyan-400" />}
                  </label>
                  <div className="relative">
                    <Hash className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      readOnly={identityLocked}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      className={`w-full text-xs pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white ${identityLocked ? 'opacity-80 cursor-not-allowed' : ''}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-1">
                  <span>Institutional Email</span>
                  {identityLocked && <Lock className="h-3 w-3 text-cyan-400" />}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="email"
                    required
                    readOnly={identityLocked}
                    value={studentEmail}
                    onChange={(e) => setStudentEmail(e.target.value)}
                    className={`w-full text-xs pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white ${identityLocked ? 'opacity-80 cursor-not-allowed' : ''}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Refreshment / Kit Option</label>
                <select
                  value={dietary}
                  onChange={(e) => setDietary(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="Vegetarian">Vegetarian High Tea Box</option>
                  <option value="Non-Vegetarian">Non-Vegetarian High Tea Box</option>
                  <option value="Vegan">Vegan / Gluten Free</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-[11px] text-cyan-200">
                Your seat is bound to your verified student identity. Cancellation is {registeringEvent.allowCancellation === false ? 'not permitted for this event' : 'allowed prior to check-in and event start date'}.
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisteringEvent(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-cyan-500/20 transition flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Issuing Pass...
                    </>
                  ) : (
                    'Confirm & Issue Pass'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Digital Pass Preview Modal */}
      {createdPass && (
        <DigitalPassModal
          registration={createdPass}
          onClose={() => setCreatedPass(null)}
        />
      )}

      {selectedEventForView && (
        <EventDetailModal
          event={selectedEventForView}
          onClose={() => setSelectedEventForView(null)}
        />
      )}
    </div>
  );
};
