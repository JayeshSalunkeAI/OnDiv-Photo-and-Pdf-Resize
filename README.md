# OnDiv — Photo & PDF Resize

**Live:** [https://ondiv-tools.pages.dev](https://ondiv-tools.pages.dev)

Free, browser-only tools for the files government forms ask for. Resize and compress photos to
exact dimensions and KB limits, compress or resize PDFs, and build printable passport-photo sheets.
No uploads, no accounts, no watermarks.

## Features

- **Photo resizer & compressor** — 24 presets for Indian exams (MPSC, GATE, UPSC, SSC, NTA, IBPS/SBI),
  Indian IDs (Aadhaar, PAN, Voter ID, driving licence), and passports/visas; millimetres, inches, or
  pixels; 72–300 DPI; exact output dimensions; JPEG, PNG, and WebP; target-KB binary search with
  published minimum–maximum ranges; fit, fill/crop, or stretch.
- **Batch mode** — process multiple photos or PDFs with one recipe and download everything as a ZIP.
- **Background treatment** — keep the original background, fill padding and transparency with white,
  light blue, grey, or a custom colour, or run an on-device person-segmentation model that keeps the
  person and replaces everything behind them. The model is opt-in and only loads for Remove bg.
- **PDF compressor** — lossless structure cleanup or strong raster compression with a target KB and
  adjustable DPI. Batch mode included.
- **PDF page resizer** — A4, Letter, A5, Legal, 4 × 6 in, 5 × 7 in, or custom pages; portrait,
  landscape, or auto; fit or stretch.
- **Printable photo sheet** — tile 35 × 45 mm, 2 × 2 in, 25 × 35 mm, or custom photos on A4, Letter,
  4 × 6 in, or 5 × 7 in with margins, gaps, background colour, and corner cut marks.
- **Complete SEO** — canonical URLs, Open Graph, Twitter cards, JSON-LD (WebSite, WebApplication,
  FAQPage, HowTo, Article, BreadcrumbList), sitemap, `robots.txt`, and crawler-friendly content.
- **Privacy by architecture** — files are decoded, processed, and encoded in the browser. There is
  no upload endpoint.

## Stack

- [Astro 7](https://astro.build/) — static output, file-based routing, zero client framework.
- [Pica](https://github.com/nodeca/pica) — high-quality WebAssembly image resizing.
- Canvas — rendering, background composition, JPEG/PNG/WebP encoding.
- [pdf-lib](https://pdf-lib.js.org/) — PDF parsing, page resizing, photo-sheet generation.
- [PDF.js](https://mozilla.github.io/pdf.js/) — rasterising pages for strong PDF compression.
- [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) — optional on-device selfie
  segmentation for background replacement.
- [JSZip](https://stuk.github.io/jszip/) — batch ZIP downloads.
- [Playwright](https://playwright.dev/) — end-to-end browser tests.
- Cloudflare Pages — static hosting and CI/CD.

## Local development

Requirements: Node.js 22.13+ (Node 24 recommended) and npm 10+.

```bash
npm install
npm run dev
```

`npm install` runs `scripts/copy-mediapipe.mjs`, which copies the MediaPipe WASM runtime from
`node_modules` into `public/mediapipe/wasm/` for same-origin, cacheable delivery. The selfie
segmentation model lives in `public/models/selfie_segmenter.tflite` (249 KB).

```bash
npm run check      # Astro + TypeScript diagnostics
npm run build      # production build to dist/
npm run preview    # serve dist/ locally
npm run assets     # regenerate favicons and og.png
```

## Tests

The E2E suite runs the production build in Chromium and verifies real downloaded files with
`sharp` and `pdf-lib`.

```bash
npx playwright install chromium
npm run test:e2e
```

That command builds the site, generates image/PDF fixtures, starts `astro preview`, and runs
`tests/e2e/`:

| Spec | Covers |
| --- | --- |
| `photo.spec.ts` | Exact 413 × 531 output, target KB, preset metadata (PAN 200 DPI, IBPS, DL, GATE, Aadhaar, NTA signature), fill padding, background cutout, signature white fill, batch ZIP, PNG warning, no uploads |
| `pdf.spec.ts` | Strong compression target, lossless cleanup, A5 page resize, batch ZIP |
| `photosheet.spec.ts` | A4 20-up passport sheet, landscape grid, background colour |
| `seo.spec.ts` | Titles, descriptions, canonicals, robots, Open Graph, JSON-LD, sitemap, 404 |
| `responsive.spec.ts` | No horizontal overflow and usable controls at 390 px |

Run `npm test` after a build if the fixtures already exist.

To verify the deployed site, including the real Cloudflare headers, CSP, PDF.js worker, and the
on-device MediaPipe model:

```bash
npm run smoke:pages -- https://ondiv-tools.pages.dev
npm run audit:live -- https://ondiv-tools.pages.dev
```

`smoke:pages` checks the fixed swatch styling, processes a photo, removes its background, compresses
a PDF, and builds a photo sheet in Chromium against the live URL. `audit:live` crawls every sitemap
route, checks status codes, canonicals, `noindex` on the 404 page, internal links, and public assets.

## Project layout

```text
src/
  components/        Header, Footer, SEO head
  layouts/           Base layout
  lib/               Image, PDF, photo-sheet engines, site data, SEO schema, UI helpers
  pages/             Tools, guides, trust pages, robots.txt endpoint
  scripts/           Client-side islands for each tool
  styles/global.css  Design system
public/
  _headers           CSP, security, and cache headers for Cloudflare Pages
  _redirects         Trailing-slash redirects
  models/            Selfie segmentation model
  mediapipe/wasm/    Generated by postinstall (not committed)
scripts/             Asset generation and MediaPipe copy
tests/               Playwright specs and fixture generator
```

## Deployment to Cloudflare Pages

### Option A — Git integration in the dashboard

1. Push this repository to GitHub.
2. In Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Select the repository and use:
   - Framework preset: **Astro**
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version: **24** (set `NODE_VERSION=24` if needed)
4. Deploy. Every push to `main` produces a production deployment; other branches produce previews.

The default canonical site URL is `https://ondiv-tools.pages.dev`. To use a custom domain, add it in
the Pages project and set `PUBLIC_SITE_URL=https://your-domain.example` as a build environment
variable so canonicals, Open Graph URLs, JSON-LD, `robots.txt`, and the sitemap all use it.

### Option B — GitHub Actions

`.github/workflows/deploy.yml` builds, type-checks, runs Playwright, and deploys `dist/` to the
`ondiv-tools` Pages project using Wrangler. The site is already deployed; the workflow is wired for
automatic production deploys.

Add these repository secrets at
[Settings → Secrets and variables → Actions](https://github.com/JayeshSalunkeAI/OnDiv-Photo-and-Pdf-Resize/settings/secrets/actions):

| Secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → **Cloudflare Pages: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |

Until both secrets exist, the workflow still runs every check and skips deployment with a notice.
Once they are added, the next push to `main` deploys automatically. To deploy manually:

```bash
npm run build
npx wrangler pages project create ondiv-tools --production-branch main --force
npx wrangler pages deploy dist --project-name ondiv-tools --branch main
```

`--force` is only needed for the one-time project creation on Wrangler 4.169+, which otherwise
delegates Pages projects to Workers.

### Headers and redirects

`public/_headers` sets a strict Content Security Policy, `X-Content-Type-Options`, frame denial,
referrer policy, permissions policy, and immutable caching for hashed assets. The CSP permits
same-origin scripts, inline JSON-LD, `blob:` workers, and `wasm-unsafe-eval` for Pica and MediaPipe.
`public/_redirects` handles trailing slashes.

## Notes and limits

- **Strong PDF compression** rasterises pages. Text is no longer selectable and form fields, links,
  and annotations are flattened. Lossless mode keeps them but saves less.
- **PDF resizing** rebuilds pages visually and flattens interactive content by design.
- **Background removal** is opt-in. Selecting Remove bg downloads the ~15 MB WASM runtime plus a
  249 KB model on first use, then caches both. Fill padding is instant and does not download anything.
  If no person is detected, the original background is kept and the result carries a warning.
- **Signatures** are filled white and cannot use person cutout, because exam portals expect dark ink
  on plain white paper. Sign on unlined paper and crop close to the ink before resizing.
- **Preset sources** link to the issuing authority. Specs change between exam cycles and state
  portals, so confirm the current notification before uploading. Where an authority publishes only a
  KB or physical size, the preset does not invent a pixel size.
- **Printing photo sheets** requires 100% / “Actual size” in the printer dialog. “Fit to page”
  changes the physical dimensions.
- Photo batches are capped at 40 files and PDF batches at 20; strong PDF compression is capped at
  60 pages per file to keep browser memory predictable.
- Always confirm the exact photo and document requirements with the issuing authority. Presets are
  common starting points, not legal advice.

## Licence

Application code is provided as-is for this project. Third-party libraries remain under their own
licences.
