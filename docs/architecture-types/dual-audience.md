---
sidebar_position: 14
title: "Dual-audience surface"
description: "Every ATS-V artefact is rendered for two audiences simultaneously: terse developer ergonomics + exhaustive machine-readable auditor surface."
slug: /docs/architecture-types/dual-audience
---

# Dual-audience surface

ATS-V serves two audiences with materially different needs:

- **Developers** — want terse, ergonomic syntax, single-line
  feedback, fast iteration. They are reading and writing code
  hundreds of times a day.
- **Auditors** — want exhaustive, machine-readable JSON,
  enumerable claims with stable identifiers, archival-quality
  reports. They are reviewing the same code at sign-off events
  weeks or months apart.

A single annotation surface that meets both needs would be
either too verbose for daily use or too thin for sign-off. ATS-V
solves the asymmetry by rendering *every artefact for both
audiences from the same source*. This page documents the
discipline.

## 1. Two views of the same Shape

A cog declares its `Shape` once. The toolchain renders the Shape
and its inferred capability surface in two views:

### 1.1 Developer view — the source

```verum
@arch_module(
    lifecycle:              Lifecycle.Theorem("v3.2"),
    foundation:             Foundation.ZfcTwoInacc,
    exposes:                [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)],
    composes_with:          ["payment.fraud", "payment.audit"],
    cve_closure_C:          "payment.settlement.settle",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum build",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "settlement coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    },
    strict: true,
)
module payment.settlement;
```

The annotation is what the developer reads while editing. Every
field is named, defaults are implicit for omitted optional fields,
and strict mode checks that CVE closure and CVE-AH declarations
are present.

### 1.2 Auditor view — the JSON

An illustrative normalized JSON projection of the same compiled
`Shape` (the live single-file capability query JSON contract is
emitted by `verum arch query --at FILE --json` and documented in
[ATS-V-2 query contract](./ats-v2-direction.md#what-ships-today)):

```json
{
  "schema_version":  2,
  "verum_version":   "0.x.y",
  "cog":             "payment.settlement",
  "shape": {
    "lifecycle": {
      "variant":     "Theorem",
      "since":       "v3.2",
      "rank":        6,
      "cve_glyph":   "T",
      "tag":         "theorem"
    },
    "foundation":     "ZfcTwoInacc",
    "stratum":        "LFnd",
    "at_tier":        "MultiTier",
    "exposes": [
      {
        "kind":      "Network",
        "protocol":  "Grpc",
        "direction": "Outbound"
      }
    ],
    "requires":       [],
    "preserves":      [],
    "consumes":       [],
    "composes_with":  ["payment.fraud", "payment.audit"],
    "cve_closure": {
      "constructive":        "payment.settlement.settle",
      "verifiable_strategy": "Certified",
      "executable":          "verum build"
    },
    "strict":         true
  }
}
```

The JSON is what the auditor consumes. Every field is explicit,
every default is materialised, and every variant carries its
associated metadata (rank, glyph, stable tag).

## 2. Two views of the same diagnostic

The following illustrative renderings show the information a capability
diagnostic needs to preserve. The current machine-readable capability query
is documented in [the query contract](./ats-v2-direction.md#what-ships-today).

### 2.1 Developer view — the message

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not permit it in required capabilities.
   |
note: cog declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
note: docs: https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001
```

Compact, span-pointed, with remediation guidance and a stable
documentation link. The developer fixes it in seconds.

### 2.2 Auditor view — the JSON

```json
{
  "diagnostic": {
    "code":     "ATS-V-AP-001",
    "name":     "CapabilityEscalation",
    "severity": "error",
    "phase":    "arch-check",
    "stable":   true,
    "occurrence": {
      "cog":          "payment.settlement",
      "file":         "src/payment.vr",
      "line":         42,
      "column":       5,
      "span_length":  20
    },
    "predicate": {
      "kind":      "capability_escalation",
      "exercised": "Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)",
      "required":  ["Capability.Read(ResourceTag.Database(\"ledger\"))"]
    },
    "remediation": [
      "add Capability.Network(NetProtocol.Tcp, NetDirection.Outbound) to requires",
      "factor the network call into a child cog"
    ]
  }
}
```

Every field is enumerable. Auditors can filter by code, by cog,
or by phase, compute deltas across revisions, and archive the JSON
as a permanent record.

## 3. Two views of the same audit gate

`verum audit --bundle` produces both views simultaneously (use
`--format json` to print the JSON bundle payload directly to
stdout).

### 3.1 Developer view — the summary

```text
Required gate executions completed. No bound proof evidence is asserted.
```

A single summary line alongside per-gate pass/fail rows for the PR
description.

### 3.2 Auditor view — the bundle

`verum audit --bundle` writes `bundle.json` and invokes the
underlying gate runners under `target/audit-reports/`:

```text
target/audit-reports/
├── bridge-discharge.json
├── kernel-discharged-axioms.json
├── soundness-iou.json
├── apply-graph.json
├── cross-format-roundtrip/
│   └── cross-format-roundtrip.json
├── signatures.json
├── manifest-coverage.json
├── mls-coverage.json
├── kernel-v0-roster.json
├── foundation-profiles.json
├── codegen-attestation.json
├── differential-kernel.json
├── differential-kernel-fuzz.json
├── reflection-tower.json
├── arch-discharges.json
├── counterfactual.json
├── adjunctions.json
├── yoneda.json
├── arch-corpus.json
├── proof-term-library.json
└── bundle.json           # the aggregate execution receipt
```

Standalone audit flags (such as `--arch-coverage`, `--framework-axioms`,
`--kernel-rules`, `--kernel-recheck`, and `--kernel-soundness`, which
emits Coq and Lean schema files under `kernel-soundness/`) write
additional reports into the same directory when invoked directly.

The bundle carries current execution receipts, identified by run and gate.
Per-gate files are separate diagnostics; the bundle does not read them as proof
evidence because they lack exact input/run binding. Its `l4_load_bearing` field
is `false`. See the [audit protocol](./audit-protocol.md) for the trust boundary.

## 4. The discipline — one source, two renderings

Three principles make the dual-audience surface work:

1. **One source of truth.** Both views are computed from the
   *same* compiled `Shape` and row-solved inference summaries.
   There is no parallel "developer format" and "auditor format"
   with possible drift.
2. **Stable codes.** Every diagnostic, every Lifecycle, every
   capability, every anti-pattern carries a stable RFC code or
   variant tag (`ATS-V-AP-001` .. `ATS-V-AP-046`). The codes
   survive prose rewrites; tooling relies on them as permanent
   identifiers.
3. **Schema-versioned JSON.** Every machine-readable report
   carries a `schema_version` field (or append-only contract as
   in `verum arch query --at <FILE> --json`). Schema changes are versioned
   explicitly rather than breaking downstream consumers silently.

The result: developers read terse text, auditors read structured
JSON, and both views describe the *same* underlying artefact.

## 5. The renderers

The compiler and CLI expose both audience surfaces over the same
kernel types (`verum_kernel::arch::Shape`,
`verum_kernel::arch_anti_pattern::AntiPatternViolation`, and
`verum_compiler::arch_query::ArchQueryReport`):

- **Plain / developer surface** — compiler diagnostics emitted by
  `phase_ats_v`, canonical `Display` spellings for capabilities
  (which round-trip directly into `@arch_module(...)`), and
  `--format plain` output from `verum arch check` / `catalog` / `explain`
  and `verum audit` (`verum arch query --at FILE` prints plain text by
  default and uses `--json`, not `--format`, for JSON output).
- **JSON / auditor surface** — `--format json` across `verum audit`
  and `verum arch check` / `catalog` / `explain`, plus
  `verum arch query --at FILE --json`.

Both are pure projections over the compiled `Shape`, inferred rows,
and violation structs. There is no shared mutable rendering state:
a formatting adjustment in plain output cannot alter the JSON
schema, and vice versa.

## 6. CI integration patterns

Two recommended CI patterns leveraging the dual surface:

### 6.1 PR description gets the developer view

```yaml
- name: Run ATS-V audit
  run: verum audit --bundle | tee audit-summary.txt

- name: Comment on PR
  uses: peter-evans/commit-comment@v3
  with:
    body-path: audit-summary.txt
```

The PR description gets the summary line plus per-gate verdicts.
Reviewers see the verdict at a glance.

### 6.2 Audit chronicle gets the auditor view

```yaml
- name: Archive bundle
  uses: actions/upload-artifact@v4
  with:
    name: bundle-${{ github.sha }}
    path: target/audit-reports/
```

The structured JSON is archived per commit. The audit chronicle
forms a chronological record of the project's verdicts; auditors
diff revisions to see how the project's claims evolved.

## 7. Why not a single format?

A natural design instinct: *"why not a single format with optional
verbosity flags?"* Two reasons:

- **Different consumers.** A `--verbose` flag on the developer
  output would still render text; auditors want JSON. A
  `--format json` flag on the JSON output would not satisfy
  developers; the JSON is too verbose for inline diagnostics.
- **Different stability guarantees.** The text format is
  optimised for human readability and may be reformatted across
  releases (typography, colours, span-pointer style). The JSON
  format is *schema-locked* — fields are versioned or append-only
  and cannot be removed or renamed without a schema-version bump.

The two formats are intentionally distinct *in their stability
guarantees*. The developer view evolves freely; the auditor view
evolves only with explicit schema versioning.

## 7.5. The CVE-zone boundary

The dual-audience surface mechanises the **transmissible
articulable contour** of every artefact. Every knowledge
artefact has a part that survives transfer between executors
without identity loss (the **CVE-zone**) and a part that arises
only in the work of an individual master and is not
transmissible by instruction (**outside the CVE-zone**); see
[CVE — CVE-zone vs out-of-CVE-zone](./cve/overview.md#cve-zone)
for the canonical distinction.

| | CVE-zone | Outside CVE-zone |
|---|----------|------------------|
| **Substrate** | `AnalyticDecompositional` (default); plus the articulable contour of `HolisticRelational`, `ActionCentric`, `TraditionTransmitting` | The non-articulable surface of those substrates — aesthetic taste, idiosyncratic style, unique decisions in unprecedented situations |
| **What ATS-V audits** | Capability discipline, lifecycle, CVE-closure, declared purpose, declared substrate, declared anchoring | Nothing — these aspects are legitimate but outside ATS-V's audit by construction |
| **Transmissibility** | A second executor can reproduce the artefact from the declared `Shape` and the documented procedure | Reproduction requires individual mastery work; not derivable from the artefact alone |
| **Mature practice's posture** | Knows what is transmissible (CVE-zone) and what is mastery-bound (outside CVE-zone) and does not conflate the registers | — |

A craft cog whose declared lifecycle is `[T]` Theorem must have
its CVE-zone fully closed (the protocol, the measurable markers,
the certification surface). Aspects sitting outside the CVE-zone
(the master's idiosyncratic timing, the unique aesthetic
calibration) are **legitimate** but not subject to ATS-V audit.
The dual-audience surface renders only the CVE-zone — the auditor
view is not deficient when it omits non-articulable mastery; it is
correctly bounded.

Conflating the two registers — claiming `[T]` while the artefact's
identity actually resides outside the CVE-zone — triggers
[`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(if the substrate is omitted) or
[`AP-035 InterpretationInMatureCorpus`](./anti-patterns/articulation.md#ap-035)
(if the artefact is silently `[I]` despite the `[T]` claim).

## 8. Cross-references

- [Audit protocol](./audit-protocol.md) — the gate runner
  producing both views.
- [ATS-V-2 query contract](./ats-v2-direction.md#what-ships-today) —
  the machine-readable `verum arch query --at <FILE> --json` contract.
- [Anti-pattern overview](./anti-patterns/overview.md) — the
  46-pattern catalog whose diagnostics are dual-rendered.
- [Self-application](./self-application.md) — ATS-V's
  self-attestation, also dual-rendered.
- [CVE overview — cognitive substrate disclosure](./cve/overview.md#substrate-disclosure)
  — the spec primitive that bounds the CVE-zone.
