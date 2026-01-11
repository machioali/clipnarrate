import { NextResponse } from 'next/server'
import { v2 as cloudinary } from 'cloudinary'
import fs from 'fs'
import path from 'path'
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore'

import { db } from '@/lib/firebase'
import { withLimiter } from '@/lib/limiters'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
})

type CloudinaryUploadStream = {
  destroy?: () => void
}

function getUploadsDir(): string {
  return process.env.VIDEO_CACHE_DIR
    ? path.resolve(process.env.VIDEO_CACHE_DIR)
    : path.resolve(process.cwd(), '.cache', 'clipnarrate', 'uploads')
}

function isRetryableCloudinaryError(error: unknown) {
  if (!error || typeof error !== 'object') return false
  const anyErr = error as { http_code?: unknown; name?: unknown; message?: unknown }
  const httpCode = typeof anyErr.http_code === 'number' ? anyErr.http_code : null
  const name = typeof anyErr.name === 'string' ? anyErr.name : ''
  const message = typeof anyErr.message === 'string' ? anyErr.message : ''
  return (
    httpCode === 499 ||
    httpCode === 408 ||
    httpCode === 429 ||
    httpCode === 500 ||
    httpCode === 502 ||
    httpCode === 503 ||
    name === 'TimeoutError' ||
    /timeout/i.test(message)
  )
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function uploadVideoToCloudinary(filePath: string) {
  const maxAttempts = Number(process.env.CLOUDINARY_UPLOAD_MAX_ATTEMPTS ?? 3)
  const attemptBaseDelayMs = Number(process.env.CLOUDINARY_UPLOAD_RETRY_BASE_MS ?? 750)
  const hardTimeoutMs = Number(process.env.CLOUDINARY_UPLOAD_HARD_TIMEOUT_MS ?? 12 * 60 * 1000)

  let lastErr: unknown = null
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
    try {
      const result = await new Promise((resolve, reject) => {
        let uploadStream: CloudinaryUploadStream | null = null
        const readStream = fs.createReadStream(filePath)

        const timeoutHandle = setTimeout(() => {
          try {
            uploadStream?.destroy?.()
          } catch {
            // ignore
          }
          try {
            readStream.destroy()
          } catch {
            // ignore
          }
          reject({ name: 'TimeoutError', message: 'Upload hard timeout exceeded', http_code: 499 })
        }, hardTimeoutMs)

        const uploaderAny = cloudinary.uploader as unknown as {
          upload_chunked_stream?: (...args: unknown[]) => CloudinaryUploadStream
          upload_stream: (...args: unknown[]) => CloudinaryUploadStream
        }

        const options = {
          resource_type: 'video',
          timeout: 600000,
          chunk_size: 6_000_000,
        }

        const cb = (error: unknown, res: unknown) => {
          clearTimeout(timeoutHandle)
          if (error) reject(error)
          else resolve(res)
        }

        if (typeof uploaderAny.upload_chunked_stream === 'function') {
          uploadStream = uploaderAny.upload_chunked_stream(options, cb)
        } else {
          uploadStream = uploaderAny.upload_stream(options, cb)
        }

        readStream.on('error', (e) => {
          clearTimeout(timeoutHandle)
          try {
            uploadStream?.destroy?.()
          } catch {
            // ignore
          }
          reject(e)
        })

        readStream.pipe(uploadStream as unknown as NodeJS.WritableStream)
      })

      return result as unknown
    } catch (error) {
      lastErr = error

      const canRetry = attempt < Math.max(1, maxAttempts) && isRetryableCloudinaryError(error)
      if (!canRetry) throw error

      const delay = attemptBaseDelayMs * Math.pow(2, attempt - 1)
      await sleep(delay)
    }
  }

  throw lastErr
}

function extractCloudinaryUploadFields(uploadResult: unknown): { videoUrl: string; publicId: string } {
  const r = (uploadResult ?? {}) as Record<string, unknown>
  const secureUrl =
    (typeof r.secure_url === 'string' && r.secure_url) ||
    (typeof r.secureUrl === 'string' && r.secureUrl) ||
    (typeof r.url === 'string' && r.url) ||
    ''
  const publicId = (typeof r.public_id === 'string' && r.public_id) || (typeof r.publicId === 'string' && r.publicId) || ''
  return { videoUrl: secureUrl, publicId }
}

export async function POST(request: Request) {
  try {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json(
        {
          error:
            'Cloudinary environment variables are not set. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your .env.local file.',
        },
        { status: 500 },
      )
    }

    const body = (await request.json().catch(() => null)) as null | {
      file?: unknown
      projectId?: unknown
    }

    const file = typeof body?.file === 'string' ? body.file : ''
    const projectId = typeof body?.projectId === 'string' ? body.projectId : ''

    if (!file) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 })
    }

    const safeFile = path.basename(file)
    if (safeFile !== file) {
      return NextResponse.json({ error: 'invalid file name' }, { status: 400 })
    }

    const filePath = path.join(getUploadsDir(), safeFile)

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'file not found' }, { status: 404 })
    }

    const st = await fs.promises.stat(filePath)
    if (!st.isFile() || st.size <= 0) {
      return NextResponse.json({ error: 'file missing or empty' }, { status: 404 })
    }

    const uploadResult = await withLimiter('upload', async () => {
      return uploadVideoToCloudinary(filePath)
    })

    const { videoUrl, publicId } = extractCloudinaryUploadFields(uploadResult)

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME
    const derivedUrl =
      (typeof cloudName === 'string' && cloudName.length > 0 && publicId)
        ? `https://res.cloudinary.com/${cloudName}/video/upload/${publicId}.mp4`
        : ''

    const finalUrl = videoUrl || derivedUrl

    if (projectId && finalUrl) {
      await updateDoc(doc(db, 'editorProjects', projectId), {
        videoUrl: finalUrl,
        videoStorage: 'cloudinary',
        cloudinary: { publicId },
        updatedAt: serverTimestamp(),
      })
    }

    return NextResponse.json({ success: true, videoUrl: finalUrl, publicId })
  } catch (error) {
    const anyErr = error as { message?: unknown; http_code?: unknown; name?: unknown }
    const details = {
      message: typeof anyErr?.message === 'string' ? anyErr.message : 'Unknown error',
      http_code: typeof anyErr?.http_code === 'number' ? anyErr.http_code : null,
      name: typeof anyErr?.name === 'string' ? anyErr.name : null,
    }
    return NextResponse.json(
      { error: 'Failed to upload file to Cloudinary.', details },
      { status: details.http_code === 499 || details.http_code === 408 ? 504 : 500 },
    )
  }
}
