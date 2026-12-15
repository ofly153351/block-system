import Link from "next/link";
import { appContent } from "./content";

export default function NotFound() {
  const content = appContent.notFound;

  return (
    <main className="not-found-page">
      <div className="not-found-content">
        <header className="not-found-brand" aria-label={appContent.brand}>
          <span className="brand-mark" aria-hidden="true">{appContent.brand.charAt(0).toUpperCase()}</span>
          <span className="brand-name">{appContent.brand}</span>
        </header>

        <section className="not-found-card" aria-labelledby="not-found-title">
          <div className="not-found-code" aria-hidden="true">{content.status}</div>
          <p className="not-found-eyebrow">{content.eyebrow}</p>
          <h1 id="not-found-title">{content.heading}</h1>
          <p className="not-found-description">{content.description}</p>
          <Link className="not-found-action" href="/login">{content.signInAction}</Link>
        </section>

        <footer className="auth-footer">{appContent.brand}<span>·</span>{content.footer}</footer>
      </div>
    </main>
  );
}
