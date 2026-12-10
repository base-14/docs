#!/usr/bin/env node
// After `docusaurus build`: point each page at its markdown copy, so agents that read
// <link rel="alternate" type="text/markdown"> can fetch clean text instead of HTML.
// docusaurus-plugin-llms writes the copies (generateMarkdownFiles), e.g. /instrument/x/
// has /instrument/x.md. Pages without a copy (the ignored API schema pages) get no tag.
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve(process.argv[2] ?? "build");
let tagged = 0;
let twins = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name === "index.html") tag(full);
  }
}

function tag(htmlFile) {
  const routeDir = path.dirname(htmlFile);
  if (routeDir === outDir) return;
  const twin = `${routeDir}.md`;
  if (!fs.existsSync(twin)) return;
  twins += 1;
  const href = `/${path.relative(outDir, twin).split(path.sep).join("/")}`;
  const html = fs.readFileSync(htmlFile, "utf8");
  if (html.includes('type="text/markdown"')) return;
  const link = `<link rel="alternate" type="text/markdown" href="${href}">`;
  fs.writeFileSync(htmlFile, html.replace("</head>", `${link}</head>`));
  tagged += 1;
}

walk(outDir);
process.stdout.write(`[markdown-alternates] ${tagged} pages tagged (${twins} markdown copies found)\n`);
