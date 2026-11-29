import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { normalizeVolunteerTeams } from '../volunteers/volunteerEngine';
import { VolunteerAllocationPlan, VolunteerTeamKey } from '../types';
import {
  Users,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  UserPlus,
  ShieldCheck,
  Clock
} from 'lucide-react';

export const VolunteerManagementPage: React.FC = () => {
  const {
    events,
    volunteerPlans,
    currentUser,
    getAuthHeaders,
    geminiConfigured,
    showToast
  } = useApp();

  const isStaff = currentUser.role === 'admin' || currentUser.role === 'faculty';

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [eventTitle, setEventTitle] = useState('HackCampus 2026: National AI Hackathon');
  const [expectedParticipants, setExpectedParticipants] = useState<number>(250);
  const [venueName, setVenueName] = useState('Alan Turing Computing Innovation Hall');
  const [eventScope, setEventScope] = useState('36-hour coding hackathon with registration desk, mentor zones, livestreaming, and meals');

  const [draftPlan, setDraftPlan] = useState<VolunteerAllocationPlan | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [newVolInputs, setNewVolInputs] = useState<Record<string, { name: string; studentId: string }>>({});

  const handleSelectEvent = (id: string) => {
    setSelectedEventId(id);
    const ev = events.find((e) => e.id === id);
    if (ev) {
      setEventTitle(ev.title);
      setExpectedParticipants(ev.expectedAttendance || 150);
      setVenueName(ev.venueName);
      setEventScope(ev.description || '');
    }
  };

  const handleGenerateVolunteers = async () => {
    if (!isStaff) {
      showToast('Only faculty coordinators or administrators can generate volunteer plans.', 'error');
      return;
    }
    setIsGenerating(true);
    setApiError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/volunteers/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId: selectedEventId || undefined,
          eventTitle,
          expectedParticipants,
          venueName,
          eventScope
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to generate AI volunteer plan.';
        setApiError(msg);
        showToast(msg, 'error');
        return;
      }
      setDraftPlan(data.volunteerPlan);
      showToast('AI volunteer recommendations ready for organizer review.', 'success');
    } catch (err: any) {
      setApiError(err?.message || 'Network error generating volunteer allocation.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUpdateTeamCount = (teamKey: VolunteerTeamKey, count: number) => {
    if (!draftPlan) return;
    const updated = draftPlan.teams.map((t) =>
      t.teamKey === teamKey ? { ...t, recommendedCount: Math.max(1, Math.min(100, count || 1)) } : t
    );
    const normalized = normalizeVolunteerTeams(updated);
    setDraftPlan({
      ...draftPlan,
      teams: normalized.teams,
      totalVolunteersRequired: normalized.totalVolunteersRequired,
      approvalStatus: 'organizer_reviewed'
    });
  };

  const handleAssignVolunteer = (teamKey: VolunteerTeamKey) => {
    if (!draftPlan) return;
    const input = newVolInputs[teamKey];
    if (!input?.name?.trim()) {
      showToast('Enter a volunteer name before assigning.', 'warning');
      return;
    }
    const updatedTeams = draftPlan.teams.map((t) =>
      t.teamKey === teamKey
        ? {
            ...t,
            assignedVolunteers: [
              ...t.assignedVolunteers,
              { name: input.name.trim(), studentId: input.studentId?.trim() || undefined }
            ]
          }
        : t
    );
    setDraftPlan({
      ...draftPlan,
      teams: updatedTeams,
      approvalStatus: 'organizer_reviewed'
    });
    setNewVolInputs((prev) => ({ ...prev, [teamKey]: { name: '', studentId: '' } }));
  };

  const handleApproveRoster = async () => {
    if (!draftPlan || !isStaff) return;
    setIsApproving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/volunteers/approve', {
        method: 'POST',
        headers,
        body: JSON.stringify({ volunteerPlan: draftPlan })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Approval failed.', 'error');
        return;
      }
      setDraftPlan(data.volunteerPlan);
      showToast('Volunteer allocation approved and saved to Cloud Firestore.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to approve volunteer plan.', 'error');
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-2">
            <Users className="h-4 w-4 text-cyan-400" />
            <span>Workforce Planning · 7 Operational Teams</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            AI Volunteer Team Allocation & Roster
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Generate structured team sizing and responsibilities across all 7 campus support units, assign student leads, and approve rosters before activation.
          </p>
        </div>

        {draftPlan && (
          <div className="text-right bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 self-start md:self-auto">
            <span className="text-[11px] text-slate-400 block">Total Volunteers Required</span>
            <span className="text-2xl font-extrabold text-cyan-300 font-mono tabular-nums">
              {draftPlan.totalVolunteersRequired}
            </span>
          </div>
        )}
      </div>

      {geminiConfigured === false && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <p className="font-bold text-amber-300">Gemini API Key Required for AI Team Generation</p>
            <p className="mt-0.5">
              Set <code className="font-mono">GEMINI_API_KEY</code> in AI Studio Secrets to generate live volunteer allocations.
            </p>
          </div>
        </div>
      )}

      {/* Generator Controls */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white">Event Staffing Brief</h3>
            <p className="text-xs text-slate-400">Link an event or specify headcount and venue to compute volunteer distribution.</p>
          </div>
          <select
            value={selectedEventId}
            onChange={(e) => handleSelectEvent(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
          >
            <option value="">Custom Event Staffing</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.expectedAttendance} est.)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Event Title</label>
            <input
              type="text"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Expected Participants</label>
            <input
              type="number"
              min={10}
              value={expectedParticipants}
              onChange={(e) => setExpectedParticipants(Math.max(10, Number(e.target.value)))}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Primary Venue</label>
            <input
              type="text"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Operational Scope & Logistics Needs</label>
            <input
              type="text"
              value={eventScope}
              onChange={(e) => setEventScope(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleGenerateVolunteers}
              disabled={isGenerating || !isStaff}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{isGenerating ? 'Planning Teams...' : 'Generate 7 Teams'}</span>
            </button>
          </div>
        </div>

        {apiError && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{apiError}</span>
          </div>
        )}
      </div>

      {/* Organizer Review & Approval Workspace */}
      {draftPlan && (
        <div className="space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Status:</span>
                <span className={`font-bold ${
                  draftPlan.approvalStatus === 'approved' ? 'text-emerald-400' : 'text-amber-300'
                }`}>
                  {draftPlan.approvalStatus === 'approved'
                    ? `Approved by ${draftPlan.approvedBy || 'Organizer'}`
                    : 'Awaiting Organizer Review & Explicit Approval'}
                </span>
              </div>
              <h3 className="text-base font-bold text-white mt-0.5">{draftPlan.eventTitle}</h3>
            </div>

            <button
              type="button"
              onClick={handleApproveRoster}
              disabled={isApproving || !isStaff}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs transition flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
            >
              {isApproving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              <span>{draftPlan.approvalStatus === 'approved' ? 'Update Approved Roster' : 'Approve & Save Volunteer Roster'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {draftPlan.teams.map((team) => {
              const inputVal = newVolInputs[team.teamKey] || { name: '', studentId: '' };
              return (
                <div
                  key={team.teamKey}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                      <div>
                        <h4 className="text-sm font-bold text-white">{team.teamName}</h4>
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 font-mono tabular-nums">
                          <Clock className="h-3 w-3 text-cyan-400" />
                          <span>Shift: {team.shiftWindow}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] text-slate-400">Slots:</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={team.recommendedCount}
                          onChange={(e) => handleUpdateTeamCount(team.teamKey, Number(e.target.value))}
                          className="w-16 text-center font-mono tabular-nums text-xs px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-cyan-300 font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-slate-300 mb-1">Key Responsibilities</p>
                      <ul className="space-y-1 text-xs text-slate-400">
                        {team.responsibilities.map((r, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">Skills: </span>
                      <span>{team.skillsRequired.join(' · ')}</span>
                    </div>
                  </div>

                  {/* Assigned Volunteers */}
                  <div className="pt-3 border-t border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-300">
                        Assigned Students ({team.assignedVolunteers.length}/{team.recommendedCount})
                      </span>
                    </div>

                    {team.assignedVolunteers.length > 0 && (
                      <div className="space-y-1">
                        {team.assignedVolunteers.map((v, idx) => (
                          <div key={idx} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                            <span className="text-white font-medium">{v.name}</span>
                            {v.studentId && <span className="text-[11px] font-mono text-slate-400">{v.studentId}</span>}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={inputVal.name}
                        onChange={(e) =>
                          setNewVolInputs((prev) => ({
                            ...prev,
                            [team.teamKey]: { ...inputVal, name: e.target.value }
                          }))
                        }
                        placeholder="Student name"
                        className="flex-1 text-xs px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                      />
                      <input
                        type="text"
                        value={inputVal.studentId}
                        onChange={(e) =>
                          setNewVolInputs((prev) => ({
                            ...prev,
                            [team.teamKey]: { ...inputVal, studentId: e.target.value }
                          }))
                        }
                        placeholder="Roll No."
                        className="w-24 text-xs px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleAssignVolunteer(team.teamKey)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 transition"
                        title="Assign student to team"
                      >
                        <UserPlus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Approved Volunteer Plans Archive */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 className="text-base font-bold text-white">Approved Volunteer Rosters ({volunteerPlans.length})</h3>
          <span className="text-xs text-slate-400">Stored in Cloud Firestore</span>
        </div>

        {volunteerPlans.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 bg-slate-950/50 rounded-xl border border-slate-800">
            No approved volunteer rosters yet. Generate and approve a team allocation above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {volunteerPlans.map((vp) => (
              <button
                key={vp.id}
                type="button"
                onClick={() => {
                  setDraftPlan(vp);
                  setEventTitle(vp.eventTitle);
                  setExpectedParticipants(vp.expectedParticipants);
                }}
                className="text-left p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 transition space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{vp.eventTitle}</span>
                  <span className="text-[11px] font-semibold text-emerald-400 shrink-0">Approved</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-2 font-mono tabular-nums">
                  <span>{vp.totalVolunteersRequired} volunteers</span>
                  <span>·</span>
                  <span>{vp.teams.length} teams</span>
                </div>
                <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-800/80">
                  Approved by {vp.approvedBy || 'Organizer'}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
