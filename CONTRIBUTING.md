# Contributing to nexus-kit

Thank you for contributing to `nexus-kit`.

## Principles

Every contribution must follow the repository's rules in [AGENTS.md](AGENTS.md) and [.specify/constitution.md](.specify/constitution.md):

1. **Specification first**: Changes to code under guarded paths (`create-nexus-kit/lib/`, `create-nexus-kit/bin/`, `src/`) require an approved specification in `.specify/tasks/`.
2. **Standards compliance**:
   - Skills in `.agents/skills/` must follow the Agent Skills format (YAML frontmatter + `## When to use` + `## Workflow`).
   - `.specify/` templates must remain compatible with upstream Spec Kit.
3. **Zero runtime dependencies**: `create-nexus-kit` uses only Node.js `>=18` built-in modules (`node:fs`, `node:path`, `node:crypto`, `node:child_process`). Do not add third-party packages to `create-nexus-kit/package.json`.
4. **Template parity**: Updates to skills, IDE adapters, or hooks must stay synchronized across root files, `create-nexus-kit/lib/templates.js`, `create-nexus-kit/install.sh`, and `dist/agensi/nexus-kit/SKILL.md`.

## Development & Testing

```bash
git clone https://github.com/TranHuuQuyet/nexus-kit.git
cd nexus-kit

# Run the full test suite (Node.js native test runner)
cd create-nexus-kit && npm test

# Validate repository specs, hashes, skills, adapters, and template parity
node create-nexus-kit/bin/index.js --doctor .

# Check Spec Status Board
node create-nexus-kit/bin/index.js board .

# Verify CLI scaffolding in a temporary folder
node create-nexus-kit/bin/index.js /tmp/nexus-test --preset nextjs --with-hooks --with-agent-hooks
node create-nexus-kit/bin/index.js --doctor /tmp/nexus-test
rm -rf /tmp/nexus-test
```

### Adding or Updating Skills

When modifying or adding a skill in `.agents/skills/<skill-name>/SKILL.md`:

1. Include valid YAML frontmatter with matching `name` and `description`.
2. Include both `## When to use` and `## Workflow` sections.
3. Synchronize the corresponding template in `create-nexus-kit/lib/templates.js` and `create-nexus-kit/install.sh`.
4. Run `node create-nexus-kit/bin/index.js --doctor .` and `cd create-nexus-kit && npm test`.

## Pull Request Process

1. Branch from `main`: `git checkout -b feat/<short-description>`.
2. Ensure `cd create-nexus-kit && npm test` and `node create-nexus-kit/bin/index.js --doctor .` pass with zero failures.
3. Open a Pull Request targeting `main`. Both `CI & Quality Gate` (Node 18/20/22) and `Nexus Kit Spec Guard` will run automatically.

## License

By contributing to `nexus-kit`, you agree that your contributions will be licensed under the [MIT License](LICENSE).
