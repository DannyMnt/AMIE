import { useState } from "react";
import { IconBtn, SavePill, CancelPill } from "./Pills";
import type { ActionItem } from "./types";

export function ActionItemsView({
  items, onSave, onDelete,
}: {
  items: ActionItem[];
  onSave: (item: ActionItem) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ActionItem | null>(null);

  if (items.length === 0) return <p className="text-[14px] text-[#86868B]">No action items were extracted.</p>;

  const toneFor = (status: string): { bg: string; fg: string; label: string } => {
    const v = status.toLowerCase();
    if (v === "in_progress") return { bg: "#FFF3E0", fg: "#B25000", label: "In progress" };
    if (v === "done" || v === "completed") return { bg: "#E8F7EC", fg: "#0C6B2E", label: "Done" };
    return { bg: "#E3F0FF", fg: "#0A66C2", label: "Open" };
  };

  return (
    <div className="max-w-[920px] bg-white rounded-2xl overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
      <div className="grid items-center px-6 py-3 border-b border-black/[0.06]"
           style={{ gridTemplateColumns: "1fr 160px 180px 120px 80px" }}>
        {["Task", "Owner", "Deadline", "Status", ""].map((h, i) => (
          <span key={i} className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">{h}</span>
        ))}
      </div>
      <div className="divide-y divide-black/[0.05]">
        {items.map((item) => {
          if (item.id === editingId && draft) {
            return (
              <div key={item.id} className="px-6 py-4 bg-[#F0F6FF] border-l-[3px] border-[#0A84FF]">
                <div className="grid items-center gap-3" style={{ gridTemplateColumns: "1fr 160px 180px 160px" }}>
                  <input value={draft.task}       onChange={(e) => setDraft({ ...draft, task: e.target.value })}
                         className="h-9 px-3 rounded-lg bg-white border border-[#D1D1D6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30" />
                  <input value={draft.owner ?? ""} placeholder="Owner"
                         onChange={(e) => setDraft({ ...draft, owner: e.target.value || null })}
                         className="h-9 px-3 rounded-lg bg-white border border-[#D1D1D6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30" />
                  <input value={draft.deadline ?? ""} placeholder="Deadline"
                         onChange={(e) => setDraft({ ...draft, deadline: e.target.value || null })}
                         className="h-9 px-3 rounded-lg bg-white border border-[#D1D1D6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30" />
                  <select value={draft.status}
                          onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                          className="h-9 px-3 rounded-lg bg-white border border-[#D1D1D6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30">
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>
                <div className="mt-3 flex justify-end gap-2">
                  <CancelPill onClick={() => setEditingId(null)} />
                  <SavePill onClick={() => { onSave(draft); setEditingId(null); }} />
                </div>
              </div>
            );
          }
          const tone = toneFor(item.status);
          return (
            <div key={item.id}
                 className="group grid items-center px-6 py-4 hover:bg-[#FAFAFC] transition-colors"
                 style={{ gridTemplateColumns: "1fr 160px 180px 120px 80px" }}>
              <span className="text-[14px] text-[#1D1D1F]">{item.task}</span>
              <span className={`text-[14px] ${item.owner ? "text-[#1D1D1F]" : "italic text-[#86868B]"}`}>
                {item.owner ?? "Unassigned"}
              </span>
              <span className={`text-[14px] ${item.deadline ? "text-[#1D1D1F]" : "italic text-[#86868B]"}`}>
                {item.deadline ?? "No deadline"}
              </span>
              <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide w-fit"
                    style={{ background: tone.bg, color: tone.fg }}>
                {tone.label}
              </span>
              <div className="flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                <IconBtn kind="edit"   onClick={() => { setDraft(item); setEditingId(item.id); }} />
                <IconBtn kind="delete" onClick={() => onDelete(item.id)} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}