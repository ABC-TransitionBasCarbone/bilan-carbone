---
name: oxlint
description: 'Use when diagnosing lint failures, changing Oxlint configuration, or adding lint rules in this monorepo.'
---

# Oxlint

## Procedure

1. Inspect the shared rules in the root `.oxlintrc.json` and the target app's `.oxlintrc.json`; BC and MIP extend the shared config.
2. Prefer fixing the code to satisfy an existing rule. Do not disable or weaken a rule broadly to silence a local failure.
3. Keep app-specific rules and ignore patterns in that app's `.oxlintrc.json`.
4. Preserve the existing overrides for declarations, tests, and Cypress files (Cypress rules are loaded through `jsPlugins`).
5. Inline suppressions use the existing `eslint-disable-next-line <rule>` comments, which Oxlint honors.
6. Validate with the target app's lint script, which checks Prettier formatting and runs Oxlint.

## References

- [Oxlint documentation](https://oxc.rs/docs/guide/usage/linter.html)
- [Oxlint rules](https://oxc.rs/docs/guide/usage/linter/rules.html)
