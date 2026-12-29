import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MARGINALIA_ROUTE,
  getAllMarginaliaChapterParams,
  getMarginaliaChapter,
} from "@/lib/marginalia";
import MarginaliaReader from "@/components/MarginaliaReader";

export async function generateStaticParams() {
  return getAllMarginaliaChapterParams();
}

export async function generateMetadata({ params }) {
  const { slug, chapter } = await params;
  const data = getMarginaliaChapter(slug, chapter);
  if (!data) return {};
  return {
    title: `${data.chapter.title} — ${data.book.title}`,
    description: data.book.excerpt || data.book.subtitle,
  };
}

export default async function MarginaliaChapterPage({ params }) {
  const { slug, chapter } = await params;
  const data = getMarginaliaChapter(slug, chapter);
  if (!data) notFound();

  const { book, chapter: ch, contentHtml, prev, next } = data;
  const route = book.siteRoute || MARGINALIA_ROUTE;
  const isIt = String(book.lang || "en").toLowerCase().startsWith("it");
  const kicker =
    ch.kind === "appendix"
      ? isIt
        ? "Appendice"
        : "Appendix"
      : ch.kind === "references"
        ? isIt
          ? "Bibliografia"
          : "Bibliography"
        : null;
  const partWord = isIt ? "Parte" : "Part";

  return (
    <MarginaliaReader
      book={book}
      routeBase={route}
      backHref={`/${route}`}
      activeChapterSlug={ch.slug}
      headings={ch.headings || []}
    >
      <header className="mg-chapter-header">
        <div>
          {ch.part && (
            <span className="mg-chapter-part">
              {partWord}
              {ch.part.number ? ` ${ch.part.number}` : ""} · {ch.part.title}
            </span>
          )}
          {kicker && <span className="mg-chapter-kicker">{kicker}</span>}
          <h1>{ch.title}</h1>
        </div>
        {ch.number && <span className="mg-chapter-big-num">{ch.number}</span>}
      </header>

      <article
        className="mg-prose"
        dangerouslySetInnerHTML={{ __html: contentHtml }}
      />

      <nav className="mg-pager" aria-label="Chapter navigation">
        {prev ? (
          <Link className="mg-pager-link" href={`/${route}/${book.slug}/${prev.slug}`}>
            <span className="mg-pager-dir">← Previous</span>
            <span>{prev.title}</span>
          </Link>
        ) : (
          <Link className="mg-pager-link" href={`/${route}/${book.slug}`}>
            <span className="mg-pager-dir">← Cover</span>
            <span>{book.title}</span>
          </Link>
        )}

        {next ? (
          <Link
            className="mg-pager-link mg-pager-link--next"
            href={`/${route}/${book.slug}/${next.slug}`}
          >
            <span className="mg-pager-dir">Next →</span>
            <span>{next.title}</span>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </MarginaliaReader>
  );
}
