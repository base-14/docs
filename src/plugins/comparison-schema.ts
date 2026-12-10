import type { Plugin } from '@docusaurus/types';
import * as fs from 'fs';
import * as path from 'path';

// Adds Article and BreadcrumbList JSON-LD to the comparison and cost pages in src/pages.
//
// Dates come from front matter, not git: `date_published` is when the page first went
// live and `last_update.date` is its last content change (title-only edits don't count).
// The same last_update date drives the visible "Last updated" row and the sitemap
// lastmod, so all three agree. A page without both dates fails the build, so a new page
// can't silently fall back to the date of its latest commit.

const SITE = 'https://docs.base14.io';
const ORG = { '@id': 'https://base14.io/#organization' };

type PageMeta = { file: string; route: string; title: string; description: string; published: string; modified: string };

function frontMatter(src: string): string {
  const m = src.match(/^---\n([\s\S]*?)\n---/);
  return m ? m[1] : '';
}

function field(fm: string, key: string): string | undefined {
  const m = fm.match(new RegExp(`^${key}:\\s*"?([^"\\n]+)"?\\s*$`, 'm'));
  return m?.[1].trim();
}

function readPages(siteDir: string): PageMeta[] {
  const dir = path.join(siteDir, 'src/pages');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => {
      const fm = frontMatter(fs.readFileSync(path.join(dir, f), 'utf8'));
      const modified = fm.match(/^last_update:\s*\n\s+date:\s*(\S+)/m)?.[1];
      const published = field(fm, 'date_published');
      if (!modified || !published) {
        throw new Error(
          `src/pages/${f} needs date_published and last_update.date front matter ` +
            '(see src/plugins/comparison-schema.ts).',
        );
      }
      return {
        file: f,
        route: `/${f.replace(/\.mdx$/, '')}/`,
        title: field(fm, 'title') ?? f,
        description: field(fm, 'description') ?? '',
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
