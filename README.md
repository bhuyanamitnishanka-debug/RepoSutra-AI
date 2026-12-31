# RepoSutra AI — GitHub-Native Visual, Prototype & Code Agent

[![Live on Cloud Run](https://img.shields.io/badge/Live_Demo-Google_Cloud_Run-2F81F7?style=for-the-badge&logo=googlecloud&logoColor=white)](https://reposutra-ai-537137385258.asia-southeast1.run.app)
[![GitHub Pages](https://img.shields.io/badge/Mirror-GitHub_Pages-238636?style=for-the-badge&logo=githubpages&logoColor=white)](https://bhuyanamitnishanka-debug.github.io/RepoSutra-AI/)
[![GitHub Repository](https://img.shields.io/badge/Source-RepoSutra--AI-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/bhuyanamitnishanka-debug/RepoSutra-AI)
[![Codespaces Ready](https://img.shields.io/badge/Dev-GitHub_Codespaces-6E40C9?style=for-the-badge&logo=github&logoColor=white)](https://github.com/bhuyanamitnishanka-debug/RepoSutra-AI/blob/main/.devcontainer/devcontainer.json)

**RepoSutra AI** is a GitHub-native, multi-agent software engineering workspace that brings live repository browsing, Monaco code editing, visual-to-code transcription, external AI prompt bridging, trace-driven tool improvement, and Pull Request publishing into a single browser application.

## Key Architectural Highlights

- **Dual Live Deployment:** Full-stack Express + Vite app on Google Cloud Run (`server.ts` with server-side Gemini AI) plus a static frontend build on GitHub Pages for instant browser access.
- **Zero Committed Keys:** No API keys or GitHub tokens are stored in this repository. Gemini runs server-side via `GEMINI_API_KEY`; the optional fine-grained GitHub token stays strictly in browser memory for Pull Request publishing.
- **Multi-AI Prompt Bridge:** One-click context packaging and paste-back patch parsing for external AI assistants alongside built-in server-side Gemini orchestration.
- **GitHub-Native V2.1 Automation:** Includes hardened GitHub Actions workflows (`static.yml`, `reposutra-agent.yml`, `copilot-issue-control.yml`), Python vision/code agents, multilingual Issue Templates, and a valid `.devcontainer/devcontainer.json` for GitHub Codespaces.

---

## Live Deployments & GitHub Pages

| Environment | URL | Capabilities |
| --- | --- | --- |
| **Full-Stack AI App (Google Cloud Run)** | [https://reposutra-ai-537137385258.asia-southeast1.run.app](https://reposutra-ai-537137385258.asia-southeast1.run.app) | Runs `server.ts` with server-side `GEMINI_API_KEY` for live multi-agent AI, Visual Lab transcription/code generation, and media proxying. |
| **GitHub Pages (Static Frontend)** | [https://bhuyanamitnishanka-debug.github.io/RepoSutra-AI/](https://bhuyanamitnishanka-debug.github.io/RepoSutra-AI/) | Builds `./dist` via `.github/workflows/static.yml` (`VITE_BASE_PATH=/RepoSutra-AI/`). Runs client-side features only (no Express backend). |

> **Why `.github/workflows/static.yml` was updated:** GitHub's default `static.yml` serves raw source files (so a Vite `index.html` pointing to `/src/main.tsx` will not run in the browser), and plain `npm install` hits an `ERESOLVE` peer conflict between `esbuild@^0.25.0` and `vite@8`. The updated `static.yml` installs the exact locked tree via `oven-sh/setup-bun@v2` + `bun install --frozen-lockfile`, compiles the production bundle to `./dist` with `VITE_BASE_PATH="/${{ github.event.repository.name }}/"`, adds `.nojekyll`, and deploys `./dist` via `actions/deploy-pages@v5`.

### What Works on GitHub Pages vs. Full-Stack Server

| Feature | GitHub Pages (Static) | Full-Stack (`server.ts`) |
| --- | :---: | :---: |
| Sample workspace & live public GitHub repo sync | Yes | Yes |
| Monaco Editor, side-by-side Diff Review, patch engine | Yes | Yes |
| AI Bridge (copy context prompts & paste-back patch parser) | Yes | Yes |
| Control Plane (local IndexedDB traces & `v0.1.0` → `v0.2.0` tools) | Yes | Yes |
| ZIP export, changed-files JSON export, & branch-based PR publishing | Yes | Yes |
| Server-side Gemini AI (`/api/ai/agent`, `/api/ai/transcribe`, `/api/ai/generate-code`, `/api/ai/improve-agent`) | No | Yes |
| GitHub raw media proxy (`/api/github/media`) | No | Yes |

### Enabling & Verifying GitHub Pages

1. Push the updated `.github/workflows/static.yml`, `vite.config.ts`, `src/lib/sampleWorkspace.ts`, `.devcontainer/devcontainer.json`, and `README.md` to `main`.
2. In GitHub, open **Settings → Pages** and confirm **Source** is set to **GitHub Actions**.
3. Open **Actions → Deploy RepoSutra AI to GitHub Pages** and verify both `build` and `deploy` jobs finish green.
4. Visit `https://bhuyanamitnishanka-debug.github.io/RepoSutra-AI/` (note that the live site updates once the workflow succeeds on GitHub—not merely from committing files).

---

## Workspace Modules

1. **Code Studio** — Three-column IDE with live GitHub repository tree sync, tabbed Monaco editor, side-by-side Diff Review (search-and-replace patch engine with conflict checks), and an AI Engineering Console (Repository, Developer, Debugging, Security, Testing, and Review roles).
2. **Visual Lab** — Upload or browse repository sketches, graphs, or diagrams, transcribe them with server-side Gemini Vision, complete a mandatory human verification gate, generate single-file HTML/CSS/JS proposals, preview them in a sandboxed iframe (`sandbox="allow-scripts"`), and stage changes for diff review.
3. **AI Bridge** — Build structured context prompts for external AI tools (including optional verified visual transcriptions) and paste back JSON patch arrays or full-file outputs straight into Diff Review.
4. **Control Plane** — Inspect execution traces and feedback stored locally in IndexedDB, run the `v0.1.0` (`NOT_IMPLEMENTED`) to `v0.2.0` improvement workflow on `run_tests` and `check_dependency_compatibility`, review upgrade diffs, and export sanitized trace JSON.
5. **Publish & Automation Kit (V2.1)** — Open branch-based Pull Requests using an in-memory-only fine-grained GitHub token, export full extractable ZIP archives (`jszip`) or changed-files JSON backups, and add the **RepoSutra AI V2.1** GitHub Actions and Python agent templates straight into your workspace.

---

## RepoSutra AI V2.1 — GitHub Copilot-Controlled Agent System

The built-in **GitHub-Native Automation Kit** inside the **Publish** tab provides a hardened, human-reviewed architecture where:

- **GitHub Copilot** acts as the engineering supervisor (issue scoping, diff review, PR preparation — assigned manually when supported by your GitHub plan).
- **GitHub Codespaces** serves as the development environment.
- **GitHub Actions** runs the execution and static validation pipelines.
- **Gemini Vision** analyzes repository images via `x-goog-api-key` headers.
- **GitHub Pull Requests** act as the mandatory human approval gate (no auto-merge).

### Starter Kit Files

```text
.github/
  workflows/
    reposutra-agent.yml            # Hardened workflow_dispatch visual-to-code pipeline
    copilot-issue-control.yml      # Least-privilege issue instruction + PR static checks
    reposutra-pr-issue-agent.yml   # Optional AI review comment workflow
  ISSUE_TEMPLATE/
    drawing-to-app.yml             # Multilingual sketch/diagram request form
    bug-fix-and-organize.yml       # Bug fix & cleanup request form
agents/
  visual_analyzer.py               # Hardened CLI (--image, --domain, --output)
  code_generator.py                # Hardened CLI (--analysis, --output)
```

Use **Add All V2.1 Core Files** in the **Publish** tab to stage the four core V2.1 files into a single ZIP export or Pull Request.

---

## Architecture & Security Model

- **Server-side Gemini API:** All in-app AI calls run through Express routes in `server.ts` using `@google/genai` (`ai.interactions.create` with `store: false`, model `gemini-helium`). The browser never asks for or stores `GEMINI_API_KEY`.
- **Safe Media Proxy:** `GET /api/github/media` restricts fetches to HTTPS `raw.githubusercontent.com`, disables automatic redirects, blocks path traversal, enforces a 10 MB limit, and applies an explicit MIME allowlist.
- **In-Memory GitHub Token Only:** When opening a Pull Request from the browser, the fine-grained GitHub token is held strictly in React memory (`autoComplete="off"`), cleared on reload, and never written to `localStorage`, IndexedDB, logs, or traces.
- **Branch-Only PR Publishing:** Changes commit to a new branch (`reposutra-...`) and check remote baseline content before creating a Pull Request. Nothing pushes directly to `main`.
- **Hardened Python Agents (V2.1):**
  - `visual_analyzer.py` validates repo-root containment (`is_relative_to`), caps images at `4_000_000` bytes, verifies PNG/JPEG/WebP magic-byte signatures, passes `x-goog-api-key` in headers, and requires a non-empty `app_specification` string.
  - `code_generator.py` validates analysis JSON, requests a strict `{"html": "..."}` JSON wrapper, prohibits external scripts/network requests/embedded credentials, and enforces `<html>`/`</html>` tags plus a `250_000` byte cap.
- **Workflow Least Privilege:**
  - `reposutra-agent.yml` runs behind `environment: reposutra-ai`, concurrency locking, `timeout-minutes: 15`, `persist-credentials: false`, and `http.extraheader` push authentication.
  - `copilot-issue-control.yml` separates `guide-copilot-assignment` (`issues: write`, static trusted comment only) from `pr-static-checks` (`contents: read`, no secrets, no execution of generated HTML/JS).
- **Preview Boundary:** The sandboxed iframe preview in Visual Lab is **not** a GitHub Pages deployment. Merge a Pull Request on GitHub to deploy via GitHub Pages.

---

## Local Development

### Prerequisites

- Node.js 20+ (or compatible runtime)
- Python 3.12+ (only needed to syntax-check or run the exported V2.1 Python agent scripts)

### Environment Variables

Configure these in your environment (see `.env.example`):

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-side key used by `server.ts` for all Gemini API calls |
| `APP_URL` | Hosted URL for self-referential links and endpoints |

### Scripts

```bash
npm install        # Install dependencies
npm run dev        # Start Express + Vite dev server on port 3000 (tsx server.ts)
npm run lint       # Run TypeScript type check (tsc --noEmit)
npm run build      # Build production frontend bundle with Vite
npm start          # Run server.ts in production
```

### API Endpoints

- `GET /api/health` — Server health check
- `GET /api/github/media` — Restricted proxy for public GitHub raw media assets
- `POST /api/ai/agent` — Orchestrated multi-agent analysis and structured patch proposals
- `POST /api/ai/transcribe` — Multimodal visual transcription
- `POST /api/ai/generate-code` — Code generation from verified transcription
- `POST /api/ai/improve-agent` — Failure-trace diagnostics and tool upgrade proposals

---

## GitHub Repository Setup for V2.1 Automation

Before running the exported workflows in your GitHub repository:

1. **Create the `reposutra-ai` environment** under **Settings → Environments** and add `GEMINI_API_KEY` as an environment secret (optionally set `GEMINI_MODEL` as an environment variable; defaults to `gemini-helium`).
2. **Create the `reposutra-copilot` label** under **Issues → Labels**. Applying it triggers `guide-copilot-assignment` to post a fixed checklist comment.
3. **Configure branch protection rulesets** for `main`: require Pull Requests, block force-pushes, and require the `pr-static-checks` status check.
4. **Assign Copilot manually:** GitHub Actions does not auto-assign GitHub Copilot Coding Agent. Assign it from the Issue sidebar if available on your plan.
5. **Run local syntax & negative tests:**
   ```bash
   python3 -m py_compile agents/visual_analyzer.py agents/code_generator.py
   python3 agents/visual_analyzer.py --image ../outside.png --domain engineering --output generated/analysis.json
   ```

---

## Persistence

- **IndexedDB (`reposutra-ai-db`):** Stores execution traces, user feedback ratings, and modified file drafts locally in the browser.
- **`localStorage`:** Stores UI theme preference (`dark`/`light`) and Control Plane tool versions (`v0.1.0`/`v0.2.0`).
- **Exports:** Full ZIP archives include `project-manifest.json`; trace exports are sanitized before download.

---

## Verification Status

**Verified in this project:**
- Production build (`npm run build`), subpath GitHub Pages build (`VITE_BASE_PATH=/RepoSutra-AI/`), and TypeScript check (`tsc --noEmit`).
- Node 22 production server startup (`NODE_ENV=production node server.ts` returning HTTP `200` on `/api/health`).
- JSON validation of `.devcontainer/devcontainer.json` and Python syntax verification (`python3 -m py_compile`) on both exported V2.1 agent scripts (`agents/visual_analyzer.py` and `agents/code_generator.py`).

**Requires live testing in your own GitHub repository:**
- Running `.github/workflows/reposutra-agent.yml` and `.github/workflows/copilot-issue-control.yml` inside GitHub Actions.
- Live Gemini REST API calls from the Python scripts using your GitHub Actions `GEMINI_API_KEY` secret.
- Manual GitHub Copilot Coding Agent assignment on supported GitHub plans.
- Manual security review and scientific/domain accuracy testing of any generated HTML/CSS/JS output (static checks verify size and HTML tags only).

---

## Author & Collaboration

Built by **Amit Nishanka Bhuyan** — [GitHub Profile](https://github.com/bhuyanamitnishanka-debug)

Feedback, issues, and open-source contributions are welcome via Pull Request on [RepoSutra-AI](https://github.com/bhuyanamitnishanka-debug/RepoSutra-AI).

