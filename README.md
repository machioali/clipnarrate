# ClipNarrate 🎬✨

**AI-Powered Video Commentary Platform** - Transform your videos into engaging commentary clips with AI voiceover and automatic editing.

## 🚀 Features

- **Smart Video Upload**: Support for direct uploads and YouTube URL imports
- **AI Commentary Generation**: Intelligent commentary script generation and voiceover
- **Advanced Video Editor**: Timeline-based editor with AI commands and 10+ editing tools
- **Multi-Platform Publishing**: Auto-post to YouTube Shorts, TikTok, Instagram Reels
- **Country Targeting**: Choose specific countries for optimal engagement
- **Real-time Processing**: Track video processing with live progress updates
- **Dashboard Analytics**: Comprehensive stats and performance tracking

## 🛠️ Tech Stack

- **Frontend**: Next.js 15, React 18, TypeScript
- **Styling**: Tailwind CSS with custom blue/white theme
- **Backend**: Firebase/Firestore
- **UI Components**: Radix UI primitives with custom components
- **Icons**: Lucide React
- **Deployment**: Vercel (recommended)

## 📋 Prerequisites

- Node.js 18.0 or later
- npm or yarn
- Firebase account
- Git

## ⚡ Quick Start

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd ClipNarrate
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.local.example .env.local
   ```
   
   Edit `.env.local` with your Firebase configuration:
   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=your_firebase_api_key_here
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```

5. **Open your browser**
   Navigate to [http://localhost:3000](http://localhost:3000)

## 📁 Project Structure

```
ClipNarrate/
├── src/
│   ├── app/                 # Next.js App Router pages
│   │   ├── page.tsx        # Landing page with upload & chat
│   │   ├── editor/         # Video editor with AI commands
│   │   ├── processing/     # Processing status page
│   │   ├── publish/        # Publishing options
│   │   ├── dashboard/      # User dashboard
│   │   ├── pricing/        # Pricing plans
│   │   └── globals.css     # Global styles
│   ├── components/
│   │   └── ui/            # Reusable UI components
│   ├── lib/               # Utility functions
│   ├── types/             # TypeScript definitions
│   └── ...
├── public/                # Static assets
└── ...
```

## 🎯 Key Pages & Features

### 1. **Landing Page** (`/`)
- Video upload (file or YouTube URL)
- ChatGPT-style interface for style description
- Real-time validation and user guidance

### 2. **Video Editor** (`/editor`)
- Timeline-based editing interface
- AI command input (e.g., "add woosh at 0:15")
- 10+ editing tools: transitions, sound FX, zoom, circles, text, etc.
- Voice over script editor with multiple voice styles
- Real-time preview

### 3. **Processing Page** (`/processing`)
- Live progress tracking with 6 processing steps
- Estimated completion times
- Fun facts and educational content while waiting

### 4. **Publishing Page** (`/publish`)
- Multi-platform selection (YouTube, TikTok, Instagram, Twitter)
- Country targeting with optimal posting times
- Content details (title, description, tags)
- Scheduling options

### 5. **Dashboard** (`/dashboard`)
- Performance analytics and stats
- Content library with filtering
- Recent activity and engagement metrics

## 🎨 Design System

The app uses a consistent **blue and white theme** with:
- Primary blue: `hsl(221.2 83.2% 53.3%)`
- Clean card-based layouts
- Smooth transitions and hover effects
- Responsive design for all screen sizes

## 🔧 Development

### Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint

### Environment Setup

The app requires Firebase configuration. Create a Firebase project and enable:
- Firestore Database
- Authentication
- Cloud Storage

### Adding New Features

1. Create new pages in `src/app/[page-name]/`
2. Add reusable components in `src/components/ui/`
3. Define types in `src/types/`
4. Add utilities in `src/lib/`

## 🚀 Deployment

### Vercel (Recommended)

1. Push your code to GitHub
2. Connect your repository to Vercel
3. Add environment variables in Vercel dashboard
4. Deploy!

### Manual Deployment

```bash
npm run build
npm run start
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Commit changes: `git commit -m 'Add new feature'`
4. Push to branch: `git push origin feature/new-feature`
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License.

## 🆘 Support

For support, email support@clipnarrate.com or join our Discord community.

---

**Made with ❤️ for content creators worldwide**
