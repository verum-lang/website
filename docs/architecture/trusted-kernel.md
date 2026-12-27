---
sidebar_position: 9
title: Kernel Trust Boundaries
description: The standalone verum_proof dual checker (verum-native/1), the verum_source_proof out-of-process boundary, the broader verum_kernel CoreTerm infrastructure, and the exact guarantees of certificate replay, solver attestations, and audit registries.
---

# Kernel Trust Boundaries

Verum separates proof construction from proof checking. The boundary is
an executable contract: a particular checker accepts a particular term
at a particular type. Three distinct crates form the checking stack —
`verum_proof`, `verum_source_proof`, and `verum_kernel` — and naming a
crate alone does not identify which trust contract was exercised.

The architectural goal is a systems language in which proofs, executable
programs and explicit assumptions remain connected. A dependable connection
requires distinguishing the following surfaces.

| Surface | Crate | Input and authority | What acceptance establishes |
|---|---|---|---|
| `admission::replay` (`verum-native/1`) | `verum_proof` | Strict JSON `Judgment` (`profile`, `statement`, `certificate`), checked by **both** `proof_checker` (substitution + WHNF) and `proof_checker_nbe` (NbE) | Both algorithms accept the closed `Term` at `statement == claimed_type` under the selected foundation (`Intensional` or opt-in `FunctionExtensionality`) |
| `process::worker_with_limits` (`verum-proof`) | `verum_proof` | Same `verum-native/1` judgment in an isolated child process with OS `setrlimit` ceilings and wall-clock supervision | Same dual-checker verdict, plus a verified `WorkerReceipt` isolating untrusted inputs from the host process |
| `replay` / `SourceReport::decode_for` | `verum_source_proof` | Strict `SourceRequest` (`verum-source-pi-id/1` or `verum-source-finite/1`), parsed via `verum_fast_parser` and elaborated to a `verum-native/1` judgment in an isolated worker | Exact UTF-8 source bytes and spans match SHA-256 bindings, bounded decoding enforces JSON envelope and `AdmissionLimits` budgets, and the elaborated judgment passes `verum_proof`; does **not** certify compiler lowering or native execution |
| `proof_checker::Certificate::verify` & `proof_checker_nbe::verify_certificate` | `verum_proof` (re-exported by `verum_kernel`) | Closed `Term` and `claimed_type` | Direct single-algorithm check over dependent functions, pairs, identity types, first-order/indexed datatypes, and local definitions |
| `infer` / `verify_full` / `verify_with_inductives` | `verum_kernel` | Broader named `CoreTerm`, context, and axiom/inductive registries | Acceptance under that API's rules and registered assumptions |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | `verum_kernel` | `SmtCertificate` envelope and expected obligation hash | Envelope checks and goal association, followed by explicit refusal (`KernelError::UnsupportedSmtCertificate`) until checked rule-by-rule reconstruction is available |
| Audit registries & `VerificationVerdict::StructuralOnly` | `verum_kernel` | Rule manifests, citations, and declared requirements | Structural inspection and provenance records (`StructuralOnly`), distinct from `Discharged` theorem replay |

Sources:
[`verum_proof/src/admission.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/admission.rs),
[`verum_proof/src/process.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/process.rs),
[`verum_proof/src/proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker.rs),
[`verum_proof/src/proof_checker_nbe.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_proof/src/proof_checker_nbe.rs),
[`verum_source_proof/src/lib.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/src/lib.rs),
[`verum_kernel/src/infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`verum_kernel/src/support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Quick start {#quick-start}

Run a closed arithmetic theorem verified without external axioms alongside its executable `main`:

```verum
/// Closed kernel-checked arithmetic claim verified without external axioms.
theorem zero_left_identity(n: Int)
    ensures 0 + n == n
{
    proof by auto
}

fn main() {
    let v = 0 + 99;
    assert_eq(v, 99);
    print(f"trusted-kernel zero_left_identity ok: {v}");
}
```

## Where the kernel sits

```mermaid
flowchart LR
    SRC["Verum source declaration"] --> SP["verum_source_proof<br/>(isolated worker: pi-id/1 or finite/1)"]
    SP --> C["Closed verum-native/1 Judgment"]
    P["Direct certificate producer"] --> C
    C --> ADM["verum_proof::admission<br/>(strict decode + structural bounds)"]
    ADM --> A["proof_checker (substitution + WHNF)"]
    ADM --> B["proof_checker_nbe (NbE)"]
    A --> V["ReplayOutcome::Accepted<br/>(both must agree)"]
    B --> V
    S["SMT solver result + SmtCertificate"] --> R["verum_kernel envelope + hash checks"]
    R --> W["Refused: UnsupportedSmtCertificate"]
    F["Framework declarations & manifests"] --> T["VerificationVerdict::StructuralOnly"]
```

For the minimal certificate route, tactic search and elaboration need not
be trusted to produce well-typed terms: the result is checked again.
However, checking a term does not establish that its claimed type is the
statement the user intended. Binding source statements, imported definitions
and certificates is a separate obligation of the producer and consumer.

The AST-to-minimal-goal bridge explicitly refuses theorem parameters and
`requires` clauses, source function contracts and source refinement types.
These routes return `UnsupportedExpression` before constructing a kernel
goal. Explicit formal `VerificationGoal` inputs remain a separate API. See the [source-to-goal boundary](../verification/knowledge-systems.md#source-to-goal-boundary)
for the accepted fragment and refusal outcomes.

## `verum_proof` and the `verum-native/1` dual checker

`crates/verum_proof` (`#![forbid(unsafe_code)]`) is the standalone portable
proof-term checker crate; `verum_kernel::proof_checker` and
`verum_kernel::proof_checker_nbe` are thin re-exports of its modules.

The admission entry point `verum_proof::admission::replay` enforces a strict
multi-stage pipeline for profile **`verum-native/1`** (intensional; the
verifier can also explicitly opt into `verum-native-funext/1` for function
extensionality, and submitted artifacts cannot silently strengthen the
selected profile):

1. **Strict decoding and structural bounds (`AdmissionLimits`)**: enforces
   maximum input bytes, iterative JSON container nesting depth, node count,
   and term depth without recursive deserialization overflow; rejects unknown
   or duplicate JSON fields.
2. **Scope and statement binding**: checks that all de Bruijn variables are
   closed within their binders and that `judgment.statement ==
   judgment.certificate.claimed_type`.
3. **Dual independent term checking**: runs **both** the substitution/WHNF
   checker (`Certificate::verify_with_foundation`) and the normalization-by-evaluation
   checker (`proof_checker_nbe::verify_certificate_with_foundation`). Both
   must succeed for `ReplayOutcome::Accepted`.
4. **Typed operational outcomes and checker identity**: every failure maps to
   an explicit `ReplayOutcome` (`Accepted`, `Rejected`, `Unsupported`,
   `ResourceExhausted`, `Inconclusive`) so normalization fuel or structural
   limits never masquerade as semantic rejection. Every `Report` carries a
   BLAKE3 `checker_identity()` digest over the admission policy, profile,
   and checker sources.

For untrusted inputs, `verum_proof::process` (and the `verum-proof` binary)
executes replay in an isolated child process with OS `setrlimit` ceilings
(`RLIMIT_CPU`, `RLIMIT_STACK`, `RLIMIT_FSIZE`, `RLIMIT_CORE = 0`, and
`RLIMIT_AS` on non-macOS Unix) plus parent wall-clock supervision, verifying
the returned `WorkerReceipt` before accepting the verdict.

## `verum_source_proof` out-of-process source boundary

`crates/verum_source_proof` provides opt-in, exact-source elaboration on top
of the production parser (`verum_fast_parser`) and `verum_proof`:

- **Two explicit profiles**: `verum-source-pi-id/1` elaborates a selected
  top-level `theorem`, `lemma`, or `corollary` declaration (including dependent
  products written with `forall` or meta-only rank-2 dependent law hypotheses
  `fn<i: meta X>() -> E(...)` instantiated via explicit term application
  `law(j)`, while refusing declarations with attributes that require explicit
  semantics); `verum-source-finite/1` checks contracts of a total finite source
  fragment.
- **Exact source binding**: every `SourceReport` binds the SHA-256 digest of
  the full source bytes, the exact UTF-8 declaration span, the elaborator
  identity, and the embedded `verum-native/1` `Report` and `Judgment`
  (`SourceOutcome`: `Verified`, `Rejected`, `Unsupported`, `Inconclusive`,
  `Unavailable`).
- **Out-of-process isolation and bounded report decoding**: untrusted source
  requests run in a bounded worker process (`WORKER_LIMITS`,
  `verum-source-replay` binary) rather than in-process inside a server or IDE.
  Callers decode and validate worker output via `SourceReport::decode_for(&bytes, &request)`
  (or `SourceReport::decode_bounded` + `validate_for`), which performs an
  iterative `O(1)`-stack JSON envelope check (`REPORT_JSON_NESTING_LIMIT`) and
  enforces `AdmissionLimits` structural bounds—handling valid proof reports
  deeper than 128 JSON containers on ordinary stacks—before verifying profile,
  declaration, source/span hashes, elaborator identity, and native checker
  consistency.
- **Scope limit**: neither source profile certifies compiler lowering,
  bytecode execution, or native code generation.

For a graph of Pi/Id proofs, `verum-source-replay --modules-review` proposes a goal for review. Keep the approved goal separate from the input. `verum-source-replay --modules-replay approved.json` checks the full import graph against it and sends each closed judgment to the adjacent `verum-proof` executable. A proposal alone cannot certify a theorem.

## The CoreTerm calculus

Two term languages have distinct roles:

- **`proof_checker::Term`** uses de Bruijn indices, universe-level
  expressions, dependent functions and pairs, identity types, reflexivity
  and an endpoint-indexed transport eliminator. It also carries complete
  first-order datatype declarations with dependent fields and indices, owned
  constructors, indexed induction and checked local definitions. It has no arbitrary `Axiom`, SMT, refinement or cubical
  constructor.
- **`term::CoreTerm`** is the broader named-binder representation used by
  the elaboration and verification infrastructure. It also represents
  refinements, cubical operations, quotients, inductives, modalities and
  registered axioms. A constructor's presence is not a proof that every
  surface-language use lowers to the minimal certificate language.

See the [proof-term rule reference](../verification/trusted-kernel.md)
for the accepted fragment. Consumers must name which calculus a stored
artifact uses; the two cannot be interchanged by changing a format label.

## Typing rules

The minimal certificate checker starts from an empty context. It validates
the claimed type, infers the proof term's type, then checks conversion.
Universe levels and dependent substitutions are part of this check.
An accepted open-context judgment is conditional on that context; it is
not a closed theorem until its assumptions are discharged or abstracted.

The named `verify_full` receives an axiom registry; `verify_with_inductives`
also receives an inductive registry. Their trust boundaries include the
checked declarations and explicit assumptions used by those routes. A successful registry audit is not a replacement for
checking a particular proof against its complete statement.

For named `CoreTerm::Refine`, formation requires a base type in a universe
and an open predicate of type `Prop` in the context extended by the refinement
binder. The checker normalizes the inferred predicate type and independently
enforces the depth restriction. An ordinary Boolean, data value, type or proof
of another proposition cannot replace the proposition itself. A Boolean source
predicate needs checked reflection into a proposition before this boundary.
Formation establishes that the refinement is a type; it supplies no inhabitant
and proves no instance of its predicate. This rule does not extend the separate
portable certificate calculus with a refinement constructor.

## The substitute function

The minimal checker implements capture avoidance through de Bruijn
shifting and substitution. The broader `CoreTerm` implementation uses
named binders and fresh-name generation. The algorithms operate on
different carriers and are tested separately.

A substitution test can detect a concrete implementation defect. A complete
metatheoretic preservation theorem would additionally relate all admissible
inputs, contexts and reductions. These are different forms of evidence.

## Definitional equality

Conversion depends on the chosen checker and the environment available to
it. The broader normalizer can unfold transparent registry definitions
when supplied with their registry; an opaque axiom remains opaque. Thus
adding a registry may enable equalities that a registry-free call cannot
establish. Shared normalization code does not make the entry points
interchangeable.

A bounded checker may fail to complete a conversion. Consumers must retain
that resource outcome rather than infer that the proposition is false.
The [knowledge-system profile](../verification/knowledge-systems.md)
specifies how to keep this distinction in stored verification evidence.

## `AxiomRegistry`

The registry records named declarations, declared types and framework
attribution. Transparent definitions and opaque assumptions have different
roles: a definition has a body to check; a postulate extends what may be
assumed. A bibliographic reference describes an assumption's provenance,
not a proof term establishing that assumption.

Foundation-profile classification can expose declared incompatibilities
and unresolved citations. It does not prove relative consistency or
construct a faithful interpretation between arbitrary foundations.

## The SMT certificate

`SmtCertificate` carries an envelope version, backend identity, trace bytes,
obligation hash and diagnostic metadata. The executable kernel validates the
envelope before reporting `UnsupportedSmtCertificate`: opaque solver output
has no checked reconstruction and cannot produce an axiom witness or a proof.
Malformed envelopes retain their specific validation errors.

`replay_smt_cert_with_obligation` additionally compares the supplied expected
hash before refusing unsupported evidence. This detects an envelope for a
different obligation; a matching hash is neither a proof nor permission to
admit the solver's result. The expected hash must come from the consuming goal,
not from the certificate itself.

Admission requires checked rule-by-rule reconstruction or a verified decision
procedure applied to the exact obligation. Solver diagnostics and traces remain
useful evidence for investigation, but are not minimal `.vproof` derivations.
The abstract rule inventory records `K_Smt` as `Unsupported` and excludes it
from exported inference rules and theorem aggregates. In `verum_kernel::verdict`,
structural inspections, manifest audits, and citation checks report
`VerificationVerdict::StructuralOnly` — explicitly separate from
`VerificationVerdict::Discharged` — so diagnostic observations never confer
theorem-discharge authority.

## TCB enumeration

For a closed minimal certificate, the execution boundary includes the
chosen checker, certificate decoder, host toolchain/runtime and machine.
The meaning boundary additionally includes the correspondence between
`claimed_type` and the user's intended statement.

Broader routes add their own assumptions: registries, solver attestations,
foreign proof assumptions or compilation semantics. Keep these dependencies
attached to the result. Self-hosting changes the implementation language;
it does not by itself remove compiler trust or establish consistency.

`KernelV0Kernel` calls the direct certificate checker before inspecting
its bootstrap manifest and declared metatheory requirements. It therefore
adds policy checks, rather than an independent third term-checking algorithm.
See [differential verification](../verification/two-kernel-architecture.md).

## Test coverage

Run from a Verum language checkout:

```bash
cargo test -p verum_proof
cargo test -p verum_source_proof
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

The audit commands use the `verum` binary on the selected path. Record its
identity and keep positive and rejecting controls with the report. A passing
suite gives evidence for exercised cases; a clean manifest or agreement
between checkers is not a proof of the complete implementation's soundness.

## See also

- [Knowledge-system verification profile](../verification/knowledge-systems.md)
  — reproducible checks and a Noesis integration contract.
- [Trusted proof-term checker](../verification/trusted-kernel.md)
  — rules, certificate language and limits.
- [External-prover verification](./external-prover-verification.md)
  — what foreign-tool acceptance establishes.
- [Verification pipeline](./verification-pipeline.md)
  — compiler-facing integration.
