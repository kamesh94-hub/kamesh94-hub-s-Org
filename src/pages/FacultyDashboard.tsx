import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/common/StatCard';
import { Badge } from '../components/common/Badge';
import { SafeImage } from '../components/common/SafeImage';
import { EventDetailModal } from '../components/common/EventDetailModal';
import { CampusEvent } from '../types';
import {
  Calendar,
  CheckCircle,
  Clock,
  Users,
  Plus,
  Sparkles,
  QrCode,
  FileSpreadsheet,
  Building2,
  Eye,
  ShieldCheck,
  Mail,
  Search,
  Wallet,
  UsersRound
} from 'lucide-react';

export const FacultyDashboard: React.FC = () => {
  const {
    events,
    currentUser,
    setCurrentPage,
    selectedEventForView,
    setSelectedEventForView,
    registrations,
    showToast
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');

  const exportParticipants = (event: CampusEvent) => {
    const eventRegs = registrations.filter((r) => r.eventId === event.id);
    if (eventRegs.length === 0) {
      showToast(`No registered participants yet for "${event.title}"`, 'info');
      return;
    }
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      'Event Title,Student Name,Roll Number,Email,Department,Registered Date,Checked In,Checked In Time\n' +
      eventRegs
        .map(
          (r) =>
            `"${event.title}","${r.studentName}","${r.studentId}","${r.studentEmail}","${r.department}","${r.registeredAt}","${
              r.checkedIn ? 'YES' : 'NO'
            }","${r.checkedInAt || 'N/A'}"`
        )
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `participants_${event.title.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${eventRegs.length} participants to CSV`, 'success');
  };

  const lastName = currentUser.name.toLowerCase().split(' ').pop() || 'ananya';
  const facultyEvents = events.filter(
    (e) =>
      e.createdBy === currentUser.id ||
      e.coordinatorId === currentUser.id ||
      e.facultyCoordinator.toLowerCase().includes(lastName) ||
      e.department === currentUser.department ||
      e.facultyEmail?.toLowerCase() === currentUser.email?.toLowerCase()
  );

  const filteredFacultyEvents = facultyEvents.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return e.title.toLowerCase().includes(q) || e.venueName.toLowerCase().includes(q);
  });

  const pendingCount = facultyEvents.filter((e) => e.status === 'pending' || e.status === 'in_review').length;
  const approvedCount = facultyEvents.filter((e) => e.status === 'approved').length;
  const totalRegistrationsForFaculty = registrations.filter((r) =>
    facultyEvents.some((fe) => fe.id === r.eventId)
  ).length;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Profile Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101F3D] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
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
                Faculty Coordinator
              </span>
              <span className="text-xs text-slate-400">{currentUser.department}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">{currentUser.name}</h2>
            <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5">
              <Mail className="h-3 w-3 text-cyan-400" /> {currentUser.email} •{' '}
              {currentUser.designation || 'Associate Professor'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setCurrentPage('create-event')}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Propose New Event
          </button>
          <button
            onClick={() => setCurrentPage('ai-planner')}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-semibold text-xs sm:text-sm transition flex items-center gap-2"
          >
            <Sparkles className="h-4 w-4 text-cyan-400" />
            Plan with AI
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Coordinated Events"
          value={facultyEvents.length}
          icon={Calendar}
          accentColor="cyan"
          subtitle="Department & club oversight"
        />
        <StatCard
          title="Approved & Live"
          value={approvedCount}
          icon={CheckCircle}
          accentColor="emerald"
          subtitle="Scheduled on campus"
        />
        <StatCard
          title="Under Dean Review"
          value={pendingCount}
          icon={Clock}
          accentColor="amber"
          subtitle="Awaiting administrative signoff"
        />
        <StatCard
          title="Student Registrations"
          value={totalRegistrationsForFaculty}
          icon={Users}
          accentColor="purple"
          subtitle="Active ticket holders"
        />
      </div>

      {/* Main Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-cyan-400" />
                Events Under Your Coordination
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Monitor status, verify equipment requests, and manage attendee rosters.
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 tabular-nums self-start sm:self-auto">
              {filteredFacultyEvents.length} items
            </span>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coordinated events by title or venue..."
              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="space-y-3.5">
            {filteredFacultyEvents.length === 0 ? (
              <div className="text-center py-10 text-slate-400 bg-slate-950/40 rounded-xl">
                No active events match this filter.
              </div>
            ) : (
              filteredFacultyEvents.map((event) => (
                <div
                  key={event.id}
                  className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge status={event.status} size="sm" />
                      <span className="text-[11px] font-semibold text-cyan-300 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20">
                        {event.category}
                      </span>
                    </div>
                    <h4
                      onClick={() => setSelectedEventForView(event)}
                      className="text-sm font-bold text-white hover:text-cyan-300 cursor-pointer truncate"
                    >
                      {event.title}
                    </h4>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {event.date} • {event.startTime} - {event.endTime} |{' '}
                      <span className="text-cyan-300">{event.venueName}</span>
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-400 pt-1 tabular-nums">
                      <span>
                        Registrations:{' '}
                        <strong className="text-white">
                          {event.registeredCount} / {event.maxCapacity}
                        </strong>
                      </span>
                      <span>•</span>
                      <span>
                        Budget:{' '}
                        <strong className="text-white">
                          ₹{(event.budget || 0).toLocaleString('en-IN')}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center flex-wrap">
                    <button
                      onClick={() => setSelectedEventForView(event)}
                      className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
                      title="View Details"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => exportParticipants(event)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-400" />
                      Export Roster
                    </button>
                    {event.status === 'approved' && (
                      <button
                        onClick={() => setCurrentPage('attendance')}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Check-in Desk
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Coordinator Tools */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-cyan-400" />
              Coordinator Quick Tools
            </h4>
            <div className="space-y-2.5">
              <button
                onClick={() => setCurrentPage('timetable')}
                className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-white">AI Smart Timetable</p>
                  <p className="text-[10px] text-slate-400">Generate conflict-free session flows</p>
                </div>
                <Clock className="h-4 w-4 text-cyan-400" />
              </button>

              <button
                onClick={() => setCurrentPage('budget-planner')}
                className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-white">AI Budget Intelligence</p>
                  <p className="text-[10px] text-slate-400">9-category INR breakdown & cap checks</p>
                </div>
                <Wallet className="h-4 w-4 text-cyan-400" />
              </button>

              <button
                onClick={() => setCurrentPage('volunteers')}
                className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-white">AI Volunteer Allocation</p>
                  <p className="text-[10px] text-slate-400">Assign & approve 7 student crew teams</p>
                </div>
                <UsersRound className="h-4 w-4 text-cyan-400" />
              </button>

              <button
                onClick={() => setCurrentPage('venue-calendar')}
                className="w-full text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-white">Check Hall Availability</p>
                  <p className="text-[10px] text-slate-400">Prevent double bookings across wings</p>
                </div>
                <Building2 className="h-4 w-4 text-cyan-400" />
              </button>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/20 text-xs space-y-2">
            <p className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" /> Architect Your Next Event
            </p>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              Use the 12-part AI Event Planner to draft objectives, safety checks, committee structure, and venue fit in seconds.
            </p>
            <button
              onClick={() => setCurrentPage('ai-planner')}
              className="mt-2 w-full py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 transition"
            >
              Open AI Event Planner
            </button>
          </div>
        </div>
      </div>

      {selectedEventForView && (
        <EventDetailModal event={selectedEventForView} onClose={() => setSelectedEventForView(null)} />
      )}
    </div>
  );
};
