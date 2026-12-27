---
sidebar_position: 16
title: Import aus Fremdsystemen
description: "Verum-Dokumentation: Import aus Fremdsystemen."
locale: "de"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/de/docs/tooling/foreign-import"
---

# `verum foreign-import` — Theoreme aus Coq / Lean 4 / Mizar / Isabelle einlesen {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` liest eine Quelldatei aus Coq, Lean 4, Mizar oder Isabelle
ein und gibt für jede extrahierte Aussage ein Verum-`.vr`-Deklarationsskelett
aus, das über `@framework(<tag>, "<source>:<line>")` auf die Originaldatei und
-zeile zurückgeführt wird.

Theorem-, Lemma- und Korollar-Skelette werden mit einem Platzhalter-Rumpf
`proof by axiom;` ausgegeben. Sie übersetzen anschließend jede fremde Aussage
(als Kommentar erhalten) in eine Verum-Proposition und ersetzen `proof by axiom;`
durch einen Verum-Beweis — oder belassen die Deklaration als zugelassen
(admitted) und behandeln das Fremdsystem als Vertrauensgrenze. In beiden Fällen
bleibt die **Zitationskette erhalten**: `verum audit --framework-axioms` weist
jede fremdattributierte Deklaration im Korpus aus.

## Schnellstart {#quick-start}

Definieren Sie eine C-ABI-kompatible `@repr(C)`-Header-Struktur mit vorzeichenlosen
Feldern fester Breite (`UInt32`) und validieren Sie deren Layout-Werte direkt in Verum:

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

## Mentales Modell {#mental-model}

Ein Verum-Korpus und ein Fremdkorpus beschreiben dieselben Theoreme aus
unterschiedlichen grundlagentheoretischen Blickwinkeln. Der Import macht ein
fremdes Theorem-Inventar **aus Verum-Quelltext heraus erreichbar**: Eine
Lean-4-Datei `Mathlib.Algebra.Group.Basic` wird zu einer `.vr`-Datei mit einem
Verum-Deklarationsskelett pro extrahiertem Lean-Theorem — bereit, entweder (a)
übersetzt und mit einem Verum-Beweis entladen oder (b) als fremdattributierte
Zulassung mit Lean als expliziter Vertrauensgrenze beibehalten zu werden.

## Unterbefehl {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### System-Tag `--from` {#from-system-tag}

Kanonische Namen, akzeptierte Aliase und ausgegebene `@framework`-Tags:

| Kanonisch | Aliase | Quellendung | Ausgegebenes `@framework`-Tag |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Nur diese vier Systeme liefern einen Aussagen-Importer (`verum foreign-import`
importiert keine Quelldateien aus Agda, Dedukti oder Metamath).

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

:::warning{title="Importierte Axiom-Deklarationen bearbeiten"}
In der Verum-Grammatik (`axiom_decl`) endet eine `axiom`-Deklaration direkt
mit `;` und nimmt **keine** `proof by`-Klausel entgegen (nur `theorem`-,
`lemma`- und `corollary`-Deklarationen besitzen Beweisrümpfe). Der aktuelle
Skelett-Emitter hängt `proof by axiom;` einheitlich an alle ausgegebenen
Deklarationen an — einschließlich `public axiom`-Skeletten — und verweist im
generierten Kopfkommentar auf `@axiom` (Verum kennt kein `@axiom`-Attribut;
`axiom` ist ein reines Deklarationsschlüsselwort). Entfernen Sie beim
Kompilieren einer importierten Datei, die `public axiom`-Einträge enthält, die
nachgestellte `proof by axiom;`-Klausel, sodass jedes `axiom` mit `;` endet.
:::

Anschließend übersetzen Sie die ursprünglichen Coq-Aussagen (als Kommentare
erhalten) in Verum-Propositionen und ersetzen `proof by axiom;` bei Theoremen
und Lemmata durch einen Verum-Taktikrumpf.

### Import einer Lean-4-/Mathlib-Datei {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr enthält nun ein Verum-Deklarationsskelett
# pro extrahiertem Mathlib-Eintrag, attribuiert über
# @framework(lean_mathlib4, "<source>:<line>").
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

Die Importer extrahieren **Aussagen** (Deklarationsart, Name, Gültigkeitsbereichspfad,
Quellzeile und wörtlicher fremder Aussagetext); Beweisrümpfe werden nicht
übersetzt und als `proof by axiom;`-Platzhalter ausgegeben (wobei
`Definition`-/`def`-Einträge auf opake `axiom`-Skelette abgebildet werden).
Die Extraktion auf Aussagenebene füllt einen Verum-Korpus mit dem Bestand
fremder Theoreme; eine vollständige Übersetzung von Beweistermen ist nicht
implementiert.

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

## Verhältnis zu `verum export` {#relationship-to-verum-export}

`verum foreign-import` ist ein **unidirektionaler Aussagen-Import-Workflow**
aus externen Coq-, Lean-4-, Mizar- und Isabelle-Dateien in Verum-`.vr`-Skelette:

```text
   Fremdquelle                    Verum-Korpus                    Native Verum-Prüfung
   (Coq / Lean 4 /                (.vr-Skelett mit                (verum verify /
    Mizar / Isabelle)              @framework-Attribution)         natives Proof-Replay)
       │                              │                                │
       │  verum foreign-import        │  Aussage übersetzen &          │
       └────────────────────────────► │  `proof by axiom;` ersetzen ─► │
```

Der Befehl bildet derzeit **keine** bidirektionale Roundtrip-Schleife mit
`verum export`. `verum export` aktiviert `typed-ir` und `owl2-fs` und
**lehnt** fremde Beweisziele (`coq`, `lean`, `dedukti`, `agda` und `metamath`)
ab, bevor Ausgabedateien erzeugt werden, weil eine exakte aussageerhaltende
Beweisübersetzung in diese Ziele noch nicht implementiert ist. Siehe
**[Verifikation → Beweisexport](/de/docs/verification/proof-export)** zu den
Exportgrenzen und
**[Natives Proof-Replay](/de/docs/tooling/native-proof-replay)** für das
erneute native Prüfen übersetzter Beweise in Verum.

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
  — aktuelle Exportgrenzen (`verum export` aktiviert `typed-ir` und
  `owl2-fs` und lehnt die fremden Beweisziele `coq`, `lean`, `dedukti`,
  `agda` und `metamath` vor dem Schreiben ab).
- **[Verifikation → Framework-Axiome](/de/docs/verification/framework-axioms)**
  — was die `@framework(...)`-Attribution bedeutet und wie die Audit-Oberflächen
  sie auswerten.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — jedes importierte
  Theorem erscheint im gerenderten Paper mit seiner Quellsystem-Attribution.
- **[Verifikation → Beweiskorpora](/de/docs/verification/proof-corpora)**
  — Konventionen auf Korpusebene (Dateistruktur, Attribution, Hygiene).
