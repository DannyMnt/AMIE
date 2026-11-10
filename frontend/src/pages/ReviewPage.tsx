import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";

interface Segment {
  id: string;
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
}

const API_BASE = "http://127.0.0.1:8000";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function ReviewPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meetingId) return;
    fetch(`${API_BASE}/meetings/${meetingId}/transcript`)
      .then((res) => {
        if (!res.ok) throw new Error(`Backend returned ${res.status}`);
        return res.json();
      })
      .then(setSegments)
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unknown error";
        setError(message);
      });
  }, [meetingId]);

  if (error) {
    return (
      <div className="p-8 max-w-5xl">
        <h1 className="text-2xl font-semibold text-destructive">Error</h1>
        <p className="mt-2">{error}</p>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">Transcript</h1>
      <p className="text-sm text-muted-foreground mt-1">
        {segments.length} segments
      </p>

      <Card className="mt-6 p-6 space-y-4">
        {segments.map((seg) => (
          <div key={seg.id} className="flex gap-4">
            <div className="shrink-0 w-24 text-xs text-muted-foreground font-mono">
              {formatTime(seg.start_time)}
            </div>
            <div className="shrink-0 w-24 font-medium text-sm">
              {seg.speaker}
            </div>
            <div className="flex-1 text-sm">{seg.text}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}