import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import {
  Bell,
  Check,
  RefreshCw,
  UserCheck,
  Menu,
  Sparkles,
  ChevronDown,
  CheckCircle2,
  AlertCircle,
  Info,
  LogOut,
  LogIn
} from 'lucide-react';

interface NavbarProps {
  onToggleMobileMenu: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleMobileMenu }) => {
  const {
    currentUser,
    switchRole,
    currentPage,
    setCurrentPage,
    notifications,
    unreadNotifCount,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoData,
    logout
  } = useApp();

  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setShowRoleMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getPageTitle = () => {
    switch (currentPage) {
      case 'student-dashboard':
        return 'Student Portal';
      case 'faculty-dashboard':
        return 'Faculty Coordinator Dashboard';
      case 'admin-dashboard':
        return 'Administrative Command Center';
      case 'create-event':
        return 'Event Requisition & Booking';
      case 'ai-planner':
        return 'AI Event Architect';
      case 'venue-calendar':
        return 'Venue Booking Calendar';
      case 'timetable':
        return 'Smart Timetable';
      case 'budget-planner':
        return 'Budget Intelligence';
      case 'volunteers':
        return 'Volunteer Teams';
      case 'feedback':
        return 'Feedback & Sentiment';
      case 'event-registration':
        return 'Student Event Registration';
      case 'attendance':
        return 'Attendance QR Scanner';
      case 'notifications':
        return 'Notification Dispatch';
      case 'analytics':
        return 'Reports & Analytics';
      case 'login':
        return 'Portal Authentication';
      default:
        return 'CampusFlow AI';
    }
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#0A1128]/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 select-none">
      {/* Left */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:text-white shrink-0"
          aria-label="Toggle Navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-block text-xs font-semibold uppercase tracking-wider text-cyan-400">
              CampusFlow AI
            </span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
              {getPageTitle()}
            </h1>
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:block">
            Intelligent College Event Management Platform
          </span>
        </div>
      </div>

      {/* Right */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Role Persona Switcher */}
        <div className="relative" ref={roleRef}>
          <div className="hidden md:flex items-center bg-slate-950 rounded-xl p-1 border border-slate-800">
            {(['admin', 'faculty', 'student'] as UserRole[]).map((role) => (
              <button
                key={role}
                onClick={() => switchRole(role)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize transition-all ${
                  currentUser.role === role
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowRoleMenu(!showRoleMenu)}
            className="md:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-cyan-300"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span className="capitalize">{currentUser.role}</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {showRoleMenu && (
            <div className="md:hidden absolute right-0 mt-2 w-48 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50">
              <p className="text-[10px] uppercase font-semibold text-slate-400 px-3 py-1">Switch Role</p>
              {(['admin', 'faculty', 'student'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    switchRole(r);
                    setShowRoleMenu(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs rounded-lg capitalize font-medium flex items-center justify-between ${
                    currentUser.role === r ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {r} Role
                  {currentUser.role === r && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* AI Event Planner Action */}
        <button
          onClick={() => setCurrentPage('ai-planner')}
          className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition"
        >
          <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
          AI Event Architect
        </button>

        {/* Notifications Dropdown */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifMenu(!showNotifMenu)}
            className="relative p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold text-slate-950 tabular-nums">
                {unreadNotifCount}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden z-50">
              <div className="p-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-cyan-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-white">Notifications</span>
                  {unreadNotifCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-cyan-500/20 text-cyan-300 font-semibold tabular-nums">
                      {unreadNotifCount} new
                    </span>
                  )}
                </div>
                {unreadNotifCount > 0 && (
                  <button
                    onClick={markAllNotificationsRead}
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 font-medium"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/60">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">No notifications</div>
                ) : (
                  notifications.slice(0, 5).map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => markNotificationRead(notif.id)}
                      className={`p-3 text-xs transition cursor-pointer hover:bg-slate-800/50 flex gap-2.5 ${
                        notif.read ? 'opacity-70' : 'bg-cyan-500/5'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {notif.type === 'approval' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : notif.type === 'conflict' ? (
                          <AlertCircle className="h-4 w-4 text-amber-400" />
                        ) : (
                          <Info className="h-4 w-4 text-cyan-400" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-white">{notif.title}</p>
                          <span className="text-[10px] text-slate-400 shrink-0">{notif.timestamp}</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug">{notif.message}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2.5 bg-slate-950 border-t border-slate-800 text-center">
                <button
                  onClick={() => {
                    setCurrentPage('notifications');
                    setShowNotifMenu(false);
                  }}
                  className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  View All Notifications →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Demo reset */}
        <button
          onClick={resetDemoData}
          title="Restore Default Campus Seed Data"
          className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 transition"
        >
          <RefreshCw className="h-4 w-4" />
        </button>

        {/* User Profile / Logout Button */}
        <div
          onClick={() => setCurrentPage('login')}
          className="flex items-center gap-2 pl-2 border-l border-slate-800 cursor-pointer group"
          title="Switch Account / Login"
        >
          <UserAvatar name={currentUser.name} role={currentUser.role} className="w-8 h-8 text-xs" />
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-semibold text-white group-hover:text-cyan-300 transition leading-tight">
              {currentUser.name}
            </span>
            <span className="text-[10px] text-slate-400 capitalize">{currentUser.role}</span>
          </div>
        </div>

        <button
          onClick={logout}
          title="Sign Out"
          className="p-2 rounded-xl bg-slate-900 hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/30 text-slate-400 hover:text-rose-300 transition"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
