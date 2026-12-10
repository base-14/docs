#!/usr/bin/env node
// Title and description length gate for search snippets.
//
// Checks:
//   - frontmatter `title` <= 51 chars (the " | base14" suffix brings it to 60)
//   - frontmatter `description` between 110 and 160 chars
//   - rendered <title> in build/**/index.html <= 60 chars (skipped if build/ is missing)
//
// Pages that already broke a rule when the gate landed are listed, with their exact
// current string, in scripts/seo/seo-baseline.json. A listed page only warns while
// its string is unchanged; edit the title or description and it must pass. New pages
// must pass. The baseline should only shrink: rerun with --write-baseline after fixing
// pages, never to hide a new violation.
//
//   node scripts/seo/check-seo.mjs                 # check
//   node scripts/seo/check-seo.mjs --write-baseline
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASELINE = path.join(ROOT, "scripts/seo/seo-baseline.json");
const SOURCE_DIRS = ["docs", "src/pages"];
const TITLE_MAX = 51;
const DESC_MIN = 110;
const DESC_MAX = 160;
const RENDERED_MAX = 60;

const writeBaseline = process.argv.includes("--write-baseline");

function walk(dir, test, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, test, out);
    else if (test(entry.name)) out.push(full);
  }
  return out;
}

const clean = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

function decodeEntities(s) {
  // &amp; last, so "&amp;lt;" decodes to "&lt;" and not "<"
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

// key -> current string, for every violation found now
const violations = new Map();
const add = (key, value, message) => violations.set(key, { value, message });

for (const dir of SOURCE_DIRS) {
  for (const file of walk(path.join(ROOT, dir), (n) => /\.mdx?$/.test(n))) {
    const rel = path.relative(ROOT, file);
    let data;
    try {
      ({ data } = matter(fs.readFileSync(file, "utf8")));
    } catch {
      continue;
    }
    if (data.draft || data.unlisted) continue;
    const title = clean(data.title);
    const desc = clean(data.description);
    if (title && title.length > TITLE_MAX) {
      add(`title:${rel}`, title, `title is ${title.length} chars (max ${TITLE_MAX})`);
    }
    if (rel.startsWith("src/pages") && !title) continue;
    if (!desc) {
      add(`description:${rel}`, "", "description is missing");
    } else if (desc.length < DESC_MIN || desc.length > DESC_MAX) {
      add(
        `description:${rel}`,
        desc,
        `description is ${desc.length} chars (want ${DESC_MIN}-${DESC_MAX})`,
      );
    }
  }
}

const buildDir = path.join(ROOT, "build");
let builtChecked = false;
if (fs.existsSync(buildDir)) {
  builtChecked = true;
  for (const file of walk(buildDir, (n) => n === "index.html")) {
    const html = fs.readFileSync(file, "utf8");
    if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
    const m = html.match(/<title[^>]*>([^<]*)<\/title>/);
    if (!m) continue;
    const title = decodeEntities(m[1]);
    const route = "/" + path.relative(buildDir, path.dirname(file)).split(path.sep).join("/");
    if (title.length > RENDERED_MAX) {
      add(`rendered:${route}`, title, `rendered <title> is ${title.length} chars (max ${RENDERED_MAX})`);
    }
  }
}

if (writeBaseline) {
  const out = {};
  for (const [key, { value }] of [...violations].sort()) out[key] = value;
  fs.writeFileSync(BASELINE, JSON.stringify(out, null, 2) + "\n");
  console.log(`[check-seo] wrote ${violations.size} baseline entries to ${path.relative(ROOT, BASELINE)}`);
  process.exit(0);
}

const baseline = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")) : {};
const failures = [];
let warned = 0;
for (const [key, { value, message }] of violations) {
  if (Object.hasOwn(baseline, key) && baseline[key] === value) warned++;
  else failures.push(`${key}: ${message}\n    "${value}"`);
}
const stale = Object.keys(baseline).filter((k) => !violations.has(k)).length;

if (!builtChecked) console.warn("[check-seo] build/ not found: rendered <title> check skipped");
console.log(
  `[check-seo] ${violations.size} over-limit (${warned} known in baseline), ` +
    `${failures.length} new, ${stale} baseline entries now fixed`,
);
if (stale) console.log("[check-seo] run with --write-baseline to drop fixed entries");
if (failures.length) {
  console.error("[check-seo] new or edited titles/descriptions that break the limits:");
  for (const f of failures) console.error("  " + f);
  process.exit(1);
}
