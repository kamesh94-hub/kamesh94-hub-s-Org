import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Badge } from '../components/common/Badge';
import { EventDetailModal } from '../components/common/EventDetailModal';
import { DEPARTMENTS, EVENT_CATEGORIES } from '../data/mockData';
import { CampusEvent, EventSchedule, ScheduleSession } from '../types';
import { validateEventScheduleSessions } from '../scheduling/smartScheduleValidator';
import {
  Clock,
  Calendar,
  Search,
  AlertTriangle,
  Building2,
  Users,
  Eye,
  Download,
  Sparkles,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Loader2,
  ShieldAlert
} from 'lucide-react';

const futureDate = (daysFromNow: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
};

export const EventTimetablePage: React.FC = () => {
  const {
    events,
    venues,
    eventSchedules,
    currentUser,
    geminiConfigured,
    getAuthHeaders,
    selectedEventForView,
    setSelectedEventForView,
    showToast
  } = useApp();

  const [activeTab, setActiveTab] = useState<'smart-generator' | 'master'>('smart-generator');

  // --------------------------------------------------------------------------
  // TAB 1: AI SMART SCHEDULE GENERATOR (MODULE 3)
  // --------------------------------------------------------------------------
  const isStaff = currentUser.role === 'admin' || currentUser.role === 'faculty';

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [schedTitle, setSchedTitle] = useState('National AI & Robotics Innovation Day');
  const [schedDate, setSchedDate] = useState(futureDate(7));
  const [schedStartTime, setSchedStartTime] = useState('09:00');
  const [schedEndTime, setSchedEndTime] = useState('17:00');
  const [schedParticipants, setSchedParticipants] = useState(200);
  const [breakDurationMinutes, setBreakDurationMinutes] = useState(15);
  const [selectedVenueIds, setSelectedVenueIds] = useState<string[]>(
    venues.filter((v) => v.currentStatus !== 'maintenance').slice(0, 2).map((v) => v.id)
  );
  const [activitiesInput, setActivitiesInput] = useState(
    'Inauguration & Keynote, Technical Paper Track, Hands-on Workshop, Lunch & Networking Break, Hackathon Jury Demo, Valedictory Awards'
  );
  const [sessionRequirements, setSessionRequirements] = useState(
    'Keep main stage and breakout lab staggered with 15-minute buffers and clear coordinator ownership.'
  );

  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [draftSessions, setDraftSessions] = useState<ScheduleSession[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  const handleBindEvent = (evtId: string) => {
    setSelectedEventId(evtId);
    const evt = events.find((e) => e.id === evtId);
    if (!evt) return;
    setSchedTitle(evt.title);
    setSchedDate(evt.date);
    setSchedStartTime(evt.startTime);
    setSchedEndTime(evt.endTime);
    setSchedParticipants(evt.expectedAttendance || 150);
    if (evt.venueId) {
      setSelectedVenueIds([evt.venueId]);
    }
  };

  const toggleVenueSelection = (venueId: string) => {
    setSelectedVenueIds((prev) =>
      prev.includes(venueId) ? prev.filter((id) => id !== venueId) : [...prev, venueId]
    );
  };

  // Live programmatic overlap validation whenever organizer edits sessions
  const liveValidation = useMemo(() => {
    if (draftSessions.length === 0) return null;
    const bookingIntervals = events.map((e) => ({
      ...e,
      holdExpiresAt: e.holdExpiresAt ?? undefined,
      status: (e.status === 'completed' ? 'approved' : e.status) as
        | 'pending'
        | 'in_review'
        | 'approved'
        | 'rejected'
        | 'cancelled'
        | 'expired'
    }));
    return validateEventScheduleSessions(
      schedDate,
      schedStartTime,
      schedEndTime,
      draftSessions,
      bookingIntervals,
      selectedEventId || undefined
    );
  }, [schedDate, schedStartTime, schedEndTime, draftSessions, events, selectedEventId]);

  const handleGenerateSmartSchedule = async () => {
    if (!isStaff) {
      showToast('Switch to Faculty or Admin role to generate schedules.', 'error');
      return;
    }
    if (!schedTitle.trim() || !schedDate || schedStartTime >= schedEndTime) {
      showToast('Enter a valid event title, date, and ensure end time is after start time.', 'error');
      return;
    }

    setScheduleError(null);
    setIsGenerating(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/schedule/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId: selectedEventId || undefined,
          eventTitle: schedTitle,
          date: schedDate,
          startTime: schedStartTime,
          endTime: schedEndTime,
          participants: schedParticipants,
          breakDurationMinutes,
          venueIds: selectedVenueIds,
          activities: activitiesInput,
          sessionRequirements
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || `Server returned ${res.status}`;
        setScheduleError(msg);
        showToast(msg, 'error');
        return;
      }
      setDraftId(undefined);
      setDraftSessions(data.scheduleDraft?.sessions || []);
      if (data.validation?.valid) {
        showToast('Conflict-free AI schedule generated and verified!', 'success');
      } else {
        showToast('Schedule generated with overlap warnings — review highlighted conflicts.', 'info');
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to generate schedule.';
      setScheduleError(msg);
      showToast(msg, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSchedule = async () => {
    if (!isStaff || draftSessions.length === 0) return;
    if (liveValidation && !liveValidation.valid) {
      showToast('Resolve overlapping venue sessions or window bounds before saving.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const payload: Partial<EventSchedule> = {
        id: draftId,
        eventId: selectedEventId || undefined,
        eventTitle: schedTitle,
        date: schedDate,
        startTime: schedStartTime,
        endTime: schedEndTime,
        participants: schedParticipants,
        breakDurationMinutes,
        sessions: draftSessions
      };
      const res = await fetch('/api/ai/schedule/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ schedule: payload })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Could not save schedule.', 'error');
        return;
      }
      setDraftId(data.schedule?.id);
      showToast(`Saved verified schedule for "${schedTitle}" to Firestore.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save schedule.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const updateSession = (index: number, patch: Partial<ScheduleSession>) => {
    setDraftSessions((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, ...patch } : s))
    );
  };

  const addSessionRow = () => {
    const defaultVenue = venues.find((v) => selectedVenueIds.includes(v.id)) || venues[0];
    setDraftSessions((prev) => [
      ...prev,
      {
        id: `sess_${Date.now()}`,
        startTime: schedStartTime,
        endTime: schedEndTime,
        activityName: 'New Event Session',
        description: 'Session agenda and coordinator notes',
        venue: defaultVenue?.name || 'Main Hall',
        venueId: defaultVenue?.id,
        responsibleCoordinator: currentUser.name,
        sessionType: 'workshop'
      }
    ]);
  };

  const removeSessionRow = (index: number) => {
    setDraftSessions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const loadSavedSchedule = (saved: EventSchedule) => {
    setDraftId(saved.id);
    setSelectedEventId(saved.eventId || '');
    setSchedTitle(saved.eventTitle);
    setSchedDate(saved.date);
    setSchedStartTime(saved.startTime);
    setSchedEndTime(saved.endTime);
    setSchedParticipants(saved.participants);
    setBreakDurationMinutes(saved.breakDurationMinutes);
    setDraftSessions(saved.sessions || []);
    setActiveTab('smart-generator');
    showToast(`Loaded schedule "${saved.eventTitle}"`, 'info');
  };

  // --------------------------------------------------------------------------
  // TAB 2: MASTER CAMPUS EVENT TIMETABLE & CLASH DETECTOR
  // --------------------------------------------------------------------------
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [filterClashesOnly, setFilterClashesOnly] = useState(false);

  const isEventInClash = (event: CampusEvent) => {
    return events.some((other) => {
      if (other.id === event.id) return false;
      if (other.venueId !== event.venueId) return false;
      if (other.date !== event.date) return false;
      if (other.status === 'rejected' || other.status === 'cancelled' || other.status === 'expired') return false;
      if (event.status === 'rejected' || event.status === 'cancelled' || event.status === 'expired') return false;

      const isBefore = event.endTime <= other.startTime;
      const isAfter = event.startTime >= other.endTime;
      return !(isBefore || isAfter);
    });
  };

  const filteredEvents = events
    .filter((e) => {
      if (
        searchQuery &&
        !e.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !e.venueName.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      if (selectedDept !== 'all' && e.department !== selectedDept) return false;
      if (selectedCategory !== 'all' && e.category !== selectedCategory) return false;
      if (filterClashesOnly && !isEventInClash(e)) return false;
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <Clock className="h-3.5 w-3.5" />
            AI Smart Scheduling & Clash Engine
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Smart Event Timetable & Master Schedule
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Generate non-overlapping session timetables with Gemini, inspect venue conflicts programmatically, and manage the campus-wide calendar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
          <div className="flex bg-slate-950/90 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('smart-generator')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeTab === 'smart-generator'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Smart Scheduler
            </button>
            <button
              onClick={() => setActiveTab('master')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeTab === 'master'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Master Calendar ({events.length})
            </button>
          </div>

          <button
            onClick={() => window.print()}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Print
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: AI SMART SCHEDULE GENERATOR                                   */}
      {/* ==================================================================== */}
      {activeTab === 'smart-generator' && (
        <div className="space-y-6">
          {geminiConfigured === false && (
            <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3 text-xs text-amber-200">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-300">Gemini API Key Required for AI Generation</p>
                <p>Add GEMINI_API_KEY in AI Studio Secrets to generate AI timetables. You can still compose, validate, and save manual schedules below.</p>
              </div>
            </div>
          )}

          {/* Generator Inputs */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">Schedule Parameters & Constraints</h3>
                <p className="text-xs text-slate-400">Bind to an existing campus event or specify custom windows and break durations.</p>
              </div>
              {!isStaff && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Switch to Faculty/Admin role to generate & save schedules
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Bind to Existing Event (Optional)</label>
                <select
                  value={selectedEventId}
                  onChange={(e) => handleBindEvent(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="">-- Custom Event Schedule --</option>
                  {events.map((evt) => (
                    <option key={evt.id} value={evt.id}>
                      {evt.title} ({evt.date})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Event Title *</label>
                <input
                  type="text"
                  value={schedTitle}
                  onChange={(e) => setSchedTitle(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Event Date *</label>
                <input
                  type="date"
                  value={schedDate}
                  onChange={(e) => setSchedDate(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Start Time *</label>
                  <input
                    type="time"
                    value={schedStartTime}
                    onChange={(e) => setSchedStartTime(e.target.value)}
                    className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">End Time *</label>
                  <input
                    type="time"
                    value={schedEndTime}
                    onChange={(e) => setSchedEndTime(e.target.value)}
                    className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Participants</label>
                  <input
                    type="number"
                    min={10}
                    value={schedParticipants}
                    onChange={(e) => setSchedParticipants(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white tabular-nums focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Break (mins)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={breakDurationMinutes}
                    onChange={(e) => setBreakDurationMinutes(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white tabular-nums focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">Available Venues to Schedule Across</label>
              <div className="flex flex-wrap gap-2">
                {venues.map((v) => {
                  const selected = selectedVenueIds.includes(v.id);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => toggleVenueSelection(v.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        selected
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                      }`}
                    >
                      {v.name} (Cap: {v.capacity})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Activities & Tracks</label>
                <textarea
                  rows={2}
                  value={activitiesInput}
                  onChange={(e) => setActivitiesInput(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Session Requirements</label>
                <textarea
                  rows={2}
                  value={sessionRequirements}
                  onChange={(e) => setSessionRequirements(e.target.value)}
                  className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {scheduleError && (
              <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{scheduleError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={addSessionRow}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Add Session Manually
              </button>
              <button
                type="button"
                disabled={isGenerating || !isStaff}
                onClick={handleGenerateSmartSchedule}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-2"
              >
                {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {isGenerating ? 'Generating Schedule...' : 'Generate AI Smart Schedule'}
              </button>
            </div>
          </div>

          {/* Generated / Editable Schedule Workspace */}
          {draftSessions.length > 0 && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Editable Event Schedule ({draftSessions.length} sessions)
                  </h3>
                  {liveValidation && (
                    <div className="flex items-center gap-3 text-xs mt-1 tabular-nums">
                      <span className="text-slate-400">
                        Activity: <strong className="text-white">{liveValidation.totalActivityMinutes}m</strong>
                      </span>
                      <span className="text-slate-400">
                        Breaks: <strong className="text-cyan-300">{liveValidation.totalBreakMinutes}m</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {liveValidation?.valid ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Zero Overlaps Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Conflict / Bounds Issue
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={isSaving || !isStaff || (liveValidation !== null && !liveValidation.valid)}
                    onClick={handleSaveSchedule}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isSaving ? 'Saving...' : 'Save Verified Schedule'}
                  </button>
                </div>
              </div>

              {liveValidation && liveValidation.errors.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 space-y-1">
                  <p className="font-bold text-rose-300">Scheduling Validation Errors:</p>
                  {liveValidation.errors.map((err, i) => (
                    <p key={i}>• {err}</p>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                {draftSessions.map((sess, idx) => (
                  <div
                    key={sess.id || idx}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                      <div className="md:col-span-2 grid grid-cols-2 gap-1.5">
                        <input
                          type="time"
                          value={sess.startTime}
                          onChange={(e) => updateSession(idx, { startTime: e.target.value })}
                          className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white tabular-nums"
                        />
                        <input
                          type="time"
                          value={sess.endTime}
                          onChange={(e) => updateSession(idx, { endTime: e.target.value })}
                          className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white tabular-nums"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <input
                          type="text"
                          value={sess.activityName}
                          onChange={(e) => updateSession(idx, { activityName: e.target.value })}
                          placeholder="Activity Name"
                          className="w-full text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                        />
                      </div>

                      <div className="md:col-span-3">
                        <select
                          value={sess.venueId || ''}
                          onChange={(e) => {
                            const v = venues.find((item) => item.id === e.target.value);
                            updateSession(idx, {
                              venueId: v?.id,
                              venue: v?.name || sess.venue
                            });
                          }}
                          className="w-full text-xs px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300"
                        >
                          {venues.map((v) => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-3">
                        <input
                          type="text"
                          value={sess.responsibleCoordinator}
                          onChange={(e) => updateSession(idx, { responsibleCoordinator: e.target.value })}
                          placeholder="Responsible Coordinator"
                          className="w-full text-xs px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
                        />
                      </div>

                      <div className="md:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeSessionRow(idx)}
                          className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 border border-slate-800 text-slate-400 hover:text-rose-300"
                          aria-label="Remove session"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-10">
                        <input
                          type="text"
                          value={sess.description}
                          onChange={(e) => updateSession(idx, { description: e.target.value })}
                          placeholder="Session description..."
                          className="w-full text-xs px-3 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800 text-slate-300"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <select
                          value={sess.sessionType || 'workshop'}
                          onChange={(e) =>
                            updateSession(idx, {
                              sessionType: e.target.value as ScheduleSession['sessionType']
                            })
                          }
                          className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
                        >
                          <option value="keynote">Keynote</option>
                          <option value="workshop">Workshop</option>
                          <option value="competition">Competition</option>
                          <option value="break">Break</option>
                          <option value="logistics">Logistics</option>
                          <option value="ceremony">Ceremony</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Saved Schedules Archive */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white">Saved Event Schedules ({eventSchedules.length})</h3>
              <span className="text-xs text-slate-400">Stored in Firestore</span>
            </div>

            {eventSchedules.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center bg-slate-950/40 rounded-xl">
                No saved smart schedules yet. Generate and save a conflict-free timetable above.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {eventSchedules.map((sched) => (
                  <div
                    key={sched.id}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <h4 className="text-sm font-bold text-white truncate">{sched.eventTitle}</h4>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {sched.date} • {sched.startTime} - {sched.endTime} • {sched.sessions.length} sessions
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadSavedSchedule(sched)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-semibold shrink-0"
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: MASTER CAMPUS EVENT TIMETABLE & CLASH DETECTOR                */}
      {/* ==================================================================== */}
      {activeTab === 'master' && (
        <>
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, venue, speaker..."
                  className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="all">All Departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full text-xs px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="all">All Event Categories</option>
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <button
                onClick={() => setFilterClashesOnly(!filterClashesOnly)}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition ${
                  filterClashesOnly
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-md shadow-rose-500/10'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <AlertTriangle className={`h-4 w-4 ${filterClashesOnly ? 'text-rose-400' : 'text-slate-500'}`} />
                {filterClashesOnly ? 'Showing Conflicted Slots Only' : 'Filter Conflicts Only'}
              </button>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-cyan-400" />
                Scheduled Campus Events ({filteredEvents.length})
              </h3>
              <span className="text-xs text-slate-400">Chronological order</span>
            </div>

            <div className="space-y-3.5">
              {filteredEvents.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-950/40 rounded-xl">
                  No matching scheduled events found.
                </div>
              ) : (
                filteredEvents.map((evt) => {
                  const hasClash = isEventInClash(evt);
                  return (
                    <div
                      key={evt.id}
                      className={`p-4 rounded-xl border transition flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                        hasClash
                          ? 'bg-rose-950/20 border-rose-500/40 hover:border-rose-400'
                          : 'bg-slate-950/60 border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center shrink-0 min-w-[70px]">
                          <span className="text-[10px] text-cyan-400 uppercase font-bold block">
                            {new Date(evt.date).toLocaleDateString('en-US', { month: 'short' })}
                          </span>
                          <span className="text-lg font-extrabold text-white block tabular-nums">
                            {evt.date.split('-')[2]}
                          </span>
                          <span className="text-[9px] text-slate-400 block font-mono tabular-nums">
                            {evt.startTime}
                          </span>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge status={evt.status} size="sm" />
                            <span className="text-[11px] font-semibold text-cyan-300 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20">
                              {evt.category}
                            </span>
                            {hasClash && (
                              <span className="text-[10px] font-bold text-rose-300 bg-rose-500/20 px-2 py-0.5 rounded-full border border-rose-500/30 flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" /> Hall Clash
                              </span>
                            )}
                          </div>

                          <h4
                            onClick={() => setSelectedEventForView(evt)}
                            className="text-sm font-bold text-white hover:text-cyan-300 cursor-pointer truncate"
                          >
                            {evt.title}
                          </h4>

                          <div className="flex items-center gap-4 text-xs text-slate-400 flex-wrap tabular-nums">
                            <span className="flex items-center gap-1">
                              <Building2 className="h-3.5 w-3.5 text-slate-500" />
                              {evt.venueName}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-500" />
                              {evt.startTime} - {evt.endTime}
                            </span>
                            <span className="flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-500" />
                              Reg: {evt.registeredCount} / {evt.maxCapacity}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                        <button
                          onClick={() => setSelectedEventForView(evt)}
                          className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
                          title="Inspect Event"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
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
