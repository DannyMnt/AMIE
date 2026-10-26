import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload } from "lucide-react";

type Domain = "general" | "software_engineering" | "business";

export function UploadPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [domain, setDomain] = useState<Domain>("general");

  const handleFileSelect = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "audio/wav,audio/mp3,audio/m4a,audio/*";
    input.onchange = (e) => {
      const selected = (e.target as HTMLInputElement).files?.[0] ?? null;
      setFile(selected);
    };
    input.click();
  };

  const handleProcess = async () => {
    if (!file) return;
    // TODO: upload file to FastAPI backend
    // For now, just navigate to processing with a fake ID
    navigate("/processing/temp-123");
  };

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">New meeting</h1>
      <p className="text-sm text-muted-foreground mt-1">
        Upload a recording to transcribe, summarise and extract action items.
      </p>

      <Card className="mt-6 p-10">
        <div
          onClick={handleFileSelect}
          className="border-2 border-dashed rounded-lg p-16 flex flex-col items-center justify-center cursor-pointer hover:bg-accent/30 transition"
        >
          <Upload className="h-10 w-10 text-muted-foreground mb-4" />
          <p className="text-lg font-medium">
            {file ? file.name : "Drop an audio file here"}
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            {file
              ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
              : "Supports WAV, MP3, M4A ; Up to 60 minutes"}
          </p>
          <Button
            variant="outline"
            className="mt-6"
            onClick={(e: React.MouseEvent) => {
              e.stopPropagation();
              handleFileSelect();
            }}
          >
            Browse files
          </Button>
        </div>
      </Card>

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
