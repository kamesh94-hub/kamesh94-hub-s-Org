import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { ChatbotSourceRef, ChatbotTurn } from '../../types';
import {
  MessageSquare,
  X,
  Send,
  Bot,
  User,
  Loader2,
  AlertCircle,
  Database,
  Sparkles
} from 'lucide-react';

export const CampusChatbotWidget: React.FC = () => {
  const { currentUser, getAuthHeaders, geminiConfigured } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [turns, setTurns] = useState<ChatbotTurn[]>([
    {
      id: 'cb_welcome',
      role: 'assistant',
      text: 'Ask me about approved campus event dates, venues, schedules, seat availability, or your registered passes. Every answer is retrieved directly from CampusFlow Firestore records.',
      timestamp: 'Now'
    }
  ]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [turns, isOpen]);

  const quickQuestions = [
    'Which upcoming events are open for registration?',
    'What is my current event registration status?',
    'Which venues have capacity over 500 seats?'
  ];

  const handleAsk = async (textToAsk: string) => {
    const clean = textToAsk.trim();
    if (!clean || isSending) return;

    const userTurn: ChatbotTurn = {
      id: `cb_u_${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setTurns((prev) => [...prev, userTurn]);
    setQuestion('');
    setIsSending(true);
    setErrorBanner(null);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/chatbot', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: clean,
          history: turns.slice(-6).map((t) => ({ role: t.role, text: t.text })),
          user: currentUser
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || 'Unable to reach CampusFlow AI Assistant.';
        setErrorBanner(msg);
        setTurns((prev) => [
          ...prev,
          {
            id: `cb_err_${Date.now()}`,
            role: 'assistant',
            text: msg,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
        return;
      }

      const sources: ChatbotSourceRef[] = data.sources || [];
      setTurns((prev) => [
        ...prev,
        {
          id: `cb_a_${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          sources,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Network error connecting to chatbot.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open CampusFlow Event Assistant"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 px-4 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-xl shadow-cyan-500/20 transition whitespace-nowrap"
        >
          <MessageSquare className="h-4 w-4" />
          <span>Event Assistant</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[80vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white truncate">CampusFlow Event Assistant</h4>
                <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                  <Database className="h-3 w-3 text-cyan-400 shrink-0" />
                  <span>Grounded in Firestore records</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close Event Assistant"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {geminiConfigured === false && (
            <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <span>GEMINI_API_KEY is not configured on the server. Add the secret to enable live Q&A.</span>
            </div>
          )}

          {errorBanner && geminiConfigured !== false && (
            <div className="px-4 py-2 bg-rose-500/10 border-b border-rose-500/30 text-[11px] text-rose-200 flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{errorBanner}</span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {turns.map((t) => (
              <div
                key={t.id}
                className={`flex gap-2.5 text-xs ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {t.role === 'assistant' && (
                  <div className="h-7 w-7 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                )}
                <div
                  className={`p-3 rounded-xl max-w-[85%] leading-relaxed ${
                    t.role === 'user'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-950 border border-slate-800 text-slate-200'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{t.text}</p>
                  {t.sources && t.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] text-cyan-300 space-y-0.5">
                      <span className="font-semibold text-slate-400 block">Referenced records:</span>
                      {t.sources.map((s, i) => (
                        <span key={i} className="block truncate">
                          • {s.type}: {s.label}
                        </span>
                      ))}
                    </div>
                  )}
                  <span className="block mt-1 text-[10px] opacity-60 text-right tabular-nums">
                    {t.timestamp}
                  </span>
                </div>
                {t.role === 'user' && (
                  <div className="h-7 w-7 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-xs text-cyan-300 p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                <span>Retrieving Firestore records & generating answer...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="px-3 py-2 bg-slate-950/80 border-t border-slate-800 flex gap-1.5 overflow-x-auto scrollbar-none">
            {quickQuestions.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAsk(q)}
                disabled={isSending}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition whitespace-nowrap"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(question);
            }}
            className="p-3 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about events, venues, schedules, passes..."
              className="flex-1 text-xs px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!question.trim() || isSending}
              className="p-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition"
              aria-label="Send question"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
