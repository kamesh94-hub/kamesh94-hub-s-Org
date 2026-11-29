import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/common/StatCard';
import { SafeImage } from '../components/common/SafeImage';
import { DigitalPassModal } from '../components/common/DigitalPassModal';
import { EventDetailModal } from '../components/common/EventDetailModal';
import { Registration } from '../types';
import {
  GraduationCap,
  Calendar,
  Ticket,
  CheckCircle2,
  Sparkles,
  QrCode,
  ArrowRight,
  MapPin,
  Clock,
  AlertTriangle,
  Trash2,
  X,
  MessageSquareHeart
} from 'lucide-react';

export const StudentDashboard: React.FC = () => {
  const {
    currentUser,
    events,
    registrations,
    cancelRegistration,
    setCurrentPage,
    selectedEventForView,
    setSelectedEventForView
  } = useApp();

  const [selectedPass, setSelectedPass] = useState<Registration | null>(null);
  const [cancellingPass, setCancellingPass] = useState<Registration | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);

  const studentRegistrations = registrations.filter(
    (r) =>
      (r.studentUid && r.studentUid === currentUser.id) ||
      (currentUser.email && r.studentEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
      (currentUser.studentId && r.studentId?.toLowerCase() === currentUser.studentId.toLowerCase())
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const registeredEventIds = studentRegistrations.map((r) => r.eventId);
  const recommendedEvents = events.filter(
    (e) => e.status === 'approved' && e.registrationOpen !== false && !registeredEventIds.includes(e.id)
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Student Welcome Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#0B2545] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <SafeImage
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-16 h-16 rounded-2xl object-cover border-2 border-cyan-400 shadow-lg shrink-0"
            fallbackLabel={currentUser.name}
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 font-semibold">
                Student Portal
              </span>
              <span className="text-xs text-slate-400">
                PRN: {currentUser.studentId || '2024-AIDS-042'}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">
              Welcome back, {currentUser.name}!
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {currentUser.department} • Active Digital Passes: {studentRegistrations.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setCurrentPage('feedback')}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-semibold text-xs sm:text-sm transition flex items-center gap-2"
          >
            <MessageSquareHeart className="h-4 w-4 text-cyan-400" />
            Share Feedback
          </button>
          <button
            onClick={() => setCurrentPage('event-registration')}
            className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center gap-2"
          >
            <Ticket className="h-4 w-4" />
            Browse Events
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Active Registered Events"
          value={studentRegistrations.length}
          icon={Ticket}
          accentColor="cyan"
          subtitle="Enrolled passes issued"
        />
        <StatCard
          title="Events Attended / Checked-in"
          value={studentRegistrations.filter((r) => r.checkedIn).length}
          icon={CheckCircle2}
          accentColor="emerald"
          subtitle="Verified entry logs"
        />
        <StatCard
          title="Upcoming Open Events"
          value={recommendedEvents.length}
          icon={Calendar}
          accentColor="purple"
          subtitle="Open for enrollment"
          onClick={() => setCurrentPage('event-registration')}
        />
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Ticket className="h-5 w-5 text-cyan-400" />
                  Your Enrolled Events & Entry Passes
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Click any pass to display your digital QR entry barcode.
                </p>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-bold border border-cyan-500/30 tabular-nums">
                {studentRegistrations.length} Passes
              </span>
            </div>

            <div className="space-y-3.5">
              {studentRegistrations.length === 0 ? (
                <div className="text-center py-10 text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/80">
                  <p className="text-sm font-semibold text-white">No registrations yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Browse open campus events and register to receive your digital pass.
                  </p>
                  <button
                    onClick={() => setCurrentPage('event-registration')}
                    className="mt-3 px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-semibold"
                  >
                    Explore Campus Events
                  </button>
                </div>
              ) : (
                studentRegistrations.map((reg) => {
                  const eventMatch = events.find((e) => e.id === reg.eventId);
                  const isPastEvent = eventMatch?.date ? eventMatch.date < todayStr : false;
                  const cancellationDisallowed = eventMatch?.allowCancellation === false;
                  const canCancel = !reg.checkedIn && !isPastEvent && !cancellationDisallowed;

                  return (
                    <div
                      key={reg.id}
                      className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                            {reg.qrCodeValue.slice(0, 16)}...
                          </span>
                          {reg.checkedIn ? (
                            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Checked In{' '}
                              {reg.checkedInAt ? `(${reg.checkedInAt})` : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              Ready for Entry
                            </span>
                          )}
                        </div>

                        <h4
                          onClick={() => eventMatch && setSelectedEventForView(eventMatch)}
                          className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors cursor-pointer truncate"
                        >
                          {reg.eventTitle}
                        </h4>

                        <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap tabular-nums">
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-500" />
                            {reg.eventDate}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            {reg.venueName}
                          </span>
                          {reg.registeredAt && (
                            <span className="flex items-center gap-1 text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              Registered: {reg.registeredAt}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center flex-wrap">
                        <button
                          onClick={() => setSelectedPass(reg)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition shadow-sm"
                        >
                          <QrCode className="h-4 w-4 text-cyan-400" />
                          View Pass
                        </button>

                        {canCancel ? (
                          <button
                            onClick={() => setCancellingPass(reg)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-semibold transition"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                            Cancel
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500 px-2 py-1 rounded bg-slate-900 border border-slate-800 cursor-not-allowed">
                            {reg.checkedIn ? 'Checked In' : isPastEvent ? 'Concluded' : 'Locked'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right: Recommended Events */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-cyan-400" />
                Open Campus Events
              </h3>
              <button
                onClick={() => setCurrentPage('event-registration')}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
              >
                All Events <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {recommendedEvents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  You are registered for all currently open campus events.
                </p>
              ) : (
                recommendedEvents.slice(0, 3).map((event) => (
                  <div
                    key={event.id}
                    className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition flex items-center justify-between gap-3"
                  >
                    <SafeImage
                      src={event.bannerUrl}
                      alt={event.title}
                      className="w-14 h-14 rounded-lg object-cover shrink-0"
                      fallbackLabel={event.category}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] text-cyan-400 font-semibold">{event.category}</span>
                      <h5
                        onClick={() => setSelectedEventForView(event)}
                        className="text-xs font-bold text-white truncate cursor-pointer hover:text-cyan-300"
                      >
                        {event.title}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {event.date} • {event.venueName}
                      </p>
                    </div>
                    <button
                      onClick={() => setCurrentPage('event-registration')}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold"
                    >
                      Register
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-950/50 to-slate-900 border border-blue-500/20 text-xs space-y-1.5">
            <p className="font-bold text-white flex items-center gap-1.5">
              <GraduationCap className="h-4 w-4 text-cyan-400" /> Attendance & Feedback Policy
            </p>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              Present your digital QR pass at the auditorium check-in desk, and submit confidential event feedback afterward to help organizers improve future sessions.
            </p>
          </div>
        </div>
      </div>

      {selectedPass && <DigitalPassModal registration={selectedPass} onClose={() => setSelectedPass(null)} />}

      {selectedEventForView && (
        <EventDetailModal
          event={selectedEventForView}
          onClose={() => setSelectedEventForView(null)}
          onRegisterClick={() => setCurrentPage('event-registration')}
        />
      )}

      {cancellingPass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                <AlertTriangle className="h-5 w-5 text-rose-400" />
                Cancel Event Registration
              </div>
              <button onClick={() => setCancellingPass(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <p>Are you sure you want to cancel your seat registration for:</p>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-medium text-white space-y-1">
                <div className="font-bold text-sm text-cyan-300">{cancellingPass.eventTitle}</div>
                <div className="text-[11px] text-slate-400">
                  {cancellingPass.eventDate} • {cancellingPass.venueName}
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancellingPass(null)}
                disabled={isCancelling}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
              >
                Keep Pass
              </button>
              <button
                type="button"
                onClick={async () => {
                  setIsCancelling(true);
                  try {
                    await cancelRegistration(cancellingPass.id);
                    setCancellingPass(null);
                  } finally {
                    setIsCancelling(false);
                  }
                }}
                disabled={isCancelling}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
