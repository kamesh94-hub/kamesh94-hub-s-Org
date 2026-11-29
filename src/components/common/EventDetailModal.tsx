import React, { useState } from 'react';
import { CampusEvent } from '../../types';
import { useApp } from '../../context/AppContext';
import { Badge } from './Badge';
import { 
  X, Calendar, Clock, MapPin, Users, Award, 
  CheckCircle, XCircle, AlertCircle, ShieldCheck, Mail
} from 'lucide-react';

interface EventDetailModalProps {
  event: CampusEvent | null;
  onClose: () => void;
  onRegisterClick?: (event: CampusEvent) => void;
}

export const EventDetailModal: React.FC<EventDetailModalProps> = ({ 
  event, 
  onClose,
  onRegisterClick
}) => {
  const { currentUser, updateEventStatus } = useApp();
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);

  if (!event) return null;

  const handleApprove = async () => {
    await updateEventStatus(event.id, 'approved');
    onClose();
  };

  const handleReject = async () => {
    if (!showRejectInput) {
      setShowRejectInput(true);
      return;
    }
    await updateEventStatus(event.id, 'rejected', rejectReason || 'Administrative schedule / policy restriction');
    onClose();
  };

  const isUserRegistered = currentUser.registeredEvents.includes(event.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Banner header */}
        <div className="relative h-44 sm:h-52 w-full overflow-hidden shrink-0">
          <img
            src={event.bannerUrl}
            alt={event.title}
            className="w-full h-full object-cover brightness-75"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/60 to-transparent" />
          
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition border border-slate-700/60"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-medium">
                  {event.category}
                </span>
                <span className="text-xs text-slate-300 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700">
                  {event.department}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                {event.title}
              </h2>
            </div>
            <div className="shrink-0 mb-1">
              <Badge status={event.status} size="lg" />
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-200">
          {/* Key Facts bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Date</p>
                <p className="text-xs font-semibold text-white">{event.date}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Time</p>
                <p className="text-xs font-semibold text-white">{event.startTime} - {event.endTime}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Venue</p>
                <p className="text-xs font-semibold text-white truncate max-w-[120px]">{event.venueName}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Capacity</p>
                <p className="text-xs font-semibold text-white">
                  {event.registeredCount} / {event.maxCapacity} ({Math.round((event.registeredCount / event.maxCapacity) * 100)}%)
                </p>
              </div>
            </div>
          </div>

          {/* Temporary hold notice */}
          {event.status === 'pending' && event.holdExpiresAt && (
            <div className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
              event.holdExpiresAt > Date.now() 
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' 
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}>
              <Clock className="h-4 w-4 shrink-0" />
              <div>
                <span className="font-semibold">
                  {event.holdExpiresAt > Date.now() ? 'Temporary Booking Hold Active' : 'Temporary Hold Expired'}:
                </span>{' '}
                {event.holdExpiresAt > Date.now() 
                  ? `Hold expires at ${new Date(event.holdExpiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Slot will be automatically released if not approved.` 
                  : 'The holding period has lapsed. Slot is subject to reallocation.'}
              </div>
            </div>
          )}

          {/* Rejection notice if any */}
          {event.rejectionReason && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Event Not Approved</p>
                <p className="mt-0.5 text-rose-200/90">{event.rejectionReason}</p>
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">About This Event</h4>
            <p className="text-sm text-slate-300 leading-relaxed bg-slate-950/30 p-4 rounded-xl border border-slate-800/80">
              {event.description}
            </p>
          </div>

          {/* Equipment & Facilities */}
          {event.equipment && event.equipment.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Requested Equipment & Facilities</h4>
              <div className="flex flex-wrap gap-2">
                {event.equipment.map((eq, i) => (
                  <span key={i} className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-cyan-200 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    {eq}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Faculty & Organizer Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800">
              <p className="text-slate-400 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Faculty Coordinator
              </p>
              <p className="font-semibold text-white text-sm">{event.facultyCoordinator}</p>
              <p className="text-slate-400 flex items-center gap-1 mt-1 text-[11px]">
                <Mail className="h-3 w-3" /> {event.facultyEmail}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800">
              <p className="text-slate-400 mb-1 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-cyan-400" /> Organizing Body
              </p>
              <p className="font-semibold text-white text-sm">{event.organizer}</p>
              <p className="text-slate-400 mt-1 text-[11px]">
                Estimated Budget: {event.budget ? `$${event.budget.toLocaleString()}` : 'Allocated'}
              </p>
            </div>
          </div>

          {/* Admin Rejection input mode */}
          {showRejectInput && (
            <div className="p-4 rounded-xl bg-slate-950 border border-rose-500/40 space-y-2 animate-in fade-in">
              <label className="text-xs font-semibold text-rose-300">Specify Reason for Rejection / Modification:</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Venue capacity insufficient, conflict with exam schedule, budget exceeds limit..."
                className="w-full text-xs p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-rose-400"
                rows={2}
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition"
          >
            Close
          </button>

          {/* Action buttons based on Role & Status */}
          <div className="flex items-center gap-2">
            {currentUser.role === 'admin' && (event.status === 'pending' || event.status === 'in_review') && (
              <>
                <button
                  onClick={handleReject}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs sm:text-sm font-semibold transition"
                >
                  <XCircle className="h-4 w-4" />
                  {showRejectInput ? 'Confirm Rejection' : 'Reject Event'}
                </button>
                <button
                  onClick={handleApprove}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition shadow-lg shadow-emerald-500/20"
                >
                  <CheckCircle className="h-4 w-4" />
                  Approve Event
                </button>
              </>
            )}

            {currentUser.role === 'student' && event.status === 'approved' && event.registrationOpen !== false && (
              isUserRegistered ? (
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-emerald-400 bg-emerald-500/10 px-4 py-2 rounded-xl border border-emerald-500/20 font-medium">
                  <CheckCircle className="h-4 w-4" /> Already Enrolled
                </div>
              ) : (
                <button
                  onClick={() => {
                    if (onRegisterClick) onRegisterClick(event);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-6 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs sm:text-sm font-semibold transition shadow-lg shadow-cyan-500/25"
                >
                  Register Now
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
