import { formatTime, speakerColor } from "./Helpers";
import type { Segment } from "./types";

export function TranscriptView({ segments, speakers }: { segments: Segment[]; speakers: string[] }) {
  if (segments.length === 0) return <p className="text-[14px] text-[#86868B]">No transcript available.</p>;
  return (
    <div className="max-w-[920px] bg-white rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] overflow-hidden divide-y divide-black/[0.05]">
      {segments.map((seg) => {
        const col = speakerColor(seg.speaker, speakers);
        return (
          <div key={seg.id} className="px-6 py-4 hover:bg-[#FAFAFC] transition-colors">
            <div className="flex items-center gap-3">
              <span
                className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{ background: col.bg, color: col.fg, fontFamily: "'SF Mono', ui-monospace, Menlo, monospace" }}
              >
                {formatTime(seg.start_time)}
              </span>
              <span className="text-[13px] font-semibold">{seg.speaker}</span>
            </div>
            <p className="mt-2.5 text-[14px] leading-[1.55] text-[#1D1D1F]">{seg.text}</p>
          </div>
        );
      })}
    </div>
  );
}