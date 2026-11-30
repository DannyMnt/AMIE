export const API_BASE = "http://127.0.0.1:8000";

export const SPEAKER_PALETTE = [
  { bg: "#E3F0FF", fg: "#0A66C2" },
  { bg: "#DFF5E7", fg: "#0C6B2E" },
  { bg: "#FFE8D6", fg: "#B25000" },
  { bg: "#F3E8FF", fg: "#6B21A8" },
  { bg: "#FFE4F0", fg: "#9D174D" },
] as const;

export function speakerColor(name: string, uniqueSpeakers: string[]) {
  const idx = uniqueSpeakers.indexOf(name);
  return SPEAKER_PALETTE[(idx < 0 ? 0 : idx) % SPEAKER_PALETTE.length];
}

export function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)} min`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return (
    d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) +
    " · " +
    d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  );
}

export async function mutate(
  path: string,
  method: "PATCH" | "DELETE",
  body?: unknown,
): Promise<Response> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
  return res;
}