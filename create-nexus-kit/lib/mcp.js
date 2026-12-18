import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import {
  VERSION,
  TEMPLATES,
  validateProject,
  getTasksSummary,
  renderTasksBoard
} from './nexus.js';
import {
  computeSpecHash,
  parseSpecMetadata,
  evaluateSpecLease
} from './spec-lease.js';
import {
  normalizeRelPath,
  loadNexusConfig,
  isGuardedPath,
  matchesTargetPaths,
  parseTargetPaths,
  isTestFilePath
} from './path-matcher.js';
import { isProtectedPolicyFile } from './agent-hooks.js';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_NAME = 'nexus-kit';

/**
 * Creates a slugified kebab-case string.
 */
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Helper to create a new task spec draft using the Spec Kit template.
 */
export function createSpecDraft({ id, title, author, targetPath, targetDir = process.cwd(), force = false }) {
  if (!id || !title) {
    throw new Error('Both "id" and "title" are required to create a task specification.');
  }

  if (String(id).includes('/') || String(id).includes('\\') || String(id).includes('..')) {
    throw new Error('Invalid spec id: Directory traversal detected.');
  }

  const rawId = String(id).trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!rawId) {
    throw new Error('Task "id" must contain at least one valid alphanumeric character.');
  }
  const cleanId = rawId.padStart(3, '0');
  const slug = slugify(title);
  if (!slug) {
    throw new Error('Task "title" must contain at least one valid alphanumeric character.');
  }

  const tasksDir = path.resolve(targetDir, '.specify/tasks');
  if (!fs.existsSync(tasksDir)) {
    fs.mkdirSync(tasksDir, { recursive: true });
  }

  const filename = `${cleanId}-${slug}-spec.md`;
  const filePath = path.join(tasksDir, filename);

  if (!filePath.startsWith(tasksDir + path.sep)) {
    throw new Error('Invalid spec path: Directory traversal detected.');
  }

  if (fs.existsSync(filePath) && !force) {
    throw new Error(`Specification file already exists: ${filename}. Pass force: true to overwrite.`);
  }

  const today = new Date().toISOString().split('T')[0];
  const authorName = author || 'sdd-planner';
  const resolvedTarget = targetPath || 'src/...';

  // C1 Security Hardening: block metadata injection via newlines or backticks
  for (const [fieldName, fieldVal] of [
    ['title', String(title)],
    ['author', String(authorName)],
    ['targetPath', String(resolvedTarget)]
  ]) {
    if (/[\r\n`]/.test(fieldVal)) {
      throw new Error(`Invalid spec ${fieldName}: newline and backtick characters are prohibited.`);
    }
  }

  const content = TEMPLATES.specTemplate
    .replace('# [SPEC-ID]: [Feature Title]', () => `# SPEC-${cleanId}: ${title}`)
    .replace('> **Author:** [AI Agent / Engineer]', () => `> **Author:** \`${authorName}\``)
    .replace('> **Date:** [YYYY-MM-DD]', () => `> **Date:** ${today}`)
    .replace('> **Target Path:** `src/...`', () => `> **Target Path:** \`${resolvedTarget}\``);

  fs.writeFileSync(filePath, content, 'utf8');

  return {
    success: true,
    filePath,
    filename,
    id: cleanId,
    title,
    author: authorName,
    date: today
  };
}

/**
 * MCP Tools definitions exposed to AI Agents.
 */
export const MCP_TOOLS = [
  {
    name: 'nexus_check_constitution',
    description: 'Read and validate project constitution rules and tech stack constraints from .specify/constitution.md.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: {
          type: 'string',
          description: 'Target project root directory (defaults to current working directory).'
        }
      }
    }
  },
  {
    name: 'nexus_get_specs',
    description: 'List all task specifications in .specify/tasks/ with statuses, versions, cryptographic integrity states, and Acceptance Criteria progress.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: {
          type: 'string',
          description: 'Target project root directory (defaults to current working directory).'
        }
      }
    }
  },
  {
    name: 'nexus_verify_spec',
    description: 'Cryptographically verify the SHA-256 integrity hash of a specific specification file or all specs to prevent requirement drift.',
    inputSchema: {
      type: 'object',
      properties: {
        specPath: {
          type: 'string',
          description: 'Relative or absolute path to the spec markdown file (e.g. .specify/tasks/001-slugify-spec.md).'
        },
        targetDir: {
          type: 'string',
          description: 'Target project root directory if verifying all specs.'
        }
      }
    }
  },
  {
    name: 'nexus_doctor',
    description: 'Run comprehensive Nexus Kit integrity diagnostics across constitution, template, specs, skills, IDE adapters, and Git hooks.',
    inputSchema: {
      type: 'object',
      properties: {
        targetDir: {
          type: 'string',
          description: 'Target project root directory (defaults to current working directory).'
        }
      }
    }
  },
  {
    name: 'nexus_create_spec',
    description: 'Create a new task specification draft in .specify/tasks/ adhering to the official Spec Kit template.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Sequential task ID (e.g. "009").'
        },
        title: {
          type: 'string',
          description: 'Descriptive task title in Title Case.'
        },
        author: {
          type: 'string',
          description: 'Author name or agent role (default: "sdd-planner").'
        },
        targetPath: {
          type: 'string',
          description: 'Target implementation path (e.g. "src/auth/").'
        },
        targetDir: {
          type: 'string',
          description: 'Target project root directory.'
        },
        force: {
          type: 'boolean',
          description: 'Set to true to overwrite existing specification file if it exists (default: false).'
        }
      },
      required: ['id', 'title']
    }
  },
  {
    name: 'nexus_audit_compliance',
    description: 'Run comprehensive compliance audit on an approved spec against current git workspace, validating cryptographic hash integrity, git diff scope leaks, anti-fake test heuristics, and triggering MCP sampling for adversarial semantic review when supported.',
    inputSchema: {
      type: 'object',
      properties: {
        specPath: {
          type: 'string',
          description: 'Relative or absolute path to the target specification markdown file (e.g. .specify/tasks/013-agentic-skills-evolution-spec.md).'
        },
        targetDir: {
          type: 'string',
          description: 'Target project root directory (defaults to current working directory).'
        },
        enableSampling: {
          type: 'boolean',
          description: 'Whether to request MCP sampling from the host AI (default: true).'
        }
      },
      required: ['specPath']
    }
  },
  {
    name: 'nexus_check_write_lease',
    description: 'Check whether a target file path has an active SDD Write Lease (covered by an Approved or In Progress spec with a valid SHA-256 hash) before modifying guarded source code.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative or absolute path of the file intended to be created or modified.'
        },
        targetDir: {
          type: 'string',
          description: 'Target project root directory (defaults to current working directory).'
        }
      },
      required: ['filePath']
    }
  }
];

/**
 * MCP Resources definitions.
 */
export const MCP_RESOURCES = [
  {
    uri: 'nexus://constitution',
    name: 'Project Constitution',
    description: 'Core engineering guidelines and tech stack constraints (.specify/constitution.md)',
    mimeType: 'text/markdown'
  },
  {
    uri: 'nexus://specs',
    name: 'Task Specifications Summary',
    description: 'Machine-readable JSON array of all project task specs, statuses, and AC completion',
    mimeType: 'application/json'
  },
  {
    uri: 'nexus://board',
    name: 'Status Board',
    description: 'Rendered ASCII status board displaying all tasks and progress bars',
    mimeType: 'text/plain'
  }
];

/**
 * MCP Prompts definitions.
 */
export const MCP_PROMPTS = [
  {
    name: 'sdd_plan',
    description: 'Guided instructions for the SDD Planning phase (sdd-planner).',
    arguments: [
      {
        name: 'featureTitle',
        description: 'Title or concept of the feature to plan',
        required: false
      }
    ]
  },
  {
    name: 'sdd_implement',
    description: 'Guided instructions for strict In-Scope implementation (sdd-coder).',
    arguments: [
      {
        name: 'specId',
        description: 'Task ID or path to the approved spec (e.g. "007" or ".specify/tasks/007-*.md")',
        required: true
      }
    ]
  },
  {
    name: 'sdd_verify',
    description: 'Guided instructions for Acceptance Criteria audit & sign-off (sdd-verifier).',
    arguments: [
      {
        name: 'specId',
        description: 'Task ID or path to the spec to verify',
        required: true
      }
    ]
  }
];

/**
 * Handles MCP tool calls.
 */
export async function handleToolCall(name, args = {}, context = {}) {
  const workspaceRoot = context.targetDir ? path.resolve(context.targetDir) : null;
  let targetDir = workspaceRoot || process.cwd();

  if (args.targetDir) {
    const requestedDir = path.resolve(args.targetDir);
    if (workspaceRoot) {
      const contained = normalizeRelPath(requestedDir, workspaceRoot);
      if (contained === null) {
        return {
          content: [{ type: 'text', text: `[FAIL] Access denied: targetDir "${args.targetDir}" escapes configured workspace root.` }],
          isError: true
        };
      }
    }
    targetDir = requestedDir;
  }

  const resolveContainedFile = (rawFilePath) => {
    const rel = normalizeRelPath(rawFilePath, targetDir);
    if (rel === null) {
      return null;
    }
    return path.join(targetDir, rel);
  };

  switch (name) {
    case 'nexus_check_constitution': {
      const constPath = path.join(targetDir, '.specify/constitution.md');
      if (!fs.existsSync(constPath)) {
        return {
          content: [{ type: 'text', text: `[FAIL] Constitution not found at ${constPath}. Run nexus-kit to initialize.` }],
          isError: true
        };
      }
      const raw = fs.readFileSync(constPath, 'utf8');
      const hasNoVibe = /NO VIBE CODING/i.test(raw);
      const isTechConfigured = !/\[Người dùng sẽ cập nhật công nghệ cụ thể tại đây\]/i.test(raw);

      const status = {
        exists: true,
        path: constPath,
        noVibeCodingEnforced: hasNoVibe,
        techStackConfigured: isTechConfigured,
        content: raw
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }]
      };
    }

    case 'nexus_get_specs': {
      const summary = getTasksSummary(targetDir);
      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }]
      };
    }

    case 'nexus_verify_spec': {
      if (args.specPath) {
        const fullPath = resolveContainedFile(args.specPath);
        if (!fullPath) {
          return {
            content: [{ type: 'text', text: `[FAIL] Access denied: specPath "${args.specPath}" escapes workspace root.` }],
            isError: true
          };
        }
        if (!fs.existsSync(fullPath)) {
          return {
            content: [{ type: 'text', text: `[FAIL] Specification file not found: ${args.specPath}` }],
            isError: true
          };
        }
        const content = fs.readFileSync(fullPath, 'utf8');
        const meta = parseSpecMetadata(content);
        const currentHash = computeSpecHash(content);
        const status = meta.Status || 'Draft';
        const approvedHash = meta['Approved-Hash'];

        if (meta.__duplicateProtectedKeys) {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  status: 'DRIFTED',
                  specStatus: status,
                  valid: false,
                  message: 'DUPLICATE PROTECTED METADATA DETECTED: Multiple Status or Approved-Hash headers found in specification.'
                }, null, 2)
              }
            ],
            isError: true
          };
        }

        if (status === 'Draft' || status === 'In Review') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  status: 'UNAPPROVED',
                  specStatus: status,
                  valid: false,
                  message: `Specification is currently in "${status}" state. Must be approved before coding.`
                }, null, 2)
              }
            ],
            isError: false
          };
        }

        if (status === 'Approved' || status === 'Completed' || status === 'In Progress') {
          const isMatch = approvedHash === currentHash;
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  status: isMatch ? 'VALID' : 'DRIFTED',
                  specStatus: status,
                  valid: isMatch,
                  approvedHash,
                  computedHash: currentHash,
                  message: isMatch
                    ? 'Cryptographic integrity verified. Ready for implementation.'
                    : 'REQUIREMENT DRIFT DETECTED: Spec modified after approval without change management re-stamp.'
                }, null, 2)
              }
            ],
            isError: !isMatch
          };
        }

        return {
          content: [{ type: 'text', text: JSON.stringify({ status, valid: false, computedHash: currentHash }, null, 2) }]
        };
      }

      // Check all specs
      const summary = getTasksSummary(targetDir);
      return {
        content: [{ type: 'text', text: JSON.stringify({ counts: summary.counts, tasks: summary.tasks }, null, 2) }]
      };
    }

    case 'nexus_doctor': {
      const report = validateProject(targetDir);
      const passed = report.results.filter((r) => r.status === 'PASS').length;
      const warnings = report.results.filter((r) => r.status === 'WARN').length;
      const failures = report.results.filter((r) => r.status === 'FAIL').length;

      const output = {
        exitCode: report.exitCode,
        summary: { passed, warnings, failures },
        results: report.results
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
        isError: report.exitCode !== 0
      };
    }

    case 'nexus_create_spec': {
      try {
        const result = createSpecDraft({
          id: args.id,
          title: args.title,
          author: args.author,
          targetPath: args.targetPath,
          targetDir,
          force: Boolean(args.force)
        });
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        };
      } catch (err) {
        return {
          content: [{ type: 'text', text: `[ERROR] Failed to create spec: ${err.message}` }],
          isError: true
        };
      }
    }

    case 'nexus_audit_compliance': {
      if (!args.specPath) {
        return {
          content: [{ type: 'text', text: '[FAIL] "specPath" argument is required.' }],
          isError: true
        };
      }

      const fullPath = resolveContainedFile(args.specPath);
      if (!fullPath) {
        return {
          content: [{ type: 'text', text: `[FAIL] Access denied: specPath "${args.specPath}" escapes workspace root.` }],
          isError: true
        };
      }
      if (!fs.existsSync(fullPath)) {
        return {
          content: [{ type: 'text', text: `[FAIL] Specification file not found: ${args.specPath}` }],
          isError: true
        };
      }

      const rawContent = fs.readFileSync(fullPath, 'utf8');
      const meta = parseSpecMetadata(rawContent);
      const liveHash = computeSpecHash(rawContent);
      const approvedHash = meta['Approved-Hash'] || 'Pending';
      const specStatus = meta.Status || 'Draft';
      const isHashValid =
        !meta.__duplicateProtectedKeys &&
        approvedHash !== 'Pending' &&
        approvedHash.toLowerCase() === liveHash.toLowerCase();

      // Extract spec ID from filename or title
      const baseName = path.basename(fullPath);
      const idMatch = baseName.match(/^(\d{3})/);
      const specId = idMatch ? idMatch[1] : 'unknown';

      // Target paths from metadata (unified parser supporting globs & src/...)
      const targetPathRaw = meta['Target Path'] || meta['Target-Path'] || 'src/';
      const targetPaths = parseTargetPaths(targetPathRaw);

      // Scope check via git status -z using unified glob matcher & NUL-delimited rename-safe parser
      const leaksDetected = [];
      const changedFiles = [];
      try {
        const gitStatusZ = execFileSync('git', ['-c', 'core.quotepath=false', 'status', '--porcelain', '-z'], {
          cwd: targetDir,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'ignore']
        });
        const entries = gitStatusZ.split('\0');
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (!entry || entry.length < 4) continue;
          const statusCode = entry.slice(0, 2);
          const rawFile = entry.slice(3);
          if (statusCode.includes('R') || statusCode.includes('C')) {
            i++; // Skip secondary source-path record in -z format
          }
          const filePath = normalizeRelPath(rawFile, targetDir) || rawFile.replace(/\\/g, '/');
          changedFiles.push(filePath);
          const isAllowed = matchesTargetPaths(filePath, targetPaths) ||
                            (filePath.startsWith('.specify/tasks/') && !isProtectedPolicyFile(filePath)) ||
                            isTestFilePath(filePath);
          if (!isAllowed) {
            leaksDetected.push(filePath);
          }
        }
      } catch {
        // Non-git directory or git command unavailable
      }

      // Collect HEAD base spec statuses & closed hashes for anti-reopen / anti-clone enforcement
      const baseSpecStatuses = {};
      const closedBaseHashes = new Set();
      try {
        const lsOut = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-tree', '-r', '--name-only', '-z', 'HEAD', '--', '.specify/tasks/'], {
          cwd: targetDir,
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'ignore']
        });
        for (const relSpec of lsOut.split('\0').filter(Boolean)) {
          try {
            const rawHead = execFileSync('git', ['show', `HEAD:${relSpec}`], {
              cwd: targetDir,
              encoding: 'utf8',
              stdio: ['pipe', 'pipe', 'ignore']
            });
            const hMeta = parseSpecMetadata(rawHead);
            const hStatus = hMeta['Status'] || 'Draft';
            const hHash = hMeta['Approved-Hash'] || '';
            baseSpecStatuses[relSpec] = { status: hStatus, approvedHash: hHash };
            if ((hStatus === 'Completed' || hStatus === 'Superseded') && hHash && hHash !== 'Pending') {
              closedBaseHashes.add(hHash);
            }
          } catch {
            // ignore unreadable HEAD entry
          }
        }
      } catch {
        // Non-git or empty HEAD
      }

      // Active Spec Lease enforcement for audited spec & modified guarded files
      const config = loadNexusConfig(targetDir);
      const touchedSpecFiles = changedFiles.filter((f) => f.startsWith('.specify/tasks/'));
      const guardedChanged = changedFiles.filter(
        (f) => !f.startsWith('.specify/') && !(config.allowTestEdits && isTestFilePath(f)) && isGuardedPath(f, config.guardedPaths)
      );
      const leaseCheck = evaluateSpecLease(targetDir, guardedChanged, {
        mode: 'pr',
        touchedSpecFiles,
        baseSpecStatuses,
        closedBaseHashes,
        guardedPaths: config.guardedPaths
      });
      const isStatusCompliant = specStatus === 'Approved' || specStatus === 'In Progress' || specStatus === 'Completed';
      const leaseAllowed = isStatusCompliant && leaseCheck.allowed;
      const leaseViolations = [...leaseCheck.violations];
      if (!isStatusCompliant) {
        leaseViolations.push({
          type: specStatus === 'Superseded' ? 'SUPERSEDED_SPEC' : 'UNAPPROVED_SPEC',
          file: args.specPath,
          specId,
          message: `Specification ${baseName} has status '${specStatus}' and does not hold an active SDD compliance lease.`
        });
      }

      // Anti-fake test heuristic scan
      const testFilesFound = [];
      const emptyTestsDetected = [];
      const trivialAssertionsDetected = [];

      const scanDir = (dir) => {
        if (!fs.existsSync(dir)) return;
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== '.git') {
              scanDir(full);
            } else if (entry.isFile() && (entry.name.endsWith('.test.js') || entry.name.endsWith('.spec.js') || entry.name.endsWith('.test.ts'))) {
              testFilesFound.push(path.relative(targetDir, full));
              const fileContent = fs.readFileSync(full, 'utf8');
              if (/\b(?:test|it)\s*\([^,]+,\s*(?:async\s*)?\(\s*\)\s*=>\s*\{\s*\}\s*\)/.test(fileContent)) {
                emptyTestsDetected.push(path.relative(targetDir, full));
              }
              if (/expect\s*\(\s*true\s*\)\s*\.to(?:Be|Equal)\s*\(\s*true\s*\)|assert\s*\.\s*(?:ok|equal)\s*\(\s*true\s*,\s*true\s*\)/.test(fileContent)) {
                trivialAssertionsDetected.push(path.relative(targetDir, full));
              }
            }
          }
        } catch {
          // Directory unreadable
        }
      };

      scanDir(path.join(targetDir, 'tests'));
      scanDir(path.join(targetDir, 'test'));

      // Sampling audit
      let samplingAudit = {
        performed: false,
        reason: 'Client does not support sampling'
      };

      const clientSupportsSampling = Boolean(context.clientCapabilities?.sampling);
      const shouldSample = clientSupportsSampling && args.enableSampling !== false && typeof context.dispatchClientRequest === 'function';

      if (shouldSample) {
        try {
          const sampleRes = await context.dispatchClientRequest('sampling/createMessage', {
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Audit compliance for Spec ${specId} (${baseName}). Target paths: ${targetPaths.join(', ')}. Changed files: ${changedFiles.join(', ')}. Return VERDICT: APPROVE or REJECT with concise rationale.`
                }
              }
            ],
            maxTokens: 500,
            systemPrompt: 'You are an adversarial AI auditor verifying that code strictly implements the approved specification without scope creep.'
          }, 20000);

          const sampledText = sampleRes?.content?.text || (Array.isArray(sampleRes?.content) ? sampleRes.content[0]?.text : null) || '';
          const verdict = /\bVERDICT\s*:\s*APPROVE\b/i.test(sampledText) && !/\bREJECT\b/i.test(sampledText) ? 'APPROVE' : 'REJECT';
          samplingAudit = {
            performed: true,
            verdict,
            feedback: sampledText
          };
        } catch (sampleErr) {
          samplingAudit = {
            performed: false,
            reason: sampleErr.message || 'Sampling request failed'
          };
        }
      }

      const isScopeValid = leaksDetected.length === 0;
      const isTestValid = emptyTestsDetected.length === 0 && trivialAssertionsDetected.length === 0;
      let overallStatus = 'PASSED';
      if (!isHashValid || !isScopeValid || !isTestValid || !leaseAllowed || (samplingAudit.performed && samplingAudit.verdict === 'REJECT')) {
        overallStatus = 'FAILED';
      }

      const result = {
        specId,
        specPath: args.specPath,
        overallStatus,
        integrity: {
          status: specStatus,
          approvedHash,
          liveHash,
          valid: isHashValid
        },
        lease: {
          allowed: leaseAllowed,
          violations: leaseViolations
        },
        scope: {
          targetPaths,
          changedFiles,
          leaksDetected,
          valid: isScopeValid
        },
        testQuality: {
          testFilesFound,
          emptyTestsDetected,
          trivialAssertionsDetected,
          valid: isTestValid
        },
        samplingAudit
      };

      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
      };
    }

    case 'nexus_check_write_lease': {
      if (!args.filePath || typeof args.filePath !== 'string') {
        return {
          content: [{ type: 'text', text: '[FAIL] "filePath" argument is required.' }],
          isError: true
        };
      }

      const relPath = normalizeRelPath(args.filePath, targetDir);
      if (!relPath) {
        return {
          content: [{ type: 'text', text: `[FAIL] Invalid or out-of-workspace filePath: ${args.filePath}` }],
          isError: true
        };
      }

      if (isProtectedPolicyFile(relPath)) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              filePath: relPath,
              allowed: false,
              mode: 'runtime',
              violations: [{
                type: 'POLICY_TAMPER',
                file: relPath,
                message: `Protected policy file "${relPath}" cannot be modified by AI agents at runtime.`
              }]
            }, null, 2)
          }]
        };
      }

      const config = loadNexusConfig(targetDir);
      if (config.allowTestEdits && isTestFilePath(relPath)) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              filePath: relPath,
              allowed: true,
              mode: 'runtime',
              exemptReason: 'TDD test file permitted by allowTestEdits: true',
              guardedPaths: config.guardedPaths,
              checkedFiles: [],
              authorizedFiles: [relPath],
              violations: []
            }, null, 2)
          }]
        };
      }

      const lease = evaluateSpecLease(targetDir, [relPath], {
        mode: 'runtime',
        guardedPaths: config.guardedPaths
      });

      return {
        content: [{ type: 'text', text: JSON.stringify({ filePath: relPath, ...lease }, null, 2) }]
      };
    }

    case 'nexus_approve_spec': {
      return {
        content: [{
          type: 'text',
          text: '[FORBIDDEN] AI Self-Approval is prohibited by Nexus Kit Constitution. Specifications must be reviewed and approved by a human engineer via terminal CLI: `npx create-nexus-kit --approve <spec-file>`'
        }],
        isError: true
      };
    }

    default:
      return {
        content: [{ type: 'text', text: `Unknown tool: ${name}` }],
        isError: true
      };
  }
}

/**
 * Handles MCP resource read requests.
 */
export function handleResourceRead(uri, context = {}) {
  const targetDir = context.targetDir || process.cwd();

  switch (uri) {
    case 'nexus://constitution': {
      const constPath = path.join(targetDir, '.specify/constitution.md');
      if (!fs.existsSync(constPath)) {
        throw new Error(`Constitution file not found at ${constPath}`);
      }
      return {
        contents: [
          {
            uri: 'nexus://constitution',
            mimeType: 'text/markdown',
            text: fs.readFileSync(constPath, 'utf8')
          }
        ]
      };
    }

    case 'nexus://specs': {
      const summary = getTasksSummary(targetDir);
      return {
        contents: [
          {
            uri: 'nexus://specs',
            mimeType: 'application/json',
            text: JSON.stringify(summary, null, 2)
          }
        ]
      };
    }

    case 'nexus://board': {
      const boardText = renderTasksBoard(targetDir);
      return {
        contents: [
          {
            uri: 'nexus://board',
            mimeType: 'text/plain',
            text: boardText
          }
        ]
      };
    }

    default:
      throw new Error(`Resource not found: ${uri}`);
  }
}

/**
 * Handles MCP prompt get requests.
 */
export function handlePromptGet(name, args = {}) {
  switch (name) {
    case 'sdd_plan': {
      const titleHint = args.featureTitle ? ` for feature: "${args.featureTitle}"` : '';
      return {
        description: 'Instructions for the SDD Planning phase',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `You are sdd-planner in Nexus Kit${titleHint}.\n\nFollow .agents/skills/sdd-planner/SKILL.md:\n1. Read .specify/constitution.md.\n2. Use .specify/templates/spec-template.md.\n3. Partition into strict In-Scope and Out-of-Scope boundaries.\n4. Define explicit Domain Models and Mermaid sequence diagrams.\n5. Enumerate Edge Cases and Acceptance Criteria.\n6. Save draft in .specify/tasks/ and require human approval before coding.\n7. Display the current Spec Status Board in your response (read nexus://board, run nexus-kit board, or render a Markdown table from .specify/tasks/).`
            }
          }
        ]
      };
    }

    case 'sdd_implement': {
      const specHint = args.specId || '<spec-id>';
      return {
        description: 'Instructions for the SDD Coding phase',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `You are sdd-coder in Nexus Kit implementing spec: ${specHint}.\n\nFollow .agents/skills/sdd-coder/SKILL.md:\n1. Verify spec status is Approved and cryptographic hash is VALID using nexus_verify_spec.\n2. Implement code strictly within In-Scope boundaries in src/.\n3. Handle every documented Edge Case.\n4. Write tests and run npm test to ensure 100% pass.\n5. Never vibe code!\n6. Display the updated Spec Status Board in your response (read nexus://board, run nexus-kit board, or render a Markdown table from .specify/tasks/).`
            }
          }
        ]
      };
    }

    case 'sdd_verify': {
      const specHint = args.specId || '<spec-id>';
      return {
        description: 'Instructions for the SDD Verification phase',
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `You are sdd-verifier in Nexus Kit auditing spec: ${specHint}.\n\nFollow .agents/skills/sdd-verifier/SKILL.md:\n1. Verify spec hash integrity with nexus_verify_spec.\n2. Trace implementation against every single Acceptance Criteria.\n3. Run nexus_doctor and automated test suite.\n4. Mark ACs [x] and bump status to Completed only when 100% compliant.\n5. Conclude by displaying the live Spec Status Board in chat (read nexus://board, run nexus-kit board, or render a Markdown table from .specify/tasks/).`
            }
          }
        ]
      };
    }

    default:
      throw new Error(`Prompt not found: ${name}`);
  }
}

/**
 * Creates and starts a newline-delimited JSON-RPC 2.0 MCP server.
 */
export function createMcpServer(options = {}) {
  const stdin = options.stdin || process.stdin;
  const stdout = options.stdout || process.stdout;
  const targetDir = options.targetDir ? path.resolve(options.targetDir) : process.cwd();
  const context = { targetDir, clientCapabilities: {} };
  const pendingRequests = new Map();
  let nextRequestId = 1000;

  function dispatchClientRequest(method, params, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const reqId = nextRequestId++;
      const timer = setTimeout(() => {
        pendingRequests.delete(reqId);
        reject(new Error(`Client request timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      pendingRequests.set(reqId, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });

      const payload = JSON.stringify({ jsonrpc: '2.0', id: reqId, method, params });
      stdout.write(payload + '\n');
    });
  }

  context.dispatchClientRequest = dispatchClientRequest;

  const rl = readline.createInterface({
    input: stdin,
    terminal: false
  });

  const sendResponse = (id, result) => {
    const payload = JSON.stringify({ jsonrpc: '2.0', id, result });
    stdout.write(payload + '\n');
  };

  const sendError = (id, code, message, data) => {
    const errorObj = { code, message };
    if (data !== undefined) errorObj.data = data;
    const payload = JSON.stringify({ jsonrpc: '2.0', id: id ?? null, error: errorObj });
    stdout.write(payload + '\n');
  };

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let req;
    try {
      req = JSON.parse(trimmed);
    } catch (parseErr) {
      sendError(null, -32700, 'Parse error: Invalid JSON');
      return;
    }

    if (typeof req !== 'object' || req === null || req.jsonrpc !== '2.0') {
      sendError(req?.id ?? null, -32600, 'Invalid Request: Expected JSON-RPC 2.0 message');
      return;
    }

    // Intercept client responses to server-initiated requests
    if (req.id !== undefined && pendingRequests.has(req.id)) {
      const handler = pendingRequests.get(req.id);
      pendingRequests.delete(req.id);
      if (req.error) {
        handler.reject(new Error(req.error.message || 'Client request rejected'));
      } else {
        handler.resolve(req.result);
      }
      return;
    }

    // Handle notifications (no id)
    if (req.id === undefined) {
      // Notifications require no response (e.g. notifications/initialized)
      return;
    }

    const { id, method, params = {} } = req;

    try {
      switch (method) {
        case 'initialize': {
          context.clientCapabilities = params.capabilities || {};
          sendResponse(id, {
            protocolVersion: MCP_PROTOCOL_VERSION,
            serverInfo: {
              name: MCP_SERVER_NAME,
              version: VERSION
            },
            capabilities: {
              tools: {},
              resources: {},
              prompts: {}
            }
          });
          break;
        }

        case 'ping': {
          sendResponse(id, {});
          break;
        }

        case 'tools/list': {
          sendResponse(id, { tools: MCP_TOOLS });
          break;
        }

        case 'tools/call': {
          if (!params.name) {
            sendError(id, -32602, 'Invalid params: Missing "name" parameter for tools/call');
            break;
          }
          try {
            const result = await handleToolCall(params.name, params.arguments || {}, context);
            sendResponse(id, result);
          } catch (toolErr) {
            sendError(id, -32603, toolErr.message);
          }
          break;
        }

        case 'resources/list': {
          sendResponse(id, { resources: MCP_RESOURCES });
          break;
        }

        case 'resources/read': {
          if (!params.uri) {
            sendError(id, -32602, 'Invalid params: Missing "uri" parameter for resources/read');
            break;
          }
          try {
            const result = handleResourceRead(params.uri, context);
            sendResponse(id, result);
          } catch (resErr) {
            sendError(id, -32602, resErr.message);
          }
          break;
        }

        case 'prompts/list': {
          sendResponse(id, { prompts: MCP_PROMPTS });
          break;
        }

        case 'prompts/get': {
          if (!params.name) {
            sendError(id, -32602, 'Invalid params: Missing "name" parameter for prompts/get');
            break;
          }
          try {
            const result = handlePromptGet(params.name, params.arguments || {});
            sendResponse(id, result);
          } catch (promptErr) {
            sendError(id, -32602, promptErr.message);
          }
          break;
        }

        default: {
          sendError(id, -32601, `Method not found: ${method}`);
          break;
        }
      }
    } catch (err) {
      sendError(id, -32603, `Internal error: ${err.message}`);
    }
  });

  return {
    rl,
    context,
    dispatchClientRequest,
    close: () => rl.close()
  };
}

/**
 * Runs the MCP server in CLI mode over standard stdio streams.
 */
export function runMcpServer(options = {}) {
  const targetDir = options.targetDir || process.cwd();
  
  // Notice output on stderr so stdout is strictly JSON-RPC
  process.stderr.write(`[nexus-kit-mcp] Nexus Kit v${VERSION} MCP Server started on stdio.\n`);
  process.stderr.write(`[nexus-kit-mcp] Target Directory: ${path.resolve(targetDir)}\n`);

  const server = createMcpServer({
    stdin: process.stdin,
    stdout: process.stdout,
    targetDir
  });

  const cleanup = () => {
    server.close();
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  return server;
}
