import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MARGINALIA_ROUTE,
  getAllMarginaliaBooks,
  getMarginaliaBook,
} from "@/lib/marginalia";
import MarginaliaReader from "@/components/MarginaliaReader";

export async function generateStaticParams() {
  return getAllMarginaliaBooks().map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const book = getMarginaliaBook(slug);
  if (!book) return {};
  return {
    title: book.title,
    description: book.excerpt || book.subtitle,
  };
}

export default async function MarginaliaCoverPage({ params }) {
  const { slug } = await params;
  const book = getMarginaliaBook(slug);
  if (!book) notFound();

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const route = book.siteRoute || MARGINALIA_ROUTE;
  const firstChapter = book.chapters?.[0];
  const pdfHref = book.pdfFile ? `${basePath}/${route}/${book.slug}/${book.pdfFile}` : null;
  const coverHref = book.coverFile ? `${basePath}/${route}/${book.slug}/${book.coverFile}` : null;
  const partWord = String(book.lang || "en").toLowerCase().startsWith("it")
    ? "Parte"
    : "Part";
  const chapters = book.chapters || [];
  const introHtml = book.frontpageIntroHtml || book.prefaceHtml;

  return (
    <MarginaliaReader book={book} routeBase={route} backHref={`/${route}`}>
      <section className="mg-cover">
        <div className="mg-cover-text">
          <p className="mg-eyebrow">
            {book.institution || "Lecture Notes"}
            {book.year ? ` · ${book.year}` : ""}
          </p>
          <h1 className="mg-cover-title">{book.title}</h1>
          {book.subtitle && <p className="mg-cover-subtitle">{book.subtitle}</p>}
          {book.authors?.length > 0 && (
            <p className="mg-cover-authors">{book.authors.join(" · ")}</p>
          )}
          {book.tags?.length > 0 && (
            <div className="mg-tags">
              {book.tags.map((tag) => (
                <span key={tag} className="mg-tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div className="mg-cover-actions">
            {firstChapter && (
              <Link
                className="mg-btn mg-btn--primary"
                href={`/${route}/${book.slug}/${firstChapter.slug}`}
              >
                Start reading →
              </Link>
            )}
            {pdfHref && (
              <a className="mg-btn" href={pdfHref} download>
                Download PDF
              </a>
            )}
            {book.repoUrl && (
              <a
                className="mg-btn mg-btn--ghost"
                href={book.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {book.repoLabel || "Repository"} ↗
              </a>
            )}
          </div>
        </div>

        {coverHref && (
          <div className="mg-cover-art">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverHref} alt={`${book.title} cover`} />
          </div>
        )}
      </section>

      {book.dedication && (
        <blockquote className="mg-dedication">{book.dedication}</blockquote>
      )}

      {introHtml && (
        <section className="mg-preface" style={{ marginTop: "2rem" }}>
          <h2
            style={{
              fontFamily: '"STIX Two Text", Georgia, serif',
              fontSize: "1.5rem",
              fontWeight: 700,
              marginBottom: "0.75rem",
            }}
          >
            {book.frontpageIntroTitle}
          </h2>
          <div
            className="mg-prose"
            dangerouslySetInnerHTML={{ __html: introHtml }}
          />
        </section>
      )}

      <section className="mg-cover-toc" style={{ marginTop: "2.5rem" }}>
        <h2
          style={{
            fontFamily: '"STIX Two Text", Georgia, serif',
            fontSize: "1.5rem",
            fontWeight: 700,
            marginBottom: "0.75rem",
          }}
        >
          Contents
        </h2>
        <ol>
          {chapters.map((ch, idx) => {
            const prevPartKey = idx > 0 ? chapters[idx - 1]?.part?.key || null : null;
            const showPart = Boolean(ch.part && ch.part.key !== prevPartKey);
            const label = ch.part?.number ? `${partWord} ${ch.part.number} · ` : "";
            return [
              showPart ? (
                <li key={`part-${ch.part.key}`} className="mg-toc-part">
                  {label}
                  {ch.part.title}
                </li>
              ) : null,
              <li key={ch.slug}>
                <Link href={`/${route}/${book.slug}/${ch.slug}`}>
                  <span className="mg-toc-num">
                    {ch.number || (ch.kind === "references" ? "∎" : "•")}
                  </span>
                  <span>{ch.title}</span>
                </Link>
              </li>,
            ];
          })}
        </ol>
      </section>
    </MarginaliaReader>
  );
}
