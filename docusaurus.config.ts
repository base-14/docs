import { themes as prismThemes } from "prism-react-renderer";
import type { Config } from "@docusaurus/types";
import type * as Preset from "@docusaurus/preset-classic";
import rehypeFaqDetails from "./src/plugins/rehype-faq-details";

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const config: Config = {
  title: "base14",
  tagline:
    "Docs for base14 Scout, an OpenTelemetry-native observability platform for traces, metrics, logs and LLM telemetry.",
  favicon: "favicon/favicon.ico",

  // Set the production url of your site here
  url: "https://docs.base14.io",
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: "/",

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: "base-14", // Usually your GitHub org/user name.
  projectName: "docs.base14.io", // Usually your repo name.

  onBrokenLinks: "throw",
  trailingSlash: true,

  headTags: [
    {
      tagName: "script",
      attributes: { type: "application/ld+json" },
      innerHTML: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Organization",
        // Same block as base14.io (src/lib/organization.ts in the site repo).
        "@id": "https://base14.io/#organization",
        name: "base14",
        url: "https://base14.io",
        logo: "https://base14.io/favicon/web-app-manifest-512x512.png",
        description:
          "base14 builds Scout, an OpenTelemetry-native observability platform for traces, metrics, and logs.",
        sameAs: [
          "https://github.com/base-14",
          "https://www.linkedin.com/company/base14-io",
          "https://twitter.com/base14io",
        ],
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: "support@base14.io",
          url: "https://base14.io/contact",
        },
      }),
    },
    {
      tagName: "link",
      attributes: {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossorigin: "anonymous",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600;700&family=Inter:opsz,wght@14..32,400..700&family=DM+Sans:wght@700&display=swap",
      },
    },
    // Icon set copied from base14.io (public/favicon), linked the same way.
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/svg+xml",
        href: "/favicon/favicon.svg",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/png",
        sizes: "96x96",
        href: "/favicon/favicon-96x96.png",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/favicon/apple-touch-icon.png",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "manifest",
        href: "/favicon/site.webmanifest",
      },
    },
  ],

  markdown: {
    hooks: {
      onBrokenMarkdownLinks: "warn",
    },
  },

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
  },

  presets: [
    [
      "@docusaurus/preset-classic",
      {
        docs: {
          routeBasePath: "/", // Serve the docs at the site's root
          sidebarPath: "./sidebars.ts",
          showLastUpdateTime: true,
          // Required by docusaurus-theme-openapi-docs: ApiItem supplies the
          // redux Provider the API explorer components read from, so without
          // it every generated reference page throws on mount. It renders
          // ordinary docs unchanged, through the same layout as DocItem.
          docItemComponent: "@theme/ApiItem",
          rehypePlugins: [rehypeFaqDetails],
        },
        pages: {
          rehypePlugins: [rehypeFaqDetails],
          showLastUpdateTime: true,
        },
        blog: {
          routeBasePath: "blog",
          showReadingTime: true,
          feedOptions: {
            type: ["rss", "atom"],
            xslt: true,
          },
          blogTitle: "base14 Blog",
          blogDescription:
            "Engineering insights, product updates, and best practices from base14",
          blogSidebarCount: "ALL",
          blogSidebarTitle: "Recent posts",
          postsPerPage: 10,
        },
        theme: {
          customCss: [
            "./src/css/custom.css",
            // Must load after custom.css: it overrides tokens set there.
            "./src/css/openapi-overrides.css",
          ],
        },
        gtag: process.env.GOOGLE_ANALYTICS_ID
          ? {
              trackingID: process.env.GOOGLE_ANALYTICS_ID,
              anonymizeIP: true,
            }
          : undefined,
        sitemap: {
          ignorePatterns: [
            "/search",
            "/search/**",
            "/category/**",
            "/tags",
            "/tags/**",
            "/blog/tags",
            "/blog/tags/**",
            "/blog/page/**",
            "/blog/archive",
            "/blog/archive/**",
            "/blog/authors",
            "/blog/authors/**",
          ],
          lastmod: "date",
        },
      } satisfies Preset.Options,
    ],
  ],

  clientModules: [require.resolve("./src/clientModules/faq-anchor.ts")],

  plugins: [
    require.resolve("./src/plugins/noindex-thin-pages.ts"),
    require.resolve("./src/plugins/faq-schema.ts"),
    require.resolve("./src/plugins/comparison-schema.ts"),
    [
      "docusaurus-plugin-llms",
      {
        docsDir: [
          { path: "docs", routeBasePath: "/", label: "Documentation" },
          { path: "capo", routeBasePath: "/capo", label: "Capo" },
          {
            path: "src/pages",
            routeBasePath: "/",
            label: "Comparisons and cost guides",
          },
        ],
        includeBlog: true,
        generateMarkdownFiles: true,
        // The OpenAPI schema pages have no description and add nothing an agent can use.
        ignoreFiles: ["docs/api/reference/schemas/**"],
        customLLMFiles: [
          {
            filename: "llms-comparisons.txt",
            includePatterns: ["src/pages/**/*.mdx"],
            fullContent: true,
            title: "base14 comparisons and cost guides",
            description:
              "Published price and feature comparisons of base14 Scout with Datadog, New Relic, CloudWatch and Google Cloud Monitoring, plus observability cost guides.",
          },
        ],
        preserveDirectoryStructure: false,
      },
    ],
    [
      "@docusaurus/plugin-content-docs",
      {
        id: "scope",
        path: "scope",
        routeBasePath: "scope",
        sidebarPath: "./sidebarsScope.ts",
        sidebarCollapsed: false,
      },
    ],
    [
      "@docusaurus/plugin-content-docs",
      {
        id: "capo",
        path: "capo",
        routeBasePath: "capo",
        sidebarPath: "./sidebarsCapo.ts",
        sidebarCollapsed: false,
      },
    ],
    [
      "@docusaurus/plugin-client-redirects",
      {
        redirects: [
          {
            from: "/instrument/infra/aws/collecting-aws-cloudwatch-metrics-using-kinesis-streams/",
            to: "/instrument/infra/aws/cloudwatch-metrics/collecting-aws-cloudwatch-metrics-firehose-s3-lambda/",
          },
          {
            from: "/guides/github-actions-observability/",
            to: "/guides/cicd-observability/github-actions-observability/",
          },
          {
            from: "/instrument/component/collecting-argocd-telemetry/",
            to: "/guides/cicd-observability/collecting-argocd-telemetry/",
          },
          {
            from: "/scout-cli/scout-access/gitops/",
            to: "/scout-cli/scout-access/resources/",
          },
        ],
        createRedirects(existingPath: string) {
          const match = existingPath.match(
            /^\/observe\/(apm|logx|tracex|k8x|pgx|rum)(\/.*)?$/,
          );
          return match ? `/operate/${match[1]}${match[2] ?? ""}` : undefined;
        },
      },
    ],
    [
      require.resolve("@easyops-cn/docusaurus-search-local"),
      {
        hashed: true,
        indexDocs: true,
        indexBlog: true,
        indexPages: false,
        // The Scout API reference lives under docs/api/ in the default docs
        // instance, whose routeBasePath is "/", so it is indexed by the
        // first entry here. No extra entry is needed for it.
        docsRouteBasePath: ["/", "/scope", "/capo"],
        blogRouteBasePath: "/blog",
        language: ["en"],
        searchBarShortcutHint: false,
      },
    ],
    // Generates the Scout API endpoint reference from a committed spec.
    // Generation is a manual step (`npm run gen:api`) and its output is
    // committed, so CI never needs the spec or network access.
    [
      "docusaurus-plugin-openapi-docs",
      {
        id: "openapi",
        docsPluginId: "default",
        config: {
          scout: {
            specPath: "api-spec/scout-api.openapi.json",
            outputDir: "docs/api/reference",
            downloadUrl: undefined,
            hideSendButton: true,
            showSchemas: true,
            sidebarOptions: {
              groupPathsBy: "tag",
              categoryLinkSource: "tag",
            },
          },
        },
      },
    ],
    "docusaurus-plugin-sass",
  ],

  themes: ["docusaurus-theme-openapi-docs"],

  themeConfig: {
    // Replace with your project's social card
    image: "img/base14-social-card.png",
    // Scout API reference: show curl only. The theme otherwise renders a tab
    // per language postman-code-generators supports, which is ~20 tabs of
    // generated code nobody asked for. curl is the one readers copy.
    languageTabs: [
      {
        highlight: "bash",
        language: "curl",
        logoClass: "curl",
        variant: "cURL",
        options: {
          longFormat: false,
          followRedirect: true,
          trimRequestBody: true,
        },
      },
    ],
    colorMode: {
      // Dark by default, with the switch available. The OS preference is not
      // consulted, so first-time visitors always land on dark.
      defaultMode: "dark",
      disableSwitch: false,
      respectPrefersColorScheme: false,
    },
    docs: {
      sidebar: {
        hideable: true,
        autoCollapseCategories: false,
      },
    },
    navbar: {
      title: "base14",
      items: [
        {
          type: "docSidebar",
          sidebarId: "tutorialSidebar",
          position: "left",
          label: "Scout",
        },
        {
          to: "/capo/",
          label: "Capo",
          position: "left",
          activeBaseRegex: "/capo/",
        },
        {
          to: "/blog",
          label: "Blog",
          position: "left",
        },
        {
          href: "https://base14.io/pricing",
          label: "Pricing",
          position: "right",
        },
        {
          href: "https://base14.io",
          label: "Home",
          position: "right",
        },
        {
          href: "https://github.com/base-14/docs",
          label: "GitHub",
          position: "right",
        },
      ],
    },
    footer: {
      style: "light",
      links: [
        {
          title: "Products",
          items: [
            {
              label: "Scout",
              href: "https://base14.io/scout",
            },
            {
              label: "Logs / Metrics / Traces / APM",
              href: "https://base14.io/scout/apm",
            },
            {
              label: "LLM Observability",
              href: "https://base14.io/scout/llm-observability",
            },
            {
              label: "Scope",
              href: "https://base14.io/scope",
            },
          ],
        },
        {
          title: "Resources",
          items: [
            {
              label: "Pricing",
              href: "https://base14.io/pricing",
            },
            {
              label: "Documentation",
              to: "/",
            },
            {
              label: "Blog",
              to: "/blog",
            },
            {
              label: "FAQ",
              href: "https://base14.io/faq",
            },
          ],
        },
        {
          title: "Company",
          items: [
            {
              label: "Contact",
              href: "https://base14.io/contact",
            },
            {
              label: "About",
              href: "https://base14.io/about",
            },
            {
              label: "Services",
              href: "https://base14.io/services",
            },
            {
              label: "Security",
              href: "https://base14.io/security",
            },
            {
              label: "Careers",
              href: "https://base14.io/careers",
            },
          ],
        },
        {
          title: "Connect",
          items: [
            {
              label: "GitHub",
              href: "https://github.com/base-14",
            },
            {
              label: "X",
              href: "https://twitter.com/base14io",
            },
            {
              label: "LinkedIn",
              href: "https://www.linkedin.com/company/base14-io",
            },
          ],
        },
        {
          title: "Compare",
          items: [
            {
              label: "Datadog Alternative",
              to: "/datadog-alternative/",
            },
            {
              label: "New Relic Alternative",
              to: "/new-relic-alternative/",
            },
            {
              label: "New Relic Pricing",
              to: "/new-relic-pricing/",
            },
            {
              label: "CloudWatch Alternative",
              to: "/cloudwatch-alternative/",
            },
            {
              label: "Google Cloud Observability Alternative",
              to: "/gcp-alternative/",
            },
            {
              label: "Cost Optimization Guide",
              to: "/observability-cost-optimization/",
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} base14, Inc. All rights reserved.`,
    },
    prism: {
      additionalLanguages: [
        "ruby",
        "bash",
        "java",
        "groovy",
        "properties",
        "yaml",
        "docker",
        "python",
        "go",
        "elixir",
        "sql",
        "typescript",
        "php",
        "erlang",
        "rust",
        "swift",
        "csharp",
        "dart",
        "kotlin",
        "jsx",
        "tsx",
      ],
      magicComments: [
        {
          className: "theme-code-block-highlighted-line",
          line: "highlight-next-line",
          block: { start: "highlight-start", end: "highlight-end" },
        },
        {
          className: "code-line-error",
          line: "error-line",
        },
        {
          className: "code-line-warning",
          line: "warning-line",
        },
      ],
      theme: prismThemes.vsLight,
      darkTheme: prismThemes.dracula,
    },
  } satisfies Preset.ThemeConfig,
};
export default config;
