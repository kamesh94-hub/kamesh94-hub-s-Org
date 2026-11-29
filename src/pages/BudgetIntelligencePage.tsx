import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { BUDGET_CATEGORIES, computeVerifiedBudgetMetrics } from '../budget/budgetEngine';
import { EVENT_CATEGORIES } from '../data/mockData';
import { EventBudget, BudgetCategoryKey } from '../types';
import {
  Wallet,
  Sparkles,
  Save,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PieChart,
  TrendingUp,
  Download
} from 'lucide-react';

const CHART_COLORS = [
  '#06b6d4',
  '#3b82f6',
  '#10b981',
  '#a855f7',
  '#f59e0b',
  '#ec4899',
  '#6366f1',
  '#14b8a6',
  '#ef4444'
];

export const BudgetIntelligencePage: React.FC = () => {
  const {
    events,
    budgets,
    currentUser,
    getAuthHeaders,
    geminiConfigured,
    showToast
  } = useApp();

  const isStaff = currentUser.role === 'admin' || currentUser.role === 'faculty';

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [eventTitle, setEventTitle] = useState('National Level AI and Machine Learning Symposium');
  const [category, setCategory] = useState('Technical');
  const [totalBudgetLimit, setTotalBudgetLimit] = useState<number>(75000);
  const [expectedParticipants, setExpectedParticipants] = useState<number>(300);
  const [durationHours, setDurationHours] = useState<number>(8);
  const [facilitiesText, setFacilitiesText] = useState('Main Auditorium, Dual 4K Projectors, Gigabit LAN, PA Sound');

  const [activeBudget, setActiveBudget] = useState<EventBudget | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleSelectEvent = (id: string) => {
    setSelectedEventId(id);
    const ev = events.find((e) => e.id === id);
    if (ev) {
      setEventTitle(ev.title);
      setCategory(ev.category);
      setExpectedParticipants(ev.expectedAttendance || 150);
      if (ev.budget && ev.budget > 0) {
        setTotalBudgetLimit(ev.budget);
      }
      setFacilitiesText((ev.equipment || []).join(', '));
    }
  };

  // Recompute programmatic totals live whenever items or totalBudgetLimit changes
  const liveComputed = useMemo(() => {
    if (!activeBudget) return null;
    return computeVerifiedBudgetMetrics(totalBudgetLimit, activeBudget.items, {
      enforceCapNormalization: false
    });
  }, [activeBudget, totalBudgetLimit]);

  const handleGenerateBudget = async () => {
    if (!isStaff) {
      showToast('Only faculty coordinators or administrators can generate event budgets.', 'error');
      return;
    }
    setIsGenerating(true);
    setApiError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/budget/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId: selectedEventId || undefined,
          eventTitle,
          totalBudgetLimit,
          expectedParticipants,
          category,
          durationHours,
          facilitiesRequested: facilitiesText.split(',').map((s) => s.trim()).filter(Boolean)
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to generate AI budget.';
        setApiError(msg);
        showToast(msg, 'error');
        return;
      }
      setActiveBudget(data.budget);
      showToast('AI budget plan generated and programmatically verified.', 'success');
    } catch (err: any) {
      setApiError(err?.message || 'Network error generating budget.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleItemAmountChange = (key: BudgetCategoryKey, amount: number) => {
    if (!activeBudget) return;
    const updatedItems = activeBudget.items.map((item) =>
      item.key === key ? { ...item, allocatedAmount: Math.max(0, Math.round(amount || 0)) } : item
    );
    const verified = computeVerifiedBudgetMetrics(totalBudgetLimit, updatedItems, {
      enforceCapNormalization: false
    });
    setActiveBudget({
      ...activeBudget,
      totalBudgetLimit,
      items: verified.items,
      totalAllocated: verified.totalAllocated,
      remainingBudget: verified.remainingBudget,
      utilizationPercentage: verified.utilizationPercentage,
      withinBudget: verified.withinBudget
    });
  };

  const handleSaveBudget = async () => {
    if (!activeBudget || !liveComputed) return;
    if (!liveComputed.withinBudget) {
      showToast('Cannot save: total allocated amount exceeds the budget cap.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const payload: EventBudget = {
        ...activeBudget,
        eventTitle,
        category,
        expectedParticipants,
        durationHours,
        totalBudgetLimit,
        items: liveComputed.items,
        totalAllocated: liveComputed.totalAllocated,
        remainingBudget: liveComputed.remainingBudget,
        utilizationPercentage: liveComputed.utilizationPercentage,
        withinBudget: liveComputed.withinBudget
      };
      const res = await fetch('/api/ai/budget/save', {
        method: 'POST',
        headers,
        body: JSON.stringify({ budget: payload })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save budget to Firestore.', 'error');
        return;
      }
      setActiveBudget(data.budget);
      showToast('Budget plan saved to Cloud Firestore.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save budget.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportBudgetCSV = () => {
    if (!activeBudget || !liveComputed) return;
    const rows = [
      'Category,Allocated INR,Percentage,Rationale',
      ...liveComputed.items.map(
        (i) => `"${i.category}",${i.allocatedAmount},${i.percentage}%,"${i.rationale.replace(/"/g, '""')}"`
      ),
      `"TOTAL ALLOCATED",${liveComputed.totalAllocated},${liveComputed.utilizationPercentage}%,"Limit: INR ${totalBudgetLimit}"`
    ].join('\n');

    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `budget_${eventTitle.replace(/\s+/g, '_').toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Budget breakdown exported to CSV.', 'success');
  };

  // Build SVG Donut gradient segments
  const donutGradient = useMemo(() => {
    if (!liveComputed || liveComputed.totalAllocated === 0) {
      return 'conic-gradient(#1e293b 0deg 360deg)';
    }
    let currentDeg = 0;
    const segments: string[] = [];
    liveComputed.items.forEach((item, idx) => {
      const deg = (item.allocatedAmount / liveComputed.totalAllocated) * 360;
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      segments.push(`${color} ${currentDeg.toFixed(1)}deg ${(currentDeg + deg).toFixed(1)}deg`);
      currentDeg += deg;
    });
    return `conic-gradient(${segments.join(', ')})`;
  }, [liveComputed]);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-2">
            <Wallet className="h-4 w-4 text-cyan-400" />
            <span>Financial Planning · 9 Institutional Categories</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            AI Budget Intelligence & Allocation
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Generate structured INR cost breakdowns with Gemini and verify every total, percentage, and reserve cap programmatically before saving.
          </p>
        </div>

        {activeBudget && (
          <button
            type="button"
            onClick={handleExportBudgetCSV}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 text-xs font-semibold transition flex items-center gap-2 self-start md:self-auto whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Export Budget CSV
          </button>
        )}
      </div>

      {geminiConfigured === false && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <p className="font-bold text-amber-300">Gemini API Key Required for AI Generation</p>
            <p className="mt-0.5 text-amber-200/90">
              Configure <code className="font-mono">GEMINI_API_KEY</code> in AI Studio Secrets to generate live AI budget breakdowns. Saved budgets from Firestore remain viewable below.
            </p>
          </div>
        </div>
      )}

      {/* Input Panel */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-white">Event Cost Parameters</h3>
            <p className="text-xs text-slate-400">Select an existing campus event or enter custom event parameters.</p>
          </div>
          <select
            value={selectedEventId}
            onChange={(e) => handleSelectEvent(e.target.value)}
            className="text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
          >
            <option value="">Custom Event Parameters</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({ev.date})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Total Budget Cap (INR)</label>
            <input
              type="number"
              min={1000}
              value={totalBudgetLimit}
              onChange={(e) => setTotalBudgetLimit(Math.max(0, Number(e.target.value)))}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Participants</label>
            <input
              type="number"
              min={10}
              value={expectedParticipants}
              onChange={(e) => setExpectedParticipants(Math.max(10, Number(e.target.value)))}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Duration (Hours)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={durationHours}
              onChange={(e) => setDurationHours(Math.max(1, Number(e.target.value)))}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            >
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Required Facilities & Logistics</label>
            <input
              type="text"
              value={facilitiesText}
              onChange={(e) => setFacilitiesText(e.target.value)}
              placeholder="Comma-separated: Auditorium, PA Sound, Catering, Prizes..."
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={handleGenerateBudget}
              disabled={isGenerating || !isStaff}
              className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{isGenerating ? 'Calculating...' : 'Generate AI Budget'}</span>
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

      {/* Active Budget Workspace */}
      {activeBudget && liveComputed && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Editable 9-Category Ledger */}
          <div className="lg:col-span-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">Itemized Category Ledger</h3>
                <p className="text-xs text-slate-400">Adjust any line item below; totals and percentages update deterministically.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold px-3 py-1 rounded-lg border ${
                  liveComputed.withinBudget
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                }`}>
                  {liveComputed.withinBudget ? 'Within Budget Cap' : 'Over Budget Limit'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveBudget}
                  disabled={isSaving || !liveComputed.withinBudget || !isStaff}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  <span>Save Budget</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                    <th className="pb-3 font-semibold">Category</th>
                    <th className="pb-3 font-semibold">Allocation Rationale</th>
                    <th className="pb-3 font-semibold text-right">Share</th>
                    <th className="pb-3 font-semibold text-right">Amount (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {liveComputed.items.map((item, idx) => (
                    <tr key={item.key} className="hover:bg-slate-800/30">
                      <td className="py-3 pr-3 font-semibold text-white whitespace-nowrap">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-sm mr-2 align-middle"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        {item.category}
                      </td>
                      <td className="py-3 pr-4 text-slate-400 max-w-xs">{item.rationale}</td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-cyan-300">
                        {item.percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          value={item.allocatedAmount}
                          onChange={(e) => handleItemAmountChange(item.key, Number(e.target.value))}
                          className="w-28 text-right font-mono tabular-nums px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Programmatic Summary & Charts */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <PieChart className="h-4 w-4 text-cyan-400" />
                Verified Cost Distribution
              </h4>

              <div className="flex items-center justify-center py-2">
                <div
                  className="w-44 h-44 rounded-full flex items-center justify-center relative"
                  style={{ background: donutGradient }}
                >
                  <div className="w-28 h-28 rounded-full bg-slate-900 flex flex-col items-center justify-center text-center px-2">
                    <span className="text-[11px] text-slate-400">Allocated</span>
                    <span className="text-base font-extrabold text-white font-mono tabular-nums">
                      ₹{liveComputed.totalAllocated.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-cyan-400 font-mono tabular-nums">
                      {liveComputed.utilizationPercentage}% of cap
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-800 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Budget Cap</span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    ₹{totalBudgetLimit.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Allocated</span>
                  <span className="font-mono tabular-nums font-bold text-cyan-300">
                    ₹{liveComputed.totalAllocated.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Remaining Balance</span>
                  <span className={`font-mono tabular-nums font-bold ${
                    liveComputed.remainingBudget >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                    {liveComputed.remainingBudget >= 0
                      ? `₹${liveComputed.remainingBudget.toLocaleString()}`
                      : `-₹${Math.abs(liveComputed.remainingBudget).toLocaleString()}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cost per Participant</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-200">
                    ₹{Math.round(liveComputed.totalAllocated / Math.max(1, expectedParticipants)).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {activeBudget.recommendations.length > 0 && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  Cost Optimization Guidance
                </h4>
                <ul className="space-y-2 text-xs text-slate-300">
                  {activeBudget.recommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Budgets Archive */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 className="text-base font-bold text-white">Saved Event Budgets ({budgets.length})</h3>
          <span className="text-xs text-slate-400">Click any budget to load and edit</span>
        </div>

        {budgets.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 bg-slate-950/50 rounded-xl border border-slate-800">
            No saved event budgets in Cloud Firestore yet. Generate and save a budget above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {budgets.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setActiveBudget(b);
                  setEventTitle(b.eventTitle);
                  setTotalBudgetLimit(b.totalBudgetLimit);
                  setExpectedParticipants(b.expectedParticipants);
                  setCategory(String(b.category));
                  setDurationHours(b.durationHours);
                }}
                className="text-left p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 transition space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{b.eventTitle}</span>
                  <span className="text-[11px] font-mono tabular-nums text-cyan-300 shrink-0">
                    {b.utilizationPercentage}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-2">
                  <span>{b.category}</span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{b.expectedParticipants} attendees</span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-slate-800/80 font-mono tabular-nums">
                  <span className="text-slate-400">Allocated: ₹{b.totalAllocated.toLocaleString()}</span>
                  <span className="text-emerald-400">Cap: ₹{b.totalBudgetLimit.toLocaleString()}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
