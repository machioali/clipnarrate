import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import { spawn } from 'child_process'
import type { TranscriptSegment } from '@/lib/clipSelection'

export type TranscribeLocalRequestBody = {
  /** Absolute or project-relative path to the video file on the server. */
  videoPath: string
}

export type TranscribeLocalResponse =
  | { success: true; segments: TranscriptSegment[] }
  | { success: false; message: string }

export const runtime = 'nodejs'

async function runLocalWhisper(videoPath: string): Promise<TranscriptSegment[]> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), 'transcribe_to_segments.py')

    const proc = spawn('python', [scriptPath, videoPath], {
      cwd: process.cwd(),
    })

    let stdout = ''
    let stderr = ''

    proc.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    proc.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    proc.on('error', (err) => {
      reject(err)
    })

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python exited with code ${code}. STDERR: ${stderr}`))
      } else {
        try {
          const parsed = JSON.parse(stdout) as TranscriptSegment[]
          resolve(parsed)
        } catch (e) {
          reject(new Error(`Failed to parse Python JSON output: ${(e as Error).message}. Raw: ${stdout}`))
        }
      }
    })
  })
}

export async function POST(req: NextRequest) {
  let body: TranscribeLocalRequestBody | null = null

  try {
    body = await req.json()
  } catch {
    return NextResponse.json<TranscribeLocalResponse>(
      { success: false, message: 'Invalid JSON body.' },
      { status: 400 },
    )
  }

  if (!body || typeof body.videoPath !== 'string' || !body.videoPath.trim()) {
    return NextResponse.json<TranscribeLocalResponse>(
      { success: false, message: 'Missing or invalid "videoPath".' },
      { status: 400 },
    )
  }

  const videoPath = body.videoPath.trim()

  try {
    const segments = await runLocalWhisper(videoPath)
    return NextResponse.json<TranscribeLocalResponse>({ success: true, segments }, { status: 200 })
  } catch (error) {
    console.error('transcribe-local error', error)
    return NextResponse.json<TranscribeLocalResponse>(
      { success: false, message: (error as Error).message },
      { status: 500 },
    )
  }
}

