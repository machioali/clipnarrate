import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import os from 'os'
import fs from 'fs/promises'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'

export const runtime = 'nodejs'

export type TranscriptSegment = {
  startSec: number
  endSec: number
  text: string
}

type SttFromUrlRequestBody = {
  url: string
  language?: string | null
  model?: string | null
}

async function runWhisper({
  filePath,
  language,
  model,
}: {
  filePath: string
  language?: string | null
  model?: string | null
}): Promise<{ segments: TranscriptSegment[]; stderr: string }> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), 'transcribe_to_segments.py')
    const pythonExecutable = process.env.WHISPER_PYTHON ?? 'python'

    const env = { ...process.env }
    if (model) {
      env.WHISPER_MODEL = model
    }
    if (language && language.toLowerCase() !== 'auto') {
      env.WHISPER_LANGUAGE = language
    } else {
      delete env.WHISPER_LANGUAGE
    }

    const proc = spawn(pythonExecutable, [scriptPath, filePath], {
      cwd: process.cwd(),
      env,
    })

    let stdout = ''
    let stderr = ''

    proc.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    proc.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    proc.on('error', (error) => {
      reject(error)
    })

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Whisper exited with code ${code}. STDERR: ${stderr}`))
        return
      }

      try {
        const parsed = JSON.parse(stdout) as TranscriptSegment[]
        resolve({ segments: parsed, stderr })
      } catch (error) {
        reject(new Error(`Failed to parse Whisper output: ${(error as Error).message}`))
      }
    })
  })
}

async function downloadAudioFromUrl({
  url,
  outputPath,
}: {
  url: string
  outputPath: string
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const ytDlpPath = path.join(process.cwd(), 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')

    const args = ['-x', '--audio-format', 'wav', '-o', outputPath, url]
    const proc = spawn(ytDlpPath, args, { cwd: process.cwd() })

    let stderr = ''

    proc.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    proc.on('error', (error) => {
      reject(error)
    })

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`yt-dlp exited with code ${code}. STDERR: ${stderr}`))
        return
      }
      resolve(outputPath)
    })
  })
}

export async function POST(req: NextRequest) {
  let body: SttFromUrlRequestBody | null = null

  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body.' }, { status: 400 })
  }

  if (!body || typeof body.url !== 'string' || !body.url.trim()) {
    return NextResponse.json({ success: false, message: 'Missing or invalid "url".' }, { status: 400 })
  }

  const url = body.url.trim()
  const language = body.language ?? null
  const model = body.model ?? null

  const tempDir = path.join(os.tmpdir(), 'clipnarrate-stt-url')
  await fs.mkdir(tempDir, { recursive: true })

  const tempFilePath = path.join(tempDir, `${Date.now()}-${randomUUID()}.wav`)

  try {
    await downloadAudioFromUrl({ url, outputPath: tempFilePath })

    const { segments, stderr } = await runWhisper({ filePath: tempFilePath, language, model })
    const transcript = segments.map((segment) => segment.text).join(' ').replace(/\s+/g, ' ').trim()
    const duration = segments.length > 0 ? segments[segments.length - 1].endSec : null

    const effectiveLanguage = language && language.toLowerCase() !== 'auto' ? language : null
    const responsePayload = {
      success: true,
      segments,
      transcript,
      duration,
      language: effectiveLanguage,
      model: model ?? process.env.WHISPER_MODEL ?? 'base',
      stderr,
    }

    return NextResponse.json(responsePayload)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error during URL transcription.'
    console.error('[STT-from-url] Failed to transcribe:', message)
    return NextResponse.json({ success: false, message }, { status: 500 })
  } finally {
    fs.unlink(tempFilePath).catch(() => {})
  }
}
