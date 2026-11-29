import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { computeFeedbackStats } from '../feedback/feedbackEngine';
import {
  MessageSquareHeart,
  Sparkles,
  Star,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Shield,
  Send
} from 'lucide-react';

export const FeedbackAnalyticsPage: React.FC = () => {
  const {
    events,
    feedbackEntries,
    feedbackAnalyses,
    currentUser,
    getAuthHeaders,
    geminiConfigured,
    showToast
  } = useApp();

  const isStaff = currentUser.role === 'admin' || currentUser.role === 'faculty';
  const eligibleEvents = events.filter((e) => e.status === 'approved' || e.status === 'completed');

  const [submitEventId, setSubmitEventId] = useState<string>(eligibleEvents[0]?.id || events[0]?.id || '');
  const [rating, setRating] = useState<number>(5);
  const [organizationRating, setOrganizationRating] = useState<number>(5);
  const [venueRating, setVenueRating] = useState<number>(4);
  const [comment, setComment] = useState('');
  const [highlights, setHighlights] = useState('');
  const [issuesFaced, setIssuesFaced] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [analysisEventId, setAnalysisEventId] = useState<string>('all');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const filteredFeedback = useMemo(() => {
    if (analysisEventId === 'all') return feedbackEntries;
    return feedbackEntries.filter((f) => f.eventId === analysisEventId);
  }, [feedbackEntries, analysisEventId]);

  const aggregateStats = useMemo(() => computeFeedbackStats(filteredFeedback), [filteredFeedback]);

  const latestAnalysis = useMemo(() => {
    return feedbackAnalyses.find((a) => a.eventId === analysisEventId) || feedbackAnalyses[0] || null;
  }, [feedbackAnalyses, analysisEventId]);

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEvent = events.find((ev) => ev.id === submitEventId);
    if (!targetEvent) {
      showToast('Please select an event.', 'error');
      return;
    }
    if (comment.trim().length < 10) {
      showToast('Please enter at least 10 characters in your feedback comment.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId: targetEvent.id,
          eventTitle: targetEvent.title,
          studentDepartment: currentUser.department,
          rating,
          organizationRating,
          venueRating,
          comment: comment.trim(),
          highlights: highlights.trim(),
          issuesFaced: issuesFaced.trim(),
          user: currentUser
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Could not submit feedback.', 'error');
        return;
      }

      setComment('');
      setHighlights('');
      setIssuesFaced('');
      showToast('Feedback submitted anonymously and recorded in Cloud Firestore.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to submit feedback.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRunAIAnalysis = async () => {
    if (!isStaff) {
      showToast('Only faculty coordinators or administrators can run AI sentiment analysis.', 'error');
      return;
    }
    setIsAnalyzing(true);
    setAnalysisError(null);
    try {
      const targetEv = events.find((e) => e.id === analysisEventId);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/feedback/analyze', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventId: analysisEventId,
          eventTitle: analysisEventId === 'all' ? 'All Campus Events' : targetEv?.title || 'Selected Event',
          bypassCache: true
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || 'AI sentiment analysis failed.';
        setAnalysisError(msg);
        showToast(msg, 'error');
        return;
      }
      showToast('AI Feedback Analysis completed and saved.', 'success');
    } catch (err: any) {
      setAnalysisError(err?.message || 'Network error running analysis.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const renderRatingButtons = (value: number, onChange: (n: number) => void, label: string) => (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-300">{label}</label>
      <div className="flex items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold font-mono transition flex items-center gap-1 ${
              value >= n
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${value >= n ? 'fill-amber-400 text-amber-400' : ''}`} />
            <span>{n}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#101b3b] to-slate-900 border border-cyan-500/30 p-6 sm:p-8 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-2">
            <MessageSquareHeart className="h-4 w-4 text-cyan-400" />
            <span>Post-Event Evaluation & Privacy-Preserving AI Insights</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Event Feedback & AI Sentiment Analytics
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Students submit confidential post-event ratings while organizers review aggregated sentiment, highlights, complaints, and improvement recommendations.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-300 bg-slate-950/70 border border-emerald-500/30 px-4 py-2.5 rounded-xl self-start md:self-auto">
          <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Student PII stripped from analytics</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Student Feedback Submission Form */}
        <form
          onSubmit={handleSubmitFeedback}
          className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5 self-start"
        >
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-base font-bold text-white">Submit Post-Event Feedback</h3>
            <p className="text-xs text-slate-400">Your name and email are never stored or shared in organizer sentiment summaries.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Select Event</label>
            <select
              value={submitEventId}
              onChange={(e) => setSubmitEventId(e.target.value)}
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            >
              {(eligibleEvents.length > 0 ? eligibleEvents : events).map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.date})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {renderRatingButtons(rating, setRating, 'Overall Experience (1-5)')}
            {renderRatingButtons(organizationRating, setOrganizationRating, 'Schedule & Organization (1-5)')}
            {renderRatingButtons(venueRating, setVenueRating, 'Venue & Facilities (1-5)')}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Feedback Comments *</label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share what worked well and what could be improved..."
              className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Top Highlight</label>
              <input
                type="text"
                value={highlights}
                onChange={(e) => setHighlights(e.target.value)}
                placeholder="e.g. Keynote clarity"
                className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Issue Faced (Optional)</label>
              <input
                type="text"
                value={issuesFaced}
                onChange={(e) => setIssuesFaced(e.target.value)}
                placeholder="e.g. Check-in queue delay"
                className="w-full text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-2"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>{isSubmitting ? 'Submitting...' : 'Submit Confidential Feedback'}</span>
          </button>
        </form>

        {/* Right: Organizer AI Sentiment & Improvement Dashboard */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">Sentiment & Quality Summary</h3>
                <p className="text-xs text-slate-400">Aggregated feedback metrics and Gemini qualitative synthesis.</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={analysisEventId}
                  onChange={(e) => setAnalysisEventId(e.target.value)}
                  className="text-xs px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-cyan-400"
                >
                  <option value="all">All Events ({feedbackEntries.length})</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
                {isStaff && (
                  <button
                    type="button"
                    onClick={handleRunAIAnalysis}
                    disabled={isAnalyzing}
                    className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {isAnalyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    <span>Analyze with AI</span>
                  </button>
                )}
              </div>
            </div>

            {geminiConfigured === false && isStaff && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>GEMINI_API_KEY is not configured. Configure the secret to run AI sentiment synthesis.</span>
              </div>
            )}

            {analysisError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                <span>{analysisError}</span>
              </div>
            )}

            {/* Quantitative Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 block">Responses</span>
                <span className="text-xl font-extrabold text-white font-mono tabular-nums">
                  {aggregateStats.totalResponses}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 block">Overall Rating</span>
                <span className="text-xl font-extrabold text-amber-300 font-mono tabular-nums">
                  {aggregateStats.averageRating || '—'} / 5
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 block">Organization</span>
                <span className="text-xl font-extrabold text-cyan-300 font-mono tabular-nums">
                  {aggregateStats.averageOrganizationRating || '—'} / 5
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                <span className="text-[11px] text-slate-400 block">Venue Score</span>
                <span className="text-xl font-extrabold text-emerald-400 font-mono tabular-nums">
                  {aggregateStats.averageVenueRating || '—'} / 5
                </span>
              </div>
            </div>

            {/* Sentiment Distribution Bar Chart */}
            {latestAnalysis ? (
              <div className="space-y-5 pt-2">
                <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">AI Sentiment Distribution</span>
                    <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                      Analyzed {new Date(latestAnalysis.analyzedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="w-full h-4 rounded-lg overflow-hidden flex bg-slate-900 border border-slate-800">
                    <div
                      style={{ width: `${latestAnalysis.sentimentDistribution.positive}%` }}
                      className="bg-emerald-500 h-full"
                      title={`Positive: ${latestAnalysis.sentimentDistribution.positive}%`}
                    />
                    <div
                      style={{ width: `${latestAnalysis.sentimentDistribution.neutral}%` }}
                      className="bg-amber-500 h-full"
                      title={`Neutral: ${latestAnalysis.sentimentDistribution.neutral}%`}
                    />
                    <div
                      style={{ width: `${latestAnalysis.sentimentDistribution.negative}%` }}
                      className="bg-rose-500 h-full"
                      title={`Negative: ${latestAnalysis.sentimentDistribution.negative}%`}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-emerald-400">Positive {latestAnalysis.sentimentDistribution.positive}%</span>
                    <span className="text-amber-300">Neutral {latestAnalysis.sentimentDistribution.neutral}%</span>
                    <span className="text-rose-400">Negative {latestAnalysis.sentimentDistribution.negative}%</span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed pt-2 border-t border-slate-800/80">
                    {latestAnalysis.executiveSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <h4 className="font-bold text-emerald-300">Positive Highlights</h4>
                    <ul className="space-y-1.5 text-slate-300">
                      {latestAnalysis.positiveHighlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                    <h4 className="font-bold text-rose-300">Common Complaints & Org Issues</h4>
                    <ul className="space-y-1.5 text-slate-300">
                      {[...latestAnalysis.commonComplaints, ...latestAnalysis.organizationIssues].map((c, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-950/70 border border-cyan-500/20 space-y-2 text-xs">
                  <h4 className="font-bold text-cyan-300">Actionable Improvement Suggestions</h4>
                  <ul className="space-y-1.5 text-slate-200">
                    {latestAnalysis.improvementSuggestions.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-cyan-400 font-bold">{i + 1}.</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400 bg-slate-950/50 rounded-xl border border-slate-800">
                {aggregateStats.totalResponses > 0
                  ? 'Responses collected. Click "Analyze with AI" to generate sentiment insights and improvement suggestions.'
                  : 'No feedback responses submitted yet. Students can submit their first rating on the left.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
