/**
 * Nexus Kit — Hardened Path Normalization, Linear-Time Glob Matcher & Guarded Paths Config
 * Zero third-party dependencies. Acyclic leaf module shared across spec-lease, agent-hooks,
 * guard, mcp, and nexus.
 */

import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_GUARDED_PATHS = ['src/', 'lib/', 'create-nexus-kit/lib/', 'create-nexus-kit/bin/'];
export const IS_CASE_INSENSITIVE_OS = process.platform === 'darwin' || process.platform === 'win32';

const REALPATH_SYNC = typeof fs.realpathSync.native === 'function' ? fs.realpathSync.native : fs.realpathSync;

/**
 * Resolves the real filesystem path even when:
 *  - trailing child directories/files do not exist yet (prevents macOS /var -> /private/var ENOENT fail-open)
 *  - an existing component is a dangling symlink pointing to a non-existent guarded target
 *  - returns null on symlink loops (> maxHops) to fail closed
 *
 * @param {string} absPath
 * @param {number} [maxHops=40]
 * @returns {string | null}
 */
function resolveRealPathWithMissingAncestors(absPath, maxHops = 40) {
  let target = path.resolve(absPath);
  let hops = 0;

  while (hops <= maxHops) {
    const missingSegments = [];
    let current = target;
    let followedSymlink = false;

    while (true) {
      try {
        const realExisting = REALPATH_SYNC(current);
        return missingSegments.length > 0
          ? path.join(realExisting, ...missingSegments.reverse())
          : realExisting;
      } catch {
        // Check whether `current` itself is a dangling symlink before walking upward
        try {
          const stat = fs.lstatSync(current);
          if (stat.isSymbolicLink()) {
            hops++;
            if (hops > maxHops) {
              return null;
            }
            const linkTarget = fs.readlinkSync(current);
            const resolvedLink = path.resolve(path.dirname(current), linkTarget);
            target = missingSegments.length > 0
              ? path.join(resolvedLink, ...missingSegments.reverse())
              : resolvedLink;
            followedSymlink = true;
            break;
          }
        } catch {
          // Truly does not exist yet
        }

        const parent = path.dirname(current);
        if (parent === current) {
          return target;
        }
        missingSegments.push(path.basename(current));
        current = parent;
      }
    }

    if (!followedSymlink) {
      break;
    }
  }

  return null;
}

/**
 * Normalizes a file path (relative, POSIX, Windows, or absolute inside targetDir)
 * to a clean repo-relative POSIX path without leading "./".
 * Resolves symlinks for BOTH relative and absolute paths when targetDir is supplied.
 * Returns null if the path escapes targetDir (traversal or symlink escape) or is invalid.
 *
 * @param {string} rawPath
 * @param {string} [targetDir]
 * @returns {string | null}
 */
export function normalizeRelPath(rawPath, targetDir) {
  if (typeof rawPath !== 'string') {
    return null;
  }

  const trimmed = rawPath.trim().replace(/^['"`]+|['"`]+$/g, '').trim();
  if (!trimmed) {
    return null;
  }

  const posixRaw = trimmed.replace(/\\/g, '/');
  const isWinAbs = /^[A-Za-z]:\//.test(posixRaw);
  const isPosixAbs = posixRaw.startsWith('/');

  if (!targetDir) {
    // Reject traversal even when targetDir is omitted
    if (/(?:^|\/)\.\.(?:\/|$)/.test(posixRaw)) {
      return null;
    }
    const normalized = path.posix.normalize(posixRaw);
    if (normalized === '..' || normalized.startsWith('../')) {
      return null;
    }
    const stripped = normalized.replace(/^\/+/, '').replace(/^(\.\/)+/, '');
    return stripped === '.' ? '' : stripped;
  }

  const resolvedTarget = path.resolve(targetDir);
  const normTargetPosix = resolvedTarget.replace(/\\/g, '/');

  // Cross-platform check: Windows drive absolute path on a POSIX workspace
  if (isWinAbs && !/^[A-Za-z]:\//.test(normTargetPosix)) {
    return null;
  }

  const absCandidate = isPosixAbs || isWinAbs
    ? path.resolve(trimmed)
    : path.resolve(resolvedTarget, posixRaw);

  const realTarget = resolveRealPathWithMissingAncestors(resolvedTarget);
  const realCandidate = resolveRealPathWithMissingAncestors(absCandidate);

  // Fail closed on symlink loops
  if (!realTarget || !realCandidate) {
    return null;
  }

  let rel;
  if (IS_CASE_INSENSITIVE_OS) {
    const posixTarget = realTarget.replace(/\\/g, '/').replace(/\/+$/, '');
    const posixCand = realCandidate.replace(/\\/g, '/');
    const lowerTarget = posixTarget.toLowerCase();
    const lowerCand = posixCand.toLowerCase();

    if (lowerCand === lowerTarget) {
      rel = '';
    } else if (lowerCand.startsWith(lowerTarget + '/')) {
      rel = posixCand.slice(posixTarget.length + 1);
    } else {
      return null;
    }
  } else {
    rel = path.relative(realTarget, realCandidate).replace(/\\/g, '/');
    if (rel === '..' || rel.startsWith('../') || path.isAbsolute(rel) || /^[A-Za-z]:\//.test(rel)) {
      return null;
    }
  }

  const cleaned = rel.replace(/^(\.\/)+/, '').replace(/\/+/g, '/');
  return cleaned === '.' ? '' : cleaned;
}

/**
 * Tokenizes a glob pattern into linear matching primitives:
 *  - GLOBSTAR_DIR ('**\/'): 0+ directory segments
 *  - GLOBSTAR ('**'): 0+ any characters
 *  - STAR ('*'): 0+ non-'/' characters
 *  - CHAR: exact literal character
 *
 * @param {string} pattern
 */
function tokenizeGlob(pattern) {
  const tokens = [];
  let i = 0;

  while (i < pattern.length) {
    if (pattern[i] === '*') {
      if (pattern[i + 1] === '*') {
        // Collapse repeated consecutive ** or **/ runs to keep token count minimal
        if (pattern[i + 2] === '/') {
          if (tokens.length === 0 || tokens[tokens.length - 1].type !== 'GLOBSTAR_DIR') {
            tokens.push({ type: 'GLOBSTAR_DIR' });
          }
          i += 3;
        } else {
          if (tokens.length === 0 || tokens[tokens.length - 1].type !== 'GLOBSTAR') {
            tokens.push({ type: 'GLOBSTAR' });
          }
          i += 2;
        }
      } else {
        if (tokens.length === 0 || tokens[tokens.length - 1].type !== 'STAR') {
          tokens.push({ type: 'STAR' });
        }
        i += 1;
      }
    } else {
      tokens.push({ type: 'CHAR', ch: pattern[i] });
      i += 1;
    }
  }

  return tokens;
}

/**
 * Deterministic linear-time DP glob matcher: O(|str| * |pattern|) worst-case,
 * completely immune to catastrophic RegExp backtracking (ReDoS).
 *
 * @param {string} str
 * @param {string} pattern
 * @returns {boolean}
 */
function matchGlobLinear(str, pattern) {
  const tokens = tokenizeGlob(pattern);
  const n = str.length;
  let dp = new Uint8Array(n + 1);
  dp[0] = 1;

  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t];
    const next = new Uint8Array(n + 1);

    if (tok.type === 'CHAR') {
      const ch = tok.ch;
      for (let j = 0; j < n; j++) {
        if (dp[j] && str[j] === ch) {
          next[j + 1] = 1;
        }
      }
    } else if (tok.type === 'STAR') {
      let active = false;
      for (let j = 0; j <= n; j++) {
        if (dp[j]) active = true;
        if (active) next[j] = 1;
        if (j < n && str[j] === '/') active = false;
      }
    } else if (tok.type === 'GLOBSTAR') {
      let active = false;
      for (let j = 0; j <= n; j++) {
        if (dp[j]) active = true;
        if (active) next[j] = 1;
      }
    } else if (tok.type === 'GLOBSTAR_DIR') {
      let active = false;
      for (let j = 0; j <= n; j++) {
        if (dp[j]) {
          next[j] = 1; // 0 directory segments
          active = true;
        }
        if (active && j < n && str[j] === '/') {
          next[j + 1] = 1; // matched segment(s) ending in '/'
        }
      }
    }

    dp = next;
  }

  return dp[n] === 1;
}

/**
 * Matches a normalized POSIX relative file path against a single pattern.
 * Supports:
 *  - Exact paths: "src/auth/login.ts"
 *  - Directory prefixes: "src/auth/" or "src/auth"
 *  - Ellipsis shorthand: "src/..."
 *  - Glob wildcards: "*", "**" (linear-time, ReDoS-safe)
 *  - OS-aware case-insensitive matching on darwin/win32 (override via options.caseInsensitive)
 *
 * @param {string} filePath
 * @param {string} pattern
 * @param {{ caseInsensitive?: boolean }} [options]
 * @returns {boolean}
 */
export function matchesPattern(filePath, pattern, options = {}) {
  if (typeof filePath !== 'string' || typeof pattern !== 'string') {
    return false;
  }

  const caseInsensitive =
    typeof options.caseInsensitive === 'boolean' ? options.caseInsensitive : IS_CASE_INSENSITIVE_OS;

  let normFile = filePath.trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/+/g, '/');
  let normPattern = pattern
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/\/+/g, '/');

  if (!normFile || !normPattern) {
    return false;
  }

  if (caseInsensitive) {
    normFile = normFile.toLowerCase();
    normPattern = normPattern.toLowerCase();
  }

  if (normPattern === '...' || normPattern === '**') {
    return true;
  }
  if (normPattern === '*') {
    return !normFile.includes('/');
  }

  // Legacy ellipsis shorthand: "src/..." -> matches everything under "src/"
  if (normPattern.endsWith('/...')) {
    const prefix = normPattern.slice(0, -4);
    return normFile === prefix || normFile.startsWith(prefix + '/');
  }

  if (normPattern.includes('*')) {
    return matchGlobLinear(normFile, normPattern);
  }

  if (normPattern.endsWith('/')) {
    return normFile.startsWith(normPattern);
  }

  return normFile === normPattern || normFile.startsWith(normPattern + '/');
}

/**
 * Splits a comma-separated Target Path / GUARDED PATHS string into clean patterns.
 * @param {string} rawTargetPath
 * @returns {string[]}
 */
export function parseTargetPaths(rawTargetPath) {
  if (!rawTargetPath || typeof rawTargetPath !== 'string') {
    return [];
  }
  return rawTargetPath
    .split(',')
    .map((p) => p.trim().replace(/^['"`]+|['"`]+$/g, '').trim())
    .filter(Boolean);
}

/**
 * Loads Nexus Kit configuration from .specify/config.json and .specify/constitution.md.
 * Priority:
 *  1. .specify/config.json ("guardedPaths", "allowTestEdits")
 *  2. .specify/constitution.md ("GUARDED PATHS:" or "**GUARDED PATHS:**")
 *  3. Default fallback
 *
 * @param {string} targetDir
 * @param {{ defaultPaths?: string[] }} [options]
 * @returns {{ guardedPaths: string[], allowTestEdits: boolean, source: 'config' | 'constitution' | 'default' }}
 */
export function loadNexusConfig(targetDir, options = {}) {
  const defaultPaths =
    Array.isArray(options.defaultPaths) && options.defaultPaths.length > 0
      ? options.defaultPaths
      : DEFAULT_GUARDED_PATHS;

  let allowTestEdits = true;

  if (targetDir) {
    // Priority 1: .specify/config.json
    const configPath = path.join(targetDir, '.specify', 'config.json');
    if (fs.existsSync(configPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (typeof parsed.allowTestEdits === 'boolean') {
          allowTestEdits = parsed.allowTestEdits;
        }
        if (Array.isArray(parsed.guardedPaths)) {
          const cleaned = parsed.guardedPaths
            .filter((p) => typeof p === 'string' && p.trim().length > 0)
            .map((p) => p.trim());
          if (cleaned.length > 0) {
            return { guardedPaths: cleaned, allowTestEdits, source: 'config' };
          }
        }
      } catch {
        // Malformed config.json falls through safely
      }
    }

    // Priority 2: .specify/constitution.md GUARDED PATHS directive (supports plain & bold Markdown)
    const constPath = path.join(targetDir, '.specify', 'constitution.md');
    if (fs.existsSync(constPath)) {
      try {
        const rawConst = fs.readFileSync(constPath, 'utf8');
        const match = rawConst.match(/\*?\*?GUARDED\s+PATHS\*?\*?\s*:\s*\*?\*?\s*(.+)$/im);
        if (match && match[1]) {
          const parsedPaths = parseTargetPaths(match[1]);
          if (parsedPaths.length > 0) {
            return { guardedPaths: parsedPaths, allowTestEdits, source: 'constitution' };
          }
        }
      } catch {
        // Ignore read error
      }
    }
  }

  return {
    guardedPaths: [...defaultPaths],
    allowTestEdits,
    source: 'default'
  };
}

/**
 * Convenience helper returning the resolved guardedPaths array for targetDir.
 * @param {string} targetDir
 * @param {{ defaultPaths?: string[] }} [options]
 * @returns {string[]}
 */
export function loadGuardedPaths(targetDir, options = {}) {
  return loadNexusConfig(targetDir, options).guardedPaths;
}

/**
 * Checks if a relative POSIX file path falls inside any guardedPath pattern.
 * @param {string} filePath
 * @param {string[]} guardedPaths
 * @param {{ caseInsensitive?: boolean }} [options]
 * @returns {boolean}
 */
export function isGuardedPath(filePath, guardedPaths = DEFAULT_GUARDED_PATHS, options = {}) {
  if (!filePath || !Array.isArray(guardedPaths) || guardedPaths.length === 0) {
    return false;
  }
  return guardedPaths.some((gp) => matchesPattern(filePath, gp, options));
}

/**
 * Checks if a relative POSIX file path matches any pattern in a spec's Target Path list.
 * @param {string} filePath
 * @param {string[]} targetPaths
 * @param {{ caseInsensitive?: boolean }} [options]
 * @returns {boolean}
 */
export function matchesTargetPaths(filePath, targetPaths, options = {}) {
  if (!filePath || !Array.isArray(targetPaths) || targetPaths.length === 0) {
    return false;
  }
  return targetPaths.some((tp) => matchesPattern(filePath, tp, options));
}

/**
 * Determines whether a relative POSIX file path is a test file (exempt during TDD Red phase).
 * @param {string} filePath
 * @returns {boolean}
 */
export function isTestFilePath(filePath) {
  if (!filePath || typeof filePath !== 'string') {
    return false;
  }
  const norm = filePath.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
  return (
    /(?:^|\/)(?:tests|test|__tests__)\//i.test(norm) ||
    /\.(?:test|spec)\.[A-Za-z0-9]+$/i.test(norm)
  );
}
