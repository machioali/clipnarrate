# Ultra Fast Mode - Architecture Design

## 🎯 Vision

**Ultra Fast Mode** is a single-step, Nova-powered pipeline that produces high-quality clips in **15-30 seconds** using only Nova 2 Lite's multi-modal video understanding. It's the perfect middle ground between Fast and Heavy.

---

## 📊 Mode Comparison

| Feature | **Fast** | **Ultra Fast** ✨ | **Heavy** |
|---------|----------|-------------------|-----------|
| **Speed** | 30-45s | **15-30s** 🚀 | 90-120s |
| **Cost** | Low | **Low-Medium** | High |
| **Accuracy** | Medium | **Medium-High** | Very High |
| **Steps** | 4-5 steps | **1-2 steps** | 8+ steps |
| **Complexity** | Simple | **Simplest** | Complex |
| **API Calls** | Multiple | **Single Nova call** | Many |
| **Best For** | Quick previews | **Batch processing, social media** | Premium quality |

---

## 🏗️ Architecture

### Pipeline Flow

```
┌─────────────────────────────────────────────────────────────┐
│                        ULTRA FAST MODE                       │
└─────────────────────────────────────────────────────────────┘

Input: Video URL
    ↓
┌─────────────────────────────────────────────────────────────┐
│ Step 1: Preprocess Video (required for all modes)           │
│ - Download video                                             │
│ - Extract basic metadata (duration, resolution, fps)         │
│ - Generate playback URL                                      │
└─────────────────────────────────────────────────────────────┘
    ↓
┌─────────────────────────────────────────────────────────────┐
│ Step 2: Nova Ultra Fast Analysis (SINGLE STEP)              │
│                                                              │
│ Input: Video file + User prompt                             │
│                                                              │
│ Nova 2 Lite analyzes:                                        │
│ ✓ Scene changes & transitions                               │
│ ✓ Motion intensity & camera movement                        │
│ ✓ Emotional moments (excitement, tension, payoff)           │
│ ✓ Visual hooks (text, faces, actions)                       │
│ ✓ Audio cues (music drops, speech patterns)                 │
│ ✓ Narrative structure (setup → climax → resolution)         │
│                                                              │
│ Output: Structured JSON with:                               │
│ {                                                            │
│   clips: [                                                   │
│     {                                                        │
│       startSec: 12.5,                                        │
│       endSec: 28.3,                                          │
│       hookStrength: 85,                                      │
│       emotionIntensity: 72,                                  │
│       motionScore: 68,                                       │
│       sceneChanges: [15.2, 22.1],                            │
│       reasoning: "High-energy moment with visual hook...",   │
│       clipType: "action_peak",                               │
│       confidence: 0.88                                       │
│     }                                                        │
│   ],                                                         │
│   metadata: {                                                │
│     totalScenes: 12,                                         │
│     avgMotion: 45,                                           │
│     emotionalPeaks: [12.5, 45.2, 78.9],                      │
│     contentType: "gaming"                                    │
│   }                                                          │
│ }                                                            │
└─────────────────────────────────────────────────────────────┘
    ↓
┌─────────────────────────────────────────────────────────────┐
│ Step 3: Rank & Filter Clips                                 │
│ - Sort by composite score (hook + emotion + motion)          │
│ - Filter: keep top N clips (default: 5)                     │
│ - Ensure minimum duration (15s) and maximum (60s)           │
│ - Deduplicate overlapping clips                             │
└─────────────────────────────────────────────────────────────┘
    ↓
Output: 3-5 high-quality clips ready for rendering
```

---

## 🆚 vs Fast Mode

### Fast Mode Pipeline (4-5 steps, 30-45s)

```
1. preprocess-video (10s)
2. transcribe-partial (15s) - first 90 seconds only
3. detect-early-hooks (5s) - optional
4. nova-motion-detection (5s) - optional
5. detect-clips (5s) - combine signals
───────────────────────────────
Total: 30-45s, 4-5 API calls
```

### Ultra Fast Mode Pipeline (2 steps, 15-30s)

```
1. preprocess-video (10s)
2. nova-ultra-fast-clips (5-20s) - SINGLE CALL
───────────────────────────────
Total: 15-30s, 1 API call
```

**Why Ultra Fast is Better**:
- ✅ **50% faster** (single Nova call vs multiple steps)
- ✅ **Simpler** (no transcription, no multi-step orchestration)
- ✅ **Better quality** (Nova sees full video, not just 90s)
- ✅ **More parallelizable** (one API call = easy to batch)
- ✅ **Lower latency** (no step-to-step delays)

---

## 🆚 vs Heavy Mode

### Heavy Mode Pipeline (8+ steps, 90-120s)

```
1. preprocess-video (10s)
2. transcribe (30s) - full video
3. classify-content (2s)
4. detect-early-hooks (5s) - if not skipped
5. nova-motion-detection (10s) - if not skipped
6. nova-emotion-detection (15s) - if not skipped
7. detect-clips-enhanced (20s) - advanced scoring
8. extract-clip-metadata (5s)
───────────────────────────────
Total: 90-120s, 8+ API calls
```

### Ultra Fast Mode Pipeline (2 steps, 15-30s)

```
1. preprocess-video (10s)
2. nova-ultra-fast-clips (5-20s)
───────────────────────────────
Total: 15-30s, 1 API call
```

**Why Heavy is Still Better for Premium**:
- ✅ **Full transcription** (exact words, timestamps)
- ✅ **Content classification** (skip irrelevant steps)
- ✅ **Tiered scoring** (A/B/C/D quality tiers)
- ✅ **Advanced boundary detection** (beat-aligned for music)
- ✅ **Detailed metadata** (clip type, expectation, context flags)

**When to Use Ultra Fast Instead**:
- ⚡ Batch processing (10+ videos)
- ⚡ Social media quick clips
- ⚡ Testing new content
- ⚡ Budget-conscious projects

---

## 🧠 Nova Prompt Design

### System Prompt

```
You are an expert video editor analyzing a video to find the best clips for social media.

Your task:
1. Watch the entire video carefully
2. Identify 3-5 high-quality clip candidates (15-60 seconds each)
3. For each clip, analyze:
   - Hook strength (0-100): How attention-grabbing is the opening?
   - Emotional intensity (0-100): How engaging is the content?
   - Motion score (0-100): How dynamic is the visual action?
   - Scene changes: Timestamps of visual transitions
   - Clip type: action_peak, emotional_moment, hook_driven, narrative_arc
   - Reasoning: Why this clip works

Focus on:
- Strong openings (visual hooks, text, faces, action)
- Emotional peaks (excitement, tension, surprise, payoff)
- High motion/energy moments
- Natural narrative arcs (setup → climax → resolution)
- Viral potential for social media

Avoid:
- Slow/boring segments
- Mid-sentence cuts (unless music/action-driven)
- Clips without clear hook or payoff
- Overlapping clips (deduplicate)

Output strict JSON format:
{
  "clips": [
    {
      "startSec": 12.5,
      "endSec": 28.3,
      "hookStrength": 85,
      "emotionIntensity": 72,
      "motionScore": 68,
      "sceneChanges": [15.2, 22.1],
      "reasoning": "High-energy gaming moment with visual hook (player name on screen) and emotional payoff (victory). Strong motion and scene transitions.",
      "clipType": "action_peak",
      "confidence": 0.88
    }
  ],
  "metadata": {
    "totalScenes": 12,
    "avgMotion": 45,
    "emotionalPeaks": [12.5, 45.2, 78.9],
    "contentType": "gaming"
  }
}
```

### User Prompt Template

```
Analyze this video and find the best clips for: {userPrompt}

Video duration: {durationSec}s
Target clip count: 3-5
Clip duration: 15-60 seconds

Focus on moments that match the user's request while maintaining high hook strength and emotional engagement.
```

---

## 💾 Data Model

### Project Fields (Ultra Fast Mode)

```typescript
{
  mode: 'ultra_fast',
  status: 'ultra_fast_analyzing' | 'clips_detected' | 'completed',
  
  // Ultra Fast specific
  novaUltraFastAnalysis: {
    clips: Array<{
      startSec: number
      endSec: number
      hookStrength: number
      emotionIntensity: number
      motionScore: number
      sceneChanges: number[]
      reasoning: string
      clipType: 'action_peak' | 'emotional_moment' | 'hook_driven' | 'narrative_arc'
      confidence: number
    }>,
    metadata: {
      totalScenes: number
      avgMotion: number
      emotionalPeaks: number[]
      contentType: string
    },
    processingTimeMs: number
  },
  
  // Standard fields
  structuredClips: Array<SuggestedClip>, // converted from Nova output
  videoMetadata: { ... },
  playbackUrl: string
}
```

---

## 🔧 Implementation Plan

### Phase 1: Core Pipeline (30 min)

**Files to Create**:
1. `src/app/api/nova-ultra-fast-clips/route.ts`
   - Single endpoint that calls Nova 2 Lite
   - Parses JSON response
   - Converts to `structuredClips` format

**Files to Modify**:
1. `src/app/api/run-pipeline/route.ts`
   - Add `ultra_fast` mode
   - Simplified flow: preprocess → nova-ultra-fast-clips → done

2. `src/types/index.ts`
   - Add `'ultra_fast'` to `PipelineMode` type
   - Add `NovaUltraFastAnalysis` interface

### Phase 2: UI Integration (15 min)

**Files to Modify**:
1. `src/app/page.tsx`
   - Add "Ultra Fast" mode selector
   - Update mode descriptions

2. `src/app/editor/[projectId]/page.tsx`
   - Display Ultra Fast analysis metadata
   - Show Nova reasoning for each clip

### Phase 3: Testing & Optimization (15 min)

**Test Cases**:
1. Gaming video (high motion, action peaks)
2. Podcast (low motion, emotional moments)
3. Music video (beat-driven, visual hooks)
4. Tutorial (narrative arcs, clear segments)

**Performance Targets**:
- Total time: 15-30s (vs 30-45s Fast, 90-120s Heavy)
- Clip quality: 70-85% (vs 60-70% Fast, 85-95% Heavy)
- Cost: $0.02-0.05 per video (Nova 2 Lite pricing)

---

## 📈 Success Metrics

### Performance

| Metric | Target | Measurement |
|--------|--------|-------------|
| **Total processing time** | 15-30s | From upload to clips ready |
| **Nova API latency** | 5-20s | Single API call duration |
| **Clip detection rate** | 3-5 clips | Per video |
| **Clip quality score** | 70-85 | Average hook + emotion + motion |

### Quality

| Metric | Target | Measurement |
|--------|--------|-------------|
| **Hook strength** | 70+ | Nova-scored opening quality |
| **Emotional intensity** | 60+ | Nova-scored engagement |
| **Motion score** | 50+ | Nova-scored visual dynamics |
| **Confidence** | 0.75+ | Nova's certainty in clip selection |

### Cost

| Metric | Target | Calculation |
|--------|--------|-------------|
| **Cost per video** | $0.02-0.05 | Nova 2 Lite API pricing |
| **Cost vs Fast** | Similar | Both use minimal processing |
| **Cost vs Heavy** | 50-70% cheaper | No transcription, fewer steps |

---

## 🚀 Rollout Strategy

### Week 1: Internal Testing
- Implement core pipeline
- Test with 50 diverse videos
- Measure performance vs Fast/Heavy
- Tune Nova prompt for quality

### Week 2: Beta Release
- Add to UI as "Ultra Fast (Beta)"
- Limit to 100 users
- Collect feedback on clip quality
- Monitor Nova API costs

### Week 3: Full Release
- Remove beta label
- Set as default for new users
- Add analytics tracking
- Create marketing materials

---

## 🎯 Use Cases

### Perfect For Ultra Fast

✅ **Batch Processing**
- Process 10+ videos simultaneously
- Each video: 15-30s
- Total: 2-5 minutes for 10 videos (vs 5-10 min Fast, 15-20 min Heavy)

✅ **Social Media Quick Clips**
- TikTok, Instagram Reels, YouTube Shorts
- Speed > absolute precision
- Good enough quality for viral potential

✅ **Content Testing**
- Try multiple videos before committing to Heavy
- Quick quality check
- Low cost exploration

✅ **Budget-Conscious Projects**
- Minimize API costs
- Still get decent clip quality
- Scale to hundreds of videos

### Still Use Heavy For

⚠️ **Premium Quality**
- Brand campaigns
- Sponsored content
- Professional editing

⚠️ **Transcript-Dependent**
- Podcasts needing exact quotes
- Tutorials with specific keywords
- Interview clips with dialogue

⚠️ **Music Videos**
- Beat-aligned boundaries
- Lyric-aware cutting
- Genre-specific optimization

---

## 🔮 Future Enhancements

### Phase 2 (After Launch)

1. **Hybrid Mode**
   - Ultra Fast for initial clips
   - Heavy for refinement
   - Best of both worlds

2. **Batch API**
   - Process 10 videos in parallel
   - Single Nova call for multiple videos
   - Even faster for bulk processing

3. **Smart Mode Selection**
   - Auto-detect best mode per video
   - Gaming → Ultra Fast
   - Podcast → Heavy
   - Music → Heavy

4. **Nova Prompt Tuning**
   - A/B test different prompts
   - Optimize for clip quality
   - Genre-specific prompts

---

## ✅ Implementation Checklist

### Backend (30 min)
- [ ] Create `nova-ultra-fast-clips` API endpoint
- [ ] Add Ultra Fast flow to `run-pipeline`
- [ ] Update TypeScript types
- [ ] Add error handling and fallbacks

### Frontend (15 min)
- [ ] Add "Ultra Fast" mode selector
- [ ] Update mode descriptions
- [ ] Display Nova reasoning in editor
- [ ] Add Ultra Fast badge/indicator

### Testing (15 min)
- [ ] Test with gaming video
- [ ] Test with podcast
- [ ] Test with music video
- [ ] Measure performance vs Fast/Heavy

### Documentation (10 min)
- [ ] Update README with Ultra Fast mode
- [ ] Add usage examples
- [ ] Document API endpoint
- [ ] Create comparison table

---

## 📊 Expected Results

### Performance

```
Fast Mode:     ████████░░ 30-45s
Ultra Fast:    ████░░░░░░ 15-30s ⚡ 50% FASTER
Heavy Mode:    ████████████████████ 90-120s
```

### Quality

```
Fast Mode:     ███████░░░ 60-70%
Ultra Fast:    ████████░░ 70-85% ⚡ BETTER
Heavy Mode:    █████████░ 85-95%
```

### Cost

```
Fast Mode:     $0.02-0.03
Ultra Fast:    $0.02-0.05 ⚡ SIMILAR
Heavy Mode:    $0.10-0.15
```

---

**Status**: 📐 DESIGN COMPLETE  
**Next**: Implementation  
**Time Estimate**: 60-70 minutes  
**Impact**: 50% faster than Fast, 75% cheaper than Heavy  

🚀 **Ready to build the fastest clip generator on the market!** 🚀
