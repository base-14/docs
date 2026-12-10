import type { Plugin } from '@docusaurus/types';
import * as fs from 'fs';
import * as path from 'path';
import matter from 'gray-matter';

// Adds Article and BreadcrumbList JSON-LD to the comparison and cost pages in src/pages.
//
// Dates come from front matter, not git: `date_published` is when the page first went
// live and `last_update.date` is its last content change (title-only edits don't count).
// The same last_update date drives the visible "Last updated" row and the sitemap
// lastmod, so all three agree. A page without both dates fails the build, so a new page
// can't silently fall back to the date of its latest commit.

const SITE = 'https://docs.base14.io';
const ORG = {
  '@type': 'Organization',
  '@id': 'https://base14.io/#organization',
  name: 'base14',
  url: 'https://base14.io',
};

type PageMeta = { file: string; route: string; title: string; description: string; published: string; modified: string };

// YAML turns an unquoted 2026-09-27 into a Date; quoted values stay strings.
function isoDate(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return undefined;
}

function readPages(siteDir: string): PageMeta[] {
  const dir = path.join(siteDir, 'src/pages');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => {
      const fm = matter(fs.readFileSync(path.join(dir, f), 'utf8')).data as Record<string, unknown>;
      const lastUpdate = fm.last_update as { date?: unknown } | undefined;
      const modified = isoDate(lastUpdate?.date);
      const published = isoDate(fm.date_published);
      if (!modified || !published) {
        throw new Error(
          `src/pages/${f} needs date_published and last_update.date front matter ` +
            '(see src/plugins/comparison-schema.ts).',
        );
      }
      return {
        file: f,
        route: `/${f.replace(/\.mdx$/, '')}/`,
        title: typeof fm.title === 'string' ? fm.title : f,
        description: typeof fm.description === 'string' ? fm.description : '',
        published,
        modified,
      };
    });
}

function schemas(p: PageMeta) {
  const url = `${SITE}${p.route}`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: p.title,
      description: p.description,
      datePublished: p.published,
      dateModified: p.modified,
      author: ORG,
      publisher: ORG,
      mainEntityOfPage: url,
      image: `${SITE}/img/base14-social-card.png`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'base14 Docs', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: p.title, item: url },
      ],
    },
  ];
}

export default function comparisonSchemaPlugin(context: { siteDir: string }): Plugin {
  return {
    name: 'comparison-schema',
    async loadContent() {
      // Fail early, before the build spends minutes rendering.
      readPages(context.siteDir);
    },
    async postBuild({ outDir }) {
      let count = 0;
      for (const p of readPages(context.siteDir)) {
        const file = path.join(outDir, p.route, 'index.html');
        if (!fs.existsSync(file)) continue;
        const html = fs.readFileSync(file, 'utf8');
        if (html.includes('"@type":"Article"')) continue;
        const tags = schemas(p)
          .map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`)
          .join('');
        fs.writeFileSync(file, html.replace('</head>', `${tags}</head>`));
        count += 1;
      }
      process.stdout.write(`[comparison-schema] Article + BreadcrumbList on ${count} pages\n`);
    },
  };
}
