---
sidebar_position: 9
title: Proof Export
description: "Supported export formats, foreign proof target refusal, output paths, provenance sidecars, and admission requirements for verum export."
---

# Proof Export

`verum export` (and its alias `verum export-proofs`) provides two enabled
export targets — **versioned typed IR** (`typed-ir`) and **OWL 2
Functional-Style Syntax** (`owl2-fs`) — while **refusing** foreign proof
targets (`lean`, `coq`, `dedukti`, `agda`, and `metamath`) fail-closed before
discovering or creating any output files.

:::warning{title="Foreign proof targets are refused before file I/O"}
The project exporter does not yet preserve the exact typed source statement
through to external proof-assistant renderers. Printing `axiom name : Prop`,
`sorry`, `Admitted`, `postulate`, or `$= ? $.` would not establish the source
statement, and a source citation or provenance sidecar cannot repair a missing
translation. Requesting `lean`, `coq`, `dedukti`, `agda`, or `metamath` exits
with code `106` (`FeatureNotImplemented`) and leaves any existing user-selected
output untouched.
:::

## Quick start {#quick-start}

Verify a clean arithmetic theorem locally before exporting its typed proof IR with `verum export --to typed-ir` (or alias `verum export-proofs`):

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## Command synopsis

Both `verum export` and `verum export-proofs` route through the same
implementation in `crates/verum_cli/src/commands/export.rs`:

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| Flag / Argument | Required | Behavior |
|---|---|---|
| `--to <FORMAT>` | Yes | Selects the target format (see target table below). |
| `[FILE]` | For `typed-ir` only | Single `.vr` source file to type-check and export. Unused by `owl2-fs`, which walks the project rooted at `Verum.toml`. |
| `-o`, `--output <PATH>` | No | Destination file path. Defaults to `<source>.vtir` for `typed-ir` and `certificates/owl2-fs/export.ofn` for `owl2-fs`. Parent directories are created automatically. |
| `--with-provenance` | No | For `owl2-fs`, writes an attribution sidecar at `<output>.provenance.json`. Ignored by `typed-ir`. Does not enable refused foreign proof targets and carries no proof authority. |

## Target formats

| Target (`--to`) | Accepted aliases | Extension | Status | Default output path | Exit behavior |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | Enabled | `<source>.vtir` | `0` on checked export; non-zero if type checking fails or `<FILE>` is omitted |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | Enabled | `certificates/owl2-fs/export.ofn` | `0` on export; non-zero if no manifest is found or file I/O fails |
| `lean` | `lean4` | `.lean` | Refused | None written | `106` (`FeatureNotImplemented`) |
| `coq` | `v` | `.v` | Refused | None written | `106` (`FeatureNotImplemented`) |
| `dedukti` | `dk` | `.dk` | Refused | None written | `106` (`FeatureNotImplemented`) |
| `agda` | — | `.agda` | Refused | None written | `106` (`FeatureNotImplemented`) |
| `metamath` | `mm` | `.mm` | Refused | None written | `106` (`FeatureNotImplemented`) |

Any unrecognized format name (for example `isabelle`) is rejected at argument
parsing with an invalid-argument diagnostic and exit code `1`.

## Exporting typed IR (`--to typed-ir`)

`typed-ir` emits a canonical, versioned, self-describing JSON serialization of
a single checked Verum module (`verum_compiler::typed_export`, schema
`verum-typed-ir` version `2.0.0`) after front-end type checking and before
bytecode or native lowering.

```bash
# Default output: src/main.vtir
verum export --to typed-ir src/main.vr

# Explicit output path
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### Contract and canonical bytes

1. **Checked-before-export.** The front end runs full parse, registration, and
   type inference (`check_only`) before building the artifact. A file with any
   type error is rejected and writes no `.vtir` file.
2. **Explicit schema boundary.** Wire types are converted explicitly rather
   than serialized directly from internal AST structures.
3. **Byte-determinism.** Maps use sorted keys, declarations are sorted by name,
   nested items preserve source order, and output is pretty-printed JSON with a
   trailing newline. No timestamps, absolute filesystem paths, or environment
   values enter the file.
4. **Structured expressions with lossless fallback.** Contracts (`requires`,
   `ensures`, `decreases`), attributes, and bodies are emitted structurally
   where covered, falling back to an explicit `Opaque { source }` node rendered
   by the canonical pretty printer for uncovered forms.
5. **Verbatim attributes.** Attributes are preserved with their names and
   source-rendered arguments so external backends can key on them.

Representative top-level envelope:

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## Exporting OWL 2 ontologies (`--to owl2-fs`)

`owl2-fs` walks all `.vr` files under the current project manifest directory
(skipping hidden directories, `target/`, and `node_modules/`), builds the
canonical `Owl2Graph` shared with `verum audit --owl2-classify`, and writes a
W3C OWL 2 Functional-Style Syntax `.ofn` document sorted for deterministic CI
diffs.

```bash
# Default output: certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# Custom output path plus provenance sidecar (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

See [OWL 2 integration](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)
for the exact attribute-to-axiom mapping, base IRI rules, and round-trip
workflow with `verum import --from owl2-fs`.

### Provenance sidecar (`--with-provenance`)

When `--with-provenance` is passed with `--to owl2-fs`, Verum writes
`<output>.provenance.json` alongside the `.ofn` file.
Each entry records declaration attribution discovered during the project walk:

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

The sidecar covers top-level axioms, theorems, lemmas and corollaries in the discovered source files. With `--with-provenance`, a file traversal or parse error, a malformed `@framework` marker on any of these declarations or an ambiguous source range stops the export before either output file is written.

| Sidecar field | Meaning |
|---|---|
| `schema_version` | If any declaration has multiple `@framework` markers, the entire file uses version `2`. Otherwise it uses version `1`. |
| `target_format` | Canonical target string (`"owl2-fs"`). |
| `declaration_count` | Number of collected `axiom`, `theorem`, `lemma`, and `corollary` declarations. |
| `declarations[].name`, `kind`, `source_file` | Declared identifier, keyword kind, and manifest-relative path. |
| `declarations[].framework_name`, `framework_citation` | Both fields describe the sole marker. With zero or multiple markers both are `null`. |
| `declarations[].frameworks` | Version `2` only. Every entry lists all `{name, citation}` pairs in source order, including repeats and unknown names. An unmarked declaration has `[]`. |
| `declarations[].discharge_strategy` | Always `"statement_only"` — indicates attribution metadata without a lowered proof term. |
| `declarations[].obligation_hash`, `proof_term` | Reserved fields (`null`); provenance does not certify or replay proofs. |

## Refusal of foreign proof targets

Invoking `verum export` or `verum export-proofs` with `lean`, `coq`, `dedukti`,
`agda`, or `metamath` fails immediately before scanning project files or
modifying the filesystem:

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

Repeating the command never overwrites an existing artifact and never replaces
it with an admitted scaffold. Any historical scaffolds stored elsewhere remain
unverified migration inputs rather than proof certificates.

## Distinct artifacts

| Artifact | Meaning |
|---|---|
| `verum-native/1` judgment | Exact native statement and certificate replayed by the portable checker |
| `verum-native-funext/1` judgment | Native replay under explicitly selected dependent function extensionality |
| `verum-source-pi-id/1` carrier | Actual source plus selected declaration, elaborated under an explicit logical profile |
| `verum-source-finite/1` carrier | Actual finite function body and contracts, elaborated into an all-input native judgment |
| `.vproof` | Minimal closed certificate accepted by `verum check-proof` under its own input contract |
| `SmtCertificate` | Untrusted solver envelope carrying opaque trace bytes and an obligation hash; refused by `replay_smt_cert` with `UnsupportedSmtCertificate` |
| Typed IR (`.vtir`) | Canonical checked program representation (`verum-typed-ir` v`2.0.0`), not a foreign theorem proof |
| OWL 2 output (`.ofn`) | Ontology representation emitted from `@owl2_*` attributes, not a proof of source contracts |
| Provenance sidecar (`.provenance.json`) | Source and `@framework(...)` attribution metadata, not a theorem certificate |

## Retained foreign renderers vs. enabled admission paths

The internal foreign renderers retained in the codebase are implementation
components exercised by rendering regression controls, not enabled project
proof-admission paths. Supported applications preserve every explicit argument,
and renderers refuse intermediate propositions, scoped bindings, or generic
instantiations they cannot faithfully translate rather than dropping those
steps to prove only a final conclusion.

Formatting checks alone do not establish target-checker acceptance. A targeted
independent Lean control checks an actual rendered application and rejects the
same application with an altered argument, without claiming general translation
soundness.

For source and native proof checking, use the
[knowledge-system profile](./knowledge-systems.md) or the explicit
[finite source-function profile](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Conditions for enabling a proof target

Enabling a foreign proof target as a project certificate exporter requires all
of the following:

1. **Full statement preservation.** Binders, universe levels, dependent types,
   premises, definitions, and admitted axioms must translate faithfully without
   collapsing statements to bare `Prop` placeholders.
2. **Inhabited proof terms.** A proof term must inhabit its translated
   statement; a proposition statement is not its own proof.
3. **Target checker replay.** The target checker must replay the emitted term
   with no undeclared assumption or admitted hole.
4. **Retained provenance and outcomes.** Source identities, target identities,
   and checker outcomes must be recorded alongside the certificate.

Proof preservation is weaker than conservativity, faithfulness, or equivalence
of foundations. Each stronger metatheoretic property requires its own proof; a
framework label cannot establish any of them.

## Implementation and related documentation

- Project export admission gate:
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- Typed-IR serializer:
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- Independent source elaborator:
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI verification workflow](./cli-workflow.md): exit codes (`101`, `105`, `106`) and command contracts.
- [Knowledge-system profile](./knowledge-systems.md): reproducible native and source-linked replay.
- [OWL 2 integration](./owl2.md): Functional-Style Syntax export and import workflow.
