type ReleaseFn = () => void

type Limiter = {
  acquire: () => Promise<ReleaseFn>
}

class Semaphore implements Limiter {
  private readonly max: number
  private active: number
  private queue: Array<(release: ReleaseFn) => void>

  constructor(max: number) {
    this.max = Math.max(1, Math.floor(max))
    this.active = 0
    this.queue = []
  }

  async acquire(): Promise<ReleaseFn> {
    if (this.active < this.max) {
      this.active += 1
      return this.makeRelease()
    }

    return new Promise<ReleaseFn>((resolve) => {
      this.queue.push(resolve)
    })
  }

  private makeRelease(): ReleaseFn {
    let released = false
    return () => {
      if (released) return
      released = true

      const next = this.queue.shift()
      if (next) {
        next(this.makeRelease())
        return
      }

      this.active = Math.max(0, this.active - 1)
    }
  }
}

const limiters = new Map<string, Semaphore>()

function getEnvInt(key: string, fallback: number): number {
  const n = Number(process.env[key])
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback
}

export function getLimiter(name: 'ffmpeg' | 'nova' | 'upload' | 'transcribe'): Limiter {
  const existing = limiters.get(name)
  if (existing) return existing

  const concurrency = (() => {
    if (name === 'ffmpeg') return getEnvInt('FFMPEG_CONCURRENCY', 1)
    if (name === 'nova') return getEnvInt('NOVA_CONCURRENCY', 2)
    if (name === 'upload') return getEnvInt('UPLOAD_CONCURRENCY', 2)
    if (name === 'transcribe') return getEnvInt('TRANSCRIBE_CONCURRENCY', 1)
    return 1
  })()

  const sem = new Semaphore(concurrency)
  limiters.set(name, sem)
  return sem
}

export async function withLimiter<T>(
  name: 'ffmpeg' | 'nova' | 'upload' | 'transcribe',
  fn: () => Promise<T>,
): Promise<T> {
  const release = await getLimiter(name).acquire()
  try {
    return await fn()
  } finally {
    release()
  }
}
