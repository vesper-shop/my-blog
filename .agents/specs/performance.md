# Performance verification

Use for changes whose purpose or risk involves latency, CPU, memory, bundle size, query count, or
Cloudflare usage.

1. Define the metric, fixture, runtime, warm-up, sample count, and acceptable threshold before editing.
2. Record a baseline and retain raw measurements.
3. Change one relevant variable where practical.
4. Repeat under the same conditions and report median plus meaningful tail behavior.
5. Check correctness, privacy, and resource usage so a faster result is not a behavioral regression.

`pnpm perf` runs Lighthouse CI against production and fails outside the budgets in `lighthouserc.json`;
it needs the global `lhci` command (`npm:@lhci/cli`). `pnpm test:performance` times in-app navigation,
which Lighthouse does not cover, against a local production build.

Synthetic results are labeled as synthetic. Do not generalize a local benchmark into a Cloudflare
production claim.
