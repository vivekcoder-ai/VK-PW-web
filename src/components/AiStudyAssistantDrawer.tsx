import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarCheck2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import { apiStudyAssistant, type StudyAssistantScheduleAction } from '../utils/api';
import {
  listAllExamRepoCounts,
  subscribeEcosystemRepoUpdated,
  type SubjectRepoCount,
} from '../utils/examPaperStorage';
import { buildUnifiedAssistantSummary } from '../utils/unifiedEcosystem';

interface AppliedActionResult {
  appliedCount: number;
  summaryLines: string[];
  undo: () => void;
}

interface AiStudyAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onToast: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    detail?: string
  ) => void;
  onApplyScheduleActions?: (actions: StudyAssistantScheduleAction[]) => AppliedActionResult;
  onOpenTodaysClass?: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  appliedSchedule?: {
    summaryLines: string[];
    undone?: boolean;
    undo: () => void;
  };
  actionWarning?: string;
}

interface BrowserSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const QUICK_PROMPTS = [
  'Kitna Major 6 syllabus bacha hai?',
  'Kaunsa hard / backlog chapter pending hai?',
  'Aaj ka schedule rebalance kar do (PT-4 first)',
  'Vault hotspots & PT-4 readiness batao',
];

export const AiStudyAssistantDrawer: React.FC<AiStudyAssistantDrawerProps> = ({
  isOpen,
  onClose,
  state,
  onToast,
  onApplyScheduleActions,
  onOpenTodaysClass,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste! Main tumhara VK-PW Study Assistant hoon. Syllabus, PT-4, backlog ya mock scores poochho — ya directly bolo jaise "Maths ka Triangles aaj shift kar do" ya "Aaj ka Science skip kar do", main schedule turant update kar dunga!',
      timestamp: '',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [repoCounts, setRepoCounts] = useState<Record<string, SubjectRepoCount>>({});

  useEffect(() => {
    let active = true;
    const loadCounts = () => {
      listAllExamRepoCounts()
        .then((counts) => {
          if (active) setRepoCounts(counts);
        })
        .catch(() => {});
    };
    loadCounts();
    const unsub = subscribeEcosystemRepoUpdated(loadCounts);
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen]);

  // Unified lightweight JSON summary across ALL 9 modules (strictly no app code or binary blobs)
  const { syllabusSummary, payloadKb } = useMemo(() => {
    const built = buildUnifiedAssistantSummary(state, repoCounts);
    return { syllabusSummary: built.summary, payloadKb: built.payloadKb };
  }, [state, repoCounts]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const toggleVoiceInput = () => {
    setSpeechError(null);
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechError('Voice input is not supported in this browser. Try Chrome or Edge.');
      onToast(
        'warning',
        'Voice Input Unavailable',
        'Web Speech API works best in Chrome or Edge. You can type your question directly.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.continuous = false;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript.trim());
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setSpeechError(`Microphone error: ${event.error}`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setSpeechError('Could not start microphone. Check browser mic permissions.');
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const query = (promptOverride ?? input).trim();
    if (!query || loading) return;

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!promptOverride) setInput('');
    setLoading(true);
    setSpeechError(null);

    try {
      const { reply, actions } = await apiStudyAssistant({
        prompt: query,
        history: nextHistory.slice(0, -1),
        syllabusSummary,
      });

      let appliedSchedule: ChatMessage['appliedSchedule'];
      let actionWarning: string | undefined;
      if (actions && actions.length > 0 && onApplyScheduleActions) {
        const res = onApplyScheduleActions(actions);
        if (res.appliedCount > 0) {
          appliedSchedule = {
            summaryLines: res.summaryLines,
            undone: false,
            undo: res.undo,
          };
        } else {
          actionWarning =
            'Schedule could not be auto-updated because the exact chapter was not matched. Try naming the exact chapter title (e.g., "Move Ch 08 Triangle to today").';
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          appliedSchedule,
          actionWarning,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Assistant could not answer right now.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `Error: ${msg}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      onToast('error', 'AI Study Assistant Error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Chat cleared. Poochho kuch bhi apne syllabus, pending hard chapters, ya PT-4 & Annual target ke baare mein.',
        timestamp: '',
      },
    ]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-study-assistant-title"
    >
      <div
        className="flex-1"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="flex h-full w-full max-w-md flex-col border-l border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-[#0b0f19] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 shrink-0">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-study-assistant-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                AI Study Assistant
              </h2>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                Unified 9-Tab JSON · {state.subjects.length} subjects · {payloadKb} KB context
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleClearChat}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
              title="Clear chat"
              aria-label="Clear chat"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close AI Study Assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick Prompts Bar */}
        <div className="border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0e1422] px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void handleSend(q)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-cyan-300 hover:border-cyan-500/50 hover:bg-cyan-500/10 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.appliedSchedule && (
                  <div className="mt-1.5 max-w-[88%] rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-semibold text-cyan-700 dark:text-cyan-300">
                      <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {msg.appliedSchedule.undone
                          ? 'Schedule Change Undone'
                          : 'Schedule Updated Live'}
                      </span>
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-slate-700 dark:text-slate-200">
                      {msg.appliedSchedule.summaryLines.map((line, i) => (
                        <li key={i} className={msg.appliedSchedule?.undone ? 'line-through opacity-60' : ''}>
                          • {line}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {onOpenTodaysClass && !msg.appliedSchedule.undone && (
                        <button
                          type="button"
                          onClick={onOpenTodaysClass}
                          className="rounded-md bg-cyan-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-500 transition-colors"
                        >
                          Open Today&apos;s Class
                        </button>
                      )}
                      {!msg.appliedSchedule.undone && (
                        <button
                          type="button"
                          onClick={() => {
                            msg.appliedSchedule?.undo();
                            setMessages((prev) =>
                              prev.map((m) =>
                                m.id === msg.id && m.appliedSchedule
                                  ? {
                                      ...m,
                                      appliedSchedule: { ...m.appliedSchedule, undone: true },
                                    }
                                  : m
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {msg.actionWarning && (
                  <div className="mt-1.5 max-w-[88%] rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {msg.actionWarning}
                  </div>
                )}
                {msg.timestamp && (
                  <span className="mt-1 px-1 text-[10px] font-mono tabular-nums text-slate-400">
                    {msg.timestamp}
                  </span>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/8 px-3.5 py-2.5 text-xs font-medium text-cyan-700 dark:text-cyan-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Checking your live syllabus summary...</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e1422] p-4 space-y-2"
        >
          {isListening && (
            <div className="flex items-center justify-between rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300">
              <span className="flex items-center gap-2">
                <Mic className="h-3.5 w-3.5 animate-pulse" />
                Listening (Hindi / English)... speak now
              </span>
              <button
                type="button"
                onClick={toggleVoiceInput}
                className="text-[11px] font-semibold underline"
              >
                Stop
              </button>
            </div>
          )}

          {speechError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{speechError}</p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                isListening
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-cyan-400 hover:border-cyan-500/50 hover:bg-cyan-500/10'
              }`}
              title={isListening ? 'Stop voice input' : 'Ask with voice (Web Speech API)'}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask e.g. Kitna syllabus bacha hai?"
              disabled={loading}
              className="h-10 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 transition-colors"
              aria-label="Send question"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3 w-3 text-cyan-500 shrink-0" />
            <span>Sends only compact syllabus JSON — never audio files or app code.</span>
          </p>
        </form>
      </aside>
    </div>
  );
};
