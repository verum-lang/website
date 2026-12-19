---
sidebar_position: 16
title: Import aus Fremdsystemen
description: "Verum-Dokumentation: Import aus Fremdsystemen."
locale: "de"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/de/docs/tooling/foreign-import"
---

# `verum foreign-import` — Theoreme aus Coq / Lean4 / Mizar / Isabelle einlesen {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` ist das **Gegenstück zum formatübergreifenden Export**.
Der Befehl liest eine Quelldatei aus Coq / Lean4 / Mizar / Isabelle ein und gibt
ein Verum-`.vr`-Skelett mit einer `@axiom`-Deklaration pro importiertem
Theorem aus, die über `@framework(<system>, "<source>:<line>")` auf die
Originalquelle zurückgeführt wird.

Der Benutzer oder die LLM-Taktik füllt anschließend den Beweisrumpf mit
Verum-Taktiken aus oder behält `@axiom` bei und behandelt das Fremdsystem als
Vertrauensgrenze. In beiden Fällen bleibt die **Zitationskette erhalten**:
`verum audit --framework-axioms` weist jedes fremdattributierte Theorem im
Korpus aus.

## Mentales Modell {#mental-model}

Ein Verum-Korpus und ein Fremdkorpus beschreiben dieselben Theoreme aus
unterschiedlichen grundlagentheoretischen Blickwinkeln. Der Import macht den
Fremdkorpus **aus Verum-Quelltext heraus erreichbar**: Eine Lean4-Datei
`Mathlib.Algebra.Group.Basic` wird zu einer `.vr`-Datei mit einem
Verum-Theoremskelett pro Lean-Theorem — bereit, entweder (a) mit einer
Verum-Taktik entladen oder (b) über `@axiom` unter Beibehaltung von Lean als
Vertrauensgrenze zugelassen zu werden.

## Unterbefehl {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### System-Tag `--from` {#from-system-tag}

Kanonische Namen und Aliase:

| Kanonisch | Aliase | Quellendung |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Format | Ausgabe |
|---|---|
| `skeleton` (Standard) | Ein vollständiger `.vr`-Quelltext, den Sie in Ihr Projekt kopieren können. |
| `json` | Strukturierte Nutzdaten für Tooling — jedes importierte Theorem mit `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Menschenlesbare Anzahl + Namensliste. |

### `--out` {#out}

Ohne `--out` geht die Ausgabe auf `stdout`. Mit `--out <PATH>` wird sie auf
die Festplatte geschrieben.

## Beispiele {#examples}

### Import einer Coq-Datei {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

Anschließend übersetzen Sie die ursprünglichen Coq-Aussagen (als Kommentare
erhalten) in Verum-Propositionen und ersetzen `proof by axiom` durch einen
Verum-Taktikrumpf.

### Import einer Lean4-/Mathlib-Datei {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr enthält nun eine `@axiom`-Verum-Deklaration
# pro Mathlib-Theorem, mit Verweis auf die ursprünglichen Zeilennummern.
```

### JSON-Ausgabe für Tooling {#json-output-for-tooling}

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

### Zusammenfassungsausgabe {#summary-output}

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

## Extraktionsvertrag je System {#per-system-extraction-contract}

Die V0-Importer extrahieren **Aussagen** (Signatur + Proposition);
Beweisrümpfe werden als `@axiom` zugelassen. Die Extraktion auf Aussagenebene
genügt, um einen Verum-Korpus mit dem Bestand fremder Theoreme zu füllen; die
vollständige Übersetzung von Beweisternen ist ein Folgeschritt.

### Coq {#coq}

Erkennt die Top-Level-Schlüsselwörter `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Die Aussage reicht vom `:` nach dem Namen bis zum
abschließenden `.` (Coqs Aussage-Trennzeichen). `(* ... *)`-Kommentare werden
vor der Extraktion entfernt.

### Lean 4 {#lean-4}

Erkennt `theorem` / `lemma` / `axiom` / `def`. Die Aussage reicht vom `:` nach
dem Namen bis `:=` (dem Beweistrenner). Endet am Zeilenende, wenn kein `:=`
vorhanden ist (Axiome). `-- ...`-Zeilenkommentare werden vor der Extraktion
entfernt.

### Mizar {#mizar}

Erkennt `theorem` / `definition`. Die Aussage reicht bis zum nächsten `;`
(Mizars Aussage-Trennzeichen). `:: ...`-Zeilenkommentare werden vor der
Extraktion entfernt.

### Isabelle/HOL {#isabelle-hol}

Erkennt `theorem` / `lemma` / `axiomatization`. Die Aussage erstreckt sich bis
zum nächsten Schlüsselwort `proof` / `by` / `apply` (wo der Beweisrumpf
beginnt). `(* ... *)`-Blockkommentare werden vor der Extraktion entfernt.

## Validierungsvertrag — `verum foreign-import` {#validation-contract}

| Regel | Fehler |
|---|---|
| `--from` nicht in kanonischer / Alias-Liste | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` nicht `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Quelldatei existiert nicht | E/A-Fehler auf `stderr`, Exit-Code ungleich null. |

## Reproduzierbarkeitsrahmen {#reproducibility-envelope}

Die Attribution `@framework(<system>, "<source>:<line>")` bleibt bis in
Verums Audit-Pipeline erhalten: `verum audit --framework-axioms` listet jedes
importierte Theorem gruppiert nach Quellsystem auf, sodass Gutachter genau
erkennen, welche Theoreme Verum an welche fremde Grundlage delegiert. In
Kombination mit dem Auto-Paper-Generator zitieren Ihre veröffentlichten
Artefakte die Fremdsystem-Quelle als erstklassige Vertrauensgrenze.

## Bidirektionale Reproduzierbarkeit {#bidirectional-reproducibility}

Zusammen mit `verum export` schließt dieser Befehl die grundlagenneutrale
Schleife:

```text
   Fremdquelle                    Verum-Korpus                   Fremdziel
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum-seitiger Beweisrumpf
                                      │  (oder als @axiom beibehalten)
```

Ein in Verum bewiesenes Theorem lässt sich nach Lean exportieren; ein in Lean
bewiesenes Theorem lässt sich nach Verum importieren und von Verums Kernel
(neu) beweisen. Eine Abweichung an irgendeinem Schritt weist auf einen Fehler
in der Kette hin — die **systemübergreifende Konsistenzprüfung** nutzt die
Roundtrip-Identität, um Fehler in einem der beiden Kernel aufzuspüren.

## Einsatz in CI {#ci-usage}

```bash
# Täglicher Mathlib-Import: neueste Mathlib holen, Verum-Axiomskelette
# neu erzeugen, `verum audit --framework-axioms` ausführen, um das Delta
# zum gestrigen Import zu sehen.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Querverweise {#cross-references}

- **[Verifikation → Beweisexport](/de/docs/verification/proof-export)**
  — die Gegenrichtung (Verum → Fremdsystem).
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)**
  — was die `@framework(...)`-Attribution bedeutet und wie die Audit-Oberflächen
  sie auswerten.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — jedes importierte
  Theorem erscheint im gerenderten Paper mit seiner Quellsystem-Attribution.
- **[Verifikation → Beweiskorpora](/de/docs/verification/proof-corpora)**
  — Konventionen auf Korpusebene (Dateistruktur, Attribution, Hygiene).
