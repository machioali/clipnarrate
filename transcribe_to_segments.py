import sys
import json
import os
from pathlib import Path
import subprocess
import tempfile

# Force UTF-8 output on Windows to avoid UnicodeEncodeError
if sys.platform == "win32":
    sys.stdout.reconfigure(encoding="utf-8")

import whisper

# Ensure ffmpeg.exe in the project root is discoverable on Windows
project_root = Path(__file__).parent
ffmpeg_exe = project_root / "ffmpeg.exe"
if ffmpeg_exe.exists():
    os.environ["PATH"] = f"{project_root};{os.environ.get('PATH', '')}"


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python transcribe_to_segments.py <video_path>", file=sys.stderr)
        sys.exit(1)

    video_path = Path(sys.argv[1])
    if not video_path.exists():
        print(f"File not found: {video_path}", file=sys.stderr)
        sys.exit(1)

    max_seconds = None
    if len(sys.argv) >= 3:
        try:
            max_seconds = float(sys.argv[2])
            if max_seconds <= 0:
                max_seconds = None
        except Exception:
            max_seconds = None

    start_seconds = None
    duration_seconds = None
    if len(sys.argv) >= 5:
        try:
            start_seconds = float(sys.argv[3])
            duration_seconds = float(sys.argv[4])
            if start_seconds < 0:
                start_seconds = None
            if duration_seconds is None or duration_seconds <= 0:
                duration_seconds = None
        except Exception:
            start_seconds = None
            duration_seconds = None

    # Load a reasonably small model for development; you can change to "small", "medium", etc.
    # Smaller models are faster but slightly less accurate.
    # For development, use "base" to reduce latency; switch to "small" or "medium" for higher accuracy.
    model_name = os.environ.get("WHISPER_MODEL", "base")
    language_override = os.environ.get("WHISPER_LANGUAGE")
    if language_override:
        language_override = language_override.strip() or None
    print(f"[Whisper] Loading model: {model_name}", file=sys.stderr)
    model = whisper.load_model(model_name)
    print(f"[Whisper] Model loaded. Starting transcription...", file=sys.stderr)

    # Segment-level timestamps are enough for Phase 1.
    transcription_path = video_path
    tmp_file = None
    if max_seconds is not None or (start_seconds is not None and duration_seconds is not None):
        try:
            fd, tmp_name = tempfile.mkstemp(suffix=video_path.suffix)
            os.close(fd)
            tmp_file = Path(tmp_name)
            ffmpeg_bin = str(ffmpeg_exe) if ffmpeg_exe.exists() else "ffmpeg"

            cmd = [
                ffmpeg_bin,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
            ]
            if start_seconds is not None and duration_seconds is not None:
                cmd.extend(["-ss", str(start_seconds)])
            cmd.extend(["-i", str(video_path)])
            if start_seconds is not None and duration_seconds is not None:
                cmd.extend(["-t", str(duration_seconds)])
            elif max_seconds is not None:
                cmd.extend(["-t", str(max_seconds)])
            cmd.extend(["-c", "copy", str(tmp_file)])

            subprocess.run(
                cmd,
                check=True,
            )
            transcription_path = tmp_file
        except Exception as e:
            print(f"[Whisper] Failed to trim video, falling back to full: {e}", file=sys.stderr)
            transcription_path = video_path

    transcribe_kwargs = {
        "word_timestamps": True,
        "fp16": False,
    }
    if language_override and language_override.lower() != "auto":
        transcribe_kwargs["language"] = language_override

    result = model.transcribe(str(transcription_path), **transcribe_kwargs)

    segments = []
    for seg in result.get("segments", []):
        seg_start = float(seg["start"])
        seg_end = float(seg["end"])

        if max_seconds is not None and seg_start > max_seconds:
            continue

        if max_seconds is not None and seg_end > max_seconds:
            seg_end = max_seconds

        offset = start_seconds if start_seconds is not None else 0.0

        word_items = []
        for w in seg.get("words", []) or []:
            try:
                w_start = float(w.get("start"))
                w_end = float(w.get("end"))
                w_text = str(w.get("word") or "").strip()
            except Exception:
                continue

            if not w_text:
                continue

            if max_seconds is not None and w_start > max_seconds:
                continue
            if max_seconds is not None and w_end > max_seconds:
                w_end = max_seconds

            # Apply chunk offset if we trimmed with -ss
            word_items.append(
                {
                    "startSec": w_start + offset,
                    "endSec": w_end + offset,
                    "text": w_text,
                }
            )

        segments.append(
            {
                "startSec": seg_start + offset,
                "endSec": seg_end + offset,
                "text": seg["text"].strip(),
                "words": word_items,
            }
        )

    if tmp_file is not None:
        try:
            tmp_file.unlink(missing_ok=True)
        except Exception:
            pass

    print(json.dumps(segments, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

