'use client'

import { useState, useEffect } from 'react'
import { 
  Sparkles, Clock, CheckCircle, AlertCircle, 
  Loader, Video, Mic, Zap, Download, ArrowRight,
  Play, Settings
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface ProcessingStep {
  id: string
  title: string
  description: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  estimatedTime: number
  actualTime?: number
}

const INITIAL_STEPS: ProcessingStep[] = [
  {
    id: '1',
    title: 'Video Analysis',
    description: 'Analyzing video content and extracting key moments',
    status: 'processing',
    estimatedTime: 30
  },
  {
    id: '2', 
    title: 'Auto-Clipping',
    description: 'Identifying highlights and creating optimal clips',
    status: 'pending',
    estimatedTime: 45
  },
  {
    id: '3',
    title: 'AI Commentary',
    description: 'Generating engaging commentary script',
    status: 'pending',
    estimatedTime: 20
  },
  {
    id: '4',
    title: 'Voiceover Generation',
    description: 'Creating AI voiceover with selected style',
    status: 'pending',
    estimatedTime: 60
  },
  {
    id: '5',
    title: 'Effects Processing',
    description: 'Applying visual effects and transitions',
    status: 'pending',
    estimatedTime: 40
  },
  {
    id: '6',
    title: 'Final Rendering',
    description: 'Combining all elements and exporting video',
    status: 'pending',
    estimatedTime: 90
  }
]

export default function ProcessingPage() {
  const [overallProgress, setOverallProgress] = useState(0)
  const [estimatedCompletion, setEstimatedCompletion] = useState<Date | null>(null)
  const [isComplete, setIsComplete] = useState(false)

  const [steps, setSteps] = useState<ProcessingStep[]>(INITIAL_STEPS)

  // Simulate processing progress
  useEffect(() => {
    const interval = setInterval(() => {
      setSteps(prevSteps => {
        const newSteps = [...prevSteps]
        
        // Find current processing step
        const processingIndex = newSteps.findIndex(step => step.status === 'processing')
        
        if (processingIndex !== -1) {
          // Complete current step and start next
          newSteps[processingIndex].status = 'completed'
          newSteps[processingIndex].actualTime = Math.random() * 20 + 10
          
          if (processingIndex + 1 < newSteps.length) {
            newSteps[processingIndex + 1].status = 'processing'
          } else {
            setIsComplete(true)
          }
        }
        
        return newSteps
      })
      
      setOverallProgress(prev => {
        if (prev >= 100) return 100
        return prev + Math.random() * 15 + 5
      })
    }, 3000)

    // Set estimated completion time
    const totalTime = INITIAL_STEPS.reduce((acc, step) => acc + step.estimatedTime, 0)
    const completion = new Date()
    completion.setSeconds(completion.getSeconds() + totalTime)
    setEstimatedCompletion(completion)

    return () => clearInterval(interval)
  }, [])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}m ${secs}s`
  }

  const getStepIcon = (step: ProcessingStep) => {
    switch (step.status) {
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-green-500" />
      case 'processing':
        return <Loader className="w-5 h-5 text-primary animate-spin" />
      case 'failed':
        return <AlertCircle className="w-5 h-5 text-red-500" />
      default:
        return <Clock className="w-5 h-5 text-gray-400" />
    }
  }

  if (isComplete) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 flex items-center justify-center">
        <div className="max-w-2xl mx-auto text-center p-8">
          <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-8">
            <CheckCircle className="w-12 h-12 text-green-600" />
          </div>
          
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            Your Clip is Ready! 🎉
          </h1>
          
          <p className="text-xl text-gray-600 mb-8">
            AI has successfully processed your video and created an engaging commentary clip.
          </p>

          {/* Preview Card */}
          <Card className="mb-8">
            <CardContent className="p-6">
              <div className="aspect-video bg-black rounded-lg mb-4 flex items-center justify-center">
                <div className="text-center text-white">
                  <Play className="w-16 h-16 mx-auto mb-4 opacity-75" />
                  <p>Click to preview your clip</p>
                </div>
              </div>
              
              <div className="flex items-center justify-between text-sm text-gray-600">
                <span>Duration: 1:23</span>
                <span>Resolution: 1080p</span>
                <span>Size: 15.2 MB</span>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-center space-x-4">
            <Button size="lg" variant="outline">
              <Download className="w-5 h-5 mr-2" />
              Download Video
            </Button>
            <Button size="lg" onClick={() => window.location.href = '/publish'}>
              <ArrowRight className="w-5 h-5 mr-2" />
              Continue to Publishing
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm border-b border-blue-100">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold">ClipNarrate</span>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">Processing...</span>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto">
          {/* Progress Overview */}
          <div className="text-center mb-12">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">
              Creating Your Viral Clip
            </h1>
            <p className="text-xl text-gray-600 mb-8">
              Our AI is hard at work transforming your video into an engaging commentary clip
            </p>

            {/* Overall Progress Bar */}
            <div className="max-w-md mx-auto">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Overall Progress</span>
                <span className="text-sm text-gray-600">{Math.min(100, Math.floor(overallProgress))}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div 
                  className="bg-primary h-3 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${Math.min(100, overallProgress)}%` }}
                />
              </div>
              
              {estimatedCompletion && (
                <p className="text-sm text-gray-500 mt-2">
                  Estimated completion: {estimatedCompletion.toLocaleTimeString()}
                </p>
              )}
            </div>
          </div>

          {/* Processing Steps */}
          <div className="grid gap-6">
            {steps.map((step) => (
              <Card 
                key={step.id} 
                className={cn(
                  "transition-all duration-300",
                  step.status === 'processing' && "border-primary shadow-lg",
                  step.status === 'completed' && "border-green-200 bg-green-50/50",
                  step.status === 'failed' && "border-red-200 bg-red-50/50"
                )}
              >
                <CardContent className="p-6">
                  <div className="flex items-center space-x-4">
                    {/* Step Icon */}
                    <div className="flex-shrink-0">
                      {getStepIcon(step)}
                    </div>

                    {/* Step Content */}
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-semibold text-gray-900">
                          {step.title}
                        </h3>
                        <div className="flex items-center space-x-2">
                          {step.status === 'completed' && step.actualTime && (
                            <span className="text-sm text-gray-500">
                              {formatTime(Math.floor(step.actualTime))}
                            </span>
                          )}
                          {step.status === 'pending' && (
                            <span className="text-sm text-gray-400">
                              Est. {formatTime(step.estimatedTime)}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <p className="text-gray-600 mb-3">
                        {step.description}
                      </p>

                      {/* Processing Animation for Current Step */}
                      {step.status === 'processing' && (
                        <div className="space-y-2">
                          <div className="flex items-center space-x-2">
                            <div className="flex space-x-1">
                              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                            </div>
                            <span className="text-sm text-primary font-medium">
                              Processing...
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Fun Facts Section */}
          <Card className="mt-12">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Zap className="w-5 h-5 text-yellow-500" />
                <span>While You Wait...</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="text-center">
                  <Video className="w-8 h-8 text-primary mx-auto mb-2" />
                  <h4 className="font-medium mb-1">Smart Clipping</h4>
                  <p className="text-sm text-gray-600">
                    Our AI analyzes 1000+ data points to find the most engaging moments
                  </p>
                </div>
                <div className="text-center">
                  <Mic className="w-8 h-8 text-primary mx-auto mb-2" />
                  <h4 className="font-medium mb-1">Voice Synthesis</h4>
                  <p className="text-sm text-gray-600">
                    Advanced neural networks create natural-sounding commentary
                  </p>
                </div>
                <div className="text-center">
                  <Settings className="w-8 h-8 text-primary mx-auto mb-2" />
                  <h4 className="font-medium mb-1">Auto Effects</h4>
                  <p className="text-sm text-gray-600">
                    Intelligent timing ensures effects enhance rather than distract
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
