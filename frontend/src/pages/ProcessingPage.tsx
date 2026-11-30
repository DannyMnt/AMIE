import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_BASE = "http://127.0.0.1:8000";

type EventStatus = "processing" | "ready" | "failed";

interface ProcessingEvent {
  status: EventStatus;
  stage: string;
  progress?: number | null;
  message?: string;
  error?: string;
  duration_s?: number;
}

const PIPELINE_STAGES: Array<{ id: string; label: string; sublabel?: string }> = [
  { id: "init",          label: "Starting pipeline" },
  { id: "transcription", label: "Transcription",         sublabel: "Whisper" },
  { id: "diarization",   label: "Speaker diarization",   sublabel: "pyannote.audio" },
  { id: "merging",       label: "Attribute segments to speakers" },
  { id: "persistence",   label: "Save transcript" },
  { id: "extraction",    label: "Extract artefacts",     sublabel: "Phi-3 Mini" },
];

type StageStatus = "pending" | "active" | "done" | "failed";

export function ProcessingPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();

  const [currentStage, setCurrentStage] = useState<string>("init");
  const [progress, setProgress] = useState<number>(0);
  const [message, setMessage] = useState<string>("Connecting…");
  const [error, setError] = useState<string | null>(null);
  const [isDone, setIsDone] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  useEffect(() => {
    if (isDone || error) return;
    const interval = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [isDone, error]);

  useEffect(() => {
    if (!meetingId) return;
    let cancelled = false;
    let events: EventSource | null = null;
    let reconnectAttempts = 0;
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const handleEvent = (data: ProcessingEvent) => {
      if (data.stage === "keepalive") return;
      if (data.stage && data.stage !== "reconnected") setCurrentStage(data.stage);
      if (typeof data.progress === "number") setProgress(data.progress);
      if (data.message) setMessage(data.message);

      if (data.status === "ready") {
        cleanup();
        setIsDone(true);
        setTimeout(() => navigate(`/confirm-speakers/${meetingId}`), 800);
      } else if (data.status === "failed") {
        cleanup();
        setError(data.error ?? "Processing failed");
      }
    };

    const cleanup = () => {
      cancelled = true;
      if (events) { events.close(); events = null; }
      if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    };

    const startPollingFallback = () => {
      pollInterval = setInterval(async () => {
        if (cancelled) return;
        try {
          const res = await fetch(`${API_BASE}/meetings/${meetingId}`);
          if (!res.ok) return;
          const meeting = await res.json();
          if (meeting.status === "ready") {
            cleanup();
            setIsDone(true);
            setTimeout(() => navigate(`/confirm-speakers/${meetingId}`), 800);
          } else if (meeting.status === "failed") {
            cleanup();
            setError(meeting.error_message ?? "Processing failed");
          }
        } catch { /* keep trying */ }
      }, 3000);
    };

    const connect = () => {
      if (cancelled) return;
      events = new EventSource(`${API_BASE}/meetings/${meetingId}/events`);
      events.onopen = () => { reconnectAttempts = 0; };
      events.onmessage = (e) => {
        try { handleEvent(JSON.parse(e.data)); }
        catch (err: unknown) { console.error("Failed to parse SSE event:", err); }
      };
      events.onerror = () => {
        if (cancelled) return;
        events?.close();
        events = null;
        reconnectAttempts++;
        if (reconnectAttempts < 3) {
          const delay = Math.pow(2, reconnectAttempts - 1) * 1000;
          setTimeout(connect, delay);
        } else {
          startPollingFallback();
        }
      };
    };

    connect();
    return cleanup;
  }, [meetingId, navigate]);

  const stageStatus = (stageId: string): StageStatus => {
    if (error) return stageId === currentStage ? "failed" : "pending";
    const currentIndex = PIPELINE_STAGES.findIndex((s) => s.id === currentStage);
    const stageIndex = PIPELINE_STAGES.findIndex((s) => s.id === stageId);
    if (isDone) return "done";
    if (stageIndex < currentIndex) return "done";
    if (stageIndex === currentIndex) return "active";
    return "pending";
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const pct = Math.round(progress * 100);

  return (
    <div
      className="min-h-full pt-14 pb-10 font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]"
      style={{ background: "linear-gradient(to bottom, #F5F5F7, #EDEDF0)" }}
    >
     <div className="mx-auto max-w-[920px] px-8">
      <h1 className="text-[34px] font-semibold tracking-tight leading-tight text-[#1D1D1F]">
        Processing meeting
      </h1>
      <p className="mt-1 text-[15px] text-[#6E6E73]">
        Keep this window open while AMIE processes your recording.
      </p>

      <div className="mt-8 bg-white rounded-2xl p-6 flex items-start gap-6
                      shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex-1">
          <div className="text-[12px] text-[#86868B]">Status</div>
          <div className="text-[17px] font-semibold mt-1 text-[#1D1D1F]">
            {error ? "Failed" : isDone ? "Complete" : (PIPELINE_STAGES.find(s => s.id === currentStage)?.label ?? "Starting")}
          </div>
          <div className="text-[13px] text-[#6E6E73] mt-1">{message}</div>
        </div>
        <div className="text-right">
          <div className="text-[12px] text-[#86868B]">Elapsed</div>
          <div
            className="text-[26px] font-semibold tabular-nums mt-0.5 text-[#1D1D1F]"
            style={{ fontFamily: "'SF Mono', ui-monospace, Menlo, monospace" }}
          >
            {formatTime(elapsedSeconds)}
          </div>
          <div className="text-[12px] text-[#86868B]">{pct}% complete</div>
        </div>
      </div>

      {!error && (
        <div className="mt-4 h-1.5 rounded-full overflow-hidden" style={{ background: "#E5E5EA" }}>
          <div
            className="h-full rounded-full transition-[width] duration-500 ease-out"
            style={{
              width: `${Math.max(pct, 5)}%`,
              background: "linear-gradient(to right, #0A84FF, #5E5CE6)",
            }}
          />
        </div>
      )}

      <div className="mt-6 bg-white rounded-2xl p-6
                      shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">
          Pipeline
        </div>
        <div className="mt-3 divide-y divide-black/[0.04]">
          {PIPELINE_STAGES.map((stage) => {
            const status = stageStatus(stage.id);
            return (
              <div key={stage.id} className="flex items-center py-3">
                <StageDot status={status} />
                <div className="ml-3 flex-1 flex items-center gap-3">
                  <span className={`text-[14px] font-semibold ${status === "pending" ? "text-[#86868B]" : status === "failed" ? "text-[#FF3B30]" : "text-[#1D1D1F]"}`}>
                    {stage.label}
                  </span>
                  {stage.sublabel && (
                    <span className="text-[12px] text-[#86868B]">{stage.sublabel}</span>
                  )}
                </div>
                <div className="text-[12px] text-right">
                  {status === "done" && <span className="text-[#86868B]">Completed</span>}
                  {status === "active" && <span className="text-[#0A84FF] font-medium">In progress</span>}
                  {status === "pending" && <span className="text-[#C7C7CC]">Pending</span>}
                  {status === "failed" && <span className="text-[#FF3B30] font-medium">Failed</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mt-6 bg-white rounded-2xl p-6 border border-[#FF3B30]/40
                        shadow-[0_4px_12px_rgba(255,59,48,0.08)]">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                 style={{ background: "#FDE2E2" }}>
              <span className="text-[14px] font-bold text-[#FF3B30]">!</span>
            </div>
            <div className="flex-1">
              <p className="font-semibold text-[#FF3B30]">Processing failed</p>
              <p className="text-[13px] mt-1 text-[#1D1D1F]">{error}</p>
            </div>
          </div>
          <div className="mt-5">
            <button
              onClick={() => navigate("/upload")}
              className="h-9 px-4 rounded-full bg-white border border-[#D1D1D6] text-[13px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Try another file
            </button>
          </div>
        </div>
      )}

      <div className="mt-8 inline-flex items-center gap-2.5 text-[12px] text-[#86868B]">
        <div className="w-2 h-2 rounded-full" style={{ background: "#30D158" }} />
        All processing stays on your device
      </div>
     </div>
    </div>
  );
}

function StageDot({ status }: { status: StageStatus }) {
  if (status === "done") {
    return (
      <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "#30D158" }}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <polyline points="4,8 7,11 12,5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }
  if (status === "active") {
    return (
      <div
        className="w-7 h-7 rounded-full border-[2.4px] flex items-center justify-center animate-pulse"
        style={{ borderColor: "#0A84FF" }}
      >
        <div className="w-2 h-2 rounded-full" style={{ background: "#0A84FF" }} />
      </div>
    );
  }
  if (status === "failed") {
    return (
      <div className="w-7 h-7 rounded-full border-[2.4px] flex items-center justify-center" style={{ borderColor: "#FF3B30" }}>
        <span className="text-[13px] font-bold text-[#FF3B30]">!</span>
      </div>
    );
  }
  return <div className="w-7 h-7 rounded-full border-2" style={{ borderColor: "#D1D1D6" }} />;
}
