// Run: node --test scripts/seo/doc-url.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileToUrlPath } from "./doc-url.mjs";

// Builds a reader that returns the given front matter for any file.
const fm = (data = "") => () => `---\n${data}\n---\nBody`;

test("front matter id replaces the file name", () => {
  assert.equal(
    fileToUrlPath("docs/instrument/component/redis.md", fm("id: collecting-redis-telemetry")),
    "/instrument/component/collecting-redis-telemetry/",
  );
});

test("without id or slug the file name is used", () => {
  assert.equal(fileToUrlPath("docs/operate/apm/errors.md", fm("title: Errors")), "/operate/apm/errors/");
});

test("absolute slug counts from the plugin root", () => {
  assert.equal(
    fileToUrlPath(
      "docs/guides/ai-observability/patterns/agent-approval-gates.md",
      fm("slug: /guides/ai-observability/agent-approval-gates"),
    ),
    "/guides/ai-observability/agent-approval-gates/",
  );
  assert.equal(fileToUrlPath("docs/introduction.md", fm("slug: /")), "/");
});

test("relative slug counts from the file's folder", () => {
  assert.equal(fileToUrlPath("docs/guides/a.md", fm("slug: b")), "/guides/b/");
});

test("index.md serves at the folder URL even with an id", () => {
  assert.equal(
    fileToUrlPath("docs/instrument/infra/aws/index.md", fm("id: aws-monitoring-overview")),
    "/instrument/infra/aws/",
  );
});

test("a file named after its folder serves at the folder URL", () => {
  assert.equal(fileToUrlPath("docs/operate/logx/logx.md", fm()), "/operate/logx/");
});

test("number prefixes are stripped from folders and files", () => {
  assert.equal(fileToUrlPath("docs/01-start/02-install.md", fm()), "/start/install/");
});

test("other docs plugins keep their base path", () => {
  assert.equal(fileToUrlPath("capo/guides/audit.md", fm()), "/capo/guides/audit/");
  assert.equal(fileToUrlPath("scope/sdk/index.md", fm()), "/scope/sdk/");
});

test("blog posts use their slug, or the dated path without one", () => {
  assert.equal(
    fileToUrlPath("blog/2026-02-12-github-actions-observability/index.md", fm("slug: github-actions-observability")),
    "/blog/github-actions-observability/",
  );
  assert.equal(fileToUrlPath("blog/2026-02-12-some-post.md", fm()), "/blog/2026/02/12/some-post/");
});

test("pages map by path", () => {
  assert.equal(fileToUrlPath("src/pages/new-relic-pricing.mdx", fm()), "/new-relic-pricing/");
  assert.equal(fileToUrlPath("src/pages/index.tsx", fm()), "/");
});

test("drafts, unlisted pages, partials and non-content files are skipped", () => {
  assert.equal(fileToUrlPath("docs/guides/x.md", fm("draft: true")), null);
  assert.equal(fileToUrlPath("blog/2026-04-12-x/index.md", fm("slug: x\nunlisted: true")), null);
  assert.equal(fileToUrlPath("docs/instrument/_partials/setup.md", fm()), null);
  assert.equal(fileToUrlPath("docs/instrument/component/_category_.json", fm()), null);
  assert.equal(fileToUrlPath("static/img/logo.png", fm()), null);
  assert.equal(fileToUrlPath("blog/authors.yml", fm()), null);
});
