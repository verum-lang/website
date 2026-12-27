---
sidebar_position: 16
title: Foreign-system import
description: "Verum documentation: Foreign-system import."
---

# `verum foreign-import` — Read Coq / Lean 4 / Mizar / Isabelle theorems

`verum foreign-import` reads a Coq, Lean 4, Mizar, or Isabelle source
file and emits a Verum `.vr` declaration skeleton for each extracted
statement, attributed back to the original source file and line via
`@framework(<tag>, "<source>:<line>")`.

Theorem, lemma, and corollary skeletons are emitted with a placeholder
`proof by axiom;` body. You then translate each foreign statement
(preserved as comments) into a Verum proposition and replace
`proof by axiom;` with a Verum proof — or leave the declaration
admitted and treat the foreign system as the trust boundary. Either
way, the **citation chain is preserved**: `verum audit --framework-axioms`
surfaces every foreign-attributed declaration in the corpus.

## Quick Start {#quick-start}

Define a C-ABI-compatible `@repr(C)` header struct with fixed-width unsigned
fields (`UInt32`) and validate its layout values directly in Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Mental model

A Verum corpus and a foreign corpus describe the same theorems from
different foundational angles. Importing makes a foreign theorem
inventory **reachable from Verum source**: a Lean 4
`Mathlib.Algebra.Group.Basic` file becomes a `.vr` file with one
Verum declaration skeleton per extracted Lean theorem, ready to be
(a) translated and discharged with a Verum proof, or (b) kept as a
foreign-attributed admission with Lean as the explicit trust boundary.

## Subcommand

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` system tag

Canonical names, accepted aliases, and emitted `@framework` tags:

| Canonical | Aliases | Source extension | Emitted `@framework` tag |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Only these four systems ship a statement importer (`verum foreign-import`
does not import Agda, Dedukti, or Metamath source files).

### `--format`

| Format | Output |
|---|---|
| `skeleton` (default) | A complete `.vr` source you can copy into your project. |
| `json` | Structured payload for tooling — every imported theorem listed with `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Human-readable count + name list. |

### `--out`

Without `--out` the output goes to stdout.  With `--out <PATH>` it
is written to disk.

## Examples

### Importing a Coq file

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Editing imported axiom declarations"}
In the Verum grammar (`axiom_decl`), an `axiom` declaration terminates
directly with `;` and does **not** take a `proof by` clause (only
`theorem`, `lemma`, and `corollary` declarations take proof bodies).
The current skeleton emitter appends `proof by axiom;` uniformly to
all emitted declarations — including `public axiom` skeletons — and
refers to `@axiom` in its generated header comment (Verum has no
`@axiom` attribute; `axiom` is a bare declaration keyword). When
compiling an imported file that contains `public axiom` entries,
remove the trailing `proof by axiom;` clause so each `axiom` ends
with `;`.
:::

You then translate the original Coq statements (preserved as
comments) into Verum propositions and replace `proof by axiom;` on
theorems and lemmas with a Verum tactic body.

### Importing a Lean 4 / Mathlib file

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr now contains one skeleton
# Verum declaration per extracted Mathlib item, attributed via
# @framework(lean_mathlib4, "<source>:<line>").
```

### JSON output for tooling

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Summary output

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Per-system extraction contract

The importers extract **statements** (declaration kind, name, scope
path, source line, and verbatim foreign statement text); proof bodies
are not translated and are emitted as `proof by axiom;` placeholders
(with `Definition` / `def` items mapped to opaque `axiom` skeletons).
Statement-level extraction populates a Verum corpus with the foreign
theorem inventory; full proof-term translation is not implemented.

### Coq

Recognises top-level keywords `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`.  Statement runs from the `:` after the name
to the terminating `.` (Coq's statement terminator).  `(* ... *)`
comments are stripped before extraction.

### Lean 4

Recognises `theorem` / `lemma` / `axiom` / `def`.  Statement runs
from `:` after the name to `:=` (the proof separator).  Stops at
end-of-line if there's no `:=` (axioms).  `-- ...` line comments
are stripped before extraction.

### Mizar

Recognises `theorem` / `definition`.  Statement runs to the next
`;` (Mizar's statement terminator).  `:: ...` line comments are
stripped before extraction.

### Isabelle/HOL

Recognises `theorem` / `lemma` / `axiomatization`.  Statement
extends until the next `proof` / `by` / `apply` keyword (where the
proof body begins).  `(* ... *)` block comments are stripped before
extraction.

## Validation contract — `verum foreign-import` {#validation-contract}

| Rule | Error |
|---|---|
| `--from` not in canonical / alias list | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` not `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Source file does not exist | I/O error reported on stderr, non-zero exit. |

## Reproducibility envelope

The `@framework(<system>, "<source>:<line>")` attribution survives
into Verum's audit pipeline: `verum audit --framework-axioms` lists
every imported theorem grouped by source system, so reviewers see
exactly which theorems Verum is delegating to which foreign
foundation.  Combined with the auto-paper generator, your published
artefacts cite the foreign-system source as a first-class trust
boundary.

## Relationship to `verum export`

`verum foreign-import` is a **one-way statement-import workflow** from
external Coq, Lean 4, Mizar, and Isabelle files into Verum `.vr`
skeletons:

```text
   foreign source                 Verum corpus                    Verum native check
   (Coq / Lean 4 /                (.vr skeleton with              (verum verify /
    Mizar / Isabelle)              @framework attribution)         native proof replay)
       │                              │                                │
       │  verum foreign-import        │  translate statement &         │
       └────────────────────────────► │  replace `proof by axiom;` ──► │
```

It does **not** currently form a bidirectional round-trip loop with
`verum export`. `verum export` enables `typed-ir` and `owl2-fs` and
**refuses** foreign proof targets (`coq`, `lean`, `dedukti`, `agda`,
and `metamath`) before creating output files because exact
statement-preserving proof translation to those targets is not yet
implemented. See
**[Verification → proof export](/docs/verification/proof-export)**
for the export boundaries and
**[Native proof replay](/docs/tooling/native-proof-replay)** for
re-checking translated proofs natively in Verum.

## CI usage

```bash
# Daily Mathlib import: pull the latest Mathlib, regenerate Verum
# axiom skeletons, run `verum audit --framework-axioms` to see the
# delta from yesterday's import.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Cross-references

- **[Verification → proof export](/docs/verification/proof-export)**
  — current export boundaries (`verum export` enables `typed-ir` and
  `owl2-fs` and refuses foreign proof targets `coq`, `lean`, `dedukti`,
  `agda`, and `metamath` before writing).
- **[Verification → framework axioms](/docs/verification/framework-axioms)**
  — what `@framework(...)` attribution means and how the audit
  surfaces consume it.
- **[Auto-paper generator](/docs/tooling/auto-paper)** — every
  imported theorem appears in the rendered paper with its
  source-system attribution.
- **[Verification → proof corpora](/docs/verification/proof-corpora)**
  — corpus-level conventions (file layout, attribution, hygiene).
