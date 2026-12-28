---
sidebar_position: 10
title: "Corpus — cross-cog primitives"
description: "The corpus-side of ATS-V: CorpusInvariant variants, @arch_corpus declarations, transitive peer-walker (AP-019 / AP-024), and cross-foundation bridges. The architectural primitive that lives one level up from per-cog Shape."
slug: /docs/architecture-types/primitives/corpus
---

# Corpus — cross-cog primitives

The eight per-cog primitives ([Capability](./capability.md),
[Boundary](./boundary.md), [Composition](./composition.md),
[Lifecycle](./lifecycle.md), [Foundation](./foundation.md),
[Tier](./tier.md), [Stratum](./stratum.md), [Shape](./shape.md))
describe a *single cog's* architectural intent. Some architectural
defects are not per-cog: they only manifest when two or more cogs
compose. The **corpus primitives** are the machinery for those
cross-cog checks.

This page completes the primitive catalog. Where the per-cog
primitives answer "what does *this* cog look like?", the corpus
primitives answer "what does the *whole graph of cogs* look like
together?"

## 1. Why a separate primitive

Per-cog `@arch_module(...)` checks fire during the cog's own
compilation — capability discipline, lifecycle integrity, and the
46-pattern catalog (`AP-001`..`AP-046`) of architectural defects. But
a cog cannot, by itself, know things like:

- Whether its `composes_with` chain forms a multi-hop cycle.
- Whether the foundation it claims is *consistent* with every
  cog it transitively reaches.
- Whether the capabilities it `requires` are *exposed* by some
  cog elsewhere in the corpus (or registered as external).
- Whether some cog two or more hops away regresses lifecycle below the
  rank this cog claims.

Each of these is an emergent property of the whole composition graph.
ATS-V models them with the `@arch_corpus(...)` attribute schema and
`verum_kernel::arch_corpus::verify_corpus` (exercised by kernel tests
and `verum audit --arch-discharges` via `arch_probe`), alongside the
whole-corpus CLI walker `verum audit --arch-corpus`. (Today
`parse_arch_corpus` has no compiler/CLI callers yet, and
`verum audit --arch-corpus` runs the per-cog anti-pattern engine over
annotated modules rather than invoking `verify_corpus` directly.) The
Verum-side surface lives in
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
the kernel-side implementation lives in
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. The four canonical corpus invariants

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

The roster size is pinned at exactly **4** (enforced by
`corpus_invariant_roster_size_invariant()` on the Verum side and
`architectural_pin_4_invariants_in_canonical_list` in the kernel; see
[cross-side-pin](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies`

The transitive closure of `composes_with` edges is a DAG. This
is per-corpus rather than per-cog because cycle detection
requires the full graph: cog `A`'s local declaration that it
composes with `B` carries no information about whether `B` (or `B`'s
transitive closure) reaches `A`.

The kernel runs depth-first cycle detection (`check_no_circular_dependencies`)
over the `composes_with` graph starting from each cog and reports a
`CorpusViolation` listing every cog participating in a cycle in
`affected_cogs` (covering both direct self-loops and multi-hop rings).

**Note**: per-cog defect [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
checks cycle participation for an individual cog against the supplied
`composes_graph`; `NoCircularDependencies` aggregates all cyclic cogs
across the corpus into a single corpus-level report.

### 2.2 `FoundationConsistency`

Every pair of cogs `(A, B)` in the corpus must inhabit compatible
foundations:

- If `A.foundation == B.foundation`, the pair is trivially consistent.
- If `A.foundation` is directly subsumed by `B.foundation` (or vice
  versa) under the canonical inclusions `Mltt → Cic` and
  `Hott → Cubical`, the pair is consistent without a bridge.
- Otherwise, `check_foundation_consistency` reports a `CorpusViolation`
  (it checks equality and direct subsumption across the corpus shapes
  without consulting `foundation_bridges` or `@framework(...)` markers;
  explicit bridges document the boundary for human and framework-axiom
  audits).

Without a bridge, refinements valid in `A`'s foundation may evaluate
incompatibly in `B`'s. Direct peer mismatches trigger
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005);
multi-hop chains trigger
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
via the transitive peer-walker (§5).

### 2.3 `NoLAbsClaim`

No cog in the corpus may declare `stratum: MsfsStratum.LAbs`. `LAbs` is
the empty absolute boundary ruled out by AFN-T α (MSFS Theorem 5.1) —
never claimable by a productive cog. Per-cog defect
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
catches the local declaration; `NoLAbsClaim` is its corpus-gate
sanity-net mirror across every cog in the registry.

### 2.4 `CapabilityClosure`

For every cog `A` in the corpus, every entry of `A.requires`
must satisfy at least one of:

- Some cog `B` in the corpus exposes the matching capability
  (`B.exposes` contains it).
- The capability is a custom capability whose tag appears in the
  baseline canonical capability ontology
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 baseline entries: `logger`,
  `metrics`, `tracing`, `config_read`, `config_admin`,
  `supervisor_spawn`, `kernel_intrinsic`, of which `config_admin` and
  `kernel_intrinsic` set `transfers_privilege: true`).

Without closure, the corpus has *unmet requirements* — a cog asks for a
capability that neither any peer cog exposes nor the baseline ontology
registers as external.

## 3. The structured diagnostic types

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

On the Rust kernel side (`verum_kernel::arch_corpus::CorpusViolation`),
the first field is named `invariant: CorpusInvariant`. `CorpusReport` is
the aggregate outcome. An empty `violations` list means the corpus
passed all four invariants:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Companion pure-data helpers in `core.architecture.corpus` include
`corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
and `corpus_report_empty`. On the CLI, `verum audit --arch-corpus` runs
whole-corpus cross-cog analysis and exits non-zero when violations are
found.

## 4. The annotation — `@arch_corpus(...)`

Where `@arch_module(...)` annotates a single cog, `@arch_corpus(...)`
is the root-level attribute schema for a multi-cog binary or library.
The kernel parser (`verum_kernel::arch_parse::parse_arch_corpus` —
currently exercised by kernel unit tests and not yet wired into the
compiler or CLI driver) parses two optional named fields into
`verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` selecting which invariants
  to check (omitting it or passing `[]` defaults to all four baseline
  invariants).
- **`foundation_bridges`** — list of two-element `(peer_cog,
  framework_corpus_label)` tuples authorising cross-foundation
  composition for the named peer.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Passing unrecognised field names to `@arch_corpus(...)` produces
`ArchParseError.UnknownField`. When `invariants` is omitted, the full
canonical 4-invariant roster applies by default.

## 5. Transitive peer-walker (AP-019 / AP-024)

Two anti-patterns in the 46-pattern catalog perform **multi-hop** corpus
analysis — they fire when a `composes_with` chain of length `≥ 2`
reaches a cog that violates the predicate, complementing the single-hop
checks `AP-005` and `AP-009`:

| Anti-pattern | Predicate (depth ≥ 2) | Resolver |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` and neither directly subsumes the other | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` along the chain | `resolve_transitive_lifecycle_regressions` |

The shared graph-theoretic primitive lives in
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
as a depth-first walker exposing `for_each_transitive_peer`:

| Parameter | Role |
|-----------|------|
| `start`    | The starting cog name (`&str`). |
| `registry` | The cog shape registry (`&BTreeMap<String, Shape>`), keyed by name. |
| `visit`    | A callback invoked once per reachable peer, returning `ControlFlow<()>`. |

The walker emits `PeerVisit { path, shape }` for every reachable cog at
depth `≥ 1` (`start` itself is not emitted), with `path` recording the
chain from `start` to the visited cog inclusive. Per-AP resolvers filter
by `visit.depth() >= 2` (equivalent to `path.len() >= 3`, since depth 1
is already covered by `AP-005` and `AP-009`).

### 5.1 Why a shared walker

Consolidating DFS traversal, cycle deduplication, and depth bounding
into one kernel module prevents drift across multi-hop checks:

- **Consistent cycle semantics** — every transitive checker shares the
  same visited-set deduplication.
- **Shared depth bound** — one `MAX_TRANSITIVE_DEPTH` constant bounds
  all transitive walks.
- **Single reuse point** — additional multi-hop checks (such as
  multi-hop `AP-022 CapabilityLaundering` analysis) build on
  `for_each_transitive_peer` rather than duplicating DFS logic.

### 5.2 Cycle prevention

`composes_with` graphs should be acyclic (`AP-003` and
`NoCircularDependencies` enforce acyclicity). The walker still defends
against cycles when `AP-003` has not yet fired or the registry is
partially populated: each visited cog name is recorded in a
`BTreeSet<String>`, and revisiting any seen cog short-circuits.

### 5.3 Depth bound

`MAX_TRANSITIVE_DEPTH = 32` clamps recursion depth on adversarial or
degenerate graphs. When `path.len() >= MAX_TRANSITIVE_DEPTH`, the walker
stops descending further along that branch and continues the remaining
walk without emitting deeper visits.

## 6. Cross-foundation bridges — `@framework(...)`

When a corpus mixes foundations that do not stand in a canonical
subsumption relation (for example `Foundation.ZfcTwoInacc` and
`Foundation.Cic`), the bridge citation is recorded on the bridging
declaration with `@framework(bridge_corpus, "...")`, while cross-tier
transitions use the dedicated `@bridge_tier(from: ..., to: ...)`
attribute:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Attribute / flavour | Discharges / marks | Notes |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Foundation bridge citation | Enumerated by `verum audit --framework-axioms`; names the cited interpretation functor without re-proving it in the kernel (does not suppress `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Corpus-level `(peer_cog, corpus_label)` bridge list | Parsed by `verum_kernel::arch_parse::parse_arch_corpus` (kernel unit-tested; not yet wired into compiler/CLI checks) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Cross-tier call annotation | Parsed by `verum_kernel::arch_parse::parse_bridge_tier` (not yet consulted by `check_tier_mixing`) |
| `@framework(ats_v, "...")` | ATS-V kernel-discharge citation | Documents the kernel-side discharge contract |

`@framework(...)` markers record the trusted boundary transparently so
auditors (or external proof artefacts under
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
can review every cross-foundation commitment via
`verum audit --framework-axioms` and `verum audit --foundation-profiles`.

## 7. Per-cog discipline that closes the corpus

Several per-cog ATS-V annotations are load-bearing for corpus
checks even though they declare per-cog facts:

| Per-cog declaration | Corpus closure that consumes it |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` graph edge + transitive peer-walker |
| `foundation: F` | `FoundationConsistency` per-pair check + `AP-019` |
| `stratum: S` | `NoLAbsClaim` filter (rejects `LAbs`) |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` producer/consumer pairing |
| `lifecycle: L` | `AP-024` transitive lifecycle-regression chain analysis |

This is the leverage of ATS-V: every per-cog claim feeds directly into
corpus-level invariants. Individual cogs declare only their local
`ModuleShape`; the corpus checker derives cross-cog properties from the
registry.

## 8. Composition with @arch_module

Each cog in a multi-cog corpus declares its per-cog intent via
`@arch_module(...)`; the corpus root declares cross-cog discipline via
`@arch_corpus(...)`. The two compose *by aggregation*:

```verum
// per-cog (every cog in the corpus has one)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// corpus-root (one per binary/library)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

During compilation, the ATS-V phase runs
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` per module,
producing `AntiPatternViolation` diagnostics carrying stable
`ATS-V-AP-NNN` codes. At the kernel-corpus level,
`verum_kernel::arch_corpus::verify_corpus(...)` (exercised by
`arch_probe` under `verum audit --arch-discharges` and kernel unit
tests) evaluates all four `CorpusInvariant` checks over a shape
registry and emits structured `CorpusViolation` records carrying the
invariant tag (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"`, or `"capability_closure"`).

## 9. Audit-bundle integration

Both per-cog and cross-cog checks surface through `verum audit`:

- **`verum audit --arch-corpus`** walks every annotated `.vr` file,
  aggregates resolved `mount` edges into `composes_graph`, runs the
  anti-pattern checker with mounted peers, peer tiers/foundations/lifecycles,
  and transitive peer resolution (it does not invoke `verify_corpus` or
  populate unwired body-walk fields), and writes
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** dispatches the 20 ATS-V
  kernel-discharge intrinsics (including `kernel_arch_corpus_verify`,
  which runs `verify_corpus` via `arch_probe`) and writes
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** runs the audit gate suite and records
  run-bound diagnostics in `target/audit-reports/bundle.json`.

A clean `CorpusReport` (`corpus_report_is_load_bearing(r) == true`) and
zero violations in `verum audit --arch-corpus` establish the checked
cross-cog architectural properties.

## 10. Self-application — the corpus types itself

The cog `core.architecture.corpus` *itself* declares
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. The corpus that
includes the corpus checker is checked by the corpus checker. This is
the [self-application](../self-application.md) discipline: ATS-V types
its own implementation with the same machinery it offers user code. The
four canonical invariants apply to `core.architecture.corpus` as much as
to any user cog:

- **`NoCircularDependencies`** — `core.architecture.corpus` does not
  compose with anything that transitively re-imports it.
- **`FoundationConsistency`** — every transitive peer of
  `core.architecture.corpus` uses `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` declares `LFnd`, not
  `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` requires no
  unproduced capability.

## 11. Cross-reference

- [Anti-pattern catalog overview](../anti-patterns/overview.md)
- [Capability primitive — AT-1 ontology](./capability.md)
- [Cross-side pin tests](../cross-side-pin.md)
- [Operationalisation surface](../operationalisation.md)
- [Self-application](../self-application.md)
- [Adversarial threat modelling](../red-team.md)
