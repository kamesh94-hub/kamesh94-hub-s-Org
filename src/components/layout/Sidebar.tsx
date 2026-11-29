import React from 'react';
import { useApp } from '../../context/AppContext';
import { PageId } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import {
  LayoutDashboard,
  GraduationCap,
  ShieldAlert,
  CalendarPlus,
  Sparkles,
  Clock,
  Ticket,
  QrCode,
  Bell,
  BarChart3,
  LogIn,
  Layers,
  Building2,
  Wallet,
  UsersRound,
  MessageSquareHeart,
  LogOut,
  X
} from 'lucide-react';

interface SidebarProps {
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen, onCloseMobile }) => {
  const {
    currentPage,
    setCurrentPage,
    currentUser,
    stats,
    unreadNotifCount,
    logout
  } = useApp();

  interface NavItem {
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
    badgeColor?: string;
  }

  const navSections: { title: string; items: NavItem[] }[] = [
    {
      title: 'DASHBOARDS',
      items: [
        {
          id: 'admin-dashboard',
          label: 'Admin Command Center',
          icon: ShieldAlert,
          badge: stats.pendingApprovals > 0 ? `${stats.pendingApprovals} pend.` : undefined,
          badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        },
        {
          id: 'faculty-dashboard',
          label: 'Faculty Coordinator',
          icon: LayoutDashboard
        },
        {
          id: 'student-dashboard',
          label: 'Student Portal',
          icon: GraduationCap,
          badge: currentUser.registeredEvents.length > 0 ? `${currentUser.registeredEvents.length} active` : undefined,
          badgeColor: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        }
      ]
    },
    {
      title: 'EVENT WORKFLOW',
      items: [
        {
          id: 'create-event',
          label: 'New Requisition',
          icon: CalendarPlus
        },
        {
          id: 'ai-planner',
          label: 'AI Event Architect',
          icon: Sparkles,
          badge: 'AI',
          badgeColor: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        },
        {
          id: 'venue-calendar',
          label: 'Venue Calendar',
          icon: Building2
        },
        {
          id: 'timetable',
          label: 'Smart Timetable',
          icon: Clock
        },
        {
          id: 'budget-planner',
          label: 'Budget Intelligence',
          icon: Wallet
        },
        {
          id: 'volunteers',
          label: 'Volunteer Teams',
          icon: UsersRound
        }
      ]
    },
    {
      title: 'REGISTRATION & ATTENDANCE',
      items: [
        {
          id: 'event-registration',
          label: 'Student Registration',
          icon: Ticket
        },
        {
          id: 'attendance',
          label: 'Attendance & QR Scanner',
          icon: QrCode
        }
      ]
    },
    {
      title: 'ANALYTICS & SYSTEM',
      items: [
        {
          id: 'feedback',
          label: 'Feedback & Sentiment',
          icon: MessageSquareHeart
        },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotifCount > 0 ? unreadNotifCount : undefined,
          badgeColor: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        },
        {
          id: 'analytics',
          label: 'Reports & Analytics',
          icon: BarChart3
        }
      ]
    }
  ];

  const handleNavClick = (id: PageId) => {
    setCurrentPage(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#070D1F] border-r border-slate-800 w-72 text-slate-300 select-none">
      {/* Brand Header */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-800 bg-[#0A1128]">
        <div
          onClick={() =>
            handleNavClick(
              currentUser.role === 'admin'
                ? 'admin-dashboard'
                : currentUser.role === 'faculty'
                ? 'faculty-dashboard'
                : 'student-dashboard'
            )
          }
          className="flex items-center gap-3 cursor-pointer group"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
            <Layers className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm tracking-tight text-white group-hover:text-cyan-400 transition-colors">
                CampusFlow
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                AI
              </span>
            </div>
            <p className="text-[10px] text-slate-400">College Event Platform</p>
          </div>
        </div>

        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white"
          aria-label="Close Menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {navSections.map((section, idx) => (
          <div key={idx} className="space-y-1">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              {section.title}
            </p>
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = currentPage === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge !== undefined && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full border font-bold shrink-0 tabular-nums ${
                        item.badgeColor || 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* User Profile & Logout Footer */}
      <div className="p-4 border-t border-slate-800 bg-[#0A1128]/90 space-y-3">
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar name={currentUser.name} role={currentUser.role} className="w-8 h-8 text-xs" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate leading-tight">{currentUser.name}</p>
              <p className="text-[10px] text-cyan-400 font-medium truncate uppercase tracking-wider">
                {currentUser.role}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage('login')}
            className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <LogIn className="h-3.5 w-3.5 text-cyan-400" />
            Switch Account
          </button>
          <button
            onClick={logout}
            title="Sign Out"
            className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 z-30">
        {sidebarContent}
      </aside>

      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onCloseMobile} />
          <div className="relative z-10 animate-in slide-in-from-left duration-200">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
