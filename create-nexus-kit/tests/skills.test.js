import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');

function normLF(str) {
  return String(str).replace(/\r\n/g, '\n');
}

function extractInstallHeredoc(installShContent, relPath) {
  const escaped = relPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`safe_write\\s+"${escaped}"\\s+<<\\s+'EOF'\\r?\\n([\\s\\S]*?)\\r?\\nEOF(?:\\r?\\n|$)`);
  const match = installShContent.match(re);
  assert.ok(match, `install.sh must contain a single-quoted heredoc for ${relPath}`);
  return normLF(`${match[1]}\n`);
}

test('AC-1: sdd-planner and templates have Socratic Probing and Pre-flight checks', () => {
  const plannerPath = path.join(rootDir, '.agents/skills/sdd-planner/SKILL.md');
  const plannerContent = fs.readFileSync(plannerPath, 'utf8');

  // Verify Socratic probing rules
  assert.match(plannerContent, /Socratic/i, 'Planner must mention Socratic probing');
  assert.match(plannerContent, /\[Option A/i, 'Planner must provide concrete option patterns');
  assert.match(plannerContent, /Pre-flight/i, 'Planner must include pre-flight codebase audit');

  // Verify templates.js parity
  const templatesPath = path.join(rootDir, 'create-nexus-kit/lib/templates.js');
  const templatesContent = fs.readFileSync(templatesPath, 'utf8');
  assert.match(templatesContent, /Socratic/i, 'templates.js must include Socratic probing in plannerSkill');

  // Verify install.sh parity
  const installPath = path.join(rootDir, 'create-nexus-kit/install.sh');
  const installContent = fs.readFileSync(installPath, 'utf8');
  assert.match(installContent, /Socratic/i, 'install.sh must include Socratic probing in embedded planner');
});

test('AC-2: spec-template.md and templates have Non-Functional Requirements (NFRs)', () => {
  const specTemplatePath = path.join(rootDir, '.specify/templates/spec-template.md');
  const specContent = fs.readFileSync(specTemplatePath, 'utf8');

  assert.match(specContent, /Non-Functional Requirements \(NFRs\)/i, 'spec-template.md must include NFR section');
  assert.match(specContent, /Performance Budget/i, 'spec-template.md must include Performance Budget');
  assert.match(specContent, /Security & Privacy/i, 'spec-template.md must include Security & Privacy');
  assert.match(specContent, /Backward Compatibility/i, 'spec-template.md must include Backward Compatibility');

  // Verify templates.js parity
  const templatesPath = path.join(rootDir, 'create-nexus-kit/lib/templates.js');
  const templatesContent = fs.readFileSync(templatesPath, 'utf8');
  assert.match(templatesContent, /Non-Functional Requirements \(NFRs\)/i, 'templates.js must include NFRs in specTemplate');

  // Verify install.sh parity
  const installPath = path.join(rootDir, 'create-nexus-kit/install.sh');
  const installContent = fs.readFileSync(installPath, 'utf8');
  assert.match(installContent, /Non-Functional Requirements \(NFRs\)/i, 'install.sh must include NFRs in embedded specTemplate');
});

test('AC-3: sdd-coder enforces TDD Red-Green-Refactor Loop and Bounded Self-Healing', () => {
  const coderPath = path.join(rootDir, '.agents/skills/sdd-coder/SKILL.md');
  const coderContent = fs.readFileSync(coderPath, 'utf8');

  assert.match(coderContent, /TDD Red-Green-Refactor/i, 'Coder must enforce TDD Red-Green loop');
  assert.match(coderContent, /Red Phase/i, 'Coder must define Red phase (test first)');
  assert.match(coderContent, /Green Phase/i, 'Coder must define Green phase (minimal code)');
  assert.match(coderContent, /Bounded Self-Healing/i, 'Coder must enforce bounded self-healing');
  assert.match(coderContent, /3/i, 'Coder must limit self-healing iterations to 3');

  // Verify templates.js parity
  const templatesPath = path.join(rootDir, 'create-nexus-kit/lib/templates.js');
  const templatesContent = fs.readFileSync(templatesPath, 'utf8');
  assert.match(templatesContent, /TDD Red-Green-Refactor/i, 'templates.js must include TDD in coderSkill');

  // Verify install.sh parity
  const installPath = path.join(rootDir, 'create-nexus-kit/install.sh');
  const installContent = fs.readFileSync(installPath, 'utf8');
  assert.match(installContent, /TDD Red-Green-Refactor/i, 'install.sh must include TDD in embedded coder');
});

test('AC-4: sdd-verifier enforces Anti-Fake Test and Git Diff Scope Leak Checks', () => {
  const verifierPath = path.join(rootDir, '.agents/skills/sdd-verifier/SKILL.md');
  const verifierContent = fs.readFileSync(verifierPath, 'utf8');

  assert.match(verifierContent, /Anti-Fake Test/i, 'Verifier must include anti-fake test audit');
  assert.match(verifierContent, /Scope & Dependency Leak/i, 'Verifier must include scope leak check');

  // Verify templates.js parity
  const templatesPath = path.join(rootDir, 'create-nexus-kit/lib/templates.js');
  const templatesContent = fs.readFileSync(templatesPath, 'utf8');
  assert.match(templatesContent, /Anti-Fake Test/i, 'templates.js must include anti-fake in verifierSkill');

  // Verify install.sh parity
  const installPath = path.join(rootDir, 'create-nexus-kit/install.sh');
  const installContent = fs.readFileSync(installPath, 'utf8');
  assert.match(installContent, /Anti-Fake Test/i, 'install.sh must include anti-fake in embedded verifier');
});

test('AC-5: dist/agensi/nexus-kit/SKILL.md is updated with TDD, NFR and Anti-Fake test audit', () => {
  const distSkillPath = path.join(rootDir, 'dist/agensi/nexus-kit/SKILL.md');
  if (fs.existsSync(distSkillPath)) {
    const distContent = fs.readFileSync(distSkillPath, 'utf8');
    assert.match(distContent, /TDD/i, 'dist SKILL.md must include TDD');
    assert.match(distContent, /Non-Functional Requirements|NFR/i, 'dist SKILL.md must include NFRs');
    assert.match(distContent, /Anti-Fake/i, 'dist SKILL.md must include Anti-Fake test check');
  }
});

test('SPEC-017 AC-1: spec-template.md uses compact contract-first structure, byte-for-byte parity, and MCP createSpecDraft compatibility', async () => {
  const { TEMPLATES } = await import('../lib/templates.js');
  const { createSpecDraft } = await import('../lib/mcp.js');
  const rootTpl = normLF(fs.readFileSync(path.join(rootDir, '.specify/templates/spec-template.md'), 'utf8'));
  const distTpl = normLF(fs.readFileSync(path.join(rootDir, 'dist/agensi/nexus-kit/assets/spec-template.md'), 'utf8'));
  const installSh = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/install.sh'), 'utf8');
  const installTpl = extractInstallHeredoc(installSh, '.specify/templates/spec-template.md');

  assert.match(rootTpl, /Clarified Decisions/i, 'spec-template.md must include Clarified Decisions');
  assert.match(rootTpl, /Public Interface\s*&\s*Deep Module Map/i, 'spec-template.md must include Public Interface & Deep Module Map');
  assert.match(rootTpl, /Scope Boundaries/i);
  assert.match(rootTpl, /Approved-Hash/i);
  assert.match(rootTpl, /Non-Functional Requirements \(NFRs\)/i);
  assert.match(rootTpl, /Performance Budget/i);
  assert.match(rootTpl, /Security & Privacy/i);
  assert.match(rootTpl, /Backward Compatibility/i);
  assert.match(rootTpl, /Acceptance Criteria/i);
  assert.match(rootTpl, /Change Log/i);

  assert.equal(rootTpl, normLF(TEMPLATES.specTemplate), 'templates.js specTemplate must be byte-for-byte identical to root spec-template.md');
  assert.equal(rootTpl, distTpl, 'dist/agensi/nexus-kit/assets/spec-template.md must be byte-for-byte identical to root spec-template.md');
  assert.equal(rootTpl, installTpl, 'install.sh embedded spec-template.md must be byte-for-byte identical to root spec-template.md');

  // Behavioral regression check: MCP createSpecDraft MUST substitute Target Path properly!
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-spec17-mcp-'));
  try {
    const draftRes = createSpecDraft({
      id: '001',
      title: 'Session Store',
      targetPath: 'src/auth/session.ts',
      targetDir: tmpDir
    });
    assert.equal(draftRes.success, true);
    const generated = fs.readFileSync(draftRes.filePath, 'utf8');
    assert.match(generated, /^>\s*\*\*Target Path:\*\*\s*`src\/auth\/session\.ts`/m, 'createSpecDraft must replace Target Path placeholder in spec-template.md');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SPEC-017 AC-2: sdd-planner enforces codebase-first Adaptive Socratic Interview, Deep Modules, explicit Target Path, and exact parity', async () => {
  const { TEMPLATES } = await import('../lib/templates.js');
  const planner = normLF(fs.readFileSync(path.join(rootDir, '.agents/skills/sdd-planner/SKILL.md'), 'utf8'));
  const installSh = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/install.sh'), 'utf8');
  const installPlanner = extractInstallHeredoc(installSh, '.agents/skills/sdd-planner/SKILL.md');

  assert.match(planner, /Adaptive Socratic/i, 'sdd-planner must define Adaptive Socratic probing');
  assert.match(planner, /turn 1/i, 'sdd-planner must block turn-1 spec drafting when requirements are ambiguous');
  assert.match(planner, /single compact confirmation/i, 'sdd-planner must provide single-turn confirmation fast path for concrete requests');
  assert.match(planner, /NEVER ask questions.*codebase/i, 'sdd-planner must prohibit asking questions answerable by reading the codebase');
  assert.match(planner, /Deep Modules?/i, 'sdd-planner must enforce Deep Module design');
  assert.match(planner, /shallow wrapper/i, 'sdd-planner must prohibit shallow wrapper sprawl');
  assert.match(planner, /explicit file paths.*Target Path|Target Path.*explicit file paths/i, 'sdd-planner must prefer explicit file paths in Target Path');
  assert.equal(planner, normLF(TEMPLATES.plannerSkill), 'templates.js plannerSkill must be byte-for-byte identical to root sdd-planner/SKILL.md');
  assert.equal(planner, installPlanner, 'install.sh embedded sdd-planner/SKILL.md must be byte-for-byte identical to root sdd-planner/SKILL.md');
});

test('SPEC-017 AC-3: sdd-coder enforces exact Interface Fidelity, Deep Module internals, Boundary-First Red-Green proof, and exact parity', async () => {
  const { TEMPLATES } = await import('../lib/templates.js');
  const coder = normLF(fs.readFileSync(path.join(rootDir, '.agents/skills/sdd-coder/SKILL.md'), 'utf8'));
  const installSh = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/install.sh'), 'utf8');
  const installCoder = extractInstallHeredoc(installSh, '.agents/skills/sdd-coder/SKILL.md');

  assert.match(coder, /Interface Fidelity/i, 'sdd-coder must enforce Interface Fidelity');
  assert.match(coder, /Deep Modules?/i, 'sdd-coder must enforce Deep Module implementation');
  assert.match(coder, /shallow wrapper/i, 'sdd-coder must prohibit unapproved shallow wrapper/helper sprawl');
  assert.match(coder, /Boundary-First/i, 'sdd-coder must enforce Boundary-First testing');
  assert.match(coder, /real boundaries.*mocking/i, 'sdd-coder must prefer real boundaries over mocking the unit under test');
  assert.match(coder, /exit code 0|exit 0/i, 'sdd-coder must require observed passing execution');
  assert.equal(coder, normLF(TEMPLATES.coderSkill), 'templates.js coderSkill must be byte-for-byte identical to root sdd-coder/SKILL.md');
  assert.equal(coder, installCoder, 'install.sh embedded sdd-coder/SKILL.md must be byte-for-byte identical to root sdd-coder/SKILL.md');
});

test('SPEC-017 AC-4 & AC-5: sdd-verifier and dist SKILL.md enforce Interface-to-Code Parity, Anti-Sprawl Audit, Execution Proof, and exact parity', async () => {
  const { TEMPLATES } = await import('../lib/templates.js');
  const verifier = normLF(fs.readFileSync(path.join(rootDir, '.agents/skills/sdd-verifier/SKILL.md'), 'utf8'));
  const installSh = fs.readFileSync(path.join(rootDir, 'create-nexus-kit/install.sh'), 'utf8');
  const installVerifier = extractInstallHeredoc(installSh, '.agents/skills/sdd-verifier/SKILL.md');
  const distSkill = fs.readFileSync(path.join(rootDir, 'dist/agensi/nexus-kit/SKILL.md'), 'utf8');

  assert.match(verifier, /Interface-to-Code Parity/i, 'sdd-verifier must enforce Interface-to-Code Parity');
  assert.match(verifier, /Deep Module.*Anti-Sprawl|Anti-Sprawl/i, 'sdd-verifier must include Deep Module & Anti-Sprawl audit');
  assert.match(verifier, /types.*constants.*index/i, 'sdd-verifier must exempt legitimate types/constants/index files');
  assert.match(verifier, /god-file/i, 'sdd-verifier must flag god-files mixing unrelated responsibilities');
  assert.match(verifier, /Execution Proof/i, 'sdd-verifier must require Real Execution Proof');
  assert.equal(verifier, normLF(TEMPLATES.verifierSkill), 'templates.js verifierSkill must be byte-for-byte identical to root sdd-verifier/SKILL.md');
  assert.equal(verifier, installVerifier, 'install.sh embedded sdd-verifier/SKILL.md must be byte-for-byte identical to root sdd-verifier/SKILL.md');

  assert.match(distSkill, /Adaptive Socratic/i, 'dist SKILL.md must document Adaptive Socratic Probing');
  assert.match(distSkill, /Deep Modules?/i, 'dist SKILL.md must document Deep Modules');
  assert.match(distSkill, /Interface Fidelity|Interface-to-Code Parity/i, 'dist SKILL.md must document Interface Fidelity / Parity');
  assert.match(distSkill, /Boundary-First|Execution Proof/i, 'dist SKILL.md must document Boundary-First / Execution Proof');
});
