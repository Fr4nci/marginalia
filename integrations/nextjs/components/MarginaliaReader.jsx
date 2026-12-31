"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";

const THEME_KEY = "marginalia-theme";
const THEME_EVENT = "marginalia-theme-change";

function subscribeTheme(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(THEME_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(THEME_EVENT, handler);
  };
}

function getThemeSnapshot(defaultTheme) {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return defaultTheme;
}

/**
 * Self-contained Marginalia reader shell (zero Tailwind dependency).
 * Requires `marginalia.css` and `katex/dist/katex.min.css` imported in your root layout.
 */
export default function MarginaliaReader({
  book,
  routeBase = "notes",
  backHref = "/notes",
  backLabel = "← all notes",
  activeChapterSlug = null,
  headings = [],
  children,
}) {
  const defaultTheme = book.defaultWebTheme === "light" ? "light" : "dark";
  const theme = useSyncExternalStore(
    subscribeTheme,
    () => getThemeSnapshot(defaultTheme),
    () => defaultTheme
  );

  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState(null);
  const sidebarRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const onOutside = (e) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        setMobileOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (!headings || headings.length === 0) return;
    const ids = headings.map((h) => h.id);
    const visible = new Set();

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        });
        const first = ids.find((id) => visible.has(id));
        if (first) setActiveHeadingId(first);
      },
      { rootMargin: "-80px 0px -65% 0px", threshold: 0 }
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [headings]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(THEME_KEY, next);
      window.dispatchEvent(new Event(THEME_EVENT));
    } catch {
      // ignore
    }
  };

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const route = book.siteRoute || routeBase;
  const pdfHref = book.pdfFile ? `${basePath}/${route}/${book.slug}/${book.pdfFile}` : null;
  const isIt = String(book.lang || "en").toLowerCase().startsWith("it");
  const partWord = isIt ? "Parte" : "Part";
  const tocToggleLabel = isIt
    ? mobileOpen
      ? "Chiudi"
      : "Capitoli"
    : mobileOpen
      ? "Hide TOC"
      : "Chapters";
  const chapters = book.chapters || [];

  return (
    <div className="mg-book-shell" data-book-theme={theme}>
      <aside ref={sidebarRef} className="mg-sidebar">
        <div className="mg-sidebar-head">
          {backHref && (
            <Link
              href={backHref}
              style={{
                display: "block",
                fontFamily: '"IBM Plex Mono", ui-monospace, monospace',
                fontSize: "0.7rem",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--sb-muted)",
                textDecoration: "none",
              }}
            >
              {backLabel}
            </Link>
          )}
          <Link
            href={`/${route}/${book.slug}`}
            className="mg-book-link"
            style={{ marginTop: "0.45rem" }}
          >
            {book.title}
          </Link>
          <div className="mg-sidebar-actions">
            <button
              type="button"
              className="mg-theme-btn"
              onClick={toggleTheme}
              aria-label="Toggle light or dark reading theme"
            >
              {theme === "dark" ? "☀ Light" : "☾ Dark"}
            </button>
            {pdfHref && (
              <a className="mg-pdf-btn" href={pdfHref} download>
                PDF ↓
              </a>
            )}
            {book.repoUrl && (
              <a
                className="mg-repo-btn"
                href={book.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {book.repoLabel || "Repo"} ↗
              </a>
            )}
            <button
              type="button"
              className="mg-theme-btn mg-mobile-toc-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-expanded={mobileOpen}
              aria-controls="mg-sidebar-nav"
            >
              {tocToggleLabel}
            </button>
          </div>
        </div>

        <nav
          id="mg-sidebar-nav"
          aria-label="Book table of contents"
          className={mobileOpen ? "mg-sidebar-nav is-open" : "mg-sidebar-nav"}
        >
          <ul className="mg-ch-list">
            {chapters.map((ch, idx) => {
              const isActive = ch.slug === activeChapterSlug;
              const prevPartKey = idx > 0 ? chapters[idx - 1]?.part?.key || null : null;
              const showPart = Boolean(ch.part && ch.part.key !== prevPartKey);
              const label = ch.part?.number ? `${partWord} ${ch.part.number} · ` : "";
              return [
                showPart ? (
                  <li key={`part-${ch.part.key}`} className="mg-part-divider">
                    {label}
                    {ch.part.title}
                  </li>
                ) : null,
                <li
                  key={ch.slug}
                  className={isActive ? "mg-ch-item is-active" : "mg-ch-item"}
                >
                  <Link
                    href={`/${route}/${book.slug}/${ch.slug}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className="mg-ch-num">
                      {ch.number || (ch.kind === "references" ? "∎" : "—")}
                    </span>
                    <span>{ch.title}</span>
                  </Link>

                  {isActive && headings.length > 0 && (
                    <ul className="mg-sec-list">
                      {headings.map((h) => (
                        <li
                          key={h.id}
                          className={`mg-sec-item mg-sec-item--h${h.level}`}
                        >
                          <a
                            href={`#${h.id}`}
                            className={activeHeadingId === h.id ? "is-active" : ""}
                            onClick={(e) => {
                              e.preventDefault();
                              setMobileOpen(false);
                              const target = document.getElementById(h.id);
                              if (target) {
                                target.scrollIntoView({ behavior: "smooth", block: "start" });
                                setActiveHeadingId(h.id);
                              }
                            }}
                          >
                            {h.number && <span className="mg-sec-badge">{h.number}</span>}
                            <span>{h.text}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>,
              ];
            })}
          </ul>
        </nav>
      </aside>

      <main className="mg-main">{children}</main>
    </div>
  );
}
