# Nexus Kit CLI & Multi-IDE Companion

`nexus-kit` works standalone via `.agents/skills/` and ships a zero-dependency Node.js (`>=18`) CLI (`create-nexus-kit`) for cryptographic spec approval, Active Spec Leases, runtime agent hooks, MCP tools, and CI PR enforcement.

- **GitHub Repository:** https://github.com/TranHuuQuyet/nexus-kit (MIT License)
- **npm Package:** https://www.npmjs.com/package/create-nexus-kit

## Scaffolding & Hook Setup

```bash
# Add Nexus Kit safely to an existing project (skips existing files by default)
npx create-nexus-kit@latest . --with-hooks --with-agent-hooks

# Initialize a new project with a tech stack preset
npx create-nexus-kit@latest my-app --preset nextjs --with-hooks --with-agent-hooks

# Install Git pre-commit hard gate and Cross-IDE runtime hooks separately
npx create-nexus-kit@latest init-hooks
npx create-nexus-kit@latest init-agent-hooks
```

## Spec Lifecycle, Board, Guard & MCP

```bash
# Approve a specification and stamp its canonical SHA-256 hash (human only)
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md

# Verify a specification is approved and has not drifted before coding
npx create-nexus-kit@latest --verify-spec .specify/tasks/001-feature-spec.md

# Print the Spec Status Board (--json supported)
npx create-nexus-kit@latest board

# Run full repository integrity diagnostics
npx create-nexus-kit@latest --doctor

# Run CI/CD Pull Request spec enforcement gate
npx create-nexus-kit@latest guard --base origin/main --strict

# Start native MCP server over stdio
npx create-nexus-kit@latest mcp
```

*(Install globally with `npm install -g create-nexus-kit` to use the short `nexus-kit` command.)*
