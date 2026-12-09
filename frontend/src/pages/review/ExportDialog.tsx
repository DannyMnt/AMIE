import { useState } from "react";
import { API_BASE } from "./Helpers";

type Format = "markdown" | "json";

interface ExportDialogProps {
  meetingId: string;
  filename: string;
  onClose: () => void;
}

export function ExportDialog({ meetingId, filename, onClose }: ExportDialogProps) {
  const [format, setFormat] = useState<Format>("markdown");
  const [includeArtefacts, setIncludeArtefacts] = useState(true);
  const [includeTranscript, setIncludeTranscript] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        format,
        include_transcript: String(includeTranscript),
        include_artefacts: String(includeArtefacts),
      });
      const res = await fetch(`${API_BASE}/meetings/${meetingId}/export?${params}`);
      if (!res.ok) throw new Error(`Export failed: ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const ext = format === "json" ? "json" : "md";
      const base = filename.replace(/\.[^.]+$/, "");
      a.download = `${base}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]"
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />

      <div
        className="relative z-10 w-[600px] max-w-[90vw] rounded-2xl bg-white p-8"
        style={{ boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-[28px] font-semibold tracking-tight leading-tight text-[#1D1D1F]">Export meeting</h2>
            <p className="mt-1 text-[14px] text-[#6E6E73]">Save the meeting artefacts to your device.</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] flex items-center justify-center"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#6E6E73" strokeWidth="1.8" strokeLinecap="round">
              <line x1="3" y1="3" x2="11" y2="11" />
              <line x1="11" y1="3" x2="3" y2="11" />
            </svg>
          </button>
        </div>

        <p className="mt-6 text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Format</p>
        <div className="mt-3 space-y-2">
          <FormatRow
            label="Markdown"
            description="Human-readable. Good for docs or wikis."
            ext=".md"
            selected={format === "markdown"}
            onClick={() => setFormat("markdown")}
          />
          <FormatRow
            label="JSON"
            description="Structured. Good for integrating with other tools."
            ext=".json"
            selected={format === "json"}
            onClick={() => setFormat("json")}
          />
        </div>

        <p className="mt-6 text-[11px] font-medium tracking-wider uppercase text-[#86868B]">Include</p>
        <div className="mt-3 space-y-3">
          <Check
            checked={includeArtefacts}
            onChange={setIncludeArtefacts}
            label="Summary, decisions, action items and open questions"
          />
          <Check
            checked={includeTranscript}
            onChange={setIncludeTranscript}
            label="Full transcript with timestamps"
          />
        </div>

        {error && <p className="mt-4 text-[13px] text-[#FF3B30]">{error}</p>}

        <div className="mt-8 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="h-10 px-5 rounded-xl bg-white border border-[#D1D1D6] text-[14px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={doExport}
            disabled={busy}
            className="h-10 px-6 rounded-xl text-white text-[14px] font-semibold tracking-tight shadow-[0_2px_8px_rgba(10,132,255,0.3)] active:scale-[0.98] transition-transform disabled:opacity-50"
            style={{ background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }}
          >
            {busy ? "Exporting…" : "Export"}
          </button>
        </div>
      </div>
    </div>
  );
}

function FormatRow({
  label, description, ext, selected, onClick,
}: {
  label: string;
  description: string;
  ext: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-4 rounded-xl text-left transition-all
        ${selected ? "border-[1.5px] border-[#0A84FF] bg-[#F0F6FF]" : "border border-[#E5E5EA] bg-white hover:bg-[#FAFAFC]"}`}
    >
      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0
        ${selected ? "border-[#0A84FF]" : "border-[#D1D1D6]"}`}>
        {selected && <div className="w-2 h-2 rounded-full bg-[#0A84FF]" />}
      </div>
      <div className="flex-1">
        <div className="text-[14px] font-semibold text-[#1D1D1F]">{label}</div>
        <div className="text-[12px] text-[#86868B]">{description}</div>
      </div>
      <span className={`text-[12px] ${selected ? "text-[#0A84FF] font-semibold" : "text-[#86868B]"}`}>{ext}</span>
    </button>
  );
}

function Check({
  checked, onChange, label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <button
        role="checkbox"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0
          ${checked ? "bg-[#0A84FF] border-[#0A84FF]" : "bg-white border-[#D1D1D6] hover:border-[#0A84FF]"}`}
      >
        {checked && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <polyline points="2,6 5,9 10,3" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <span className="text-[13px] text-[#1D1D1F] leading-[1.4]">{label}</span>
    </label>
  );
}
