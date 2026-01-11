'use client'

import { useState } from 'react'
import { 
  Sparkles, Plus, Play, Eye, ThumbsUp, Share2, 
  TrendingUp, Calendar, Download, Settings,
  BarChart3, Video, Edit, Trash2,
  Youtube, Instagram, Twitter, Globe
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface Clip {
  id: string
  title: string
  thumbnail: string
  duration: string
  views: number
  likes: number
  shares: number
  platforms: string[]
  status: 'published' | 'scheduled' | 'draft' | 'processing'
  createdAt: Date
}

export default function DashboardPage() {
  const [selectedFilter, setSelectedFilter] = useState('all')
  
  const mockClips: Clip[] = [
    {
      id: '1',
      title: 'Epic Gaming Commentary - Mind Blown!',
      thumbnail: '/api/placeholder/300/400',
      duration: '1:23',
      views: 45200,
      likes: 2340,
      shares: 180,
      platforms: ['youtube', 'tiktok'],
      status: 'published',
      createdAt: new Date(2024, 11, 8)
    },
    {
      id: '2', 
      title: 'Reaction to Viral TikTok - Hilarious',
      thumbnail: '/api/placeholder/300/400',
      duration: '0:58',
      views: 12800,
      likes: 890,
      shares: 45,
      platforms: ['tiktok', 'instagram'],
      status: 'published',
      createdAt: new Date(2024, 11, 7)
    },
    {
      id: '3',
      title: 'Sports Highlights Commentary',
      thumbnail: '/api/placeholder/300/400', 
      duration: '2:15',
      views: 0,
      likes: 0,
      shares: 0,
      platforms: ['youtube'],
      status: 'scheduled',
      createdAt: new Date(2024, 11, 9)
    },
    {
      id: '4',
      title: 'Movie Review Breakdown',
      thumbnail: '/api/placeholder/300/400',
      duration: '1:45',
      views: 0,
      likes: 0,
      shares: 0,
      platforms: [],
      status: 'draft',
      createdAt: new Date(2024, 11, 9)
    }
  ]

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toString()
  }

  const getPlatformIcon = (platform: string) => {
    switch (platform) {
      case 'youtube': return <Youtube className="w-4 h-4 text-red-600" />
      case 'tiktok': return <Video className="w-4 h-4 text-black" />
      case 'instagram': return <Instagram className="w-4 h-4 text-pink-600" />
      case 'twitter': return <Twitter className="w-4 h-4 text-blue-500" />
      default: return <Globe className="w-4 h-4 text-gray-500" />
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'published': return 'text-green-600 bg-green-50'
      case 'scheduled': return 'text-blue-600 bg-blue-50'
      case 'draft': return 'text-gray-600 bg-gray-50'
      case 'processing': return 'text-yellow-600 bg-yellow-50'
      default: return 'text-gray-600 bg-gray-50'
    }
  }

  const totalViews = mockClips.reduce((sum, clip) => sum + clip.views, 0)
  const totalLikes = mockClips.reduce((sum, clip) => sum + clip.likes, 0)
  const publishedClips = mockClips.filter(clip => clip.status === 'published').length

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
              <span className="text-xl font-bold">ClipNarrate Dashboard</span>
            </div>
            <div className="flex items-center space-x-4">
              <Button variant="outline">
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
              <Button onClick={() => window.location.href = '/'}>
                <Plus className="w-4 h-4 mr-2" />
                Create New Clip
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-7xl mx-auto">
          {/* Welcome Section */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Welcome back! 👋
            </h1>
            <p className="text-gray-600">
              Here&apos;s your content performance and recent activity
            </p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Total Views</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {formatNumber(totalViews)}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                    <Eye className="w-6 h-6 text-blue-600" />
                  </div>
                </div>
                <div className="flex items-center mt-4">
                  <TrendingUp className="w-4 h-4 text-green-500 mr-1" />
                  <span className="text-sm text-green-500">+12.5% from last week</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Total Likes</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {formatNumber(totalLikes)}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-pink-100 rounded-lg flex items-center justify-center">
                    <ThumbsUp className="w-6 h-6 text-pink-600" />
                  </div>
                </div>
                <div className="flex items-center mt-4">
                  <TrendingUp className="w-4 h-4 text-green-500 mr-1" />
                  <span className="text-sm text-green-500">+8.2% from last week</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Published Clips</p>
                    <p className="text-2xl font-bold text-gray-900">{publishedClips}</p>
                  </div>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                    <Video className="w-6 h-6 text-green-600" />
                  </div>
                </div>
                <div className="flex items-center mt-4">
                  <Calendar className="w-4 h-4 text-gray-500 mr-1" />
                  <span className="text-sm text-gray-500">This month</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Avg. Engagement</p>
                    <p className="text-2xl font-bold text-gray-900">7.8%</p>
                  </div>
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                    <BarChart3 className="w-6 h-6 text-purple-600" />
                  </div>
                </div>
                <div className="flex items-center mt-4">
                  <TrendingUp className="w-4 h-4 text-green-500 mr-1" />
                  <span className="text-sm text-green-500">Above average</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Clips Section */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center space-x-2">
                  <Video className="w-5 h-5 text-primary" />
                  <span>Your Clips</span>
                </CardTitle>
                <div className="flex items-center space-x-2">
                  <Button
                    variant={selectedFilter === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedFilter('all')}
                  >
                    All
                  </Button>
                  <Button
                    variant={selectedFilter === 'published' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedFilter('published')}
                  >
                    Published
                  </Button>
                  <Button
                    variant={selectedFilter === 'draft' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedFilter('draft')}
                  >
                    Drafts
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {mockClips
                  .filter(clip => selectedFilter === 'all' || clip.status === selectedFilter)
                  .map((clip) => (
                    <div key={clip.id} className="border rounded-lg overflow-hidden hover:shadow-lg transition-all">
                      {/* Thumbnail */}
                      <div className="aspect-[9/16] bg-gray-900 relative">
                        <div className="absolute inset-0 flex items-center justify-center">
                          <Play className="w-12 h-12 text-white opacity-75" />
                        </div>
                        <div className="absolute top-2 left-2 bg-black/75 text-white text-xs px-2 py-1 rounded">
                          {clip.duration}
                        </div>
                        <div className="absolute top-2 right-2">
                          <div className={cn(
                            "text-xs px-2 py-1 rounded capitalize",
                            getStatusColor(clip.status)
                          )}>
                            {clip.status}
                          </div>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="p-4">
                        <h3 className="font-medium text-gray-900 mb-2 line-clamp-2">
                          {clip.title}
                        </h3>
                        
                        <div className="flex items-center space-x-4 text-sm text-gray-500 mb-3">
                          <div className="flex items-center space-x-1">
                            <Eye className="w-4 h-4" />
                            <span>{formatNumber(clip.views)}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <ThumbsUp className="w-4 h-4" />
                            <span>{formatNumber(clip.likes)}</span>
                          </div>
                          <div className="flex items-center space-x-1">
                            <Share2 className="w-4 h-4" />
                            <span>{formatNumber(clip.shares)}</span>
                          </div>
                        </div>

                        {/* Platforms */}
                        <div className="flex items-center space-x-2 mb-4">
                          {clip.platforms.map((platform) => (
                            <div key={platform} title={platform.charAt(0).toUpperCase() + platform.slice(1)}>
                              {getPlatformIcon(platform)}
                            </div>
                          ))}
                          {clip.platforms.length === 0 && (
                            <span className="text-xs text-gray-400">No platforms selected</span>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-gray-500">
                            {clip.createdAt.toLocaleDateString()}
                          </span>
                          <div className="flex items-center space-x-1">
                            <Button variant="ghost" size="sm">
                              <Edit className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm">
                              <Download className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>

              {mockClips.filter(clip => selectedFilter === 'all' || clip.status === selectedFilter).length === 0 && (
                <div className="text-center py-12">
                  <Video className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No clips found</h3>
                  <p className="text-gray-500 mb-6">Start creating your first viral commentary clip!</p>
                  <Button onClick={() => window.location.href = '/'}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create Your First Clip
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
