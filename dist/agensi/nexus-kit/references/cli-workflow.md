# Nexus Kit CLI & Multi-IDE Companion

Nexus Kit works standalone out of the box via this skill, and also ships an open-source, zero-dependency CLI (`create-nexus-kit`) for cryptographic spec approval, anti-drift checks, and multi-IDE rule adapters.

- **GitHub Repository:** https://github.com/TranHuuQuyet/nexus-kit (MIT License)
- **NPM Package:** https://www.npmjs.com/package/create-nexus-kit

## Scaffolding & Health Commands

```bash
# Safely add Nexus Kit to an existing project (never overwrites existing files)
npx create-nexus-kit@latest .

# Or initialize a new project
npx create-nexus-kit@latest my-app

# Approve a specification and stamp its canonical SHA-256 hash
npx create-nexus-kit@latest --approve .specify/tasks/001-feature-spec.md

# Verify a specification is approved and has not drifted before coding
npx create-nexus-kit@latest --verify-spec .specify/tasks/001-feature-spec.md

# Run full integrity validator (constitution, hashes, closed-loop skills, IDE adapters)
npx create-nexus-kit@latest --doctor
```

*(Install globally with `npm install -g create-nexus-kit` to use the short `nexus-kit` command.)*
