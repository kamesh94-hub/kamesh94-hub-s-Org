import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomTabBar } from './components/layout/MobileBottomTabBar';
import { ToastContainer } from './components/common/ToastContainer';
import { CampusChatbotWidget } from './components/common/CampusChatbotWidget';

// Pages
import { LoginPage } from './pages/LoginPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { FacultyDashboard } from './pages/FacultyDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { CreateEventPage } from './pages/CreateEventPage';
import { AIPlannerPage } from './pages/AIPlannerPage';
import { VenueCalendarPage } from './pages/VenueCalendarPage';
import { EventTimetablePage } from './pages/EventTimetablePage';
import { StudentRegistrationPage } from './pages/StudentRegistrationPage';
import { AttendancePage } from './pages/AttendancePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ReportsAnalyticsPage } from './pages/ReportsAnalyticsPage';
import { BudgetIntelligencePage } from './pages/BudgetIntelligencePage';
import { VolunteerManagementPage } from './pages/VolunteerManagementPage';
import { FeedbackAnalyticsPage } from './pages/FeedbackAnalyticsPage';

const PageSkeleton: React.FC = () => (
  <div className="space-y-6 animate-pulse">
    <div className="h-36 rounded-2xl bg-slate-900/90 border border-slate-800" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-28 rounded-2xl bg-slate-900/90 border border-slate-800" />
      ))}
    </div>
    <div className="h-72 rounded-2xl bg-slate-900/90 border border-slate-800" />
  </div>
);

const AppContent: React.FC = () => {
  const { currentPage, isLoading } = useApp();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'login':
        return <LoginPage />;
      case 'student-dashboard':
        return <StudentDashboard />;
      case 'faculty-dashboard':
        return <FacultyDashboard />;
      case 'admin-dashboard':
        return <AdminDashboard />;
      case 'create-event':
        return <CreateEventPage />;
      case 'ai-planner':
        return <AIPlannerPage />;
      case 'venue-calendar':
        return <VenueCalendarPage />;
      case 'timetable':
        return <EventTimetablePage />;
      case 'budget-planner':
        return <BudgetIntelligencePage />;
      case 'volunteers':
        return <VolunteerManagementPage />;
      case 'feedback':
        return <FeedbackAnalyticsPage />;
      case 'event-registration':
        return <StudentRegistrationPage />;
      case 'attendance':
        return <AttendancePage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'analytics':
        return <ReportsAnalyticsPage />;
      default:
        return <AdminDashboard />;
    }
  };

  return (
    <div className="min-h-screen bg-[#080E21] text-slate-100 flex flex-row pb-16 lg:pb-0">
      {/* Consistent Sidebar Navigation */}
      <Sidebar
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main View Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Navbar onToggleMobileMenu={() => setIsMobileMenuOpen(prev => !prev)} />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {isLoading ? <PageSkeleton /> : renderCurrentPage()}
        </main>
      </div>

      {/* Touch-Friendly Mobile Bottom Tab Bar */}
      <MobileBottomTabBar />

      {/* Retrieval-grounded AI Event Assistant Widget */}
      {currentPage !== 'login' && <CampusChatbotWidget />}

      {/* Global Toast Feedback */}
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
