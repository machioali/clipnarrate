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

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData()
    const file = form.get('audio')
    const languageRaw = form.get('language')
    const modelRaw = form.get('model')

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, message: 'Missing audio file.' }, { status: 400 })
    }

    const language = typeof languageRaw === 'string' && languageRaw.trim() !== '' ? languageRaw.trim() : null
    const model = typeof modelRaw === 'string' && modelRaw.trim() !== '' ? modelRaw.trim() : null

    if (file.size === 0) {
      return NextResponse.json({ success: false, message: 'The provided file is empty.' }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const tempDir = path.join(os.tmpdir(), 'clipnarrate-stt')
    await fs.mkdir(tempDir, { recursive: true })

    const extension = path.extname(file.name) || '.wav'
    const tempFilePath = path.join(tempDir, `${Date.now()}-${randomUUID()}${extension}`)
    await fs.writeFile(tempFilePath, buffer)

    try {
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
    } finally {
      fs.unlink(tempFilePath).catch(() => {})
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected error during transcription.'
    console.error('[STT] Failed to transcribe audio:', message)
    return NextResponse.json({ success: false, message }, { status: 500 })
  }
}
