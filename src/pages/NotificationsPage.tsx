import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AppNotification } from '../types';
import { 
  Bell, CheckCircle2, AlertCircle, Info, Trash2, 
  Check, Filter, ShieldCheck, ArrowRight, Clock
} from 'lucide-react';

export const NotificationsPage: React.FC = () => {
  const { 
    notifications, 
    unreadNotifCount, 
    markNotificationRead, 
    markAllNotificationsRead, 
    setCurrentPage, 
    setSelectedEventForView, 
    events 
  } = useApp();

  const [activeFilter, setActiveFilter] = useState<'all' | 'approval' | 'conflict' | 'info'>('all');

  const filteredNotifs = notifications.filter(n => {
    if (activeFilter === 'all') return true;
    return n.type === activeFilter;
  });

  const handleActionClick = (notif: AppNotification) => {
    markNotificationRead(notif.id);
    if (notif.eventId) {
      const targetEvent = events.find(e => e.id === notif.eventId);
      if (targetEvent) {
        setSelectedEventForView(targetEvent);
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <Bell className="h-3.5 w-3.5 text-cyan-400" />
            Communication Hub
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Campus Notifications & System Alerts
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Real-time updates on approvals, venue conflict alerts, registration milestones, and schedule revisions.
          </p>
        </div>

        {unreadNotifCount > 0 && (
          <button
            onClick={markAllNotificationsRead}
            className="px-4 py-2.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition flex items-center gap-2 self-start md:self-auto"
          >
            <Check className="h-4 w-4" />
            Mark All as Read
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex bg-slate-900/90 p-1.5 rounded-xl border border-slate-800 gap-1 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveFilter('all')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            activeFilter === 'all'
              ? 'bg-cyan-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          All Notifications ({notifications.length})
        </button>
        <button
          onClick={() => setActiveFilter('approval')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            activeFilter === 'approval'
              ? 'bg-emerald-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Approvals & Signoffs
        </button>
        <button
          onClick={() => setActiveFilter('conflict')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            activeFilter === 'conflict'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Venue & Schedule Conflicts
        </button>
        <button
          onClick={() => setActiveFilter('info')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition whitespace-nowrap ${
            activeFilter === 'info'
              ? 'bg-blue-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          General Announcements
        </button>
      </div>

      {/* Notification List */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl overflow-hidden divide-y divide-slate-800/80">
        {filteredNotifs.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            No notifications in this category.
          </div>
        ) : (
          filteredNotifs.map((n) => {
            const icons = {
              approval: <CheckCircle2 className="h-5 w-5 text-emerald-400" />,
              conflict: <AlertCircle className="h-5 w-5 text-amber-400" />,
              alert: <AlertCircle className="h-5 w-5 text-rose-400" />,
              info: <Info className="h-5 w-5 text-cyan-400" />
            }[n.type];

            return (
              <div
                key={n.id}
                onClick={() => handleActionClick(n)}
                className={`p-5 transition flex items-start gap-4 cursor-pointer hover:bg-slate-800/40 ${
                  n.read ? 'opacity-70 bg-slate-950/20' : 'bg-cyan-500/5'
                }`}
              >
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0 mt-0.5">
                  {icons}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      {n.title}
                      {!n.read && (
                        <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      )}
                    </h4>
                    <span className="text-xs text-slate-400 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {n.timestamp}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {n.message}
                  </p>

                  {n.eventId && (
                    <div className="pt-1">
                      <span className="text-[11px] font-semibold text-cyan-400 hover:underline inline-flex items-center gap-1">
                        View Event Record <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
