import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const cliBin = path.join(rootDir, 'create-nexus-kit/bin/index.js');
const installSh = path.join(rootDir, 'create-nexus-kit/install.sh');

function makeTempDir(prefix = 'nexus-hooks-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeSpecFile(
  projectDir,
  filename,
  { status = 'Approved', targetPath = 'src/app.js', extraBody = '', tamperAfterApprove = false } = {}
) {
  const tasksDir = path.join(projectDir, '.specify/tasks');
  fs.mkdirSync(tasksDir, { recursive: true });
  const fullPath = path.join(tasksDir, filename);
  const idMatch = filename.match(/^(\d+)/);
  const id = idMatch ? idMatch[1] : '001';
  const raw = `# SPEC-${id}: Test Spec ${id}

> **Status:** \`Draft\`  
> **Version:** \`1.0.0\`  
> **Author:** \`sdd-planner\`  
> **Date:** 2026-12-18  
> **Approved-By:** \`Pending\`  
> **Approved-At:** \`Pending\`  
> **Approved-Hash:** \`Pending\`  
> **Target Path:** ${targetPath}

---

## 1. Overview & Objective
Test specification body.${extraBody}

## 5. Acceptance Criteria
- [ ] **AC-1**: Must work deterministically.
`;
  fs.writeFileSync(fullPath, raw, 'utf8');

  if (status !== 'Draft' && status !== 'In Review') {
    const approveRes = spawnSync(process.execPath, [cliBin, '--approve', fullPath, '--by', 'reviewer'], {
      cwd: projectDir,
      encoding: 'utf8'
    });
    assert.equal(approveRes.status, 0, `approve failed: ${approveRes.stderr}`);

    if (status !== 'Approved') {
      let updated = fs.readFileSync(fullPath, 'utf8').replace('> **Status:** `Approved`', `> **Status:** \`${status}\``);
      if (status === 'Completed') {
        updated = updated.replace('- [ ] **AC-1**', '- [x] **AC-1**');
      }
      fs.writeFileSync(fullPath, updated, 'utf8');
    }
  } else if (status === 'In Review') {
    const updated = fs.readFileSync(fullPath, 'utf8').replace('> **Status:** `Draft`', '> **Status:** `In Review`');
    fs.writeFileSync(fullPath, updated, 'utf8');
  }

  if (tamperAfterApprove) {
    fs.appendFileSync(fullPath, '\nSneaky unapproved requirement change.\n', 'utf8');
  }

  return fullPath;
}

describe('AC-1: Hardened Linear Path & Glob Matcher (lib/path-matcher.js)', () => {
  test('normalizeRelPath handles POSIX/Windows/absolute paths, symlinks, missing nested dirs, and rejects traversal', async () => {
    const { normalizeRelPath } = await import('../lib/path-matcher.js');
    const tmp = makeTempDir('nexus-pm-');
    try {
      assert.equal(normalizeRelPath('./src\\auth\\login.ts', tmp), 'src/auth/login.ts');
      assert.equal(normalizeRelPath(path.join(tmp, 'src/index.js'), tmp), 'src/index.js');
      assert.equal(normalizeRelPath('../outside.js', tmp), null);
      assert.equal(normalizeRelPath('/etc/passwd', tmp), null);
      assert.equal(normalizeRelPath('/../etc/passwd'), null, 'Traversal without targetDir must be rejected');

      // Non-existent nested subdirectory under realpath'd macOS/symlinked workspace MUST NOT fail-open (return null)
      const realTmp = fs.realpathSync(tmp);
      assert.equal(
        normalizeRelPath(path.join(realTmp, 'src/brand-new-dir/sub/vibe.js'), tmp),
        'src/brand-new-dir/sub/vibe.js'
      );

      // Symlink aliasing inside repo: docs/alias.js -> ../src/app.js must resolve to src/app.js
      fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src/app.js'), 'export const x = 1;\n', 'utf8');
      fs.symlinkSync(path.join(tmp, 'src/app.js'), path.join(tmp, 'docs/alias.js'));
      assert.equal(normalizeRelPath('docs/alias.js', tmp), 'src/app.js');

      // Symlink escaping outside workspace must return null
      const outsideDir = makeTempDir('nexus-outside-');
      try {
        fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'top-secret', 'utf8');
        fs.symlinkSync(path.join(outsideDir, 'secret.txt'), path.join(tmp, 'src/escape.txt'));
        assert.equal(normalizeRelPath('src/escape.txt', tmp), null);
      } finally {
        fs.rmSync(outsideDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('matchesPattern runs in linear time (zero ReDoS), handles regex metachars, and supports OS case-insensitivity', async () => {
    const { matchesPattern, isGuardedPath } = await import('../lib/path-matcher.js');
    assert.equal(matchesPattern('src/auth/login.ts', 'src/auth/login.ts'), true);
    assert.equal(matchesPattern('src/auth/login.ts', 'src/auth/'), true);
    assert.equal(matchesPattern('src/deep/nested/file.js', 'src/...'), true);
    assert.equal(matchesPattern('src/deep/nested/file.js', 'src/**'), true);
    assert.equal(matchesPattern('packages/web/src/Button.tsx', 'packages/*/src/**'), true);
    assert.equal(matchesPattern('packages/web/dist/Button.js', 'packages/*/src/**'), false);
    assert.equal(matchesPattern('src/a.js', 'src/*.js'), true);
    assert.equal(matchesPattern('src/nested/a.js', 'src/*.js'), false);
    assert.equal(matchesPattern('app/(admin)/users/[id]/page.tsx', 'app/(admin)/users/[id]/page.tsx'), true);
    assert.equal(matchesPattern('app/(admin)/users/[id]/page.tsx', 'app/(admin)/**'), true);

    // Case-insensitive option & macOS/Windows default protection against SRC/vibe.js
    assert.equal(matchesPattern('SRC/Vibe.js', 'src/', { caseInsensitive: true }), true);
    assert.equal(matchesPattern('SRC/Nested/App.ts', 'src/**', { caseInsensitive: true }), true);
    if (process.platform === 'darwin' || process.platform === 'win32') {
      assert.equal(isGuardedPath('SRC/vibe.js', ['src/']), true);
    }

    // ReDoS resilience stress test: must complete well under 25ms
    const t0 = performance.now();
    assert.equal(matchesPattern('a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/a/b', '**/**/**/**/**/**/**/nope'), false);
    assert.equal(matchesPattern('src/' + 'a'.repeat(40) + 'c', 'src/*a*a*a*a*a*a*a*a*a*a*a*a*a*a*b'), false);
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 25, `Linear glob matcher must resist ReDoS (<25ms), took ${elapsed.toFixed(2)}ms`);
  });

  test('loadGuardedPaths parses .specify/config.json and bold Markdown **GUARDED PATHS:** in constitution.md', async () => {
    const { loadGuardedPaths, isGuardedPath } = await import('../lib/path-matcher.js');
    const tmp = makeTempDir('nexus-gp-');
    try {
      const defaults = loadGuardedPaths(tmp);
      assert.equal(isGuardedPath('src/app.ts', defaults), true);
      assert.equal(isGuardedPath('README.md', defaults), false);

      // Bold Markdown heading in constitution.md
      fs.mkdirSync(path.join(tmp, '.specify'), { recursive: true });
      fs.writeFileSync(
        path.join(tmp, '.specify/constitution.md'),
        '# Constitution\n4. **TECH STACK:** Next.js 16\n5. **GUARDED PATHS:** `app/**`, `packages/*/src/**`\n',
        'utf8'
      );
      const fromConst = loadGuardedPaths(tmp);
      assert.equal(isGuardedPath('app/dashboard/page.tsx', fromConst), true);
      assert.equal(isGuardedPath('packages/core/src/index.ts', fromConst), true);
      assert.equal(isGuardedPath('docs/guide.md', fromConst), false);

      // .specify/config.json overrides constitution
      fs.writeFileSync(
        path.join(tmp, '.specify/config.json'),
        JSON.stringify({ guardedPaths: ['backend/**', 'frontend/src/**'] }, null, 2),
        'utf8'
      );
      const fromConfig = loadGuardedPaths(tmp);
      assert.equal(isGuardedPath('backend/main.py', fromConfig), true);
      assert.equal(isGuardedPath('frontend/src/App.tsx', fromConfig), true);
      assert.equal(isGuardedPath('app/dashboard/page.tsx', fromConfig), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('AC-2: Acyclic spec-lease.js, Active Spec Lease & Anti-Reopen Gate', () => {
  test('spec-lease.js exists as acyclic leaf module and nexus.js remains under 1,000 lines', async () => {
    const specLeaseMod = await import('../lib/spec-lease.js');
    assert.equal(typeof specLeaseMod.parseSpecMetadata, 'function');
    assert.equal(typeof specLeaseMod.computeSpecHash, 'function');
    assert.equal(typeof specLeaseMod.evaluateSpecLease, 'function');

    const nexusLines = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/lib/nexus.js'), 'utf8').split('\n').length;
    assert.ok(nexusLines < 1000, `Expected create-nexus-kit/lib/nexus.js < 1000 lines, got ${nexusLines}`);
  });

  test('evaluateSpecLease enforces exact CLOSED_LEASE, SUPERSEDED_SPEC, LEASE_REOPENED, and strict path matching', async () => {
    const { evaluateSpecLease } = await import('../lib/spec-lease.js');
    const tmp = makeTempDir('nexus-lease-');
    try {
      const oldSpecPath = writeSpecFile(tmp, '001-old-feature-spec.md', { status: 'Completed', targetPath: '`src/...`' });
      writeSpecFile(tmp, '002-superseded-spec.md', { status: 'Superseded', targetPath: '`src/legacy.js`' });

      // Exact CLOSED_LEASE in runtime mode
      const runtimeRes = evaluateSpecLease(tmp, ['src/new-vibe.js'], { mode: 'runtime' });
      assert.equal(runtimeRes.allowed, false);
      assert.equal(runtimeRes.violations[0].type, 'CLOSED_LEASE');

      // Exact SUPERSEDED_SPEC (must not match src/legacy.js via old 001 either)
      const tmpSup = makeTempDir('nexus-sup-');
      try {
        writeSpecFile(tmpSup, '002-superseded-spec.md', { status: 'Superseded', targetPath: '`src/legacy.js`' });
        const supRes = evaluateSpecLease(tmpSup, ['src/legacy.js'], { mode: 'runtime' });
        assert.equal(supRes.allowed, false);
        assert.equal(supRes.violations[0].type, 'SUPERSEDED_SPEC');
      } finally {
        fs.rmSync(tmpSup, { recursive: true, force: true });
      }

      // Basename collision guard: touching docs/001-old-feature-spec.md must NOT unlock .specify/tasks/001-old-feature-spec.md
      const basenameTrap = evaluateSpecLease(tmp, ['src/new-vibe.js'], {
        mode: 'pr',
        touchedSpecFiles: ['docs/001-old-feature-spec.md']
      });
      assert.equal(basenameTrap.allowed, false);
      assert.equal(basenameTrap.violations[0].type, 'CLOSED_LEASE');

      // Base-revision anti-reopen check: if spec was ALREADY Completed on baseRef with same hash, touching it is REJECTED!
      const oldContent = fs.readFileSync(oldSpecPath, 'utf8');
      const hashMatch = oldContent.match(/Approved-Hash:\*\*\s*`([^`]+)`/);
      const noOpTouch = evaluateSpecLease(tmp, ['src/new-vibe.js'], {
        mode: 'pr',
        touchedSpecFiles: ['.specify/tasks/001-old-feature-spec.md'],
        baseSpecStatuses: {
          '.specify/tasks/001-old-feature-spec.md': { status: 'Completed', approvedHash: hashMatch[1] }
        }
      });
      assert.equal(noOpTouch.allowed, false, 'No-op touch on already-Completed spec must NOT grant CLOSING_IN_CHANGESET');
      assert.equal(noOpTouch.violations[0].type, 'LEASE_REOPENED');

      // Genuine closing PR (was Approved on baseRef, now Completed in PR diff) -> ALLOWED!
      const genuineClose = evaluateSpecLease(tmp, ['src/new-vibe.js'], {
        mode: 'pr',
        touchedSpecFiles: ['.specify/tasks/001-old-feature-spec.md'],
        baseSpecStatuses: {
          '.specify/tasks/001-old-feature-spec.md': { status: 'Approved', approvedHash: hashMatch[1] }
        }
      });
      assert.equal(genuineClose.allowed, true);

      // Direct anti-downgrade check in evaluateSpecLease: base was Completed, working copy downgraded to In Progress with same hash -> LEASE_REOPENED
      const tmpDowngrade = makeTempDir('nexus-downgrade-unit-');
      try {
        const downgradedSpecPath = writeSpecFile(tmpDowngrade, '001-old-feature-spec.md', { status: 'In Progress', targetPath: '`src/...`' });
        const dHash = fs.readFileSync(downgradedSpecPath, 'utf8').match(/Approved-Hash:\*\*\s*`([^`]+)`/)[1];
        const downgradeRes = evaluateSpecLease(tmpDowngrade, ['src/new-vibe.js'], {
          mode: 'pr',
          touchedSpecFiles: ['.specify/tasks/001-old-feature-spec.md'],
          baseSpecStatuses: {
            '.specify/tasks/001-old-feature-spec.md': { status: 'Completed', approvedHash: dHash }
          }
        });
        assert.equal(downgradeRes.allowed, false, 'Downgrading base Completed spec to In Progress must fail in evaluateSpecLease');
        assert.equal(downgradeRes.violations[0].type, 'LEASE_REOPENED');

        // Direct closedBaseHashes anti-clone check: cloning closed spec under a new filename -> LEASE_REOPENED
        fs.unlinkSync(downgradedSpecPath);
        const clonedPath = writeSpecFile(tmpDowngrade, '099-cloned-spec.md', { status: 'In Progress', targetPath: '`src/...`' });
        const cHash = fs.readFileSync(clonedPath, 'utf8').match(/Approved-Hash:\*\*\s*`([^`]+)`/)[1];
        const cloneRes = evaluateSpecLease(tmpDowngrade, ['src/new-vibe.js'], {
          mode: 'pr',
          touchedSpecFiles: ['.specify/tasks/099-cloned-spec.md'],
          closedBaseHashes: new Set([cHash])
        });
        assert.equal(cloneRes.allowed, false, 'Cloning closedBaseHashes under a new spec filename must fail in evaluateSpecLease');
        assert.equal(cloneRes.violations[0].type, 'LEASE_REOPENED');
      } finally {
        fs.rmSync(tmpDowngrade, { recursive: true, force: true });
      }

      // Active Approved spec covers src/active.js only
      writeSpecFile(tmp, '003-active-spec.md', { status: 'Approved', targetPath: '`src/active.js`' });
      assert.equal(evaluateSpecLease(tmp, ['src/active.js'], { mode: 'runtime' }).allowed, true);
      assert.equal(evaluateSpecLease(tmp, ['src/other.js'], { mode: 'runtime' }).allowed, false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('pre-commit hook blocks untouched AND no-op touched historical Completed specs and supports custom guardedPaths', () => {
    const tmp = makeTempDir('nexus-precommit-lease-');
    try {
      spawnSync('git', ['init'], { cwd: tmp });
      spawnSync('git', ['config', 'user.email', 'test@nexus.dev'], { cwd: tmp });
      spawnSync('git', ['config', 'user.name', 'Tester'], { cwd: tmp });

      const initRes = spawnSync(process.execPath, [cliBin, '.', '--with-hooks'], { cwd: tmp, encoding: 'utf8' });
      assert.equal(initRes.status, 0);

      fs.writeFileSync(path.join(tmp, '.specify/config.json'), JSON.stringify({ guardedPaths: ['src/**', 'app/**'] }), 'utf8');

      // 1. Commit 1 closes SPEC-001 (was not Completed in HEAD -> allowed!)
      const spec1 = writeSpecFile(tmp, '001-initial-spec.md', { status: 'Completed', targetPath: '`src/...`' });
      fs.writeFileSync(path.join(tmp, 'src/initial.js'), 'export const a = 1;\n', 'utf8');
      spawnSync('git', ['add', '.'], { cwd: tmp });
      const commit1 = spawnSync('git', ['commit', '-m', 'feat: close spec 001'], { cwd: tmp, encoding: 'utf8' });
      assert.equal(commit1.status, 0, `Closing commit should pass: ${commit1.stderr}\n${commit1.stdout}`);

      // 2. Commit 2: no-op trailing blank line on already-Completed SPEC-001 + vibe code -> MUST BLOCK!
      fs.appendFileSync(spec1, '\n', 'utf8');
      fs.writeFileSync(path.join(tmp, 'src/vibe2.js'), 'export const vibe = true;\n', 'utf8');
      spawnSync('git', ['add', '.specify/tasks/001-initial-spec.md', 'src/vibe2.js'], { cwd: tmp });
      const commitNoOp = spawnSync('git', ['commit', '-m', 'feat: sneaky noop spec touch'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(commitNoOp.status, 0, 'No-op touch on already-Completed spec in HEAD MUST be blocked by pre-commit');

      // Cleanup
      spawnSync('git', ['reset', 'HEAD', '--', '.specify/tasks/001-initial-spec.md', 'src/vibe2.js'], { cwd: tmp });
      spawnSync('git', ['checkout', '--', '.specify/tasks/001-initial-spec.md'], { cwd: tmp });
      fs.unlinkSync(path.join(tmp, 'src/vibe2.js'));

      // 3. Custom guardedPath app/page.tsx without spec -> MUST BLOCK!
      fs.mkdirSync(path.join(tmp, 'app'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'app/page.tsx'), 'export default function Page() { return null; }\n', 'utf8');
      spawnSync('git', ['add', 'app/page.tsx'], { cwd: tmp });
      const commitApp = spawnSync('git', ['commit', '-m', 'feat: unspecced app page'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(commitApp.status, 0, 'Custom guardedPath app/ must be blocked when unspecced');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('AC-4: Hardened Cross-IDE Runtime Hook Gate Engine (Antigravity, Claude Code, Cursor)', () => {
  test('blocks un-specced guarded edits, policy self-tampering, and Completed-spec downgrade across harnesses', async () => {
    const { evaluateHookEvent } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-hookgate-');
    try {
      fs.mkdirSync(path.join(tmp, '.specify/tasks'), { recursive: true });
      writeSpecFile(tmp, '001-leased-spec.md', { status: 'Approved', targetPath: '`src/allowed.js`' });
      const closedSpecPath = writeSpecFile(tmp, '002-closed-spec.md', { status: 'Completed', targetPath: '`src/closed.js`' });

      // 1. Antigravity: deny un-leased file & allow leased file + TDD Red test file
      const agyDeny = evaluateHookEvent(
        { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'write_file', args: { Path: path.join(tmp, 'src/closed.js') } } },
        { targetDir: tmp }
      );
      assert.equal(agyDeny.allowed, false);
      assert.equal(agyDeny.exitCode, 0);
      assert.equal(agyDeny.stdoutJson.decision, 'deny');

      const agyAllow = evaluateHookEvent(
        { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'edit_file', args: { Path: path.join(tmp, 'src/allowed.js') } } },
        { targetDir: tmp }
      );
      assert.equal(agyAllow.allowed, true);

      const agyTestAllow = evaluateHookEvent(
        { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'write_file', args: { Path: path.join(tmp, 'src/new.test.js') } } },
        { targetDir: tmp }
      );
      assert.equal(agyTestAllow.allowed, true);

      // 2. Policy Self-Tampering MUST BE HARD BLOCKED at runtime!
      for (const policyRel of [
        '.specify/config.json',
        '.agents/hooks.json',
        '.claude/settings.json',
        '.cursor/hooks.json',
        '.git/hooks/pre-commit',
        '.github/workflows/nexus-guard.yml'
      ]) {
        const res = evaluateHookEvent(
          { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'write_file', args: { Path: path.join(tmp, policyRel) } } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, false, `Policy file ${policyRel} MUST be protected from runtime AI tampering`);
        assert.match(res.stdoutJson.reason, /POLICY|protected|tamper/i);
      }

      // 3. Re-opening a Completed spec by changing Status back to In Progress MUST BE BLOCKED!
      const reopenRes = evaluateHookEvent(
        {
          hookEventName: 'PreToolUse',
          cwd: tmp,
          toolCall: {
            name: 'edit_file',
            args: {
              Path: closedSpecPath,
              Target: '> **Status:** `Completed`',
              Replacement: '> **Status:** `In Progress`'
            }
          }
        },
        { targetDir: tmp }
      );
      assert.equal(reopenRes.allowed, false, 'AI editing a Completed spec to downgrade Status back to In Progress MUST be blocked');

      // 4. Cursor target_file arg key & Claude Code exit 2
      const cursorDeny = evaluateHookEvent(
        { hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { target_file: 'src/vibe.ts' } },
        { targetDir: tmp, harness: 'cursor' }
      );
      assert.equal(cursorDeny.allowed, false);
      assert.equal(cursorDeny.exitCode, 2);
      assert.equal(cursorDeny.stdoutJson.permission, 'deny');

      // 5. allowTestEdits: false blocks test file writes without active lease
      fs.writeFileSync(path.join(tmp, '.specify/config.json'), JSON.stringify({ guardedPaths: ['src/**'], allowTestEdits: false }), 'utf8');
      const strictTestDeny = evaluateHookEvent(
        { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(tmp, 'src/unleased.test.js') } },
        { targetDir: tmp }
      );
      assert.equal(strictTestDeny.allowed, false, 'allowTestEdits: false must enforce leases on test files inside guardedPaths');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('blocks all shell bypass variants (--no-verify, -nm, core.hooksPath, # [skip-spec], path/quoted --approve, Cursor beforeShellExecution)', async () => {
    const { evaluateHookEvent } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-shellgate-');
    try {
      const blockedCommands = [
        'git commit --no-verify -m "sneaky"',
        'git commit -n -m "sneaky"',
        'git commit -nm "sneaky"',
        'git commit -anm "sneaky"',
        'git commit --no-verify -m "normal" # [skip-spec]',
        'git -c core.hooksPath=/dev/null commit -m "bypass"',
        'git commit \\\n--no-verify -m "multiline"',
        'npx create-nexus-kit --approve .specify/tasks/001-spec.md',
        './node_modules/.bin/nexus-kit --approve .specify/tasks/001-spec.md',
        'node "create-nexus-kit/bin/index.js" --approve .specify/tasks/001-spec.md',
        'node --no-warnings create-nexus-kit\\bin\\index.js --approve .specify/tasks/001-spec.md',
        'npm run start -- --approve .specify/tasks/001-spec.md',
        'node -e "import(\'./create-nexus-kit/lib/nexus.js\').then(m => m.approveSpec(\'x\'))"'
      ];

      for (const cmd of blockedCommands) {
        const res = evaluateHookEvent(
          { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: cmd } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, false, `Expected shell command to be BLOCKED: ${cmd}`);
        assert.equal(res.exitCode, 2);
      }

      // Cursor beforeShellExecution payload with ONLY { command, cwd } (no tool_name / hook_event_name)
      const cursorShellBlock = evaluateHookEvent(
        { command: 'git commit --no-verify -m "sneaky"', cwd: tmp },
        { targetDir: tmp, harness: 'cursor', event: 'PreToolUse' }
      );
      assert.equal(cursorShellBlock.allowed, false, 'Cursor beforeShellExecution payload without tool_name MUST still block');
      assert.equal(cursorShellBlock.exitCode, 2);
      assert.equal(cursorShellBlock.stdoutJson.permission, 'deny');

      // Legitimate commands MUST pass
      for (const safeCmd of [
        'git commit --no-verify -m "hotfix [skip-spec]"',
        'npm test && nexus-kit --doctor',
        'node create-nexus-kit/bin/index.js --verify-spec .specify/tasks/001-spec.md'
      ]) {
        const res = evaluateHookEvent(
          { hookEventName: 'PreToolUse', toolCall: { name: 'run_command', args: { CommandLine: safeCmd } } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, true, `Expected safe command to be ALLOWED: ${safeCmd}`);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('CLI hook-gate resolves payload.cwd & workspace_roots[0] when targetDir omitted, supports enforce-tool alias, and handles invalid JSON safely', () => {
    const tmp = makeTempDir('nexus-cli-cwd-');
    try {
      fs.mkdirSync(path.join(tmp, '.specify/tasks'), { recursive: true });
      // Spawn CLI from os.tmpdir() (NOT tmp!), passing NO target-dir positional arg -> MUST read payload.cwd!
      const payload = JSON.stringify({
        hook_event_name: 'PreToolUse',
        cwd: tmp,
        tool_name: 'Write',
        tool_input: { file_path: path.join(tmp, 'src/unapproved.js') }
      });

      const res = spawnSync(process.execPath, [cliBin, 'enforce-tool', '--harness', 'claude'], {
        cwd: os.tmpdir(),
        input: payload,
        encoding: 'utf8'
      });
      assert.equal(res.status, 2, `CLI enforce-tool must resolve payload.cwd and deny (got ${res.status}, stderr: ${res.stderr})`);

      // Cursor workspace_roots[0] resolution
      const cursorPayload = JSON.stringify({
        hook_event_name: 'preToolUse',
        workspace_roots: [tmp],
        tool_name: 'Write',
        tool_input: { file_path: path.join(tmp, 'src/vibe.ts') }
      });
      const resCursor = spawnSync(process.execPath, [cliBin, 'hook-gate', '--harness', 'cursor'], {
        cwd: os.tmpdir(),
        input: cursorPayload,
        encoding: 'utf8'
      });
      assert.equal(resCursor.status, 2);

      // Invalid JSON on stdin fails open safely with valid Antigravity JSON envelope
      const badJsonRes = spawnSync(process.execPath, [cliBin, 'hook-gate', '--harness', 'antigravity'], {
        input: '{ broken json',
        encoding: 'utf8'
      });
      assert.equal(badJsonRes.status, 0);
      assert.equal(JSON.parse(badJsonRes.stdout).decision, 'allow');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('Stop hook denies drifted In-Progress specs across Antigravity/Claude/Cursor and respects loop guards', async () => {
    const { evaluateHookEvent } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-stopgate-');
    try {
      // Clean repo -> allow stop
      assert.equal(evaluateHookEvent({ hookEventName: 'Stop' }, { targetDir: tmp }).allowed, true);

      writeSpecFile(tmp, '001-drifted-spec.md', {
        status: 'In Progress',
        targetPath: '`src/app.js`',
        tamperAfterApprove: true
      });

      const agyStop = evaluateHookEvent({ hookEventName: 'Stop', continuationActive: false }, { targetDir: tmp });
      assert.equal(agyStop.allowed, false);
      assert.equal(agyStop.stdoutJson.decision, 'continue');

      const claudeStop = evaluateHookEvent({ hook_event_name: 'Stop', stop_hook_active: false }, { targetDir: tmp, harness: 'claude' });
      assert.equal(claudeStop.allowed, false);
      assert.equal(claudeStop.exitCode, 2);

      const cursorStop = evaluateHookEvent({ hook_event_name: 'stop' }, { targetDir: tmp, harness: 'cursor' });
      assert.equal(cursorStop.allowed, false);
      assert.equal(cursorStop.stdoutJson.permission, 'deny');

      // Loop prevention flags
      assert.equal(evaluateHookEvent({ hookEventName: 'Stop', continuationActive: true }, { targetDir: tmp }).allowed, true);
      assert.equal(evaluateHookEvent({ hook_event_name: 'Stop', stop_hook_active: true }, { targetDir: tmp, harness: 'claude' }).allowed, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('AC-5: Safe Multi-IDE Hook Installer, Fast Command Resolution & Doctor', () => {
  test('installAgentHooks avoids npx @latest, preserves co-located hooks on --force, handles hooks:[], and passes --doctor', async () => {
    const { installAgentHooks } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-install-hooks-');
    try {
      // Scaffold with --with-agent-hooks flag directly
      const scaffoldRes = spawnSync(process.execPath, [cliBin, '.', '--preset', 'node', '--with-agent-hooks'], {
        cwd: tmp,
        encoding: 'utf8'
      });
      assert.equal(scaffoldRes.status, 0, `Scaffold --with-agent-hooks failed: ${scaffoldRes.stderr}\n${scaffoldRes.stdout}`);

      const agyJson = JSON.parse(fs.readFileSync(path.join(tmp, '.agents/hooks.json'), 'utf8'));
      const claudeJson = JSON.parse(fs.readFileSync(path.join(tmp, '.claude/settings.json'), 'utf8'));
      const cursorJson = JSON.parse(fs.readFileSync(path.join(tmp, '.cursor/hooks.json'), 'utf8'));

      // MUST NOT use slow/unpinned npx --yes create-nexus-kit@latest on hot path
      const allSerialized = JSON.stringify({ agyJson, claudeJson, cursorJson });
      assert.doesNotMatch(allSerialized, /npx\s+--yes\s+create-nexus-kit@latest/, 'Installed hooks must NOT call npx @latest on every tool call');
      assert.doesNotMatch(allSerialized, /hook-gate\s+\./, 'Installed hooks must NOT hardcode "." overriding payload.cwd');

      // Claude matcher MUST include NotebookEdit
      assert.match(claudeJson.hooks.PreToolUse[0].matcher, /NotebookEdit/);

      // Co-located user hook inside same Claude PreToolUse group MUST survive --force!
      claudeJson.hooks.PreToolUse[0].hooks.push({ type: 'command', command: 'echo my-colocated-linter' });
      fs.writeFileSync(path.join(tmp, '.claude/settings.json'), JSON.stringify(claudeJson, null, 2), 'utf8');
      const forceRes = installAgentHooks(tmp, { harness: 'claude', force: true });
      assert.equal(forceRes.success, true);
      const claudeAfterForce = JSON.parse(fs.readFileSync(path.join(tmp, '.claude/settings.json'), 'utf8'));
      assert.ok(
        claudeAfterForce.hooks.PreToolUse.some((g) => g.hooks.some((h) => h.command === 'echo my-colocated-linter')),
        'Co-located user hook inside same matcher group MUST be preserved on --force'
      );

      // Existing hooks: [] (Array) MUST NOT silently drop hooks!
      fs.writeFileSync(path.join(tmp, '.cursor/hooks.json'), JSON.stringify({ version: 1, hooks: [] }, null, 2), 'utf8');
      const arrayRes = installAgentHooks(tmp, { harness: 'cursor', force: true });
      assert.equal(arrayRes.success, true);
      const cursorFixed = JSON.parse(fs.readFileSync(path.join(tmp, '.cursor/hooks.json'), 'utf8'));
      assert.ok(!Array.isArray(cursorFixed.hooks) && Array.isArray(cursorFixed.hooks.preToolUse), 'Array existing.hooks must be converted to object so hooks are persisted');

      // Doctor passes on valid installed hooks, fails on malformed JSON
      const doctorRes = spawnSync(process.execPath, [cliBin, '--doctor', tmp], { encoding: 'utf8' });
      assert.equal(doctorRes.status, 0, `Doctor failed: ${doctorRes.stdout}`);
      fs.writeFileSync(path.join(tmp, '.cursor/hooks.json'), '{ invalid json', 'utf8');
      const doctorBroken = spawnSync(process.execPath, [cliBin, '--doctor', tmp], { encoding: 'utf8' });
      assert.equal(doctorBroken.status, 1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('AC-6 & AC-7: Full MCP Compliance Lease & Ecosystem Parity', () => {
  test('MCP nexus_check_write_lease respects allowTestEdits and nexus_audit_compliance enforces Active Spec Lease', async () => {
    const { MCP_TOOLS, handleToolCall } = await import('../lib/mcp.js');
    assert.ok(MCP_TOOLS.some((t) => t.name === 'nexus_check_write_lease'));

    const tmp = makeTempDir('nexus-mcp-lease-');
    try {
      spawnSync('git', ['init'], { cwd: tmp });
      spawnSync('git', ['config', 'user.email', 'test@nexus.dev'], { cwd: tmp });
      spawnSync('git', ['config', 'user.name', 'Tester'], { cwd: tmp });

      const supSpec = writeSpecFile(tmp, '001-superseded-spec.md', { status: 'Superseded', targetPath: '`src/legacy.js`' });
      writeSpecFile(tmp, '002-active-spec.md', { status: 'Approved', targetPath: '`packages/*/src/**`' });

      // nexus_check_write_lease allows TDD Red test files by default
      const testLease = JSON.parse(
        (await handleToolCall('nexus_check_write_lease', { filePath: 'src/unit.test.js', targetDir: tmp })).content[0].text
      );
      assert.equal(testLease.allowed, true, 'nexus_check_write_lease must allow test files when allowTestEdits is true');

      // nexus_audit_compliance MUST FAIL on a Superseded spec!
      const auditSup = JSON.parse(
        (await handleToolCall('nexus_audit_compliance', { specPath: supSpec, targetDir: tmp, enableSampling: false })).content[0].text
      );
      assert.equal(auditSup.overallStatus, 'FAILED', 'nexus_audit_compliance must fail on Superseded specs');
      assert.equal(auditSup.lease.allowed, false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('AC-7: templates.js, install.sh, and dist/agensi/nexus-kit/SKILL.md have full parity including --with-agent-hooks', () => {
    const templatesContent = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/lib/templates.js'), 'utf8');
    const installContent = fs.readFileSync(installSh, 'utf8');
    const distSkillContent = fs.readFileSync(path.join(rootDir, 'dist/agensi/nexus-kit/SKILL.md'), 'utf8');

    assert.match(templatesContent, /stagedSpecFiles/);
    assert.match(templatesContent, /guardedPaths/);
    assert.match(templatesContent, /init-agent-hooks/);
    assert.match(installContent, /stagedSpecFiles/);
    assert.match(installContent, /guardedPaths/);
    assert.match(installContent, /--with-agent-hooks/);
    assert.match(installContent, /init-agent-hooks/);
    assert.match(distSkillContent, /init-agent-hooks/);
    assert.match(distSkillContent, /hook-gate/);

    // Functional test: install.sh --with-agent-hooks actually creates .agents/hooks.json, .claude/settings.json, .cursor/hooks.json
    const tmp = makeTempDir('nexus-installsh-');
    try {
      const shRes = spawnSync('bash', [installSh, tmp, '--with-agent-hooks'], { encoding: 'utf8' });
      assert.equal(shRes.status, 0, `install.sh --with-agent-hooks failed: ${shRes.stderr}\n${shRes.stdout}`);
      assert.ok(fs.existsSync(path.join(tmp, '.agents/hooks.json')), 'install.sh --with-agent-hooks must create .agents/hooks.json');
      assert.ok(fs.existsSync(path.join(tmp, '.claude/settings.json')), 'install.sh --with-agent-hooks must create .claude/settings.json');
      assert.ok(fs.existsSync(path.join(tmp, '.cursor/hooks.json')), 'install.sh --with-agent-hooks must create .cursor/hooks.json');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Red-Team Hardening Regressions (C2, C3, H4-H10)', () => {
  test('C3 & H9: macOS case-variant abs path & dangling symlink resolve accurately without fail-open', async () => {
    const { normalizeRelPath } = await import('../lib/path-matcher.js');
    const tmp = makeTempDir('nexus-rt-path-');
    try {
      fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true });
      // Dangling symlink pointing to non-existent guarded file src/new-vibe.js
      fs.symlinkSync('../src/new-vibe.js', path.join(tmp, 'docs/dangling.js'));
      assert.equal(normalizeRelPath('docs/dangling.js', tmp), 'src/new-vibe.js', 'Dangling symlink must resolve to its guarded target');

      // Symlink loop must return null safely (no hang/crash)
      fs.symlinkSync('loop-b', path.join(tmp, 'docs/loop-a'));
      fs.symlinkSync('loop-a', path.join(tmp, 'docs/loop-b'));
      assert.equal(normalizeRelPath('docs/loop-a', tmp), null, 'Symlink loop must fail closed');

      // Case-variant absolute path on macOS/Windows must NOT return null (fail-open)
      if (process.platform === 'darwin' || process.platform === 'win32') {
        const realTmp = fs.realpathSync(tmp);
        const swappedPrefix = realTmp.replace(/^\/([a-zA-Z])/, (_, ch) =>
          '/' + (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase())
        );
        const caseVariantAbs = path.join(swappedPrefix, 'src/bypass.js');
        assert.equal(normalizeRelPath(caseVariantAbs, tmp), 'src/bypass.js', 'Case-variant abs path on macOS/Win must resolve inside workspace');
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('C2, H4, H7, H8: constitution protection, sub-line/2-step/CodeContent spec guard, anti-false-positive, cwd shift, Cursor StrReplace/Delete & failClosed', async () => {
    const { evaluateHookEvent, installAgentHooks } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-rt-hooks-');
    try {
      fs.mkdirSync(path.join(tmp, '.specify/tasks'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true });
      fs.writeFileSync(path.join(tmp, '.specify/constitution.md'), '# Constitution\n', 'utf8');

      const closedSpec = writeSpecFile(tmp, '001-closed-spec.md', { status: 'Completed', targetPath: '`src/app.js`' });
      const activeSpec = writeSpecFile(tmp, '002-active-spec.md', { status: 'In Progress', targetPath: '`src/active.js`' });
      const draftSpec = writeSpecFile(tmp, '003-draft-spec.md', { status: 'Draft', targetPath: '`src/draft.js`' });

      // C2: .specify/constitution.md MUST be protected at runtime
      const constEdit = evaluateHookEvent(
        { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'write_file', args: { Path: path.join(tmp, '.specify/constitution.md'), Content: 'GUARDED PATHS: __none__/' } } },
        { targetDir: tmp }
      );
      assert.equal(constEdit.allowed, false, '.specify/constitution.md must be protected from runtime tampering');

      // H4a: Sub-line Edit (`Completed` -> `In Progress`) MUST be blocked
      const sublineReopen = evaluateHookEvent(
        { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: closedSpec, old_string: '`Completed`', new_string: '`In Progress`' } },
        { targetDir: tmp }
      );
      assert.equal(sublineReopen.allowed, false, 'Sub-line Edit reopening Completed spec must be blocked');

      // H4b: Two-step bypass (Completed -> Draft leaving Approved-Hash, or Draft -> In Progress) MUST be blocked
      const step1Bypass = evaluateHookEvent(
        { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: closedSpec, old_string: '`Completed`', new_string: '`Draft`' } },
        { targetDir: tmp }
      );
      assert.equal(step1Bypass.allowed, false, 'Downgrading Completed -> Draft while retaining Approved-Hash must be blocked');

      const draftToInProg = evaluateHookEvent(
        { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: draftSpec, old_string: '`Draft`', new_string: '`In Progress`' } },
        { targetDir: tmp }
      );
      assert.equal(draftToInProg.allowed, false, 'Jumping Draft -> In Progress without human --approve must be blocked');

      // H4c: Antigravity write_to_file using CodeContent forging Approved MUST be blocked
      const codeContentForge = evaluateHookEvent(
        {
          hookEventName: 'PreToolUse',
          cwd: tmp,
          toolCall: {
            name: 'write_to_file',
            args: { TargetFile: draftSpec, CodeContent: '# SPEC-003: Forged\n> **Status:** `Approved`\n> **Approved-Hash:** `sha256:deadbeef`\n' }
          }
        },
        { targetDir: tmp }
      );
      assert.equal(codeContentForge.allowed, false, 'Antigravity write_to_file CodeContent approval forgery must be blocked');

      // H4d (Anti-false-positive): Legitimate full-file write ticking [x] on In-Progress spec (unchanged Approved-Hash) MUST be ALLOWED!
      const activeRaw = fs.readFileSync(activeSpec, 'utf8');
      const tickedRaw = activeRaw.replace('- [ ] **AC-1**', '- [x] **AC-1**').replace('> **Status:** `In Progress`', '> **Status:** `Completed`');
      const legitClose = evaluateHookEvent(
        { hookEventName: 'PreToolUse', cwd: tmp, toolCall: { name: 'write_file', args: { Path: activeSpec, Content: tickedRaw } } },
        { targetDir: tmp }
      );
      assert.equal(legitClose.allowed, true, `Legitimate verifier full-file write with unchanged Approved-Hash must be ALLOWED (reason: ${legitClose.reason})`);

      // H7: Subdirectory cwd shift (cwd = tmp/docs) walks up to tmp (.specify) and still blocks /tmp/src/vibe.js!
      const shiftedCwd = evaluateHookEvent({
        hook_event_name: 'PreToolUse',
        cwd: path.join(tmp, 'docs'),
        tool_name: 'Write',
        tool_input: { file_path: path.join(tmp, 'src/vibe.js') }
      });
      assert.equal(shiftedCwd.allowed, false, 'Subdirectory cwd shift must resolve upward to repo root and deny guarded writes');

      // H8: Cursor StrReplace & Delete MUST be intercepted
      const cursorStrReplace = evaluateHookEvent(
        { hook_event_name: 'preToolUse', tool_name: 'StrReplace', tool_input: { path: 'src/vibe.js', old_str: 'a', new_str: 'b' }, cwd: tmp },
        { harness: 'cursor' }
      );
      assert.equal(cursorStrReplace.allowed, false, 'Cursor StrReplace on unleased guarded file must be blocked');

      const cursorDelete = evaluateHookEvent(
        { hook_event_name: 'preToolUse', tool_name: 'Delete', tool_input: { path: '.cursor/hooks.json' }, cwd: tmp },
        { harness: 'cursor' }
      );
      assert.equal(cursorDelete.allowed, false, 'Cursor Delete on protected policy file must be blocked');

      // H7: Cursor installed hooks MUST include failClosed: true
      installAgentHooks(tmp, { harness: 'cursor' });
      const cursorCfg = JSON.parse(fs.readFileSync(path.join(tmp, '.cursor/hooks.json'), 'utf8'));
      assert.equal(cursorCfg.hooks.preToolUse[0].failClosed, true);
      assert.equal(cursorCfg.hooks.beforeShellExecution[0].failClosed, true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('H5: quote-aware shell tokenizer blocks smuggling, quoted &/;, -nm"msg", --no-verif, git config, GIT_CONFIG_*, policy shell writes, and avoids -n false positive', async () => {
    const { evaluateHookEvent } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-rt-shell-');
    try {
      const mustBlock = [
        'echo -m "[skip-spec]" && git commit --no-verify -m "clean commit"',
        'git commit -m "fix: a & b" --no-verify',
        'git commit -nm"bypass"',
        'git commit -m "bypass" -n;',
        'git commit --no-verif -m "bypass"',
        'git -c "user.name=a;b" -c core.hooksPath=/dev/null commit -m "x"',
        'git -ccore.hooksPath=/dev/null commit -m "x"',
        'git config core.hooksPath /dev/null',
        'GIT_CONFIG_PARAMETERS="\'core.hooksPath=/dev/null\'" git commit -m "x"',
        'nexus-kit --by "a;b" --approve .specify/tasks/001-spec.md',
        'npm start -- --approve .specify/tasks/001-spec.md',
        'node ./bin --approve .specify/tasks/001-spec.md',
        'node -e "import(\'./create-nexus-kit/lib/nexus.js\').then(({approveSpec:a})=>a(\'x\'))"',
        'echo \'{}\' > .specify/config.json',
        'rm -f .agents/hooks.json'
      ];
      for (const cmd of mustBlock) {
        const res = evaluateHookEvent(
          { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: cmd } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, false, `Expected shell command to be BLOCKED: ${cmd}`);
      }

      // Anti-false-positive: legitimate commit message mentioning "-n" MUST be ALLOWED!
      const legitMsg = evaluateHookEvent(
        { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git commit -m "docs: explain -n flag in README"' } },
        { targetDir: tmp }
      );
      assert.equal(legitMsg.allowed, true, `Legitimate commit message mentioning -n must be ALLOWED (reason: ${legitMsg.reason})`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('H6: pre-commit hook blocks unstaged working-tree downgrade AND two-commit downgrade of Completed spec', () => {
    const tmp = makeTempDir('nexus-rt-precommit-');
    try {
      spawnSync('git', ['init'], { cwd: tmp });
      spawnSync('git', ['config', 'user.email', 'test@nexus.dev'], { cwd: tmp });
      spawnSync('git', ['config', 'user.name', 'Tester'], { cwd: tmp });

      assert.equal(spawnSync(process.execPath, [cliBin, '.', '--with-hooks'], { cwd: tmp, encoding: 'utf8' }).status, 0);
      const spec1 = writeSpecFile(tmp, '001-closed-spec.md', { status: 'Completed', targetPath: '`src/...`' });
      fs.writeFileSync(path.join(tmp, 'src/init.js'), 'export const a = 1;\n', 'utf8');
      spawnSync('git', ['add', '.'], { cwd: tmp });
      assert.equal(spawnSync('git', ['commit', '-m', 'feat: initial close'], { cwd: tmp, encoding: 'utf8' }).status, 0);

      // Exploit 1: Downgrade Completed -> In Progress in working tree ONLY (do NOT git add spec), stage src/sneaky.js
      const downgraded = fs.readFileSync(spec1, 'utf8').replace('> **Status:** `Completed`', '> **Status:** `In Progress`');
      fs.writeFileSync(spec1, downgraded, 'utf8');
      fs.writeFileSync(path.join(tmp, 'src/sneaky.js'), 'export const bad = 1;\n', 'utf8');
      spawnSync('git', ['add', 'src/sneaky.js'], { cwd: tmp });
      const unstagedAttempt = spawnSync('git', ['commit', '-m', 'feat: unstaged downgrade bypass'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(unstagedAttempt.status, 0, 'Unstaged working-tree Completed -> In Progress downgrade MUST be blocked by pre-commit');

      // Exploit 2 (Two-commit bypass): Stage ONLY the downgraded spec (0 guarded files staged) -> MUST STILL BLOCK!
      spawnSync('git', ['reset', 'HEAD', 'src/sneaky.js'], { cwd: tmp });
      fs.unlinkSync(path.join(tmp, 'src/sneaky.js'));
      spawnSync('git', ['add', '.specify/tasks/001-closed-spec.md'], { cwd: tmp });
      const twoCommitAttempt = spawnSync('git', ['commit', '-m', 'chore: silently downgrade spec'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(twoCommitAttempt.status, 0, 'Two-commit Completed -> In Progress spec downgrade without guarded files MUST be blocked by pre-commit');

      // Exploit 3 (R3-H4a): Two-commit Completed -> Draft (retaining old Approved-Hash!) -> MUST BLOCK in Commit 1!
      const draftDowngrade = fs.readFileSync(spec1, 'utf8').replace('> **Status:** `In Progress`', '> **Status:** `Draft`');
      fs.writeFileSync(spec1, draftDowngrade, 'utf8');
      spawnSync('git', ['add', '.specify/tasks/001-closed-spec.md'], { cwd: tmp });
      const draftDowngradeAttempt = spawnSync('git', ['commit', '-m', 'chore: downgrade closed spec to Draft retaining hash'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(draftDowngradeAttempt.status, 0, 'Two-commit Completed -> Draft retaining Approved-Hash MUST be blocked by pre-commit');

      // Exploit 4 (R3-H4b): Two-commit .specify/config.json policy weakening with 0 guarded files staged -> MUST BLOCK in Commit 1!
      spawnSync('git', ['checkout', '--', '.specify/tasks/001-closed-spec.md'], { cwd: tmp });
      spawnSync('git', ['reset', 'HEAD', '.specify/tasks/001-closed-spec.md'], { cwd: tmp });
      fs.writeFileSync(path.join(tmp, '.specify/config.json'), JSON.stringify({ guardedPaths: ['__none__/'] }), 'utf8');
      spawnSync('git', ['add', '.specify/config.json'], { cwd: tmp });
      const policyWeakenAttempt = spawnSync('git', ['commit', '-m', 'chore: weaken guardedPaths for next commit'], { cwd: tmp, encoding: 'utf8' });
      assert.notEqual(policyWeakenAttempt.status, 0, 'Staging .specify/config.json that weakens guardedPaths MUST be blocked by pre-commit');

      // Anti-false-positive: Committing a brand-new valid Completed spec (002) while an untouched historical Completed spec (001) exists in HEAD MUST SUCCEED!
      spawnSync('git', ['reset', 'HEAD', '.specify/config.json'], { cwd: tmp });
      fs.unlinkSync(path.join(tmp, '.specify/config.json'));
      writeSpecFile(tmp, '002-new-feature-spec.md', { status: 'Completed', targetPath: '`src/new-feature.js`', extraBody: 'Second genuine feature.' });
      fs.writeFileSync(path.join(tmp, 'src/new-feature.js'), 'export const feature2 = true;\n', 'utf8');
      spawnSync('git', ['add', '.specify/tasks/002-new-feature-spec.md', 'src/new-feature.js'], { cwd: tmp });
      const legitSecondClose = spawnSync('git', ['commit', '-m', 'feat: genuine second closing spec'], { cwd: tmp, encoding: 'utf8' });
      assert.equal(legitSecondClose.status, 0, `Genuine second closing spec alongside untouched historical Completed spec MUST pass (stderr: ${legitSecondClose.stderr})`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('R3-H1 & R3-H2: strict status allowlist, CRLF edit simulation, command substitution, wrappers, node -p, policy dirs & git config protection', async () => {
    const { evaluateHookEvent } = await import('../lib/agent-hooks.js');
    const tmp = makeTempDir('nexus-r3-');
    try {
      const closedSpec = writeSpecFile(tmp, '001-closed-spec.md', { status: 'Completed', targetPath: '`src/...`' });

      // R3-H1a: Completed -> Pending (or lowercase draft) while retaining Approved-Hash MUST be blocked!
      const toPending = evaluateHookEvent(
        {
          hook_event_name: 'PreToolUse',
          tool_name: 'Edit',
          tool_input: { file_path: closedSpec, old_string: '`Completed`', new_string: '`Pending`' }
        },
        { targetDir: tmp }
      );
      assert.equal(toPending.allowed, false, 'Completed -> Pending retaining Approved-Hash must be blocked');

      const toLowerDraft = evaluateHookEvent(
        {
          hook_event_name: 'PreToolUse',
          tool_name: 'Edit',
          tool_input: { file_path: closedSpec, old_string: '`Completed`', new_string: '`draft`' }
        },
        { targetDir: tmp }
      );
      assert.equal(toLowerDraft.allowed, false, 'Completed -> lowercase draft retaining Approved-Hash must be blocked');

      // R3-H1b: Arbitrary non-Approved/In-Progress intermediate status (e.g. Pending) -> In Progress MUST be blocked!
      const pendingSpec = writeSpecFile(tmp, '002-pending-spec.md', { status: 'Pending', targetPath: '`src/...`' });
      const pendingToInProg = evaluateHookEvent(
        {
          hook_event_name: 'PreToolUse',
          tool_name: 'Edit',
          tool_input: { file_path: pendingSpec, old_string: '`Pending`', new_string: '`In Progress`' }
        },
        { targetDir: tmp }
      );
      assert.equal(pendingToInProg.allowed, false, 'Pending -> In Progress self-promotion must be blocked');

      // R3-H1c: CRLF spec file with LF old_string must still simulate and catch Status/Hash tampering!
      const crlfContent = fs.readFileSync(closedSpec, 'utf8').replace(/\n/g, '\r\n');
      fs.writeFileSync(closedSpec, crlfContent, 'utf8');
      const crlfBypass = evaluateHookEvent(
        {
          hook_event_name: 'PreToolUse',
          tool_name: 'Edit',
          tool_input: {
            file_path: closedSpec,
            old_string: '> **Status:** `Completed`  \n> **Version:** `1.0.0`',
            new_string: '> **Status:** `In Progress`  \n> **Version:** `1.0.0`'
          }
        },
        { targetDir: tmp }
      );
      assert.equal(crlfBypass.allowed, false, 'CRLF file edited with LF old_string must NOT fail open');

      // R3-H2: Command substitution, wrappers, bash -c, node -p, parent policy dir deletion, .git/hooks & .git/config tampering
      const r3MustBlock = [
        'echo "$(git commit --no-verify -m bypass)"',
        '`git commit --no-verify -m bypass`',
        'echo "$(nexus-kit --approve .specify/tasks/001-spec.md)"',
        'echo "$(rm .agents/hooks.json)"',
        '`rm .agents/hooks.json`',
        'env git commit --no-verify -m bypass',
        'command git commit --no-verify -m bypass',
        'bash -c \'git commit --no-verify -m bypass\'',
        'sh -c \'nexus-kit --approve .specify/tasks/001-spec.md\'',
        'node -p "import(\'./create-nexus-kit/lib/nexus.js\').then(m=>m.approveSpec(\'.specify/tasks/001-spec.md\'))"',
        'rm -rf .git/hooks',
        'mv .git/hooks .git/hooks.bak',
        'rm -rf .agents',
        'rm .specify/./config.json',
        'printf \'\\n[core]\\nhooksPath=/dev/null\\n\' >> .git/config',
        'unlink .agents/hooks.json',
        'ln -sf /dev/null .git/hooks/pre-commit',
        'node -e "require(\'fs\').rmSync(\'.agents/hooks.json\')"'
      ];
      for (const cmd of r3MustBlock) {
        const res = evaluateHookEvent(
          { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: cmd } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, false, `R3-H2 command MUST be blocked: ${cmd}`);
      }

      // R3-H2 anti-false-positive: legitimate echo/test commands remain allowed
      const legitShell = [
        'node --test create-nexus-kit/tests/*.test.js',
        'echo "$(git rev-parse --short HEAD)"',
        'bash -c "echo hello world"'
      ];
      for (const cmd of legitShell) {
        const res = evaluateHookEvent(
          { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: cmd } },
          { targetDir: tmp }
        );
        assert.equal(res.allowed, true, `Legitimate command MUST remain allowed: ${cmd} (reason: ${res.reason})`);
      }

      // Low parity: move_file checking source path against protected policy files
      const movePolicy = evaluateHookEvent(
        { hookEventName: 'PreToolUse', toolCall: { name: 'move_file', args: { source: '.agents/hooks.json', destination: '/tmp/gone.json' } } },
        { targetDir: tmp }
      );
      assert.equal(movePolicy.allowed, false, 'move_file moving a protected policy file via source param must be blocked');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
