export type NovaChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

import { withLimiter } from '@/lib/limiters'

type NovaChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: unknown
    }
  }>
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function novaChatCompletion(args: {
  messages: NovaChatMessage[]
  model?: string
  signal?: AbortSignal
}): Promise<string> {
  return withLimiter('nova', async () => {
  const model = args.model ?? process.env.NOVA_MODEL ?? 'nova-2-lite-v1'
  const isDirectNovaModel = !model.includes('/')

  const url = (() => {
    if (isDirectNovaModel) {
      const novaApiUrl = process.env.NOVA_API_URL
      if (!isNonEmptyString(novaApiUrl)) throw new Error('NOVA_API_URL is not configured')
      return novaApiUrl
    }

    return 'https://openrouter.ai/api/v1/chat/completions'
  })()

  const apiKey = (() => {
    if (isDirectNovaModel) {
      const novaApiKey = process.env.NOVA_API_KEY
      if (!isNonEmptyString(novaApiKey)) throw new Error('NOVA_API_KEY is not configured')
      return novaApiKey
    }

    const openRouterApiKey = process.env.OPENROUTER_API_KEY
    if (!isNonEmptyString(openRouterApiKey)) throw new Error('OPENROUTER_API_KEY is not configured')
    return openRouterApiKey
  })()

  const body = JSON.stringify({
    model,
    messages: args.messages,
  })

  const maxAttempts = 3
  const baseDelayMs = 1000
  const timeoutMs = Number(process.env.NOVA_TIMEOUT_MS ?? 30000)

  let lastError: unknown = null
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

    const externalSignal = args.signal
    const onAbort = () => controller.abort()
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort()
      else externalSignal.addEventListener('abort', onAbort)
    }

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body,
        signal: controller.signal,
      })

      const rawText = await res.text()
      if (!res.ok) {
        // Do not retry auth/validation errors.
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          throw new Error(`${isDirectNovaModel ? 'Nova' : 'OpenRouter'} API error: ${res.status} - ${rawText}`)
        }
        throw new Error(`${isDirectNovaModel ? 'Nova' : 'OpenRouter'} API error (retryable): ${res.status} - ${rawText}`)
      }

      const data = JSON.parse(rawText) as NovaChatCompletionResponse
      const content = data.choices?.[0]?.message?.content
      if (!isNonEmptyString(content)) {
        throw new Error(`${isDirectNovaModel ? 'Nova' : 'OpenRouter'} API returned an invalid response`)
      }

      return content
    } catch (err) {
      lastError = err
      if (attempt >= maxAttempts) break
      const jitter = Math.floor(Math.random() * 250)
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter
      await sleep(delay)
    } finally {
      clearTimeout(timeoutId)
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort)
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Nova API request failed')
  })
}
