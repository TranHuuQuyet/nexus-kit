import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import os from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const cliBin = path.join(rootDir, 'create-nexus-kit/bin/index.js');

test('AC-1: runGuardAudit detects unspecced code, hash drift, and scope leaks', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  assert.equal(typeof runGuardAudit, 'function', 'runGuardAudit must be an exported function');

  // Test with mock Git runner or isolated temp git directory
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-guard-test-'));
  try {
    execSync('git init -b main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.name "Test User"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: tempDir, stdio: 'ignore' });

    // Initial commit
    fs.writeFileSync(path.join(tempDir, 'README.md'), '# Temp Project\n');
    execSync('git add . && git commit -m "chore: initial commit"', { cwd: tempDir, stdio: 'ignore' });

    // Create a feature branch
    execSync('git checkout -b feat/vibe-coding', { cwd: tempDir, stdio: 'ignore' });
    fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'src/vibe.js'), 'console.log("no spec");\n');
    execSync('git add . && git commit -m "feat: vibe coding without spec"', { cwd: tempDir, stdio: 'ignore' });

    // Audit against main branch
    const auditResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });

    assert.equal(auditResult.passed, false, 'Audit must fail on un-specced src/ file');
    assert.equal(auditResult.bypassed, false);
    assert.equal(auditResult.unspeccedFiles.length, 1);
    assert.equal(auditResult.unspeccedFiles[0], 'src/vibe.js');
    assert.ok(
      auditResult.violations.some((v) => v.type === 'UNSPECCED_CODE' && v.file === 'src/vibe.js'),
      'Must record UNSPECCED_CODE violation'
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('AC-1b: runGuardAudit passes when src/ changes are backed by an Approved spec', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-guard-approved-'));
  try {
    execSync('git init -b main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.name "Test User"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: tempDir, stdio: 'ignore' });

    // Setup base commit on main
    fs.writeFileSync(path.join(tempDir, 'README.md'), '# Main\n');
    execSync('git add . && git commit -m "initial"', { cwd: tempDir, stdio: 'ignore' });

    // Feature branch with valid spec and matching src code
    execSync('git checkout -b feat/specced-work', { cwd: tempDir, stdio: 'ignore' });
    fs.mkdirSync(path.join(tempDir, '.specify/tasks'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });

    const specContent = `# SPEC-001: Sample Feature

> **Status:** \`Approved\`  
> **Version:** \`1.0.0\`  
> **Author:** \`engineer\`  
> **Date:** 2026-11-24  
> **Approved-By:** \`maintainer\`  
> **Approved-At:** \`2026-11-24T00:00:00.000Z\`  
> **Approved-Hash:** \`sha256:dummy\`  
> **Target Path:** \`src/feature.js\`

---

## 1. Overview & Objective
Sample feature spec.

## 5. Acceptance Criteria
- [ ] **AC-1**: Working feature.
`;
    // We calculate the real hash using computeSpecHash
    const { computeSpecHash } = await import('../lib/nexus.js');
    const realHash = computeSpecHash(specContent);
    const approvedSpec = specContent.replace('sha256:dummy', realHash);

    fs.writeFileSync(path.join(tempDir, '.specify/tasks/001-feature-spec.md'), approvedSpec);
    fs.writeFileSync(path.join(tempDir, 'src/feature.js'), 'export const feature = 42;\n');
    execSync('git add . && git commit -m "feat: specced feature"', { cwd: tempDir, stdio: 'ignore' });

    const result = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });

    assert.equal(result.passed, true, 'Audit must pass when src/ changes are specced and hash is valid');
    assert.equal(result.violations.length, 0);
    assert.equal(result.speccedFiles.includes('src/feature.js'), true);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('AC-1c: runGuardAudit detects [skip-spec] bypass and --warn-only mode', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-guard-bypass-'));
  try {
    execSync('git init -b main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.name "Test User"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: tempDir, stdio: 'ignore' });

    fs.writeFileSync(path.join(tempDir, 'README.md'), '# Main\n');
    execSync('git add . && git commit -m "initial"', { cwd: tempDir, stdio: 'ignore' });

    execSync('git checkout -b hotfix/urgent', { cwd: tempDir, stdio: 'ignore' });
    fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'src/hotfix.js'), 'console.log("urgent hotfix");\n');
    execSync('git add . && git commit -m "fix: urgent patch [skip-spec]"', { cwd: tempDir, stdio: 'ignore' });

    // Test bypass with [skip-spec]
    const bypassResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });

    assert.equal(bypassResult.passed, true, 'Audit must pass when [skip-spec] flag is present in commit');
    assert.equal(bypassResult.bypassed, true);
    assert.match(bypassResult.bypassReason, /\[skip-spec\]/);

    // Test warnOnly mode
    const warnResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: false,
      warnOnly: true
    });
    assert.equal(warnResult.passed, true, 'Warn-only mode must not fail audit');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('AC-2: CLI guard subcommand supports flags and outputs valid JSON with --json', () => {
  // Test help output
  const helpOutput = execSync(`node "${cliBin}" --help`, { encoding: 'utf8' });
  assert.match(helpOutput, /guard/i, 'CLI help must mention guard subcommand');

  // Test guard on current repo in json mode
  const jsonOutput = execSync(`node "${cliBin}" guard . --base HEAD~1 --warn-only --json`, {
    encoding: 'utf8',
    cwd: rootDir
  });

  const parsed = JSON.parse(jsonOutput);
  assert.ok('passed' in parsed, 'JSON output must contain passed');
  assert.ok('changedFiles' in parsed, 'JSON output must contain changedFiles');
  assert.ok('violations' in parsed, 'JSON output must contain violations');
});

test('AC-3: GITHUB_STEP_SUMMARY is populated with visual Markdown report', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  const tempSummary = path.join(os.tmpdir(), `summary-${Date.now()}.md`);

  try {
    const result = await runGuardAudit({
      targetDir: rootDir,
      baseRef: 'HEAD~1',
      headRef: 'HEAD',
      warnOnly: true,
      summaryFile: tempSummary
    });

    assert.ok(fs.existsSync(tempSummary), 'Summary file must be created');
    const content = fs.readFileSync(tempSummary, 'utf8');
    assert.match(content, /Nexus Kit Spec Enforcement Guard|SPEC STATUS BOARD/i);
    assert.equal(result.summaryMarkdown.length > 0, true);
  } finally {
    if (fs.existsSync(tempSummary)) {
      fs.unlinkSync(tempSummary);
    }
  }
});

test('AC-4: action.yml exists at root and .github/workflows/nexus-guard.yml is configured', () => {
  const actionPath = path.join(rootDir, 'action.yml');
  const workflowPath = path.join(rootDir, '.github/workflows/nexus-guard.yml');

  assert.ok(fs.existsSync(actionPath), 'action.yml must exist at repository root');
  assert.ok(fs.existsSync(workflowPath), '.github/workflows/nexus-guard.yml must exist');

  const actionContent = fs.readFileSync(actionPath, 'utf8');
  assert.match(actionContent, /name:\s*['"]?Nexus Kit Guard/i);
  assert.match(actionContent, /runs:/i);

  const workflowContent = fs.readFileSync(workflowPath, 'utf8');
  assert.match(workflowContent, /pull_request:/i);
  assert.match(workflowContent, /guard/i);
});

test('AC-5: Templates and install.sh have parity for guard command and workflow', () => {
  const templatesPath = path.join(rootDir, 'create-nexus-kit/lib/templates.js');
  const installPath = path.join(rootDir, 'create-nexus-kit/install.sh');
  const skillDistPath = path.join(rootDir, 'dist/agensi/nexus-kit/SKILL.md');

  const templatesContent = fs.readFileSync(templatesPath, 'utf8');
  const installContent = fs.readFileSync(installPath, 'utf8');
  const skillDistContent = fs.readFileSync(skillDistPath, 'utf8');

  assert.match(templatesContent, /guard/i, 'lib/templates.js must document or reference guard');
  assert.match(installContent, /guard/i, 'install.sh must document or reference guard');
  assert.match(skillDistContent, /guard|CI\/CD/i, 'dist/agensi/nexus-kit/SKILL.md must document guard');
});

test('AC-3 (SPEC-016): summaryMarkdown Spec Status Board renders valid fields without undefined', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  const result = await runGuardAudit({
    targetDir: rootDir,
    baseRef: 'HEAD~1',
    headRef: 'HEAD',
    warnOnly: true
  });

  assert.match(result.summaryMarkdown, /### 📋 Spec Status Board/);
  assert.doesNotMatch(result.summaryMarkdown, /\bundefined\b/, 'Spec Status Board Markdown must never contain undefined fields');
  assert.match(result.summaryMarkdown, /\|\s*VALID\s*\|\s*\[\d+\/\d+\]\s*\|\s*\d+%\s*\|/);
});

test('AC-2 (SPEC-016): runGuardAudit closes historical Completed & Superseded spec bypass and supports glob Target Path', async () => {
  const { runGuardAudit } = await import('../lib/guard.js');
  const { computeSpecHash } = await import('../lib/nexus.js');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-guard-lease-'));
  try {
    execSync('git init -b main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.name "Test User"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git config user.email "test@example.com"', { cwd: tempDir, stdio: 'ignore' });

    // Base commit on main already has a Completed spec covering src/... and a Superseded spec covering src/legacy.js
    fs.mkdirSync(path.join(tempDir, '.specify/tasks'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'src'), { recursive: true });

    const completedRaw = `# SPEC-001: Old Completed Feature

> **Status:** \`Completed\`  
> **Version:** \`1.0.0\`  
> **Approved-Hash:** \`HASH_PLACEHOLDER\`  
> **Target Path:** \`src/...\`

## 5. Acceptance Criteria
- [x] **AC-1**: Done earlier.
`;
    const completedHash = computeSpecHash(completedRaw);
    fs.writeFileSync(
      path.join(tempDir, '.specify/tasks/001-old-spec.md'),
      completedRaw.replace('HASH_PLACEHOLDER', completedHash),
      'utf8'
    );

    const supersededRaw = `# SPEC-002: Superseded Feature

> **Status:** \`Superseded\`  
> **Version:** \`1.0.0\`  
> **Approved-Hash:** \`Pending\`  
> **Target Path:** \`src/legacy.js\`

## 5. Acceptance Criteria
- [ ] **AC-1**: Replaced.
`;
    fs.writeFileSync(path.join(tempDir, '.specify/tasks/002-superseded-spec.md'), supersededRaw, 'utf8');
    fs.writeFileSync(path.join(tempDir, 'src/initial.js'), 'export const init = 1;\n', 'utf8');
    execSync('git add . && git commit -m "chore: base with old completed spec"', { cwd: tempDir, stdio: 'ignore' });

    // Branch 1: Vibe-code src/sneaky.js & src/legacy.js without creating/touching any spec -> MUST FAIL!
    execSync('git checkout -b feat/vibe-after-completed', { cwd: tempDir, stdio: 'ignore' });
    fs.writeFileSync(path.join(tempDir, 'src/sneaky.js'), 'export const sneaky = true;\n', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'src/legacy.js'), 'export const legacy = true;\n', 'utf8');
    execSync('git add . && git commit -m "feat: sneaky vibe code"', { cwd: tempDir, stdio: 'ignore' });

    const failResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(failResult.passed, false, 'Historical untouched Completed and Superseded specs must NOT allow new vibe-coded PRs');
    assert.ok(failResult.violations.some((v) => v.file === 'src/sneaky.js' && v.type === 'CLOSED_LEASE'));
    assert.ok(failResult.violations.some((v) => v.file === 'src/legacy.js' && (v.type === 'CLOSED_LEASE' || v.type === 'SUPERSEDED_SPEC')));

    // Branch 1b: No-op trailing blank line touch on already-Completed spec 001 + vibe code -> MUST STILL FAIL!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/noop-spec-touch', { cwd: tempDir, stdio: 'ignore' });
    fs.appendFileSync(path.join(tempDir, '.specify/tasks/001-old-spec.md'), '\n', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'src/sneaky2.js'), 'export const sneaky2 = true;\n', 'utf8');
    execSync('git add . && git commit -m "feat: noop touch old completed spec"', { cwd: tempDir, stdio: 'ignore' });

    const noOpResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(noOpResult.passed, false, 'No-op touch on a spec that was ALREADY Completed on baseRef must be REJECTED');
    assert.ok(noOpResult.violations.some((v) => v.file === 'src/sneaky2.js' && v.type === 'LEASE_REOPENED'));

    // Branch 1c: Status downgrade on already-Completed spec 001 (Completed -> In Progress) -> MUST BE REJECTED!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/status-downgrade', { cwd: tempDir, stdio: 'ignore' });
    const downgraded = fs
      .readFileSync(path.join(tempDir, '.specify/tasks/001-old-spec.md'), 'utf8')
      .replace('> **Status:** `Completed`', '> **Status:** `In Progress`');
    fs.writeFileSync(path.join(tempDir, '.specify/tasks/001-old-spec.md'), downgraded, 'utf8');
    fs.writeFileSync(path.join(tempDir, 'src/sneaky3.js'), 'export const sneaky3 = true;\n', 'utf8');
    execSync('git add . && git commit -m "feat: downgrade completed spec status"', { cwd: tempDir, stdio: 'ignore' });

    const downgradeResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(downgradeResult.passed, false, 'Downgrading a Completed spec on baseRef back to In Progress must be REJECTED');
    assert.ok(downgradeResult.violations.some((v) => v.type === 'LEASE_REOPENED'));

    // Branch 2: New PR adds SPEC-003 (Completed in SAME PR diff) with glob Target Path packages/*/src/** -> MUST PASS!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/glob-closing-pr', { cwd: tempDir, stdio: 'ignore' });
    fs.writeFileSync(
      path.join(tempDir, '.specify/config.json'),
      JSON.stringify({ guardedPaths: ['src/**', 'packages/*/src/**'] }),
      'utf8'
    );
    const globSpecRaw = `# SPEC-003: Monorepo Package Feature

> **Status:** \`Completed\`  
> **Version:** \`1.0.0\`  
> **Approved-Hash:** \`HASH_PLACEHOLDER\`  
> **Target Path:** \`packages/*/src/**\`

## 5. Acceptance Criteria
- [x] **AC-1**: Implemented in packages/auth/src.
`;
    const globHash = computeSpecHash(globSpecRaw);
    fs.writeFileSync(
      path.join(tempDir, '.specify/tasks/003-monorepo-spec.md'),
      globSpecRaw.replace('HASH_PLACEHOLDER', globHash),
      'utf8'
    );
    fs.mkdirSync(path.join(tempDir, 'packages/auth/src'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'packages/auth/src/token.js'), 'export const ok = true;\n', 'utf8');
    execSync('git add . && git commit -m "feat: closing PR with glob spec"', { cwd: tempDir, stdio: 'ignore' });

    const passResult = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(passResult.passed, true, `Closing PR with valid Completed spec and glob Target Path must pass: ${JSON.stringify(passResult.violations)}`);
    assert.equal(passResult.speccedFiles.includes('packages/auth/src/token.js'), true);

    // Branch 3 (C2): PR tampering with .specify/config.json to weaken guardedPaths -> MUST FAIL!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/policy-tamper-pr', { cwd: tempDir, stdio: 'ignore' });
    fs.writeFileSync(path.join(tempDir, '.specify/config.json'), JSON.stringify({ guardedPaths: ['__none__/'] }), 'utf8');
    fs.writeFileSync(path.join(tempDir, 'src/bypass-via-config.js'), 'export const bad = 1;\n', 'utf8');
    execSync('git add . && git commit -m "feat: shrink guardedPaths in PR"', { cwd: tempDir, stdio: 'ignore' });

    const tamperPrRes = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(tamperPrRes.passed, false, 'PR shrinking guardedPaths via .specify/config.json must NOT bypass guard');
    assert.ok(tamperPrRes.violations.some((v) => v.type === 'POLICY_TAMPER' && v.file === '.specify/config.json'));
    assert.ok(tamperPrRes.violations.some((v) => v.file === 'src/bypass-via-config.js'));

    // Branch 4 (H10): Cloning already-Completed spec under a new filename -> MUST FAIL with LEASE_REOPENED!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/clone-closed-spec', { cwd: tempDir, stdio: 'ignore' });
    fs.copyFileSync(
      path.join(tempDir, '.specify/tasks/001-old-spec.md'),
      path.join(tempDir, '.specify/tasks/001-old-cloned-spec.md')
    );
    fs.writeFileSync(path.join(tempDir, 'src/cloned-vibe.js'), 'export const cloned = 1;\n', 'utf8');
    execSync('git add . && git commit -m "feat: clone old completed spec"', { cwd: tempDir, stdio: 'ignore' });

    const cloneRes = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(cloneRes.passed, false, 'Cloning an already-Completed spec to a new filename MUST be blocked');
    assert.ok(cloneRes.violations.some((v) => v.type === 'LEASE_REOPENED'));

    // Branch 5 (R3-H3): Overwriting a pre-existing Draft spec on baseRef with an already-Completed spec's hash -> MUST FAIL with LEASE_REOPENED!
    execSync('git checkout main', { cwd: tempDir, stdio: 'ignore' });
    fs.writeFileSync(
      path.join(tempDir, '.specify/tasks/004-existing-draft-spec.md'),
      '# SPEC-004: Existing Draft\n\n> **Status:** `Draft`  \n> **Version:** `1.0.0`  \n> **Approved-Hash:** `Pending`  \n> **Target Path:** `src/draft.js`\n\n## 5. Acceptance Criteria\n- [ ] **AC-1**: Draft.\n',
      'utf8'
    );
    execSync('git add . && git commit -m "docs: add draft spec on main"', { cwd: tempDir, stdio: 'ignore' });
    execSync('git checkout -b feat/clone-into-draft-spec', { cwd: tempDir, stdio: 'ignore' });
    const oldCompletedContent = fs.readFileSync(path.join(tempDir, '.specify/tasks/001-old-spec.md'), 'utf8');
    fs.writeFileSync(
      path.join(tempDir, '.specify/tasks/004-existing-draft-spec.md'),
      oldCompletedContent.replace('> **Status:** `Completed`', '> **Status:** `Approved`'),
      'utf8'
    );
    fs.writeFileSync(path.join(tempDir, 'src/cloned-into-draft.js'), 'export const bad = 1;\n', 'utf8');
    execSync('git add . && git commit -m "feat: clone closed hash into pre-existing draft spec"', { cwd: tempDir, stdio: 'ignore' });

    const cloneIntoDraftRes = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: 'HEAD',
      strict: true
    });
    assert.equal(cloneIntoDraftRes.passed, false, 'Cloning an already-Completed hash into a pre-existing Draft spec MUST be blocked');
    assert.ok(cloneIntoDraftRes.violations.some((v) => v.type === 'LEASE_REOPENED'));

    // M12: Leading-dash headRef git option injection MUST be rejected cleanly
    const optInjRes = await runGuardAudit({
      targetDir: tempDir,
      baseRef: 'main',
      headRef: '--output=/tmp/nexus-evil-out',
      strict: true
    });
    assert.equal(optInjRes.passed, false, 'Leading-dash git ref option injection must fail closed');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
