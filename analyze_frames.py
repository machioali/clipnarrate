import sys
import json
import os
import tempfile
from pathlib import Path

# Try to import moviepy components
try:
    from moviepy.editor import VideoFileClip
except ImportError:
    print("Error: moviepy not found. Please install it using: pip install moviepy", file=sys.stderr)
    sys.exit(1)

# Try to import OpenCV
try:
    import cv2
except ImportError:
    print("Error: opencv-python not found. Please install it using: pip install opencv-python", file=sys.stderr)
    sys.exit(1)

def main():
    if len(sys.argv) < 2:
        print("Usage: python analyze_frames.py <video_path>", file=sys.stderr)
        sys.exit(1)

    video_path_str = sys.argv[1]
    video_path = Path(video_path_str)

    if not video_path.exists():
        print(f"File not found: {video_path_str}", file=sys.stderr)
        sys.exit(1)

    temp_dir = None
    extracted_frame_paths = []

    try:
        clip = VideoFileClip(video_path_str)
        duration = clip.duration

        # Extract frames at 0%, 25%, 50%, 75%, 100% of duration
        frame_timestamps = [0, duration * 0.25, duration * 0.5, duration * 0.75, duration - 0.1] # -0.1 to avoid exact end
        
        # Create a temporary directory for frames
        temp_dir = tempfile.mkdtemp()

        for i, t in enumerate(frame_timestamps):
            try:
                # Ensure timestamp is within clip bounds
                if t < 0: t = 0
                if t >= duration: t = duration - 0.1 # Adjust if it hits exactly duration

                frame = clip.get_frame(t) # This returns a numpy array (OpenCV format)
                
                frame_filename = f"frame_{i:02d}.png"
                frame_path = Path(temp_dir) / frame_filename
                
                # Save frame using OpenCV
                cv2.imwrite(str(frame_path), cv2.cvtColor(frame, cv2.COLOR_RGB2BGR))
                extracted_frame_paths.append(str(frame_path))
            except Exception as e:
                print(f"Error extracting frame at {t}s: {e}", file=sys.stderr)
                # Continue trying other frames
        
        print(json.dumps({"frame_paths": extracted_frame_paths}, ensure_ascii=False))

    except Exception as e:
        print(f"Error processing video: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if 'clip' in locals() and clip is not None:
            clip.close() # Close the video clip to release resources
        # The temporary directory and its contents will be cleaned up by the calling process (Node.js)
        # after these paths are returned and processed.
        # Alternatively, for robustness, clean up here if script exits unexpectedly
        # but for normal flow, cleanup is often external.
        # For this setup, we'll let the Node.js process handle the temp dir cleanup.

if __name__ == "__main__":
    main()
