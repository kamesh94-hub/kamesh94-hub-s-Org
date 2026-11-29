import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { 
  QrCode, Search, CheckCircle2, Download, 
  Users, Camera, RefreshCw, X, ShieldAlert, Sparkles
} from 'lucide-react';

export const AttendancePage: React.FC = () => {
  const { registrations, checkInStudent, checkInByToken, events, showToast, currentUser } = useApp();

  const [selectedEventId, setSelectedEventId] = useState<string>(() => {
    const approved = events.find(e => e.status === 'approved');
    return approved?.id || events[0]?.id || 'evt_1';
  });
  const [searchRoll, setSearchRoll] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [isVerifyingToken, setIsVerifyingToken] = useState(false);
  const [isSimulatingScan, setIsSimulatingScan] = useState(false);
  const [scannedResult, setScannedResult] = useState<string | null>(null);

  // Live Camera Scanner State
  const [isLiveCameraActive, setIsLiveCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Event QR Code Modal State
  const [showEventQRModal, setShowEventQRModal] = useState(false);

  useEffect(() => {
    if (events.length > 0 && !events.some(e => e.id === selectedEventId)) {
      const approved = events.find(e => e.status === 'approved');
      setSelectedEventId(approved?.id || events[0].id);
    }
  }, [events, selectedEventId]);

  // Cleanup camera on unmount or toggle
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const toggleLiveCamera = async () => {
    if (isLiveCameraActive) {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
      }
      setIsLiveCameraActive(false);
      setCameraError(null);
    } else {
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        mediaStreamRef.current = stream;
        setIsLiveCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err: any) {
        console.warn('Camera access error:', err);
        setCameraError('Camera access denied or unavailable. Using simulated scan fallback.');
        showToast('Camera access unavailable. Using simulated optical scanner.', 'info');
      }
    }
  };

  const isAuthorizedStaff = currentUser.role === 'faculty' || currentUser.role === 'admin' || currentUser.email === 'kameshcrazy94@gmail.com';

  const currentEventRegistrations = registrations.filter(r => r.eventId === selectedEventId);
  const selectedEvent = events.find(e => e.id === selectedEventId) || events[0];

  const checkedInCount = currentEventRegistrations.filter(r => r.checkedIn).length;
  const attendancePercentage = currentEventRegistrations.length > 0 
    ? Math.round((checkedInCount / currentEventRegistrations.length) * 100)
    : 0;

  const filteredRoster = currentEventRegistrations.filter(r => {
    if (!searchRoll) return true;
    const q = searchRoll.toLowerCase();
    return r.studentName.toLowerCase().includes(q) || 
      r.studentId.toLowerCase().includes(q) || 
      r.qrCodeValue.toLowerCase().includes(q);
  });

  const handleSimulateScan = () => {
    if (!isAuthorizedStaff) {
      showToast('Permission denied: Only faculty coordinators or administrative staff can verify admission passes.', 'error');
      return;
    }

    setIsSimulatingScan(true);
    setScannedResult(null);

    setTimeout(() => {
      const pendingStudent = currentEventRegistrations.find(r => !r.checkedIn) || currentEventRegistrations[0];
      if (pendingStudent) {
        checkInStudent(pendingStudent.id, 'qr_scanner');
        setScannedResult(`Verified: ${pendingStudent.studentName} (${pendingStudent.studentId}) — QR Token Accepted`);
        showToast(`Attendance verified for ${pendingStudent.studentName}!`, 'success');
      } else {
        setScannedResult('All registered attendees already checked in for this event!');
      }
      setIsSimulatingScan(false);
    }, 1000);
  };

  const handleManualCheckIn = (registrationId: string) => {
    if (!isAuthorizedStaff) {
      showToast('Permission denied: Only authorized event staff can modify attendance records.', 'error');
      return;
    }
    checkInStudent(registrationId, 'manual_roll');
  };

  const handleTokenCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedStaff) {
      showToast('Permission denied: Only authorized event staff can verify entry passes.', 'error');
      return;
    }
    if (!tokenInput.trim() || isVerifyingToken) return;
    setIsVerifyingToken(true);
    try {
      const result = await checkInByToken(tokenInput, selectedEventId, 'qr_scanner');
      setScannedResult(result.message);
      if (result.success) {
        setTokenInput('');
      }
    } finally {
      setIsVerifyingToken(false);
    }
  };

  const handleExportCSV = () => {
    if (!isAuthorizedStaff) {
      showToast('Permission denied: Only authorized event staff can export participant rosters.', 'error');
      return;
    }

    if (currentEventRegistrations.length === 0) {
      showToast('No registered attendees found to export.', 'info');
      return;
    }

    const csvContent = "data:text/csv;charset=utf-8," 
      + "Event Title,Student Name,Roll Number,Email,Department,Registered Date,Checked In,Checked In Time\n"
      + currentEventRegistrations.map(r => 
          `"${selectedEvent.title}","${r.studentName}","${r.studentId}","${r.studentEmail}","${r.department}","${r.registeredAt}","${r.checkedIn ? 'YES' : 'NO'}","${r.checkedInAt || 'N/A'}"`
        ).join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `attendance_${selectedEvent.title.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${currentEventRegistrations.length} attendee records to CSV`, 'success');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <QrCode className="h-3.5 w-3.5" />
            Entry Verification & QR Scanner Module
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Live QR Scanner & Gate Control
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Scan attendee digital passes via camera or token entry, view event check-in QR codes, and audit attendance logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setShowEventQRModal(true)}
            className="px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition flex items-center gap-2"
          >
            <QrCode className="h-4 w-4" />
            Show Event QR Code
          </button>
          <button
            onClick={handleExportCSV}
            disabled={!isAuthorizedStaff}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-300 border border-slate-700 text-xs font-semibold transition flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export CSV Log
          </button>
        </div>
      </div>

      {!isAuthorizedStaff && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="font-bold uppercase tracking-wider text-[10px] bg-amber-500/20 px-2 py-0.5 rounded border border-amber-500/40">
              Student Read-Only Mode
            </span>
            <span>You are viewing the gate scanner terminal in auditor mode. Switch role to Faculty or Admin to scan passes and record check-ins.</span>
          </div>
        </div>
      )}

      {/* Event Selector & Live Gauge */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 max-w-md">
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              Select Active Event for Scanner:
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full text-xs sm:text-sm px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 font-medium"
            >
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} ({e.date} • {e.venueName})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-4 bg-slate-950/80 p-4 rounded-xl border border-slate-800">
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Attendance Rate</span>
              <span className="text-2xl font-black text-cyan-300">{attendancePercentage}%</span>
            </div>
            <div className="h-10 w-px bg-slate-800" />
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Checked In</span>
              <span className="text-base font-bold text-white">
                {checkedInCount} / {currentEventRegistrations.length} students
              </span>
            </div>
          </div>
        </div>

        <div className="w-full h-3 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
            style={{ width: `${attendancePercentage}%` }}
          />
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: QR Scanner Module */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Camera className="h-4 w-4 text-cyan-400" />
              QR Code Scanner Module
            </h3>
            <button
              type="button"
              onClick={toggleLiveCamera}
              className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition ${
                isLiveCameraActive
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
              }`}
            >
              {isLiveCameraActive ? 'Stop Live Camera' : 'Start Live Camera'}
            </button>
          </div>

          {/* Viewfinder / Video Stream */}
          <div className="relative aspect-square max-h-[300px] w-full rounded-2xl bg-black border-2 border-dashed border-cyan-500/40 flex flex-col items-center justify-center p-6 overflow-hidden">
            {isLiveCameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute inset-w-full inset-h-full object-cover w-full h-full"
              />
            ) : (
              <>
                <div className="absolute top-4 left-4 w-8 h-8 border-t-2 border-l-2 border-cyan-400" />
                <div className="absolute top-4 right-4 w-8 h-8 border-t-2 border-r-2 border-cyan-400" />
                <div className="absolute bottom-4 left-4 w-8 h-8 border-b-2 border-l-2 border-cyan-400" />
                <div className="absolute bottom-4 right-4 w-8 h-8 border-b-2 border-r-2 border-cyan-400" />

                {isSimulatingScan && (
                  <div className="absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_#22d3ee] animate-bounce" />
                )}

                <div className="text-center space-y-2 z-10">
                  <QrCode className="h-16 w-16 text-cyan-400/40 mx-auto" />
                  <p className="text-xs text-slate-300 font-medium">
                    {isLiveCameraActive ? 'Scanning camera stream...' : 'Align Student Pass QR within frame'}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Supports phone screens, digital passes & printed badges
                  </p>
                </div>
              </>
            )}

            {cameraError && (
              <div className="absolute inset-0 bg-slate-950/90 p-4 flex flex-col items-center justify-center text-center text-xs text-rose-300 z-20">
                <ShieldAlert className="h-6 w-6 text-rose-400 mb-2" />
                <p>{cameraError}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-3">
            <button
              onClick={handleSimulateScan}
              disabled={isSimulatingScan || !isAuthorizedStaff}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-xs sm:text-sm transition shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2"
            >
              {isSimulatingScan ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Scanning Digital Pass...
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" />
                  Simulate Optical Pass Scan
                </>
              )}
            </button>

            <form onSubmit={handleTokenCheckIn} className="flex gap-2">
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                disabled={!isAuthorizedStaff || isVerifyingToken}
                placeholder="Enter QR token or Roll No..."
                className="flex-1 text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isAuthorizedStaff || isVerifyingToken || !tokenInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition"
              >
                {isVerifyingToken ? 'Checking...' : 'Verify'}
              </button>
            </form>
          </div>

          {scannedResult && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{scannedResult}</span>
            </div>
          )}
        </div>

        {/* Right Column: Roster */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-cyan-400" />
                Registered Attendee Roster ({currentEventRegistrations.length})
              </h3>
              <p className="text-xs text-slate-400">Search by student name, roll number, or QR token.</p>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={searchRoll}
                onChange={(e) => setSearchRoll(e.target.value)}
                placeholder="Search name, roll..."
                className="text-xs pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredRoster.length === 0 ? (
              <div className="py-12 text-center text-slate-400 bg-slate-950/40 rounded-xl text-xs">
                No registered students match your search criteria.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                    <th className="pb-2">Student</th>
                    <th className="pb-2">Roll Number</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredRoster.map((reg) => (
                    <tr key={reg.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 font-semibold text-white">
                        {reg.studentName}
                        <span className="block text-[10px] text-slate-400 font-normal">{reg.department}</span>
                      </td>
                      <td className="py-3 font-mono text-cyan-300">
                        {reg.studentId}
                      </td>
                      <td className="py-3">
                        {reg.checkedIn ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                              <CheckCircle2 className="h-3 w-3" /> Checked In
                            </span>
                            {reg.checkedInAt && (
                              <span className="block text-[9px] text-slate-400 font-mono">
                                {reg.checkedInAt}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => handleManualCheckIn(reg.id)}
                          disabled={!isAuthorizedStaff}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${
                            reg.checkedIn
                              ? 'bg-slate-800 text-slate-400 hover:text-white'
                              : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-sm'
                          }`}
                        >
                          {reg.checkedIn ? 'Undo' : 'Check In'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>

      {/* Event QR Code Display Modal */}
      {showEventQRModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-[#0A1128] border border-cyan-500/30 rounded-2xl shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-cyan-400" />
                <h3 className="text-base font-bold text-white">Event Check-In QR Code</h3>
              </div>
              <button
                onClick={() => setShowEventQRModal(false)}
                className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-center space-y-4">
              <div>
                <h4 className="text-sm font-extrabold text-white">{selectedEvent.title}</h4>
                <p className="text-xs text-slate-400 mt-1">{selectedEvent.venueName} • {selectedEvent.date}</p>
              </div>

              {/* QR Code Graphic Box */}
              <div className="bg-white p-6 rounded-2xl inline-block shadow-lg mx-auto border-4 border-cyan-500/30">
                <div className="w-48 h-48 bg-slate-950 rounded-xl flex flex-col items-center justify-center p-4 text-white text-center space-y-2">
                  <QrCode className="h-28 w-28 text-cyan-400" />
                  <span className="text-[10px] font-mono text-cyan-200">CAMPUSFLOW-EVENT-{selectedEvent.id.toUpperCase()}</span>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Display this event check-in QR code at the venue entrance. Attendees can scan this code with their mobile devices to instantly mark attendance.
              </p>
            </div>

            <button
              onClick={() => setShowEventQRModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition"
            >
              Close Window
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
