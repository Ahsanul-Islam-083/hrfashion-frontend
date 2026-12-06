"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle, XCircle, Loader2, ExternalLink, Eye, ChevronDown, ChevronUp } from "lucide-react";
import { getToken } from "@/lib/auth-client";
import { fetchApplicationsAdmin, updateApplicationStatus, fetchInterviewsAdmin, fetchCareersAdmin, type Interview } from "@/lib/api";
import { QUERY_KEYS } from "@/lib/queryKeys";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
  accepted: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
};

const INTERVIEW_STATUS_STYLES: Record<string, string> = {
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  completed: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
};

type SortKey = "applicant" | "role" | "email" | "age" | "appliedAt" | "status" | "interview";
type SortDirection = "asc" | "desc";

function InterviewResultsModal({ interview, onClose }: { interview: Interview; onClose: () => void }) {
  const securityEvents = interview.securityEvents || [];
  const screenshotAttempts = securityEvents.find(event => event.type === "screenshot_shortcut")?.attemptCount || 0;
  const signalLabels: Record<string, string> = {
    screenshot_shortcut: "Screenshot shortcut",
    window_blur: "Window focus lost",
    visibility_hidden: "Interview tab hidden",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" role="dialog">
      <div className="bg-background w-full max-w-2xl rounded-sm border border-card-border shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-start p-6 border-b border-card-border flex-shrink-0">
          <div>
            <h2 className="text-xl font-serif">Interview Results</h2>
            <p className="text-sm text-muted">{interview.jobTitle} — {interview.applicantName}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-foreground/5 rounded-full">
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex items-center gap-6 p-4 bg-card rounded-sm border border-card-border">
            <div className="text-center">
              <p className="text-xs text-muted mb-1">Score</p>
              <p className={`text-4xl font-serif ${(interview.score ?? 0) >= 80 ? "text-green-600 dark:text-green-400" : (interview.score ?? 0) >= 60 ? "text-yellow-600 dark:text-yellow-400" : "text-red-600 dark:text-red-400"}`}>
                {interview.score ?? "—"}<span className="text-lg text-muted">/100</span>
              </p>
            </div>
            {interview.feedback && (
              <div>
                <p className="text-xs text-muted mb-1 uppercase tracking-widest font-medium">AI Feedback</p>
                <p className="text-sm leading-relaxed">{interview.feedback}</p>
              </div>
            )}
          </div>
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-widest text-muted font-medium">Q&A</p>
            {interview.questions.map((q, i) => {
              const ans = interview.answers.find(a => a.questionId === q.id);
              return (
                <div key={q.id} className="p-4 border border-card-border rounded-sm space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="text-xs text-muted flex-shrink-0 mt-0.5">Q{i + 1}</span>
                    <p className="text-sm font-medium">{q.question}</p>
                  </div>
                  {ans?.answer && (
                    <div className="flex items-start gap-2 pl-4">
                      <span className="text-xs text-muted flex-shrink-0 mt-0.5">A</span>
                      <p className="text-sm text-muted">{ans.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-muted font-medium">Interview activity</p>
              <span className="text-xs text-muted">Detected screenshot shortcuts: {screenshotAttempts}</span>
            </div>
            <p className="text-xs text-muted">These are best-effort browser signals only and are not proof of a screenshot or grounds for an automatic penalty.</p>
            {securityEvents.length === 0 ? (
              <p className="text-sm text-muted italic">No activity signals recorded.</p>
            ) : (
              <div className="divide-y divide-card-border border border-card-border rounded-sm">
                {securityEvents.map(event => (
                  <div key={event.type} className="p-3 flex justify-between gap-4 text-sm">
                    <div>
                      <p className="font-medium">{signalLabels[event.type] || event.type}</p>
                      <p className="text-xs text-muted mt-1">Last detected: {new Date(event.lastDetectedAt).toLocaleString()}</p>
                    </div>
                    <span className="text-xs text-muted whitespace-nowrap">{event.attemptCount} {event.attemptCount === 1 ? "event" : "events"}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="p-6 border-t border-card-border bg-card flex justify-end">
          <button onClick={onClose} className="px-6 py-2.5 bg-foreground text-background text-sm font-medium rounded-sm hover:opacity-90 transition-opacity">Close</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminApplicationsPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("appliedAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [viewingInterview, setViewingInterview] = useState<Interview | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: QUERY_KEYS.admin.applications(statusFilter),
    queryFn: async () => {
      const t = await getToken();
      if (!t) throw new Error("No token");
      return fetchApplicationsAdmin(t, statusFilter ? `status=${statusFilter}` : undefined);
    },
  });

  const { data: interviewsData } = useQuery({
    queryKey: QUERY_KEYS.admin.interviews(),
    queryFn: async () => {
      const t = await getToken();
      if (!t) throw new Error("No token");
      return fetchInterviewsAdmin(t);
    },
  });

  const { data: jobsData } = useQuery({
    queryKey: QUERY_KEYS.admin.careers(),
    queryFn: async () => {
      const t = await getToken();
      if (!t) throw new Error("No token");
      return fetchCareersAdmin(t);
    },
  });

  const jobMap = new Map<string, string>(
    (jobsData?.jobs || []).map(j => [j._id, j.title])
  );

  const interviewMap = new Map<string, Interview>(
    (interviewsData?.interviews || []).map(i => [i.applicationId, i])
  );

  const sortedApplications = [...(data?.applications || [])].sort((a, b) => {
    const interviewRank = (interview?: Interview) => {
      if (!interview) return 0;
      return interview.status === "completed" ? 2 : 1;
    };
    const valueFor = (application: typeof a): string | number => {
      switch (sortKey) {
        case "applicant": return application.applicantName;
        case "role": return jobMap.get(application.jobId) || application.jobId;
        case "email": return application.email;
        case "age": return application.applicantAge ?? 0;
        case "appliedAt": return new Date(application.appliedAt).getTime();
        case "status": return application.status;
        case "interview": {
          const interview = interviewMap.get(application._id);
          return interviewRank(interview) * 1000 + (interview?.score ?? 0);
        }
      }
    };

    const aValue = valueFor(a);
    const bValue = valueFor(b);
    const comparison = typeof aValue === "number" && typeof bValue === "number"
      ? aValue - bValue
      : String(aValue).localeCompare(String(bValue), undefined, { sensitivity: "base" });
    return sortDirection === "asc" ? comparison : -comparison;
  });

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDirection(direction => direction === "asc" ? "desc" : "asc");
      return;
    }
    setSortKey(key);
    setSortDirection("asc");
  };

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      setPendingAction(id);
      const t = await getToken();
      if (!t) throw new Error("No token");
      return updateApplicationStatus(id, status, t);
    },
    onSuccess: (updated) => {
      toast.success(`Application ${updated.status}`);
      qc.invalidateQueries({ queryKey: QUERY_KEYS.admin.applications() });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.admin.overview() });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.applications() });
      setPendingAction(null);
    },
    onError: (e: unknown) => { toast.error(e instanceof Error ? e.message : "Failed to update application"); setPendingAction(null); },
  });

  return (
    <>
      <div className="space-y-6 animate-in fade-in duration-500">
        <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
          <div>
            <h1 className="text-3xl font-serif mb-1">Applications</h1>
            <p className="text-muted text-sm">{data?.total ?? 0} total applications</p>
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-4 py-2.5 bg-card border border-card-border rounded-sm text-sm focus:outline-none">
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="bg-background rounded-sm border border-card-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-card border-b border-card-border">
                <tr>
                  {([
                    ["Applicant", "applicant"],
                    ["Role", "role"],
                    ["Email", "email"],
                    ["Age", "age"],
                    ["Applied On", "appliedAt"],
                    ["Status", "status"],
                  ] as const).map(([label, key]) => (
                    <th key={key} aria-sort={sortKey === key ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-5 py-3.5 font-medium uppercase tracking-widest text-xs text-muted">
                      <button type="button" onClick={() => toggleSort(key)} className="flex items-center gap-1 hover:text-foreground transition-colors">
                        {label}
                        {sortKey === key && (sortDirection === "asc" ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                      </button>
                    </th>
                  ))}
                  <th className="px-5 py-3.5 font-medium uppercase tracking-widest text-xs text-muted">Resume</th>
                  <th aria-sort={sortKey === "interview" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"} className="px-5 py-3.5 font-medium uppercase tracking-widest text-xs text-muted">
                    <button type="button" onClick={() => toggleSort("interview")} className="flex items-center gap-1 hover:text-foreground transition-colors">
                      Interview
                      {sortKey === "interview" && (sortDirection === "asc" ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 font-medium uppercase tracking-widest text-xs text-muted">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {isLoading ? (
                  <tr><td colSpan={9} className="px-5 py-10 text-center text-muted">Loading...</td></tr>
                ) : sortedApplications.length === 0 ? (
                  <tr><td colSpan={9} className="px-5 py-16 text-center text-muted">No applications found.</td></tr>
                ) : sortedApplications.map(app => {
                  const iv = interviewMap.get(app._id);
                  return (
                    <tr key={app._id} className="hover:bg-foreground/5 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-medium">{app.applicantName}</p>
                      </td>
                      <td className="px-5 py-3 text-muted text-xs">{jobMap.get(app.jobId) || app.jobId}</td>
                      <td className="px-5 py-3 text-muted">{app.email}</td>
                      <td className="px-5 py-3 text-muted">{app.applicantAge ?? "-"}</td>
                      <td className="px-5 py-3 text-muted">{new Date(app.appliedAt).toLocaleDateString()}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-medium uppercase tracking-widest ${STATUS_STYLES[app.status] || ""}`}>{app.status}</span>
                      </td>
                      <td className="px-5 py-3">
                        {app.resumeUrl ? (
                          <a href={app.resumeUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted hover:text-foreground transition-colors text-xs">
                            <ExternalLink className="w-3 h-3" /> Resume
                          </a>
                        ) : <span className="text-muted text-xs">—</span>}
                      </td>
                      <td className="px-5 py-3">
                        {iv ? (
                          <button onClick={() => iv.status === "completed" ? setViewingInterview(iv) : undefined} className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-medium uppercase tracking-widest ${INTERVIEW_STATUS_STYLES[iv.status] || "bg-card text-muted"} ${iv.status === "completed" ? "cursor-pointer hover:opacity-80" : ""}`}>
                            {iv.status === "completed" && <Eye className="w-3 h-3" />}
                            {iv.status === "completed" ? `${iv.score ?? "—"}/100` : "In Progress"}
                          </button>
                        ) : <span className="text-muted text-xs">—</span>}
                      </td>
                      <td className="px-5 py-3">
                        {app.status === "pending" ? (
                          <div className="flex items-center gap-2">
                            <button disabled={pendingAction === app._id} onClick={() => statusMutation.mutate({ id: app._id, status: "accepted" })} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-green-800 bg-green-100 dark:bg-green-900 dark:text-green-200 rounded-sm hover:opacity-80 transition-opacity disabled:opacity-50">
                              {pendingAction === app._id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />} Accept
                            </button>
                            <button disabled={pendingAction === app._id} onClick={() => statusMutation.mutate({ id: app._id, status: "rejected" })} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-800 bg-red-100 dark:bg-red-900 dark:text-red-200 rounded-sm hover:opacity-80 transition-opacity disabled:opacity-50">
                              {pendingAction === app._id ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />} Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted italic">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {viewingInterview && (
        <InterviewResultsModal interview={viewingInterview} onClose={() => setViewingInterview(null)} />
      )}
    </>
  );
}
