import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check, Loader2, AlertCircle } from "lucide-react";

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

const PIPELINE_STAGES: Array<{ id: string; label: string }> = [
  { id: "init", label: "Starting pipeline" },
  { id: "transcription", label: "Transcribing audio (Whisper)" },
  { id: "persistence", label: "Saving transcript" },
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

    const events = new EventSource(`${API_BASE}/meetings/${meetingId}/events`);

    events.onmessage = (e) => {
      try {
        const data: ProcessingEvent = JSON.parse(e.data);
        if (data.stage) setCurrentStage(data.stage);
        if (typeof data.progress === "number") setProgress(data.progress);
        if (data.message) setMessage(data.message);

        if (data.status === "ready") {
          setIsDone(true);
          events.close();
          setTimeout(() => navigate(`/review/${meetingId}`), 800);
        } else if (data.status === "failed") {
          setError(data.error ?? "Processing failed");
          events.close();
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        setError(`Failed to parse event: ${msg}`);
        events.close();
      }
    };

    events.onerror = () => {
      events.close();
      setError("Lost connection to backend. Please check the backend is running.");
    };

    return () => events.close();
  }, [meetingId, navigate]);

  const stageStatus = (stageId: string): StageStatus => {
    if (error) {
      return stageId === currentStage ? "failed" : "pending";
    }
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

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">Processing meeting</h1>
      <p className="text-sm text-muted-foreground mt-1">
        Keep this window open while AMIE processes your recording.
      </p>

      <Card className="mt-6 p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Status</p>
            <p className="text-lg font-medium mt-1 capitalize">
              {error ? "Failed" : isDone ? "Complete" : message}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Elapsed</p>
            <p className="text-2xl font-mono mt-1 tabular-nums">
              {formatTime(elapsedSeconds)}
            </p>
          </div>
        </div>

        {!error && (
          <div className="mt-5">
            <div className="h-2 bg-accent rounded-full overflow-hidden">
              <div
                className="h-2 bg-primary rounded-full transition-all duration-500"
                style={{ width: `${Math.max(progress * 100, 5)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {Math.round(progress * 100)}% complete
            </p>
          </div>
        )}
      </Card>

      <Card className="mt-4 p-6">
        <h2 className="text-sm font-semibold text-muted-foreground tracking-wide uppercase">
          Pipeline stages
        </h2>
        <div className="mt-4 space-y-3">
          {PIPELINE_STAGES.map((stage) => {
            const status = stageStatus(stage.id);
            return (
              <div key={stage.id} className="flex items-center gap-3">
                <StageIcon status={status} />
                <span
                  className={`text-sm ${
                    status === "done"
                      ? "text-foreground"
                      : status === "active"
                        ? "text-foreground font-medium"
                        : status === "failed"
                          ? "text-destructive"
                          : "text-muted-foreground"
                  }`}
                >
                  {stage.label}
                </span>
                {status === "active" && message && (
                  <span className="text-xs text-muted-foreground ml-auto">
                    {message}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {error && (
        <Card className="mt-4 p-6 border-destructive">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium text-destructive">Processing failed</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          </div>
          <div className="mt-5 flex gap-3">
            <Button variant="outline" onClick={() => navigate("/upload")}>
              Try another file
            </Button>
          </div>
        </Card>
      )}

      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <div className="h-2 w-2 rounded-full bg-green-500" />
        All processing stays on your device
      </div>
    </div>
  );
}

function StageIcon({ status }: { status: StageStatus }) {
  if (status === "done") {
    return (
      <div className="h-6 w-6 rounded-full bg-green-500 flex items-center justify-center shrink-0">
        <Check className="h-3.5 w-3.5 text-white" />
      </div>
    );
  }
  if (status === "active") {
    return (
      <div className="h-6 w-6 rounded-full border-2 border-primary flex items-center justify-center shrink-0">
        <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />
      </div>
    );
  }
  if (status === "failed") {
    return (
      <div className="h-6 w-6 rounded-full border-2 border-destructive flex items-center justify-center shrink-0">
        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
      </div>
    );
  }
  return (
    <div className="h-6 w-6 rounded-full border-2 border-input shrink-0" />
  );
}