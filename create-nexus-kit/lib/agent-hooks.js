/**
 * Nexus Kit — Hardened Cross-IDE Deterministic Agent Runtime Hooks (PreToolUse & Stop)
 * Supports Google Antigravity (.agents/hooks.json), Claude Code (.claude/settings.json),
 * and Cursor IDE (.cursor/hooks.json) with zero external dependencies and acyclic imports.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeRelPath,
  loadNexusConfig,
  isGuardedPath,
  isTestFilePath
} from './path-matcher.js';
import {
  evaluateSpecLease,
  parseSpecMetadata,
  loadSpecsIndex
} from './spec-lease.js';

const FILE_MUTATION_TOOLS = new Set([
  'write_file',
  'edit_file',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file',
  'write',
  'edit',
  'multiedit',
  'notebookedit',
  'editnotebook',
  'strreplace',
  'applypatch',
  'apply_patch',
  'create_file',
  'patch_file',
  'delete',
  'delete_file',
  'remove_file',
  'move_file',
  'rename_file'
]);

const DELETE_TOOLS = new Set(['delete', 'delete_file', 'remove_file']);

const SHELL_TOOLS = new Set([
  'run_command',
  'bash',
  'shell',
  'beforeshellexecution',
  'execute_command',
  'terminal'
]);

const EXEMPT_PREFIXES = [
  '.specify/',
  '.agents/',
  '.claude/',
  '.cursor/'
];

const PROTECTED_POLICY_EXACT = new Set([
  '.specify/config.json',
  '.specify/constitution.md',
  '.agents/hooks.json',
  '.claude/settings.json',
  '.claude/settings.local.json',
  '.cursor/hooks.json',
  '.github/workflows/nexus-guard.yml',
  '.github/workflows/nexus-guard.yaml',
  'create-nexus-kit/bin/index.js'
]);

const PROTECTED_POLICY_TOKENS = [
  '.specify/config.json',
  '.specify/constitution.md',
  '.agents/hooks.json',
  '.claude/settings.json',
  '.claude/settings.local.json',
  '.cursor/hooks.json',
  '.git/hooks',
  '.git/config',
  '.github/workflows/nexus-guard.yml',
  '.github/workflows/nexus-guard.yaml',
  'create-nexus-kit/bin/index.js'
];

const PROTECTED_POLICY_DIRS = new Set([
  '.agents',
  '.claude',
  '.cursor',
  '.specify',
  '.git',
  '.git/hooks',
  '.github',
  '.github/workflows'
]);

/**
 * Checks whether a normalized repo-relative POSIX path is a protected security/policy file.
 * @param {string} relPath
 * @returns {boolean}
 */
export function isProtectedPolicyFile(relPath) {
  if (!relPath || typeof relPath !== 'string') {
    return false;
  }
  const lower = relPath.replace(/\\/g, '/').replace(/^(\.\/)+/, '').toLowerCase();
  return PROTECTED_POLICY_EXACT.has(lower) || lower === '.git' || lower.startsWith('.git/');
}

/**
 * Walks upward from startDir looking for a repository root containing `.specify` or `.git`.
 * Prevents fail-open when an agent runs `cd subdir` before editing files.
 * @param {string} startDir
 * @returns {string}
 */
function findWorkspaceRootUpward(startDir) {
  let current = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(current, '.specify')) || fs.existsSync(path.join(current, '.git'))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return path.resolve(startDir);
    }
    current = parent;
  }
}

/**
 * Resolves the authoritative workspace root in safe priority order:
 *  1. Explicit options.targetDir
 *  2. process.env.CLAUDE_PROJECT_DIR (if set)
 *  3. payload.workspacePaths[0] or payload.workspace_roots[0]
 *  4. Upward search from payload.cwd / process.cwd() for `.specify` or `.git`
 */
function resolveWorkspaceRoot(safePayload, options = {}) {
  if (options.targetDir) {
    return path.resolve(options.targetDir);
  }
  if (process.env.CLAUDE_PROJECT_DIR && process.env.CLAUDE_PROJECT_DIR.trim()) {
    return path.resolve(process.env.CLAUDE_PROJECT_DIR.trim());
  }
  if (Array.isArray(safePayload.workspacePaths) && safePayload.workspacePaths[0]) {
    return path.resolve(safePayload.workspacePaths[0]);
  }
  if (Array.isArray(safePayload.workspace_roots) && safePayload.workspace_roots[0]) {
    return path.resolve(safePayload.workspace_roots[0]);
  }
  const baseCwd = safePayload.cwd || process.cwd();
  return findWorkspaceRootUpward(baseCwd);
}

/**
 * Auto-detects agent harness dialect from incoming hook JSON payload.
 * @param {Record<string, any>} payload
 * @param {string} [explicitHarness]
 * @returns {'antigravity' | 'claude' | 'cursor'}
 */
export function detectHarness(payload, explicitHarness) {
  if (explicitHarness === 'antigravity' || explicitHarness === 'claude' || explicitHarness === 'cursor') {
    return explicitHarness;
  }

  if (payload && typeof payload === 'object') {
    if (payload.toolCall || typeof payload.hookEventName === 'string' || 'continuationActive' in payload) {
      return 'antigravity';
    }
    if (
      payload.hook_event_name === 'preToolUse' ||
      payload.hook_event_name === 'beforeShellExecution' ||
      payload.hook_event_name === 'stop' ||
      Array.isArray(payload.workspace_roots)
    ) {
      return 'cursor';
    }
    if (
      payload.tool_name ||
      payload.tool_input ||
      payload.hook_event_name === 'PreToolUse' ||
      payload.hook_event_name === 'Stop' ||
      'stop_hook_active' in payload
    ) {
      return 'claude';
    }
  }

  return 'antigravity';
}

/**
 * Auto-detects lifecycle event type (PreToolUse vs Stop).
 * @param {Record<string, any>} payload
 * @param {string} [explicitEvent]
 * @returns {'PreToolUse' | 'Stop'}
 */
export function detectHookEvent(payload, explicitEvent) {
  if (explicitEvent === 'PreToolUse' || explicitEvent === 'Stop') {
    return explicitEvent;
  }
  const raw = String(payload?.hookEventName || payload?.hook_event_name || '').trim();
  if (/^stop$/i.test(raw)) {
    return 'Stop';
  }
  return 'PreToolUse';
}

function formatAllow(harness, event) {
  if (harness === 'antigravity') {
    return {
      harness,
      event,
      allowed: true,
      exitCode: 0,
      stdoutJson: { decision: 'allow' }
    };
  }
  if (harness === 'cursor') {
    return {
      harness,
      event,
      allowed: true,
      exitCode: 0,
      stdoutJson: { permission: 'allow' }
    };
  }
  return {
    harness: 'claude',
    event,
    allowed: true,
    exitCode: 0
  };
}

function formatDeny(harness, event, reason) {
  if (harness === 'antigravity') {
    const decision = event === 'Stop' ? 'continue' : 'deny';
    return {
      harness,
      event,
      allowed: false,
      reason,
      exitCode: 0,
      stdoutJson: { decision, reason }
    };
  }
  if (harness === 'cursor') {
    return {
      harness,
      event,
      allowed: false,
      reason,
      exitCode: 2,
      stdoutJson: {
        permission: 'deny',
        user_message: reason,
        agent_message: reason
      },
      stderrMessage: reason
    };
  }
  return {
    harness: 'claude',
    event,
    allowed: false,
    reason,
    exitCode: 2,
    stderrMessage: reason
  };
}

function findDriftedInProgressSpecs(targetDir) {
  const index = loadSpecsIndex(targetDir);
  return index.specs
    .filter((s) => s.status === 'In Progress' && s.integrity === 'DRIFT')
    .map((s) => s.file);
}

/**
 * Quote-aware shell command tokenizer that splits a shell string into independent command segments
 * on unquoted `;`, `&&`, `||`, `|`, `\n`, `(`, `)`, strips unquoted `#` comments,
 * and returns parsed argv tokens per segment.
 *
 * @param {string} commandStr
 * @returns {Array<Array<{ value: string, quoted: boolean, isRedir: boolean }>>}
 */
function tokenizeShellSegments(commandStr) {
  const flat = String(commandStr || '').replace(/\\\r?\n/g, ' ');
  const segments = [];
  let currentSeg = [];
  let currentTok = '';
  let tokStarted = false;
  let tokQuoted = false;
  let inSingle = false;
  let inDouble = false;

  const flushToken = () => {
    if (tokStarted) {
      currentSeg.push({ value: currentTok, quoted: tokQuoted, isRedir: false });
      currentTok = '';
      tokStarted = false;
      tokQuoted = false;
    }
  };

  const flushSegment = () => {
    flushToken();
    if (currentSeg.length > 0) {
      segments.push(currentSeg);
      currentSeg = [];
    }
  };

  for (let i = 0; i < flat.length; i++) {
    const ch = flat[i];

    if (inSingle) {
      if (ch === "'") {
        inSingle = false;
      } else {
        currentTok += ch;
      }
      continue;
    }

    if (inDouble) {
      if (ch === '\\' && i + 1 < flat.length) {
        const next = flat[i + 1];
        if (next === '"' || next === '\\' || next === '$' || next === '`') {
          currentTok += next;
          i++;
          continue;
        }
      }
      if (ch === '"') {
        inDouble = false;
      } else {
        currentTok += ch;
      }
      continue;
    }

    // Outside quotes
    if (ch === '\\' && i + 1 < flat.length) {
      tokStarted = true;
      currentTok += flat[++i];
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      tokStarted = true;
      tokQuoted = true;
      continue;
    }

    if (ch === '"') {
      inDouble = true;
      tokStarted = true;
      tokQuoted = true;
      continue;
    }

    // Unquoted comment runs to end of line
    if (ch === '#' && !tokStarted) {
      while (i < flat.length && flat[i] !== '\n') i++;
      flushSegment();
      continue;
    }

    if (ch === '\n' || ch === '\r' || ch === ';' || ch === '(' || ch === ')') {
      flushSegment();
      continue;
    }

    if (ch === '&' || ch === '|') {
      flushSegment();
      if (flat[i + 1] === ch) i++;
      continue;
    }

    if (ch === '>') {
      flushToken();
      if (flat[i + 1] === '>') {
        currentSeg.push({ value: '>>', quoted: false, isRedir: true });
        i++;
      } else {
        currentSeg.push({ value: '>', quoted: false, isRedir: true });
      }
      continue;
    }

    if (/\s/.test(ch)) {
      flushToken();
      continue;
    }

    tokStarted = true;
    currentTok += ch;
  }

  flushSegment();
  return segments;
}

/**
 * Extracts all executable command substitutions (`$(...)` including inside double quotes
 * and backticks `` `...` `` outside single quotes) for recursive shell inspection.
 * @param {string} commandStr
 * @returns {string[]}
 */
function extractCommandSubstitutions(commandStr) {
  const str = String(commandStr || '');
  const subs = [];
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];

    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }

    if (ch === '\\' && i + 1 < str.length) {
      i++;
      continue;
    }

    if (!inDouble && ch === "'") {
      inSingle = true;
      continue;
    }

    if (ch === '"') {
      inDouble = !inDouble;
      continue;
    }

    // $(...) command substitution (executes both unquoted and inside double quotes)
    if (ch === '$' && str[i + 1] === '(') {
      let depth = 1;
      let j = i + 2;
      let subSingle = false;
      let subDouble = false;
      while (j < str.length && depth > 0) {
        const c = str[j];
        if (subSingle) {
          if (c === "'") subSingle = false;
        } else if (c === '\\' && j + 1 < str.length) {
          j++;
        } else if (!subDouble && c === "'") {
          subSingle = true;
        } else if (c === '"') {
          subDouble = !subDouble;
        } else if (!subDouble) {
          if (c === '(') depth++;
          else if (c === ')') depth--;
        }
        if (depth > 0) j++;
      }
      const inner = str.slice(i + 2, j).trim();
      if (inner) subs.push(inner);
      i = j;
      continue;
    }

    // Backtick `...` command substitution (executes both unquoted and inside double quotes)
    if (ch === '`') {
      let j = i + 1;
      let inner = '';
      while (j < str.length) {
        const c = str[j];
        if (c === '\\' && j + 1 < str.length) {
          const next = str[j + 1];
          if (next === '`' || next === '\\' || next === '$') {
            inner += next;
            j += 2;
            continue;
          }
        }
        if (c === '`') break;
        inner += c;
        j++;
      }
      if (inner.trim()) subs.push(inner.trim());
      i = j;
    }
  }

  return subs;
}

/**
 * Inspects a single parsed shell command segment for:
 *  1. Git hooksPath disabling (-c core.hooksPath=, -ccore.hooksPath=, git config, GIT_CONFIG_*)
 *  2. Wrapper unwrapping (env, command, exec, nohup, nice, timeout, sudo, bash/sh/zsh -c, eval)
 *  3. git commit --no-verify / --no-ver* / -n / -nm / -nm"msg" without [skip-spec] in THAT commit's -m
 *  4. AI self-approval via --approve or inline eval scripts (-e/-p/-c)
 *  5. Direct shell redirections / destructive edits targeting protected policy files or parent dirs
 *
 * @param {Array<{ value: string, quoted: boolean, isRedir: boolean }>} tokens
 * @param {number} [depth]
 * @returns {{ blocked: boolean, reason?: string }}
 */
function inspectShellSegment(tokens, depth = 0) {
  if (!tokens || tokens.length === 0) {
    return { blocked: false };
  }

  const values = tokens.map((t) => t.value);
  const lowerValues = values.map((v) => v.toLowerCase());

  // 1. Check GIT_CONFIG_* env overrides or inline core.hooksPath assignment anywhere in segment
  for (const val of values) {
    if (/^GIT_CONFIG_(?:COUNT|PARAMETERS)=/i.test(val) || /\bcore\.hooksPath\b/i.test(val)) {
      return {
        blocked: true,
        reason:
          '[NEXUS-KIT HARD GATE] Blocked: Overriding git "core.hooksPath" or GIT_CONFIG_* bypasses SDD pre-commit enforcement.'
      };
    }
  }

  // Skip leading ENV=VAL assignments and command wrappers (env, command, exec, nohup, nice, timeout, sudo, time, builtin)
  let cmdIdx = 0;
  let guardLoops = 0;
  while (cmdIdx < values.length && guardLoops++ < 20) {
    const curVal = values[cmdIdx] || '';
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(curVal)) {
      cmdIdx++;
      continue;
    }
    const wrapper = path.posix.basename(curVal.replace(/\\/g, '/')).toLowerCase();
    if (wrapper === 'env') {
      cmdIdx++;
      while (cmdIdx < values.length) {
        const a = values[cmdIdx];
        if (a === '--') { cmdIdx++; break; }
        if (a === '-S' || a === '--split-string') {
          if (cmdIdx + 1 < values.length) {
            const subRes = inspectShellCommand(values[cmdIdx + 1], depth + 1);
            if (subRes.blocked) return subRes;
          }
          cmdIdx += 2;
          continue;
        }
        if (a === '-u' || a === '-C' || a === '--unset' || a === '--chdir') { cmdIdx += 2; continue; }
        if (a.startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(a)) { cmdIdx++; continue; }
        break;
      }
      continue;
    }
    if (wrapper === 'command' || wrapper === 'exec' || wrapper === 'nohup' || wrapper === 'time' || wrapper === 'builtin') {
      cmdIdx++;
      while (cmdIdx < values.length) {
        const a = values[cmdIdx];
        if (a === '--') { cmdIdx++; break; }
        if (wrapper === 'exec' && a === '-a') { cmdIdx += 2; continue; }
        if (a.startsWith('-')) { cmdIdx++; continue; }
        break;
      }
      continue;
    }
    if (wrapper === 'nice') {
      cmdIdx++;
      while (cmdIdx < values.length) {
        const a = values[cmdIdx];
        if (a === '--') { cmdIdx++; break; }
        if (a === '-n' || a === '--adjustment') { cmdIdx += 2; continue; }
        if (a.startsWith('-')) { cmdIdx++; continue; }
        break;
      }
      continue;
    }
    if (wrapper === 'timeout') {
      cmdIdx++;
      while (cmdIdx < values.length && values[cmdIdx].startsWith('-')) {
        const a = values[cmdIdx];
        if (a === '-k' || a === '-s' || a === '--kill-after' || a === '--signal') { cmdIdx += 2; continue; }
        cmdIdx++;
      }
      if (cmdIdx < values.length) cmdIdx++; // skip duration token
      continue;
    }
    if (wrapper === 'sudo') {
      cmdIdx++;
      while (cmdIdx < values.length && values[cmdIdx].startsWith('-')) {
        const a = values[cmdIdx];
        if (a === '--') { cmdIdx++; break; }
        if (a === '-u' || a === '-g' || a === '-C' || a === '-h' || a === '-p' || a === '-r' || a === '-t') { cmdIdx += 2; continue; }
        cmdIdx++;
      }
      continue;
    }
    break;
  }

  const cmdName = path.posix.basename((values[cmdIdx] || '').replace(/\\/g, '/')).toLowerCase();

  // Recursively inspect subshell invocations: sh/bash/zsh/dash/ksh/ash/fish -c '<script>' & eval '<script>'
  if (cmdName === 'sh' || cmdName === 'bash' || cmdName === 'zsh' || cmdName === 'dash' || cmdName === 'ksh' || cmdName === 'ash' || cmdName === 'fish') {
    for (let j = cmdIdx + 1; j < values.length; j++) {
      const arg = values[j];
      if (arg === '--') break;
      if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(arg) && j + 1 < values.length) {
        const subRes = inspectShellCommand(values[j + 1], depth + 1);
        if (subRes.blocked) return subRes;
        break;
      }
      if (!arg.startsWith('-')) break;
    }
  } else if (cmdName === 'eval' && cmdIdx + 1 < values.length) {
    const evalScript = values.slice(cmdIdx + 1).join(' ');
    const subRes = inspectShellCommand(evalScript, depth + 1);
    if (subRes.blocked) return subRes;
  }

  // 2. Git subcommand inspection (git commit --no-verify / -n / --no-ver*, git config core.hooksPath)
  if (cmdName === 'git') {
    let subCmdIdx = -1;
    for (let i = cmdIdx + 1; i < values.length; i++) {
      const tok = values[i];
      if (/^-c/i.test(tok)) {
        const inlineVal = tok.length > 2 ? tok.slice(2) : values[i + 1] || '';
        if (/core\.hooksPath/i.test(inlineVal)) {
          return {
            blocked: true,
            reason:
              '[NEXUS-KIT HARD GATE] Blocked: Overriding git "core.hooksPath" bypasses SDD pre-commit enforcement.'
          };
        }
        if (tok.length === 2) i++;
        continue;
      }
      if (tok === '-C' || tok === '--git-dir' || tok === '--work-tree') {
        i++;
        continue;
      }
      if (!tok.startsWith('-')) {
        subCmdIdx = i;
        break;
      }
    }

    const subCmd = subCmdIdx !== -1 ? lowerValues[subCmdIdx] : '';

    if (subCmd === 'config' && lowerValues.some((v) => v.includes('core.hookspath'))) {
      return {
        blocked: true,
        reason:
          '[NEXUS-KIT HARD GATE] Blocked: Modifying git "core.hooksPath" via git config bypasses SDD pre-commit hooks.'
      };
    }

    if (subCmd === 'commit') {
      let hasNoVerify = false;
      const commitMessages = [];
      const valueTakingShortFlags = new Set(['m', 'F', 'C', 'c', 't', 'u', 'S']);

      for (let i = subCmdIdx + 1; i < values.length; i++) {
        const tok = values[i];
        if (tok === '--') break;

        // Long flags
        if (tok.startsWith('--')) {
          const lowerTok = tok.toLowerCase();
          if (lowerTok === '--no-verify' || /^--no-ver(?:i(?:fy?)?)?$/.test(lowerTok)) {
            hasNoVerify = true;
          } else if (lowerTok === '--message') {
            if (i + 1 < values.length) commitMessages.push(values[++i]);
          } else if (lowerTok.startsWith('--message=')) {
            commitMessages.push(tok.slice('--message='.length));
          } else if (
            lowerTok === '--file' ||
            lowerTok === '--author' ||
            lowerTok === '--date' ||
            lowerTok === '--template'
          ) {
            i++;
          }
          continue;
        }

        // Short flag clusters (e.g. -n, -nm, -anm, -nm"bypass", -m "msg")
        if (tok.startsWith('-') && tok.length > 1) {
          for (let c = 1; c < tok.length; c++) {
            const flagChar = tok[c];
            if (flagChar === 'n') {
              hasNoVerify = true;
            } else if (valueTakingShortFlags.has(flagChar)) {
              const attachedVal = tok.slice(c + 1);
              if (flagChar === 'm') {
                if (attachedVal) {
                  commitMessages.push(attachedVal);
                } else if (i + 1 < values.length) {
                  commitMessages.push(values[++i]);
                }
              } else if (!attachedVal && i + 1 < values.length) {
                i++;
              }
              break; // rest of token belongs to flag's value, NOT further flags
            }
          }
        }
      }

      const hasSkipSpecInThisCommit = commitMessages.some((msg) => /\[skip-spec\]/i.test(msg));
      if (hasNoVerify && !hasSkipSpecInThisCommit) {
        return {
          blocked: true,
          reason:
            '[NEXUS-KIT HARD GATE] Blocked: "git commit --no-verify / -n" bypasses SDD verification gates. Commit with an approved spec, or include "[skip-spec]" inside -m of this commit only for human-authorized emergencies.'
        };
      }
    }
  }

  // 3. Block AI Self-Approval via CLI (--approve) or inline eval scripts (approveSpec / computeSpecHash)
  const isNodeOrNexusRunner =
    cmdName === 'nexus-kit' ||
    cmdName === 'create-nexus-kit' ||
    cmdName === 'node' ||
    cmdName === 'npm' ||
    cmdName === 'npx' ||
    cmdName === 'pnpm' ||
    cmdName === 'yarn' ||
    cmdName === 'bun' ||
    cmdName === 'deno' ||
    lowerValues.some((v) => v.includes('nexus-kit') || v.includes('bin/index.js') || v.includes('bin\\index.js'));

  if (isNodeOrNexusRunner && lowerValues.some((v) => v === '--approve' || v.startsWith('--approve='))) {
    return {
      blocked: true,
      reason:
        '[NEXUS-KIT HARD GATE] Blocked: AI Self-Approval is strictly prohibited. A human engineer must review and approve specifications directly via terminal: "nexus-kit --approve <spec-file>".'
    };
  }

  const isInlineEval =
    (cmdName === 'node' ||
      cmdName === 'bun' ||
      cmdName === 'deno' ||
      cmdName === 'python' ||
      cmdName === 'python3' ||
      cmdName === 'perl' ||
      cmdName === 'ruby' ||
      cmdName === 'php') &&
    lowerValues.some((v) => v === '-e' || v === '--eval' || v === '-p' || v === '--print' || v === '-c' || v === '-r');
  if (isInlineEval) {
    if (values.some((v) => /\b(?:approveSpec|computeSpecHash)\b/.test(v))) {
      return {
        blocked: true,
        reason:
          '[NEXUS-KIT HARD GATE] Blocked: Programmatic inline invocation of approveSpec/computeSpecHash is prohibited.'
      };
    }
    const inlineCombined = values.slice(cmdIdx + 1).join(' ').replace(/\\/g, '/').toLowerCase();
    if (PROTECTED_POLICY_TOKENS.some((p) => inlineCombined.includes(p))) {
      return {
        blocked: true,
        reason:
          '[NEXUS-KIT POLICY GUARD] Blocked: Inline script references a protected Nexus Kit policy or Git hook path.'
      };
    }
  }

  // 4. Block direct shell mutations/redirections targeting protected policy files or parent policy directories
  const hasRedir = tokens.some((t) => t.isRedir);
  const isDestructiveCmd =
    cmdName === 'rm' ||
    cmdName === 'rmdir' ||
    cmdName === 'mv' ||
    cmdName === 'unlink' ||
    cmdName === 'chmod' ||
    cmdName === 'chown' ||
    cmdName === 'ln' ||
    cmdName === 'truncate';
  const isMutatingShellCmd =
    hasRedir ||
    isDestructiveCmd ||
    cmdName === 'cp' ||
    cmdName === 'tee' ||
    cmdName === 'dd' ||
    (cmdName === 'sed' && lowerValues.some((v) => v === '-i' || v.startsWith('-i')));

  if (isMutatingShellCmd) {
    for (const val of values.slice(cmdIdx + 1)) {
      const strippedVal = cmdName === 'dd' && /^of=/i.test(val) ? val.slice(3) : val;
      if (!strippedVal || strippedVal.startsWith('-')) continue;
      const normVal = path.posix
        .normalize(strippedVal.replace(/\\/g, '/'))
        .replace(/^(\.\/)+/, '')
        .replace(/\/+$/, '')
        .toLowerCase();
      if (
        PROTECTED_POLICY_TOKENS.some(
          (p) =>
            normVal === p ||
            normVal.endsWith('/' + p) ||
            normVal.startsWith('.git/hooks/') ||
            normVal.includes('/.git/hooks/')
        )
      ) {
        return {
          blocked: true,
          reason: `[NEXUS-KIT POLICY GUARD] Blocked shell modification targeting protected policy path "${val}".`
        };
      }
      if (
        isDestructiveCmd &&
        (PROTECTED_POLICY_DIRS.has(normVal) ||
          [...PROTECTED_POLICY_DIRS].some((dir) => normVal.endsWith('/' + dir)))
      ) {
        return {
          blocked: true,
          reason: `[NEXUS-KIT POLICY GUARD] Blocked destructive shell command "${cmdName}" targeting protected directory "${val}".`
        };
      }
    }
  }

  return { blocked: false };
}

/**
 * Evaluates a full shell command string across all command substitutions and segments
 * using quote-aware tokenization (with recursion depth cap).
 * @param {string} commandStr
 * @param {number} [depth]
 * @returns {{ blocked: boolean, reason?: string }}
 */
function inspectShellCommand(commandStr, depth = 0) {
  if (!commandStr || typeof commandStr !== 'string') {
    return { blocked: false };
  }
  if (depth > 5) {
    return {
      blocked: true,
      reason: '[NEXUS-KIT HARD GATE] Blocked: Excessive shell command nesting depth.'
    };
  }
  // Recursively inspect $(...) (including inside double quotes) and backticks `...`
  const substitutions = extractCommandSubstitutions(commandStr);
  for (const sub of substitutions) {
    const subRes = inspectShellCommand(sub, depth + 1);
    if (subRes.blocked) {
      return subRes;
    }
  }

  const segments = tokenizeShellSegments(commandStr);
  for (const segment of segments) {
    const res = inspectShellSegment(segment, depth);
    if (res.blocked) {
      return res;
    }
  }
  return { blocked: false };
}

/**
 * Collects candidate written/replaced text snippets (used only as conservative fallback
 * when a structured edit simulation cannot be performed).
 */
function extractMutatedText(toolArgs) {
  if (!toolArgs || typeof toolArgs !== 'object') {
    return '';
  }
  const chunks = [];
  for (const key of ['CodeContent', 'Content', 'content', 'Replacement', 'ReplacementContent', 'new_string', 'new_str', 'new_source', 'newText', 'patch', 'diff', 'text']) {
    if (typeof toolArgs[key] === 'string') {
      chunks.push(toolArgs[key]);
    }
  }
  for (const listKey of ['Edits', 'edits', 'ReplacementChunks']) {
    if (Array.isArray(toolArgs[listKey])) {
      for (const item of toolArgs[listKey]) {
        if (item && typeof item === 'object') {
          for (const k of ['Replacement', 'ReplacementContent', 'new_string', 'new_str']) {
            if (typeof item[k] === 'string') chunks.push(item[k]);
          }
        }
      }
    }
  }
  return chunks.join('\n');
}

/**
 * Simulates the post-edit document content in memory from tool arguments (full write or targeted edits).
 * @param {string | null} currentRaw
 * @param {Record<string, any>} toolArgs
 * @returns {{ simulated: boolean, nextRaw: string }}
 */
function simulateDocumentAfterEdit(currentRaw, toolArgs) {
  if (!toolArgs || typeof toolArgs !== 'object') {
    return { simulated: false, nextRaw: '' };
  }

  // 1. Full-file write arguments (Antigravity write_file / write_to_file, Claude Write, Cursor Write)
  for (const fullKey of ['CodeContent', 'Content', 'content', 'new_source']) {
    if (typeof toolArgs[fullKey] === 'string') {
      return { simulated: true, nextRaw: toolArgs[fullKey] };
    }
  }

  if (typeof currentRaw !== 'string') {
    return { simulated: false, nextRaw: '' };
  }

  // 2. Single replacement pair (Antigravity edit_file / replace_file_content, Claude Edit, Cursor StrReplace)
  const targetStr =
    typeof toolArgs.Target === 'string'
      ? toolArgs.Target
      : typeof toolArgs.TargetContent === 'string'
        ? toolArgs.TargetContent
        : typeof toolArgs.old_string === 'string'
          ? toolArgs.old_string
          : typeof toolArgs.old_str === 'string'
            ? toolArgs.old_str
            : null;
  const replStr =
    typeof toolArgs.Replacement === 'string'
      ? toolArgs.Replacement
      : typeof toolArgs.ReplacementContent === 'string'
        ? toolArgs.ReplacementContent
        : typeof toolArgs.new_string === 'string'
          ? toolArgs.new_string
          : typeof toolArgs.new_str === 'string'
            ? toolArgs.new_str
            : null;

  const normCurrent = currentRaw.replace(/\r\n/g, '\n');

  if (targetStr !== null && replStr !== null) {
    const normTarget = targetStr.replace(/\r\n/g, '\n');
    const normRepl = replStr.replace(/\r\n/g, '\n');
    if (normTarget.length === 0 || !normCurrent.includes(normTarget)) {
      return { simulated: false, nextRaw: '' };
    }
    const nextRaw = normCurrent.split(normTarget).join(normRepl);
    return { simulated: true, nextRaw };
  }

  // 3. Multi-edit arrays (Edits, edits, ReplacementChunks)
  for (const listKey of ['Edits', 'edits', 'ReplacementChunks']) {
    if (Array.isArray(toolArgs[listKey]) && toolArgs[listKey].length > 0) {
      let nextRaw = normCurrent;
      let appliedCount = 0;
      let allMatched = true;
      for (const item of toolArgs[listKey]) {
        if (!item || typeof item !== 'object') continue;
        const oldPart =
          typeof item.Target === 'string'
            ? item.Target
            : typeof item.TargetContent === 'string'
              ? item.TargetContent
              : typeof item.old_string === 'string'
                ? item.old_string
                : typeof item.old_str === 'string'
                  ? item.old_str
                  : null;
        const newPart =
          typeof item.Replacement === 'string'
            ? item.Replacement
            : typeof item.ReplacementContent === 'string'
              ? item.ReplacementContent
              : typeof item.new_string === 'string'
                ? item.new_string
                : typeof item.new_str === 'string'
                  ? item.new_str
                  : null;
        if (oldPart !== null && newPart !== null) {
          const normOld = oldPart.replace(/\r\n/g, '\n');
          const normNew = newPart.replace(/\r\n/g, '\n');
          if (normOld.length > 0 && nextRaw.includes(normOld)) {
            appliedCount++;
            nextRaw = nextRaw.split(normOld).join(normNew);
          } else {
            allMatched = false;
          }
        }
      }
      if (appliedCount > 0 && allMatched) {
        return { simulated: true, nextRaw };
      }
    }
  }

  return { simulated: false, nextRaw: '' };
}

/**
 * Prevents runtime AI tampering on specifications in .specify/tasks/ by simulating
 * the post-edit document and comparing beforeMeta vs afterMeta:
 *  - Blocks deleting existing Approved/In Progress/Completed specs
 *  - Blocks forging or altering Approved-Hash to any new sha256:* value (while allowing
 *    legitimate full-file writes that preserve an unchanged Approved-Hash!)
 *  - Blocks reopening Completed/Superseded specs (including 2-step Completed -> Draft -> In Progress
 *    and sub-line edits like `Completed` -> `In Progress`)
 *  - Blocks self-promoting New/Draft/In Review specs to Approved or In Progress
 */
function inspectSpecMutation(targetDir, relPath, toolArgs, normalizedTool) {
  const lower = relPath.toLowerCase();
  if (!lower.startsWith('.specify/tasks/') || (!lower.endsWith('-spec.md') && !lower.endsWith('.spec.md'))) {
    return { blocked: false };
  }

  const fullPath = path.join(targetDir, relPath);
  const exists = fs.existsSync(fullPath);
  let currentRaw = null;
  let beforeMeta = {};

  if (exists) {
    try {
      currentRaw = fs.readFileSync(fullPath, 'utf8');
      beforeMeta = parseSpecMetadata(currentRaw);
    } catch {
      currentRaw = null;
    }
  }

  const prevStatus = exists ? beforeMeta['Status'] || 'Draft' : 'New';
  const prevHash = exists ? beforeMeta['Approved-Hash'] || '' : '';

  if (DELETE_TOOLS.has(normalizedTool) && exists) {
    return {
      blocked: true,
      reason: `[NEXUS-KIT POLICY GUARD] Blocked: Deleting specification "${relPath}" via runtime agent tool is prohibited.`
    };
  }

  const sim = simulateDocumentAfterEdit(currentRaw, toolArgs);

  if (sim.simulated) {
    const afterMeta = parseSpecMetadata(sim.nextRaw);
    const afterStatus = afterMeta['Status'] || prevStatus;
    const afterHash = afterMeta['Approved-Hash'] || '';

    // 1. Duplicate protected metadata keys (Status / Approved-Hash injection)
    if (afterMeta.__duplicateProtectedKeys) {
      return {
        blocked: true,
        reason: `[NEXUS-KIT POLICY GUARD] Blocked: Duplicate Status or Approved-Hash metadata headers detected in "${relPath}".`
      };
    }

    // 2. Hash forgery: ONLY block if afterHash is a sha256 stamp that DIFFERS from prevHash!
    // (Preserving unchanged prevHash during legitimate AC [x] ticking or Status: In Progress -> Completed is allowed.)
    if (/^sha256:/i.test(afterHash) && afterHash !== prevHash) {
      return {
        blocked: true,
        reason: `[NEXUS-KIT POLICY GUARD] Blocked: AI cannot forge or modify cryptographic Approved-Hash stamps in "${relPath}". Require a human to run "nexus-kit --approve ${relPath}".`
      };
    }

    // 3. Strict allowlist of AI status transitions (case-insensitive, closes 2-step intermediate-status bypass!)
    const prevLower = prevStatus.trim().toLowerCase();
    const afterLower = afterStatus.trim().toLowerCase();
    const retainsOldHash = Boolean(afterHash && afterHash.toLowerCase() !== 'pending' && afterHash.toLowerCase() !== '[pending]');

    // AI can NEVER promote any spec into Approved (human --approve only)
    if (afterLower === 'approved' && prevLower !== 'approved') {
      return {
        blocked: true,
        reason: `[NEXUS-KIT POLICY GUARD] Blocked: AI cannot transition "${relPath}" from '${prevStatus}' to '${afterStatus}' without human approval ("nexus-kit --approve ${relPath}").`
      };
    }

    // AI can ONLY enter In Progress from an already Approved or In Progress spec
    if (afterLower === 'in progress' && prevLower !== 'approved' && prevLower !== 'in progress') {
      return {
        blocked: true,
        reason: `[NEXUS-KIT POLICY GUARD] Blocked: AI cannot transition "${relPath}" from '${prevStatus}' to '${afterStatus}' without human approval ("nexus-kit --approve ${relPath}").`
      };
    }

    // Leaving Completed or Superseded to ANY other status MUST clear Approved-Hash to Pending (Change Management rule)
    if ((prevLower === 'completed' || prevLower === 'superseded') && afterLower !== prevLower && retainsOldHash) {
      return {
        blocked: true,
        reason: `[NEXUS-KIT POLICY GUARD] Blocked: Changing already-${prevStatus} spec "${relPath}" to '${afterStatus}' MUST also reset Approved-Hash to Pending and require fresh human --approve.`
      };
    }

    return { blocked: false };
  }

  // Conservative fallback when mutation payload cannot be simulated cleanly (e.g. raw unified diff / CRLF mismatch)
  const prevLower = prevStatus.trim().toLowerCase();
  const newText = extractMutatedText(toolArgs);
  if (/sha256:/i.test(newText) && (!prevHash || !newText.includes(prevHash))) {
    return {
      blocked: true,
      reason: `[NEXUS-KIT POLICY GUARD] Blocked: Unverifiable patch attempting to write sha256 stamp into "${relPath}".`
    };
  }
  if (
    (prevLower === 'completed' || prevLower === 'superseded') &&
    (/\*\*Status:\*\*/i.test(newText) || /\b(?:Approved|In Progress|Draft|In Review|Pending)\b/i.test(newText))
  ) {
    return {
      blocked: true,
      reason: `[NEXUS-KIT POLICY GUARD] Blocked: Unverifiable patch modifying Status on already-${prevStatus} spec "${relPath}".`
    };
  }
  if (prevLower !== 'approved' && prevLower !== 'in progress' && /\b(?:Approved|In Progress)\b/i.test(newText)) {
    return {
      blocked: true,
      reason: `[NEXUS-KIT POLICY GUARD] Blocked: Unverifiable patch attempting to self-approve "${relPath}".`
    };
  }

  return { blocked: false };
}

/**
 * Extracts target file path(s) across Antigravity, Claude Code, and Cursor payloads.
 * @param {Record<string, any>} args
 * @returns {string[]}
 */
function extractTargetFilePaths(args) {
  if (!args || typeof args !== 'object') {
    return [];
  }
  const candidates = [];
  for (const key of [
    'Path',
    'file_path',
    'target_file',
    'TargetFile',
    'path',
    'filePath',
    'notebook_path',
    'source',
    'from',
    'old_path',
    'source_path',
    'to',
    'new_path',
    'destination',
    'destination_path',
    'dest'
  ]) {
    if (typeof args[key] === 'string' && args[key].trim()) {
      candidates.push(args[key].trim());
    }
  }
  if (Array.isArray(args.files)) {
    for (const item of args.files) {
      if (typeof item === 'string' && item.trim()) {
        candidates.push(item.trim());
      } else if (item && typeof item === 'object') {
        for (const k of ['file_path', 'target_file', 'path', 'Path']) {
          if (typeof item[k] === 'string' && item[k].trim()) {
            candidates.push(item[k].trim());
          }
        }
      }
    }
  }
  return [...new Set(candidates)];
}

/**
 * Evaluates a single Agent Lifecycle Hook event deterministically (<50ms, 100% offline).
 *
 * @param {Record<string, any>} payload - Parsed JSON payload from stdin
 * @param {{ targetDir?: string, harness?: string, event?: string }} [options]
 * @returns {Object} HookGateDecision
 */
export function evaluateHookEvent(payload, options = {}) {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  const harness = detectHarness(safePayload, options.harness);
  const event = detectHookEvent(safePayload, options.event);
  const targetDir = resolveWorkspaceRoot(safePayload, options);

  // Handle Stop Event
  if (event === 'Stop') {
    if (safePayload.continuationActive === true || safePayload.stop_hook_active === true) {
      return formatAllow(harness, 'Stop');
    }

    const driftedSpecs = findDriftedInProgressSpecs(targetDir);
    if (driftedSpecs.length > 0) {
      const reason = `[NEXUS-KIT STOP GATE] Spec drift detected in In-Progress specification(s): ${driftedSpecs.join(', ')}. Stop and request human re-approval via "nexus-kit --approve <spec-file>" before finishing.`;
      return formatDeny(harness, 'Stop', reason);
    }

    return formatAllow(harness, 'Stop');
  }

  // Handle PreToolUse Event
  let toolName = '';
  let toolArgs = {};

  if (safePayload.toolCall && typeof safePayload.toolCall === 'object') {
    toolName = String(safePayload.toolCall.name || '');
    toolArgs = safePayload.toolCall.args && typeof safePayload.toolCall.args === 'object' ? safePayload.toolCall.args : {};
  } else {
    toolName = String(
      safePayload.tool_name ||
        safePayload.toolName ||
        (safePayload.hook_event_name === 'beforeShellExecution' ? 'beforeShellExecution' : '')
    );
    toolArgs =
      safePayload.tool_input && typeof safePayload.tool_input === 'object'
        ? safePayload.tool_input
        : safePayload.toolInput && typeof safePayload.toolInput === 'object'
          ? safePayload.toolInput
          : safePayload;
  }

  const normalizedTool = toolName.toLowerCase().trim();
  const rawCommand =
    typeof toolArgs.CommandLine === 'string'
      ? toolArgs.CommandLine
      : typeof toolArgs.command === 'string'
        ? toolArgs.command
        : typeof toolArgs.cmd === 'string'
          ? toolArgs.cmd
          : '';

  // 1. Shell tool interception (also handles Cursor beforeShellExecution payloads without tool_name)
  if (SHELL_TOOLS.has(normalizedTool) || (normalizedTool === '' && rawCommand.length > 0)) {
    const shellCheck = inspectShellCommand(rawCommand);
    if (shellCheck.blocked) {
      return formatDeny(harness, 'PreToolUse', shellCheck.reason);
    }
    return formatAllow(harness, 'PreToolUse');
  }

  // 2. File write/edit/delete tool interception
  if (FILE_MUTATION_TOOLS.has(normalizedTool)) {
    const rawPaths = extractTargetFilePaths(toolArgs);
    if (rawPaths.length === 0) {
      return formatAllow(harness, 'PreToolUse');
    }

    const config = loadNexusConfig(targetDir);
    const guardedCandidates = [];

    for (const rawPath of rawPaths) {
      // If payload.cwd is a subdirectory inside targetDir and rawPath is relative, resolve relative to payload.cwd first
      const effectivePath =
        !path.isAbsolute(rawPath) && safePayload.cwd && path.resolve(safePayload.cwd) !== targetDir
          ? path.resolve(safePayload.cwd, rawPath)
          : rawPath;

      const relPath = normalizeRelPath(effectivePath, targetDir);
      // Out-of-workspace files (e.g. IDE artifacts/scratch) are outside workspace code scope
      if (!relPath) {
        continue;
      }

      // 2a. Block tampering/deletion of protected security/policy files
      if (isProtectedPolicyFile(relPath)) {
        return formatDeny(
          harness,
          'PreToolUse',
          `[NEXUS-KIT POLICY GUARD] Blocked runtime modification to protected policy file "${relPath}". Security & governance settings may only be edited directly by a human engineer.`
        );
      }

      // 2b. Block reopening Completed/Superseded specs, deleting specs, or forging approval stamps
      const specCheck = inspectSpecMutation(targetDir, relPath, toolArgs, normalizedTool);
      if (specCheck.blocked) {
        return formatDeny(harness, 'PreToolUse', specCheck.reason);
      }

      // 2c. Exempt safe SDD metadata / skills directories
      const lowerRel = relPath.toLowerCase();
      if (EXEMPT_PREFIXES.some((prefix) => lowerRel.startsWith(prefix))) {
        continue;
      }

      // 2d. Exempt TDD test files when allowTestEdits is enabled
      if (config.allowTestEdits && isTestFilePath(relPath)) {
        continue;
      }

      if (isGuardedPath(relPath, config.guardedPaths)) {
        guardedCandidates.push(relPath);
      }
    }

    if (guardedCandidates.length === 0) {
      return formatAllow(harness, 'PreToolUse');
    }

    const leaseResult = evaluateSpecLease(targetDir, guardedCandidates, {
      mode: 'runtime',
      guardedPaths: config.guardedPaths
    });

    if (!leaseResult.allowed) {
      const first = leaseResult.violations[0];
      const reason = `[NEXUS-KIT HARD GATE] Blocked write to "${first.file}" (${first.type}): ${first.message}. Use sdd-planner to draft a spec and ask a human to run "nexus-kit --approve <spec-file>" before editing guarded code.`;
      return formatDeny(harness, 'PreToolUse', reason);
    }

    return formatAllow(harness, 'PreToolUse');
  }

  return formatAllow(harness, 'PreToolUse');
}

/**
 * Resolves a fast, offline-capable, cwd-anchored CLI invocation for installed runtime hooks
 * (avoids slow/unpinned `npx --yes create-nexus-kit@latest` network calls and relative path breakage after `cd`).
 *
 * @param {string} resolvedRoot
 * @param {'antigravity' | 'claude' | 'cursor'} [harness]
 * @returns {string}
 */
export function resolveHookGateCommand(resolvedRoot, harness) {
  const localCli = path.join(resolvedRoot, 'create-nexus-kit', 'bin', 'index.js');
  if (fs.existsSync(localCli)) {
    if (harness === 'claude') {
      return 'node "$CLAUDE_PROJECT_DIR/create-nexus-kit/bin/index.js" hook-gate';
    }
    return `node "${localCli}" hook-gate`;
  }
  const localBin = path.join(resolvedRoot, 'node_modules', '.bin', 'nexus-kit');
  if (fs.existsSync(localBin)) {
    if (harness === 'claude') {
      return '"$CLAUDE_PROJECT_DIR/node_modules/.bin/nexus-kit" hook-gate';
    }
    return `"${localBin}" hook-gate`;
  }
  return 'nexus-kit hook-gate';
}

function isNexusHookCommand(cmd) {
  return (
    typeof cmd === 'string' &&
    /(?:create-nexus-kit|nexus-kit|bin[\\/]+index\.js)[^\n]*\bhook-gate\b/.test(cmd)
  );
}

function readJsonSafe(filePath, force) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
    if (force) return {};
    throw new Error(`Expected JSON object in ${filePath}`);
  } catch (err) {
    if (force) return {};
    throw new Error(`Invalid JSON in ${filePath}: ${err.message}`);
  }
}

/**
 * Installs or non-destructively merges deterministic SDD Runtime Agent Hooks
 * for Antigravity (.agents/hooks.json), Claude Code (.claude/settings.json),
 * and Cursor (.cursor/hooks.json).
 *
 * @param {string} targetDir
 * @param {{ harness?: 'all' | 'antigravity' | 'claude' | 'cursor', force?: boolean, commandPrefix?: string }} [options]
 */
export function installAgentHooks(targetDir, options = {}) {
  const resolvedRoot = path.resolve(targetDir || process.cwd());
  const harnessOpt = String(options.harness || 'all').toLowerCase().trim();
  const force = Boolean(options.force);

  const validHarnesses = new Set(['all', 'antigravity', 'claude', 'cursor']);
  if (!validHarnesses.has(harnessOpt)) {
    return {
      success: false,
      installed: [],
      skipped: [],
      errors: [`Unknown harness "${harnessOpt}". Valid options: all, antigravity, claude, cursor`]
    };
  }

  const targets = harnessOpt === 'all' ? ['antigravity', 'claude', 'cursor'] : [harnessOpt];
  const installed = [];
  const skipped = [];
  const errors = [];

  // 1. Antigravity (.agents/hooks.json)
  if (targets.includes('antigravity')) {
    const filePath = path.join(resolvedRoot, '.agents', 'hooks.json');
    const cmdPrefix = options.commandPrefix || resolveHookGateCommand(resolvedRoot, 'antigravity');
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const existing = readJsonSafe(filePath, force) || {};
      const hookKey = 'nexus-kit-sdd-gate';

      if (existing[hookKey] && !force) {
        skipped.push('.agents/hooks.json');
      } else {
        existing[hookKey] = {
          PreToolUse: [
            {
              matcher: 'write_file|edit_file|replace_file_content|multi_replace_file_content|write_to_file|delete_file|move_file|run_command',
              hooks: [
                {
                  type: 'command',
                  command: `${cmdPrefix} --harness antigravity --event PreToolUse`,
                  timeout: 10
                }
              ]
            }
          ],
          Stop: [
            {
              type: 'command',
              command: `${cmdPrefix} --harness antigravity --event Stop`,
              timeout: 10
            }
          ]
        };
        fs.writeFileSync(filePath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
        installed.push('.agents/hooks.json');
      }
    } catch (err) {
      errors.push(`.agents/hooks.json: ${err.message}`);
    }
  }

  // 2. Claude Code (.claude/settings.json)
  if (targets.includes('claude')) {
    const filePath = path.join(resolvedRoot, '.claude', 'settings.json');
    const cmdPrefix = options.commandPrefix || resolveHookGateCommand(resolvedRoot, 'claude');
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const existing = readJsonSafe(filePath, force) || {};
      if (!existing.hooks || typeof existing.hooks !== 'object' || Array.isArray(existing.hooks)) {
        existing.hooks = {};
      }
      if (!Array.isArray(existing.hooks.PreToolUse)) {
        existing.hooks.PreToolUse = [];
      }
      if (!Array.isArray(existing.hooks.Stop)) {
        existing.hooks.Stop = [];
      }

      const hasNexusInGroup = (group) =>
        Array.isArray(group?.hooks) && group.hooks.some((h) => isNexusHookCommand(h?.command));

      const hasPre = existing.hooks.PreToolUse.some(hasNexusInGroup);
      const hasStop = existing.hooks.Stop.some(hasNexusInGroup);

      if (hasPre && hasStop && !force) {
        skipped.push('.claude/settings.json');
      } else {
        const stripNexusHandlers = (groups) =>
          groups
            .map((group) => {
              if (!Array.isArray(group?.hooks)) return group;
              const remaining = group.hooks.filter((h) => !isNexusHookCommand(h?.command));
              return { ...group, hooks: remaining };
            })
            .filter((group) => !Array.isArray(group?.hooks) || group.hooks.length > 0);

        existing.hooks.PreToolUse = stripNexusHandlers(existing.hooks.PreToolUse);
        existing.hooks.Stop = stripNexusHandlers(existing.hooks.Stop);

        existing.hooks.PreToolUse.push({
          matcher: 'Edit|Write|MultiEdit|NotebookEdit|Bash',
          hooks: [
            {
              type: 'command',
              command: `${cmdPrefix} --harness claude --event PreToolUse`
            }
          ]
        });

        existing.hooks.Stop.push({
          hooks: [
            {
              type: 'command',
              command: `${cmdPrefix} --harness claude --event Stop`
            }
          ]
        });

        fs.writeFileSync(filePath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
        installed.push('.claude/settings.json');
      }
    } catch (err) {
      errors.push(`.claude/settings.json: ${err.message}`);
    }
  }

  // 3. Cursor IDE (.cursor/hooks.json) — sets failClosed: true on pre-execution gates
  if (targets.includes('cursor')) {
    const filePath = path.join(resolvedRoot, '.cursor', 'hooks.json');
    const cmdPrefix = options.commandPrefix || resolveHookGateCommand(resolvedRoot, 'cursor');
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const existing = readJsonSafe(filePath, force) || { version: 1, hooks: {} };
      if (existing.version === undefined) {
        existing.version = 1;
      }
      if (!existing.hooks || typeof existing.hooks !== 'object' || Array.isArray(existing.hooks)) {
        existing.hooks = {};
      }
      if (!Array.isArray(existing.hooks.preToolUse)) {
        existing.hooks.preToolUse = [];
      }
      if (!Array.isArray(existing.hooks.beforeShellExecution)) {
        existing.hooks.beforeShellExecution = [];
      }
      if (!Array.isArray(existing.hooks.stop)) {
        existing.hooks.stop = [];
      }

      const isNexusEntry = (entry) => isNexusHookCommand(entry?.command);

      const hasPre = existing.hooks.preToolUse.some(isNexusEntry);
      const hasShell = existing.hooks.beforeShellExecution.some(isNexusEntry);
      const hasStop = existing.hooks.stop.some(isNexusEntry);

      if (hasPre && hasShell && hasStop && !force) {
        skipped.push('.cursor/hooks.json');
      } else {
        existing.hooks.preToolUse = existing.hooks.preToolUse.filter((e) => !isNexusEntry(e));
        existing.hooks.beforeShellExecution = existing.hooks.beforeShellExecution.filter(
          (e) => !isNexusEntry(e)
        );
        existing.hooks.stop = existing.hooks.stop.filter((e) => !isNexusEntry(e));

        existing.hooks.preToolUse.push({
          command: `${cmdPrefix} --harness cursor --event PreToolUse`,
          failClosed: true
        });
        existing.hooks.beforeShellExecution.push({
          command: `${cmdPrefix} --harness cursor --event PreToolUse`,
          failClosed: true
        });
        existing.hooks.stop.push({
          command: `${cmdPrefix} --harness cursor --event Stop`
        });

        fs.writeFileSync(filePath, JSON.stringify(existing, null, 2) + '\n', 'utf8');
        installed.push('.cursor/hooks.json');
      }
    } catch (err) {
      errors.push(`.cursor/hooks.json: ${err.message}`);
    }
  }

  return {
    success: errors.length === 0,
    installed,
    skipped,
    errors
  };
}
