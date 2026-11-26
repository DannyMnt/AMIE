import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const API_BASE = "http://127.0.0.1:8000";

type Section = "summary" | "transcript" | "decisions" | "action_items" | "open_questions" | "speakers";

interface Meeting {
  id: string;
  filename: string;
  duration_seconds: number;
  uploaded_at: string;
  processed_at: string | null;
  processing_duration_s: number | null;
  status: string;
}

interface Segment {
  id: string;
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
  is_edited: boolean;
}

interface Summary {
  text: string;
  is_edited: boolean;
}

interface Decision {
  id: string;
  text: string;
  is_edited: boolean;
}

interface ActionItem {
  id: string;
  task: string;
  owner: string | null;
  deadline: string | null;
  status: string;
  is_edited: boolean;
}

interface OpenQuestion {
  id: string;
  text: string;
  is_resolved: boolean;
  is_edited: boolean;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  return `${mins} min`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }) + " · " + date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function ReviewPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [openQuestions, setOpenQuestions] = useState<OpenQuestion[]>([]);
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [activeSection, setActiveSection] = useState<Section>("summary");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meetingId) return;

    const fetchAll = async () => {
      try {
        const [meetingRes, summaryRes, transcriptRes, decisionsRes, actionsRes, questionsRes] =
          await Promise.all([
            fetch(`${API_BASE}/meetings/${meetingId}`),
            fetch(`${API_BASE}/meetings/${meetingId}/summary`),
            fetch(`${API_BASE}/meetings/${meetingId}/transcript`),
            fetch(`${API_BASE}/meetings/${meetingId}/decisions`),
            fetch(`${API_BASE}/meetings/${meetingId}/action-items`),
            fetch(`${API_BASE}/meetings/${meetingId}/open-questions`),
          ]);

        if (!meetingRes.ok) throw new Error(`Meeting fetch failed: ${meetingRes.status}`);

        setMeeting(await meetingRes.json());
        setSummary(summaryRes.ok ? await summaryRes.json() : null);
        const segs: Segment[] = transcriptRes.ok ? await transcriptRes.json() : [];
        setSegments(segs);
        setDecisions(decisionsRes.ok ? await decisionsRes.json() : []);
        setActionItems(actionsRes.ok ? await actionsRes.json() : []);
        setOpenQuestions(questionsRes.ok ? await questionsRes.json() : []);

        // Extract unique speakers from segments
        const uniqueSpeakers = Array.from(new Set(segs.map(s => s.speaker)));
        setSpeakers(uniqueSpeakers);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        setError(msg);
      }
    };

    fetchAll();
  }, [meetingId]);

  if (error) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-semibold text-destructive">Error</h1>
        <p className="mt-2">{error}</p>
      </div>
    );
  }

  if (!meeting) {
    return <div className="p-8"><p className="text-muted-foreground">Loading…</p></div>;
  }

  const sections: Array<{ id: Section; label: string; count?: number }> = [
    { id: "summary", label: "Summary" },
    { id: "transcript", label: "Transcript", count: segments.length },
    { id: "decisions", label: "Decisions", count: decisions.length },
    { id: "action_items", label: "Action items", count: actionItems.length },
    { id: "open_questions", label: "Open questions", count: openQuestions.length },
    { id: "speakers", label: "Speakers", count: speakers.length },
  ];

  return (
    <div className="flex h-full">
      <aside className="w-72 border-r bg-card p-6 overflow-y-auto">
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">
            CURRENT MEETING
          </p>
          <h2 className="mt-1 text-lg font-semibold">{meeting.filename}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDate(meeting.uploaded_at)}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatDuration(meeting.duration_seconds)} · {speakers.length} speakers
          </p>
          {meeting.processing_duration_s && (
            <p className="text-xs text-muted-foreground mt-2">
              Processed in {Math.round(meeting.processing_duration_s)}s
            </p>
          )}
        </div>

        <div className="mt-8">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground mb-2">
            SECTIONS
          </p>
          <nav className="space-y-1">
            {sections.map(s => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between transition ${
                  activeSection === s.id
                    ? "bg-primary/10 text-primary font-medium"
                    : "hover:bg-accent/50"
                }`}
              >
                <span>{s.label}</span>
                {s.count !== undefined && (
                  <span className={activeSection === s.id ? "text-primary" : "text-muted-foreground"}>
                    {s.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-8 max-w-5xl">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h1 className="text-2xl font-semibold capitalize">
                {sections.find(s => s.id === activeSection)?.label}
              </h1>
            </div>
            <Button size="sm">Export</Button>
          </div>

          {activeSection === "summary" && <SummaryView summary={summary} />}
          {activeSection === "transcript" && <TranscriptView segments={segments} />}
          {activeSection === "decisions" && <DecisionsView decisions={decisions} />}
          {activeSection === "action_items" && <ActionItemsView items={actionItems} />}
          {activeSection === "open_questions" && <OpenQuestionsView questions={openQuestions} />}
          {activeSection === "speakers" && <SpeakersView speakers={speakers} />}
        </div>
      </main>
    </div>
  );
}

// ---- Sub-views ---------------------------------------------------------

function SummaryView({ summary }: { summary: Summary | null }) {
  if (!summary || !summary.text) {
    return <p className="text-muted-foreground">No summary was generated.</p>;
  }
  return (
    <Card className="p-6">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground mb-4">
        OVERVIEW · {summary.text.split(/\s+/).length} WORDS
      </p>
      <div className="prose prose-sm max-w-none whitespace-pre-wrap text-sm leading-relaxed">
        {summary.text}
      </div>
    </Card>
  );
}

function TranscriptView({ segments }: { segments: Segment[] }) {
  if (segments.length === 0) {
    return <p className="text-muted-foreground">No transcript available.</p>;
  }

  const speakerColors: Record<string, string> = {};
  const colors = [
    "bg-blue-100 text-blue-900",
    "bg-green-100 text-green-900",
    "bg-amber-100 text-amber-900",
    "bg-pink-100 text-pink-900",
    "bg-purple-100 text-purple-900",
  ];
  Array.from(new Set(segments.map(s => s.speaker))).forEach((s, i) => {
    speakerColors[s] = colors[i % colors.length];
  });

  return (
    <Card className="p-4 space-y-3">
      {segments.map(seg => (
        <div key={seg.id} className="flex gap-4 items-start">
          <span className={`inline-block px-2 py-1 rounded text-xs font-mono font-semibold ${speakerColors[seg.speaker] ?? "bg-gray-100"}`}>
            {formatTime(seg.start_time)}
          </span>
          <span className="text-sm font-semibold w-24 shrink-0">{seg.speaker}</span>
          <p className="text-sm flex-1 leading-relaxed">{seg.text}</p>
        </div>
      ))}
    </Card>
  );
}

function DecisionsView({ decisions }: { decisions: Decision[] }) {
  if (decisions.length === 0) {
    return <p className="text-muted-foreground">No decisions were extracted.</p>;
  }
  return (
    <div className="space-y-3">
      {decisions.map((d, i) => (
        <Card key={d.id} className="p-5 flex gap-4 items-start">
          <div className="shrink-0 h-7 w-7 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm">
            {i + 1}
          </div>
          <p className="text-sm leading-relaxed">{d.text}</p>
        </Card>
      ))}
    </div>
  );
}

function ActionItemsView({ items }: { items: ActionItem[] }) {
  if (items.length === 0) {
    return <p className="text-muted-foreground">No action items were extracted.</p>;
  }
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr className="text-left text-xs font-semibold tracking-wide text-muted-foreground">
            <th className="px-5 py-3">TASK</th>
            <th className="px-5 py-3 w-40">OWNER</th>
            <th className="px-5 py-3 w-36">DEADLINE</th>
            <th className="px-5 py-3 w-28">STATUS</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {items.map(item => (
            <tr key={item.id}>
              <td className="px-5 py-4">{item.task}</td>
              <td className="px-5 py-4">
                {item.owner ?? <span className="text-muted-foreground italic">Unassigned</span>}
              </td>
              <td className="px-5 py-4">
                {item.deadline ?? <span className="text-muted-foreground italic">No deadline</span>}
              </td>
              <td className="px-5 py-4">
                <span className="inline-block px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-900 capitalize">
                  {item.status.replace("_", " ")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function OpenQuestionsView({ questions }: { questions: OpenQuestion[] }) {
  if (questions.length === 0) {
    return <p className="text-muted-foreground">No open questions were extracted.</p>;
  }
  return (
    <div className="space-y-3">
      {questions.map(q => (
        <Card key={q.id} className="p-5 flex gap-4 items-start">
          <div className="shrink-0 h-7 w-7 rounded-full bg-amber-100 text-amber-900 font-bold flex items-center justify-center text-sm">
            ?
          </div>
          <p className="text-sm leading-relaxed">{q.text}</p>
        </Card>
      ))}
    </div>
  );
}

function SpeakersView({ speakers }: { speakers: string[] }) {
  if (speakers.length === 0) {
    return <p className="text-muted-foreground">No speakers detected.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {speakers.map((s, i) => (
        <Card key={s} className="p-5 flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
            {i + 1}
          </div>
          <div>
            <p className="font-medium">{s}</p>
            <p className="text-xs text-muted-foreground">Auto-detected</p>
          </div>
        </Card>
      ))}
    </div>
  );
}