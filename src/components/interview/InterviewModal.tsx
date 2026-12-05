"use client";

import { useState, useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { X, Loader2, ChevronRight, CheckCircle, Award, Clock } from "lucide-react";
import { getToken } from "@/lib/auth-client";
import { generateInterview, recordInterviewSecurityEvent, submitInterview, type Interview, type InterviewSecurityEventType } from "@/lib/api";
import { QUERY_KEYS } from "@/lib/queryKeys";

interface InterviewModalProps {
  applicationId: string;
  jobTitle: string;
  initialInterview?: Interview | null;
  readOnly?: boolean;
  onClose: () => void;
}

type Screen = "loading" | "notice" | "questions" | "results";

const DEFAULT_TIME_LIMIT_MINS = 10;
const rawEnvLimit = process.env.NEXT_PUBLIC_INTERVIEW_TIME_LIMIT_MINS;
const parsedLimit = rawEnvLimit ? parseInt(rawEnvLimit, 10) : NaN;
const TIME_LIMIT_MINS = !isNaN(parsedLimit) && parsedLimit > 0 ? parsedLimit : DEFAULT_TIME_LIMIT_MINS;
const TOTAL_SECONDS = TIME_LIMIT_MINS * 60;

export function InterviewModal({ applicationId, jobTitle, initialInterview, readOnly = false, onClose }: InterviewModalProps) {
  const queryClient = useQueryClient();
  const [interview, setInterview] = useState<Interview | null>(initialInterview || null);
  const [currentQ, setCurrentQ] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [screen, setScreen] = useState<Screen>(
    initialInterview?.status === "completed" ? "results" : initialInterview ? "notice" : "loading"
  );

  const [timeLeft, setTimeLeft] = useState(TOTAL_SECONDS);
  const [detectedAttempts, setDetectedAttempts] = useState(0);
  const startTimeRef = useRef<number | null>(null);
  const answersRef = useRef(answers);
  const hasAutoSubmittedRef = useRef(false);
  const lastEventRef = useRef<Partial<Record<InterviewSecurityEventType, number>>>({});

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const generateMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("No token");
      return generateInterview(applicationId, token);
    },
    onSuccess: (data) => {
      setInterview(data);
      if (data.status === "completed") {
        setScreen("results");
      } else {
        setScreen("notice");
      }
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : "Failed to generate interview");
      onClose();
    },
  });

  // Browser events are supplementary signals, not proof of a screenshot.
  useEffect(() => {
    if (screen !== "questions" || readOnly || !interview?._id) return;

    const recordActivity = (eventType: InterviewSecurityEventType, showWarning = false) => {
      const now = Date.now();
      if (now - (lastEventRef.current[eventType] || 0) < 5000) return;
      lastEventRef.current[eventType] = now;

      if (showWarning) {
        setDetectedAttempts(count => count + 1);
        toast.warning("Capturing interview content is discouraged. This shortcut was detected.");
      }

      void (async () => {
        try {
          const token = await getToken();
          if (token) await recordInterviewSecurityEvent(interview._id, eventType, token);
        } catch {
          // Monitoring is best-effort and must not interrupt an interview.
        }
      })();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const isPrintScreen = event.key === "PrintScreen";
      const isMacScreenshot = event.metaKey && event.shiftKey && ["3", "4", "5"].includes(event.key);
      if (!isPrintScreen && !isMacScreenshot) return;

      event.preventDefault();
      recordActivity("screenshot_shortcut", true);
    };
    const handleBlur = () => recordActivity("window_blur");
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") recordActivity("visibility_hidden");
    };

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [screen, readOnly, interview?._id]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("No token");
      const currentAnswers = answersRef.current;
      const formattedAnswers = interview!.questions.map(q => ({
        questionId: q.id,
        answer: currentAnswers[q.id] || "",
      }));
      return submitInterview(interview!._id, formattedAnswers, token);
    },
    onSuccess: (data) => {
      setInterview(data);
      setScreen("results");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.applications() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.interviews() });
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : "Failed to submit interview");
      hasAutoSubmittedRef.current = false;
    },
  });

  // Countdown timer for the interview questions screen
  useEffect(() => {
    if (screen !== "questions" || readOnly || interview?.status === "completed") {
      return;
    }

    if (!startTimeRef.current) {
      startTimeRef.current = Date.now();
    }

    const interval = setInterval(() => {
      if (!startTimeRef.current) return;
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, TOTAL_SECONDS - elapsed);
      setTimeLeft(remaining);

      if (remaining <= 0 && !hasAutoSubmittedRef.current) {
        hasAutoSubmittedRef.current = true;
        clearInterval(interval);
        toast.warning("Time limit reached! Submitting your answers automatically...");
        submitMutation.mutate();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [screen, readOnly, interview?.status, submitMutation]);

  // Auto-generate on mount if no initial interview provided
  if (screen === "loading" && !generateMutation.isPending && !generateMutation.isError) {
    generateMutation.mutate();
  }

  const questions = interview?.questions || [];
  const totalQ = questions.length;
  const currentQuestion = questions[currentQ];
  const isLastQuestion = currentQ === totalQ - 1;
  const isAnswerEmpty = !answers[currentQuestion?.id]?.trim();

  const handleNext = () => {
    if (!isLastQuestion) {
      setCurrentQ(q => q + 1);
    } else {
      submitMutation.mutate();
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600 dark:text-green-400";
    if (score >= 60) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm select-none" role="dialog" aria-modal="true" onContextMenu={event => event.preventDefault()}>
      <div className="bg-background w-full max-w-2xl rounded-sm border border-card-border shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex justify-between items-start p-6 border-b border-card-border flex-shrink-0">
          <div>
            <h2 className="text-xl font-serif">AI Interview</h2>
            <p className="text-sm text-muted">{jobTitle}</p>
          </div>
          <div className="flex items-center gap-3">
            {screen === "questions" && !readOnly && (
              <div
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold border transition-all duration-300 ${
                  timeLeft <= 60
                    ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/50 animate-pulse"
                    : timeLeft <= 120
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40"
                    : "bg-card text-foreground border-card-border"
                }`}
                title={`Time limit: ${TIME_LIMIT_MINS} minutes total`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTime(timeLeft)}</span>
              </div>
            )}
            <button onClick={onClose} className="p-2 hover:bg-foreground/5 rounded-full transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          
          {/* Loading screen */}
          {screen === "loading" && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 className="w-10 h-10 animate-spin text-muted" />
              <p className="text-muted text-sm">Preparing your interview questions...</p>
              <p className="text-muted text-xs">The AI is analyzing the job requirements and your resume.</p>
            </div>
          )}

          {screen === "notice" && (
            <div className="max-w-lg mx-auto py-12 space-y-6 text-center">
              <div className="w-14 h-14 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
                <Award className="w-7 h-7" />
              </div>
              <div className="space-y-3">
                <h3 className="text-xl font-serif">Confidential interview</h3>
                <p className="text-sm text-muted leading-relaxed">Interview questions are confidential. Capturing, copying, or distributing interview content is discouraged.</p>
                <p className="text-xs text-muted leading-relaxed">We use best-effort shortcut and browser activity monitoring. This cannot detect or prevent every screenshot or screen recording method.</p>
              </div>
              <button type="button" onClick={() => setScreen("questions")} className="px-7 py-2.5 bg-foreground text-background text-sm font-medium rounded-sm hover:opacity-90 transition-opacity cursor-pointer">
                Start Interview
              </button>
            </div>
          )}

          {/* Questions screen */}
          {screen === "questions" && currentQuestion && (
            <div className="space-y-6">
              {/* Progress & Time Info */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs text-muted">
                  <span>Question {currentQ + 1} of {totalQ}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted hidden sm:inline">
                      ({TIME_LIMIT_MINS} min total limit)
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-medium uppercase tracking-widest text-[10px] ${
                      currentQuestion.category === "interpersonal"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        : "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400"
                    }`}>
                      {currentQuestion.category === "interpersonal" ? "Interpersonal" : "Skill-Based"}
                    </span>
                  </div>
                </div>
                <div className="w-full bg-card rounded-full h-1.5 overflow-hidden border border-card-border/50">
                  <div
                    className="bg-accent h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${((currentQ + 1) / totalQ) * 100}%` }}
                  />
                </div>
              </div>

              {/* Question */}
              <div className="p-5 bg-card rounded-sm border border-card-border">
                <p className="text-base font-medium leading-relaxed select-none">{currentQuestion.question}</p>
              </div>

              {detectedAttempts >= 2 && (
                <div className="p-3 border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs rounded-sm" role="status">
                  Please keep interview content confidential. Detected shortcut activity is recorded for review and does not automatically affect your application.
                </div>
              )}

              {/* Answer */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="text-xs uppercase tracking-widest text-muted font-medium">Your Answer</label>
                  {timeLeft <= 60 && (
                    <span className="text-xs text-red-500 font-medium">
                      Less than a minute remaining!
                    </span>
                  )}
                </div>
                <textarea
                  rows={6}
                  value={answers[currentQuestion.id] || ""}
                  onChange={e => setAnswers(prev => ({ ...prev, [currentQuestion.id]: e.target.value }))}
                  placeholder="Type your answer here..."
                  className="w-full px-4 py-3 bg-card border border-card-border rounded-sm text-sm focus:outline-none focus:border-foreground resize-none select-text"
                />
              </div>

              {/* Navigation dots */}
              <div className="flex justify-center gap-1.5">
                {questions.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentQ(i)}
                    className={`w-2 h-2 rounded-full transition-all cursor-pointer ${
                      i === currentQ ? "w-5 bg-accent" : answers[questions[i].id] ? "bg-muted" : "bg-card border border-card-border"
                    }`}
                    title={`Question ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Results screen */}
          {screen === "results" && interview && (
            <div className="space-y-6">
              <div className="flex flex-col items-center py-8 gap-4">
                <div className="w-16 h-16 rounded-full bg-card flex items-center justify-center border border-card-border">
                  <Award className="w-8 h-8 text-accent" />
                </div>
                <div className="text-center">
                  <p className="text-xs uppercase tracking-widest text-muted mb-2 font-medium">Interview Score</p>
                  <p className={`text-6xl font-serif ${getScoreColor(interview.score ?? 0)}`}>
                    {interview.score ?? "—"}
                    <span className="text-2xl text-muted font-sans font-normal">/100</span>
                  </p>
                </div>
              </div>

              {interview.feedback && (
                <div className="p-5 bg-card rounded-sm border border-card-border space-y-2">
                  <p className="text-xs uppercase tracking-widest text-accent font-semibold">AI Feedback</p>
                  <p className="text-sm leading-relaxed text-muted">{interview.feedback}</p>
                </div>
              )}

              {/* Q&A Review */}
              <div className="space-y-3">
                <p className="text-xs uppercase tracking-widest text-muted font-medium">Interview Q&A</p>
                {interview.questions.map((q, i) => {
                  const ans = interview.answers.find(a => a.questionId === q.id);
                  return (
                    <div key={q.id} className="p-4 border border-card-border rounded-sm space-y-2 bg-card">
                      <div className="flex items-start gap-2">
                        <span className="text-xs text-accent font-semibold flex-shrink-0 mt-0.5">Q{i + 1}</span>
                        <p className="text-sm font-medium">{q.question}</p>
                      </div>
                      {ans?.answer ? (
                        <div className="flex items-start gap-2 pl-4 border-l-2 border-accent/30 mt-2">
                          <span className="text-xs text-muted flex-shrink-0 mt-0.5 font-medium">A:</span>
                          <p className="text-sm text-muted">{ans.answer}</p>
                        </div>
                      ) : (
                        <p className="text-xs italic text-muted pl-4">No answer provided.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {screen === "notice" && (
          <div className="p-6 border-t border-card-border bg-card flex justify-end flex-shrink-0">
            <button onClick={onClose} className="px-6 py-2.5 border border-card-border text-sm font-medium rounded-sm hover:bg-foreground/5 transition-colors cursor-pointer">Cancel</button>
          </div>
        )}

        {screen === "questions" && (
          <div className="p-6 border-t border-card-border bg-card flex justify-between items-center flex-shrink-0">
            <button
              type="button"
              onClick={() => setCurrentQ(q => Math.max(0, q - 1))}
              disabled={currentQ === 0 || submitMutation.isPending}
              className="px-5 py-2.5 border border-card-border text-sm font-medium rounded-sm hover:bg-foreground/5 transition-colors disabled:opacity-40 cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={isAnswerEmpty || submitMutation.isPending}
              className="px-8 py-2.5 bg-foreground text-background text-sm font-medium rounded-sm hover:opacity-90 transition-opacity flex items-center gap-2 disabled:opacity-50 min-w-[140px] justify-center cursor-pointer"
            >
              {submitMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isLastQuestion ? (
                <><CheckCircle className="w-4 h-4" /> Submit Interview</>
              ) : (
                <>Next <ChevronRight className="w-4 h-4" /></>
              )}
            </button>
          </div>
        )}

        {screen === "results" && (
          <div className="p-6 border-t border-card-border bg-card flex justify-end flex-shrink-0">
            <button
              onClick={onClose}
              className="px-8 py-2.5 bg-foreground text-background text-sm font-medium rounded-sm hover:opacity-90 transition-opacity cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
