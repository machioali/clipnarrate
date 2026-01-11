import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { pipeline } from 'stream/promises'
import { spawn } from 'child_process'

export type CachedVideoResult = {
  videoPath: string
  cacheKey: string
  sizeBytes: number
  fromCache: boolean
}

function isYouTubeUrl(url: string): boolean {
  const u = url.toLowerCase()
  return u.includes('youtube.com') || u.includes('youtu.be')
}

function isYtDlpEnabled(): boolean {
  return process.env.ENABLE_YTDLP === '1'
}

async function downloadWithYtDlp(params: { url: string; outPath: string; timeoutMs: number, fastMode?: boolean }): Promise<void> {
  // Always use local yt-dlp.exe binary
  const ytDlpPath = process.env.YTDLP_PATH || path.resolve(__dirname, '../../bin/yt-dlp.exe')
  const fastMaxHeight = Number(process.env.YTDLP_FAST_MAX_HEIGHT ?? 480)
  const fastMaxSeconds = Number(process.env.YTDLP_FAST_MAX_SECONDS ?? 0)
  const enableFastSectionTrim = process.env.YTDLP_FAST_ENABLE_SECTION_TRIM === '1'
  
  // IMPORTANT: Create cache directory BEFORE attempting to download
  await fs.promises.mkdir(path.dirname(params.outPath), { recursive: true })

  // Add retry logic for network failures
  const maxRetries = 3
  const retryDelayMs = 2000
  
  let lastErr: unknown = null
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const startedAt = Date.now()
    
    // Use optimized video format for FAST mode - lower resolution but still video
    const fastHeight = Number.isFinite(fastMaxHeight) && fastMaxHeight > 0 ? Math.floor(fastMaxHeight) : 480
    const format = params.fastMode ? `bv[height<=${fastHeight}]+ba[ext=m4a]/bv[height<=720]+ba/bestvideo+bestaudio/best` : 'bv*[ext=mp4]+ba[ext=m4a]/mp4'

    const sectionsArgs: string[] = []
    if (params.fastMode) {
      const maxSec = enableFastSectionTrim && Number.isFinite(fastMaxSeconds) ? Math.floor(fastMaxSeconds) : 0
      if (maxSec > 0) {
        // Example: *00:00-00:02:30
        const h = String(Math.floor(maxSec / 3600)).padStart(2, '0')
        const m = String(Math.floor((maxSec % 3600) / 60)).padStart(2, '0')
        const s = String(maxSec % 60).padStart(2, '0')
        sectionsArgs.push('--download-sections', `*00:00-${h}:${m}:${s}`)
      }
    }
    
    const allArgs = [ 
      '--no-playlist',
      '--no-part', 
      '--no-mtime',
      '--merge-output-format', 'mp4',
      '-f', format,
      ...sectionsArgs,
      '-o', params.outPath,  // Write directly to final path - no temp rename needed
      params.url,
      '--no-check-certificate',  // Skip SSL verification issues
      '--socket-timeout', '15',  // Network timeout
      '--retries', '5',  // General retries
      '--fragment-retries', '5',  // Fragment retries
      '--ignore-errors',
      '--no-warnings'
    ]
    
    console.log(`[yt-dlp] Attempt ${attempt}/${maxRetries} with: ${ytDlpPath} ${allArgs.join(' ')}`)
    
    try {
      // Clean up any existing file at final path
      await fs.promises.unlink(params.outPath).catch(() => {})
      
      await new Promise<void>((resolve, reject) => {
        const child = spawn(ytDlpPath, allArgs, {
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: false,
          windowsHide: true,
        })

          let stderr = ''
          let stdout = ''
          const cap = 24_000
          child.stderr?.on('data', (d) => {
            const s = Buffer.isBuffer(d) ? d.toString('utf8') : String(d)
            stderr = (stderr + s).slice(-cap)
        })
        child.stdout?.on('data', (d) => {
          const s = Buffer.isBuffer(d) ? d.toString('utf8') : String(d)
          stdout = (stdout + s).slice(-cap)
        })

        const timer = setTimeout(() => {
          console.log(`[yt-dlp] Attempt ${attempt}/${maxRetries} timed out after ${params.timeoutMs}ms`)
          child.kill('SIGKILL')
          reject(new Error(`yt-dlp timed out after ${params.timeoutMs}ms`))
        }, params.timeoutMs)

        child.on('close', async (code) => {
          clearTimeout(timer)
          if (code === 0) {
            // Verify the file exists and has content
            try {
              const st = await fs.promises.stat(params.outPath)
              if (st.size > 0) {
                console.log(`[yt-dlp] Successfully downloaded to: ${params.outPath} (${(st.size / 1024 / 1024).toFixed(2)} MB)`)
                lastErr = null
                resolve()
              } else {
                const err = new Error(`Downloaded file is empty: ${params.outPath}`)
                lastErr = err
                reject(err)
              }
            } catch (statErr) {
              const err = new Error(`Cannot verify downloaded file: ${params.outPath} - ${statErr}`)
              lastErr = err
              reject(err)
            }
          } else {
            const combined = `${stderr}\n${stdout}`.trim()
            lastErr = new Error(`yt-dlp exited with code ${code} after ${Date.now() - startedAt}ms: ${combined}`)
            reject(lastErr)
          }
        })
        
        child.on('error', async (err) => {
          clearTimeout(timer)
          lastErr = err
          reject(err)
        })
      })

      // Success: do not continue retry loop
      if (!lastErr) {
        return
      }
    } catch (err) {
      lastErr = err
    }
    
    if (lastErr) {
      const errorMsg = lastErr instanceof Error ? lastErr.message : String(lastErr)
      console.log(`[yt-dlp] Attempt ${attempt}/${maxRetries} failed: ${errorMsg}`)
      
      // Clean up any partial files
      await fs.promises.unlink(params.outPath).catch(() => {})
    
      // Check if this is a retryable network error
      const isRetryable = errorMsg.includes('getaddrinfo failed') || 
                         errorMsg.includes('Unable to download API page') ||
                         errorMsg.includes('timeout') ||
                         errorMsg.includes('TransportError')
    
      // If retryable and not last attempt, wait and retry
      if (isRetryable && attempt < maxRetries) {
        console.log(`[yt-dlp] Network error detected, retrying in ${retryDelayMs}ms...`)
        await new Promise(resolve => setTimeout(resolve, retryDelayMs))
        continue
      }
    
      // If not retryable or last attempt, break
      break
    }
  }

  if (lastErr) {
    throw lastErr
  }
}

function safeFileNamePart(str: string): string {
  return str.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function getCacheRootDir(): string {
  const override = process.env.VIDEO_CACHE_DIR
  if (override && typeof override === 'string' && override.trim().length > 0) {
    return path.resolve(override.trim())
  }
  return path.join(process.cwd(), '.cache', 'clipnarrate', 'videos')
}

async function ensureDir(dir: string): Promise<void> {
  await fs.promises.mkdir(dir, { recursive: true })
}

async function existsNonEmpty(filePath: string): Promise<{ exists: boolean; sizeBytes: number }>{
  try {
    const st = await fs.promises.stat(filePath)
    if (!st.isFile()) return { exists: false, sizeBytes: 0 }
    if (st.size <= 0) return { exists: false, sizeBytes: 0 }
    return { exists: true, sizeBytes: st.size }
  } catch {
    return { exists: false, sizeBytes: 0 }
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms))
}

async function validateMp4Container(filePath: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    const st = await fs.promises.stat(filePath)
    if (!st.isFile() || st.size <= 0) return { ok: false, reason: 'missing_or_empty' }

    const headSize = Math.min(1024 * 1024, st.size)
    const tailSize = Math.min(1024 * 1024, st.size)

    const fh = await fs.promises.open(filePath, 'r')
    try {
      const headBuf = Buffer.alloc(headSize)
      await fh.read(headBuf, 0, headSize, 0)

      const tailStart = Math.max(0, st.size - tailSize)
      const tailBuf = Buffer.alloc(tailSize)
      await fh.read(tailBuf, 0, tailSize, tailStart)

      const headStr = headBuf.toString('binary')
      const tailStr = tailBuf.toString('binary')

      // MP4: should have ftyp near the beginning.
      if (!headStr.includes('ftyp')) return { ok: false, reason: 'missing_ftyp' }
      // Most MP4s should contain moov. It may be at the end when not faststart.
      if (!headStr.includes('moov') && !tailStr.includes('moov')) return { ok: false, reason: 'missing_moov' }

      return { ok: true }
    } finally {
      await fh.close().catch(() => {})
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, reason: msg }
  }
}

function isRetryableDownloadError(err: unknown): boolean {
  if (!err) return false
  if (err instanceof Error) {
    const msg = err.message || ''
    if (/terminated/i.test(msg)) return true
    if (/socket/i.test(msg)) return true
    if (/UND_ERR_SOCKET/i.test(msg)) return true
    if (/fetch failed/i.test(msg)) return true
    if (/other side closed/i.test(msg)) return true
    if (/ECONNRESET/i.test(msg)) return true
    if (/ETIMEDOUT/i.test(msg)) return true
    if (/unexpected content-type/i.test(msg)) return true
    return false
  }
  if (typeof err === 'object') {
    const anyErr = err as { code?: unknown; cause?: unknown; message?: unknown }
    const code = typeof anyErr.code === 'string' ? anyErr.code : ''
    const msg = typeof anyErr.message === 'string' ? anyErr.message : ''
    if (code === 'UND_ERR_SOCKET') return true
    if (/terminated/i.test(msg)) return true
    if (/unexpected content-type/i.test(msg)) return true
    if (anyErr.cause && typeof anyErr.cause === 'object') {
      const c = anyErr.cause as { code?: unknown; message?: unknown }
      const ccode = typeof c.code === 'string' ? c.code : ''
      const cmsg = typeof c.message === 'string' ? c.message : ''
      if (ccode === 'UND_ERR_SOCKET') return true
      if (/terminated/i.test(cmsg)) return true
      if (/socket/i.test(cmsg)) return true
    }
  }
  return false
}

async function acquireLock(lockPath: string, timeoutMs: number): Promise<() => Promise<void>> {
  const startedAt = Date.now()
  // Basic lock: create a file with wx. If it exists, wait.
  // If it looks stale, delete it.
  while (true) {
    try {
      const fh = await fs.promises.open(lockPath, 'wx')
      await fh.writeFile(`${process.pid}:${Date.now()}`)
      await fh.close()
      return async () => {
        try {
          await fs.promises.unlink(lockPath)
        } catch {
          // ignore
        }
      }
    } catch (e) {
      // lock exists
      try {
        const st = await fs.promises.stat(lockPath)
        const ageMs = Date.now() - st.mtimeMs
        if (ageMs > 10 * 60 * 1000) {
          await fs.promises.unlink(lockPath)
          continue
        }
      } catch {
        // ignore
      }

      if (Date.now() - startedAt > timeoutMs) {
        throw new Error(`Timed out waiting for video cache lock: ${lockPath}`)
      }
      await sleep(250)
    }
  }
}

export async function getCachedVideoPath(params: {
  projectId: string
  videoUrl: string
  expectedExt?: 'mp4' | 'webm'
  forceRedownload?: boolean
  timeoutMs?: number
  fastMode?: boolean
}): Promise<CachedVideoResult> {
  const { projectId, videoUrl, expectedExt = 'mp4', forceRedownload = false, fastMode = false } = params
  const envTimeout = Number(process.env.VIDEO_CACHE_TIMEOUT_MS ?? process.env.YTDLP_TIMEOUT_MS)
  const timeoutMs = typeof params.timeoutMs === 'number'
    ? params.timeoutMs
    : (Number.isFinite(envTimeout) && envTimeout > 0 ? Math.floor(envTimeout) : 30 * 60 * 1000)

  if (!projectId || typeof projectId !== 'string') throw new Error('getCachedVideoPath: missing projectId')
  if (!videoUrl || typeof videoUrl !== 'string') throw new Error('getCachedVideoPath: missing videoUrl')

  const cacheRoot = getCacheRootDir()
  await ensureDir(cacheRoot)

  const urlHash = sha256Hex(videoUrl).slice(0, 16)
  const cacheKey = `${safeFileNamePart(projectId)}_${urlHash}`
  const videoPath = path.join(cacheRoot, `${cacheKey}.${expectedExt}`)
  const lockPath = path.join(cacheRoot, `${cacheKey}.lock`)

  if (!forceRedownload) {
    const { exists, sizeBytes } = await existsNonEmpty(videoPath)
    if (exists) {
      if (expectedExt === 'mp4') {
        const valid = await validateMp4Container(videoPath)
        if (!valid.ok) {
          await fs.promises.unlink(videoPath).catch(() => {})
        } else {
          return { videoPath, cacheKey, sizeBytes, fromCache: true }
        }
      } else {
      return { videoPath, cacheKey, sizeBytes, fromCache: true }
      }
    }
  }

  const release = await acquireLock(lockPath, timeoutMs)
  try {
    if (!forceRedownload) {
      const { exists, sizeBytes } = await existsNonEmpty(videoPath)
      if (exists) {
        if (expectedExt === 'mp4') {
          const valid = await validateMp4Container(videoPath)
          if (!valid.ok) {
            await fs.promises.unlink(videoPath).catch(() => {})
          } else {
            return { videoPath, cacheKey, sizeBytes, fromCache: true }
          }
        } else {
        return { videoPath, cacheKey, sizeBytes, fromCache: true }
        }
      }
    }

    const maxAttempts = Number(process.env.VIDEO_DOWNLOAD_MAX_ATTEMPTS ?? 3)
    const baseDelayMs = Number(process.env.VIDEO_DOWNLOAD_RETRY_BASE_MS ?? 750)

    let lastErr: unknown = null
    for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
      const tmpPath = `${videoPath}.downloading.${crypto.randomUUID().slice(0, 8)}`
      let sizeBytes = 0
      try {
        if (expectedExt === 'mp4' && isYouTubeUrl(videoUrl)) {
          if (!isYtDlpEnabled()) {
            throw new Error('YouTube URL requires ENABLE_YTDLP=1 and yt-dlp installed')
          }
          // Download directly to final path - no temp file or rename needed
          await downloadWithYtDlp({ url: videoUrl, outPath: videoPath, timeoutMs, fastMode })
          const st = await fs.promises.stat(videoPath)
          sizeBytes = st.size
          const valid = await validateMp4Container(videoPath)
          if (!valid.ok) {
            await fs.promises.unlink(videoPath).catch(() => {})
            throw new Error(`Downloaded mp4 failed validation (${valid.reason ?? 'invalid'}): ${videoPath}`)
          }
          return { videoPath, cacheKey, sizeBytes, fromCache: false }
        }

        const res = await fetch(
          videoUrl,
          ({
            method: 'GET',
            redirect: 'follow',
            signal: AbortSignal.timeout(timeoutMs),
          } as unknown) as RequestInit,
        )

        if (!res.ok || !res.body) {
          throw new Error(`Video download failed: ${res.status} ${res.statusText}`)
        }

        const contentType = (res.headers.get('content-type') ?? '').toLowerCase()
        const looksVideo =
          contentType.startsWith('video/') ||
          contentType.startsWith('application/octet-stream') ||
          contentType.startsWith('binary/octet-stream')
        if (!looksVideo) {
          throw new Error(`Unexpected content-type for video download: ${contentType || 'unknown'}`)
        }

        await ensureDir(path.dirname(videoPath))

        const fileStream = fs.createWriteStream(tmpPath)
        await pipeline(res.body as unknown as NodeJS.ReadableStream, fileStream)

        const st = await fs.promises.stat(tmpPath)
        sizeBytes = st.size
        if (st.size <= 0) {
          await fs.promises.unlink(tmpPath).catch(() => {})
          throw new Error(`Downloaded video is empty: ${tmpPath}`)
        }

        if (expectedExt === 'mp4') {
          const valid = await validateMp4Container(tmpPath)
          if (!valid.ok) {
            await fs.promises.unlink(tmpPath).catch(() => {})
            throw new Error(`Downloaded mp4 failed validation (${valid.reason ?? 'invalid'}): ${tmpPath}`)
          }
        }

        await fs.promises.rename(tmpPath, videoPath)

        return { videoPath, cacheKey, sizeBytes: st.size, fromCache: false }
      } catch (e) {
        lastErr = e
        await fs.promises.unlink(tmpPath).catch(() => {})

        const canRetry = attempt < Math.max(1, maxAttempts) && isRetryableDownloadError(e)
        if (!canRetry) throw e
        const delay = baseDelayMs * Math.pow(2, attempt - 1)
        await sleep(delay)
      }
    }

    throw lastErr
  } finally {
    await release()
  }
}
