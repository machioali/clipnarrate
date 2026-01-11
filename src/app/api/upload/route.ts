import { v2 as cloudinary } from 'cloudinary';
import { NextResponse } from 'next/server';
import { Readable } from 'stream';
import type { ReadableStream as NodeWebReadableStream } from 'stream/web';
import fs from 'fs';
import path from 'path';

import { withLimiter } from '@/lib/limiters'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
  api_key: process.env.CLOUDINARY_API_KEY!,
  api_secret: process.env.CLOUDINARY_API_SECRET!,
});

// Adjust this limit to something comfortably below your Cloudinary plan's
// maximum video upload size. Cloudinary free tier typically allows
// video uploads up to ~100MB.
const MAX_FILE_SIZE_MB = 90;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function getUploadsDir(): string {
  return process.env.VIDEO_CACHE_DIR
    ? path.resolve(process.env.VIDEO_CACHE_DIR)
    : path.resolve(process.cwd(), '.cache', 'clipnarrate', 'uploads')
}

function shouldUploadToCloudinarySync(): boolean {
  return process.env.UPLOAD_CLOUDINARY_SYNC === '1'
}

function isRetryableCloudinaryError(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const anyErr = error as { http_code?: unknown; name?: unknown; message?: unknown };
  const httpCode = typeof anyErr.http_code === 'number' ? anyErr.http_code : null;
  const name = typeof anyErr.name === 'string' ? anyErr.name : '';
  const message = typeof anyErr.message === 'string' ? anyErr.message : '';
  return httpCode === 499 || httpCode === 408 || httpCode === 429 || httpCode === 500 || httpCode === 502 || httpCode === 503 || name === 'TimeoutError' || /timeout/i.test(message);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function uploadVideoToCloudinary(filePath: string) {
  const maxAttempts = Number(process.env.CLOUDINARY_UPLOAD_MAX_ATTEMPTS ?? 3);
  const attemptBaseDelayMs = Number(process.env.CLOUDINARY_UPLOAD_RETRY_BASE_MS ?? 750);
  const hardTimeoutMs = Number(process.env.CLOUDINARY_UPLOAD_HARD_TIMEOUT_MS ?? 12 * 60 * 1000);

  type CloudinaryUploadStream = {
    destroy?: () => void
  }

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt++) {
    try {
      const result = await new Promise((resolve, reject) => {
        let uploadStream: CloudinaryUploadStream | null = null;
        const readStream = fs.createReadStream(filePath);

        const timeoutHandle = setTimeout(() => {
          try {
            uploadStream?.destroy?.();
          } catch {
            // ignore
          }
          try {
            readStream.destroy();
          } catch {
            // ignore
          }
          reject({ name: 'TimeoutError', message: 'Upload hard timeout exceeded', http_code: 499 });
        }, hardTimeoutMs);

        const uploaderAny = cloudinary.uploader as unknown as {
          upload_chunked_stream?: (...args: unknown[]) => CloudinaryUploadStream;
          upload_stream: (...args: unknown[]) => CloudinaryUploadStream;
        };

        const options = {
          resource_type: 'video',
          timeout: 600000,
          chunk_size: 6_000_000,
        };

        const cb = (error: unknown, res: unknown) => {
          clearTimeout(timeoutHandle);
          if (error) reject(error);
          else resolve(res);
        };

        if (typeof uploaderAny.upload_chunked_stream === 'function') {
          uploadStream = uploaderAny.upload_chunked_stream(options, cb);
        } else {
          uploadStream = uploaderAny.upload_stream(options, cb);
        }

        readStream.on('error', (e) => {
          clearTimeout(timeoutHandle);
          try {
            uploadStream?.destroy?.();
          } catch {
            // ignore
          }
          reject(e);
        });

        readStream.pipe(uploadStream as unknown as NodeJS.WritableStream);
      });

      return result as unknown;
    } catch (error) {
      lastErr = error;

      const canRetry = attempt < Math.max(1, maxAttempts) && isRetryableCloudinaryError(error);
      if (!canRetry) throw error;

      const delay = attemptBaseDelayMs * Math.pow(2, attempt - 1);
      await sleep(delay);
    }
  }

  throw lastErr;
}

export async function POST(request: Request) {
  if (shouldUploadToCloudinarySync()) {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      const errorMessage =
        'Cloudinary environment variables are not set. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your .env.local file.';
      console.error(errorMessage);
      return NextResponse.json({ error: errorMessage }, { status: 500 });
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME!,
      api_key: process.env.CLOUDINARY_API_KEY!,
      api_secret: process.env.CLOUDINARY_API_SECRET!,
    });
  }

  let formData: FormData
  try {
    formData = await request.formData();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return NextResponse.json({ error: `Invalid multipart form data: ${msg}` }, { status: 400 })
  }
  const file = formData.get('file') as File | null;

  if (!file) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: `File too large. Maximum allowed size is ${MAX_FILE_SIZE_MB}MB.`,
      },
      { status: 413 }
    );
  }

  let tmpPath: string | null = null;

  try {
    const baseDir = getUploadsDir()
    await fs.promises.mkdir(baseDir, { recursive: true })

    tmpPath = path.join(baseDir, `clipnarrate_upload_${Date.now()}_${Math.random().toString(16).slice(2)}.mp4`);
    const nodeStream = Readable.fromWeb(file.stream() as unknown as NodeWebReadableStream);
    await new Promise<void>((resolve, reject) => {
      const out = fs.createWriteStream(tmpPath as string);
      nodeStream.pipe(out);
      out.on('finish', () => out.close(() => resolve()));
      out.on('error', (e) => reject(e));
      nodeStream.on('error', (e) => reject(e));
    });

    const st = await fs.promises.stat(tmpPath)
    if (!st.isFile() || st.size <= 0) {
      throw new Error(`Upload temp file missing/empty at ${tmpPath}`)
    }

    const origin = new URL(request.url).origin
    const localFile = path.basename(tmpPath)
    const localVideoUrl = `${origin}/api/source-video?file=${encodeURIComponent(localFile)}`

    // Default: local-first. This keeps /api/upload fast by avoiding Cloudinary in the request path.
    if (!shouldUploadToCloudinarySync()) {
      return NextResponse.json({
        videoUrl: localVideoUrl,
        storage: 'local',
        file: localFile,
        bytes: st.size,
      })
    }

    const uploadResult = await withLimiter('upload', async () => {
      return (await uploadVideoToCloudinary(tmpPath as string)) as {
        secure_url?: unknown
        duration?: unknown
        public_id?: unknown
        bytes?: unknown
      }
    })

    const rawVideoUrl = typeof uploadResult?.secure_url === 'string' ? uploadResult.secure_url : null
    const rawPublicId = typeof uploadResult?.public_id === 'string' ? uploadResult.public_id : null
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME
    const derivedUrl = (typeof cloudName === 'string' && cloudName.length > 0 && rawPublicId)
      ? `https://res.cloudinary.com/${cloudName}/video/upload/${rawPublicId}.mp4`
      : null
    const videoUrlForClient = rawVideoUrl || derivedUrl

    const maxDurationSec = Number(process.env.MAX_UPLOAD_DURATION_SEC ?? 0);
    const duration = typeof uploadResult.duration === 'number' ? uploadResult.duration : null;
    const publicId = typeof uploadResult.public_id === 'string' ? uploadResult.public_id : null;

    if (maxDurationSec > 0 && duration !== null && duration > maxDurationSec && publicId) {
      try {
        await cloudinary.uploader.destroy(publicId, { resource_type: 'video' } as never);
      } catch {
        // ignore
      }
      return NextResponse.json(
        { error: `Video too long. Maximum allowed duration is ${maxDurationSec} seconds.` },
        { status: 413 }
      );
    }

    return NextResponse.json({ uploadResult, videoUrl: videoUrlForClient, publicId: rawPublicId });
  } catch (error) {
    console.error('Error uploading to Cloudinary:', error);
    const anyErr = error as { message?: unknown; http_code?: unknown; name?: unknown };
    const details = {
      message: typeof anyErr?.message === 'string' ? anyErr.message : 'Unknown error',
      http_code: typeof anyErr?.http_code === 'number' ? anyErr.http_code : null,
      name: typeof anyErr?.name === 'string' ? anyErr.name : null,
    };
    return NextResponse.json(
      { error: 'Failed to upload file to Cloudinary. Please try again later.', details },
      { status: details.http_code === 499 || details.http_code === 408 ? 504 : 500 }
    );
  } finally {
    if (tmpPath) {
      // Local-first upload keeps the file for subsequent pipeline steps.
      // Cleanup is intentionally disabled here.
    }
  }
}
