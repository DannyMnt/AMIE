import { useState } from "react";
import { IconBtn, SavePill, CancelPill } from "./Pills";
import type { OpenQuestion } from "./types";

export function OpenQuestionsView({
  questions, onUpdate, onDelete,
}: {
  questions: OpenQuestion[];
  onUpdate: (id: string, patch: Partial<OpenQuestion>) => void;
  onDelete: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  if (questions.length === 0) return <p className="text-[14px] text-[#86868B]">No open questions were extracted.</p>;

  return (
    <div className="max-w-[920px] space-y-4">
      {questions.map((q) => {
        const resolved = q.is_resolved;

        if (q.id === editingId) {
          return (
            <div key={q.id} className="bg-white rounded-2xl p-6 border-2 border-[#0A84FF] shadow-[0_4px_12px_rgba(0,0,0,0.06)]">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                className="w-full p-3 rounded-lg bg-[#F5F5F7] border border-[#D1D1D6] text-[15px] font-semibold leading-[1.5] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/30 focus:bg-white resize-y"
              />
              <div className="mt-3 flex justify-end gap-2">
                <CancelPill onClick={() => setEditingId(null)} />
                <SavePill onClick={() => { onUpdate(q.id, { text: draft }); setEditingId(null); }} />
              </div>
            </div>
          );
        }

        return (
          <div key={q.id}
               className={`bg-white rounded-2xl p-6 flex gap-4 items-start shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] transition-opacity ${resolved ? "opacity-60" : ""}`}>
            <button
              role="checkbox"
              aria-checked={resolved}
              onClick={() => onUpdate(q.id, { is_resolved: !resolved })}
              title={resolved ? "Mark as unresolved" : "Mark as resolved"}
              className={`mt-0.5 w-5 h-5 rounded border-2 flex-shrink-0 flex items-center justify-center transition-colors
                ${resolved ? "bg-[#30D158] border-[#30D158]" : "bg-white border-[#D1D1D6] hover:border-[#0A84FF]"}`}
            >
              {resolved && (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <polyline points="2,6 5,9 10,3" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>

            <div
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: resolved ? "#E8F7EC" : "#FFF3E0" }}
            >
              {resolved ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <polyline points="3,7 6,10 11,4" stroke="#30D158" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <span className="text-[15px] font-semibold" style={{ color: "#B25000" }}>?</span>
              )}
            </div>

            <div className="flex-1 flex items-start gap-3">
              <p className={`flex-1 text-[15px] font-semibold tracking-tight leading-[1.5] ${resolved ? "line-through text-[#86868B]" : "text-[#1D1D1F]"}`}>
                {q.text}
              </p>
              {resolved && (
                <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide"
                      style={{ background: "#E8F7EC", color: "#0C6B2E" }}>
                  Resolved
                </span>
              )}
            </div>

            <div className="flex gap-2 flex-shrink-0">
              <IconBtn kind="edit"   onClick={() => { setDraft(q.text); setEditingId(q.id); }} />
              <IconBtn kind="delete" onClick={() => onDelete(q.id)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}