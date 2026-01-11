import fs from 'fs'
import path from 'path'

function toSafeWebStream(nodeStream: fs.ReadStream): ReadableStream<Uint8Array> {
  let closed = false

  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on('data', (chunk: string | Buffer) => {
        if (closed) return
        try {
          const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
          controller.enqueue(new Uint8Array(buf))
        } catch {
          // If the consumer cancels while a chunk is in-flight, enqueue can throw.
          // Ensure we only close once.
          closed = true
          try {
            nodeStream.destroy()
          } catch {
            // ignore
          }
        }
      })

      nodeStream.on('end', () => {
        if (closed) return
        closed = true
        try {
          controller.close()
        } catch {
          // ignore
        }
      })

      nodeStream.on('error', (err) => {
        if (closed) return
        closed = true
        try {
          controller.error(err)
        } catch {
          // ignore
        }
      })
    },
    cancel() {
      if (closed) return
      closed = true
      try {
        nodeStream.destroy()
      } catch {
        // ignore
      }
    },
  })
}

export async function GET(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url)
    const projectId = url.searchParams.get('projectId') ?? ''
    const file = url.searchParams.get('file') ?? ''

    if (!projectId || !file) {
      return Response.json({ error: 'projectId and file are required' }, { status: 400 })
    }

    const safeFile = path.basename(file)
    if (safeFile !== file) {
      return Response.json({ error: 'invalid file name' }, { status: 400 })
    }

    const workDir = path.join(process.cwd(), '.cache', 'clipnarrate', 'projects', projectId, 'clips')
    const filePath = path.join(workDir, safeFile)

    const resolved = path.resolve(filePath)
    const resolvedWorkDir = path.resolve(workDir)
    if (!resolved.startsWith(resolvedWorkDir + path.sep)) {
      return Response.json({ error: 'invalid path' }, { status: 400 })
    }

    if (!fs.existsSync(filePath)) {
      return Response.json({ error: 'file not found' }, { status: 404 })
    }

    const stat = fs.statSync(filePath)
    if (!stat.isFile() || stat.size <= 0) {
      return Response.json({ error: 'file missing or empty' }, { status: 404 })
    }

    const range = req.headers.get('range')
    const ext = path.extname(filePath).toLowerCase()
    const contentType = (() => {
      if (ext === '.mp4') return 'video/mp4'
      if (ext === '.m4a') return 'audio/mp4'
      if (ext === '.srt') return 'application/x-subrip'
      if (ext === '.vtt') return 'text/vtt'
      if (ext === '.ass') return 'text/plain'
      return 'application/octet-stream'
    })()

    // Only honor byte ranges for binary media (mp4/m4a). Text tracks should be sent as 200.
    if (range && (ext === '.mp4' || ext === '.m4a')) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range)
      if (!match) {
        return Response.json({ error: 'invalid range' }, { status: 416 })
      }

      const start = Number(match[1])
      const end = match[2] ? Number(match[2]) : stat.size - 1

      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start < 0 || end >= stat.size) {
        return Response.json({ error: 'invalid range' }, { status: 416 })
      }

      const stream = fs.createReadStream(filePath, { start, end })
      const body = toSafeWebStream(stream)

      return new Response(body, {
        status: 206,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      })
    }

    const stream = fs.createReadStream(filePath)
    const body = toSafeWebStream(stream)

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(stat.size),
        ...(ext === '.mp4' || ext === '.m4a' ? { 'Accept-Ranges': 'bytes' } : {}),
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return Response.json({ error: msg }, { status: 500 })
  }
}
