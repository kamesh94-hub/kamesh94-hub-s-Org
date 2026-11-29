import React from 'react';
import { useApp } from '../context/AppContext';
import { StatCard } from '../components/common/StatCard';
import {
  BarChart3,
  PieChart,
  TrendingUp,
  Users,
  Calendar,
  Building2,
  Download,
  Wallet
} from 'lucide-react';

export const ReportsAnalyticsPage: React.FC = () => {
  const {
    events,
    venues,
    registrations,
    budgets,
    volunteerPlans,
    feedbackEntries,
    stats,
    showToast
  } = useApp();

  // Department distribution
  const deptCounts: Record<string, number> = {};
  events.forEach((e) => {
    const key = e.department.split('&')[0].trim();
    deptCounts[key] = (deptCounts[key] || 0) + 1;
  });
  const maxDeptCount = Math.max(...Object.values(deptCounts), 1);

  // Category distribution
  const categoryCounts: Record<string, number> = {};
  events.forEach((e) => {
    categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1;
  });

  // Live venue & occupancy math
  const totalVenueCapacity = venues.reduce((acc, v) => acc + v.capacity, 0);
  const totalRegisteredSeats = events.reduce((acc, e) => acc + (e.registeredCount || 0), 0);
  const totalEventCapacity = events.reduce((acc, e) => acc + (e.maxCapacity || 0), 0);
  const averageOccupancy =
    totalEventCapacity > 0 ? Math.min(100, Math.round((totalRegisteredSeats / totalEventCapacity) * 100)) : 0;

  const checkedInTotal = registrations.filter((r) => r.checkedIn).length;
  const checkInRate =
    registrations.length > 0 ? Math.round((checkedInTotal / registrations.length) * 100) : 0;

  const techHackCount = (categoryCounts['Technical'] || 0) + (categoryCounts['Hackathon'] || 0) + (categoryCounts['Workshop'] || 0);
  const techSharePercent = events.length > 0 ? Math.round((techHackCount / events.length) * 100) : 0;

  const avgFeedbackRating =
    feedbackEntries.length > 0
      ? (feedbackEntries.reduce((s, f) => s + f.rating, 0) / feedbackEntries.length).toFixed(1)
      : 'N/A';

  // SVG Donut chart segments for category distribution
  const palette = ['#06b6d4', '#3b82f6', '#a855f7', '#10b981', '#f59e0b', '#f43f5e'];
  const totalCatEvents = Math.max(events.length, 1);
  let cumulativePercent = 0;
  const donutSegments = Object.entries(categoryCounts).map(([cat, count], idx) => {
    const pct = (count / totalCatEvents) * 100;
    const startOffset = cumulativePercent;
    cumulativePercent += pct;
    return {
      cat,
      count,
      pct: Math.round(pct),
      startOffset,
      color: palette[idx % palette.length]
    };
  });

  const handleExportReport = () => {
    const reportData =
      'data:text/csv;charset=utf-8,' +
      'Metric,Value\n' +
      `Total Events Hosted,${stats.totalEvents}\n` +
      `Approved Events,${stats.upcomingEvents}\n` +
      `Pending Approvals,${stats.pendingApprovals}\n` +
      `Total Student Registrations,${stats.totalRegistrations}\n` +
      `Verified Attendance Check-ins,${checkedInTotal} (${checkInRate}%)\n` +
      `Campus Venues Online,${stats.availableVenues} / ${venues.length}\n` +
      `Total Campus Venue Seating,${totalVenueCapacity}\n` +
      `Average Event Seat Occupancy,${averageOccupancy}%\n` +
      `Saved Budgets,${budgets.length}\n` +
      `Volunteer Plans,${volunteerPlans.length}\n` +
      `Average Feedback Rating,${avgFeedbackRating}\n`;

    const encodedUri = encodeURI(reportData);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `campusflow_analytics_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Analytics summary exported as CSV', 'info');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <BarChart3 className="h-3.5 w-3.5" />
            Institutional Intelligence
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Campus Event Analytics & Live Metrics
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Real-time Firestore evaluation of department participation, seat occupancy, check-in rates, budget commitments, and student sentiment.
          </p>
        </div>

        <button
          onClick={handleExportReport}
          className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center gap-2 self-start md:self-auto"
        >
          <Download className="h-4 w-4" />
          Export Institutional Report
        </button>
      </div>

      {/* Live KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          change={`${stats.upcomingEvents} approved`}
          isPositive={true}
          icon={Calendar}
          accentColor="cyan"
          subtitle="Across all departments"
        />
        <StatCard
          title="Event Seat Occupancy"
          value={`${averageOccupancy}%`}
          change={`${totalRegisteredSeats.toLocaleString()} seats filled`}
          isPositive={averageOccupancy >= 50}
          icon={TrendingUp}
          accentColor="emerald"
          subtitle={`Of ${totalEventCapacity.toLocaleString()} allocated capacity`}
        />
        <StatCard
          title="Live Registrations"
          value={stats.totalRegistrations}
          change={`${checkInRate}% checked in`}
          isPositive={true}
          icon={Users}
          accentColor="purple"
          subtitle={`Avg rating: ${avgFeedbackRating} (${feedbackEntries.length} reviews)`}
        />
        <StatCard
          title="Auditoriums Ready"
          value={`${stats.availableVenues} / ${venues.length}`}
          change={`₹${stats.totalBudgetAllocated.toLocaleString('en-IN')} budgeted`}
          isPositive={true}
          icon={Building2}
          accentColor="blue"
          subtitle={`Capacity: ${totalVenueCapacity.toLocaleString()} seats`}
        />
      </div>

      {/* Visual Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Department Distribution Bar Chart */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-cyan-400" />
                Events by Academic Department
              </h3>
              <p className="text-xs text-slate-400">Live volume count per academic wing.</p>
            </div>
            <span className="text-xs text-slate-400 font-semibold tabular-nums">{events.length} total</span>
          </div>

          <div className="space-y-4 pt-2">
            {Object.entries(deptCounts).map(([dept, count]) => {
              const percent = Math.round((count / maxDeptCount) * 100);
              return (
                <div key={dept} className="space-y-1.5">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-300 truncate">{dept}</span>
                    <span className="font-bold text-cyan-300 tabular-nums shrink-0">
                      {count} events ({percent}%)
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Category SVG Donut + Breakdown */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PieChart className="h-4 w-4 text-cyan-400" />
                Category Mix
              </h3>
              <p className="text-xs text-slate-400">Live distribution across campus categories.</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 36 36" className="w-36 h-36 shrink-0 -rotate-90">
              <circle cx="18" cy="18" r="15.915" fill="none" stroke="#1e293b" strokeWidth="3.5" />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.cat}
                  cx="18"
                  cy="18"
                  r="15.915"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="3.5"
                  strokeDasharray={`${seg.pct} ${100 - seg.pct}`}
                  strokeDashoffset={-seg.startOffset}
                />
              ))}
            </svg>

            <div className="flex-1 w-full space-y-2">
              {donutSegments.map((seg) => (
                <div key={seg.cat} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                    <span className="text-slate-200 font-medium">{seg.cat}</span>
                  </div>
                  <span className="font-bold text-white tabular-nums">
                    {seg.count} ({seg.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 space-y-1">
            <p className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5 text-cyan-400" />
              Live Portfolio Insight
            </p>
            <p className="text-[11px] leading-relaxed tabular-nums">
              Technical, Hackathon, and Workshop activities represent <strong>{techSharePercent}%</strong> of campus requisitions across {venues.length} venues ({totalVenueCapacity.toLocaleString()} total seats).
            </p>
          </div>
        </div>
      </div>

      {/* Venue Utilization Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Building2 className="h-4 w-4 text-cyan-400" />
          Campus Hall Utilization & Operational Status
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                <th className="pb-3">Venue Name</th>
                <th className="pb-3">Building Location</th>
                <th className="pb-3">Max Seating</th>
                <th className="pb-3">Current Status</th>
                <th className="pb-3">Primary Equipment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {venues.map((v) => (
                <tr key={v.id} className="hover:bg-slate-800/30">
                  <td className="py-3.5 font-bold text-white">{v.name}</td>
                  <td className="py-3.5 text-slate-400">{v.building}</td>
                  <td className="py-3.5 font-mono text-cyan-300 font-bold tabular-nums">{v.capacity} seats</td>
                  <td className="py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        v.currentStatus === 'available'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : v.currentStatus === 'reserved'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : 'bg-slate-500/20 text-slate-300 border-slate-500/30'
                      }`}
                    >
                      {v.currentStatus.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3.5 text-slate-400 truncate max-w-[240px]">{v.facilities.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
