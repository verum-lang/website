---
sidebar_position: 11
title: "Codegen attestation — CompCert-style verified compilation"
description: "Per-pass kernel-discharge attestation for the six codegen passes, tracking Discharged, DischargedByFramework, AdmittedWithIou, and NotYetAttested status."
slug: /docs/verification/codegen-attestation
---

# Codegen attestation — CompCert-style verified compilation

A proof of `theorem T` is sound only as far as the *compiler*
that produced the running binary is sound. Verum's verification
pipeline takes proofs through `verum_kernel`; the codegen
pipeline (VBC → LLVM → machine code) takes them through six
canonical passes. **Codegen attestation** is the audit surface
that tracks, *per pass*, whether the pass's semantic-preservation
invariant is kernel-discharged, admitted with a published IOU, or
unattested (`NotYetAttested`).

The discipline mirrors **CompCert** (Leroy 2009), which attaches per-pass
*simulation theorems* proving each compiler phase preserves observable
behaviour. Verum's attestation manifest in `verum_kernel::codegen_attestation`
records each pass's invariant, proof obligation, and discharge status so
passes can advance individually from admitted IOUs to cited framework
proofs or kernel-discharged proofs.

This page documents the six pass identifiers, the four attestation
statuses, the `PassAttestation` record and JSON schema, and the audit gate.

## Quick start {#quick-start}

Model the per-pass attestation status recorded across Verum's canonical codegen passes:

```verum
/// Model the pass attestation status checked across Verum's canonical codegen passes.
type AttestationStatus is Verified | Skipped | Deferred | Failed(Text);

type PassRecord is {
    pass_name: Text,
    status: AttestationStatus,
};

fn is_green(rec: &PassRecord) -> Bool {
    rec.status is AttestationStatus.Verified
}

fn main() {
    let rec = PassRecord { pass_name: "vbc_lower", status: AttestationStatus.Verified };
    assert(is_green(&rec));
    print(f"codegen-attestation {rec.pass_name}: verified");
}
```

## 1. The six canonical codegen passes

Verum's AOT codegen pipeline runs through six canonical passes:

```text
   VBC bytecode
        ↓
   ┌─[1]──────────────────────┐
   │  VbcLowering             │  TypedAST / VBC IR → LLVM IR
   └──────────────────────────┘
        ↓
   ┌─[2]──────────────────────┐
   │  SsaConstruction         │  mem-to-reg / SSA
   └──────────────────────────┘
        ↓
   ┌─[3]──────────────────────┐
   │  RegisterAllocation      │  generic regalloc invariant
   └──────────────────────────┘
        ↓
   ┌─[4]──────────────────────┐
   │  LinearScanRegalloc      │  linear-scan allocator
   └──────────────────────────┘
        ↓
   ┌─[5]──────────────────────┐
   │  LlvmEmission            │  LLVM IR final shape
   └──────────────────────────┘
        ↓
   ┌─[6]──────────────────────┐
   │  MachineCodeEmission     │  LLVM black-box boundary
   └──────────────────────────┘
        ↓
   native binary
```

Each entry in `CodegenPassId` carries a *simulation invariant* asserting
that the pass preserves observable behaviour, paired with a kernel-discharge
intrinsic named `kernel_<pass_tag>_preserves_semantics` and a citation
module under `core/verify/codegen_soundness/<pass_tag>.vr`.

| Pass | Tag | Implementation | Kernel intrinsic |
|------|-----|----------------|------------------|
| VBC Lowering | `vbc_lowering` | `verum_codegen::llvm::vbc_lowering` | `kernel_vbc_lowering_preserves_semantics` |
| SSA Construction | `ssa_construction` | LLVM `mem2reg` (delegated) | `kernel_ssa_construction_preserves_semantics` |
| Register Allocation | `register_allocation` | generic invariant | `kernel_register_allocation_preserves_semantics` |
| Linear-Scan Regalloc | `linear_scan_regalloc` | the default allocator | `kernel_linear_scan_regalloc_preserves_semantics` |
| LLVM IR Emission | `llvm_emission` | tail of the AOT pipeline | `kernel_llvm_emission_preserves_semantics` |
| Machine-Code Emission | `machine_code_emission` | LLVM backend (black box) | `kernel_machine_code_emission_preserves_semantics` |

The `MachineCodeEmission` boundary is the *trust transition* —
past this point the work happens inside LLVM, which is outside
Verum's TCB. The attestation at this pass is therefore a
*boundary marker* (whose payload says "we trust LLVM at this
point") rather than an internal-discharge proof.

## 2. The four attestation statuses

`AttestationStatus` is a type alias for the canonical
[`DischargeStatus`](./trusted-kernel.md) enum shared with the
kernel_v0 manifest. Single source of truth across every Verum
manifest that tracks soundness discharge.

`DischargeStatus` has four constructors:

| Status                  | Payload | Meaning |
|-------------------------|---------|---------|
| `Discharged`            | —       | Proved internally by the kernel. |
| `DischargedByFramework` | `{ lemma_path, framework, citation }` — e.g. `lemma_path = "core.verify.kernel_v0.lemmas.beta.church_rosser_confluence"`, `framework = "mathlib4"`, `citation = "Mathlib.Computability.Lambda.ChurchRosser"`. | Resolved by a registered upstream framework. |
| `AdmittedWithIou`       | `{ iou }` — the identifier of the named-but-unresolved obligation. | Explicitly admitted gap; not audit-clean. |
| `NotYetAttested`        | —       | No attestation recorded; trusted by code review only. |

| Status | Audit-clean | Meaning |
|--------|:-----------:|---------|
| `Discharged` | Yes | The pass carries a *kernel-discharged* simulation proof. The associated proof obligation has been mechanised and re-checked through the trusted base. |
| `DischargedByFramework` | Yes | The pass's IOU is **resolved** by a vetted upstream proof in a registered framework (CompCert / Vellvm / Beringer-Stark / Poletto-Sarkar / Wang-Wilke-Leroy). Citation triple `(lemma_path, framework, citation)` pins a specific upstream artefact a reviewer can independently verify. **L4-acceptable.** |
| `AdmittedWithIou { iou }` | No | The pass is admitted with a *named-but-unresolved* structural-property IOU. The `iou` payload names the missing lemma — explicit about the gap, and not L4-acceptable without a pinned upstream citation or kernel proof. |
| `NotYetAttested` | No | The pass has *no* attestation — trusted by code review only. |

### 2.1 The discharge lifecycle

```text
   NotYetAttested  →  AdmittedWithIou  →  DischargedByFramework  →  Discharged
   (no proof)         (named but           (resolved by cited        (proven,
                       unresolved IOU)      upstream proof)            kernel-checked)
   trusted by         honest gap with      L4-acceptable trust       load-bearing
   code review        missing lemma        delegation                CompCert parity
```

Each transition reduces the trust-extension surface by one
level. The `is_audit_clean()` predicate returns true for the
two rightmost states; both are L4-acceptable for the audit
gate's *clean* verdict.

Every pass in `verum_kernel::codegen_attestation::manifest()` carries
`AdmittedWithIou` with a concrete literature IOU (CompCert §5.2,
Beringer-Stark 2002 §3, George-Appel 1996 §6, Poletto-Sarkar 1999 §3,
Mössenböck-Pfeiffer 2002 §4, Vellvm POPL 2012 §4–5, and Wang-Wilke-Leroy
POPL 2020 §6) and a matching `core/verify/codegen_soundness/<tag>.vr`
declaration. Promotion to `DischargedByFramework` requires pinning each
upstream citation as a structured `(lemma_path, framework, citation)`
triple.

For a worked example of `DischargedByFramework` entries, the `kernel_v0`
manifest records its six framework-discharged rules — `K-Pi-Form`,
`K-Lam-Intro`, `K-App-Elim`, `K-Beta`, `K-Eta`, and `K-Sub` — with
`mathlib4` / `lean4_stdlib` citations. See [kernel_v0](./kernel-v0.md) §7.

## 3. The PassAttestation record

Each entry in `verum_kernel::codegen_attestation::manifest()` is a
`PassAttestation` carrying four fields (with `kernel_intrinsic` derived via
`pass.kernel_intrinsic_name()` and included in the JSON audit report):

| Field               | Role |
|---------------------|------|
| `pass`              | `CodegenPassId` identifier of the codegen pass being attested (`vbc_lowering`, `ssa_construction`, …). |
| `semantic_invariant`| One-line statement of the observable behaviour the pass preserves. |
| `proof_obligation`  | Concrete simulation theorem or boundary obligation required to discharge the invariant. |
| `status`            | The attestation status (`AttestationStatus`, alias for `DischargeStatus`). |

`proof_obligation` states the formal simulation goal verbatim in the
audit report:

- **VBC Lowering**: for every well-typed AST term `e` and evaluation
  context `K`, `K[e] ⇓ v` iff `lower(K)[lower(e)] ⇓ lower(v)` in the VBC
  operational semantics.
- **SSA Construction**: for every alloca site `a` lifted into an SSA value
  `v`, loads dominated by `a`'s defining store evaluate to `store(v)`
  post-`mem2reg`.
- **Register Allocation**: the live-range/interval covering of every
  virtual register agrees with the input dataflow at every program point.

The invariants and obligations appear verbatim in the audit output so
auditors can inspect them directly without translation.

## 4. The audit gate — `verum audit --codegen-attestation`

`verum audit --codegen-attestation` reads `verum_kernel::codegen_attestation::manifest()`,
cross-checks that every non-pending entry has both a matching
`core/verify/codegen_soundness/<tag>.vr` citation file and a registered
`kernel_<tag>_preserves_semantics` intrinsic dispatcher, prints a plain or
JSON summary (`--format plain|json`), and writes
`target/audit-reports/codegen-attestation.json` (`schema_version: 2`):

```text
$ verum audit --codegen-attestation

codegen-pass kernel-discharge attestations
─────────────────────────────────────────────────────────────────
Total passes:        6
Attested:            0 (0%)
Admitted with IOU:   6 (100%)
Not yet attested:    0 (0%)

  - VBC Lowering              admitted_with_iou
       IOU: Leroy, X. (2009). ... Cited at core/verify/codegen_soundness/vbc_lowering.vr.
       invariant: TypedAST → VBC bytecode preserves operational semantics ...
  - SSA Construction          admitted_with_iou
  - Register Allocation       admitted_with_iou
  - Linear-Scan Regalloc      admitted_with_iou
  - LLVM IR Emission          admitted_with_iou
  - Machine-Code Emission     admitted_with_iou

[ok] cross-check: every non-pending pass has a matching .vr citation + kernel dispatcher
```

The JSON report records `schema_version`, `kernel_version`, `pass_count`,
`attested_count`, `admitted_count`, `pending_count`,
`all_attested_claim_supported`, `vr_citations_missing`,
`dispatchers_missing`, `cross_check_passed`, and the full per-pass array
(`pass`, `display_name`, `kernel_intrinsic`, `semantic_invariant`,
`proof_obligation`, `status`, `iou`). Missing `.vr` citations or missing
kernel dispatchers fail the cross-check.

## 5. The trust delegation diagram

The codegen-attestation layer sits *between* the kernel-side
proof of `theorem T` and the running binary:

```text
   theorem T ─[ kernel re-check ]─────► proof admitted
                                              │
                                              │ user invokes verum build
                                              ▼
   VBC bytecode of T's program
                │
                │  six codegen passes, each carrying a
                │  semantic-preservation attestation
                ▼
                ┌──────────────────────────────────────┐
                │  Discharged            → kernel proof│
                │  DischargedByFramework → cited proof │
                │  AdmittedWithIou       → IOU named   │
                │  NotYetAttested        → review-only │
                └──────────────────────────────────────┘
                │
                ▼
   running binary that operationally satisfies T
```

A binary is fully verified iff *every* pass discharges. Otherwise, the
audit chronicle records the gap explicitly — which passes are discharged,
which delegate to cited frameworks, which carry IOUs, and which are
review-only — so the trust boundary remains enumerable.

## 6. Why this matters in practice

Without codegen attestation, the gap "the kernel admitted `T` but
LLVM might miscompile it" is invisible to the audit chronicle.
A bug in (say) SSA construction would silently produce a binary
that violates `T` even though `verum verify` reports success.

CompCert demonstrated that this gap can be tracked and closed per pass for
a realistic C compiler. Verum applies the same per-pass attestation
discipline to the VBC → LLVM → machine-code pipeline.

The audit gate's role is explicit accounting of the trust boundary:
auditors reading a Verum-built binary's chronicle see which passes have
discharged proofs, which carry named IOUs, and which rely on code review.

## 7. Related mechanisation audit gates {#7-the-mechanisation-roadmap}

Per-area mechanisation tracking lives in `verum_kernel::mechanisation_roadmap`
and `verum_kernel::codegen_attestation`, surfaced through three audit flags:

- `verum audit --htt-roadmap` — Lurie Higher Topos Theory mechanisation
  coverage table (`Mechanised`, `Partial`, `SkeletonOnly`, `AxiomCited`, `Pending`).
- `verum audit --ar-roadmap` — Adámek-Rosický locally presentable category
  mechanisation coverage table.
- `verum audit --codegen-attestation` — per-pass codegen attestation
  tracker (this gate).

## 8. Cross-references

- [Trusted kernel](./trusted-kernel.md) — the kernel discharge
  layer codegen attestation builds on.
- [Three-kernel architecture](./two-kernel-architecture.md) — the
  differential check on the kernel.
- [Reflection tower](./reflection-tower.md) — the meta-soundness
  layer.
- [Soundness gates](./soundness-gates.md) — the predicate-level
  formalisation.
- [Audit protocol](../architecture-types/audit-protocol.md) —
  the full audit gate catalog.
- [Architecture → codegen](../architecture/codegen.md) — the
  implementation-level codegen pipeline.
- [Architecture → VBC bytecode](../architecture/vbc-bytecode.md)
  — the input to VbcLowering.
