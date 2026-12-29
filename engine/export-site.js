import fs from "node:fs";
import path from "node:path";

function copyRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

export function exportToNextSite(cfg, siteDir) {
  const bundleDir = path.join(cfg.rootDir, "dist", "bundle");
  if (!fs.existsSync(path.join(bundleDir, "book.json"))) {
    throw new Error(`Site bundle not found at ${bundleDir}. Run 'npm run build' first.`);
  }
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(path.join(absSite, "package.json"))) {
    throw new Error(`Target directory does not look like a Node.js/Next.js site: ${absSite}`);
  }

  const route = String(cfg.site_route || "notes").replace(/^\/+|\/+$/g, "") || "notes";
  const contentDest = path.join(absSite, "content", route, cfg.slug);
  const publicDest = path.join(absSite, "public", route, cfg.slug);

  fs.rmSync(contentDest, { recursive: true, force: true });
  fs.rmSync(publicDest, { recursive: true, force: true });
  fs.mkdirSync(path.join(contentDest, "chapters"), { recursive: true });
  fs.mkdirSync(publicDest, { recursive: true });

  fs.copyFileSync(path.join(bundleDir, "book.json"), path.join(contentDest, "book.json"));
  copyRecursive(path.join(bundleDir, "chapters"), path.join(contentDest, "chapters"));
  copyRecursive(path.join(bundleDir, "assets"), publicDest);

  console.log(`[export] Exported content -> ${contentDest}`);
  console.log(`[export] Exported assets  -> ${publicDest}`);
}

export function removeFromNextSite(slug, siteDir, route = "notes") {
  const absSite = path.resolve(siteDir);
  if (!fs.existsSync(path.join(absSite, "package.json"))) {
    throw new Error(`Target directory does not look like a Node.js/Next.js site: ${absSite}`);
  }

  const cleanRoute = String(route || "notes").replace(/^\/+|\/+$/g, "") || "notes";
  const contentDest = path.join(absSite, "content", cleanRoute, slug);
  const publicDest = path.join(absSite, "public", cleanRoute, slug);

  let removedAny = false;
  for (const target of [contentDest, publicDest]) {
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true });
      console.log(`[remove] Removed -> ${target}`);
      removedAny = true;
    } else {
      console.log(`[remove] Not found (already absent) -> ${target}`);
    }
  }
  if (!removedAny) {
    console.log(`[remove] Nothing to remove for slug "${slug}".`);
  }
}
