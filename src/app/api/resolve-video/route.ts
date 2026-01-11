import { NextRequest, NextResponse } from 'next/server'

// Response types for the video resolver
export type ResolveVideoSuccess = {
  success: true
  type: 'video-file'
  format: 'mp4' | 'webm'
  source: 'tiktok' | 'youtube' | 'unknown'
  playbackUrl: string
  durationSeconds?: number | null
  thumbnailUrl?: string | null
}

export type ResolveVideoError = {
  success: false
  errorCode: 'UNSUPPORTED_URL' | 'RESOLUTION_FAILED' | 'BAD_REQUEST'
  message: string
}

export type ResolveVideoResponse = ResolveVideoSuccess | ResolveVideoError

export async function POST(req: NextRequest) {
  let url: string | undefined

  try {
    const body = await req.json()
    url = body?.url
  } catch {
    // handled below
  }

  if (!url || typeof url !== 'string') {
    const res: ResolveVideoResponse = {
      success: false,
      errorCode: 'BAD_REQUEST',
      message: 'Missing "url" field in request body.',
    }
    return NextResponse.json(res, { status: 400 })
  }

  const isTikTok =
    url.includes('tiktok.com') ||
    url.includes('vm.tiktok.com') ||
    url.includes('www.tiktok.com')

  const isYouTube =
    url.includes('youtube.com') ||
    url.includes('youtu.be') ||
    url.includes('www.youtube.com')

  if (isYouTube) {
    const res: ResolveVideoResponse = {
      success: false,
      errorCode: 'UNSUPPORTED_URL',
      message:
        'YouTube links are not supported yet. Please upload the video file, or provide a direct MP4 URL. (Support for YouTube downloading requires a dedicated extractor like yt-dlp.)',
    }
    return NextResponse.json(res, { status: 400 })
  }

  if (!isTikTok) {
    const res: ResolveVideoResponse = {
      success: false,
      errorCode: 'UNSUPPORTED_URL',
      message: 'Only TikTok URLs are supported in this endpoint for now.',
    }
    return NextResponse.json(res, { status: 400 })
  }

  try {
    const playbackUrl = await resolveTikTokToMp4(url)

    if (!playbackUrl) {
      const res: ResolveVideoResponse = {
        success: false,
        errorCode: 'RESOLUTION_FAILED',
        // More explicit, so users understand when they are offline / Apify is unreachable.
        message: 'Could not resolve TikTok video (external resolver unavailable or offline).',
      }
      // 503 = Service Unavailable, better reflects that the dependency (Apify/internet) is down.
      return NextResponse.json(res, { status: 503 })
    }

    const res: ResolveVideoResponse = {
      success: true,
      type: 'video-file',
      format: 'mp4',
      source: 'tiktok',
      playbackUrl,
      durationSeconds: null,
      thumbnailUrl: null,
    }
    return NextResponse.json(res, { status: 200 })
  } catch (err) {
    console.error('resolve-video error', err)
    const res: ResolveVideoResponse = {
      success: false,
      errorCode: 'RESOLUTION_FAILED',
      message: 'Something went wrong while resolving the video.',
    }
    return NextResponse.json(res, { status: 500 })
  }
}

// Resolve TikTok -> MP4 directly via Apify actor, no Firebase needed.
// Uses server-side env vars:
//   APIFY_TOKEN     - your Apify API token
//   APIFY_ACTOR_ID  - e.g. "futurizerush~tiktok-video-downloader"

async function fetchWithRetry(url: string, init: RequestInit, attempts = 2): Promise<Response> {
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(url, init)
    } catch (err) {
      lastError = err
      console.error('fetchWithRetry error', { url, attempt: i + 1, error: err })
      if (i === attempts - 1) throw err
    }
  }
  throw lastError as Error
}

interface ApifyActorRunResponse {
  data?: {
    defaultDatasetId?: string;
    defaultKeyValueStoreId?: string;
    status?: string;
  };
  defaultDatasetId?: string;
  defaultKeyValueStoreId?: string;
  status?: string;
}

interface ApifyDatasetItem {
  videoFileUrl?: string;
  videoUrl?: string;
  video_url?: string;
  downloadUrl?: string;
  download_url?: string;
  play?: string;
  playUrl?: string;
  play_url?: string;
  playAddr?: string;
  play_addr?: string;
  noWatermark?: string;
  no_watermark?: string;
  [key: string]: unknown; // Allow other properties
}

async function resolveTikTokToMp4(tiktokUrl: string): Promise<string | null> {
  // In development you can opt-in to a mocked resolver so the app works without internet/Apify.
  if (process.env.NODE_ENV === 'development' && process.env.MOCK_TIKTOK_RESOLVER === 'true') {
    console.warn('Using MOCK_TIKTOK_RESOLVER – returning a fake MP4 URL instead of calling Apify.')
    // TODO: Replace with a local/static asset you control if you prefer.
    return 'https://sample-videos.com/video123/mp4/720/big_buck_bunny_720p_1mb.mp4'
  }

  const token = process.env.APIFY_TOKEN
  const actorId = process.env.APIFY_ACTOR_ID || 'futurizerush~tiktok-video-downloader'

  if (!token || !actorId) {
    console.error('APIFY_TOKEN or APIFY_ACTOR_ID is not set')
    return null
  }

  try {
    // 1) Start the Apify actor run and wait for it to finish.
    const runUrl =
      `https://api.apify.com/v2/acts/${encodeURIComponent(
        actorId,
      )}/runs?token=${encodeURIComponent(token)}&waitForFinish=60`

    const runResp = await fetchWithRetry(runUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Actor expects { "urls": ["https://...tiktok..."] }
      body: JSON.stringify({ urls: [tiktokUrl] }),
    })

    if (!runResp.ok) {
      console.error('Apify run failed', { status: runResp.status })
      return null
    }

    const raw = (await runResp.json()) as ApifyActorRunResponse
    const runData = raw.data ?? raw

    const datasetId = runData.defaultDatasetId
    const kvStoreId = runData.defaultKeyValueStoreId

    let item: ApifyDatasetItem | null = null

    // 2) Prefer dataset items if available.
    if (datasetId) {
      const datasetUrl =
        `https://api.apify.com/v2/datasets/${encodeURIComponent(
          datasetId,
        )}/items?token=${encodeURIComponent(token)}&clean=true`

      const datasetResp = await fetchWithRetry(datasetUrl, { method: 'GET' })
      if (!datasetResp.ok) {
        console.error('Apify dataset fetch failed', { status: datasetResp.status })
      } else {
        const items = (await datasetResp.json()) as ApifyDatasetItem[]
        if (items && items.length > 0) {
          item = items[0]
          console.log('Apify dataset first item', item)
        } else {
          console.error('Apify dataset is empty', { datasetId })
        }
      }
    } else {
      console.error('Apify run missing defaultDatasetId', { runData })
    }

    // 3) Fallback: some actors store the main JSON result in the default key-value store under the OUTPUT record.
    if (!item && kvStoreId) {
      const kvUrl =
        `https://api.apify.com/v2/key-value-stores/${encodeURIComponent(
          kvStoreId,
        )}/records/OUTPUT?token=${encodeURIComponent(token)}`

      try {
        const kvResp = await fetchWithRetry(kvUrl, { method: 'GET' })
        if (!kvResp.ok) {
          console.error('Apify KV OUTPUT fetch failed', { status: kvResp.status })
        } else {
          const kvJson = (await kvResp.json()) as ApifyDatasetItem
          console.log('Apify KV OUTPUT item', kvJson)
          item = kvJson
        }
      } catch (e) {
        console.error('Error fetching Apify KV OUTPUT record', { kvStoreId, error: e })
      }
    }

    if (!item) {
      console.error('No usable item data found from Apify run', { runData })
      return null
    }

    // 1) Prefer the explicit videoFileUrl field from this actor (already an mp4 in Apify KV store).
    const fileUrl = item.videoFileUrl
    if (typeof fileUrl === 'string' && fileUrl.startsWith('http')) {
      return fileUrl
    }

    // 2) Otherwise, try common field names where the actor might store the direct video URL.
    const candidateFields = [
      'videoFileUrl',
      'videoUrl',
      'video_url',
      'downloadUrl',
      'download_url',
      'play',
      'playUrl',
      'play_url',
      'playAddr',
      'play_addr',
      'noWatermark',
      'no_watermark',
    ]

    // Helper: check that a URL actually points to video/* by doing a HEAD request.
    const pickVideoUrl = async (): Promise<string | null> => {
      for (const field of candidateFields) {
        const val = item[field]
        if (typeof val !== 'string' || !val.startsWith('http')) continue

        try {
          const headResp = await fetchWithRetry(val, { method: 'HEAD' })
          const contentType = headResp.headers.get('content-type') || ''
          if (contentType.toLowerCase().startsWith('video/')) {
            return val
          }
        } catch (e) {
          console.error('HEAD check failed for candidate video URL', { field, val, error: e })
        }
      }
      return null
    }

    const mp4Url = await pickVideoUrl()

    if (!mp4Url) {
      console.error('No usable video/* URL found in Apify item', { item })
      return null
    }

    return mp4Url
  } catch (error) {
    console.error('Error resolving TikTok via Apify', error)
    return null
  }
}


