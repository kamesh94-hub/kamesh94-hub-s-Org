import React from 'react';
import { Registration } from '../../types';
import { X, Download, CheckCircle, Calendar, MapPin, User, Hash, Sparkles } from 'lucide-react';

interface DigitalPassModalProps {
  registration: Registration | null;
  onClose: () => void;
}

export const DigitalPassModal: React.FC<DigitalPassModalProps> = ({ registration, onClose }) => {
  if (!registration) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header gradient band */}
        <div className="bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-700 p-5 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1 rounded-lg bg-black/20 hover:bg-black/40 text-white/90 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 text-cyan-200 text-xs font-semibold uppercase tracking-wider mb-1">
            <Sparkles className="h-3.5 w-3.5" />
            Official University E-Pass
          </div>
          <h3 className="text-xl font-bold leading-tight">{registration.eventTitle}</h3>
          <p className="text-xs text-white/80 mt-1">Verified Entry Pass & Attendance Token</p>
        </div>

        {/* Pass Details */}
        <div className="p-6 space-y-4">
          {/* Registration Confirmation Banner */}
          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
            <span className="flex items-center gap-1.5 font-bold">
              <CheckCircle className="h-4 w-4 text-emerald-400" />
              Registration Confirmed
            </span>
            <span className="text-[11px] font-mono text-emerald-200/80">
              {registration.registeredAt}
            </span>
          </div>

          {/* Simulated QR Code Box */}
          <div className="flex flex-col items-center justify-center p-4 bg-slate-950/80 rounded-xl border border-slate-800">
            <div className="w-44 h-44 bg-white p-3 rounded-lg shadow-inner flex flex-col items-center justify-center relative">
              {/* SVG QR Code Simulation */}
              <svg viewBox="0 0 100 100" className="w-full h-full text-slate-900">
                <rect x="0" y="0" width="100" height="100" fill="white" />
                {/* Position detection patterns */}
                <rect x="5" y="5" width="26" height="26" fill="black" />
                <rect x="9" y="9" width="18" height="18" fill="white" />
                <rect x="13" y="13" width="10" height="10" fill="black" />

                <rect x="69" y="5" width="26" height="26" fill="black" />
                <rect x="73" y="9" width="18" height="18" fill="white" />
                <rect x="77" y="13" width="10" height="10" fill="black" />

                <rect x="5" y="69" width="26" height="26" fill="black" />
                <rect x="9" y="73" width="18" height="18" fill="white" />
                <rect x="13" y="77" width="10" height="10" fill="black" />

                {/* Random QR data matrix modules */}
                <rect x="36" y="8" width="6" height="6" fill="black" />
                <rect x="46" y="8" width="6" height="6" fill="black" />
                <rect x="56" y="14" width="6" height="6" fill="black" />
                <rect x="36" y="20" width="6" height="6" fill="black" />
                <rect x="44" y="24" width="6" height="6" fill="black" />
                <rect x="54" y="24" width="6" height="6" fill="black" />

                <rect x="10" y="38" width="6" height="6" fill="black" />
                <rect x="22" y="38" width="6" height="6" fill="black" />
                <rect x="34" y="38" width="6" height="6" fill="black" />
                <rect x="46" y="36" width="8" height="8" fill="black" />
                <rect x="60" y="38" width="6" height="6" fill="black" />
                <rect x="72" y="38" width="6" height="6" fill="black" />
                <rect x="84" y="38" width="6" height="6" fill="black" />

                <rect x="14" y="48" width="6" height="6" fill="black" />
                <rect x="28" y="48" width="6" height="6" fill="black" />
                <rect x="40" y="48" width="6" height="6" fill="black" />
                <rect x="52" y="48" width="6" height="6" fill="black" />
                <rect x="66" y="46" width="8" height="8" fill="black" />
                <rect x="80" y="48" width="6" height="6" fill="black" />

                <rect x="38" y="60" width="6" height="6" fill="black" />
                <rect x="50" y="60" width="6" height="6" fill="black" />
                <rect x="62" y="60" width="6" height="6" fill="black" />
                <rect x="74" y="60" width="6" height="6" fill="black" />
                <rect x="86" y="60" width="6" height="6" fill="black" />

                <rect x="38" y="74" width="6" height="6" fill="black" />
                <rect x="48" y="74" width="6" height="6" fill="black" />
                <rect x="58" y="72" width="8" height="8" fill="black" />
                <rect x="70" y="74" width="6" height="6" fill="black" />
                <rect x="82" y="80" width="8" height="8" fill="black" />
                <rect x="42" y="86" width="6" height="6" fill="black" />
                <rect x="56" y="86" width="6" height="6" fill="black" />
              </svg>
            </div>
            <p className="mt-2 text-[11px] font-mono text-cyan-400 tracking-wider">
              {registration.qrCodeValue}
            </p>
          </div>

          {/* Student & Event Meta */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950/40 p-4 rounded-xl border border-slate-800">
            <div>
              <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                <User className="h-3 w-3 text-cyan-400" /> Student
              </span>
              <p className="font-semibold text-white">{registration.studentName}</p>
            </div>
            <div>
              <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                <Hash className="h-3 w-3 text-cyan-400" /> Roll Number
              </span>
              <p className="font-semibold text-white">{registration.studentId}</p>
            </div>
            <div>
              <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                <Calendar className="h-3 w-3 text-cyan-400" /> Date
              </span>
              <p className="font-semibold text-white">{registration.eventDate}</p>
            </div>
            <div>
              <span className="text-slate-400 flex items-center gap-1 mb-0.5">
                <MapPin className="h-3 w-3 text-cyan-400" /> Venue
              </span>
              <p className="font-semibold text-white truncate">{registration.venueName}</p>
            </div>
          </div>

          {/* Attendance status */}
          <div className="flex items-center justify-between p-3 rounded-lg bg-slate-800/40 border border-slate-700/50">
            <span className="text-xs text-slate-300">Check-in Status:</span>
            {registration.checkedIn ? (
              <span className="flex items-center gap-1 text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                <CheckCircle className="h-3.5 w-3.5" /> Checked In ({registration.checkedInAt || 'Verified'})
              </span>
            ) : (
              <span className="text-xs font-medium text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
                Pending Entry Check-in
              </span>
            )}
          </div>

          {/* Buttons */}
          <div className="flex gap-2">
            <button
              onClick={() => {
                window.print();
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-sm transition shadow-lg shadow-cyan-500/20"
            >
              <Download className="h-4 w-4" />
              Download / Print Pass
            </button>
            <button
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-medium text-sm transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
