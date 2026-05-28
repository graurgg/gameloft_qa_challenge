# Ludigames QA Automation Suite

A Playwright (TypeScript) test suite for [play.ludigames.com](https://play.ludigames.com), built for the Gameloft QA Automation & AI Internship challenge.

The repo ships **two layers** that you can use independently:

1. **Core suite** — a clean standalone Playwright project. Run `npx playwright test` and you're done.
2. **Wrapper (bonus)** — a tiny Express service that serves a dashboard SPA, runs the same suite on demand via `POST /run`, and embeds the Playwright HTML report. Everything in one Docker container.

The wrapper is a thin layer on top of the suite. The suite never depends on it.

![Wrapper dashboard with a passing run and the embedded Playwright report](docs/dashboard.png)

---

## Quick Deploy

Two ways to run it. Both end up serving the dashboard at **http://localhost:3000** (Option A) or running the headless suite (Option B).

If you've already got Git installed on a developer machine, jump straight to **Option A** or **Option B** below. Otherwise, start with the prerequisites for your OS.

---

### Prerequisites — Linux (Ubuntu / Debian / WSL2)

Open a terminal and run these once. Pick **either** the Docker block (for Option A) **or** the Node.js block (for Option B) — you don't need both.

**Common (Git):**

```bash
sudo apt update
sudo apt install -y git curl
```

**For Option A — install Docker:**

```bash
# Convenience installer from docker.com
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# Log out and back in (or run: newgrp docker) so the group change applies.
docker --version   # sanity check
```

**For Option B — install Node.js 20:**

```bash
# NodeSource 20.x — gives you `node` and `npm`.
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node --version     # should print v20.x.x
```

---

### Prerequisites — Windows 10/11

Use **winget** (built into modern Windows). Open *PowerShell* or *Windows Terminal* as a regular user.

**Common (Git):**

```powershell
winget install --id Git.Git -e
```

**For Option A — install Docker Desktop:**

```powershell
winget install --id Docker.DockerDesktop -e
```

After install, launch *Docker Desktop* once and let it finish first-time setup (it enables the WSL2 backend automatically). Then open a fresh terminal so `docker` is on your PATH.

**For Option B — install Node.js 20 LTS:**

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

Open a fresh terminal and verify with `node --version`.

> If you're on WSL2, follow the **Linux** instructions inside your WSL distro instead — it's smoother than the Windows-native path for Node-based dev.

---

### Clone the repo

Do this once, for either option:

```bash
git clone https://github.com/graurgg/gameloft_qa_challenge ludigames-qa
cd ludigames-qa
```

---

### Option A — Docker

From inside `ludigames-qa`:

```bash
docker build -t ludigames-qa .
docker run --rm -p 3000:3000 --name ludigames-qa ludigames-qa
```

Then open **http://localhost:3000** in your browser and click **Run tests**.

To stop the container, hit `Ctrl+C` in the terminal (or `docker stop ludigames-qa` from another shell).

Want to skip the dashboard and run the suite headlessly inside the container?

```bash
docker run --rm ludigames-qa npx playwright test
```

The image is built on `mcr.microsoft.com/playwright:v1.60.0-jammy`, which ships the matching Chromium build and all required system libs — no host configuration needed.

---

### Option B — Node.js

From inside `ludigames-qa`:

```bash
npm install                          # installs dependencies
npx playwright install chromium      # downloads the matching Chromium build
```

Then either of these:

```bash
# (1) Run the standalone test suite (the core deliverable)
npx playwright test                  # all 9 tests
npx playwright show-report           # open the HTML report

# Or only one half of the suite:
npm run test:ui
npm run test:api
```

```bash
# (2) Start the dashboard SPA (the bonus layer)
npm run server                       # http://localhost:3000
```

> **Linux only — if you hit a "missing libnss3 / libnspr4 / ..." error** when Chromium launches, install the system libs Playwright needs:
> ```bash
> sudo npx playwright install-deps chromium
> ```

Expected output from `npx playwright test`:

```
Running 9 tests using 8 workers

  ✓  api/http.spec.ts        homepage returns HTTP 200 within performance budget   (≈0.6s)
  ✓  api/http.spec.ts        sitemap.xml is valid and contains category URLs        (≈1.0s)
  ✓  api/http.spec.ts        robots.txt is present and points at the sitemap        (≈0.9s)
  ✓  api/http.spec.ts        PWA manifest is valid JSON with required fields        (≈0.9s)
  ✓  api/http.spec.ts        favicon and a category page both return 200            (≈1.6s)
  ✓  ui/homepage.spec.ts     homepage hydrates and renders many real game cards     (≈2.7s)
  ✓  ui/search.spec.ts       search page renders an input that accepts user text    (≈2.1s)
  ✓  ui/category.spec.ts     clicking the Action category … with games              (≈3.2s)
  ✓  ui/game-detail.spec.ts  opening a game from the homepage … playable iframe     (≈4.3s)

  9 passed (≈6s)
```

---

## Exploring the site first

I spent a while just clicking around the site with DevTools open before I wrote anything. The brief asks three questions, so here's where I landed on each.

### → What could break on this website?

A few things stood out once I looked at how the page is actually built:

- Games run inside an embedded frame that's loaded from a different server. That means a game can fail to start while the page around it still looks completely fine.
- Navigation happens in the browser, not by reloading pages. That's the kind of setup where shared links or the back button quietly stop working. I actually ran into this: the category links listed in the sitemap just bounce you back to the homepage.
- There are hundreds of thumbnails that load as you scroll, and a broken one just leaves a gap.

### → What would a real user always expect to work correctly?

- The homepage loads and shows games, instead of a spinner or an empty page.
- Clicking a game opens it and you can actually play it.
- Search is there and lets you type into it.
- Picking a category shows you games from that category.
- It should work on mobile too maybe?

### → What would be embarrassing if it didn't work?

- A blank homepage.
- A "Play" button that opens a dead frame.
- A search box that does nothing, or a category link that dumps you back on the homepage.
- Thumbnails broken all over the grid, which makes the place look abandoned even if the games are fine.
- A game page that 404s for a game that got pulled.

The five scenarios below are my attempt to cover these, starting with the ones that would hurt the most (blank homepage, dead game) and working down to the quieter ones.

---

## The five scenarios (and why)

The challenge asks for at least five scenarios mixing UI and API. I grouped them around **"what would be embarrassing if it broke for a real visitor"**, not around what's easiest to write. Each scenario is one or more Playwright tests; reasoning is in the spec file's header comment.

### UI

| # | File | What it checks | Why this one |
|---|------|----------------|--------------|
| 1 | [`tests/ui/homepage.spec.ts`](tests/ui/homepage.spec.ts) | Homepage hydrates, page title is correct, and at least 5 real (image-loaded) game cards render. | The single most-visited page. If the SPA fails to hydrate or no cards render, nothing else matters. Also smoke-tests the JS bundles. |
| 2 | [`tests/ui/game-detail.spec.ts`](tests/ui/game-detail.spec.ts) | Click a card on the homepage → URL becomes `/game.html?pID=…`, title becomes *Game Page*, the `#game-frame` iframe is wired up. | Core conversion flow: homepage → detail → play. Catches broken detail pages and missing game embeds. |
| 3 | [`tests/ui/category.spec.ts`](tests/ui/category.spec.ts) | Click *Action games* in the categories grid → routes to `/category.html?catId=…`, title becomes *Action Games \| Category Page*, page lists game cards. | Category browsing is a primary discovery path. The categories grid is the most deterministic entry point. |
| 4 | [`tests/ui/search.spec.ts`](tests/ui/search.spec.ts) | `/search.html` loads, the visible search input accepts text. | Search is the other major discovery path. We test that the input works, not the rendered results (which depend on merchandising data we don't control). |

### API

| # | File | What it checks | Why this one |
|---|------|----------------|--------------|
| 5 | [`tests/api/http.spec.ts`](tests/api/http.spec.ts) | Bundles five HTTP-level checks: homepage `200` + perf budget, `sitemap.xml` is valid + advertises category URLs, `robots.txt` references the sitemap, `manifest.json` is a valid PWA manifest, favicon + category URL both reachable. | These are the silent-regression checks. A `noindex` slip, a 404'd favicon, or a malformed PWA manifest never crashes the site visibly — and that's exactly why they need automated coverage. Fast (no browser) and isolates "site is up" from "SPA renders". |

A few design notes:

- I deliberately picked **structural assertions over content assertions** (e.g. "the search input accepts input" rather than "searching `puzzle` returns N results").
- UI tests dismiss the Didomi consent banner once via a shared [helper](tests/_support/helpers.ts) so they aren't flaky against the first-visit overlay.
- The site lazy-loads carousel thumbnails, so the `gameCards()` helper filters to anchors that have an `<img>` child — that excludes both unloaded placeholders and a hidden `<a class="play-btn-b">Play</a>` template element with the same href pattern.
- Browser scope is **Chromium only** by default — fastest CI run, smallest Docker image, fewest flaky cross-browser surprises. The matrix lives in `playwright.config.ts` and is one line to widen.

---

## Project layout

```
.
├── tests/                       # ← the standalone Playwright suite
│   ├── ui/
│   │   ├── homepage.spec.ts
│   │   ├── game-detail.spec.ts
│   │   ├── category.spec.ts
│   │   └── search.spec.ts
│   ├── api/
│   │   └── http.spec.ts
│   └── _support/
│       └── helpers.ts
├── playwright.config.ts
├── package.json
├── tsconfig.json
│
├── server/                      # ← bonus: Express + SPA wrapper
│   ├── index.ts                 # POST /run, GET /status, GET /summary, /report
│   └── public/                  # vanilla HTML/CSS/JS dashboard
│       ├── index.html
│       ├── styles.css
│       └── app.js
├── Dockerfile                   # ← bonus: one-container monolith
├── docs/dashboard.png           # screenshot used in this README
└── README.md
```

---

## Wrapper HTTP API

Exposed by `server/index.ts` once it's running (Option A or `npm run server`):

| Method | Path        | What it does |
|--------|-------------|--------------|
| `GET`  | `/`         | The dashboard SPA. |
| `POST` | `/run`      | Start a Playwright run. Returns `202` immediately. `409` if a run is already in flight. |
| `GET`  | `/status`   | Current run state — `idle` / `running` / `done`, with timestamps, duration, exit code, and a tail of the log. |
| `GET`  | `/summary`  | The JSON reporter output for the most recent run. |
| `GET`  | `/report/`  | Playwright's built-in HTML report (static files). |

---

## Tooling choices, in brief

- Playwright - first-class TypeScript, native API-request fixture (so UI + API live in one suite), trace viewer, parallelism, HTML reporter, official Docker image. The fewest moving parts for the most coverage.
- Express for the wrapper - keeps everything in one language and runtime, no second toolchain to install.
- Vanilla HTML/CSS/JS for the dashboard - no build step, zero dependencies, transparent for a reviewer.
- One Dockerfile, no compose - the user-facing instruction is `docker build && docker run -p 3000:3000`. No `docker-compose.yml` to debug at review time.

## Caveats

- Tests run against the **live** play.ludigames.com. They depend on the site being up and on at least one game card being present in the merchandising. If Gameloft pulls down the homepage rails, the homepage and game-detail tests will fail correctly.
- The `/category/<slug>` URLs in the sitemap actually redirect client-side to `/`. The real, working category URL pattern is `/category.html?catId=<numeric-id>`, which is what `tests/ui/category.spec.ts` uses.

---

Built by **Graur Mihai** for the Gameloft Bucharest QA Automation & AI internship.
