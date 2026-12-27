---
sidebar_position: 20
title: SMT certificate inspection
description: "Verum documentation: SMT certificate inspection — formats, structural replay pipeline, backends, JSON schema, and authority boundaries."
---

# `verum cert-replay` — SMT certificate inspection

`verum cert-replay` inspects SMT certificate envelopes (`SmtCertificate`),
runs Verum's intrinsic structural checker (`kernel_only`), and collects
per-backend replay verdicts across recognized verifier slots.

The `kernel_only` adapter checks content integrity (BLAKE3 `body_hash`),
SMT-LIB theory membership, format-specific step decomposition, and rule-name
membership in the canonical rule registry. It does **not** verify the logical
validity of each inference step from its premises to its conclusion. Its
successful outcome is therefore `StructuralOnly`, never `Accepted`.

A certificate can contain a false conclusion paired with a freshly computed,
matching BLAKE3 hash. Likewise, recognizing a rule name such as `refl` does
not establish that the two terms in that step's conclusion are equal.
Integrity and rule-name coverage are useful diagnostics for catching
corrupted or malformed solver output, but neither removes an SMT solver from
the trusted computing base.

For native proof terms checked against exact statements by Verum's trusted
native checkers, use [native proof replay](./native-proof-replay.md).

## Quick start {#quick-start}

Model the `StructuralOnly` vs `Rejected` envelope verdict returned by `verum cert-replay` before invoking external replay backends:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Subcommand reference

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Input modes (`--cert` vs. inline flags)

Both `replay` and `cross-check` accept a certificate in either of two
mutually exclusive ways:

- **File input (`--cert <FILE>`)**: reads a JSON-serialized `SmtCertificate`
  from disk and checks its stored `body_hash` against the BLAKE3 digest of
  `body`. Preferred for persisted certificates and tamper detection.
- **Inline input (`--format`, `--theory`, `--conclusion`, `--body`)**:
  constructs an `SmtCertificate` in memory and computes `body_hash`
  automatically from `--body`. Every one of `--format`, `--theory`,
  `--conclusion`, and `--body` must be supplied and non-empty.

When `--cert` is passed, the inline flags are ignored.

### Common options

| Flag | Default | Meaning |
| --- | --- | --- |
| `--backend <BACKEND>` | *(required on `replay`; optional & repeatable on `cross-check`)* | Backend slot to invoke. On `cross-check`, omitting `--backend` runs all external backend slots alongside the always-on `kernel_only` baseline. |
| `--cert <FILE>` | — | Path to a JSON `SmtCertificate` file (for example `proof.cert.json`). |
| `--format <FMT>` | `""` | Inline certificate format tag (required when `--cert` is omitted). |
| `--theory <TH>` | `""` | Inline SMT-LIB theory name (required when `--cert` is omitted). |
| `--conclusion <C>` | `""` | Inline theorem-shaped conclusion string (required when `--cert` is omitted). |
| `--body <BODY>` | `""` | Inline raw certificate body text (required when `--cert` is omitted). |
| `--require-consensus` | `false` | On `cross-check`, additionally assert that every non-`ToolMissing` backend returned `Accepted`. |
| `--output <FMT>` | `plain` | Report format: `plain`, `json`, or `markdown`. |

## Certificate JSON schema (`proof.cert.json`)

Files passed to `--cert` deserialize directly into
`verum_verification::cert_replay::SmtCertificate`:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `format` | string | yes | Canonical `snake_case` format identifier (see `verum cert-replay formats`). |
| `theory` | string | yes | Declared SMT-LIB theory tag (validated against the 20-entry `KNOWN_THEORIES` allowlist). |
| `conclusion` | string | yes | Theorem-shaped conclusion claimed by the certificate (must be non-empty). |
| `body` | string | yes | Format-specific raw proof trace payload (must be non-empty). |
| `body_hash` | string | yes | Lowercase 64-character hex BLAKE3 digest of `body`. Checked by `kernel_only` to detect post-emission modification. |
| `source_solver` | string \| `null` | no | Optional free-form provenance string identifying the originating verifier build. |

Example `proof.cert.json` using the backend-independent `verum_canonical`
format:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Supported certificate formats (`verum cert-replay formats`)

`verum cert-replay formats` enumerates the **6** certificate formats
recognized by the structural decomposer: four backend-neutral or
cross-solver trace formats plus two native proof formats for the primary and
secondary SMT backends.

| Format / alias | Trace syntax parsed by `decompose_cert` | Comment syntax |
| --- | --- | --- |
| `verum_canonical` (aliases: `canonical`, `verum`) | Line-oriented: `step <id> <rule> [<premise>...] : <conclusion>` | `;` to end of line |
| `alethe` | Parenthesized forms: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` to end of line |
| `lfsc_pattern` (alias: `lfsc`) | Nested S-expressions whose list head atoms resolve in the canonical rule registry | `;` to end of line |
| `open_smt` (aliases: `opensmt`, `opensmt2`) | Line-oriented: `<id> := <rule> [<premise>...] : <conclusion>` | `;` to end of line |
| `mathsat` (alias: `mathsat5`) | Line-oriented: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` to end of line |
| Primary solver native proof format | Nested S-expression tree `(rule_name <subproof>* <conclusion>)` walked depth-first | `;` to end of line |

Run `verum cert-replay formats --output json` to inspect the exact 6 format
identifiers registered in your toolchain build:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Listing a format means the structural decomposer can parse its step syntax and
check its rule names — it does **not** imply semantic inference replay.

## Recognized replay backends (`verum cert-replay backends`)

`verum cert-replay backends` enumerates the **6** recognized backend slots:

- **`kernel_only`** (alias: `kernel`, `is_intrinsic: true`): Verum's built-in
  structural inspection baseline. Always runs first on both `replay` and
  `cross-check`. Returns `StructuralOnly` or `Rejected` (never `Accepted`).
- **External adapter slots** (`is_intrinsic: false`): `verit`, `open_smt`
  (aliases: `opensmt`, `opensmt2`), `mathsat` (alias: `mathsat5`), plus the
  primary and secondary SMT solver slots printed by
  `verum cert-replay backends`.

:::warning{title="External inference replay adapters are not implemented"}
Selecting any external backend produces `ReplayVerdict::Error` with message
`certificate inference replay adapter for <backend> is not implemented`.
Installing a solver executable on `PATH` does **not** implement the adapter.
Test doubles (`MockReplayEngine`) exist only in crate unit tests and cannot
be selected through the CLI.
:::

Sample `verum cert-replay backends --output json` shape:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Structural inspection stages and `Rejected` diagnostics

Every `replay` and `cross-check` run executes `KernelOnlyReplayEngine` first
through six sequential checks. Failing any check returns
`ReplayVerdict::Rejected` with a stage-specific `reason`:

| Stage | Check performed | Rejection `reason` |
| --- | --- | --- |
| 1. Body presence | `body` is non-empty | `empty body` |
| 2. Conclusion presence | `conclusion` is non-empty | `empty conclusion` |
| 3. Theory allowlist | `theory` is in `KNOWN_THEORIES` (20 SMT-LIB logics: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 integrity | Recomputed BLAKE3 hex digest of `body` equals `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Step decomposition | `decompose_cert` parses `body` for `format` into one or more `InferenceStep` records | `cert body malformed (line N): <detail>` or `cert body decomposed to zero steps` |
| 6. Rule-name registry | Every step's `rule` maps to an entry in `KERNEL_RULE_REGISTRY` (propositional/resolution, De Morgan/ITE/XOR, equality, modus ponens/assumptions, quantifiers/binders, linear/nonlinear arithmetic, arrays, rewrites, definitions, and closing markers) | `rules not in canonical kernel-rule registry: <sorted list>` |

When all six checks pass, `kernel_only` emits `StructuralOnly` with
`detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Worked examples

### Inline structural inspection (plain text)

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

The command prints the full report and exits non-zero because structural
inspection alone does not establish proof authority.

### JSON report (`--output json`)

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown report (`--output markdown`)

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Rejected certificate (unregistered rule)

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Cross-check report (`verum cert-replay cross-check`)

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Result authority and exit status

| Outcome | Meaning | Establishes proof authority? |
| --- | --- | --- |
| `StructuralOnly` | Integrity, theory, syntax, and rule names inspected; logical inference validity not checked. | No |
| `Accepted` | The selected adapter re-checked the proof steps and accepted the certificate (requires an implemented inference-replay adapter with an explicit trust boundary). | Adapter-dependent |
| `Rejected` | Inspection or replay rejected the artifact; inspect `reason` for the failing stage. | No |
| `ToolMissing` | The requested external replay executable was not available on `PATH`. | No |
| `Error` | Replay adapter is unimplemented or failed with an internal/transport error. | No |

### Exit-code contract

- `verum cert-replay formats` and `verum cert-replay backends` exit `0` when
  `--output` is valid.
- `verum cert-replay replay` and `verum cert-replay cross-check` always print
  their report (`plain`, `json`, or `markdown`) before returning status. Both
  exit **non-zero** whenever proof authority is absent — including when
  `kernel_only` returns `StructuralOnly`, when an external backend returns
  `Error` or `ToolMissing`, or when `cross-check` is run without
  `--require-consensus`. Removing `--require-consensus` never turns
  structural inspection or missing adapters into a passing exit code.

Native theorem certification requires a well-formed statement, a proof term
checked against it, explicit assumptions, and faithful elaboration from
source. Cross-format certification additionally requires statement-preserving
translation and checking by the destination system. Neither a certificate
filename nor a structural inspection pass establishes these obligations.

## Validation contract

| Rule | Error |
| --- | --- |
| `--output` not `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Unknown `--format` | Invalid-argument error listing recognized format names and aliases |
| Unknown `--backend` | Invalid-argument error listing recognized backend names |
| Inline `--theory`, `--conclusion`, or `--body` empty | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` file unreadable or invalid JSON | I/O failure or `cert file <path> must be valid SmtCertificate JSON: ...` |

## See also

- **[Native proof replay](./native-proof-replay.md)** — kernel-checked native
  judgments (`verum-native/1`) and source-proof carriers.
- **[Verification → proof export](../verification/proof-export.md)** —
  artifact distinction table and current export boundaries.
- **[Verification → trusted kernel](../verification/trusted-kernel.md)** —
  the portable native `proof_checker` and trusted computing base.
- **[CLI reference](./cli.md#smt-certificate-replay)** — top-level CLI
  summary.
