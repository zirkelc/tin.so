---
paths:
  - "apps/web/src/**"
  - "packages/cli/src/**"
  - "packages/core/src/**"
---

# Keep the READMEs in step with the features

Each package has a README, and the root `README.md` has a Features list for the web editor, the CLI and the skill.

- When a change adds, changes or removes something that a user can see or use (an editor control, a CLI option or command, a spec or preset field, a default), update the READMEs in the same change:
  - `README.md`: the Features list and the CLI, Presets and Spec sections.
  - `packages/cli/README.md` for the CLI.
  - `packages/core/README.md` for the spec and the exported API.
- Describe the current behavior only. Do not describe older versions or how a feature changed.
- When a README image shows the changed feature, make it again with the scripts in `apps/web/scripts/`.
- When you are done, have a read-only sub-agent compare the READMEs with the code, and fix what it finds.
