// Map a content file in this repo to the URL path Docusaurus serves it at.
// It follows Docusaurus's own slug rules, so front matter `id` and `slug`
// count, and folder notes such as index.md resolve to the folder's URL.
// Returns null for files that do not become a page (partials, non-content).

import { readFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";

// Content roots, as configured in docusaurus.config.ts.
const DOCS_ROOTS = [
  { dir: "docs", base: "/" },
  { dir: "capo", base: "/capo/" },
  { dir: "scope", base: "/scope/" },
];
const BLOG = { dir: "blog", base: "/blog/" };
const PAGES = { dir: "src/pages", base: "/" };

const CONTENT = /\.mdx?$/;
const PAGE = /\.(mdx?|[jt]sx?)$/;

// Docusaurus strips number prefixes such as "01-" or "1." from doc file and folder names.
const stripNumberPrefix = (name) => name.replace(/^\d+[-_.]\s*/, "");

// Joins URL parts and gives the result one leading and one trailing slash
// (the site sets trailingSlash: true).
function join(...parts) {
  const joined = parts.join("/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
  return joined ? `/${joined}/` : "/";
}

function frontMatter(file, read) {
  try {
    return matter(read(file)).data ?? {};
  } catch {
    return {};
  }
}

// A slug that starts with "/" counts from the plugin root; any other slug
// counts from the file's folder.
function resolveSlug(base, dirName, slug) {
  return String(slug).startsWith("/") ? join(base, slug) : join(base, dirName, slug);
}

function docUrl(root, rel, fm) {
  const dirParts = path.posix.dirname(rel).split("/").filter((p) => p && p !== ".");
  const dirName = dirParts.map(stripNumberPrefix).join("/");
  const fileName = stripNumberPrefix(path.posix.basename(rel).replace(CONTENT, ""));
  if (fm.slug !== undefined) return resolveSlug(root.base, dirName, fm.slug);
  const parent = dirParts.length ? stripNumberPrefix(dirParts.at(-1)) : "";
  // index.md, README.md and a file named after its folder serve at the
  // folder's URL, even when they set an id.
  const isCategoryIndex =
    /^(index|readme)$/i.test(fileName) || (parent && fileName.toLowerCase() === parent.toLowerCase());
  if (isCategoryIndex) return join(root.base, dirName);
  return join(root.base, dirName, fm.id ?? fileName);
}

function blogUrl(rel, fm) {
  if (fm.slug !== undefined) return join(BLOG.base, fm.slug);
  // Without a slug, Docusaurus uses the dated name: 2026-02-12-name → /blog/2026/02/12/name/.
  const name = rel.replace(/\/index\.mdx?$/, "").replace(CONTENT, "");
  const m = name.match(/^(\d{4})-(\d{2})-(\d{2})-(.+)$/);
  return m ? join(BLOG.base, m[1], m[2], m[3], m[4]) : join(BLOG.base, name);
}

function pageUrl(rel) {
  const noExt = rel.replace(PAGE, "");
  return join(PAGES.base, noExt.replace(/(^|\/)index$/, ""));
}

/**
 * @param {string} file repo-relative path, e.g. "docs/instrument/component/redis.md"
 * @param {(f: string) => string} [read] reads a file; tests pass a stub
 * @returns {string | null} URL path such as "/instrument/component/collecting-redis-telemetry/"
 */
export function fileToUrlPath(file, read = (f) => readFileSync(f, "utf8")) {
  const f = file.replace(/\\/g, "/");
  // Files and folders that start with "_" are partials or config, not pages.
  if (f.split("/").some((part) => part.startsWith("_"))) return null;

  if (f.startsWith(`${PAGES.dir}/`)) {
    return PAGE.test(f) ? pageUrl(f.slice(PAGES.dir.length + 1)) : null;
  }
  if (!CONTENT.test(f)) return null;

  const root = DOCS_ROOTS.find((r) => f.startsWith(`${r.dir}/`));
  const isBlog = f.startsWith(`${BLOG.dir}/`);
  if (!root && !isBlog) return null;
  const fm = frontMatter(f, read);
  // Drafts are not built, and unlisted pages are kept out of search.
  if (fm.draft === true || fm.unlisted === true) return null;
  return isBlog ? blogUrl(f.slice(BLOG.dir.length + 1), fm) : docUrl(root, f.slice(root.dir.length + 1), fm);
}
