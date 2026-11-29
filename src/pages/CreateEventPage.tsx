import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { DEPARTMENTS, EVENT_CATEGORIES, EQUIPMENT_OPTIONS } from '../data/mockData';
import { EventCategory } from '../types';
import { 
  CalendarPlus, Building2, Users, Clock, AlertTriangle, 
  CheckCircle2, Sparkles, ShieldCheck, Mail, Info, Image as ImageIcon,
  Check, RefreshCw, ArrowRight, ShieldAlert, Timer
} from 'lucide-react';
import { SchedulingValidationResult, ConflictDetail } from '../scheduling/schedulingEngine';

export const CreateEventPage: React.FC = () => {
  const {
    venues,
    currentUser,
    getAuthHeaders,
    setCurrentPage,
    prefilledAIDraft,
    setPrefilledAIDraft,
    showToast
  } = useApp();

  const defaultFutureDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  };

  // Form fields
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [category, setCategory] = useState<EventCategory>('Technical');
  const [date, setDate] = useState(defaultFutureDate);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('16:00');
  const [expectedAttendance, setExpectedAttendance] = useState(150);
  const [selectedVenueId, setSelectedVenueId] = useState(venues[0]?.id || 'v_1');
  const [cleanupBufferMinutes, setCleanupBufferMinutes] = useState(0);
  const [description, setDescription] = useState('');
  const [equipment, setEquipment] = useState<string[]>([]);
  const [facultyCoordinator, setFacultyCoordinator] = useState(
    currentUser.role === 'faculty' ? currentUser.name : 'Prof. Ananya Sen'
  );
  const [facultyEmail, setFacultyEmail] = useState(
    currentUser.role === 'faculty' ? currentUser.email : 'ananya.sen@cse.campusflow.edu'
  );
  const [organizer, setOrganizer] = useState('Department Student Technical Council');
  const [budget, setBudget] = useState(25000);
  const [bannerUrl, setBannerUrl] = useState(
    'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop&q=80'
  );

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [serverValidation, setServerValidation] = useState<SchedulingValidationResult | null>(null);

  // Populate from AI draft if redirected
  useEffect(() => {
    if (prefilledAIDraft) {
      if (prefilledAIDraft.title) setTitle(prefilledAIDraft.title);
      if (prefilledAIDraft.category) setCategory(prefilledAIDraft.category);
      if (prefilledAIDraft.department) setDepartment(prefilledAIDraft.department);
      if (prefilledAIDraft.expectedAttendance) setExpectedAttendance(prefilledAIDraft.expectedAttendance);
      if (prefilledAIDraft.description) setDescription(prefilledAIDraft.description);
      if (prefilledAIDraft.venueId) setSelectedVenueId(prefilledAIDraft.venueId);
      if (prefilledAIDraft.equipment) setEquipment(prefilledAIDraft.equipment);
      if (prefilledAIDraft.budget) setBudget(prefilledAIDraft.budget);
      setPrefilledAIDraft(null); // Clear draft after loading
    }
  }, [prefilledAIDraft, setPrefilledAIDraft]);

  const selectedVenue = venues.find(v => v.id === selectedVenueId) || venues[0];

  // Debounced server-side availability check
  useEffect(() => {
    if (!selectedVenueId || !date || !startTime || !endTime) return;

    const timer = setTimeout(async () => {
      setIsValidating(true);
      try {
        const res = await fetch('/api/scheduling/validate-availability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueId: selectedVenueId,
            date,
            startTime,
            endTime,
            expectedAttendance,
            cleanupBufferMinutes
          })
        });
        if (res.ok) {
          const data: SchedulingValidationResult = await res.json();
          setServerValidation(data);
        }
      } catch (err) {
        console.warn('Availability check error:', err);
      } finally {
        setIsValidating(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [selectedVenueId, date, startTime, endTime, expectedAttendance, cleanupBufferMinutes]);

  const toggleEquipment = (item: string) => {
    if (equipment.includes(item)) {
      setEquipment(equipment.filter(e => e !== item));
    } else {
      setEquipment([...equipment, item]);
    }
  };

  const validate = () => {
    const err: { [key: string]: string } = {};
    if (!title.trim()) err.title = 'Event title is required';
    if (!date) err.date = 'Event date is required';
    if (!startTime || !endTime) err.time = 'Valid start and end times are required';
    if (startTime >= endTime) err.time = 'End time must be after start time';
    if (!expectedAttendance || expectedAttendance <= 0) err.expectedAttendance = 'Expected attendance must be greater than 0';
    if (!description.trim() || description.length < 20) err.description = 'Description must be at least 20 characters';
    if (!facultyCoordinator.trim()) err.facultyCoordinator = 'Faculty coordinator name is required';
    if (!facultyEmail || !facultyEmail.includes('@')) err.facultyEmail = 'Valid institutional coordinator email is required';
    setErrors(err);
    return Object.keys(err).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      // Call safe server-side transaction / concurrency-controlled reservation endpoint
      const headers = await getAuthHeaders();
      const res = await fetch('/api/scheduling/reserve', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventData: {
            title,
            department,
            category,
            date,
            startTime,
            endTime,
            expectedAttendance,
            maxCapacity: selectedVenue?.capacity || 500,
            venueId: selectedVenue?.id || selectedVenueId,
            venueName: selectedVenue?.name || 'Campus Venue',
            description,
            equipment,
            facultyCoordinator,
            facultyEmail,
            organizer,
            bannerUrl,
            budget,
            tags: [category, department.split(' ')[0]]
          },
          user: currentUser,
          cleanupBufferMinutes,
          holdDurationMinutes: 30
        })
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        // Concurrency conflict or validation rejection
        if (data.validation) {
          setServerValidation(data.validation);
        }
        showToast(
          `Reservation Rejected: ${data.rejectionReason || data.message || 'Conflict detected by scheduling engine'}`, 
          'error'
        );
        return;
      }

      // Success!
      if (currentUser.role === 'admin') {
        showToast(`Event #${data.eventId} officially confirmed & reserved in ${selectedVenue?.name}!`, 'success');
        setCurrentPage('admin-dashboard');
      } else {
        showToast(
          `Requisition #${data.eventId} held for 30 minutes! Forwarded to Dean for final approval.`, 
          'success'
        );
        setCurrentPage(currentUser.role === 'faculty' ? 'faculty-dashboard' : 'timetable');
      }
    } catch (err: any) {
      console.error('Reservation submit error:', err);
      showToast(`Submission failed: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-300">
      {/* Title Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <CalendarPlus className="h-3.5 w-3.5" />
            Official University Requisition
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Create Event & Venue Booking Requisition
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Submit your event proposal with authoritative server-side availability validation, timestamp checks, turnover buffer enforcement, and atomic hold protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCurrentPage('ai-planner')}
          className="self-start md:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition shadow-sm"
        >
          <Sparkles className="h-4 w-4 text-cyan-400" />
          Auto-Draft with AI
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        
        {/* Section 1: Event Identity */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Info className="h-4 w-4 text-cyan-400" />
              Event Identity & Classification
            </h3>
            <p className="text-xs text-slate-400">Core information about the proposed university activity.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Event Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. National Robotics Expo 2026 or Inter-College Tech Symposium"
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
              {errors.title && <p className="text-xs text-rose-400 mt-1">{errors.title}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Hosting Department *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Event Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Detailed Event Description *
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Provide event objectives, expected target audience, academic relevance, and chief guests..."
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
              {errors.description && <p className="text-xs text-rose-400 mt-1">{errors.description}</p>}
            </div>
          </div>
        </div>

        {/* Section 2: Venue, Timestamps & Scheduling Engine Diagnostics */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-cyan-400" />
                Venue Allocation & Timestamp Boundaries
              </h3>
              <p className="text-xs text-slate-400">Strict server-side validation against live bookings and temporary holds.</p>
            </div>
            {isValidating && (
              <span className="text-[11px] font-mono text-cyan-400 flex items-center gap-1.5 bg-cyan-950/40 px-2.5 py-1 rounded-lg border border-cyan-500/20">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Validating with Engine...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Event Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
              {errors.date && <p className="text-xs text-rose-400 mt-1">{errors.date}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Start Time *
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                End Time *
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
            </div>
            {errors.time && <div className="sm:col-span-3 text-xs text-rose-400">{errors.time}</div>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Expected Student Attendance *
              </label>
              <div className="relative">
                <Users className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="number"
                  min="10"
                  max="3000"
                  value={expectedAttendance}
                  onChange={(e) => setExpectedAttendance(Number(e.target.value))}
                  className="w-full text-xs sm:text-sm pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
                />
              </div>
              {errors.expectedAttendance && <p className="text-xs text-rose-400 mt-1">{errors.expectedAttendance}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Requested Campus Venue *
              </label>
              <select
                value={selectedVenueId}
                onChange={(e) => setSelectedVenueId(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (Max Cap: {v.capacity})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5 flex items-center justify-between">
                <span>Setup & Cleanup Buffer</span>
                <span className="text-[10px] text-cyan-400">Turnover Policy</span>
              </label>
              <select
                value={cleanupBufferMinutes}
                onChange={(e) => setCleanupBufferMinutes(Number(e.target.value))}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              >
                <option value={0}>0 Minutes (Immediate back-to-back)</option>
                <option value={15}>15 Minutes Buffer (Turnover window)</option>
                <option value={30}>30 Minutes Buffer (Full AV breakdown)</option>
              </select>
            </div>
          </div>

          {/* Server-Side Engine Diagnostics Card */}
          {serverValidation && (
            <div className="pt-2 space-y-4">
              {serverValidation.isAvailable ? (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                    <div>
                      <p className="font-bold text-white">Engine Verification Passed: Slot Fully Available</p>
                      <p className="text-[11px] text-emerald-300/90 mt-0.5">
                        {selectedVenue?.name} is verified open on {date} from {startTime} to {endTime}.
                        {cleanupBufferMinutes > 0 && ` Enforcing a ${cleanupBufferMinutes}-minute turnover buffer.`}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    Ready to Hold
                  </span>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-rose-300 text-sm">
                          Scheduling Engine Rejection: {serverValidation.status.toUpperCase().replace('_', ' ')}
                        </p>
                        {serverValidation.conflictingTimeRange && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-rose-950 text-rose-300 border border-rose-800">
                            Conflict Span: {serverValidation.conflictingTimeRange.start} - {serverValidation.conflictingTimeRange.end}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-rose-200/90 mt-1">
                        {serverValidation.message}
                      </p>
                    </div>
                  </div>

                  {/* Conflicting Booking Details */}
                  {serverValidation.conflicts.length > 0 && (
                    <div className="space-y-2 pt-1 border-t border-rose-500/20">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-rose-300">
                        Active Conflicting Reservations ({serverValidation.conflicts.length}):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {serverValidation.conflicts.map((conf: ConflictDetail, idx: number) => (
                          <div key={idx} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white truncate max-w-[180px]">{conf.title}</span>
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-rose-900/60 text-rose-300 border border-rose-700 uppercase">
                                {conf.overlapType.replace('_', ' ')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-slate-400 text-[10px]">
                              <span>Time: {conf.startTime} - {conf.endTime}</span>
                              <span className="flex items-center gap-1">
                                {conf.isTemporaryHold ? (
                                  <span className="text-amber-400 flex items-center gap-0.5">
                                    <Timer className="h-3 w-3" /> Hold
                                  </span>
                                ) : (
                                  <span className="text-emerald-400">Approved</span>
                                )}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggested Alternative Venues */}
                  {serverValidation.suggestedAlternativeVenues.length > 0 && (
                    <div className="pt-2 border-t border-rose-500/20 space-y-2">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5" />
                        Suggested Alternative Venues with Capacity & Availability:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {serverValidation.suggestedAlternativeVenues.map((alt) => (
                          <div key={alt.venueId} className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 flex flex-col justify-between gap-2">
                            <div>
                              <p className="font-bold text-white text-[11px] truncate">{alt.name}</p>
                              <p className="text-[10px] text-slate-400">{alt.building} • Cap: {alt.capacity}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedVenueId(alt.venueId)}
                              className="text-[10px] py-1 px-2 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center justify-center gap-1 transition"
                            >
                              Switch to this Venue <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Suggested Alternative Time Slots */}
                  {serverValidation.suggestedAlternativeTimeSlots.length > 0 && (
                    <div className="pt-2 border-t border-rose-500/20 space-y-2">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        Suggested Open Time Slots for {selectedVenue?.name} on {date}:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {serverValidation.suggestedAlternativeTimeSlots.map((slot, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setStartTime(slot.startTime);
                              setEndTime(slot.endTime);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-cyan-300 hover:text-white text-[11px] font-mono flex items-center gap-1.5 transition"
                          >
                            <span>{slot.startTime} - {slot.endTime}</span>
                            <span className="text-[9px] text-slate-500">({slot.durationMinutes}m)</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              )}
            </div>
          )}

        </div>

        {/* Section 3: Equipment, Faculty & Budget */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Equipment, Logistics & Coordinator
            </h3>
            <p className="text-xs text-slate-400">Institutional logistics and faculty endorsement.</p>
          </div>

          {/* Equipment Checkboxes */}
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-2">
              Select Required AV Equipment & Facilities:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {EQUIPMENT_OPTIONS.map((item) => {
                const isSelected = equipment.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleEquipment(item)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs text-left transition ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div
                      className={`h-4 w-4 rounded flex items-center justify-center border ${
                        isSelected
                          ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                          : 'border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                    <span className="truncate">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Faculty Coordinator *
              </label>
              <input
                type="text"
                value={facultyCoordinator}
                onChange={(e) => setFacultyCoordinator(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
              {errors.facultyCoordinator && <p className="text-xs text-rose-400 mt-1">{errors.facultyCoordinator}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Faculty Email *
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  value={facultyEmail}
                  onChange={(e) => setFacultyEmail(e.target.value)}
                  className="w-full text-xs sm:text-sm pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
                />
              </div>
              {errors.facultyEmail && <p className="text-xs text-rose-400 mt-1">{errors.facultyEmail}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Student Organizing Committee
              </label>
              <input
                type="text"
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                Approved Budget (INR)
              </label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 transition"
              />
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-4 p-4 bg-slate-900/60 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setCurrentPage('admin-dashboard')}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition"
          >
            Cancel & Return
          </button>

          <button
            type="submit"
            disabled={isSubmitting || (serverValidation !== null && !serverValidation.isAvailable)}
            className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs tracking-wide transition shadow-lg flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin text-slate-950" />
                <span>Acquiring Lock & Submitting...</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" />
                <span>
                  {currentUser.role === 'admin' 
                    ? 'Confirm Official Booking' 
                    : 'Submit Requisition & Place Hold'}
                </span>
              </>
            )}
          </button>
        </div>

      </form>
    </div>
  );
};
