import io
import time
from pathlib import Path
from datetime import datetime

import pandas as pd
import soundfile as sf
from datasets import load_dataset, Audio
from faster_whisper import WhisperModel
from whisper_normalizer.english import EnglishTextNormalizer
from jiwer import wer
from tqdm import tqdm
normalizer = EnglishTextNormalizer()

# ---- Config ----
MODELS_TO_TEST = ["small", "large-v3", "large-v3-turbo"]
NUM_CLIPS = 50               # increase once you trust the script
MIN_CLIP_SECONDS = 5.0       # skip very short clips (Whisper hallucination risk)
MIN_REFERENCE_WORDS = 5
LANGUAGE = "en"
BEAM_SIZE = 5                # higher = better but slower
COMPUTE_TYPE = "int8"        # best for CPU
OUTPUT_DIR = Path(__file__).parent / "results"
OUTPUT_DIR.mkdir(exist_ok=True)


def load_audio_from_row(row):
    """Decode audio bytes from an AMI row using soundfile."""
    audio_info = row["audio"]
    if audio_info.get("bytes"):
        data, sr = sf.read(io.BytesIO(audio_info["bytes"]), dtype="float32")
    else:
        data, sr = sf.read(audio_info["path"], dtype="float32")
    return data, sr


def collect_clips(num_clips, min_seconds):
    """Stream the AMI test split, keeping clips above the minimum length."""
    ds = load_dataset("edinburghcstr/ami", "ihm", split="test", streaming=True)
    ds = ds.cast_column("audio", Audio(decode=False))

    clips = []
    for row in ds:
        audio_data, sample_rate = load_audio_from_row(row)
        duration = len(audio_data) / sample_rate
        if duration < min_seconds:
            continue
        if len(row["text"].split()) < MIN_REFERENCE_WORDS:
            continue
        clips.append({
            "audio": audio_data,
            "sample_rate": sample_rate,
            "duration_s": duration,
            "reference": row["text"].strip(),
            "meeting_id": row.get("meeting_id", ""),
            "segment_id": row.get("segment_id", ""),
        })
        if len(clips) >= num_clips:
            break
    return clips


def benchmark_model(model_name, clips):
    """Run one model over all clips and collect per-clip metrics."""
    print(f"\nLoading model: {model_name}")
    model = WhisperModel(model_name, device="cpu", compute_type=COMPUTE_TYPE)

    results = []
    for clip in tqdm(clips, desc=f"Transcribing with {model_name}"):
        start = time.perf_counter()
        segments, _ = model.transcribe(
            clip["audio"],
            language=LANGUAGE,
            beam_size=BEAM_SIZE,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
        )
        hypothesis = " ".join(s.text for s in segments).strip()
        elapsed = time.perf_counter() - start

        ref_norm = normalizer(clip["reference"])
        hyp_norm = normalizer(hypothesis)
        clip_wer = wer(ref_norm, hyp_norm) if ref_norm.strip() else 0.0
        rtf = elapsed / clip["duration_s"]   # real-time factor
        results.append({
            "model": model_name,
            "duration_s": clip["duration_s"],
            "processing_s": elapsed,
            "rtf": rtf,
            "wer": clip_wer,
            "reference": clip["reference"],
            "hypothesis": hypothesis,
        })
    return results


def main():
    print(f"Collecting {NUM_CLIPS} clips >= {MIN_CLIP_SECONDS}s from AMI test...")
    clips = collect_clips(NUM_CLIPS, MIN_CLIP_SECONDS)
    print(f"Collected {len(clips)} clips, total audio: "
          f"{sum(c['duration_s'] for c in clips):.1f} seconds")

    all_results = []
    for model_name in MODELS_TO_TEST:
        results = benchmark_model(model_name, clips)
        all_results.extend(results)

    df = pd.DataFrame(all_results)

    # Aggregate per model
    summary = df.groupby("model").agg(
        clips=("wer", "count"),
        mean_wer=("wer", "mean"),
        median_wer=("wer", "median"),
        mean_rtf=("rtf", "mean"),
        total_processing_s=("processing_s", "sum"),
        total_audio_s=("duration_s", "sum"),
    ).round(3)

    print("\n=== Summary ===")
    print(summary)

    # Save per-clip and summary CSVs
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    per_clip_path = OUTPUT_DIR / f"wer_per_clip_{timestamp}.csv"
    summary_path = OUTPUT_DIR / f"wer_summary_{timestamp}.csv"
    df.to_csv(per_clip_path, index=False)
    summary.to_csv(summary_path)
    print(f"\nSaved per-clip results: {per_clip_path}")
    print(f"Saved summary:          {summary_path}")


if __name__ == "__main__":
    main()