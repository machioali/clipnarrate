import { initializeApp } from 'firebase/app'
import type { FirestoreSettings } from 'firebase/firestore'
import { initializeFirestore } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'
import { getStorage } from 'firebase/storage'
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

const app = initializeApp(firebaseConfig)

const initializeDb = () => {
  const baseOptions: FirestoreSettings = {
    experimentalAutoDetectLongPolling: true,
    cacheSizeBytes: 402653184, // 400MB cache to handle offline better
  }

  if (typeof window === 'undefined') {
    return initializeFirestore(app, baseOptions)
  }

  return initializeFirestore(app, baseOptions)
}

export const db = initializeDb()
export const auth = getAuth(app)
export const storage = getStorage(app)

// Analytics is only available in the browser and when measurementId is set
export let analytics: ReturnType<typeof getAnalytics> | null = null

if (typeof window !== 'undefined') {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported && process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) {
        analytics = getAnalytics(app)
      }
    })
    .catch(() => {
      // ignore analytics errors in non-browser environments
    })
}

export default app
