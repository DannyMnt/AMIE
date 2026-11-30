import { useState } from "react";
import { SPEAKER_PALETTE } from "./Helpers";

export function SpeakersView({
  speakers, onRename,
}: {
  speakers: string[];
  onRename: (from: string, to: string) => void;
}) {
  if (speakers.length === 0) return <p className="text-[14px] text-[#86868B]">No speakers detected.</p>;
  return (
    <div className="max-w-[920px] grid grid-cols-1 gap-3">
      {speakers.map((s, i) => (
        <SpeakerCard key={s} original={s} index={i} onRename={(to) => onRename(s, to)} />
      ))}
    </div>
  );
}

function SpeakerCard({
  original, index, onRename,
}: {
  original: string;
  index: number;
  onRename: (to: string) => void;
}) {
  const [name, setName] = useState(original);
  const dirty = name.trim() !== original;
  const col = SPEAKER_PALETTE[index % SPEAKER_PALETTE.length];
  return (
    <div className="bg-white rounded-2xl p-5 flex items-center gap-4 shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-[14px] flex-shrink-0"
           style={{ background: col.bg, color: col.fg }}>
        {original.charAt(0).toUpperCase()}
      </div>
      <div className="flex-1">
        <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Detected as {original}</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Assign a name…"
          className="mt-1 w-full max-w-[400px] h-9 px-3 rounded-lg bg-[#F5F5F7] border border-[#D1D1D6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30 focus:bg-white"
        />
      </div>
      {dirty ? (
        <button
          onClick={() => onRename(name.trim())}
          className="h-9 px-4 rounded-full text-white text-[13px] font-semibold shadow-[0_2px_8px_rgba(10,132,255,0.3)]"
          style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
        >
          Confirm
        </button>
      ) : (
        <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full"
              style={{ background: "#E8F7EC", color: "#0C6B2E" }}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <polyline points="2,6 5,9 10,3" stroke="#0C6B2E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="text-[11px] font-semibold uppercase tracking-wide">Confirmed</span>
        </span>
      )}
    </div>
  );
}