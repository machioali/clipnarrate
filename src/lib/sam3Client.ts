/**
 * SAM 3 Client - Node.js wrapper for SAM 3 video reframing service
 */

export interface CropKeyframe {
  frame_idx: number
  time_sec: number
  x: number
  y: number
  width: number
  height: number
  confidence: number
}

export interface ReframeRequest {
  video_path: string
  start_sec: number
  end_sec: number
  target_aspect?: string
  sample_fps?: number
  smooth_window?: number
}

export interface ReframeResponse {
  success: boolean
  crop_track: CropKeyframe[]
  video_width: number
  video_height: number
  total_frames: number
  message?: string
}

const SAM_SERVICE_URL = process.env.SAM_SERVICE_URL || 'http://localhost:8001'

/**
 * Call SAM 3 service to generate smart crop track for video segment
 */
export async function generateCropTrack(
  videoPath: string,
  startSec: number,
  endSec: number,
  options: {
    targetAspect?: string
    sampleFps?: number
    smoothWindow?: number
  } = {}
): Promise<ReframeResponse> {
  const request: ReframeRequest = {
    video_path: videoPath,
    start_sec: startSec,
    end_sec: endSec,
    target_aspect: options.targetAspect || '9:16',
    sample_fps: options.sampleFps || 2.0,
    smooth_window: options.smoothWindow || 5,
  }

  try {
    const response = await fetch(`${SAM_SERVICE_URL}/reframe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`SAM service error (${response.status}): ${errorText}`)
    }

    const result = (await response.json()) as ReframeResponse
    return result
  } catch (error) {
    console.error('[sam3Client] Error calling SAM service:', error)
    throw error
  }
}

/**
 * Check if SAM service is available
 */
export async function checkSamServiceHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${SAM_SERVICE_URL}/health`, {
      method: 'GET',
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * Convert crop track to ffmpeg crop filter string
 * Generates a zoompan-style filter for smooth subject tracking
 */
export function cropTrackToFfmpegFilter(
  cropTrack: CropKeyframe[],
  videoDuration: number,
  videoFps: number = 30
): string {
  if (cropTrack.length === 0) {
    return ''
  }

  // If only one keyframe, use static crop
  if (cropTrack.length === 1) {
    const kf = cropTrack[0]
    return `crop=${kf.width}:${kf.height}:${kf.x}:${kf.y}`
  }

  // Build zoompan filter with interpolation
  // Format: zoompan=z='interpolation':x='interpolation':y='interpolation':d=1:s=WxH:fps=FPS
  
  const totalFrames = Math.ceil(videoDuration * videoFps)
  
  // Create time-based interpolation expressions
  const xExpr = buildInterpolationExpr(cropTrack, 'x', totalFrames)
  const yExpr = buildInterpolationExpr(cropTrack, 'y', totalFrames)
  const wExpr = buildInterpolationExpr(cropTrack, 'width', totalFrames)
  const hExpr = buildInterpolationExpr(cropTrack, 'height', totalFrames)
  
  // Use crop filter with expressions (simpler than zoompan for this use case)
  return `crop=w='${wExpr}':h='${hExpr}':x='${xExpr}':y='${yExpr}'`
}

/**
 * Build linear interpolation expression for ffmpeg
 */
function buildInterpolationExpr(
  cropTrack: CropKeyframe[],
  field: 'x' | 'y' | 'width' | 'height',
  totalFrames: number
): string {
  // For simplicity, use piecewise linear interpolation
  // Format: if(lt(n,F1),V1,if(lt(n,F2),lerp(V1,V2,(n-F1)/(F2-F1)),V2))
  
  if (cropTrack.length === 1) {
    return String(cropTrack[0][field])
  }

  // Build nested if-then-else chain
  let expr = String(cropTrack[cropTrack.length - 1][field]) // fallback to last value
  
  for (let i = cropTrack.length - 2; i >= 0; i--) {
    const curr = cropTrack[i]
    const next = cropTrack[i + 1]
    const currFrame = curr.frame_idx
    const nextFrame = next.frame_idx
    const currVal = curr[field]
    const nextVal = next[field]
    
    // Linear interpolation between keyframes
    const lerpExpr = `(${currVal}+(${nextVal}-${currVal})*(n-${currFrame})/(${nextFrame}-${currFrame}))`
    expr = `if(lt(n,${nextFrame}),${lerpExpr},${expr})`
  }
  
  // Before first keyframe, use first value
  expr = `if(lt(n,${cropTrack[0].frame_idx}),${cropTrack[0][field]},${expr})`
  
  return expr
}

/**
 * Simplified crop track to static crop (uses average position)
 * Useful as fallback when dynamic cropping is too complex
 */
export function cropTrackToStaticCrop(cropTrack: CropKeyframe[]): {
  x: number
  y: number
  width: number
  height: number
} {
  if (cropTrack.length === 0) {
    throw new Error('Empty crop track')
  }

  // Use median values to avoid outliers
  const sortedX = cropTrack.map((kf) => kf.x).sort((a, b) => a - b)
  const sortedY = cropTrack.map((kf) => kf.y).sort((a, b) => a - b)
  const sortedW = cropTrack.map((kf) => kf.width).sort((a, b) => a - b)
  const sortedH = cropTrack.map((kf) => kf.height).sort((a, b) => a - b)

  const mid = Math.floor(cropTrack.length / 2)

  return {
    x: Math.round(sortedX[mid]),
    y: Math.round(sortedY[mid]),
    width: Math.round(sortedW[mid]),
    height: Math.round(sortedH[mid]),
  }
}
