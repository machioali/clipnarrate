'use client'

import { useRouter, useParams } from 'next/navigation'
import { ProcessingProgress } from '@/components/ProcessingProgress'

export default function ProcessingPage() {
  const router = useRouter()
  const params = useParams<{ projectId: string }>()
  const projectId = params.projectId

  const handleComplete = () => {
    router.push(`/clips/${projectId}`)
  }

  return <ProcessingProgress projectId={projectId} onComplete={handleComplete} />
}
