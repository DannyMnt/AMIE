import { useState, useEffect } from "react";
import type { DragEvent, MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload } from "lucide-react";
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
      setError(
        `Unsupported file type: ${candidate.type || "unknown"}. ` +
          `Please select a WAV, MP3, or M4A file.`,
      );
      return;
    }
    const sizeMB = candidate.size / 1024 / 1024;
    if (sizeMB > MAX_SIZE_MB) {
      setError(
        `File is too large: ${sizeMB.toFixed(1)} MB. Maximum is ${MAX_SIZE_MB} MB.`,
      );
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

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">New meeting</h1>
      <p className="text-sm text-muted-foreground mt-1">
        Upload a recording to transcribe, summarise and extract action items.
      </p>

      <Card
        className={`mt-6 p-10 transition ${
          isDragging ? "ring-2 ring-primary bg-primary/5" : ""
        } ${error ? "ring-2 ring-destructive" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div
          onClick={handleFileSelect}
          className={`border-2 border-dashed rounded-lg p-16 flex flex-col items-center justify-center cursor-pointer hover:bg-accent/30 transition ${
            isDragging ? "border-primary" : "border-input"
          }`}
        >
          <Upload className="h-10 w-10 text-muted-foreground mb-4 pointer-events-none" />
          <p className="text-lg font-medium pointer-events-none">
            {isDragging
              ? "Drop to upload"
              : file
                ? file.name
                : "Drop an audio file here"}
          </p>
          <p className="text-sm text-muted-foreground mt-1 pointer-events-none">
            {file
              ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
              : "Supports WAV, MP3, M4A · Up to 60 minutes"}
          </p>
          <Button
            variant="outline"
            className="mt-6"
            onClick={(e: MouseEvent) => {
              e.stopPropagation();
              handleFileSelect();
            }}
          >
            Browse files
          </Button>
        </div>
      </Card>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      <div className="mt-10">
        <h2 className="text-sm font-semibold">Meeting type</h2>
        <p className="text-xs text-muted-foreground mt-1">
          Choose a preset for better artefact extraction.
        </p>
        <div className="flex gap-3 mt-3">
          {(
            [
              ["general", "General"],
              ["software_engineering", "Software engineering"],
              ["business", "Business"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setDomain(value as Domain)}
              className={`px-5 py-2 rounded-full border text-sm ${
                domain === value
                  ? "bg-primary/10 border-primary text-primary font-medium"
                  : "border-input hover:bg-accent/50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10 flex items-center gap-4">
        <Button onClick={handleProcess} disabled={!file} size="lg">
          Process meeting
        </Button>
        {!file && (
          <span className="text-sm text-muted-foreground">
            Select a file to continue
          </span>
        )}
      </div>
    </div>
  );
}
