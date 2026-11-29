import React, { useMemo, useState } from 'react';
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
  Building2,
  Sparkles,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  CalendarDays,
  ShieldCheck,
  Activity,
  Eye,
  ChevronRight,
  Download,
  Search,
  Wallet,
  UsersRound
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const {
    events,
    venues,
    registrations,
    notifications,
    budgets,
    volunteerPlans,
    stats,
    updateEventStatus,
    setCurrentPage,
    selectedEventForView,
    setSelectedEventForView,
    showToast
  } = useApp();

  const [activeTab, setActiveTab] = useState<'pending' | 'upcoming' | 'all'>('pending');
  const [searchQuery, setSearchQuery] = useState('');

  const exportEventRoster = (event: CampusEvent) => {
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
    link.setAttribute('download', `roster_${event.title.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${eventRegs.length} participant records to CSV`, 'success');
  };

  const pendingEvents = events.filter((e) => e.status === 'pending' || e.status === 'in_review');
  const upcomingApprovedEvents = events.filter((e) => e.status === 'approved');

  const baseEvents =
    activeTab === 'pending' ? pendingEvents : activeTab === 'upcoming' ? upcomingApprovedEvents : events;

  const displayedEvents = baseEvents.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      e.title.toLowerCase().includes(q) ||
      e.department.toLowerCase().includes(q) ||
      e.venueName.toLowerCase().includes(q)
    );
  });

  // Dynamic 7-day rolling weekly calendar starting today
  const rollingWeek = useMemo(() => {
    const days: Array<{ iso: string; day: string; dateNum: string; label: string; count: number; isPeak: boolean }> = [];
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const iso = d.toISOString().slice(0, 10);
      const count = events.filter(
        (e) => e.date === iso && e.status !== 'rejected' && e.status !== 'cancelled' && e.status !== 'expired'
      ).length;
      days.push({
        iso,
        day: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dateNum: String(d.getDate()).padStart(2, '0'),
        label: d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }),
        count,
        isPeak: false
      });
    }
    const maxCount = Math.max(...days.map((d) => d.count), 0);
    if (maxCount > 0) {
      const peakIdx = days.findIndex((d) => d.count === maxCount);
      if (peakIdx >= 0) days[peakIdx].isPeak = true;
    }
    return { days, peakDay: days.find((d) => d.isPeak) || null };
  }, [events]);

  // Dynamic recent activity derived from live Firestore notifications + latest events
  const liveActivityFeed = useMemo(() => {
    if (notifications.length > 0) {
      return notifications.slice(0, 4).map((n) => ({
        id: n.id,
        title: n.title,
        subtitle: `${n.timestamp} • ${n.message}`,
        dotColor:
          n.type === 'approval'
            ? 'bg-emerald-400'
            : n.type === 'conflict'
            ? 'bg-amber-400'
            : n.type === 'alert'
            ? 'bg-rose-400'
            : 'bg-cyan-400'
      }));
    }
    return events.slice(0, 4).map((e) => ({
      id: e.id,
      title: `${e.title} (${e.status})`,
      subtitle: `${e.date} • ${e.department}`,
      dotColor: e.status === 'approved' ? 'bg-emerald-400' : 'bg-amber-400'
    }));
  }, [notifications, events]);

  const checkedInCount = registrations.filter((r) => r.checkedIn).length;
  const totalBudgetDisplay = stats.totalBudgetAllocated > 0
    ? `₹${(stats.totalBudgetAllocated / 1000).toFixed(1)}k`
    : `₹${Math.round(events.reduce((s, e) => s + (e.budget || 0), 0) / 1000)}k`;

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              Administrative Command Center
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Campus Event Operations & Governance
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Authoritative scheduling oversight, clash detection, budget governance, volunteer deployment, and live approval queues across all departments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setCurrentPage('create-event')}
              className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center gap-2"
            >
              <Calendar className="h-4 w-4" />
              New Event Requisition
            </button>
            <button
              onClick={() => setCurrentPage('ai-planner')}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-semibold text-xs sm:text-sm transition flex items-center gap-2"
            >
              <Sparkles className="h-4 w-4 text-cyan-400" />
              AI Event Planner
            </button>
          </div>
        </div>
        <div className="absolute right-0 top-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Core KPI Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          icon={Calendar}
          accentColor="cyan"
          subtitle="All department records"
          onClick={() => setActiveTab('all')}
        />
        <StatCard
          title="Upcoming Approved"
          value={stats.upcomingEvents}
          icon={CheckCircle}
          accentColor="emerald"
          subtitle="Confirmed & live"
          onClick={() => setActiveTab('upcoming')}
        />
        <StatCard
          title="Pending Approvals"
          value={stats.pendingApprovals}
          change={stats.pendingApprovals > 0 ? 'Requires Review' : 'Clear'}
          isPositive={stats.pendingApprovals === 0}
          icon={Clock}
          accentColor="amber"
          subtitle="In Dean queue"
          onClick={() => setActiveTab('pending')}
        />
        <StatCard
          title="Available Venues"
          value={`${stats.availableVenues}/${venues.length}`}
          icon={Building2}
          accentColor="blue"
          subtitle="Ready for allocation"
          onClick={() => setCurrentPage('venue-calendar')}
        />
        <StatCard
          title="Registrations"
          value={stats.totalRegistrations}
          change={`${checkedInCount} checked in`}
          isPositive={true}
          icon={Users}
          accentColor="purple"
          subtitle="Live student passes"
          onClick={() => setCurrentPage('attendance')}
        />
        <StatCard
          title="Budgets & Crew"
          value={totalBudgetDisplay}
          change={`${stats.totalVolunteers} volunteers`}
          isPositive={true}
          icon={Wallet}
          accentColor="emerald"
          subtitle={`${budgets.length} budgets • ${volunteerPlans.length} crews`}
          onClick={() => setCurrentPage('budget-planner')}
        />
      </div>

      {/* Main Two-Column Workstation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Approval Workflow Queue */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-cyan-400" />
                  Event Administrative Approval Queue
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Review submissions, run availability re-verification, and export event rosters.
                </p>
              </div>

              <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
                <button
                  onClick={() => setActiveTab('pending')}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition tabular-nums ${
                    activeTab === 'pending'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Pending ({pendingEvents.length})
                </button>
                <button
                  onClick={() => setActiveTab('upcoming')}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition tabular-nums ${
                    activeTab === 'upcoming'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Approved ({upcomingApprovedEvents.length})
                </button>
                <button
                  onClick={() => setActiveTab('all')}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition tabular-nums ${
                    activeTab === 'all'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All ({events.length})
                </button>
              </div>
            </div>

            {/* Search Filter */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter queue by title, department, or venue..."
                className="w-full text-xs pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            {/* Events List */}
            <div className="space-y-3.5">
              {displayedEvents.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/80">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-white">No events match this filter</p>
                  <p className="text-xs text-slate-400 mt-1">All matching requisitions have been processed.</p>
                </div>
              ) : (
                displayedEvents.map((event) => (
                  <div
                    key={event.id}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/90 hover:border-slate-700 transition flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <SafeImage
                        src={event.bannerUrl}
                        alt={event.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-800 hidden sm:block"
                        fallbackLabel={event.category}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge status={event.status} size="sm" />
                          <span className="text-[11px] font-semibold text-cyan-300 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20">
                            {event.category}
                          </span>
                          <span className="text-[11px] text-slate-400">{event.department}</span>
                        </div>
                        <h4
                          onClick={() => setSelectedEventForView(event)}
                          className="text-sm font-bold text-white hover:text-cyan-300 transition-colors cursor-pointer truncate"
                        >
                          {event.title}
                        </h4>
                        <div className="flex items-center gap-4 text-xs text-slate-400 flex-wrap tabular-nums">
                          <span className="flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5 text-slate-500" />
                            {event.date} • {event.startTime} - {event.endTime}
                          </span>
                          <span className="flex items-center gap-1">
                            <Building2 className="h-3.5 w-3.5 text-slate-500" />
                            {event.venueName}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-slate-500" />
                            Reg: {event.registeredCount} / {event.maxCapacity}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center flex-wrap">
                      <button
                        onClick={() => setSelectedEventForView(event)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
                        title="View Full Requisition Details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {event.status === 'approved' && (
                        <button
                          onClick={() => exportEventRoster(event)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export Roster
                        </button>
                      )}

                      {(event.status === 'pending' || event.status === 'in_review') && (
                        <>
                          <button
                            onClick={() =>
                              updateEventStatus(event.id, 'rejected', 'Administrative scheduling limitation')
                            }
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold transition"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                          <button
                            onClick={() => updateEventStatus(event.id, 'approved')}
                            className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-md shadow-emerald-500/20"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Dynamic 7-Day Calendar & Live Activity */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-cyan-400" />
                Upcoming 7-Day Campus Load
              </h4>
              <button
                onClick={() => setCurrentPage('timetable')}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-semibold flex items-center gap-1"
              >
                Full Grid <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 bg-slate-950 p-2 rounded-xl border border-slate-800 text-center">
              {rollingWeek.days.map((d) => (
                <div
                  key={d.iso}
                  className={`p-2 rounded-lg transition flex flex-col items-center ${
                    d.isPeak
                      ? 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-300'
                      : 'hover:bg-slate-900 text-slate-300'
                  }`}
                >
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">{d.day}</span>
                  <span className="text-xs font-bold text-white mt-0.5 tabular-nums">{d.dateNum}</span>
                  {d.count > 0 ? (
                    <span className="mt-1 w-4 h-4 rounded-full bg-cyan-400 text-slate-950 text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                      {d.count}
                    </span>
                  ) : (
                    <span className="mt-1 w-4 h-4 text-[9px] text-slate-600">-</span>
                  )}
                </div>
              ))}
            </div>

            <div className="text-xs text-slate-400 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
              <p className="font-semibold text-slate-300">7-Day Schedule Summary</p>
              <p className="text-[11px] mt-0.5">
                {rollingWeek.peakDay
                  ? `${rollingWeek.peakDay.label} carries the highest load with ${rollingWeek.peakDay.count} scheduled event(s).`
                  : 'No active events scheduled in the next 7 days.'}
              </p>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="h-4 w-4 text-cyan-400" />
                Recent Campus Activity
              </h4>
              <button
                onClick={() => setCurrentPage('notifications')}
                className="text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold"
              >
                All alerts
              </button>
            </div>

            <div className="space-y-3">
              {liveActivityFeed.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No recent activity logged.</p>
              ) : (
                liveActivityFeed.map((item) => (
                  <div key={item.id} className="flex items-start gap-2.5 text-xs">
                    <div className={`h-2 w-2 rounded-full ${item.dotColor} mt-1.5 shrink-0`} />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-200 truncate">{item.title}</p>
                      <p className="text-[10px] text-slate-500 line-clamp-2">{item.subtitle}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-950/40 via-slate-900 to-slate-900 border border-cyan-500/20 space-y-3">
            <h5 className="text-xs font-bold uppercase tracking-wider text-cyan-300">Quick Operations</h5>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => setCurrentPage('budget-planner')}
                className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left hover:border-cyan-500/40 transition"
              >
                <Wallet className="h-4 w-4 text-cyan-400 mb-1" />
                <p className="font-semibold text-white">Budgets</p>
                <p className="text-[10px] text-slate-400">AI allocations</p>
              </button>

              <button
                onClick={() => setCurrentPage('volunteers')}
                className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left hover:border-cyan-500/40 transition"
              >
                <UsersRound className="h-4 w-4 text-cyan-400 mb-1" />
                <p className="font-semibold text-white">Volunteers</p>
                <p className="text-[10px] text-slate-400">7-team staffing</p>
              </button>

              <button
                onClick={() => setCurrentPage('venue-calendar')}
                className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left hover:border-cyan-500/40 transition"
              >
                <Building2 className="h-4 w-4 text-cyan-400 mb-1" />
                <p className="font-semibold text-white">Venues</p>
                <p className="text-[10px] text-slate-400">View live slots</p>
              </button>

              <button
                onClick={() => setCurrentPage('analytics')}
                className="p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-left hover:border-cyan-500/40 transition"
              >
                <ArrowUpRight className="h-4 w-4 text-cyan-400 mb-1" />
                <p className="font-semibold text-white">Analytics</p>
                <p className="text-[10px] text-slate-400">Reports & trends</p>
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedEventForView && (
        <EventDetailModal event={selectedEventForView} onClose={() => setSelectedEventForView(null)} />
      )}
    </div>
  );
};
