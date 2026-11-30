import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_BASE = "http://127.0.0.1:8000";

interface Segment {
  id: string;
  speaker: string;
  start_time: number;
  end_time: number;
  text: string;
}

interface SpeakerDraft {
  label: string;
  sample: Segment;
  name: string;
  confirmed: boolean;
}

export function SpeakerConfirmPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();

  const [drafts, setDrafts] = useState<SpeakerDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopAtRef = useRef<number>(0);

  useEffect(() => {
    if (!meetingId) return;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/meetings/${meetingId}/transcript`);
        if (!res.ok) throw new Error(`Transcript fetch failed: ${res.status}`);
        const segments: Segment[] = await res.json();

        const bySpeaker = new Map<string, Segment>();
        for (const seg of segments) {
          const cur = bySpeaker.get(seg.speaker);
          if (!cur || seg.text.length > cur.text.length) {
            bySpeaker.set(seg.speaker, seg);
          }
        }

        const next: SpeakerDraft[] = [...bySpeaker.entries()].map(([label, sample]) => ({
          label,
          sample,
          name: inferName(sample.text) ?? "",
          confirmed: false,
        }));
        setDrafts(next);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, [meetingId]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => {
      if (playingIndex !== null && a.currentTime >= stopAtRef.current) {
        a.pause();
        setPlayingIndex(null);
      }
    };
    a.addEventListener("timeupdate", onTime);
    return () => a.removeEventListener("timeupdate", onTime);
  }, [playingIndex]);

  const playSample = async (idx: number) => {
    const d = drafts[idx];
    const a = audioRef.current;
    if (!d || !a) return;
    setAudioError(null);

    if (a.readyState < 1) {
      try {
        await new Promise<void>((resolve, reject) => {
          const onLoad = () => { cleanup(); resolve(); };
          const onErr  = () => { cleanup(); reject(new Error("Could not load audio")); };
          const cleanup = () => {
            a.removeEventListener("loadedmetadata", onLoad);
            a.removeEventListener("error", onErr);
          };
          a.addEventListener("loadedmetadata", onLoad);
          a.addEventListener("error", onErr);
          a.load();
        });
      } catch (e) {
        setAudioError((e as Error).message);
        return;
      }
    }

    try {
      a.currentTime = d.sample.start_time;
      stopAtRef.current = d.sample.end_time;
      await a.play();
      setPlayingIndex(idx);
    } catch (e) {
      console.error("Audio play failed:", e);
      setAudioError(`Playback failed: ${(e as Error).message}`);
    }
  };

  const stopSample = () => {
    audioRef.current?.pause();
    setPlayingIndex(null);
  };

  const updateName = (idx: number, name: string) => {
    setDrafts((xs) => xs.map((d, i) => (i === idx ? { ...d, name, confirmed: false } : d)));
  };
  const confirm = (idx: number) => {
    setDrafts((xs) => xs.map((d, i) => (i === idx ? { ...d, confirmed: true } : d)));
  };

  const applyAll = async () => {
    if (!meetingId) return;
    setApplying(true);
    setAudioError(null);

    const renames = drafts.filter((d) => d.name.trim() && d.name.trim() !== d.label);

    const failed: string[] = [];
    for (const r of renames) {
      try {
        const res = await fetch(`${API_BASE}/meetings/${meetingId}/speakers`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from: r.label, to: r.name.trim() }),
        });
        if (!res.ok) failed.push(`${r.label}: HTTP ${res.status}`);
      } catch (e) {
        failed.push(`${r.label}: ${(e as Error).message}`);
      }
    }

    setApplying(false);

    if (failed.length) {
      setAudioError(
        `Could not rename speakers: ${failed.join(", ")}. Is the PATCH /meetings/{id}/speakers endpoint set up?`,
      );
      return;
    }
    navigate(`/review/${meetingId}`);
  };

  const skip = () => navigate(`/review/${meetingId}`);

  if (error) {
    return (
      <div className="p-12 font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]">
        <h1 className="text-[28px] font-semibold text-[#FF3B30]">Error</h1>
        <p className="mt-2 text-[14px]">{error}</p>
      </div>
    );
  }

  return (
    <div
      className="flex h-full font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif] text-[#1D1D1F]"
      style={{ background: "linear-gradient(to bottom, #F5F5F7, #EDEDF0)" }}
    >
      <audio
        ref={audioRef}
        src={`${API_BASE}/meetings/${meetingId}/audio`}
        preload="metadata"
        onError={(e) => {
          const code = (e.currentTarget.error as MediaError | null)?.code;
          console.error("Audio load error, code:", code);
          setAudioError(
            code === 4
              ? "Audio could not be loaded. Is the backend /audio endpoint set up?"
              : "Audio load error.",
          );
        }}
      />

      <aside className="w-[280px] bg-white/55 backdrop-blur-xl border-r border-black/5 py-6 px-3">
        <div className="px-3">
          <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Setup</p>
        </div>
        <div className="mt-3 px-3 space-y-3">
          <SetupStep status="done">Processing complete</SetupStep>
          <SetupStep status="active">Assign speaker names</SetupStep>
          <SetupStep status="pending">Review artefacts</SetupStep>
          <SetupStep status="pending">Export</SetupStep>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-10 pt-14 pb-10">
        <h1 className="text-[34px] font-semibold tracking-tight leading-tight">Who's speaking?</h1>
        <p className="mt-1 text-[15px] text-[#6E6E73]">
          AMIE detected {drafts.length} speaker{drafts.length === 1 ? "" : "s"}. Confirm the names or correct them.
        </p>

        {audioError && (
          <div className="mt-4 inline-flex items-center gap-2 h-8 px-3 rounded-full border"
               style={{ background: "#FFF3E0", borderColor: "#FFC48A", color: "#B25000" }}>
            <span className="text-[12px] font-medium">{audioError}</span>
          </div>
        )}

        <div className="mt-8 max-w-[920px] space-y-4">
          {drafts.map((d, i) => (
            <SpeakerCard
              key={d.label}
              draft={d}
              playing={playingIndex === i}
              onPlay={() => (playingIndex === i ? stopSample() : playSample(i))}
              onChangeName={(n) => updateName(i, n)}
              onConfirm={() => confirm(i)}
            />
          ))}
        </div>

        <div className="mt-10 max-w-[920px] flex justify-end gap-3">
          <button
            onClick={skip}
            className="h-11 px-5 rounded-xl bg-white border border-[#D1D1D6] text-[14px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            Skip
          </button>
          <button
            onClick={applyAll}
            disabled={applying}
            className="h-11 px-6 rounded-xl text-white text-[15px] font-semibold tracking-tight shadow-[0_2px_8px_rgba(10,132,255,0.3)] active:scale-[0.98] transition-transform disabled:opacity-50"
            style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
          >
            {applying ? "Applying…" : "Apply to transcript"}
          </button>
        </div>
      </main>
    </div>
  );
}

function SetupStep({
  status,
  children,
}: {
  status: "done" | "active" | "pending";
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      {status === "done" && (
        <div className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "#30D158" }}>
          <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
            <polyline points="4,8 7,11 12,5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
      {status === "active" && (
        <div className="w-4 h-4 rounded-full border-2 flex items-center justify-center" style={{ borderColor: "#0A84FF" }}>
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: "#0A84FF" }} />
        </div>
      )}
      {status === "pending" && (
        <div className="w-4 h-4 rounded-full border-2" style={{ borderColor: "#D1D1D6" }} />
      )}
      <span className={`text-[13px] ${status === "active" ? "font-semibold text-[#1D1D1F]" : status === "done" ? "text-[#1D1D1F]" : "text-[#86868B]"}`}>
        {children}
      </span>
    </div>
  );
}

function SpeakerCard({
  draft, playing, onPlay, onChangeName, onConfirm,
}: {
  draft: SpeakerDraft;
  playing: boolean;
  onPlay: () => void;
  onChangeName: (v: string) => void;
  onConfirm: () => void;
}) {
  const formattedTime = formatTime(draft.sample.start_time);
  const canConfirm = draft.name.trim().length > 0;

  return (
    <div className="bg-white rounded-2xl p-6 shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-center gap-2">
        <span
          className="inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
          style={{ background: "#E3F0FF", color: "#0A66C2" }}
        >
          {draft.label}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-6">
        <button
          onClick={onPlay}
          aria-label={playing ? "Pause" : "Play"}
          className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-transform active:scale-95 shadow-[0_2px_8px_rgba(10,132,255,0.3)]"
          style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="white">
              <rect x="2" y="2" width="4" height="10" rx="1" />
              <rect x="8" y="2" width="4" height="10" rx="1" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="white">
              <polygon points="3,2 3,12 12,7" />
            </svg>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <Waveform playing={playing} />
          <p className="mt-2 text-[12px] text-[#86868B] truncate">
            {formattedTime} — "{draft.sample.text}"
          </p>
        </div>

        <div className="w-[260px]">
          <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Name</p>
          <input
            value={draft.name}
            onChange={(e) => onChangeName(e.target.value)}
            placeholder="Enter name…"
            className={`mt-1 w-full h-10 px-3 rounded-lg bg-white border text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30
              ${draft.confirmed ? "border-[#30D158]" : "border-[#D1D1D6] focus:border-[#0A84FF]"}`}
          />
        </div>

        <div className="flex-shrink-0">
          {draft.confirmed ? (
            <span
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-white text-[13px] font-semibold"
              style={{ background: "#30D158" }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <polyline points="3,7 6,10 11,4" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Confirmed
            </span>
          ) : (
            <button
              onClick={onConfirm}
              disabled={!canConfirm}
              className="h-10 px-5 rounded-xl text-white text-[13px] font-semibold shadow-[0_2px_8px_rgba(10,132,255,0.3)] disabled:opacity-40 disabled:cursor-not-allowed"
              style={
                canConfirm
                  ? { background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }
                  : { background: "#C7C7CC" }
              }
            >
              Confirm
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Waveform({ playing }: { playing: boolean }) {
  const bars = 36;
  return (
    <div className="flex items-end gap-[3px] h-9">
      {Array.from({ length: bars }, (_, i) => {
        const h = 6 + Math.abs(Math.sin(i * 0.7) * 24) + ((i * 7) % 5);
        return (
          <div
            key={i}
            className={`w-[3px] rounded-[1.5px] transition-colors ${playing ? "" : ""}`}
            style={{
              height: `${h}px`,
              background: playing ? "#0A84FF" : "#D1D1D6",
              opacity: playing ? 0.6 + (Math.sin(i * 0.5) * 0.4) : 1,
            }}
          />
        );
      })}
    </div>
  );
}

function inferName(text: string): string | null {
  const patterns = [
    /\bthis is ([A-Z][a-zA-Z]+)\b/,
    /\bI['']m ([A-Z][a-zA-Z]+)\b/,
    /\bmy name is ([A-Z][a-zA-Z]+)\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }
  return null;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}
