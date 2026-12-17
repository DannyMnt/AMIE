import type { PIIAction, PIIFlag } from "./Types";

const ENTITY_LABEL: Record<string, { label: string; bg: string; fg: string }> = {
  EMAIL:       { label: "Email",       bg: "#E3F0FF", fg: "#0A66C2" },
  PHONE:       { label: "Phone",       bg: "#E3F0FF", fg: "#0A66C2" },
  PERSON:      { label: "Person",      bg: "#F3E8FF", fg: "#6B21A8" },
  LOCATION:    { label: "Location",    bg: "#DFF5E7", fg: "#0C6B2E" },
  AMOUNT:      { label: "Amount",      bg: "#FDE2E2", fg: "#991B1B" },
  CREDIT_CARD: { label: "Credit card", bg: "#FDE2E2", fg: "#991B1B" },
  URL:         { label: "URL",         bg: "#E3F0FF", fg: "#0A66C2" },
  OTHER:       { label: "Other",       bg: "#F2F2F7", fg: "#3A3A3C" },
};

const SOURCE_LABEL: Record<string, string> = {
  summary:        "Summary",
  decision:       "Decisions",
  action_item:    "Action items",
  open_question:  "Open questions",
  transcript:     "Transcript",
};

const STATUS_TONES: Record<PIIAction, { label: string; bg: string; fg: string }> = {
  pending:       { label: "Pending",       bg: "#FFF3E0", fg: "#B25000" },
  keep:          { label: "Kept",          bg: "#E3F0FF", fg: "#0A66C2" },
  redact:        { label: "Redact",        bg: "#FDE2E2", fg: "#991B1B" },
  mark_reviewed: { label: "Reviewed",      bg: "#E8F7EC", fg: "#0C6B2E" },
};

export function PIIView({
  flags,
  onUpdate,
  onMarkAllReviewed,
}: {
  flags: PIIFlag[];
  onUpdate: (id: string, action: PIIAction) => void;
  onMarkAllReviewed: () => void;
}) {
  if (flags.length === 0) {
    return (
      <div className="max-w-[920px] bg-white rounded-2xl p-8 shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)] text-center">
        <div
          className="mx-auto w-12 h-12 rounded-full flex items-center justify-center"
          style={{ background: "#E8F7EC" }}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <polyline points="5,10 9,14 15,6" stroke="#30D158" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="mt-3 text-[15px] font-semibold text-[#1D1D1F]">No sensitive information detected</p>
        <p className="mt-1 text-[13px] text-[#86868B]">The extracted artefacts are clean. You can export safely.</p>
      </div>
    );
  }

  const pending = flags.filter((f) => f.user_action === "pending").length;

  return (
    <div className="max-w-[920px] space-y-4">
      <div className="bg-white rounded-2xl p-5 flex items-start gap-4 shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ background: pending > 0 ? "#FFF3E0" : "#E8F7EC" }}
        >
          {pending > 0 ? (
            <span className="text-[18px] font-bold" style={{ color: "#B25000" }}>!</span>
          ) : (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <polyline points="5,10 9,14 15,6" stroke="#30D158" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>
        <div className="flex-1">
          <div className="text-[15px] font-semibold text-[#1D1D1F]">
            {flags.length} sensitive item{flags.length === 1 ? "" : "s"} detected
          </div>
          <div className="text-[13px] text-[#6E6E73] mt-0.5">
            {pending > 0
              ? `${pending} still need action. Pick Keep, Redact, or mark as reviewed before exporting.`
              : "All items have been actioned. You can export safely."}
          </div>
        </div>
        {pending > 0 && (
          <button
            onClick={onMarkAllReviewed}
            className="h-9 px-4 rounded-full bg-white border border-[#D1D1D6] text-[13px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors flex-shrink-0"
          >
            Mark all reviewed
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="grid items-center px-6 py-3 border-b border-black/[0.06]"
             style={{ gridTemplateColumns: "100px 1fr 140px 110px 220px" }}>
          {["Type", "Detected", "Source", "Status", ""].map((h, i) => (
            <span key={i} className="text-[11px] font-medium tracking-wider uppercase text-[#86868B]">
              {h}
            </span>
          ))}
        </div>
        <div className="divide-y divide-black/[0.05]">
          {flags.map((flag) => (
            <PIIRow key={flag.id} flag={flag} onUpdate={onUpdate} />
          ))}
        </div>
      </div>
    </div>
  );
}

function PIIRow({ flag, onUpdate }: { flag: PIIFlag; onUpdate: (id: string, action: PIIAction) => void }) {
  const entity = ENTITY_LABEL[flag.entity_type] ?? ENTITY_LABEL.OTHER;
  const status = STATUS_TONES[flag.user_action];
  const dimmed = flag.user_action !== "pending";

  return (
    <div
      className={`grid items-center px-6 py-4 transition-opacity ${dimmed ? "opacity-70" : ""}`}
      style={{ gridTemplateColumns: "100px 1fr 140px 110px 220px" }}
    >
      <span
        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide w-fit"
        style={{ background: entity.bg, color: entity.fg }}
      >
        {entity.label}
      </span>

      <div className="min-w-0 pr-4">
        <div className="text-[14px] text-[#1D1D1F] truncate">"{flag.detected_text}"</div>
        <div className="text-[11px] text-[#86868B]">
          confidence {(flag.confidence * 100).toFixed(0)}%
        </div>
      </div>

      <span className="text-[13px] text-[#1D1D1F]">
        {SOURCE_LABEL[flag.source] ?? flag.source}
      </span>

      <span
        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide w-fit"
        style={{ background: status.bg, color: status.fg }}
      >
        {status.label}
      </span>

      <div className="flex gap-1 justify-end">
        <ActionBtn label="Keep"   active={flag.user_action === "keep"}          onClick={() => onUpdate(flag.id, "keep")} />
        <ActionBtn label="Redact" active={flag.user_action === "redact"}        tone="orange" onClick={() => onUpdate(flag.id, "redact")} />
        <ActionBtn label="OK"     active={flag.user_action === "mark_reviewed"} onClick={() => onUpdate(flag.id, "mark_reviewed")} />
      </div>
    </div>
  );
}

function ActionBtn({
  label, active, tone = "blue", onClick,
}: {
  label: string;
  active: boolean;
  tone?: "blue" | "orange";
  onClick: () => void;
}) {
  const colours = tone === "orange"
    ? { bg: "#FFF3E0", fg: "#B25000", border: "#FF9500" }
    : { bg: "#F0F6FF", fg: "#0A84FF", border: "#0A84FF" };
  return (
    <button
      onClick={onClick}
      className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors
        ${active ? "" : "bg-white text-[#1D1D1F] border-[#E5E5EA] hover:bg-[#F5F5F7]"}`}
      style={active ? { background: colours.bg, color: colours.fg, borderColor: colours.border } : undefined}
    >
      {label}
    </button>
  );
}
