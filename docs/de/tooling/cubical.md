---
sidebar_position: 22
title: "Cubical- / HoTT-Katalog"
description: "Verum-Dokumentation: Cubical- / HoTT-Katalog."
locale: "de"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/de/docs/tooling/cubical"
---

# `verum cubical` — Katalog für kubische Typentheorie + HoTT-Primitive {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum ist grundlagenneutral: klassische Logik, kubische Typentheorie und
HoTT koexistieren allesamt unter korpusspezifischen Schaltern. Diese Seite behandelt
das **typisierte Primitiv-Inventar** für die Cubical- / HoTT-Schicht —
die Bausteine, die der Kernel prüft und die Beweise zitieren,
wenn sie Pfadinduktion, Transport, Glue oder Univalenz benötigen.

## Schnellstart {#quick-start}

Konstruieren Sie einen Reflexivitätszeugen `refl(x)` vom Typ `HottPath<T>(x, x)` aus
`core.math.hott` in einem ausführbaren Modul:

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## Mentales Modell {#mental-model}

Die kubische Typentheorie ersetzt propositionale Gleichheit durch **typisierte
Pfade**. Ein Pfad zwischen `x` und `y` in `A` ist ein typisiertes Objekt vom
Typ `Path A x y`. Funktionen wirken funktoriell auf Pfade (`ap`),
Pfade lassen sich invertieren (`sym`) und komponieren (`trans`), und ein
universeller Eliminator (`J` / Pfadinduktion) erlaubt es,
beliebige Motive über Pfaden auf den reflexiven Fall zu reduzieren.

Aufbauend auf Pfaden ergänzt die kubische Schicht:

- **Transport** (`transp` / `coe` / `subst`) — Terme entlang einer
  Typenlinie verschieben. Grundlegendes Berechnungsprimitiv.
- **Komposition** (`hcomp` / `comp`) — den Würfel füllen; die
  Kan-Faserungsstruktur, die Pfade rechnerisch handhabbar macht.
- **Glue** (`Glue` / `unglue`) — partielle Typen entlang einer Fläche verkleben.
  Dies ist das Primitiv, das **Univalenz konstruktiv macht**.
- **Univalenz** (`ua : Equiv A B → Path U A B`) — äquivalente Typen
  sind gleich (in `U`). Konstruktiv aus `Glue` ableitbar.

Verum liefert dies als einen einzigen typisierten Katalog aus; IDE / Dokumentation /
CI konsumieren allesamt dieselben Daten.

## Befehlsreferenz {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

Listet jeden Katalogeintrag mit einer einzeiligen Semantikzusammenfassung auf.
`--category` filtert nach konzeptueller Gruppe; gültige Werte sind
`identity`, `path_ops`, `induction`, `transport`, `composition`,
`glue`, `universe`.

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

Vollständige strukturierte Dokumentation für ein einzelnes Primitiv: Signatur,
Semantik, kanonisches Beispiel, die Berechnungsregeln, an denen es beteiligt ist,
sowie ein stabiler Dokumentationsanker.

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

Aliase: `transport` → `transp`, `ua` → `univalence`, `J` /
`path_induction` → `j_rule`, `coercion` → `coe` usw. Unbekannte
Namen führen zu einem Exit-Code ungleich null.

### `rules` {#rules}

Das vollständige Inventar der Berechnungsregeln — jede Reduktionsregel, die der
Katalog dokumentiert. Der Katalog dokumentiert **32 kanonische Regeln**, die
Identität (`path-refl`, `path-J`, `path-J-refl-elim`), Pfadoperationen (`sym-sym-id`,
`sym-refl`, `trans-assoc`, `ap-trans`, `apd-refl`), Transport (`transp-const`,
`transp-fill`, `coe-uncurry`, `subst-refl`), Komposition (`hcomp-id-when-empty-system`,
`comp-collapses-to-hcomp`), Glue (`glue-on-true-face`, `glue-on-false-face`,
`glue-equiv`, `unglue-glue`), Äquivalenz (`equiv-id`, `equiv-trans`, `equiv-sym`)
und Univalenz (`ua-id`, `ua-trans`, `ua-sym`, `ua-unique`) abdecken.

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

Parst und validiert eine CCHM-Flächenformel — die Randbedingungen,
die `hcomp` / `comp` / `Glue` steuern.

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

Der Parser akzeptiert die kanonische Unicode-Grammatik (`∧` / `∨` /
`⊤` / `⊥`) sowie ASCII-Alternativen (`/\` / `\/` / `top` / `bot` /
`and` / `or`). Präzedenz: `∧` bindet stärker als `∨`; Klammern
überschreiben dies. Konstanten: `0` / `1` / `⊤` / `⊥` / `top` / `bot`.

Die JSON-Ausgabe liefert den geparsten AST + die kanonische Darstellung + freie
Variablen — nützlich für IDE-Integrationen, die die Würfel-Randstruktur
programmatisch inspizieren müssen.

## Die 17 kanonischen Primitive {#the-17-canonical-primitives}

### Identität (3) {#identity-3}

- **`path`** — typisierte Gleichheit. `Path A x y` ist der Typ der Pfade
  von `x` nach `y` in `A`.
- **`path_over`** — heterogener Pfad über einem Basispfad. Verwendet in der
  abhängigen Funktorialität.
- **`refl`** — Reflexivität. `refl A x : Path A x x`.

### Pfadoperationen (4) {#path-operations-4}

- **`sym`** — Pfadsymmetrie. Involutiv: `sym (sym p) ≡ p`.
- **`trans`** — Pfadkonkatenation. Assoziativ; linkes + rechtes
  neutrales Element ist `refl`.
- **`ap`** — funktorielle Wirkung auf Pfade.
- **`apd`** — abhängige funktorielle Wirkung.

### Induktion (1) {#induction-1}

- **`j_rule`** (Aliase: `j`, `path_induction`) — die J-Regel.
  Pfadinduktion; reduziert den Eliminator auf `refl` auf den Basisfall.

### Transport (3) {#transport-3}

- **`transp`** (Alias: `transport`) — Transport entlang einer Typenlinie.
  HoTT-Primitiv.
- **`coe`** (Alias: `coercion`) — Koersion entlang eines Pfads. Definierbar
  als `transp`.
- **`subst`** — Substitution entlang eines Pfads.

### Komposition (2) {#composition-2}

- **`hcomp`** — homogene Komposition. CCHM-Primitiv, das Kan-Faserung
  antreibt.
- **`comp`** — heterogene Komposition. Verallgemeinerung von `hcomp`
  über einer variierenden Typenlinie.

### Glue (2) {#glue-2}

- **`glue`** — partielle Typen entlang einer Fläche verkleben. Das
  Univalenz ermöglichende Primitiv.
- **`unglue`** — Destruktor für Glue-Terme.

### Universum (2) {#universe-2}

- **`equiv`** — Typ typisierter Äquivalenzen.
- **`univalence`** (Alias: `ua`) — `Equiv A B → Path U A B`.
  Konstruktiv aus `Glue` ableitbar. `ua-unique` erzwingt
  Eindeutigkeit bis auf kanonischen Pfad.

## Implementierungsgrenzen {#implementation-boundaries}

Die CLI stellt den Primitiv-Katalog, benannte Berechnungsregeln und einen
Flächenformel-Parser mit Unicode- und ASCII-Syntax, Präzedenz, Klammerung
und Erfassung freier Variablen bereit. Das Parsen und Darstellen einer Fläche
zertifiziert keinen kubischen Beweis.

Bibliothekskonsumenten können `FaceFormula::lower_scoped` aus
`verum_verification::cubical` nutzen, um einen expliziten Dimensionsbereich zu prüfen
und in die kanonische Flächenalgebra des Kernels abzusenken. Unbekannte Dimensionen
werden vor der Vereinfachung abgelehnt. Die Normalisierung bewahrt die Unterscheidung
zwischen den beiden Endpunkt-Flächen und dem gesamten Intervall.

Der benannte Kernel unterstützt gewöhnlichen Pfadtransport und die Bildung
abhängiger Pfade. Allgemeines `CoreTerm::HComp`, beliebiges `CoreTerm::Glue` sowie
die Elimination höherer induktiver Typen werden von `verum_kernel::infer` abgelehnt,
bis deren vollständige Rand- und Kohärenzurteile implementiert sind, während
`verum_kernel::total_glue` abgeleitete Glue-Regeln für strikte Isomorphismen
(`TotalGlue`, `PartialGlue`, `GlueCover`) über totalen Flächen und endlichen
partiellen Überdeckungen bereitstellt. Die mathematischen Regeln des Katalogs
beschreiben die vollständigen kubischen Operationen; sie sind keine Beweise dafür,
dass jede Operation im Allgemeinen implementiert ist. Siehe
[Grenzen kubischer Beweise](/de/docs/verification/cubical-hott#computational-univalence).

## CI-Nutzung {#ci-usage}

Fixieren Sie die Form des Katalogs, sodass jeder zukünftige Commit, der ein Primitiv
hinzufügt oder entfernt, ohne nachgelagerte Konsumenten zu aktualisieren, fehlschlägt:

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## Querverweise {#cross-references}

- **[Taktik-Katalog](/de/docs/tooling/tactic-catalogue)** — die
  Kombinator-Oberfläche, die Beweisrümpfe antreibt; kubische Primitive
  sind die Operationen auf Kernelebene, welche die Taktiken manipulieren.
- **[Verifikation → cubical-hott](/de/docs/verification/cubical-hott)**
  — die verifikationsseitige Integration: wie kubische Primitive
  an `@verify(formal)` teilnehmen.
- **[Auto-Paper-Generator](/de/docs/tooling/auto-paper)** — der
  `doc_anchor` jedes Primitivs wird für stabile formatübergreifende
  Hyperlinks in gerenderten Papers verwendet.
