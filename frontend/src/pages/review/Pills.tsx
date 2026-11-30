/** Small, stateless building blocks shared by every section view. */

export function IconBtn({
  onClick, kind, title,
}: {
  onClick: () => void;
  kind: "edit" | "delete";
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title ?? (kind === "edit" ? "Edit" : "Delete")}
      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors flex-shrink-0
        ${kind === "delete" ? "bg-[#F2F2F7] hover:bg-[#FDE2E2]" : "bg-[#F2F2F7] hover:bg-[#E5E5EA]"}`}
    >
      {kind === "edit" ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1D1D1F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FF3B30" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          <path d="M10 11v6M14 11v6" />
        </svg>
      )}
    </button>
  );
}

export function SavePill({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="h-7 px-4 rounded-full text-white text-[12px] font-semibold tracking-tight shadow-[0_2px_8px_rgba(10,132,255,0.3)]"
      style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
    >
      Save
    </button>
  );
}

export function CancelPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="h-7 px-4 rounded-full bg-white border border-[#D1D1D6] text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
    >
      Cancel
    </button>
  );
}