---
paths:
  - "packages/cli/src/**"
  - "packages/core/src/spec.ts"
  - "packages/core/src/preset.ts"
  - "packages/core/src/layout.ts"
---

# Keep the tin skill in step with the CLI

The skill in `skills/tin/` teaches agents to use the CLI. The CLI also prints it with `tin skill`.

- When you add, rename or remove a CLI option, a command, a spec field or a preset field, update `skills/tin/SKILL.md` and `skills/tin/references/spec.md` in the same change.
- When you change a default or a layout rule (for example the margin of a text or an image), check each number and example in the skill again.
- Check the skill against the build: run `pnpm run build` in `packages/core` and `packages/cli`, then compare the skill with `node packages/cli/dist/cli.mjs --help`, `... preset --help`, `... schema` and `... schema --preset`.
- Write the skill for the current version only. Do not describe older versions or how a field changed.
- When the change is visible in an agent run, add or update a case in `skills/tin/evals/`.
