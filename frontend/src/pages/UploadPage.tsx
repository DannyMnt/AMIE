import { useState, useEffect } from "react";
import type { DragEvent, MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { uploadMeeting } from "@/api/client";

type Domain = "general" | "software_engineering" | "business";

const ACCEPTED_TYPES = [
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
];
const MAX_SIZE_MB = 500;

export function UploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [domain, setDomain] = useState<Domain>("general");
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  const validateAndSetFile = (candidate: File) => {
    setError(null);
    if (candidate.size === 0) {
      setError("Selected file is empty.");
      return;
    }
    if (!ACCEPTED_TYPES.includes(candidate.type)) {
      setError(`Unsupported file type: ${candidate.type || "unknown"}. Please select a WAV, MP3, or M4A file.`);
      return;
    }
    const sizeMB = candidate.size / 1024 / 1024;
    if (sizeMB > MAX_SIZE_MB) {
      setError(`File is too large: ${sizeMB.toFixed(1)} MB. Maximum is ${MAX_SIZE_MB} MB.`);
      return;
    }
    setFile(candidate);
  };

  const handleFileSelect = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/wav,audio/mp3,audio/m4a";
    input.onchange = (e: Event) => {
      const selected = (e.target as HTMLInputElement).files?.[0];
      if (selected) validateAndSetFile(selected);
    };
    input.click();
  };

  const handleProcess = async () => {
    if (!file) return;
    try {
      const meeting = await uploadMeeting(file, domain);
      navigate(`/processing/${meeting.id}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setError(message);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped) validateAndSetFile(dropped);
  };

  const presets: { key: Domain; label: string }[] = [
    { key: "general",              label: "General" },
    { key: "software_engineering", label: "Software engineering" },
    { key: "business",             label: "Business" },
  ];

  return (
    <div
      className="min-h-full relative pt-14 pb-10 font-[-apple-system,'SF_Pro_Text',system-ui,sans-serif]"
      style={{ background: "linear-gradient(to bottom, #F5F5F7, #EDEDF0)" }}
    >
     <div className="mx-auto max-w-[900px] px-8">
      <h1 className="text-[34px] font-semibold tracking-tight leading-tight text-[#1D1D1F]">
        New meeting
      </h1>
      <p className="mt-1 text-[15px] text-[#6E6E73]">
        Upload a recording to transcribe, summarise and extract action items.
      </p>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleFileSelect}
        className={`mt-8 rounded-[22px] bg-white p-4 cursor-pointer transition-all
          shadow-[0_4px_12px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]
          ${isDragging ? "ring-2 ring-[#0A84FF]" : ""}
          ${error ? "ring-2 ring-[#FF3B30]" : ""}`}
      >
        <div
          className="rounded-[18px] flex flex-col items-center justify-center py-16 pointer-events-none"
          style={{ background: "#F5F5F7", border: "1.5px dashed #D1D1D6", minHeight: 268 }}
        >
          <div
            className="w-[68px] h-[68px] rounded-full flex items-center justify-center"
            style={{ background: "rgba(10,132,255,0.08)" }}
          >
            <svg width="28" height="34" viewBox="0 0 28 34" fill="none">
              <path d="M14 4 L14 26 M4 14 L14 4 L24 14" stroke="#0A84FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="2" y="30" width="24" height="3" rx="1.5" fill="#0A84FF" />
            </svg>
          </div>
          <div className="mt-6 text-[19px] font-semibold tracking-tight text-[#1D1D1F]">
            {isDragging ? "Drop to upload" : file ? file.name : "Drop an audio file here"}
          </div>
          <div className="mt-2 text-[13px] text-[#86868B]">
            {file
              ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
              : "Supports WAV, MP3 and M4A · Up to 60 minutes"}
          </div>
          <button
            onClick={(e: MouseEvent) => {
              e.stopPropagation();
              handleFileSelect();
            }}
            className="pointer-events-auto mt-6 h-9 px-5 rounded-full bg-white border border-[#D1D1D6] text-[13px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            Browse files
          </button>
        </div>
      </div>

      {error && <p className="mt-3 text-[13px] text-[#FF3B30]">{error}</p>}

      <div className="mt-10">
        <h2 className="text-[17px] font-semibold tracking-tight text-[#1D1D1F]">Meeting type</h2>
        <p className="text-[13px] text-[#86868B]">Pick a preset to tune the artefacts we extract.</p>
        <div
          className="mt-4 inline-flex rounded-xl p-0.5"
          style={{ background: "#E5E5EA" }}
        >
          {presets.map((p) => {
            const selected = p.key === domain;
            return (
              <button
                key={p.key}
                onClick={() => setDomain(p.key)}
                className={`h-8 px-5 rounded-lg text-[13px] transition-all
                  ${selected
                    ? "bg-white text-[#1D1D1F] shadow-[0_2px_8px_rgba(0,0,0,0.08)] font-semibold"
                    : "text-[#3A3A3C] font-medium"}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-14 flex items-center gap-4">
        <button
          onClick={handleProcess}
          disabled={!file}
          className="h-12 px-8 rounded-xl text-white text-[15px] font-semibold tracking-tight
            shadow-[0_2px_8px_rgba(10,132,255,0.3)]
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-transform active:scale-[0.98]"
          style={
            file
              ? { background: "linear-gradient(to bottom, #0A84FF, #007AFF)" }
              : { background: "#C7C7CC" }
          }
        >
          Process meeting
        </button>
        {!file && (
          <span className="text-[13px] text-[#86868B]">Select a file to continue</span>
        )}
      </div>

     </div>

      <div className="absolute bottom-6 right-8">
        <div className="inline-flex items-center gap-2.5 h-7 px-3.5 rounded-full bg-white/70 border border-black/5 backdrop-blur-xl">
          <div className="w-2 h-2 rounded-full" style={{ background: "#30D158" }} />
          <span className="text-[11px] font-medium text-[#1D1D1F]">
            Everything stays on your device
          </span>
        </div>
      </div>
    </div>
  );
}
