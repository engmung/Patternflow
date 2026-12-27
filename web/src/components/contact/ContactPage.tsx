import Link from "next/link";

const contactEmail = "contact@patternflow.work";
const instagramUrl = "https://www.instagram.com/patternflow.work/";

// Search results and link previews show this line too (app/contact/page.tsx).
export const contactLine =
  "We're open to exhibitions and commissions, and to working with other artists.";

export default function ContactPage() {
  return (
    <main className="business-page">
      <header className="business-head">
        <Link className="business-lockup" href="/" prefetch={false}>
          Patternflow
        </Link>
        <div className="business-meta">Contact / 2026</div>
      </header>

      <section className="business-panel">
        <header className="business-hero">
          <div>
            <h1>Get in touch.</h1>
            <p>{contactLine}</p>
          </div>
        </header>

        <section className="business-contact-block">
          <span className="pf-kicker">Write to us</span>
          <div className="business-contact-links">
            <a className="business-email" href={`mailto:${contactEmail}`}>
              {contactEmail}
            </a>
            <a
              className="business-email"
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram
            </a>
          </div>
          {/* Only the trade for promotion is turned down. PCBWay sponsors our
              boards, and people who helped have been sent one as a gift. */}
          <p>
            We don&apos;t send free units for promotion, and we don&apos;t pay
            for it either.
          </p>
        </section>
      </section>
    </main>
  );
}
