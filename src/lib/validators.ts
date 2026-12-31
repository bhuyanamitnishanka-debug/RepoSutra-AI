export interface ToolRunResult {
  ok: boolean;
  errorCode?: string;
  error?: string;
  summary: string;
  details: string;
}

/**
 * Deliberately unimplemented v0.1.0 stub for the controlled failure experiment.
 */
export async function runTestsV01(): Promise<ToolRunResult> {
  return {
    ok: false,
    errorCode: 'NOT_IMPLEMENTED',
    error: 'NOT_IMPLEMENTED: run_tests',
    summary: 'Tests did not run (v0.1.0 stub).',
    details:
      'Tool run_tests returned NOT_IMPLEMENTED. Do not treat unexecuted tests as passing. Record feedback and run Improve Agent to upgrade to v0.2.0.',
  };
}

/**
 * Deliberately unimplemented v0.1.0 stub for dependency compatibility experiment.
 */
export async function checkDependencyCompatibilityV01(): Promise<ToolRunResult> {
  return {
    ok: false,
    errorCode: 'NOT_IMPLEMENTED',
    error: 'NOT_IMPLEMENTED: check_dependency_compatibility',
    summary: 'Dependency check not implemented (v0.1.0 stub).',
    details:
      'Tool check_dependency_compatibility returned NOT_IMPLEMENTED. Use Improve Agent to propose and approve a real manifest checker (v0.2.0).',
  };
}

/**
 * Real v0.2.0 repository validation checks run in-browser on loaded files.
 */
export async function runTestsV02(
  files: Map<string, string>
): Promise<ToolRunResult> {
  const issues: string[] = [];
  const passed: string[] = [];

  for (const [filePath, content] of files.entries()) {
    if (/\.json$/i.test(filePath)) {
      try {
        JSON.parse(content);
        passed.push(`JSON valid: ${filePath}`);
      } catch (err) {
        issues.push(
          `JSON syntax error in ${filePath}: ${err instanceof Error ? err.message : 'invalid'}`
        );
      }
    }

    if (/\.(js|mjs|cjs|jsx|ts|tsx)$/i.test(filePath)) {
      const openCurly = (content.match(/\{/g) ?? []).length;
      const closeCurly = (content.match(/\}/g) ?? []).length;
      if (openCurly !== closeCurly) {
        issues.push(
          `Unbalanced braces in ${filePath} ({: ${openCurly}, }: ${closeCurly})`
        );
      } else {
        passed.push(`Brace balance OK: ${filePath}`);
      }

      if (/TODO:\s*fix/i.test(content)) {
        issues.push(`Open TODO: fix marker detected in ${filePath}`);
      }
    }

    if (/\.html?$/i.test(filePath)) {
      if (!/<html|<!doctype html>/i.test(content)) {
        issues.push(`Missing HTML doctype or root tag in ${filePath}`);
      } else {
        passed.push(`HTML structure OK: ${filePath}`);
      }
    }
  }

  if (files.size === 0) {
    return {
      ok: false,
      errorCode: 'NO_FILES_LOADED',
      error: 'No repository text files are loaded into the workspace yet.',
      summary: 'Loaded 0 text files to validate.',
      details: 'Open one or more repository files first, then re-run validation.',
    };
  }

  const ok = issues.length === 0;
  return {
    ok,
    errorCode: ok ? undefined : 'VALIDATION_FAILED',
    error: ok ? undefined : `${issues.length} check(s) flagged issues.`,
    summary: ok
      ? `Validated ${files.size} loaded file(s): ${passed.length} passed, 0 issues.`
      : `Validated ${files.size} loaded file(s): ${passed.length} passed, ${issues.length} issue(s).`,
    details: [...issues.map((i) => `FAIL · ${i}`), ...passed.map((p) => `PASS · ${p}`)].join('\n'),
  };
}

/**
 * Real v0.2.0 package.json dependency compatibility & risk scanner.
 */
export async function checkDependencyCompatibilityV02(
  files: Map<string, string>
): Promise<ToolRunResult> {
  const pkgPath = [...files.keys()].find(
    (p) => p === 'package.json' || p.endsWith('/package.json')
  );

  if (!pkgPath) {
    return {
      ok: false,
      errorCode: 'MANIFEST_NOT_FOUND',
      error: 'No package.json is currently loaded in the workspace.',
      summary: 'Open package.json to run dependency compatibility checks.',
      details: 'Select package.json from the Repository Explorer so its manifest can be inspected.',
    };
  }

  let pkg: {
    name?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  try {
    pkg = JSON.parse(files.get(pkgPath) ?? '{}');
  } catch (err) {
    return {
      ok: false,
      errorCode: 'INVALID_MANIFEST',
      error: `Failed to parse ${pkgPath}: ${err instanceof Error ? err.message : 'invalid JSON'}`,
      summary: `${pkgPath} contains invalid JSON.`,
      details: 'Fix JSON syntax errors before re-running compatibility analysis.',
    };
  }

  const deps = pkg.dependencies ?? {};
  const devDeps = pkg.devDependencies ?? {};
  const warnings: string[] = [];
  const findings: string[] = [];

  for (const name of Object.keys(deps)) {
    if (name in devDeps) {
      warnings.push(
        `Duplicate declaration: "${name}" appears in both dependencies (${deps[name]}) and devDependencies (${devDeps[name]}).`
      );
    }
  }

  const allEntries = [...Object.entries(deps), ...Object.entries(devDeps)];
  for (const [name, version] of allEntries) {
    if (version === '*' || version.toLowerCase() === 'latest') {
      warnings.push(`Unpinned range: "${name}": "${version}" risks breaking installs.`);
    }
    if (name === 'react' && /^(\^|~)?18\./.test(version)) {
      const reactDom = deps['react-dom'] ?? devDeps['react-dom'];
      if (reactDom && /^(\^|~)?19\./.test(reactDom)) {
        warnings.push(`Major version mismatch: react (${version}) vs react-dom (${reactDom}).`);
      }
    }
    if (name === 'react' && /^(\^|~)?19\./.test(version)) {
      const reactDom = deps['react-dom'] ?? devDeps['react-dom'];
      if (reactDom && /^(\^|~)?18\./.test(reactDom)) {
        warnings.push(`Major version mismatch: react (${version}) vs react-dom (${reactDom}).`);
      }
    }
  }

  findings.push(`Manifest: ${pkgPath} (${allEntries.length} total packages)`);
  findings.push(`Runtime dependencies: ${Object.keys(deps).length}`);
  findings.push(`Dev dependencies: ${Object.keys(devDeps).length}`);

  const ok = warnings.length === 0;
  return {
    ok,
    errorCode: ok ? undefined : 'COMPATIBILITY_WARNINGS',
    error: ok ? undefined : `${warnings.length} compatibility warning(s) found.`,
    summary: ok
      ? `Checked ${allEntries.length} package(s) in ${pkgPath}: no conflicts found.`
      : `Checked ${allEntries.length} package(s) in ${pkgPath}: ${warnings.length} warning(s).`,
    details: [
      ...findings,
      '',
      ...(warnings.length ? warnings.map((w) => `WARN · ${w}`) : ['PASS · All declared ranges look consistent.']),
    ].join('\n'),
  };
}

/**
 * Real static security scan on currently loaded repository files.
 */
export function scanSecurityIssues(files: Map<string, string>): ToolRunResult {
  const secretPatterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'Potential Google API key literal', regex: /AIza[0-9A-Za-z\-_]{20,}/ },
    { label: 'Potential GitHub token literal', regex: /ghp_[0-9A-Za-z]{20,}/ },
    { label: 'Potential OpenAI/Anthropic key literal', regex: /sk-[0-9A-Za-z\-_]{20,}/ },
    { label: 'Unsafe eval() invocation', regex: /\beval\s*\(/ },
    { label: 'Direct innerHTML sink', regex: /\.innerHTML\s*=/ },
    { label: 'dangerouslySetInnerHTML usage', regex: /dangerouslySetInnerHTML/ },
    { label: 'Unencrypted http:// fetch URL', regex: /fetch\(\s*['"]http:\/\// },
  ];

  const findings: string[] = [];
  for (const [filePath, content] of files.entries()) {
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      for (const pattern of secretPatterns) {
        if (pattern.regex.test(line)) {
          findings.push(`FLAG · ${filePath}:${idx + 1} — ${pattern.label}`);
        }
      }
    });
  }

  return {
    ok: findings.length === 0,
    errorCode: findings.length === 0 ? undefined : 'SECURITY_FINDINGS',
    error: findings.length === 0 ? undefined : `${findings.length} static security finding(s).`,
    summary:
      findings.length === 0
        ? `Scanned ${files.size} loaded file(s): no common secret or unsafe-sink patterns detected.`
        : `Scanned ${files.size} loaded file(s): ${findings.length} finding(s) require review.`,
    details:
      findings.length === 0
        ? 'PASS · Static scan completed with zero matches.'
        : findings.join('\n'),
  };
}

export function analyzeSourceSummary(
  files: Map<string, string>,
  activeFile: string
): ToolRunResult {
  let totalLines = 0;
  let totalFunctions = 0;
  let totalImports = 0;

  for (const content of files.values()) {
    totalLines += content.split('\n').length;
    totalFunctions += (content.match(/\bfunction\s+\w+|\bdef\s+\w+|=>\s*\{/g) ?? []).length;
    totalImports += (content.match(/^\s*(import\s|from\s+\S+\s+import|require\()/gm) ?? []).length;
  }

  const activeText = files.get(activeFile) ?? '';
  const activeLines = activeText ? activeText.split('\n').length : 0;

  return {
    ok: true,
    summary: `Analyzed ${files.size} loaded file(s): ${totalLines} total lines, ~${totalFunctions} functions, ${totalImports} imports.`,
    details: [
      `Active file: ${activeFile || '(none)'} (${activeLines} lines)`,
      `Loaded text files: ${files.size}`,
      `Total lines: ${totalLines}`,
      `Estimated functions/methods: ${totalFunctions}`,
      `Import statements: ${totalImports}`,
    ].join('\n'),
  };
}

export const TOOL_V01_CODE_PREVIEW = `// v0.1.0 (Current Deliberate Fault Implementation)
export async function runTests() {
  return {
    ok: false,
    errorCode: "NOT_IMPLEMENTED",
    error: "NOT_IMPLEMENTED: run_tests"
  };
}`;

export const DEP_TOOL_V01_CODE_PREVIEW = `// v0.1.0 (Current Deliberate Fault Implementation)
export async function checkDependencyCompatibility() {
  return {
    ok: false,
    errorCode: "NOT_IMPLEMENTED",
    error: "NOT_IMPLEMENTED: check_dependency_compatibility"
  };
}`;
