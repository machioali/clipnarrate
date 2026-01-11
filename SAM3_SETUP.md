# SAM 3 Integration Setup Guide

Meta's Segment Anything Model (SAM) has been integrated into the **Heavy pipeline only** to provide intelligent video reframing and subject tracking for vertical format optimization.

## What SAM 3 Does

- **Detects and tracks main subjects** (people, faces, objects) in video clips
- **Generates smooth crop/zoom paths** for 9:16 vertical format
- **Keeps subjects centered** and properly framed throughout the clip
- **Eliminates manual reframing** - fully automatic subject tracking

## Architecture

```
Heavy Pipeline Flow:
preprocess → transcribe → classify → hooks → motion → emotion → detect-clips 
  → [SAM 3 reframe] → generate-clips → done
```

SAM 3 runs **after clips are selected** but **before rendering**, so it only processes the final chosen clips (not the entire video).

## Setup Instructions

### 1. Install Python Service

```bash
cd sam3_service

# Create virtual environment (recommended)
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Download SAM 2 Model Checkpoint

```bash
# Create checkpoints directory
mkdir checkpoints

# Download one of these (choose based on your hardware):

# Option 1: Large model (best quality, requires GPU)
wget https://dl.fbaipublicfiles.com/segment_anything_2/072824/sam2_hiera_large.pt -O checkpoints/sam2_hiera_large.pt

# Option 2: Base+ model (balanced, works on CPU)
wget https://dl.fbaipublicfiles.com/segment_anything_2/072824/sam2_hiera_base_plus.pt -O checkpoints/sam2_hiera_base_plus.pt

# Option 3: Small model (fastest, CPU-friendly)
wget https://dl.fbaipublicfiles.com/segment_anything_2/072824/sam2_hiera_small.pt -O checkpoints/sam2_hiera_small.pt
```

### 3. Start SAM Service

```bash
cd sam3_service

# Set checkpoint path (optional, defaults to large)
export SAM_CHECKPOINT=./checkpoints/sam2_hiera_large.pt

# Start service
python main.py
```

The service will start on `http://localhost:8001`

### 4. Enable in ClipNarrate

Edit `.env.local`:

```bash
# Enable SAM 3 reframing (Heavy mode only)
ENABLE_SAM3_REFRAME=1
SAM_SERVICE_URL=http://localhost:8001
```

### 5. Restart Next.js

```bash
npm run dev
```

## Testing

1. Create a new project with **Heavy mode** (Premium button)
2. Upload a video with a clear subject (person, face, object)
3. Wait for pipeline to complete
4. Check logs for `[sam3-reframe]` messages
5. Generated clips will be automatically reframed to keep subject centered

## Performance Notes

- **GPU recommended** for real-time processing
- **CPU mode** works but is slower (5-10x)
- SAM only runs on **final selected clips** (typically 1-3 clips)
- Processing time: ~2-5 seconds per clip on GPU, ~10-30 seconds on CPU

## Troubleshooting

### SAM service not starting
- Check Python version (3.8+ required)
- Ensure PyTorch is installed correctly
- Verify checkpoint file exists and is valid

### "SAM service unavailable" in logs
- Ensure SAM service is running on port 8001
- Check `SAM_SERVICE_URL` in `.env.local`
- Test health endpoint: `curl http://localhost:8001/health`

### Poor crop quality
- Try a different model checkpoint (large > base+ > small)
- Adjust `sample_fps` in `sam3Client.ts` (higher = more keyframes, smoother)
- Increase `smooth_window` for more temporal smoothing

## Disabling SAM 3

Set in `.env.local`:
```bash
ENABLE_SAM3_REFRAME=0
```

Pipeline will skip SAM 3 step and use standard cropping.

## Technical Details

- **Model**: SAM 2 (Segment Anything Model 2)
- **Framework**: PyTorch + FastAPI
- **Integration**: HTTP API called from Node.js
- **Data flow**: 
  1. Node.js sends clip timestamps to SAM service
  2. SAM service extracts frames, detects subject, generates crop track
  3. Crop track stored in Firestore (`sam3CropData`)
  4. ffmpeg applies crops during rendering

## Future Enhancements

- [ ] Support for multiple subjects (track most prominent)
- [ ] Custom aspect ratios (1:1, 4:5, etc.)
- [ ] Face detection priority mode
- [ ] Batch processing optimization
- [ ] GPU memory optimization for longer clips
