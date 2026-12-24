# Context Mode 2.2.24-codex.6

This fork branch is based on upstream v2.2.24 (d1c6a98). It contains the local Windows Codex integration, not a claim of upstream support or a full upstream test pass. The checked-in plugin distribution under plugins/claude-code matches the tested local installation. Build with Node 24.22.3.

- Generate sources: node build/build.mjs --generated-only
- Type check: npm run typecheck
- Build the distribution: node build/build.mjs --out release6 --version 2.2.24-codex.6
- Package: npm pack ./release6 --offline --ignore-scripts

The Codex adapter preserves RTK passthrough where appropriate, checks local user deny/ask rules before execution, handles Windows path aliases, owns child process trees through the verified Job helper, keeps v2 storage separate from v1, and recognizes installed marketplace identity for diagnostics. Native Codex ask decisions are represented as an explicit block, not simulated approval. The hook policy and path checks do not replace the operating system sandbox.

Validation: 96 installation-package probes, 55 hybrid routing checks, four identity checks and eight upstream diagnostic tests passed; mock-backed native CLI and isolated Desktop checks covered the tool path and lifecycle. Earlier upstream three-suite comparison on codex.4: baseline 566 pass / 6 fail / 4 skip, custom build 563 pass / 9 fail / 4 skip. The remaining custom assertions concern deliberately different policy and tool-name matching. Full upstream gate, real-model summary quality and long-duration load are not certified. Production old v1 data retains its separate directory; migration checks used copies, not original databases.

After updating a plugin, review changed hooks using Codex's native trust workflow. Keep backups and test actual Desktop paths before switching. No account configuration, private data, live databases or test-home snapshots are part of this branch.
