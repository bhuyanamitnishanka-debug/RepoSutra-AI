import { RepoFileEntry, RepoMeta } from '../types';

export const SAMPLE_SKETCH_PATH = 'sketches/cooling-control-flowchart.jpg';
export const SAMPLE_SKETCH_URL = `${import.meta.env.BASE_URL}src/assets/images/sample_flowchart_sketch_1798731638626.jpg`;

export const SAMPLE_META: RepoMeta = {
  name: 'reposutra/cooling-controller-sample',
  branch: 'main',
  truncated: false,
  isSample: true,
  syncedAt: new Date().toISOString(),
};

export const SAMPLE_FILES_CONTENT: Record<string, string> = {
  'README.md': `# Cooling System Controller — RepoSutra AI V2.1 Sample Workspace

This starter repository lets you explore **RepoSutra AI** immediately before connecting any public GitHub repo.

## Included Files
- \`src/github-api.js\` — Helper to load repository metadata (contains an intentional null-safety bug for the Debugging Agent).
- \`src/controller.js\` — Thermal control logic matching the hand-drawn notebook sketch (35.0 °C setpoint).
- \`end_product.html\` — Runnable single-file thermal dashboard rendered inside a sandboxed preview iframe.
- \`package.json\` — Sample manifest containing a duplicate \`lodash\` / \`latest\` warning for the Control Plane v0.2.0 check.
- \`sketches/cooling-control-flowchart.jpg\` — Engineering notebook diagram ready for the Visual-to-Code Lab.

## Quick Start
1. **Code Studio** — Inspect or edit files, or connect any public \`owner/repo\` above. Review all AI edits side-by-side before accepting.
2. **Visual Lab** — Open \`sketches/cooling-control-flowchart.jpg\`, run Gemini transcription, verify every label and threshold, check the human verification box, and generate \`end_product.html\`.
3. **AI Bridge** — Export structured context prompts for external AI tools and paste back JSON patches or full-file outputs into Diff Review.
4. **Control Plane** — Run \`run_tests\` or \`check_dependency_compatibility\` to step through \`NOT_IMPLEMENTED\` (\`v0.1.0\`) -> **Improve Agent** -> **Review Upgrade Diff** -> **Verify \`v0.2.0\`**.
5. **Publish (V2.1 Automation Kit)** — Export an extractable ZIP, open a branch-based Pull Request (using an in-memory fine-grained token), or click **Add All V2.1 Core Files** to bundle the Copilot-controlled GitHub Actions workflows and hardened Python agents.

## V2.1 GitHub Automation Highlights
- \`.github/workflows/reposutra-agent.yml\` — \`workflow_dispatch\` pipeline gated by \`environment: reposutra-ai\`, concurrency lock, \`py_compile\` syntax check, artifact retention, and PR creation (no auto-merge).
- \`.github/workflows/copilot-issue-control.yml\` — Separates trusted Copilot checklist instructions (\`reposutra-copilot\` label) from secret-free \`pr-static-checks\`.
- \`agents/visual_analyzer.py\` — Hardened CLI (\`--image\`, \`--domain\`, \`--output\`) with repo-root containment, 4 MB cap, PNG/JPEG/WebP magic-byte verification, and \`x-goog-api-key\` header.
- \`agents/code_generator.py\` — Hardened CLI (\`--analysis\`, \`--output\`) enforcing a strict JSON \`{"html": "..."}\` wrapper, no external scripts or network calls, and a 250 KB output cap.

## Safety & Honest Scope Notes
- Live iframe preview is **not** a GitHub Pages deployment; merge a Pull Request on GitHub to deploy.
- Static checks verify Python syntax, HTML tags, and byte caps only—always review generated JS logic and scientific assumptions manually.
- \`copilot-issue-control.yml\` posts instructions only and does not auto-assign GitHub Copilot Coding Agent.
`,

  'package.json': `{
  "name": "cooling-controller-sample",
  "version": "1.0.0",
  "private": true,
  "dependencies": {
    "chart.js": "^4.4.0",
    "lodash": "latest"
  },
  "devDependencies": {
    "lodash": "^4.17.21",
    "vitest": "^2.0.0"
  }
}
`,

  'src/github-api.js': `/**
 * Fetches repository summary metadata from the public GitHub REST API.
 * Note: contains an intentional null-handling bug for Debugging Agent testing.
 */
export async function fetchRepoSummary(owner, repo) {
  const response = await fetch(\`https://api.github.com/repos/\${owner}/\${repo}\`);
  const data = await response.json();

  // TODO: fix missing null check when GitHub returns an error or empty license field
  return {
    fullName: data.full_name,
    branch: data.default_branch,
    license: data.license.name,
    openIssues: data.open_issues_count,
  };
}
`,

  'src/controller.js': `/**
 * Thermal cooling control rules matching sketches/cooling-control-flowchart.jpg.
 */
export function evaluateThermalState(tempC, setpointC = 35.0) {
  const fanOn = tempC >= setpointC;
  return {
    tempC,
    setpointC,
    fanStatus: fanOn ? 'ON' : 'OFF',
    ledColor: fanOn ? 'RED' : 'GREEN',
  };
}
`,

  'end_product.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cooling System Monitor</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 24px; background: #f6f8fa; color: #1f2328; }
    .card { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #d0d7de; border-radius: 10px; padding: 20px; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p { margin: 0 0 18px; color: #656d76; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 18px; }
    .stat { border: 1px solid #e5e9ee; border-radius: 8px; padding: 12px; }
    .label { font-size: 11px; color: #656d76; margin-bottom: 4px; }
    .value { font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .controls { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; }
    input[type="range"] { flex: 1; accent-color: #0969da; }
    canvas { width: 100%; height: 180px; border: 1px solid #e5e9ee; border-radius: 8px; background: #ffffff; }
    .fan-on { color: #0969da; }
    .led-red { color: #dc2626; }
    .led-green { color: #16a34a; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Cooling System Control Logic</h1>
    <p>Interactive preview derived from the sample engineering sketch (Threshold: 35.0 °C).</p>
    <div class="controls">
      <label for="tempSlider" style="font-size:13px;font-weight:600;">Temperature:</label>
      <input id="tempSlider" type="range" min="20" max="45" step="0.2" value="37.4" />
      <span id="tempReadout" class="value" style="font-size:15px;">37.4 °C</span>
    </div>
    <div class="grid">
      <div class="stat">
        <div class="label">Cooler Fan</div>
        <div id="fanState" class="value fan-on">ON</div>
      </div>
      <div class="stat">
        <div class="label">Status LED</div>
        <div id="ledState" class="value led-red">RED</div>
      </div>
      <div class="stat">
        <div class="label">Setpoint</div>
        <div class="value">35.0 °C</div>
      </div>
    </div>
    <canvas id="chart" width="640" height="180"></canvas>
  </div>
  <script>
    const slider = document.getElementById('tempSlider');
    const readout = document.getElementById('tempReadout');
    const fanState = document.getElementById('fanState');
    const ledState = document.getElementById('ledState');
    const canvas = document.getElementById('chart');
    const ctx = canvas.getContext('2d');
    const points = [23, 25, 29, 35, 39, 41, 40.5];

    function draw(currentTemp) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const padL = 44, padR = 20, padT = 18, padB = 30;
      const w = canvas.width - padL - padR;
      const h = canvas.height - padT - padB;
      const yFor = (t) => padT + h - ((t - 20) / 25) * h;

      // Grid lines
      ctx.strokeStyle = '#e5e9ee';
      ctx.lineWidth = 1;
      [20, 25, 30, 35, 40, 45].forEach((val) => {
        const y = yFor(val);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(canvas.width - padR, y);
        ctx.stroke();
        ctx.fillStyle = '#656d76';
        ctx.font = '11px monospace';
        ctx.fillText(val + '°', 10, y + 4);
      });

      // Setpoint line
      ctx.strokeStyle = '#dc2626';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(padL, yFor(35));
      ctx.lineTo(canvas.width - padR, yFor(35));
      ctx.stroke();
      ctx.setLineDash([]);

      // Curve
      ctx.strokeStyle = '#0969da';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      points.forEach((p, idx) => {
        const x = padL + (idx / (points.length - 1)) * w;
        const y = yFor(p);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Current temp marker
      ctx.fillStyle = currentTemp >= 35 ? '#dc2626' : '#16a34a';
      ctx.beginPath();
      ctx.arc(padL + w * 0.6, yFor(currentTemp), 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#656d76';
      ctx.fillText('TIME (0s – 60s)', canvas.width / 2 - 42, canvas.height - 8);
    }

    function update() {
      const t = parseFloat(slider.value);
      readout.textContent = t.toFixed(1) + ' °C';
      const active = t >= 35;
      fanState.textContent = active ? 'ON' : 'OFF';
      fanState.className = 'value ' + (active ? 'fan-on' : '');
      ledState.textContent = active ? 'RED' : 'GREEN';
      ledState.className = 'value ' + (active ? 'led-red' : 'led-green');
      draw(t);
    }

    slider.addEventListener('input', update);
    update();
  </script>
</body>
</html>
`,
};

export const SAMPLE_ENTRIES: RepoFileEntry[] = [
  {
    path: 'README.md',
    sha: 'sample-sha-readme',
    size: SAMPLE_FILES_CONTENT['README.md'].length,
    kind: 'doc',
  },
  {
    path: 'package.json',
    sha: 'sample-sha-pkg',
    size: SAMPLE_FILES_CONTENT['package.json'].length,
    kind: 'code',
  },
  {
    path: 'src/github-api.js',
    sha: 'sample-sha-gh',
    size: SAMPLE_FILES_CONTENT['src/github-api.js'].length,
    kind: 'code',
  },
  {
    path: 'src/controller.js',
    sha: 'sample-sha-ctrl',
    size: SAMPLE_FILES_CONTENT['src/controller.js'].length,
    kind: 'code',
  },
  {
    path: 'end_product.html',
    sha: 'sample-sha-html',
    size: SAMPLE_FILES_CONTENT['end_product.html'].length,
    kind: 'code',
  },
  {
    path: SAMPLE_SKETCH_PATH,
    sha: 'sample-sha-sketch',
    size: 142000,
    kind: 'image',
    localAssetUrl: SAMPLE_SKETCH_URL,
  },
];
