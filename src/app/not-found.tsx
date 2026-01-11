import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center p-8">
      <div className="max-w-xl text-center">
        <h1 className="text-3xl font-semibold">Page not found</h1>
        <p className="mt-3 text-gray-600">The page you’re looking for doesn’t exist.</p>
        <Link href="/" className="inline-block mt-6 px-4 py-2 rounded-md bg-black text-white">
          Go home
        </Link>
      </div>
    </main>
  )
}
