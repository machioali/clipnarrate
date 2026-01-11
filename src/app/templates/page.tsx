import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const templates = [
  {
    name: 'YouTube commentary breakdown',
    description: 'Turn a full video into 5–10 short commentary clips with hooks, context, and takeaways.',
  },
  {
    name: 'Reaction highlights',
    description: 'Pull out the funniest or most surprising reactions for shorts and social content.',
  },
  {
    name: 'Educational explainer',
    description: 'Summarize key concepts from lectures, demos, or tutorials into clear commentary snippets.',
  },
]

export default function TemplatesPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full px-6 lg:px-16 xl:px-24 py-16">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl mb-6">Templates</h1>
        <p className="text-sm text-muted-foreground max-w-2xl mb-8">
          Use these starting points when you describe what kind of commentary clip you want to create. You can always
          refine the style inside the editor.
        </p>
        <div className="grid gap-6 md:grid-cols-3">
          {templates.map((tpl) => (
            <Card key={tpl.name} className="h-full">
              <CardHeader>
                <CardTitle className="text-base">{tpl.name}</CardTitle>
                <CardDescription>{tpl.description}</CardDescription>
              </CardHeader>
              <CardContent></CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}

