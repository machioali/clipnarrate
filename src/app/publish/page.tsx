
'use client'

import { useState, type ElementType } from 'react'
import { 
  Sparkles, Globe, CheckCircle, 
  Youtube, Twitter, Instagram, Upload,
  ArrowRight, Download, Eye, Users, TrendingUp,
  Target, Hash, Play, Edit, Clock
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface Platform {
  id: string
  name: string
  icon: ElementType
  enabled: boolean
  connected: boolean
  requirements: string[]
}

interface Country {
  code: string
  name: string
  flag: string
  timezone: string
  bestTimes: string[]
}

export default function PublishPage() {
  const [selectedCountries, setSelectedCountries] = useState<string[]>(['US'])
  const [autoPublish, setAutoPublish] = useState(true)
  const [scheduledTime, setScheduledTime] = useState<string>('')
  const [title, setTitle] = useState('Amazing Commentary Clip - Must Watch!')
  const [description, setDescription] = useState('This incredible moment will blow your mind! Check out this amazing commentary breakdown.')
  const [tags, setTags] = useState('viral, commentary, react, gaming, funny')

  const [platforms, setPlatforms] = useState<Platform[]>([
    {
      id: 'youtube',
      name: 'YouTube Shorts',
      icon: Youtube,
      enabled: true,
      connected: false,
      requirements: ['Title (max 100 chars)', 'Description', 'Tags']
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      icon: Users,
      enabled: true,
      connected: false,
      requirements: ['Caption (max 150 chars)', 'Hashtags']
    },
    {
      id: 'instagram',
      name: 'Instagram Reels',
      icon: Instagram,
      enabled: false,
      connected: false,
      requirements: ['Caption', 'Hashtags', 'Cover image']
    },
    {
      id: 'twitter',
      name: 'Twitter/X',
      icon: Twitter,
      enabled: false,
      connected: false,
      requirements: ['Tweet text (max 280 chars)']
    }
  ])

  const countries: Country[] = [
    {
      code: 'US',
      name: 'United States',
      flag: '🇺🇸',
      timezone: 'EST',
      bestTimes: ['12:00 PM', '6:00 PM', '9:00 PM']
    },
    {
      code: 'UK',
      name: 'United Kingdom',
      flag: '🇬🇧',
      timezone: 'GMT',
      bestTimes: ['11:00 AM', '5:00 PM', '8:00 PM']
    },
    {
      code: 'CA',
      name: 'Canada',
      flag: '🇨🇦',
      timezone: 'EST',
      bestTimes: ['12:00 PM', '6:00 PM', '9:00 PM']
    },
    {
      code: 'AU',
      name: 'Australia',
      flag: '🇦🇺',
      timezone: 'AEST',
      bestTimes: ['10:00 AM', '4:00 PM', '7:00 PM']
    },
    {
      code: 'DE',
      name: 'Germany',
      flag: '🇩🇪',
      timezone: 'CET',
      bestTimes: ['11:00 AM', '5:00 PM', '8:00 PM']
    },
    {
      code: 'FR',
      name: 'France',
      flag: '🇫🇷',
      timezone: 'CET',
      bestTimes: ['11:00 AM', '5:00 PM', '8:00 PM']
    },
    {
      code: 'JP',
      name: 'Japan',
      flag: '🇯🇵',
      timezone: 'JST',
      bestTimes: ['8:00 AM', '12:00 PM', '9:00 PM']
    },
    {
      code: 'BR',
      name: 'Brazil',
      flag: '🇧🇷',
      timezone: 'BRT',
      bestTimes: ['11:00 AM', '4:00 PM', '8:00 PM']
    }
  ]

  const togglePlatform = (platformId: string) => {
    setPlatforms(prev => 
      prev.map(p => 
        p.id === platformId 
          ? { ...p, enabled: !p.enabled }
          : p
      )
    )
  }

  const connectPlatform = (platformId: string) => {
    setPlatforms(prev => 
      prev.map(p => 
        p.id === platformId 
          ? { ...p, connected: true }
          : p
      )
    )
  }

  const toggleCountry = (countryCode: string) => {
    setSelectedCountries(prev => 
      prev.includes(countryCode)
        ? prev.filter(c => c !== countryCode)
        : [...prev, countryCode]
    )
  }

  const getOptimalPostingTime = () => {
    if (selectedCountries.length === 0) return 'Select countries first'
    
    const now = new Date()
    const currentHour = now.getHours()
    
    // Simple algorithm to suggest best time based on selected countries
    if (selectedCountries.includes('US')) {
      if (currentHour < 12) return '6:00 PM EST (Peak US time)'
      return '9:00 PM EST (Prime time US)'
    }
    
    return '6:00 PM Local Time (Recommended)'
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
              <Button variant="outline">
                <Eye className="w-4 h-4 mr-2" />
                Preview
              </Button>
              <Button variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Download
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Page Header */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">
              Publish Your Viral Clip
            </h1>
            <p className="text-xl text-gray-600">
              Choose your platforms, target audience, and scheduling preferences
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column - Video Preview */}
            <div className="lg:col-span-1">
              <Card className="sticky top-8">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Play className="w-5 h-5 text-primary" />
                    <span>Your Clip</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="aspect-[9/16] bg-black rounded-lg mb-4 flex items-center justify-center">
                    <div className="text-center text-white">
                      <Play className="w-12 h-12 mx-auto mb-2 opacity-75" />
                      <p className="text-sm">Preview your clip</p>
                    </div>
                  </div>
                  
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Duration:</span>
                      <span className="font-medium">1:23</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Resolution:</span>
                      <span className="font-medium">1080x1920</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Size:</span>
                      <span className="font-medium">15.2 MB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Format:</span>
                      <span className="font-medium">MP4</span>
                    </div>
                  </div>

                  <Button 
                    variant="outline" 
                    className="w-full mt-4"
                    onClick={() => window.location.href = '/editor'}
                  >
                    <Edit className="w-4 h-4 mr-2" />
                    Edit Clip
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Publishing Options */}
            <div className="lg:col-span-2 space-y-6">
              {/* Platforms Selection */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Upload className="w-5 h-5 text-primary" />
                    <span>Publishing Platforms</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {platforms.map((platform) => {
                      const Icon = platform.icon
                      return (
                        <div
                          key={platform.id}
                          className={cn(
                            "border rounded-lg p-4 cursor-pointer transition-all",
                            platform.enabled 
                              ? "border-primary bg-primary/5" 
                              : "border-gray-200 hover:border-gray-300"
                          )}
                          onClick={() => togglePlatform(platform.id)}
                        >
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center space-x-3">
                              <Icon className="w-6 h-6 text-gray-700" />
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                              {platform.enabled && (
                                <CheckCircle className="w-5 h-5 text-green-500" />
                              )}
                            </div>
                          </div>
                          
                          {platform.enabled && (
                            <div className="space-y-2">
                              {!platform.connected ? (
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    connectPlatform(platform.id)
                                  }}
                                >
                                  Connect Account
                                </Button>
                              ) : (
                                <div className="flex items-center space-x-1">
                                  <CheckCircle className="w-4 h-4 text-green-500" />
                                  <span className="text-sm text-green-700">Connected</span>
                                </div>
                              )}
                              
                              <div className="text-xs text-gray-500">
                                Requirements: {platform.requirements.join(', ')}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Target Countries */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Globe className="w-5 h-5 text-primary" />
                    <span>Target Audience Countries</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-600 mb-4">
                    Select countries where you want your content to be most visible
                  </p>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                    {countries.map((country) => (
                      <div
                        key={country.code}
                        className={cn(
                          "border rounded-lg p-3 cursor-pointer text-center transition-all hover:shadow-md",
                          selectedCountries.includes(country.code)
                            ? "border-primary bg-primary/5"
                            : "border-gray-200 hover:border-gray-300"
                        )}
                        onClick={() => toggleCountry(country.code)}
                      >
                        <div className="text-2xl mb-1">{country.flag}</div>
                        <div className="text-sm font-medium">{country.name}</div>
                        <div className="text-xs text-gray-500">{country.timezone}</div>
                        
                        {selectedCountries.includes(country.code) && (
                          <div className="mt-2 text-xs text-primary">
                            Best times: {country.bestTimes.join(', ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {selectedCountries.length > 0 && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-center space-x-2 mb-2">
                        <Target className="w-4 h-4 text-blue-600" />
                        <span className="text-sm font-medium text-blue-900">
                          Optimal Posting Time
                        </span>
                      </div>
                      <p className="text-blue-700 text-sm">
                        {getOptimalPostingTime()}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Content Details */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Edit className="w-5 h-5 text-primary" />
                    <span>Content Details</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">Title</label>
                    <Input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter an engaging title..."
                      maxLength={100}
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      {title.length}/100 characters
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Description</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe your video..."
                      rows={3}
                      className="w-full p-3 border border-gray-300 rounded-md resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      <Hash className="w-4 h-4 inline mr-1" />
                      Tags/Hashtags
                    </label>
                    <Input
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                      placeholder="viral, commentary, react, gaming..."
                    />
                    <div className="text-xs text-gray-500 mt-1">
                      Separate tags with commas
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Scheduling Options */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Clock className="w-5 h-5 text-primary" />
                    <span>Publishing Schedule</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center space-x-4">
                      <label className="flex items-center space-x-2">
                        <input
                          type="radio"
                          checked={autoPublish}
                          onChange={() => setAutoPublish(true)}
                          className="text-primary"
                        />
                        <span>Publish Now</span>
                      </label>
                      <label className="flex items-center space-x-2">
                        <input
                          type="radio"
                          checked={!autoPublish}
                          onChange={() => setAutoPublish(false)}
                          className="text-primary"
                        />
                        <span>Schedule for Later</span>
                      </label>
                    </div>

                    {!autoPublish && (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium mb-2">Date</label>
                          <Input
                            type="date"
                            min={new Date().toISOString().split('T')[0]}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-2">Time</label>
                          <Input
                            type="time"
                            value={scheduledTime}
                            onChange={(e) => setScheduledTime(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    {autoPublish && (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                        <div className="flex items-center space-x-2">
                          <TrendingUp className="w-4 h-4 text-green-600" />
                          <span className="text-sm font-medium text-green-900">
                            Publishing immediately for maximum reach
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Action Buttons */}
              <div className="flex justify-between">
                <Button variant="outline" size="lg">
                  Save as Draft
                </Button>
                
                <Button size="lg" className="bg-green-600 hover:bg-green-700">
                  <Upload className="w-5 h-5 mr-2" />
                  {autoPublish ? 'Publish Now' : 'Schedule Publication'}
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
