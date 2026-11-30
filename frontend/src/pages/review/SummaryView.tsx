import { useState } from "react";
import { IconBtn, SavePill, CancelPill } from "./Pills";
import type { Summary } from "./types";

export function SummaryView({
  summary, onSave,
}: {
  summary: Summary | null;
  onSave: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  if (!summary || !summary.text) {
    return <p className="text-[14px] text-[#86868B]">No summary was generated.</p>;
  }

  const words = summary.text.trim().split(/\s+/).length;

  if (editing) {
    return (
      <div className="max-w-[920px] bg-white rounded-2xl p-7 border-2 border-[#0A84FF] shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
        <p className="text-[11px] font-medium tracking-wider uppercase text-[#0A84FF]">Editing summary</p>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={12}
          className="mt-3 w-full p-4 rounded-xl bg-[#F5F5F7] border border-[#D1D1D6] text-[14px] leading-[1.65] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30 focus:bg-white resize-y"
        />
        <div className="mt-4 flex justify-end gap-2">
          <CancelPill onClick={() => setEditing(false)} />
          <SavePill onClick={() => { onSave(draft); setEditing(false); }} />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[920px] bg-white rounded-2xl p-7 shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="flex items-start justify-between">
        <p className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">
          Overview · {words} words {summary.is_edited && <span className="text-[#0A84FF]">· edited</span>}
        </p>
        <IconBtn kind="edit" onClick={() => { setDraft(summary.text); setEditing(true); }} />
      </div>
      <div className="mt-4 text-[14px] leading-[1.65] text-[#1D1D1F] whitespace-pre-wrap">
        {summary.text}
      </div>
    </div>
  );
}