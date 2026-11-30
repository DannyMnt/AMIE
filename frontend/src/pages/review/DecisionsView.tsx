import { useState } from "react";
import { IconBtn, SavePill, CancelPill } from "./Pills";
import type { Decision } from "./types";

export function DecisionsView({
  decisions, onSave, onDelete,
}: {
  decisions: Decision[];
  onSave: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  if (decisions.length === 0) return <p className="text-[14px] text-[#86868B]">No decisions were extracted.</p>;

  return (
    <div className="max-w-[920px] space-y-4">
      {decisions.map((d, i) => {
        if (d.id === editingId) {
          return (
            <div key={d.id} className="bg-white rounded-2xl p-6 border-2 border-[#0A84FF] shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
              <div className="flex gap-4 items-start">
                <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[13px] font-semibold"
                     style={{ background: "rgba(10,132,255,0.12)", color: "#0A84FF" }}>{i + 1}</div>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={3}
                  className="flex-1 p-3 rounded-lg bg-[#F5F5F7] border border-[#D1D1D6] text-[15px] font-semibold leading-[1.5] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30 focus:bg-white resize-y"
                />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <CancelPill onClick={() => setEditingId(null)} />
                <SavePill onClick={() => { onSave(d.id, draft); setEditingId(null); }} />
              </div>
            </div>
          );
        }
        return (
          <div key={d.id} className="bg-white rounded-2xl p-6 flex gap-4 items-start shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[13px] font-semibold"
                 style={{ background: "rgba(10,132,255,0.12)", color: "#0A84FF" }}>{i + 1}</div>
            <p className="flex-1 text-[15px] font-semibold tracking-tight leading-[1.5]">{d.text}</p>
            <div className="flex gap-2 flex-shrink-0">
              <IconBtn kind="edit"   onClick={() => { setDraft(d.text); setEditingId(d.id); }} />
              <IconBtn kind="delete" onClick={() => onDelete(d.id)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}