/**
 * Nexus Kit — Enterprise CI/CD Spec Enforcement Gate (nexus-guard)
 * Enforces Spec-Driven Development (SDD) gates on Git pull requests using:
 *  - safe execFileSync('git', [..., '--']) with ref validation & -z null-delimited paths
 *  - trusted guardedPaths loaded from resolvedBase (cannot be weakened by PR itself)
 *  - base-revision anti-reopen & closed-hash anti-clone verification
 *  - single-pass spec indexing & Markdown-escaped reporting
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  parseSpecMetadata,
  loadSpecsIndex,
  evaluateSpecLease
} from './spec-lease.js';
import {
  DEFAULT_GUARDED_PATHS,
  loadGuardedPaths,
  isGuardedPath,
  matchesTargetPaths,
  parseTargetPaths
} from './path-matcher.js';

const PROTECTED_PR_POLICY_FILES = new Set([
  '.specify/config.json',
  '.specify/constitution.md',
  '.agents/hooks.json',
  '.claude/settings.json',
  '.claude/settings.local.json',
  '.cursor/hooks.json',
  '.github/workflows/nexus-guard.yml',
  '.github/workflows/nexus-guard.yaml'
]);

/**
 * Runs a git command safely without shell interpolation (prevents command injection).
 * @param {string[]} args
 * @param {string} cwd
 * @returns {string}
 */
function runGit(args, cwd) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe']
  });
}

/**
 * Validates git ref strings against leading-dash option injection and control characters.
 * @param {string} ref
 * @returns {boolean}
 */
function isValidGitRef(ref) {
  if (!ref || typeof ref !== 'string') return false;
  const trimmed = ref.trim();
  if (!trimmed || trimmed.startsWith('-')) return false;
  return !/[\s\0\r\n]/.test(trimmed);
}

/**
 * Escapes Markdown table pipe characters to prevent table layout breaks.
 * @param {string} text
 * @returns {string}
 */
function escapeMdCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/**
 * Parses `git status --porcelain -z` output safely without C-quoting issues.
 * @param {string} rawStatusZ
 * @returns {string[]}
 */
function parsePorcelainZ(rawStatusZ) {
  const parts = rawStatusZ.split('\0');
  const files = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (!entry || entry.length < 4) continue;
    const statusCode = entry.slice(0, 2);
    const filePath = entry.slice(3).replace(/\\/g, '/');
    if (filePath) {
      files.push(filePath);
    }
    // Renames/copies emit an extra source-path record after the destination path in -z format
    if (statusCode.includes('R') || statusCode.includes('C')) {
      i++;
    }
  }
  return files;
}

/**
 * Loads trusted guardedPaths from resolvedBase (cannot be shrunk by PR modifications),
 * merging with workspace config so a PR can only expand, never weaken, base protection.
 */
function loadTrustedGuardedPaths(targetDir, resolvedBase) {
  const workspacePaths = loadGuardedPaths(targetDir);
  if (!resolvedBase) {
    return {
      guardedPaths: workspacePaths,
      explicitBasePaths: null,
      trustedBasePaths: workspacePaths
    };
  }

  let basePaths = null;
  // 1. Try .specify/config.json on baseRef
  try {
    const rawCfg = runGit(['show', `${resolvedBase}:.specify/config.json`], targetDir);
    const parsed = JSON.parse(rawCfg);
    if (Array.isArray(parsed.guardedPaths)) {
      const cleaned = parsed.guardedPaths.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim());
      if (cleaned.length > 0) basePaths = cleaned;
    }
  } catch {
    // No config.json on baseRef
  }

  // 2. Fallback to .specify/constitution.md on baseRef
  if (!basePaths) {
    try {
      const rawConst = runGit(['show', `${resolvedBase}:.specify/constitution.md`], targetDir);
      const match = rawConst.match(/\*?\*?GUARDED\s+PATHS\*?\*?\s*:\s*\*?\*?\s*(.+)$/im);
      if (match && match[1]) {
        const parsed = parseTargetPaths(match[1]);
        if (parsed.length > 0) basePaths = parsed;
      }
    } catch {
      // No constitution.md on baseRef
    }
  }

  // If baseRef had no explicit config, keep DEFAULT_GUARDED_PATHS protected so PR cannot wipe defaults
  const trustedBasePaths = basePaths || DEFAULT_GUARDED_PATHS;
  return {
    guardedPaths: [...new Set([...trustedBasePaths, ...workspacePaths])],
    explicitBasePaths: basePaths,
    trustedBasePaths
  };
}

/**
 * Checks whether workspace guardedPaths weakens protection relative to resolvedBase.
 * Returns true if any explicit base pattern was dropped, OR if base had no explicit
 * config and any tracked file on resolvedBase that was guarded by defaults lost coverage.
 */
function hasGuardedPathsWeakened(targetDir, resolvedBase, explicitBasePaths, workspacePaths) {
  if (!resolvedBase) return false;
  if (explicitBasePaths && explicitBasePaths.length > 0) {
    return explicitBasePaths.some((bp) => {
      if (workspacePaths.includes(bp)) return false;
      const probe = bp.endsWith('/')
        ? `${bp}__nexus_probe__.js`
        : bp.replace(/\*\*/g, 'a/b').replace(/\*/g, 'x').replace(/\?/g, 'x');
      return !isGuardedPath(probe, workspacePaths);
    });
  }
  try {
    const baseFiles = runGit(['ls-tree', '-r', '--name-only', '-z', resolvedBase], targetDir)
      .split('\0')
      .map((f) => f.replace(/\\/g, '/'))
      .filter(Boolean);
    for (const bf of baseFiles) {
      if (isGuardedPath(bf, DEFAULT_GUARDED_PATHS) && !isGuardedPath(bf, workspacePaths)) {
        return true;
      }
    }
  } catch {
    // Ignore ls-tree errors
  }
  return false;
}

/**
 * Executes full CI/CD spec enforcement audit on a git repository.
 *
 * @param {Object} options
 * @returns {Promise<Object>} GuardResult
 */
export async function runGuardAudit(options = {}) {
  const targetDir = path.resolve(options.targetDir || process.cwd());
  const warnOnly = Boolean(options.warnOnly);
  const headRef = options.headRef || 'HEAD';
  const summaryFile = options.summaryFile || process.env.GITHUB_STEP_SUMMARY;
  const commentPr = Boolean(options.commentPr);
  const githubToken = options.githubToken || process.env.GITHUB_TOKEN;

  // Reject leading-dash git option injection in refs
  if (!isValidGitRef(headRef) || (options.baseRef && !isValidGitRef(options.baseRef))) {
    const violations = [
      {
        type: 'INVALID_GIT_REF',
        file: '.git',
        message: `Invalid git reference rejected (option injection protection): base="${options.baseRef || ''}", head="${headRef}"`
      }
    ];
    return {
      passed: warnOnly,
      bypassed: false,
      bypassReason: '',
      baseRef: options.baseRef || '',
      headRef,
      totalChangedFiles: 0,
      changedFiles: [],
      speccedFiles: [],
      unspeccedFiles: [],
      activeSpecs: [],
      violations,
      summaryMarkdown: `## 🛡️ Nexus Kit Spec Enforcement Guard\n\n> **Status:** ❌ **FAILED** (Invalid git reference)\n`
    };
  }

  // 1. Verify Git Repository
  let isGitRepo = false;
  try {
    runGit(['rev-parse', '--is-inside-work-tree'], targetDir);
    isGitRepo = true;
  } catch {
    isGitRepo = false;
  }

  if (!isGitRepo) {
    const md = '### ⚠️ Nexus Kit Spec Enforcement Guard\n\nWorkspace is not a Git repository. Guard check skipped.\n';
    return {
      passed: true,
      bypassed: false,
      bypassReason: '',
      baseRef: '',
      headRef,
      totalChangedFiles: 0,
      changedFiles: [],
      speccedFiles: [],
      unspeccedFiles: [],
      activeSpecs: [],
      violations: [],
      summaryMarkdown: md
    };
  }

  // 2. Resolve Base Ref safely via execFileSync
  const candidateBase = options.baseRef || process.env.GITHUB_BASE_REF || 'origin/main';
  let resolvedBase = '';
  for (const candidate of [candidateBase, 'main', 'HEAD~1']) {
    if (!isValidGitRef(candidate)) continue;
    try {
      runGit(['rev-parse', '--verify', `${candidate}^{commit}`], targetDir);
      resolvedBase = candidate;
      break;
    } catch {
      // Try next fallback
    }
  }

  // Fail closed on shallow CI clones when baseRef cannot be resolved
  if (!resolvedBase && (process.env.CI || options.baseRef)) {
    const violations = [
      {
        type: 'BASE_REF_UNRESOLVED',
        file: '.git',
        message: `Unable to resolve git baseRef "${candidateBase}" (shallow clone? Ensure actions/checkout uses fetch-depth: 0).`
      }
    ];
    return {
      passed: warnOnly,
      bypassed: false,
      bypassReason: '',
      baseRef: '',
      headRef,
      totalChangedFiles: 0,
      changedFiles: [],
      speccedFiles: [],
      unspeccedFiles: [],
      activeSpecs: [],
      violations,
      summaryMarkdown: `## 🛡️ Nexus Kit Spec Enforcement Guard\n\n> **Status:** ❌ **FAILED** (Base reference unresolved)\n`
    };
  }

  // 3. Check for [skip-spec] bypass in commit messages
  let bypassed = false;
  let bypassReason = '';
  try {
    const logArgs = resolvedBase
      ? ['log', `${resolvedBase}..${headRef}`, '--oneline']
      : ['log', '-n', '5', '--oneline'];
    const commitLogs = runGit(logArgs, targetDir);
    if (/\[skip-spec\]/i.test(commitLogs)) {
      bypassed = true;
      bypassReason = 'Commit log contains [skip-spec] directive';
    }
  } catch {
    // ignore
  }

  // 4. Collect changed files using -z null-delimited output (immune to C-quoting & option injection)
  let changedFiles = [];
  if (resolvedBase) {
    try {
      const diffOut = runGit(['diff', '--name-only', '-z', `${resolvedBase}...${headRef}`, '--'], targetDir);
      changedFiles = diffOut.split('\0').map((f) => f.replace(/\\/g, '/')).filter(Boolean);
    } catch {
      try {
        const diffOut = runGit(['diff', '--name-only', '-z', resolvedBase, headRef, '--'], targetDir);
        changedFiles = diffOut.split('\0').map((f) => f.replace(/\\/g, '/')).filter(Boolean);
      } catch {
        changedFiles = [];
      }
    }
  } else {
    try {
      const statusOut = runGit(['status', '--porcelain', '-z'], targetDir);
      changedFiles = parsePorcelainZ(statusOut);
    } catch {
      changedFiles = [];
    }
  }

  // 5. Single-pass spec index + Base-revision status & closed-hash indexing (anti-reopen & anti-clone)
  const specsIndex = loadSpecsIndex(targetDir);
  const allSpecs = specsIndex.specs;
  const { guardedPaths, explicitBasePaths } = loadTrustedGuardedPaths(targetDir, resolvedBase);
  const touchedSpecFiles = changedFiles.filter((f) => f.startsWith('.specify/tasks/'));

  const baseSpecStatuses = {};
  const closedBaseHashes = new Set();
  if (resolvedBase) {
    try {
      const baseTree = runGit(['ls-tree', '-r', '--name-only', '-z', resolvedBase, '--', '.specify/tasks/'], targetDir);
      for (const relSpec of baseTree.split('\0').filter(Boolean)) {
        if (!relSpec.endsWith('-spec.md') && !relSpec.endsWith('.spec.md')) continue;
        try {
          const baseRaw = runGit(['show', `${resolvedBase}:${relSpec}`], targetDir);
          const baseMeta = parseSpecMetadata(baseRaw);
          const bStatus = baseMeta['Status'] || 'Draft';
          const bHash = baseMeta['Approved-Hash'] || '';
          baseSpecStatuses[relSpec] = { status: bStatus, approvedHash: bHash };
          if ((bStatus === 'Completed' || bStatus === 'Superseded') && bHash && bHash !== 'Pending') {
            closedBaseHashes.add(bHash);
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // Fallback: inspect touchedSpecFiles individually
      for (const relSpec of touchedSpecFiles) {
        try {
          const baseRaw = runGit(['show', `${resolvedBase}:${relSpec}`], targetDir);
          const baseMeta = parseSpecMetadata(baseRaw);
          const bStatus = baseMeta['Status'] || 'Draft';
          const bHash = baseMeta['Approved-Hash'] || '';
          baseSpecStatuses[relSpec] = { status: bStatus, approvedHash: bHash };
          if ((bStatus === 'Completed' || bStatus === 'Superseded') && bHash && bHash !== 'Pending') {
            closedBaseHashes.add(bHash);
          }
        } catch {
          // Brand-new spec
        }
      }
    }
  }

  const violations = [];
  const speccedFiles = [];
  const unspeccedFiles = [];

  // 6a. Check touched specifications for hash drift, duplicate headers, status downgrade, or hash cloning
  for (const relSpec of touchedSpecFiles) {
    const specObj = allSpecs.find((s) => s.relSpecPath === relSpec);
    if (!specObj) continue;

    if (specObj.integrity === 'DRIFT') {
      violations.push({
        type: 'HASH_DRIFT',
        file: relSpec,
        specId: specObj.id,
        message: specObj.hasDuplicateProtectedKeys
          ? `Specification ${specObj.file} contains duplicate Status or Approved-Hash metadata headers`
          : `Specification ${specObj.file} has hash drift (Expected ${specObj.approvedHash}, got ${specObj.computedHash})`
      });
    }

    const baseInfo = baseSpecStatuses[relSpec];
    const baseWasClosed = Boolean(baseInfo && (baseInfo.status === 'Completed' || baseInfo.status === 'Superseded'));
    const sameHashAsBase = Boolean(baseInfo && baseInfo.approvedHash && baseInfo.approvedHash === specObj.approvedHash);
    if (baseWasClosed && sameHashAsBase && specObj.status !== baseInfo.status) {
      violations.push({
        type: 'LEASE_REOPENED',
        file: relSpec,
        specId: specObj.id,
        message: `Specification ${specObj.file} was downgraded from '${baseInfo.status}' to '${specObj.status}' while retaining old Approved-Hash`
      });
    } else if (
      specObj.approvedHash &&
      specObj.approvedHash !== 'Pending' &&
      closedBaseHashes.has(specObj.approvedHash) &&
      !(baseWasClosed && sameHashAsBase)
    ) {
      violations.push({
        type: 'LEASE_REOPENED',
        file: relSpec,
        specId: specObj.id,
        message: `Specification ${specObj.file} clones Approved-Hash from an already-closed spec on ${resolvedBase}`
      });
    }
  }

  // 6b. Enforce Active Spec Lease across all guarded changed code files (reusing single-pass specsIndex)
  const guardedChangedFiles = changedFiles.filter(
    (f) => !f.startsWith('.specify/tasks/') && isGuardedPath(f, guardedPaths)
  );

  const leaseAudit = evaluateSpecLease(targetDir, guardedChangedFiles, {
    mode: 'pr',
    touchedSpecFiles,
    baseSpecStatuses,
    closedBaseHashes,
    guardedPaths,
    specsIndex
  });

  for (const f of leaseAudit.authorizedFiles) {
    speccedFiles.push(f);
  }
  for (const v of leaseAudit.violations) {
    if (!unspeccedFiles.includes(v.file)) {
      unspeccedFiles.push(v.file);
    }
    violations.push(v);
  }

  // Active specs involved in this changeset
  const touchedSpecSet = new Set(touchedSpecFiles);
  const activeSpecs = allSpecs.filter((s) => {
    if (s.status === 'Superseded') return false;
    if (touchedSpecSet.has(s.relSpecPath)) return true;
    if (s.status === 'Completed') return false;
    return changedFiles.some((f) => matchesTargetPaths(f, s.targetPaths));
  });

  // 6c. Policy file tampering check: modifying protected policy files requires explicit spec Target Path coverage
  for (const f of changedFiles) {
    if (PROTECTED_PR_POLICY_FILES.has(f.toLowerCase())) {
      const coveredByValidSpec = allSpecs.some((s) => {
        if (s.status === 'Superseded' || s.integrity !== 'VALID') return false;
        if (!matchesTargetPaths(f, s.targetPaths)) return false;
        const baseInfo = baseSpecStatuses[s.relSpecPath];
        const bClosed = Boolean(baseInfo && (baseInfo.status === 'Completed' || baseInfo.status === 'Superseded'));
        const sameH = Boolean(baseInfo && baseInfo.approvedHash && baseInfo.approvedHash === s.approvedHash);
        if ((bClosed && sameH) || (s.approvedHash && closedBaseHashes.has(s.approvedHash) && !(bClosed && sameH))) {
          return false;
        }
        if (s.status === 'Approved' || s.status === 'In Progress') return true;
        if (s.status === 'Completed' && touchedSpecSet.has(s.relSpecPath)) return true;
        return false;
      });
      const lowerF = f.toLowerCase();
      if (!coveredByValidSpec && (lowerF === '.specify/config.json' || lowerF === '.specify/constitution.md')) {
        const workspaceCfg = loadGuardedPaths(targetDir);
        if (hasGuardedPathsWeakened(targetDir, resolvedBase, explicitBasePaths, workspaceCfg)) {
          violations.push({
            type: 'POLICY_TAMPER',
            file: f,
            message: `PR attempts to weaken guardedPaths in ${f} without an approved specification covering ${f}`
          });
        }
      } else if (!coveredByValidSpec && lowerF !== '.specify/config.json' && lowerF !== '.specify/constitution.md') {
        violations.push({
          type: 'POLICY_TAMPER',
          file: f,
          message: `PR modifies governance/hook policy file ${f} without an approved specification covering ${f}`
        });
      }
    }
  }

  // 7. Scope leak check for In Progress specs
  for (const spec of activeSpecs) {
    if (spec.status === 'In Progress') {
      const leaks = guardedChangedFiles.filter(
        (f) =>
          !matchesTargetPaths(f, spec.targetPaths) &&
          !allSpecs.some((other) => {
            if (other.id === spec.id || other.status === 'Superseded' || other.integrity !== 'VALID') {
              return false;
            }
            if (!matchesTargetPaths(f, other.targetPaths)) {
              return false;
            }
            if (other.status === 'Approved' || other.status === 'In Progress') {
              return true;
            }
            if (other.status === 'Completed' && touchedSpecSet.has(other.relSpecPath)) {
              const baseInfo = baseSpecStatuses[other.relSpecPath];
              return !(
                baseInfo &&
                (baseInfo.status === 'Completed' || baseInfo.status === 'Superseded') &&
                baseInfo.approvedHash === other.approvedHash
              );
            }
            return false;
          })
      );
      for (const leak of leaks) {
        if (!violations.some((v) => v.type === 'SCOPE_LEAK' && v.file === leak)) {
          violations.push({
            type: 'SCOPE_LEAK',
            file: leak,
            specId: spec.id,
            message: `File ${leak} leaked outside declared Target Path for spec ${spec.file}`
          });
        }
      }
    }
  }

  const passed = bypassed || warnOnly || violations.length === 0;

  // 8. Generate Markdown Summary (reusing single-pass specsIndex)
  let md = '';
  md += `## 🛡️ Nexus Kit Spec Enforcement Guard\n\n`;
  if (bypassed) {
    md += `> **Status:** ⚠️ **BYPASSED** (${bypassReason})\n\n`;
  } else if (passed) {
    md += `> **Status:** ✅ **PASSED** (100% SDD Compliant)\n\n`;
  } else {
    md += `> **Status:** ❌ **FAILED** (${violations.length} SDD Violation${violations.length > 1 ? 's' : ''} detected)\n\n`;
  }

  md += `- **Base Reference:** \`${resolvedBase || 'N/A'}\`\n`;
  md += `- **Head Reference:** \`${headRef}\`\n`;
  md += `- **Total Changed Files:** ${changedFiles.length}\n`;
  md += `- **Specced Code Files:** ${speccedFiles.length}\n`;
  md += `- **Unspecced Code Files:** ${unspeccedFiles.length}\n\n`;

  if (violations.length > 0) {
    md += `### 🚨 Violations Detected\n\n`;
    md += `| Type | File | Message |\n`;
    md += `| :--- | :--- | :--- |\n`;
    for (const v of violations) {
      md += `| \`${v.type}\` | \`${escapeMdCell(v.file)}\` | ${escapeMdCell(v.message)} |\n`;
    }
    md += `\n`;
  }

  if (allSpecs.length > 0) {
    md += `### 📋 Spec Status Board\n\n`;
    md += `| ID | Ver | Status | Integrity | Criteria | Progress | Title |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;
    for (const t of allSpecs) {
      md += `| ${escapeMdCell(t.id)} | ${escapeMdCell(t.version)} | ${escapeMdCell(t.status)} | ${escapeMdCell(t.hashStatus)} | [${t.acDone}/${t.acTotal}] | ${t.progressPercent}% | ${escapeMdCell(t.title)} |\n`;
    }
    md += `\n`;
  }

  // 9. Write to GitHub Step Summary if applicable
  if (summaryFile) {
    try {
      fs.appendFileSync(summaryFile, md, 'utf8');
    } catch (err) {
      console.warn(`[WARN] Could not write to summary file ${summaryFile}: ${err.message}`);
    }
  }

  // 10. Post or update PR sticky comment
  if (commentPr && githubToken) {
    await postOrUpdatePrComment(md, githubToken);
  }

  return {
    passed,
    bypassed,
    bypassReason,
    baseRef: resolvedBase,
    headRef,
    totalChangedFiles: changedFiles.length,
    changedFiles,
    speccedFiles,
    unspeccedFiles,
    activeSpecs,
    violations,
    summaryMarkdown: md
  };
}

/**
 * Posts or updates a sticky comment on the GitHub PR using native fetch.
 */
async function postOrUpdatePrComment(markdownContent, token) {
  try {
    const eventPath = process.env.GITHUB_EVENT_PATH;
    const repoSlug = process.env.GITHUB_REPOSITORY;
    if (!eventPath || !repoSlug || !fs.existsSync(eventPath)) {
      return;
    }

    const eventData = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
    const prNumber = eventData.pull_request?.number;
    if (!prNumber) {
      return;
    }

    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'nexus-kit-guard'
    };

    const listRes = await fetch(`https://api.github.com/repos/${repoSlug}/issues/${prNumber}/comments`, {
      headers
    });

    if (!listRes.ok) {
      return;
    }

    const comments = await listRes.json();
    const existing = Array.isArray(comments)
      ? comments.find((c) => c.body && c.body.includes('Nexus Kit Spec Enforcement Guard'))
      : null;

    if (existing) {
      await fetch(`https://api.github.com/repos/${repoSlug}/issues/comments/${existing.id}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: markdownContent })
      });
    } else {
      await fetch(`https://api.github.com/repos/${repoSlug}/issues/${prNumber}/comments`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: markdownContent })
      });
    }
  } catch (err) {
    console.warn(`[WARN] PR comment posting skipped: ${err.message}`);
  }
}
