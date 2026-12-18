#!/usr/bin/env node

import path from 'node:path';
import process from 'node:process';
import {
  VERSION,
  PRESETS,
  resolvePreset,
  approveSpec,
  verifySpecForCoding,
  scaffoldProject,
  validateProject,
  installGitPreCommitHook,
  installAgentHooks,
  evaluateHookEvent,
  renderTasksBoard,
  runMcpServer,
  runGuardAudit
} from '../lib/nexus.js';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m',
  red: '\x1b[31m',
  blue: '\x1b[34m'
};

const BANNER = `
${c.cyan}${c.bold}  _  _                     _  ___ _   
 | \\| |_____ ___  _ ___   | |/ (_) |_ 
 | .\` / -_) \\ / || (_-<   | ' <| |  _|
 |_|\\_\\___/_\\_\\\\_,_/__/   |_|\\_\\_|\\__|${c.reset}
${c.magenta}${c.bold}  Spec-Driven Development (SDD) for AI Agents${c.reset}
`;

function printHelp() {
  console.log(BANNER);
  console.log(`
${c.bold}Usage:${c.reset}
  npx create-nexus-kit@latest [project-name] [options]
  npx create-nexus-kit@latest board [target-dir] [--json]
  npx create-nexus-kit@latest guard [target-dir] [options]
  npx create-nexus-kit@latest mcp [target-dir]
  npx create-nexus-kit@latest init-hooks [target-dir]
  npx create-nexus-kit@latest init-agent-hooks [target-dir] [--harness all|antigravity|claude|cursor]
  npx create-nexus-kit@latest hook-gate [target-dir] [--harness auto|antigravity|claude|cursor] [--event auto|PreToolUse|Stop]
  npx create-nexus-kit@latest --doctor [target-dir]
  npx create-nexus-kit@latest --approve <spec-file> [--by <reviewer>]
  npx create-nexus-kit@latest --verify-spec <spec-file>
  ${c.dim}(Or use the short command 'nexus-kit' after 'npm i -g create-nexus-kit')${c.reset}

${c.bold}Arguments:${c.reset}
  [project-name]     Name of the directory to create (default: nexus-kit-app)

${c.bold}Options:${c.reset}
  -f, --force             Overwrite existing files if they already exist
  --preset <name>         Scaffold with tech stack preset (nextjs, fastapi, nestjs, react, node)
  --with-hooks            Initialize Git and install pre-commit hard gate during scaffolding
  --with-agent-hooks      Install Cross-IDE Runtime Agent Hooks (Antigravity, Claude Code, Cursor)
  init-hooks, --init-hooks Install Git pre-commit hard gate into target directory
  init-agent-hooks        Install/merge Cross-IDE Runtime Agent Hooks (PreToolUse & Stop)
  hook-gate, enforce-tool Run deterministic PreToolUse/Stop runtime hook interceptor over stdin
  --harness <name>        Target agent harness (all, auto, antigravity, claude, cursor)
  --event <name>          Hook lifecycle event override (auto, PreToolUse, Stop)
  board, status           Render visual Terminal Status Board of task specifications
  guard, ci, check-pr     Enforce SDD Spec Guard on git diff / Pull Requests
  --base <ref>            Base branch/commit to diff against (default: origin/main)
  --warn-only             Run spec guard in advisory mode without exiting 1 on violations
  --summary               Output spec guard Markdown to GITHUB_STEP_SUMMARY
  --comment-pr            Post sticky PR comment via GitHub API
  mcp, serve-mcp          Run native Model Context Protocol (MCP) server over stdio
  --json                  Output status board or guard results in structured JSON format
  --doctor, --check       Run full integrity & lifecycle validation on a project
  --approve <spec-file>   Approve a spec and stamp its canonical SHA-256 hash
  --by <name>             Reviewer name when using --approve
  --verify-spec <file>    Verify spec is Approved and not stale/modified since approval
  -h, --help              Show this help message
  -v, --version           Show version number

${c.bold}Examples:${c.reset}
  ${c.dim}$${c.reset} npx create-nexus-kit@latest my-awesome-app --preset nextjs --with-hooks
  ${c.dim}$${c.reset} npx create-nexus-kit@latest board
  ${c.dim}$${c.reset} npx create-nexus-kit@latest mcp
  ${c.dim}$${c.reset} npx create-nexus-kit@latest board --json
  ${c.dim}$${c.reset} npx create-nexus-kit@latest init-hooks
  ${c.dim}$${c.reset} npx create-nexus-kit@latest . --force
  ${c.dim}$${c.reset} npx create-nexus-kit@latest --approve .specify/tasks/001-auth-spec.md
  ${c.dim}$${c.reset} npx create-nexus-kit@latest --verify-spec .specify/tasks/001-auth-spec.md
  ${c.dim}$${c.reset} npx create-nexus-kit@latest --doctor
`);
}

function runBoard(targetDir, isJson) {
  const output = renderTasksBoard(targetDir, { json: isJson });
  console.log(output);
}

async function runGuard(options) {
  const result = await runGuardAudit(options);

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.passed ? 0 : 1);
  }

  console.log(BANNER);
  if (result.bypassed) {
    console.log(`  ${c.yellow}[BYPASSED]${c.reset} ${result.bypassReason}\n`);
  } else if (result.passed) {
    console.log(`  ${c.green}[PASS]${c.reset} Spec Enforcement Guard passed: 100% SDD Compliant!\n`);
  } else {
    console.log(`  ${c.red}[FAIL]${c.reset} Spec Enforcement Guard failed: ${result.violations.length} violation(s) detected.\n`);
  }

  console.log(`  ${c.dim}Base:${c.reset}              ${result.baseRef || 'N/A'}`);
  console.log(`  ${c.dim}Head:${c.reset}              ${result.headRef}`);
  console.log(`  ${c.dim}Total Changed:${c.reset}     ${result.totalChangedFiles}`);
  console.log(`  ${c.dim}Specced Files:${c.reset}     ${c.green}${result.speccedFiles.length}${c.reset}`);
  console.log(`  ${c.dim}Unspecced Files:${c.reset}   ${result.unspeccedFiles.length > 0 ? c.red : c.green}${result.unspeccedFiles.length}${c.reset}`);

  if (result.violations.length > 0) {
    console.log(`\n${c.bold}Violations:${c.reset}`);
    for (const v of result.violations) {
      console.log(`  ${c.red}✖ [${v.type}]${c.reset} ${v.file}: ${v.message}`);
    }
  }

  console.log('');
  process.exit(result.passed ? 0 : 1);
}

function runInitHooks(targetDir, force) {
  console.log(BANNER);
  console.log(`${c.blue}ℹ${c.reset} Installing Nexus Kit Git Pre-commit Hard Gate at ${c.dim}${targetDir}${c.reset}\n`);

  const res = installGitPreCommitHook(targetDir, { force });
  if (!res.success) {
    console.error(`  ${c.red}[FAIL]${c.reset} ${res.reason}\n`);
    process.exit(1);
  }

  console.log(`  ${c.green}[PASS]${c.reset} ${res.message}: ${c.dim}${res.hookPath}${c.reset}\n`);
  console.log(`${c.green}${c.bold}✔ Git hard gate is active! Commits touching guarded paths require an Active Approved spec.${c.reset}\n`);
}

function runInitAgentHooks(targetDir, harness, force) {
  console.log(BANNER);
  console.log(`${c.blue}ℹ${c.reset} Installing Cross-IDE Runtime Agent Hooks (${c.cyan}${harness || 'all'}${c.reset}) at ${c.dim}${targetDir}${c.reset}\n`);

  const res = installAgentHooks(targetDir, { harness: harness || 'all', force });
  for (const rel of res.installed) {
    console.log(`  ${c.green}[INSTALLED]${c.reset} ${rel}`);
  }
  for (const rel of res.skipped) {
    console.log(`  ${c.dim}[SKIPPED]${c.reset}   ${rel} ${c.dim}(already configured; pass --force to update)${c.reset}`);
  }
  for (const err of res.errors) {
    console.error(`  ${c.red}[FAIL]${c.reset}      ${err}`);
  }

  if (!res.success) {
    console.error('');
    process.exit(1);
  }

  console.log(`\n${c.green}${c.bold}✔ Runtime Agent Hooks are active! AI edits to guarded paths now require an Active Spec Lease.${c.reset}\n`);
}

async function runHookGate(targetDir, harness, event) {
  const emitFailSafeAllow = () => {
    if (harness === 'antigravity') {
      process.stdout.write(JSON.stringify({ decision: 'allow' }) + '\n');
    } else if (harness === 'cursor') {
      process.stdout.write(JSON.stringify({ permission: 'allow' }) + '\n');
    }
  };

  let rawInput = '';
  try {
    if (!process.stdin.isTTY) {
      rawInput = await new Promise((resolve, reject) => {
        let data = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => { data += chunk; });
        process.stdin.on('end', () => resolve(data));
        process.stdin.on('error', reject);
      });
    }
  } catch {
    emitFailSafeAllow();
    process.exit(0);
  }

  let payload = {};
  const trimmed = rawInput.trim();
  if (trimmed) {
    try {
      payload = JSON.parse(trimmed);
    } catch {
      process.stderr.write('[nexus-kit hook-gate] Warning: Invalid JSON payload on stdin; allowing safely.\n');
      emitFailSafeAllow();
      process.exit(0);
    }
  }

  const decision = evaluateHookEvent(payload, {
    targetDir,
    harness: harness && harness !== 'auto' ? harness : undefined,
    event: event && event !== 'auto' ? event : undefined
  });

  if (decision.stdoutJson) {
    process.stdout.write(JSON.stringify(decision.stdoutJson) + '\n');
  }
  if (decision.stderrMessage) {
    process.stderr.write(decision.stderrMessage + '\n');
  }
  process.exit(decision.exitCode);
}

function runDoctor(targetDir) {
  console.log(BANNER);
  console.log(`${c.blue}ℹ${c.reset} Running Nexus Kit Integrity Validator at ${c.dim}${targetDir}${c.reset}\n`);

  const report = validateProject(targetDir);

  for (const item of report.results) {
    if (item.status === 'PASS') {
      console.log(`  ${c.green}[PASS]${c.reset} ${item.message}`);
    } else if (item.status === 'WARN') {
      console.log(`  ${c.yellow}[WARN]${c.reset} ${item.message}`);
    } else {
      console.log(`  ${c.red}[FAIL]${c.reset} ${item.message}`);
    }
  }

  console.log(`\n${c.bold}Summary:${c.reset} ${c.green}${report.passCount} passed${c.reset}, ${c.yellow}${report.warnCount} warnings${c.reset}, ${c.red}${report.failCount} failed${c.reset}\n`);

  if (report.failCount > 0) {
    console.log(`${c.red}${c.bold}✘ Integrity check failed:${c.reset} Resolve [FAIL] items above before proceeding.\n`);
  } else if (report.warnCount > 0) {
    console.log(`${c.yellow}${c.bold}! Integrity check passed with warnings:${c.reset} Core structure is valid; review [WARN] suggestions above.\n`);
  } else {
    console.log(`${c.green}${c.bold}✔ All integrity checks passed!${c.reset} Nexus Kit environment is healthy.\n`);
  }

  process.exit(report.exitCode);
}

function runApprove(specFileArg, approverName) {
  if (!specFileArg || specFileArg.startsWith('-')) {
    console.error(`${c.red}[FAIL]${c.reset} Please specify a spec file path: --approve <spec-file>`);
    process.exit(1);
  }

  const fullPath = path.resolve(process.cwd(), specFileArg);
  try {
    const res = approveSpec(fullPath, { by: approverName });
    console.log(BANNER);
    console.log(`${c.green}[PASS]${c.reset} Specification approved and stamped!`);
    console.log(`  ${c.dim}File:${c.reset}        ${res.specPath}`);
    console.log(`  ${c.dim}Status:${c.reset}      ${c.green}${res.status}${c.reset}`);
    console.log(`  ${c.dim}Approved-By:${c.reset} ${res.approvedBy}`);
    console.log(`  ${c.dim}Hash:${c.reset}        ${c.cyan}${res.hash}${c.reset}\n`);
    process.exit(0);
  } catch (err) {
    console.error(`${c.red}[FAIL]${c.reset} ${err.message}`);
    process.exit(1);
  }
}

function runVerifySpec(specFileArg) {
  if (!specFileArg || specFileArg.startsWith('-')) {
    console.error(`${c.red}[FAIL]${c.reset} Please specify a spec file path: --verify-spec <spec-file>`);
    process.exit(1);
  }

  const fullPath = path.resolve(process.cwd(), specFileArg);
  const res = verifySpecForCoding(fullPath);

  if (res.ready) {
    console.log(`${c.green}[PASS]${c.reset} Spec ready for sdd-coder (${res.metadata.Status}, ${res.hash})`);
    process.exit(0);
  } else {
    console.error(`${c.red}[FAIL]${c.reset} Spec blocked for coding: ${res.reason}`);
    process.exit(1);
  }
}

async function run() {
  const args = process.argv.slice(2);

  if (args.includes('-h') || args.includes('--help')) {
    printHelp();
    process.exit(0);
  }

  if (args.includes('-v') || args.includes('--version')) {
    console.log(`create-nexus-kit v${VERSION}`);
    process.exit(0);
  }

  const approveIdx = args.indexOf('--approve');
  if (approveIdx !== -1) {
    const byIdx = args.indexOf('--by');
    const approver = byIdx !== -1 ? args[byIdx + 1] : undefined;
    runApprove(args[approveIdx + 1], approver);
    return;
  }

  const verifyIdx = args.indexOf('--verify-spec');
  if (verifyIdx !== -1) {
    runVerifySpec(args[verifyIdx + 1]);
    return;
  }

  const doctorIndex = args.findIndex((a) => a === '--doctor' || a === '--check');
  if (doctorIndex !== -1) {
    const nextArg = args[doctorIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    runDoctor(target);
    return;
  }

  const boardIndex = args.findIndex((a) => a === 'board' || a === 'status');
  if (boardIndex !== -1) {
    const nextArg = args[boardIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    const isJson = args.includes('--json');
    runBoard(target, isJson);
    return;
  }

  const guardIndex = args.findIndex((a) => a === 'guard' || a === 'ci' || a === 'check-pr');
  if (guardIndex !== -1) {
    const nextArg = args[guardIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    const isJson = args.includes('--json');
    const warnOnly = args.includes('--warn-only');
    const strict = !warnOnly && !args.includes('--no-strict');
    const summary = args.includes('--summary');
    const commentPr = args.includes('--comment-pr');

    const baseIdx = args.indexOf('--base');
    const baseRef = baseIdx !== -1 ? args[baseIdx + 1] : undefined;

    const headIdx = args.indexOf('--head');
    const headRef = headIdx !== -1 ? args[headIdx + 1] : undefined;

    const tokenIdx = args.indexOf('--token');
    const token = tokenIdx !== -1 ? args[tokenIdx + 1] : undefined;

    await runGuard({
      targetDir: target,
      baseRef,
      headRef,
      strict,
      warnOnly,
      json: isJson,
      summary,
      commentPr,
      githubToken: token
    });
    return;
  }

  const hookIndex = args.findIndex((a) => a === 'init-hooks' || a === '--init-hooks');
  if (hookIndex !== -1) {
    const nextArg = args[hookIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    const force = args.includes('-f') || args.includes('--force');
    runInitHooks(target, force);
    return;
  }

  const agentHooksIndex = args.findIndex((a) => a === 'init-agent-hooks' || a === '--init-agent-hooks');
  if (agentHooksIndex !== -1) {
    const nextArg = args[agentHooksIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    const harnessIdx = args.indexOf('--harness');
    const harness = harnessIdx !== -1 ? args[harnessIdx + 1] : 'all';
    const force = args.includes('-f') || args.includes('--force');
    runInitAgentHooks(target, harness, force);
    return;
  }

  const hookGateIndex = args.findIndex((a) => a === 'hook-gate' || a === 'enforce-tool');
  if (hookGateIndex !== -1) {
    const nextArg = args[hookGateIndex + 1];
    // Preserve undefined when omitted so evaluateHookEvent honors payload.cwd / workspacePaths / workspace_roots
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : undefined;
    const harnessIdx = args.indexOf('--harness');
    const harness = harnessIdx !== -1 ? args[harnessIdx + 1] : 'auto';
    const eventIdx = args.indexOf('--event');
    const event = eventIdx !== -1 ? args[eventIdx + 1] : 'auto';
    await runHookGate(target, harness, event);
    return;
  }

  const mcpIndex = args.findIndex((a) => a === 'mcp' || a === 'serve-mcp');
  if (mcpIndex !== -1) {
    const nextArg = args[mcpIndex + 1];
    const target = nextArg && !nextArg.startsWith('-') ? path.resolve(process.cwd(), nextArg) : process.cwd();
    runMcpServer({ targetDir: target });
    return;
  }

  const force = args.includes('-f') || args.includes('--force');
  const withHooks = args.includes('--with-hooks');
  const withAgentHooks = args.includes('--with-agent-hooks');

  const presetIdx = args.indexOf('--preset');
  let presetName = presetIdx !== -1 ? args[presetIdx + 1] : undefined;
  if (presetName && !resolvePreset(presetName)) {
    console.error(`\n  ${c.red}[FAIL]${c.reset} Unknown preset "${presetName}".`);
    console.error(`  Valid presets are: ${c.cyan}${Object.keys(PRESETS).join(', ')}${c.reset}\n`);
    process.exit(1);
  }

  const flagWithArg = ['--preset', '--base', '--head', '--token', '--by', '--approve', '--verify-spec', '--harness', '--event'];
  const skipValues = new Set();
  for (const flag of flagWithArg) {
    const idx = args.indexOf(flag);
    if (idx !== -1 && args[idx + 1]) {
      skipValues.add(args[idx + 1]);
    }
  }

  const reservedCommands = new Set([
    'init-hooks',
    'init-agent-hooks',
    'hook-gate',
    'enforce-tool',
    'board',
    'status',
    'mcp',
    'serve-mcp',
    'guard',
    'ci',
    'check-pr'
  ]);
  const positionalArgs = args.filter((a) => !a.startsWith('-') && !reservedCommands.has(a) && !skipValues.has(a));
  const rawName = positionalArgs[0] || 'nexus-kit-app';
  const isCurrentDir = rawName === '.';
  const projectDir = isCurrentDir ? process.cwd() : path.resolve(process.cwd(), rawName);
  const projectName = isCurrentDir ? path.basename(projectDir) : rawName;

  console.log(BANNER);
  console.log(`${c.blue}ℹ${c.reset} Initializing ${c.bold}${projectName}${c.reset} at ${c.dim}${projectDir}${c.reset}${force ? ` ${c.yellow}(--force)${c.reset}` : ''}${withHooks ? ` ${c.cyan}(--with-hooks)${c.reset}` : ''}${withAgentHooks ? ` ${c.magenta}(--with-agent-hooks)${c.reset}` : ''}${presetName ? ` ${c.green}(--preset ${presetName})${c.reset}` : ''}\n`);

  const result = scaffoldProject(projectDir, { force, projectName, withHooks, withAgentHooks, preset: presetName });

  for (const relPath of result.created) {
    console.log(`  ${c.green}[CREATED]${c.reset}     ${relPath}`);
  }
  if (result.hook && result.hook.success) {
    console.log(`  ${c.green}[CREATED]${c.reset}     .git/hooks/pre-commit (Git Hard Gate active)`);
  }
  if (result.agentHooks) {
    for (const relHook of result.agentHooks.installed || []) {
      console.log(`  ${c.green}[CREATED]${c.reset}     ${relHook} (Runtime Agent Hook active)`);
    }
    for (const relSkipped of result.agentHooks.skipped || []) {
      console.log(`  ${c.dim}[SKIPPED]${c.reset}     ${relSkipped} ${c.dim}(agent hook already configured)${c.reset}`);
    }
    for (const errMsg of result.agentHooks.errors || []) {
      console.error(`  ${c.red}[FAIL]${c.reset}        ${errMsg}`);
    }
    if (result.agentHooks.success === false) {
      console.error(`\n${c.red}${c.bold}✘ Failed to install one or more Runtime Agent Hooks.${c.reset}\n`);
      process.exit(1);
    }
  }
  if (result.preset) {
    console.log(`  ${c.cyan}[PRESET]${c.reset}      Configured ${c.bold}${result.preset.name}${c.reset}`);
  }
  for (const relPath of result.overwritten) {
    console.log(`  ${c.yellow}[OVERWRITTEN]${c.reset} ${relPath}`);
  }
  for (const relPath of result.skipped) {
    console.log(`  ${c.dim}[SKIPPED]${c.reset}     ${relPath} ${c.dim}(already exists)${c.reset}`);
  }

  if (result.skipped.length > 0) {
    console.log(`\n${c.yellow}ℹ Skipped ${result.skipped.length} existing file(s) to protect your data.${c.reset}`);
    console.log(`  ${c.dim}Run with ${c.cyan}--force${c.dim} if you intentionally want to overwrite existing files.${c.reset}`);
  }

  console.log(`\n${c.green}${c.bold}✔ Success! Nexus Kit scaffolding completed.${c.reset}\n`);
  console.log(`${c.bold}Next steps:${c.reset}`);
  let step = 1;
  if (!isCurrentDir) {
    console.log(`  ${step++}. ${c.cyan}cd ${projectName}${c.reset}`);
  }
  console.log(`  ${step++}. Open the project in your AI editor (Antigravity, Claude Code, Cursor, Windsurf, Cline, GitHub Copilot)`);
  console.log(`  ${step++}. Update technology guidelines in ${c.cyan}.specify/constitution.md${c.reset}`);
  console.log(`  ${step++}. Approve specs with ${c.cyan}npx create-nexus-kit --approve <spec-file>${c.reset}`);
  console.log(`  ${step++}. Check project status board with ${c.cyan}npx create-nexus-kit board${c.reset}`);
  console.log(`  ${step++}. Run ${c.cyan}npx create-nexus-kit --doctor${c.reset} anytime for full integrity checks\n`);
}

run();
