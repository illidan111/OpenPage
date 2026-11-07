import { Download, Laptop, Sparkles } from 'lucide-react'
import editorScreenshot from '../docs/design/editor-first-run.jpg'
import './about.css'

type AboutPageProps = {
  onOpenEditor: () => void
}

const explanations = [
  {
    title: 'Saved on your device',
    body: 'Work stays in this browser. Download a project ZIP for a portable backup.',
    Icon: Laptop,
  },
  {
    title: 'Your AI, your workflow',
    body: 'Give your agent the project and its format guide. Import the updated ZIP to keep editing.',
    Icon: Sparkles,
  },
  {
    title: 'Take the whole site',
    body: 'Export HTML, CSS, and images for any static host. No built-in hosting or form delivery.',
    Icon: Download,
  },
]

export function AboutPage({ onOpenEditor }: AboutPageProps) {
  return (
    <main className="about-page">
      <header className="about-header">
        <div className="about-brand" aria-label="OpenPage">
          <span className="about-brand-mark" aria-hidden="true" />
          <span>OpenPage</span>
        </div>
        <button className="about-open-button" type="button" onClick={onOpenEditor}>
          Open editor
        </button>
      </header>

      <section className="about-hero" aria-labelledby="about-heading">
        <div className="about-copy">
          <h1 id="about-heading">Build a site.<br />Keep it yours.</h1>
          <p>A free, open-source visual builder for small websites. Edit sections, work with your own AI agent, and download the complete project.</p>
          <button className="about-open-button about-open-button-large" type="button" onClick={onOpenEditor}>
            Open editor
          </button>
        </div>
        <figure className="about-screenshot-frame">
          <img
            className="about-screenshot"
            src={editorScreenshot}
            alt="OpenPage editor showing the Sunday Coffee project"
          />
        </figure>
      </section>

      <section className="about-explanations" aria-label="How OpenPage works">
        {explanations.map(({ title, body, Icon }) => (
          <article className="about-explanation" key={title}>
            <Icon className="about-explanation-icon" aria-hidden="true" strokeWidth={1.7} />
            <h2>{title}</h2>
            <p>{body}</p>
          </article>
        ))}
      </section>

      <footer className="about-footer">
        <strong>No account. No API key. Your files stay yours.</strong>
        <span>OpenPage · MIT licensed</span>
      </footer>
    </main>
  )
}
