import { getApps, initializeApp, cert, applicationDefault } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

type ServiceAccountJson = {
  project_id?: string
  private_key?: string
  client_email?: string
}

function initAdmin() {
  if (getApps().length > 0) return

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.FIREBASE_ADMIN_CREDENTIALS

  if (raw && raw.trim()) {
    const parsed = JSON.parse(raw) as ServiceAccountJson
    const privateKey = (() => {
      if (typeof parsed.private_key !== 'string') return undefined

      // Most setups store the JSON exactly as downloaded, where the private_key
      // field contains literal "\n" sequences. After JSON.parse, that becomes
      // a string with "\\n" which we need to turn into real newlines.
      // If the key already has real newlines, this will be a no-op.
      const withRealNewlines = parsed.private_key.replace(/\\n/g, '\n')
      return withRealNewlines.replace(/\r\n/g, '\n')
    })()

    initializeApp({
      credential: cert({
        ...(parsed as Record<string, unknown>),
        ...(privateKey ? { private_key: privateKey } : {}),
      } as unknown as Parameters<typeof cert>[0]),
    })

    return
  }

  // Fallback for environments that provide GOOGLE_APPLICATION_CREDENTIALS
  // or other default credentials (e.g. Render, GCP).
  initializeApp({ credential: applicationDefault() })
}

export function adminDb() {
  initAdmin()
  return getFirestore()
}
