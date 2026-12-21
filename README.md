# GrabPages

GrabPages is an Electron/Vue desktop application and command-line tool that
crawls same-domain HTML pages, orders them by a selected traversal strategy,
and renders them into one PDF.

The requirements and architecture are documented in [DESIGN.md](./DESIGN.md).

## Development

```bash
npm install
npm run electron:dev
```

## Validation

```bash
npm run typecheck
npm test
npm run build
```

## Command line

Run the current development build with:

```bash
npx electron . \
  --url https://example.com/docs \
  --depth 2 \
  --order breadth-first \
  --path-scope start-directory \
  --exclude-home \
  --exclude-common \
  --output ./example.pdf \
  --silent
```

Use `npx electron . --help` for the complete option list.

## Overview of features

- Isolated Chromium crawl browser
- Exact-host and registrable-domain scope
- Breadth-first, depth-first, and DOM-order traversal
- JavaScript-rendered link discovery
- robots.txt policy
- Deterministic manifest
- Per-page PDF generation and ordered PDF merge
- GUI progress/cancellation
- Silent CLI mode
- URL-aware exclude-home and cautious common-page filtering
- URL-derived default PDF names and optional folder reveal
- Light, dark, sepia, and system color themes
- Independent scrolling and crawl activity reporting
- Large-crawl confirmation and page-limit warnings
- Single-navigation page capture
- Optional conservative main-content extraction

## Content extraction

Full-page rendering is the default. **Content extraction** settings provide:

- Full page, automatic clean content, or clean-only modes
- Semantic HTML first or Mozilla Readability extraction
- Print or screen CSS emulation
- Repeated site-boilerplate detection
- Table, image, and code preservation policies
- Minimum content and confidence thresholds
- Explicit full-page fallback

Link discovery always uses the original full DOM.

## Packaging

```bash
npm run electron:build:mac
npm run electron:build:win
npm run electron:build:linux
```

Cross-platform packages are built on their target operating systems because
native signing and OS packaging are host-specific. Release 1 uses:

| Platform | Architecture | Files |
| --- | --- | --- |
| macOS | Apple Silicon | DMG and ZIP |
| macOS | Intel | DMG and ZIP |
| Windows | x64 | NSIS installer and portable EXE |
| Linux | x64 | AppImage and DEB |

Artifact names include version, platform, and architecture. Windows installer
and portable names are intentionally distinct so GitHub and checksum tools do
not conflate the two executable formats.

## Distribution

The primary user-facing entry point is
`https://grabpages.countinglight.com/`. It is a static Cloudflare Worker site,
not a hosted crawler. The browser requests the public latest-release metadata
from `countinglight/grabpages` and presents the appropriate GitHub Release
asset. Crawls still execute locally in the installed Electron application.

This is deliberate: a conventional PWA can package the Vue interface but
cannot inspect arbitrary websites from a browser origin, access Chromium's PDF
renderer, or save desktop output in the same way as Electron. A hosted
equivalent requires a separate server-side Chromium service plus SSRF defense,
quotas, authentication, temporary storage, cleanup, and abuse controls. That
architecture is specified for a later release in
[doc/spec-SPA.md](./doc/spec-SPA.md); it is not required to install or use
Release 1.

The static site contains:

- an OS- and architecture-aware download page;
- installation and quick-start guidance;
- checksum verification instructions;
- release history links;
- the local-first privacy model.

### Website preview and validation

```bash
npm run build:site
npm run preview:site
```

Wrangler preview uses port 8788. The site is served from `site/` according to
`wrangler.site.jsonc`; the custom domain is
`grabpages.countinglight.com`.

A manual first deployment requires Cloudflare login:

```bash
npx wrangler@4.129.0 login
npx wrangler@4.129.0 whoami
npm run deploy:site
```

The `Deploy Website` GitHub Actions workflow:

- validates the site on pull requests, pushes, and new releases: required
  files, every internal link and `#anchor`, and that each download link on
  `/downloads/` matches an asset in the latest GitHub Release
  (`node scripts/check-site.mjs --release`);
- deploys pushes to `master` that change the website (or a manual run on
  `master`) with Wrangler, then checks every page on the live domain and that
  unknown paths return the 404 page.

Configure these repository secrets (Settings > Secrets and variables >
Actions):

- `CLOUDFLARE_API_TOKEN`: a token with the **Edit Cloudflare Workers**
  template permissions (Workers Scripts: Edit, Workers Routes: Edit, and
  Zone: Read for `countinglight.com` so the custom domain can be attached);
- `CLOUDFLARE_ACCOUNT_ID`: the 32-character hex account ID from the
  Cloudflare dashboard.

The workflow strips stray whitespace from both secrets and stops with a clear
error when either is missing or malformed. The `countinglight.com` zone must
be in the same Cloudflare account.

Verify deployment with:

```bash
curl -I https://grabpages.countinglight.com/
curl -I https://grabpages.countinglight.com/downloads/
```

## GitHub Actions releases

The `Desktop Release` workflow runs on matching `v*` tags and can also be
dispatched manually for an existing version tag. The tag must exactly match
the `package.json` version; package version `1.0.0` therefore requires
`v1.0.0`.

The workflow:

1. verifies the tag/version and runs type-checking, unit tests, the production
   build, and site validation;
2. creates the GitHub Release when it does not already exist;
3. builds macOS ARM64, macOS x64, Windows x64, and Linux x64 in parallel;
4. creates one platform/architecture SHA-256 file per job;
5. uploads each job's files as soon as that platform succeeds;
6. verifies the expected DMG, ZIP, installer, portable, AppImage, and DEB
   asset names after all jobs complete.

Because platform jobs publish independently, the release may become visible
before every platform is present. Release 1 intentionally favors recovery of a
single failed platform without rebuilding all four. The release is complete
only after the verification job succeeds. Platform files are not overwritten:
fix the packaging problem in a new version rather than replacing an immutable
published asset.

To release a validated version:

```bash
git tag -a v1.0.0 -m "GrabPages v1.0.0"
git push origin v1.0.0
```

The current host can still be packaged and published through the guarded helper:

```bash
node scripts/github-release-current.mjs --dry-run
```

Repository-owned agent instructions for that host-specific path are in
`.github/skills/github-release/SKILL.md`. They require separate approval before
publishing.

### Packaged smoke tests

Each release job launches the packaged app before uploading anything. The
smoke test checks `--version` and `--help`, crawls a local fixture site
through the CLI into a PDF and manifest, and opens the GUI with
`--smoke-test`, which exits once the renderer and preload bridge are loaded.
macOS x64 is packaged on an Apple silicon runner and is not launched. Run it
locally after packaging:

```bash
npx electron-builder --config electron-builder.yml --linux dir --publish never
xvfb-run -a node scripts/smoke-test-package.mjs linux x64   # or: mac arm64, win x64
```

### Auto-update

Installed builds check GitHub Releases on launch and from **Help > Check for
Updates**, download in the background, and offer to restart. The Windows
installer, the macOS app, and the Linux AppImage update themselves. The Windows
portable build and the `.deb` package point users to the downloads page
instead. macOS only installs updates for signed builds, so unsigned macOS
copies report the failure and link to the downloads page. Set
`GRABPAGES_DISABLE_UPDATES=1` to turn checks off.

The release workflow uploads the `.blockmap` files and merges each job's
`latest*.yml` into one feed per platform, so installed copies see a release as an
update only after every platform job has built, tested, and uploaded it.

### Signing and notarization

The matrix is signing-ready but builds remain possible when credentials are not
configured. An unsigned build must be reported honestly on the website and
release notes, and users should verify its checksum.

Configure GitHub secrets for production signing:

| Secret | Purpose |
| --- | --- |
| `MAC_CSC_LINK` | Base64 or URL for the Apple signing certificate |
| `MAC_CSC_KEY_PASSWORD` | Apple signing certificate password |
| `APPLE_ID` | Apple notarization account |
| `APPLE_APP_SPECIFIC_PASSWORD` | Apple app-specific notarization password |
| `APPLE_TEAM_ID` | Apple developer team identifier |
| `WIN_CSC_LINK` | Windows code-signing certificate location/data |
| `WIN_CSC_KEY_PASSWORD` | Windows certificate password |

Certificates and passwords must remain in GitHub secrets or the local
release-owner environment; they must never be committed. Linux artifacts are
not code-signed in Phase 1.

### Release verification

After the workflow:

```bash
gh release view v1.0.0 \
  --repo countinglight/grabpages \
  --json tagName,name,isDraft,isPrerelease,url,assets
```

Confirm the tag target, all twelve expected installer/checksum assets, the
three auto-update feeds (`latest.yml`, `latest-mac.yml`, `latest-linux.yml`), and the
workflow's signing state. A release may be upgraded later to signing-required,
auto-updated, or package-manager delivery without changing the local-first
desktop runtime.

GUI and application architecture use local Vue state and focused composables.
Pinia is intentionally deferred; the adoption conditions are listed in the
design document.
