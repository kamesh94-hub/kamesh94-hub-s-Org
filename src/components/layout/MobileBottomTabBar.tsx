import React from 'react';
import { useApp } from '../../context/AppContext';
import { PageId } from '../../types';
import { 
  LayoutDashboard, 
  Sparkles, 
  Building2, 
  Ticket, 
  Bell 
} from 'lucide-react';

export const MobileBottomTabBar: React.FC = () => {
  const { currentPage, setCurrentPage, currentUser, unreadNotifCount } = useApp();

  if (currentPage === 'login') return null;

  const dashboardPageId: PageId = 
    currentUser.role === 'admin' 
      ? 'admin-dashboard' 
      : currentUser.role === 'faculty' 
      ? 'faculty-dashboard' 
      : 'student-dashboard';

  const tabs = [
    {
      id: dashboardPageId,
      label: 'Home',
      icon: LayoutDashboard
    },
    {
      id: 'ai-planner' as PageId,
      label: 'AI Planner',
      icon: Sparkles
    },
    {
      id: 'venue-calendar' as PageId,
      label: 'Venues',
      icon: Building2
    },
    {
      id: 'event-registration' as PageId,
      label: 'Register',
      icon: Ticket
    },
    {
      id: 'notifications' as PageId,
      label: 'Alerts',
      icon: Bell,
      badge: unreadNotifCount > 0 ? unreadNotifCount : undefined
    }
  ];

  return (
    <nav aria-label="Mobile Navigation" className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-[#0A1128]/95 backdrop-blur-md border-t border-slate-800 px-2 py-2 flex items-center justify-around shadow-2xl select-none">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = currentPage === tab.id || (tab.id.includes('dashboard') && currentPage.includes('dashboard'));

        return (
          <button
            key={tab.label}
            onClick={() => setCurrentPage(tab.id)}
            className={`relative flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-all ${
              isActive
                ? 'text-cyan-400 bg-cyan-500/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <Icon className="h-5 w-5" />
              {tab.badge !== undefined && (
                <span className="absolute -top-1 -right-2 px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-bold text-[9px] tabular-nums shadow-sm">
                  {tab.badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold mt-1 tracking-tight">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
