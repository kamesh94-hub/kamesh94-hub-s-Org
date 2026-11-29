import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { AIEventPlan, AIPlanSectionKey, EventCategory } from '../types';
import { DEPARTMENTS, EVENT_CATEGORIES } from '../data/mockData';
import {
  Sparkles,
  Send,
  Bot,
  User,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  FileText,
  ShieldAlert,
  Cpu,
  Terminal,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Save,
  Download,
  Rocket,
  Plus,
  Trash2,
  ListChecks,
  BookOpen,
  Calendar,
  MapPin,
  Users
} from 'lucide-react';

interface ToolCallRecord {
  toolName: string;
  arguments: any;
  result: any;
  timestamp: string;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant' | 'error';
  text: string;
  timestamp: string;
  toolCalls?: ToolCallRecord[];
  isGeminiPowered?: boolean;
}

const futureDate = (daysFromNow: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
};

export const AIPlannerPage: React.FC = () => {
  const {
    venues,
    aiPlans,
    currentUser,
    geminiConfigured,
    geminiStatusMessage,
    getAuthHeaders,
    setPrefilledAIDraft,
    setCurrentPage,
    showToast
  } = useApp();

  const [activeMode, setActiveMode] = useState<'blueprint' | 'agent'>('blueprint');

  // --------------------------------------------------------------------------
  // TAB 1 STATE: 12-SECTION AI EVENT BLUEPRINT GENERATOR
  // --------------------------------------------------------------------------
  const [blueprintPrompt, setBlueprintPrompt] = useState('');
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [regeneratingSection, setRegeneratingSection] = useState<AIPlanSectionKey | null>(null);
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [isPublishingPlan, setIsPublishingPlan] = useState(false);
  const [activePlan, setActivePlan] = useState<AIEventPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const blueprintSamplePrompts = [
    'Organize a National Level AI and Machine Learning Symposium for 300 students with a budget of ₹75,000.',
    'Plan a 24-hour Campus Climate & IoT Hackathon for 220 engineering students with mentor clinics and ₹60,000 budget.',
    'Design an Annual Inter-Departmental Cultural & Music Evening for 1000 students with stage lighting and ₹1,20,000 budget.',
    'Host a Hands-on Autonomous Robotics & Drone Navigation Workshop for 110 students with ₹40,000 budget.'
  ];

  const isStaff = currentUser.role === 'admin' || currentUser.role === 'faculty';

  const handleGenerateBlueprint = async (promptInput?: string) => {
    const query = (promptInput ?? blueprintPrompt).trim();
    if (query.length < 10) {
      showToast('Please describe your event requirements (at least 10 characters).', 'info');
      return;
    }
    if (!isStaff) {
      showToast('Switch to Faculty Coordinator or Admin role to generate official event blueprints.', 'error');
      return;
    }

    setBlueprintPrompt(query);
    setPlanError(null);
    setIsGeneratingPlan(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/plan', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: query })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        const msg = data.error || `Server returned status ${res.status}`;
        setPlanError(msg);
        showToast(msg, 'error');
        return;
      }

      setActivePlan(data.plan);
      showToast('12-part AI Event Blueprint generated with Gemini!', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Failed to connect to AI planner endpoint.';
      setPlanError(msg);
      showToast(msg, 'error');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleRegenerateSection = async (sectionKey: AIPlanSectionKey) => {
    if (!activePlan || regeneratingSection) return;
    setRegeneratingSection(sectionKey);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/plan/regenerate-section', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sectionKey,
          plan: activePlan
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast(data.error || `Failed to regenerate ${sectionKey}`, 'error');
        return;
      }

      setActivePlan((prev) =>
        prev
          ? {
              ...prev,
              [sectionKey]: data.value,
              updatedAt: new Date().toISOString()
            }
          : prev
      );
      showToast(`Regenerated section "${sectionKey}"`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Section regeneration failed', 'error');
    } finally {
      setRegeneratingSection(null);
    }
  };

  const handleSavePlan = async (): Promise<AIEventPlan | null> => {
    if (!activePlan) return null;
    setIsSavingPlan(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/plans', {
        method: 'POST',
        headers,
        body: JSON.stringify({ plan: activePlan })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to save event plan', 'error');
        return null;
      }
      setActivePlan(data.plan);
      showToast(`Saved blueprint "${data.plan.title}" to Cloud Firestore.`, 'success');
      return data.plan as AIEventPlan;
    } catch (err: any) {
      showToast(err?.message || 'Save failed', 'error');
      return null;
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handlePublishPlan = async () => {
    if (!activePlan) return;
    setIsPublishingPlan(true);
    try {
      const saved = await handleSavePlan();
      const targetPlan = saved || activePlan;
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/ai/plans/${encodeURIComponent(targetPlan.id)}/publish`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          plan: targetPlan,
          venueId: targetPlan.recommendedVenueId,
          date: targetPlan.suggestedDate || futureDate(7),
          startTime: targetPlan.startTime || '09:30',
          endTime: targetPlan.endTime || '17:00'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Could not publish blueprint due to venue conflict.', 'error');
        return;
      }
      setActivePlan((prev) =>
        prev
          ? {
              ...prev,
              status: 'published',
              publishedEventId: data.event?.id
            }
          : prev
      );
      showToast(
        data.publishedStatus === 'approved'
          ? `Event "${targetPlan.title}" published & approved (#${data.event?.id})!`
          : `Event "${targetPlan.title}" submitted for Dean approval (#${data.event?.id})!`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Publish failed', 'error');
    } finally {
      setIsPublishingPlan(false);
    }
  };

  const handleExportPlan = (format: 'md' | 'json') => {
    if (!activePlan) return;
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    const safeName = activePlan.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');

    if (format === 'json') {
      content = JSON.stringify(activePlan, null, 2);
      mime = 'application/json;charset=utf-8';
    } else {
      content = [
        `# ${activePlan.title}`,
        `**Category:** ${activePlan.category} | **Department:** ${activePlan.department || 'Campus'} | **Budget:** ₹${(activePlan.estimatedBudgetInr || 0).toLocaleString('en-IN')}`,
        `**Target Participants:** ${activePlan.targetParticipants} (${activePlan.expectedParticipants} expected)`,
        `**Duration:** ${activePlan.duration} (${activePlan.suggestedDate || 'TBD'} ${activePlan.startTime || ''}-${activePlan.endTime || ''})`,
        `**Venue Requirements:** ${activePlan.venueRequirements} (Suggested: ${activePlan.recommendedVenueName || 'TBD'})`,
        '',
        '## Description',
        activePlan.description,
        '',
        '## Objectives',
        ...activePlan.objectives.map((o) => `- ${o}`),
        '',
        '## Required Resources',
        ...activePlan.requiredResources.map((r) => `- ${r}`),
        '',
        '## Activities & Competitions',
        ...activePlan.activitiesAndCompetitions.map((a) => `- ${a}`),
        '',
        '## Organizing Committee',
        ...activePlan.organizingCommittee.map((c) => `- ${c}`),
        '',
        '## Volunteer Requirements',
        ...activePlan.volunteerRequirements.map((v) => `- ${v}`),
        '',
        '## Risk Management',
        ...activePlan.riskManagement.map((r) => `- ${r}`)
      ].join('\n');
      mime = 'text/markdown;charset=utf-8';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName || 'campusflow_plan'}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported blueprint as .${format.toUpperCase()}`, 'success');
  };

  const handleExportPDF = () => {
    if (!activePlan) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('Popup blocked. Please allow popups to export PDF.', 'error');
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${activePlan.title} - CampusFlow AI Event Blueprint</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #111; line-height: 1.5; padding: 40px; max-width: 800px; margin: 0 auto; background: #fff; }
            .header { border-bottom: 3px solid #0891b2; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: flex-start; }
            .logo { font-size: 24px; font-weight: 800; color: #0891b2; letter-spacing: -0.5px; }
            .subtitle { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
            .meta-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; font-size: 12px; }
            .meta-item strong { color: #334155; display: block; font-size: 10px; text-transform: uppercase; margin-bottom: 2px; }
            h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 8px 0; }
            h2 { font-size: 13px; font-weight: 700; color: #0891b2; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-top: 24px; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
            p { font-size: 13px; color: #334155; margin: 0 0 12px 0; }
            ul { margin: 0 0 16px 0; padding-left: 20px; font-size: 13px; color: #334155; }
            li { margin-bottom: 4px; }
            .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between; }
            @media print {
              body { padding: 20px; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo">CampusFlow AI</div>
              <div class="subtitle">Official College Event Blueprint & Requisition Record</div>
            </div>
            <div style="text-align: right; font-size: 11px; color: #64748b;">
              <strong>Generated:</strong> ${new Date().toLocaleDateString()}
              <br/><strong>Status:</strong> ${activePlan.status.toUpperCase()}
            </div>
          </div>

          <h1>${activePlan.title}</h1>
          <p><strong>Description:</strong> ${activePlan.description}</p>

          <div class="meta-box">
            <div class="meta-item"><strong>Category</strong> ${activePlan.category}</div>
            <div class="meta-item"><strong>Department</strong> ${activePlan.department || 'Campus Department'}</div>
            <div class="meta-item"><strong>Estimated Budget</strong> ₹${(activePlan.estimatedBudgetInr || 0).toLocaleString('en-IN')}</div>
            <div class="meta-item"><strong>Expected Attendance</strong> ${activePlan.expectedParticipants} Participants</div>
            <div class="meta-item"><strong>Duration & Schedule</strong> ${activePlan.duration} (${activePlan.suggestedDate || 'TBD'} ${activePlan.startTime || ''} - ${activePlan.endTime || ''})</div>
            <div class="meta-item"><strong>Recommended Venue</strong> ${activePlan.recommendedVenueName || 'TBD'}</div>
          </div>

          <h2>1. Event Objectives</h2>
          <ul>${activePlan.objectives.map(o => `<li>${o}</li>`).join('')}</ul>

          <h2>2. Target Participants</h2>
          <p>${activePlan.targetParticipants}</p>

          <h2>3. Venue Requirements</h2>
          <p>${activePlan.venueRequirements}</p>

          <h2>4. Required Resources & AV Setup</h2>
          <ul>${activePlan.requiredResources.map(r => `<li>${r}</li>`).join('')}</ul>

          <h2>5. Activities & Competitions</h2>
          <ul>${activePlan.activitiesAndCompetitions.map(a => `<li>${a}</li>`).join('')}</ul>

          <h2>6. Organizing Committee Suggestions</h2>
          <ul>${activePlan.organizingCommittee.map(c => `<li>${c}</li>`).join('')}</ul>

          <h2>7. Volunteer Requirements</h2>
          <ul>${activePlan.volunteerRequirements.map(v => `<li>${v}</li>`).join('')}</ul>

          <h2>8. Risk Management & Safety</h2>
          <ul>${activePlan.riskManagement.map(rm => `<li>${rm}</li>`).join('')}</ul>

          <div class="footer">
            <span>CampusFlow AI Platform — Academic Year 2025-2026</span>
            <span>Confidential & Official Document</span>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    showToast('PDF print preview generated. Choose "Save as PDF" in print dialog.', 'success');
  };

  const updateListField = (key: AIPlanSectionKey, idx: number, value: string) => {
    setActivePlan((prev) => {
      if (!prev) return prev;
      const arr = [...((prev[key] as string[]) || [])];
      arr[idx] = value;
      return { ...prev, [key]: arr };
    });
  };

  const addListItem = (key: AIPlanSectionKey) => {
    setActivePlan((prev) => {
      if (!prev) return prev;
      const arr = [...((prev[key] as string[]) || []), ''];
      return { ...prev, [key]: arr };
    });
  };

  const removeListItem = (key: AIPlanSectionKey, idx: number) => {
    setActivePlan((prev) => {
      if (!prev) return prev;
      const arr = ((prev[key] as string[]) || []).filter((_, i) => i !== idx);
      return { ...prev, [key]: arr };
    });
  };

  // --------------------------------------------------------------------------
  // TAB 2 STATE: CAMPUSFLOW TOOL-CALLING EVENT AGENT
  // --------------------------------------------------------------------------
  const [inputQuery, setInputQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [expandedToolIndex, setExpandedToolIndex] = useState<number | null>(null);
  const [recentToolLogs, setRecentToolLogs] = useState<ToolCallRecord[]>([]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg_welcome',
      sender: 'assistant',
      text: `Hello! I am **CampusFlow Event Agent**, your tool-calling college event orchestrator.\n\nDescribe your proposed event (topic, attendance, date, time window, equipment needs). I will inspect real Firestore venue capacity and live bookings, detect conflicts, and draft a verified requisition.`,
      timestamp: 'Ready'
    }
  ]);

  const sampleAgentPrompts = [
    `Host a 36-hour National AI & Agentic Hackathon for 250 students on ${futureDate(10)} from 09:00 to 18:00 needing Gigabit LAN and video wall.`,
    `Organize an inter-departmental Cultural Gala night for 1200 students with sound line array on ${futureDate(12)} from 17:00 to 21:30.`,
    `Distinguished Guest Lecture on Quantum Computing for 160 students on ${futureDate(8)} from 11:00 to 13:00.`,
    `Hands-on Autonomous Drone Swarm workshop for 110 students in robotics studio on ${futureDate(14)} from 10:00 to 16:00.`
  ];

  const handleSendMessage = async (queryText: string) => {
    if (!queryText.trim() || isProcessing) return;

    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      text: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputQuery('');
    setIsProcessing(true);

    try {
      const historyPayload = messages
        .filter((m) => m.sender !== 'error')
        .slice(-4)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          text: m.text
        }));

      const headers = await getAuthHeaders();
      const response = await fetch('/api/agent/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: queryText,
          history: historyPayload,
          user: currentUser
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        const errMsg = data.error || `Server returned status ${response.status}`;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now() + 1}`,
            sender: 'error',
            text: `Agent request could not complete: ${errMsg}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            toolCalls: data.toolCalls || []
          }
        ]);
        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          setRecentToolLogs(data.toolCalls);
        }
        showToast(errMsg, 'error');
        return;
      }

      const toolCallsReturned: ToolCallRecord[] = data.toolCalls || [];
      if (toolCallsReturned.length > 0) {
        setRecentToolLogs(toolCallsReturned);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now() + 1}`,
          sender: 'assistant',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          toolCalls: toolCallsReturned,
          isGeminiPowered: Boolean(data.geminiConfigured)
        }
      ]);
      showToast('CampusFlow Event Agent completed tool execution.', 'success');
    } catch (err: any) {
      const errMsg = err?.message || 'Network failure contacting agent server.';
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now() + 2}`,
          sender: 'error',
          text: `Unable to reach the server-side Gemini Event Agent: ${errMsg}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      showToast(errMsg, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Derive extracted parameters from the latest tool call results for dynamic handoff
  const deriveAgentExtractedParams = () => {
    const parsedCall = [...recentToolLogs].reverse().find((t) => t.toolName === 'parseEventRequest');
    const venueCall = [...recentToolLogs].reverse().find((t) => t.toolName === 'getAvailableVenues' || t.toolName === 'suggestAlternativeVenues');
    const extracted = parsedCall?.result?.extracted || {};
    const topVenue = venueCall?.result?.venues?.[0] || venues.find((v) => v.currentStatus !== 'maintenance') || venues[0];

    return {
      title: extracted.eventName || activePlan?.title || 'Campus Academic Symposium',
      department: extracted.department || activePlan?.department || currentUser.department || DEPARTMENTS[0],
      category: (activePlan?.category || 'Technical') as EventCategory,
      date: extracted.date || activePlan?.suggestedDate || futureDate(7),
      startTime: extracted.startTime || activePlan?.startTime || '09:30',
      endTime: extracted.endTime || activePlan?.endTime || '16:30',
      expectedAttendance: Number(extracted.expectedParticipants) || activePlan?.expectedParticipants || 180,
      venueId: topVenue?.id || topVenue?.venueId || venues[0]?.id || 'v_1',
      equipment: Array.isArray(extracted.equipmentRequirements) ? extracted.equipmentRequirements : activePlan?.requiredResources || [],
      description:
        activePlan?.description ||
        `Event requisition prepared via CampusFlow Event Agent for ${extracted.eventName || 'campus participants'}.`,
      budget: activePlan?.estimatedBudgetInr || 50000
    };
  };

  const handleSaveDraftEvent = async () => {
    try {
      setIsProcessing(true);
      const draft = deriveAgentExtractedParams();
      const headers = await getAuthHeaders();
      const res = await fetch('/api/agent/tools/createEventRequest', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          args: {
            title: draft.title,
            department: draft.department,
            category: draft.category,
            date: draft.date,
            startTime: draft.startTime,
            endTime: draft.endTime,
            expectedAttendance: draft.expectedAttendance,
            venueId: draft.venueId,
            description: draft.description,
            facultyCoordinator: currentUser.name,
            facultyEmail: currentUser.email
          },
          user: currentUser
        })
      });

      const data = await res.json();
      if (data.success) {
        showToast(`Draft event #${data.result.eventId} saved to Cloud Firestore!`, 'success');
        setCurrentPage(currentUser.role === 'admin' ? 'admin-dashboard' : 'faculty-dashboard');
      } else {
        showToast('Failed to save draft event: ' + (data.error || 'Unknown error'), 'error');
      }
    } catch (e: any) {
      showToast('Error saving event: ' + e.message, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const renderEditableListSection = (
    title: string,
    sectionKey: AIPlanSectionKey,
    items: string[],
    accent: string = 'text-cyan-400'
  ) => (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <h4 className={`text-sm font-bold flex items-center gap-2 text-white`}>
          <ListChecks className={`h-4 w-4 ${accent}`} />
          {title}
        </h4>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => addListItem(sectionKey)}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
          <button
            type="button"
            disabled={regeneratingSection !== null}
            onClick={() => handleRegenerateSection(sectionKey)}
            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${regeneratingSection === sectionKey ? 'animate-spin' : ''}`} />
            Regenerate
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="text"
              value={item}
              onChange={(e) => updateListField(sectionKey, idx, e.target.value)}
              className="flex-1 text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={() => removeListItem(sectionKey, idx)}
              className="p-2 rounded-lg bg-slate-950 hover:bg-rose-500/20 border border-slate-800 text-slate-400 hover:text-rose-300"
              aria-label="Remove item"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#102447] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 text-xs font-semibold mb-2">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            Gemini Event Intelligence
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Intelligent AI Event Planner & Agent
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Generate complete 12-section college event blueprints with inline editing, per-section regeneration, and direct publishing — or converse with our 9-tool Firestore scheduling agent.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex bg-slate-950/90 p-1.5 rounded-xl border border-slate-800 self-start lg:self-auto">
          <button
            onClick={() => setActiveMode('blueprint')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              activeMode === 'blueprint'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            12-Part Blueprint
          </button>
          <button
            onClick={() => setActiveMode('agent')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              activeMode === 'agent'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Tool-Calling Agent
          </button>
        </div>
      </div>

      {/* Honest Gemini Configuration Banner if API key missing */}
      {geminiConfigured === false && (
        <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-amber-300">Gemini API Key Setup Required</p>
            <p className="leading-relaxed">
              {geminiStatusMessage ||
                'GEMINI_API_KEY is not configured in server environment secrets. Add GEMINI_API_KEY in AI Studio Secrets to enable live Gemini AI responses. Saved Firestore plans remain accessible below.'}
            </p>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: INTELLIGENT 12-PART EVENT BLUEPRINT GENERATOR                 */}
      {/* ==================================================================== */}
      {activeMode === 'blueprint' && (
        <div className="space-y-6">
          {/* Prompt Input Card */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">Natural-Language Event Brief</h3>
                <p className="text-xs text-slate-400">
                  Describe target attendees, theme, expected budget (₹), and objectives to generate a full 12-part blueprint.
                </p>
              </div>
              {!isStaff && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Switch to Faculty or Admin role to generate & save plans
                </span>
              )}
            </div>

            <div className="flex flex-col md:flex-row gap-3">
              <textarea
                rows={2}
                value={blueprintPrompt}
                onChange={(e) => setBlueprintPrompt(e.target.value)}
                placeholder="Example: Organize a National Level AI and Machine Learning Symposium for 300 students with a budget of ₹75,000."
                className="flex-1 text-xs sm:text-sm px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                disabled={isGeneratingPlan || !isStaff}
                onClick={() => handleGenerateBlueprint()}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-bold text-xs sm:text-sm transition shadow-lg flex items-center justify-center gap-2 shrink-0"
              >
                {isGeneratingPlan ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Blueprint
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {blueprintSamplePrompts.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setBlueprintPrompt(p)}
                  className="text-[11px] px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition text-left"
                >
                  {p.slice(0, 62)}...
                </button>
              ))}
            </div>

            {planError && (
              <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{planError}</span>
              </div>
            )}
          </div>

          {/* Active Editable 12-Section Blueprint Dashboard */}
          {activePlan ? (
            <div className="space-y-6">
              {/* Toolbar */}
              <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                      {activePlan.status.toUpperCase()}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      Est. Budget: ₹{(activePlan.estimatedBudgetInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-white">{activePlan.title}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSavingPlan || !isStaff}
                    onClick={handleSavePlan}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5 text-cyan-400" />
                    {isSavingPlan ? 'Saving...' : 'Save Plan'}
                  </button>
                  <button
                    type="button"
                    disabled={isPublishingPlan || !isStaff}
                    onClick={handlePublishPlan}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    {isPublishingPlan ? 'Publishing...' : 'Publish Event'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrefilledAIDraft({
                        title: activePlan.title,
                        category: activePlan.category,
                        department: activePlan.department || currentUser.department,
                        expectedAttendance: activePlan.expectedParticipants,
                        description: activePlan.description,
                        venueId: activePlan.recommendedVenueId,
                        equipment: activePlan.requiredResources.slice(0, 6),
                        budget: activePlan.estimatedBudgetInr
                      });
                      setCurrentPage('create-event');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    Requisition Form
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPlan('md')}
                    className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    MD
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPlan('json')}
                    className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON
                  </button>
                </div>
              </div>

              {/* 12 Sections Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* 1. Title & 2. Category & 3. Description */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <h4 className="text-sm font-bold text-white">1-3. Title, Category & Executive Description</h4>
                    <button
                      type="button"
                      disabled={regeneratingSection !== null}
                      onClick={() => handleRegenerateSection('description')}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <RefreshCw className={`h-3 w-3 ${regeneratingSection === 'description' ? 'animate-spin' : ''}`} />
                      Regenerate Summary
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-400">1. Event Title</label>
                        <button
                          type="button"
                          onClick={() => handleRegenerateSection('title')}
                          className="text-[10px] text-cyan-400 hover:text-cyan-300"
                        >
                          Regenerate title
                        </button>
                      </div>
                      <input
                        type="text"
                        value={activePlan.title}
                        onChange={(e) => setActivePlan({ ...activePlan, title: e.target.value })}
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">2. Event Category</label>
                        <select
                          value={activePlan.category}
                          onChange={(e) => setActivePlan({ ...activePlan, category: e.target.value as EventCategory })}
                          className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                        >
                          {EVENT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Estimated Budget (₹)</label>
                        <input
                          type="number"
                          min={0}
                          value={activePlan.estimatedBudgetInr || 0}
                          onChange={(e) => setActivePlan({ ...activePlan, estimatedBudgetInr: Number(e.target.value) })}
                          className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white tabular-nums focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">3. Event Description</label>
                      <textarea
                        rows={4}
                        value={activePlan.description}
                        onChange={(e) => setActivePlan({ ...activePlan, description: e.target.value })}
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Target Participants, 6. Duration, 7. Venue Requirements */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <h4 className="text-sm font-bold text-white">5-7. Audience, Duration & Venue Fit</h4>
                    <button
                      type="button"
                      disabled={regeneratingSection !== null}
                      onClick={() => handleRegenerateSection('venueRequirements')}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <RefreshCw className={`h-3 w-3 ${regeneratingSection === 'venueRequirements' ? 'animate-spin' : ''}`} />
                      Regenerate Venue Fit
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">5. Target Participants</label>
                        <input
                          type="text"
                          value={activePlan.targetParticipants}
                          onChange={(e) => setActivePlan({ ...activePlan, targetParticipants: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Headcount</label>
                        <input
                          type="number"
                          min={10}
                          value={activePlan.expectedParticipants}
                          onChange={(e) => setActivePlan({ ...activePlan, expectedParticipants: Number(e.target.value) })}
                          className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white tabular-nums focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">6. Duration</label>
                        <input
                          type="text"
                          value={activePlan.duration}
                          onChange={(e) => setActivePlan({ ...activePlan, duration: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Date</label>
                        <input
                          type="date"
                          value={activePlan.suggestedDate || futureDate(7)}
                          onChange={(e) => setActivePlan({ ...activePlan, suggestedDate: e.target.value })}
                          className="w-full text-xs px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Window</label>
                        <div className="flex gap-1">
                          <input
                            type="time"
                            value={activePlan.startTime || '09:30'}
                            onChange={(e) => setActivePlan({ ...activePlan, startTime: e.target.value })}
                            className="w-full text-[11px] px-1.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Matched Campus Venue</label>
                      <select
                        value={activePlan.recommendedVenueId || ''}
                        onChange={(e) => {
                          const v = venues.find((item) => item.id === e.target.value);
                          setActivePlan({
                            ...activePlan,
                            recommendedVenueId: e.target.value,
                            recommendedVenueName: v?.name
                          });
                        }}
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
                      >
                        {venues.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} (Cap: {v.capacity} • {v.currentStatus})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">7. Venue Requirements</label>
                      <textarea
                        rows={2}
                        value={activePlan.venueRequirements}
                        onChange={(e) => setActivePlan({ ...activePlan, venueRequirements: e.target.value })}
                        className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Objectives */}
                {renderEditableListSection('4. Event Objectives', 'objectives', activePlan.objectives)}

                {/* 8. Required Resources */}
                {renderEditableListSection('8. Required Resources & AV Setup', 'requiredResources', activePlan.requiredResources)}

                {/* 9. Activities & Competitions */}
                {renderEditableListSection('9. Activities & Competitions', 'activitiesAndCompetitions', activePlan.activitiesAndCompetitions)}

                {/* 10. Organizing Committee */}
                {renderEditableListSection('10. Organizing Committee Suggestions', 'organizingCommittee', activePlan.organizingCommittee)}

                {/* 11. Volunteer Requirements */}
                {renderEditableListSection('11. Volunteer Requirements', 'volunteerRequirements', activePlan.volunteerRequirements)}

                {/* 12. Risk Management */}
                {renderEditableListSection('12. Risk Management & Safety', 'riskManagement', activePlan.riskManagement, 'text-amber-400')}
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/60 border border-dashed border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <Sparkles className="h-8 w-8 text-cyan-400 mx-auto" />
              <h4 className="text-sm font-bold text-white">Ready to Architect Your Event Blueprint</h4>
              <p className="text-xs text-slate-400 max-w-lg mx-auto">
                Enter your event brief above and click <strong>Generate Blueprint</strong>, or open a saved plan from the archive below.
              </p>
            </div>
          )}

          {/* Saved Blueprints Archive */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="h-4 w-4 text-cyan-400" />
                Saved AI Event Blueprints ({aiPlans.length})
              </h3>
              <span className="text-xs text-slate-400">Cloud Firestore archive</span>
            </div>

            {aiPlans.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center bg-slate-950/40 rounded-xl">
                No saved blueprints yet. Generate and save your first event blueprint above.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {aiPlans.map((plan) => (
                  <div
                    key={plan.id}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/40 transition flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
                          {plan.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                            plan.status === 'published'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          {plan.status}
                        </span>
                      </div>
                      <h5 className="text-sm font-bold text-white line-clamp-2">{plan.title}</h5>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" /> {plan.expectedParticipants}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {plan.suggestedDate || plan.duration}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePlan(plan);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-semibold transition"
                    >
                      Load into Editor
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: TOOL-CALLING CAMPUSFLOW EVENT AGENT                           */}
      {/* ==================================================================== */}
      {activeMode === 'agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Interactive Chat Interface */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl flex flex-col h-[680px] overflow-hidden">
              <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">CampusFlow Event Agent</h4>
                    <p className="text-[10px] text-slate-400">9 live Firestore tools • Server-side Gemini</p>
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-cyan-300 bg-cyan-500/10 px-2.5 py-0.5 rounded-full border border-cyan-500/20 flex items-center gap-1">
                  <Cpu className="h-3 w-3" /> 9 Tools Ready
                </span>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 text-xs ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.sender !== 'user' && (
                      <div
                        className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 mt-1 ${
                          msg.sender === 'error'
                            ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                            : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                        }`}
                      >
                        {msg.sender === 'error' ? <AlertTriangle className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                      </div>
                    )}

                    <div
                      className={`p-4 rounded-2xl max-w-[90%] leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-cyan-600 text-white rounded-tr-none'
                          : msg.sender === 'error'
                          ? 'bg-rose-950/40 text-rose-200 border border-rose-500/40 rounded-tl-none'
                          : 'bg-slate-950/90 text-slate-200 border border-slate-800 rounded-tl-none shadow-md'
                      }`}
                    >
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div className="mb-3 p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] text-cyan-300">
                          <div className="flex items-center gap-1.5 font-bold mb-1">
                            <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                            <span>Tools Executed ({msg.toolCalls.length}):</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {msg.toolCalls.map((tc, idx) => (
                              <span
                                key={idx}
                                className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300"
                              >
                                {tc.toolName}()
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2 whitespace-pre-wrap font-sans text-xs sm:text-[13px] leading-relaxed">
                        {msg.text}
                      </div>

                      <span className="block mt-2 text-[9px] opacity-60 text-right">{msg.timestamp}</span>
                    </div>

                    {msg.sender === 'user' && (
                      <div className="h-8 w-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-1">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}

                {isProcessing && (
                  <div className="flex gap-2.5 items-center text-xs text-cyan-400 p-3 bg-cyan-950/30 rounded-xl border border-cyan-500/20">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                    <span>Calling Firestore tools: inspecting venues, bookings, and scheduling constraints...</span>
                  </div>
                )}
              </div>

              {/* Sample Prompts */}
              <div className="p-3 bg-slate-950/60 border-t border-slate-800 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sample Event Briefs:</p>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {sampleAgentPrompts.map((prompt, i) => (
                    <button
                      key={i}
                      onClick={() => handleSendMessage(prompt)}
                      className="shrink-0 text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition whitespace-nowrap"
                    >
                      {prompt.slice(0, 44)}...
                    </button>
                  ))}
                </div>
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(inputQuery);
                }}
                className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputQuery}
                  onChange={(e) => setInputQuery(e.target.value)}
                  placeholder="Ask CampusFlow Event Agent to plan, check availability, or schedule an event..."
                  className="flex-1 text-xs px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-cyan-400 transition"
                />
                <button
                  type="submit"
                  disabled={!inputQuery.trim() || isProcessing}
                  className="p-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition shadow-sm"
                  aria-label="Send Message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Live Tool Execution Audit Drawer */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-cyan-400" />
                  <h4 className="text-sm font-bold text-white">Live Agent Activity Log</h4>
                </div>
                <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20 tabular-nums">
                  {recentToolLogs.length} Invocations
                </span>
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                {recentToolLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 bg-slate-950/40 rounded-xl border border-slate-800/80">
                    <Terminal className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                    <p className="font-semibold text-slate-300">Awaiting Agent Actions</p>
                    <p className="text-[11px] mt-1">Send an event prompt to inspect every Firestore tool call.</p>
                  </div>
                ) : (
                  recentToolLogs.map((tool, idx) => {
                    const isExpanded = expandedToolIndex === idx;
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 transition text-xs space-y-2"
                      >
                        <div
                          onClick={() => setExpandedToolIndex(isExpanded ? null : idx)}
                          className="flex items-center justify-between cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />
                            <span className="font-mono font-bold text-cyan-300">{tool.toolName}</span>
                          </div>
                          <div className="flex items-center gap-2 text-slate-400 text-[10px]">
                            <span>{tool.timestamp}</span>
                            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-300 font-mono bg-slate-900/80 p-2 rounded-lg border border-slate-800 truncate">
                          args: {JSON.stringify(tool.arguments)}
                        </div>

                        {isExpanded && (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-[10px] uppercase font-bold text-slate-400">Database Output Result:</p>
                            <pre className="text-[10px] font-mono text-emerald-300 bg-slate-900 p-2.5 rounded-lg border border-slate-800 overflow-x-auto max-h-40">
                              {JSON.stringify(tool.result, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-5 shadow-xl space-y-4">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-cyan-400" />
                Verified Agent Actions
              </h4>
              <p className="text-xs text-slate-400">
                Persist parsed parameters via Firestore tools or open them directly in the requisition form.
              </p>

              <div className="space-y-2.5">
                <button
                  onClick={handleSaveDraftEvent}
                  disabled={isProcessing}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-slate-950 font-bold text-xs transition shadow-md flex items-center justify-center gap-2"
                >
                  <FileText className="h-4 w-4" />
                  Execute tool: createEventRequest
                </button>

                <button
                  onClick={() => {
                    const extracted = deriveAgentExtractedParams();
                    setPrefilledAIDraft(extracted);
                    setCurrentPage('create-event');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-semibold text-xs transition flex items-center justify-center gap-2"
                >
                  <ArrowRight className="h-4 w-4" />
                  Open in Full Requisition Form
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 space-y-2">
              <p className="font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-cyan-400" /> Active Campus Guardrails
              </p>
              <ul className="space-y-1 text-[11px] list-disc list-inside">
                <li>Venue availability checks real Firestore bookings</li>
                <li>Conflict detector enforces exam & maintenance buffers</li>
                <li>Agent submits drafts only; Dean approval remains mandatory</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
