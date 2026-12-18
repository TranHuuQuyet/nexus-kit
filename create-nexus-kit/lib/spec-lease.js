/**
 * Nexus Kit — Acyclic Leaf Module for Spec Metadata, Canonical SHA-256 Hashing & Active Spec Lease
 * Depends ONLY on Node.js built-ins and ./path-matcher.js to eliminate circular dependencies.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeRelPath,
  loadGuardedPaths,
  isGuardedPath,
  matchesTargetPaths,
  parseTargetPaths
} from './path-matcher.js';

/**
 * Parses spec blockquote metadata (Status, Version, Approved-By, Approved-At, Approved-Hash, Target Path).
 * Only accepts keys from the contiguous leading metadata header block and records a non-enumerable
 * `__duplicateProtectedKeys` flag if duplicate Status or Approved-Hash directives appear anywhere
 * in the document (closing last-write-wins metadata injection attacks).
 *
 * @param {string} rawMarkdown
 * @returns {Record<string, string>}
 */
export function parseSpecMetadata(rawMarkdown) {
  const normalized = String(rawMarkdown || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const meta = {};
  const protectedKeyCounts = { status: 0, 'approved-hash': 0 };
  let inHeaderBlock = true;
  let seenMetaLine = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const match = line.match(/^>\s*\*\*([^:]+):\*\*\s*(.+)$/);

    if (match) {
      const key = match[1].trim();
      const lowerKey = key.toLowerCase();
      if (lowerKey === 'status' || lowerKey === 'approved-hash') {
        protectedKeyCounts[lowerKey]++;
      }

      if (inHeaderBlock) {
        seenMetaLine = true;
        if (!(key in meta)) {
          let val = match[2].trim();
          if (val.startsWith('`') && val.endsWith('`') && val.length >= 2 && !val.slice(1, -1).includes('`')) {
            val = val.slice(1, -1).trim();
          }
          meta[key] = val;
        }
      }
      continue;
    }

    if (seenMetaLine && (trimmed === '---' || /^##\s+/.test(trimmed))) {
      inHeaderBlock = false;
    } else if (/^##\s+/.test(trimmed)) {
      inHeaderBlock = false;
    }
  }

  if (protectedKeyCounts.status > 1 || protectedKeyCounts['approved-hash'] > 1) {
    Object.defineProperty(meta, '__duplicateProtectedKeys', {
      value: true,
      enumerable: false
    });
  }

  return meta;
}

/**
 * Computes canonical SHA-256 hash of a spec document.
 * Excludes dynamic approval header lines and normalizes [x]/[ ] checkboxes so status
 * transitions and AC verification ticks do not trigger false drift warnings,
 * while any edits to requirements, scope, models, or AC wording invalidate the hash.
 *
 * @param {string} rawMarkdown
 * @returns {string}
 */
export function computeSpecHash(rawMarkdown) {
  const lines = String(rawMarkdown || '').replace(/\r\n/g, '\n').split('\n');
  const filteredLines = lines.filter(
    (line) => !/^>\s*\*\*(?:Status|Approved-By|Approved-At|Approved-Hash):\*\*/i.test(line)
  );
  const canonical = filteredLines
    .join('\n')
    .replace(/^(\s*[-*]\s*)\[[xX]\]/gm, '$1[ ]')
    .trim();

  const digest = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  return `sha256:${digest}`;
}

/**
 * Loads and indexes all specifications in .specify/tasks/ in a single disk pass,
 * computing real SHA-256 hashes, AC completion metrics, and Target Paths.
 *
 * @param {string} targetDir
 */
export function loadSpecsIndex(targetDir) {
  const resolvedRoot = path.resolve(targetDir || process.cwd());
  const tasksDir = path.join(resolvedRoot, '.specify', 'tasks');
  if (!fs.existsSync(tasksDir)) {
    return { exists: false, tasksDir, specs: [] };
  }

  const entries = fs
    .readdirSync(tasksDir)
    .filter((f) => (f.endsWith('-spec.md') || f.endsWith('.spec.md')) && !f.startsWith('.'))
    .sort();

  const specs = [];
  for (const filename of entries) {
    const fullPath = path.join(tasksDir, filename);
    let raw = '';
    try {
      raw = fs.readFileSync(fullPath, 'utf8');
    } catch {
      continue;
    }

    const meta = parseSpecMetadata(raw);
    const status = meta['Status'] || 'Draft';
    const version = meta['Version'] || '1.0.0';
    const approvedHash = meta['Approved-Hash'] || '';
    const computedHash = computeSpecHash(raw);
    const targetPathRaw = meta['Target Path'] || meta['Target-Path'] || '';
    const targetPaths = parseTargetPaths(targetPathRaw);
    const relSpecPath = `.specify/tasks/${filename}`;

    let id = filename.replace(/(-spec|\.spec)\.md$/, '');
    let title = filename;
    const titleMatch = raw.match(/^#\s*(?:\[?SPEC-)?([A-Za-z0-9-]+)\]?:\s*(.+)$/m);
    if (titleMatch) {
      id = titleMatch[1].trim();
      title = titleMatch[2].trim();
    }

    let integrity = 'UNAPPROVED';
    const hasHash = Boolean(approvedHash && approvedHash !== 'Pending' && approvedHash !== '[Pending]');
    const hasDuplicateProtectedKeys = Boolean(meta.__duplicateProtectedKeys);
    if (hasDuplicateProtectedKeys) {
      integrity = 'DRIFT';
    } else if (status === 'Approved' || status === 'In Progress' || status === 'Completed') {
      integrity = hasHash && approvedHash === computedHash ? 'VALID' : 'DRIFT';
    }

    const lines = raw.split('\n');
    const explicitAcLines = lines.filter((l) => /^\s*[-*]\s*\[[xX ]\]\s*\*\*AC-/.test(l));
    const acLines =
      explicitAcLines.length > 0
        ? explicitAcLines
        : lines.filter((l) => /^\s*[-*]\s*\[[xX ]\]/.test(l));
    const acTotal = acLines.length;
    const acDone = acLines.filter((l) => /^\s*[-*]\s*\[[xX]\]/.test(l)).length;
    const progressPercent =
      acTotal > 0 ? Math.round((acDone / acTotal) * 100) : status === 'Completed' ? 100 : 0;

    specs.push({
      id,
      file: filename,
      filename,
      relSpecPath,
      fullPath,
      title,
      version,
      status,
      approvedHash,
      computedHash,
      integrity,
      hashStatus: integrity === 'DRIFT' ? 'DRIFTED' : integrity,
      targetPath: targetPathRaw || undefined,
      targetPaths,
      hasDuplicateProtectedKeys,
      acTotal,
      acDone,
      progressPercent
    });
  }

  return { exists: true, tasksDir, specs };
}

/**
 * Evaluates Active Spec Lease coverage for a list of file paths across runtime, commit, or PR modes.
 * Enforces:
 *  - runtime: ONLY Approved / In Progress specs with valid SHA-256 hash hold an Active Write Lease.
 *  - commit / pr: Approved / In Progress (valid hash) OR Completed (valid hash) ONLY IF that exact
 *    spec path (".specify/tasks/<file>") is in touchedSpecFiles AND was NOT already Completed/Superseded
 *    with the same Approved-Hash on baseRef/HEAD (prevents no-op touch & status-downgrade re-opening).
 *  - Superseded specs are always REVOKED and never authorize code edits.
 *
 * @param {string} targetDir
 * @param {string[]} filePaths
 * @param {{
 *   mode?: 'runtime' | 'commit' | 'pr',
 *   touchedSpecFiles?: string[],
 *   baseSpecStatuses?: Record<string, { status: string, approvedHash?: string }>,
 *   guardedPaths?: string[],
 *   specsIndex?: { specs: any[] }
 * }} [options]
 */
export function evaluateSpecLease(targetDir, filePaths = [], options = {}) {
  const resolvedRoot = path.resolve(targetDir || process.cwd());
  const mode = options.mode === 'commit' || options.mode === 'pr' ? options.mode : 'runtime';
  const guardedPaths =
    Array.isArray(options.guardedPaths) && options.guardedPaths.length > 0
      ? options.guardedPaths
      : loadGuardedPaths(resolvedRoot);

  // Strict exact-path matching (no bare basename collision with docs/001-spec.md)
  const touchedSet = new Set();
  if (Array.isArray(options.touchedSpecFiles)) {
    for (const tf of options.touchedSpecFiles) {
      const norm = normalizeRelPath(tf, resolvedRoot) || String(tf || '').replace(/\\/g, '/').replace(/^(\.\/)+/, '');
      if (norm) {
        touchedSet.add(norm);
      }
    }
  }

  const baseSpecStatuses =
    options.baseSpecStatuses && typeof options.baseSpecStatuses === 'object' ? options.baseSpecStatuses : {};
  const closedBaseHashes = new Set(
    options.closedBaseHashes instanceof Set
      ? options.closedBaseHashes
      : Array.isArray(options.closedBaseHashes)
        ? options.closedBaseHashes
        : []
  );

  const index = options.specsIndex || loadSpecsIndex(resolvedRoot);
  const indexedSpecs = index.specs.map((spec) => {
    const isTouched = touchedSet.has(spec.relSpecPath);
    const baseInfo = baseSpecStatuses[spec.relSpecPath] || null;
    const baseWasClosed = Boolean(
      baseInfo && (baseInfo.status === 'Completed' || baseInfo.status === 'Superseded')
    );
    const sameApprovedHashAsBase = Boolean(
      baseInfo &&
        baseInfo.approvedHash &&
        spec.approvedHash &&
        baseInfo.approvedHash === spec.approvedHash
    );
    // Detect cloning/renaming an already-Closed spec (into a brand-new filename OR over a pre-existing Draft/In Review/Approved spec)
    const clonedClosedHash = Boolean(
      spec.approvedHash &&
        spec.approvedHash !== 'Pending' &&
        closedBaseHashes.has(spec.approvedHash) &&
        !(baseWasClosed && sameApprovedHashAsBase)
    );

    let leaseState = 'CLOSED';
    let reopenedAttempt = false;

    if (spec.status === 'Superseded') {
      leaseState = 'REVOKED';
    } else if (clonedClosedHash && (spec.status === 'Completed' || spec.status === 'Approved' || spec.status === 'In Progress')) {
      leaseState = spec.status === 'Completed' ? 'CLOSED' : 'REVOKED';
      reopenedAttempt = true;
    } else if (baseWasClosed && sameApprovedHashAsBase && (spec.status === 'Approved' || spec.status === 'In Progress')) {
      // Status downgrade on an already-Completed/Superseded spec without new re-approval hash
      leaseState = 'REVOKED';
      reopenedAttempt = true;
    } else if (spec.status === 'Completed' && baseWasClosed && sameApprovedHashAsBase && isTouched) {
      // No-op touch on a spec that was ALREADY Completed on baseRef/HEAD
      leaseState = 'CLOSED';
      reopenedAttempt = true;
    } else if ((spec.status === 'Approved' || spec.status === 'In Progress') && spec.integrity === 'VALID') {
      leaseState = 'ACTIVE';
    } else if (spec.status === 'Completed' && spec.integrity === 'VALID') {
      leaseState = mode !== 'runtime' && isTouched ? 'CLOSING_IN_CHANGESET' : 'CLOSED';
    }

    return {
      ...spec,
      isTouched,
      reopenedAttempt,
      leaseState
    };
  });

  const checkedFiles = [];
  const authorizedFiles = [];
  const violations = [];

  for (const rawFile of filePaths) {
    const normFile = normalizeRelPath(rawFile, resolvedRoot);
    if (!normFile || !isGuardedPath(normFile, guardedPaths)) {
      continue;
    }
    checkedFiles.push(normFile);

    const covering = indexedSpecs.filter((s) => matchesTargetPaths(normFile, s.targetPaths));
    const activeLeaseSpecs = covering.filter(
      (s) => s.leaseState === 'ACTIVE' || s.leaseState === 'CLOSING_IN_CHANGESET'
    );
    const driftedActiveSpecs = covering.filter(
      (s) =>
        s.integrity === 'DRIFT' &&
        (s.status === 'Approved' ||
          s.status === 'In Progress' ||
          (mode !== 'runtime' && s.status === 'Completed' && s.isTouched))
    );

    if (driftedActiveSpecs.length > 0) {
      for (const ds of driftedActiveSpecs) {
        violations.push({
          type: 'HASH_DRIFT',
          file: normFile,
          specId: ds.id,
          message: `File ${normFile} belongs to spec ${ds.file} which has hash drift (re-review and run --approve)`
        });
      }
      continue;
    }

    if (activeLeaseSpecs.length > 0) {
      authorizedFiles.push(normFile);
      continue;
    }

    const reopenedSpecs = covering.filter((s) => s.reopenedAttempt);
    const unapprovedSpecs = covering.filter((s) => s.status === 'Draft' || s.status === 'In Review');
    const closedCompletedSpecs = covering.filter((s) => s.status === 'Completed' && s.leaseState === 'CLOSED');
    const supersededSpecs = covering.filter((s) => s.status === 'Superseded');

    if (reopenedSpecs.length > 0) {
      violations.push({
        type: 'LEASE_REOPENED',
        file: normFile,
        specId: reopenedSpecs[0].id,
        message: `File ${normFile} attempted to reuse already-closed spec ${reopenedSpecs[0].file} (already Completed/Superseded on base revision; bump Version and re-approve or create a new spec)`
      });
    } else if (unapprovedSpecs.length > 0) {
      violations.push({
        type: 'UNAPPROVED_SPEC',
        file: normFile,
        specId: unapprovedSpecs[0].id,
        message: `File ${normFile} belongs to spec ${unapprovedSpecs[0].file} which is still in '${unapprovedSpecs[0].status}' status`
      });
    } else if (closedCompletedSpecs.length > 0) {
      violations.push({
        type: 'CLOSED_LEASE',
        file: normFile,
        specId: closedCompletedSpecs[0].id,
        message: `File ${normFile} was only covered by historical Completed spec ${closedCompletedSpecs[0].file} (write lease is CLOSED; create or re-approve an active spec)`
      });
    } else if (supersededSpecs.length > 0) {
      violations.push({
        type: 'SUPERSEDED_SPEC',
        file: normFile,
        specId: supersededSpecs[0].id,
        message: `File ${normFile} is only referenced by Superseded spec ${supersededSpecs[0].file} (write lease REVOKED)`
      });
    } else {
      violations.push({
        type: 'UNSPECCED_CODE',
        file: normFile,
        message: `File ${normFile} is inside guardedPaths without an active Approved/In-Progress specification covering its path`
      });
    }
  }

  return {
    allowed: violations.length === 0,
    mode,
    guardedPaths,
    checkedFiles,
    authorizedFiles,
    activeSpecs: indexedSpecs.map(({ id, file, status, integrity, targetPaths, leaseState }) => ({
      id,
      file,
      status,
      integrity,
      targetPaths,
      leaseState
    })),
    violations
  };
}
