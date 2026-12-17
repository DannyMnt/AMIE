import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_BASE, formatDuration, mutate } from "./review/Helpers";
import type {
  ActionItem, Decision, Meeting, OpenQuestion, PIIAction, PIIFlag, Section, Segment, Summary,
} from "./review/Types";
import { SummaryView }       from "./review/SummaryView";
import { TranscriptView }    from "./review/TranscriptView";
import { DecisionsView }     from "./review/DecisionsView";
import { ActionItemsView }   from "./review/ActionItemsView";
import { OpenQuestionsView } from "./review/OpenQuestionsView";
import { SpeakersView }      from "./review/SpeakersView";
import { PIIView }           from "./review/PIIView";
import { ExportDialog }      from "./review/ExportDialog";

export function ReviewPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [openQuestions, setOpenQuestions] = useState<OpenQuestion[]>([]);
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [piiFlags, setPiiFlags] = useState<PIIFlag[]>([]);
  const [activeSection, setActiveSection] = useState<Section>("summary");
  const [error, setError] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    if (!meetingId) return;
    (async () => {
      try {
        const [m, su, tr, de, ac, oq, pii] = await Promise.all([
          fetch(`${API_BASE}/meetings/${meetingId}`),
          fetch(`${API_BASE}/meetings/${meetingId}/summary`),
          fetch(`${API_BASE}/meetings/${meetingId}/transcript`),
          fetch(`${API_BASE}/meetings/${meetingId}/decisions`),
          fetch(`${API_BASE}/meetings/${meetingId}/action-items`),
          fetch(`${API_BASE}/meetings/${meetingId}/open-questions`),
          fetch(`${API_BASE}/meetings/${meetingId}/pii-flags`),
        ]);
        if (!m.ok) throw new Error(`Meeting fetch failed: ${m.status}`);
        setMeeting(await m.json());
        setSummary(su.ok ? await su.json() : null);
        const segs: Segment[] = tr.ok ? await tr.json() : [];
        setSegments(segs);
        setDecisions(de.ok ? await de.json() : []);
        setActionItems(ac.ok ? await ac.json() : []);
        setOpenQuestions(oq.ok ? await oq.json() : []);
        setSpeakers(Array.from(new Set(segs.map((s) => s.speaker))));
        setPiiFlags(pii.ok ? await pii.json() : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      }
    })();
  }, [meetingId]);

  const updateSummary = (text: string) => {
    setSummary((s) => (s ? { ...s, text, is_edited: true } : { text, is_edited: true }));
    mutate(`/meetings/${meetingId}/summary`, "PATCH", { text }).catch(console.error);
  };

  const updateDecision = (id: string, text: string) => {
    setDecisions((xs) => xs.map((d) => (d.id === id ? { ...d, text, is_edited: true } : d)));
    mutate(`/meetings/${meetingId}/decisions/${id}`, "PATCH", { text }).catch(console.error);
  };
  const deleteDecision = (id: string) => {
    if (!confirm("Delete this decision?")) return;
    setDecisions((xs) => xs.filter((d) => d.id !== id));
    mutate(`/meetings/${meetingId}/decisions/${id}`, "DELETE").catch(console.error);
  };

  const updateAction = (updated: ActionItem) => {
    setActionItems((xs) => xs.map((a) => (a.id === updated.id ? { ...updated, is_edited: true } : a)));
    mutate(`/meetings/${meetingId}/action-items/${updated.id}`, "PATCH", {
      task: updated.task, owner: updated.owner, deadline: updated.deadline, status: updated.status,
    }).catch(console.error);
  };
  const deleteAction = (id: string) => {
    if (!confirm("Delete this action item?")) return;
    setActionItems((xs) => xs.filter((a) => a.id !== id));
    mutate(`/meetings/${meetingId}/action-items/${id}`, "DELETE").catch(console.error);
  };

  const updateQuestion = (id: string, patch: Partial<OpenQuestion>) => {
    setOpenQuestions((xs) => xs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    mutate(`/meetings/${meetingId}/open-questions/${id}`, "PATCH", patch).catch(console.error);
  };
  const deleteQuestion = (id: string) => {
    if (!confirm("Delete this question?")) return;
    setOpenQuestions((xs) => xs.filter((q) => q.id !== id));
    mutate(`/meetings/${meetingId}/open-questions/${id}`, "DELETE").catch(console.error);
  };

  const renameSpeaker = (from: string, to: string) => {
    if (!to || to === from) return;
    setSpeakers((xs) => xs.map((s) => (s === from ? to : s)));
    setSegments((xs) => xs.map((seg) => (seg.speaker === from ? { ...seg, speaker: to } : seg)));
    mutate(`/meetings/${meetingId}/speakers`, "PATCH", { from, to }).catch(console.error);
  };

  const updatePIIFlag = (id: string, action: PIIAction) => {
    setPiiFlags((xs) => xs.map((f) => (f.id === id ? { ...f, user_action: action } : f)));
    mutate(`/meetings/${meetingId}/pii-flags/${id}`, "PATCH", { user_action: action }).catch(console.error);
  };

  const markAllPIIReviewed = () => {
    setPiiFlags((xs) =>
      xs.map((f) => (f.user_action === "pending" ? { ...f, user_action: "mark_reviewed" as const } : f))
    );
    mutate(`/meetings/${meetingId}/pii-flags`, "PATCH", { user_action: "mark_reviewed" }).catch(console.error);
  };

  if (error) {
    return (
      <div className="p-12 font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]">
        <h1 className="text-[28px] font-semibold text-[#FF3B30]">Error</h1>
        <p className="mt-2 text-[14px] text-[#1D1D1F]">{error}</p>
      </div>
    );
  }
  if (!meeting) {
    return (
      <div className="p-12 text-[14px] text-[#86868B] font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]">
        Loading…
      </div>
    );
  }

  const pendingPII = piiFlags.filter((f) => f.user_action === "pending").length;

  const sections: Array<{ id: Section; label: string; count?: number; warn?: boolean }> = [
    { id: "summary",        label: "Summary" },
    { id: "transcript",     label: "Transcript",     count: segments.length },
    { id: "decisions",      label: "Decisions",      count: decisions.length },
    { id: "action_items",   label: "Action items",   count: actionItems.length },
    { id: "open_questions", label: "Open questions", count: openQuestions.length },
    { id: "speakers",       label: "Speakers",       count: speakers.length },
    { id: "pii",            label: "Sensitive info", count: piiFlags.length, warn: pendingPII > 0 },
  ];
  const activeMeta = sections.find((s) => s.id === activeSection)!;
  const subtitle = (() => {
    switch (activeSection) {
      case "summary":        return "A high-level overview of what was discussed.";
      case "transcript":     return `${segments.length} segments.`;
      case "decisions":      return `${decisions.length} decisions extracted during the meeting.`;
      case "action_items":   return `${actionItems.length} items — review and edit before export.`;
      case "open_questions": return `${openQuestions.length} questions raised but not resolved during the meeting.`;
      case "speakers":       return `${speakers.length} speakers detected.`;
      case "pii":            return `${piiFlags.length} sensitive item${piiFlags.length === 1 ? "" : "s"} detected${pendingPII > 0 ? ` · ${pendingPII} pending` : ""}.`;
    }
  })();

  return (
    <div
      className="flex h-full font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif] text-[#1D1D1F]"
      style={{ background: "linear-gradient(to bottom, #F5F5F7, #EDEDF0)" }}
    >
      <aside className="w-[280px] bg-white/55 backdrop-blur-xl border-r border-black/5 py-6 px-3 overflow-y-auto">
        <div className="px-3">
          <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Current meeting</p>
          <h2 className="mt-2 text-[17px] font-semibold tracking-tight break-words">{meeting.filename}</h2>
          <p className="text-[12px] text-[#86868B]">{formatDuration(meeting.duration_seconds)} · {speakers.length} speakers</p>
          {meeting.processing_duration_s && (
            <p className="mt-2 text-[11px] text-[#86868B]">Processed in {Math.round(meeting.processing_duration_s)}s</p>
          )}
        </div>
        <div className="mt-8 px-3">
          <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Sections</p>
        </div>
        <nav className="mt-2 space-y-1">
          {sections.map((s) => {
            const selected = activeSection === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`w-full flex items-center justify-between px-4 h-9 rounded-lg transition-colors
                  ${selected ? "bg-[#0A84FF] text-white" : "bg-white/50 hover:bg-white/80 text-[#1D1D1F]"}`}
              >
                <span className={`text-[13px] ${selected ? "font-semibold" : "font-medium"}`}>{s.label}</span>
                {s.count !== undefined && (
                  <span
                    className={`text-[12px] ${
                      selected
                        ? "text-white/80"
                        : s.warn
                          ? "font-semibold"
                          : "text-[#86868B]"
                    }`}
                    style={!selected && s.warn ? { color: "#B25000" } : undefined}
                  >
                    {s.warn ? `${pendingPII}!` : s.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto px-10 pt-14 pb-10">
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-[34px] font-semibold tracking-tight leading-tight">{activeMeta.label}</h1>
            <p className="mt-1 text-[15px] text-[#6E6E73]">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate("/upload")}
              className="h-10 px-5 rounded-xl bg-white border border-[#D1D1D6] text-[14px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              New meeting
            </button>
            <button
              onClick={() => setExportOpen(true)}
              className="h-10 px-5 rounded-xl text-white text-[14px] font-semibold tracking-tight shadow-[0_2px_8px_rgba(10,132,255,0.3)] active:scale-[0.98] transition-transform"
              style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
            >
              Export
            </button>
          </div>
        </div>

        {activeSection === "summary"        && <SummaryView summary={summary} onSave={updateSummary} />}
        {activeSection === "transcript"     && <TranscriptView segments={segments} speakers={speakers} />}
        {activeSection === "decisions"      && <DecisionsView decisions={decisions} onSave={updateDecision} onDelete={deleteDecision} />}
        {activeSection === "action_items"   && <ActionItemsView items={actionItems} onSave={updateAction} onDelete={deleteAction} />}
        {activeSection === "open_questions" && <OpenQuestionsView questions={openQuestions} onUpdate={updateQuestion} onDelete={deleteQuestion} />}
        {activeSection === "speakers"       && <SpeakersView speakers={speakers} onRename={renameSpeaker} />}
        {activeSection === "pii"            && <PIIView flags={piiFlags} onUpdate={updatePIIFlag} onMarkAllReviewed={markAllPIIReviewed} />}
      </main>

      {exportOpen && meetingId && (
        <ExportDialog
          meetingId={meetingId}
          filename={meeting.filename}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
