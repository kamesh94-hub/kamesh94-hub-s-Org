import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Badge } from '../components/common/Badge';
import { SafeImage } from '../components/common/SafeImage';
import { Venue } from '../types';
import { 
  Building2, Calendar, Clock, Users, CheckCircle2, 
  AlertTriangle, ChevronLeft, ChevronRight, Plus, MapPin, Phone
} from 'lucide-react';

export const VenueCalendarPage: React.FC = () => {
  const { venues, events, setCurrentPage } = useApp();

  const [selectedVenueId, setSelectedVenueId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [selectedSlotDetails, setSelectedSlotDetails] = useState<{
    time: string;
    venue: Venue;
    status: 'available' | 'reserved' | 'unavailable';
    eventTitle?: string;
    department?: string;
  } | null>(null);

  // Time slots from 08:00 to 20:00
  const timeSlots = [
    '08:00 - 10:00',
    '10:00 - 12:00',
    '12:00 - 14:00',
    '14:00 - 16:00',
    '16:00 - 18:00',
    '18:00 - 20:00'
  ];

  const displayedVenues = selectedVenueId === 'all' 
    ? venues 
    : venues.filter(v => v.id === selectedVenueId);

  // Helper to determine slot status for a venue on selectedDate
  const getSlotStatus = (venue: Venue, slotTime: string) => {
    if (venue.currentStatus === 'maintenance') {
      return {
        status: 'unavailable' as const,
        eventTitle: 'Scheduled HVAC & Electrical Maintenance',
        department: 'Campus Estate Works'
      };
    }

    const slotStart = slotTime.split(' - ')[0];

    // Check matching event
    const nowMs = Date.now();
    const matchedEvent = events.find(e => {
      if (e.venueId !== venue.id) return false;
      if (e.date !== selectedDate) return false;
      if (e.status === 'rejected' || e.status === 'cancelled' || e.status === 'expired') return false;
      // Check if pending hold is expired
      if (e.status === 'pending' && e.holdExpiresAt && e.holdExpiresAt < nowMs) return false;
      return e.startTime <= slotStart && e.endTime > slotStart;
    });

    if (matchedEvent) {
      const isHold = matchedEvent.status === 'pending' || matchedEvent.status === 'in_review';
      return {
        status: 'reserved' as const,
        eventTitle: matchedEvent.title,
        department: matchedEvent.department,
        isTemporaryHold: isHold,
        holdExpiresAt: matchedEvent.holdExpiresAt,
        statusLabel: isHold ? 'Temporary Hold' : 'Officially Confirmed'
      };
    }

    return {
      status: 'available' as const,
      eventTitle: 'Slot Open for Booking',
      department: 'Available'
    };
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <Building2 className="h-3.5 w-3.5" />
            Infrastructure & Facilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Interactive Venue Booking Calendar
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Real-time visual schedule grid for lecture halls, auditoriums, and open arenas across the university campus.
          </p>
        </div>

        <button
          onClick={() => setCurrentPage('create-event')}
          className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center gap-2 self-start md:self-auto"
        >
          <Plus className="h-4 w-4" />
          Book Time Slot
        </button>
      </div>

      {/* Filter and Date Bar */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Venue filter pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 lg:pb-0 scrollbar-none">
          <button
            onClick={() => setSelectedVenueId('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              selectedVenueId === 'all'
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            All Venues ({venues.length})
          </button>
          {venues.map((v) => (
            <button
              key={v.id}
              onClick={() => setSelectedVenueId(v.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                selectedVenueId === v.id
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                  : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
              }`}
            >
              {v.name.split(' ')[0]} {v.name.split(' ')[1]}
            </button>
          ))}
        </div>

        {/* Date Selector */}
        <div className="flex items-center gap-3 self-end lg:self-auto">
          <label className="text-xs font-semibold text-slate-400">Date:</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
          />
        </div>
      </div>

      {/* Legend Indicator */}
      <div className="flex items-center gap-6 text-xs text-slate-300 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 flex-wrap">
        <span className="font-semibold text-white">Status Key:</span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-md bg-emerald-500/30 border border-emerald-400"></span>
          Available for Booking
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-md bg-amber-500/30 border border-amber-400"></span>
          Reserved / Booked
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-md bg-rose-500/30 border border-rose-400"></span>
          Unavailable / Facility Maintenance
        </span>
      </div>

      {/* Calendar Matrix Grid */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6 overflow-x-auto">
        <div className="min-w-[800px] space-y-4">
          {displayedVenues.map((venue) => (
            <div
              key={venue.id}
              className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/90 space-y-3"
            >
              {/* Venue Header Info */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={venue.image}
                    alt={venue.name}
                    className="w-12 h-12 rounded-lg object-cover border border-slate-800 shrink-0"
                    fallbackLabel={venue.name}
                  />
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      {venue.name}
                      <Badge status={venue.currentStatus} size="sm" />
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {venue.building} • Max Capacity: <strong className="text-cyan-300">{venue.capacity} seats</strong>
                    </p>
                  </div>
                </div>

                <div className="text-right text-xs text-slate-400 hidden sm:block">
                  <p>In-charge: {venue.incharge}</p>
                  <p className="text-[11px] text-slate-500">{venue.contactNumber}</p>
                </div>
              </div>

              {/* Time Slots Row */}
              <div className="grid grid-cols-6 gap-2">
                {timeSlots.map((slot) => {
                  const slotInfo = getSlotStatus(venue, slot);

                  let cardStyle = 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20';
                  if (slotInfo.status === 'reserved') {
                    cardStyle = 'bg-amber-500/10 border-amber-500/30 text-amber-200 hover:bg-amber-500/20';
                  } else if (slotInfo.status === 'unavailable') {
                    cardStyle = 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20';
                  }

                  return (
                    <button
                      key={slot}
                      onClick={() => setSelectedSlotDetails({
                        time: slot,
                        venue,
                        status: slotInfo.status,
                        eventTitle: slotInfo.eventTitle,
                        department: slotInfo.department
                      })}
                      className={`p-2.5 rounded-xl border text-left transition flex flex-col justify-between h-20 ${cardStyle}`}
                    >
                      <span className="text-[10px] font-mono font-bold">{slot}</span>
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold block truncate capitalize">
                          {slotInfo.status}
                        </span>
                        <span className="text-[9px] text-slate-400 block truncate">
                          {slotInfo.eventTitle}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Slot Details Modal */}
      {selectedSlotDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-cyan-400 font-bold">Slot Inspection</span>
                <h3 className="text-base font-bold text-white mt-0.5">{selectedSlotDetails.venue.name}</h3>
              </div>
              <Badge status={selectedSlotDetails.status} size="md" />
            </div>

            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Date:</span>
                <span className="font-semibold text-white">{selectedDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Time Interval:</span>
                <span className="font-semibold text-cyan-300">{selectedSlotDetails.time}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Auditorium Capacity:</span>
                <span className="font-semibold text-white">{selectedSlotDetails.venue.capacity} attendees</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Occupant / Activity:</span>
                <span className="font-semibold text-white truncate max-w-[200px]">{selectedSlotDetails.eventTitle}</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setSelectedSlotDetails(null)}
                className="flex-1 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
              >
                Close
              </button>
              {selectedSlotDetails.status === 'available' && (
                <button
                  onClick={() => {
                    setSelectedSlotDetails(null);
                    setCurrentPage('create-event');
                  }}
                  className="flex-1 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold shadow-md shadow-cyan-500/20"
                >
                  Book This Slot
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
