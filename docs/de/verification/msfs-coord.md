---
sidebar_position: 20
title: "MSFS-Koordinate (Framework, ν, τ)"
description: "Verum-Dokumentation: MSFS-Koordinate (Framework, ν, τ)."
locale: "de"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/de/docs/verification/msfs-coord"
---

# MSFS-Koordinate — `(Framework, ν, τ)`-Verband für Theoreme {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Jedes Theorem in Verum besitzt eine kanonische MSFS-Koordinate
> `(Framework, ν, τ)`: von welchen Rich Foundations es abhängt, auf
> welchem Diakrisis-ν-Stratum es lebt und ob sein Beweis
> intensional (τ=1) oder extensional (τ=0) ist. Die Koordinate wird
> zur Audit-Zeit berechnet und projiziert das Theorem in den
> klassifizierenden 2-Stack `𝔐` von MSFS.


---

## Schnellstart {#quick-start}

Stellen Sie ein endliches Ordinal-Koordinatentripel dar und vergleichen Sie MSFS-Stratum-Positionen lexikographisch:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. Der MSFS-Klassifikator {#1-the-msfs-classifier}

`𝔐` ist der Modulraum formaler Systeme — der klassifizierende
2-Stack von MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
Seine Punkte sind Morita-Äquivalenzklassen von *Rich Foundations*
(formalen Theorien, die (R1)–(R5) erfüllen), und seine k-Morphismen sind
treue Interpretationen und beweisbare natürliche Äquivalenzen.

Ein Theorem T besitzt eine *Koordinate* `(Fw, ν, τ)` in `𝔐`:

- **Fw** — der Framework-Footprint: die Menge der `@framework(name,
  citation)`-Axiome, von denen T abhängt. Berechnet durch Durchlaufen des CoreTerms
  von T und Extraktion jedes `FrameworkAxiom`-Knotens.
- **ν** — die Diakrisis-Tiefenstratifikations-Ordinalzahl: wie stark
  M-iteriert die Argumentation von T ist. Endlich für gewöhnliche induktive
  Beweise; ω für Beweise, die ∞-kategorielle Infrastruktur heranziehen;
  ω·n+k für Beweise, die mehrere Abhängigkeiten des ω-Stratums komponieren.
- **τ** — das Intensionalitäts-Flag: `true` (intensional, MLTT-Scheibe)
  für Beweise, die intensionale Gleichheit respektieren; `false`
  (extensional, ETT-Scheibe) für Beweise, die von operator-algebraischem
  oder definitorischem Kollaps abhängen (z. B. Connes-Rekonstruktion,
  Petz-Klassifikation).

Die Koordinate wird berechnet und ausgegeben über:

```bash
verum audit --coord               # einfache Ausgabe
verum audit --coord --format json # CI-freundlich
```

Der Befehl durchläuft jede `.vr`-Datei unter dem aktuellen
Projektmanifest-Verzeichnis (ein positionales Pfadargument wird nicht akzeptiert).

---

## 2. Der Ordinal-Typ {#2-the-ordinal-type}

ν ist eine *abzählbare Ordinalzahl*; `core.theory_interop.coord` liefert eine
Kodierung, die alles unterhalb ε₀ abdeckt — weit mehr, als das
Standard-Six-Pack benötigt. Die Kodierung ist das kanonische Cantor-Normalform-Präfix
unterhalb ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ endlich; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // additiver Rest
};
```

Das Paar `(omega_coefficient, finite_offset)` kodiert die Ordinalzahl
`ω·omega_coefficient + finite_offset`, sodass gilt:

| Ordinalzahl | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Konstruktoren:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Der Vergleich `ord_lt(a, b)` ist lexikographisch auf dem Paar —
strikt treu zur Ordinalrelation `<` bis ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` liefert das lexikographische Maximum; `ord_eq` ist strukturelle Gleichheit.

Dieselbe Kodierung liegt in `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`), sodass die `.vr`-Standardbibliothek und die CLI
bei der ν-Darstellung Byte-für-Byte übereinstimmen. Die gemeinsame Kodierung ist
die einzige Quelle der Wahrheit.

---

## 3. Die Standard-Six-Pack-ν-Tabelle {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (verwendet von
`core.theory_interop.coord.coord_of`) liefert die kuratierte
`(framework, ν, τ)`-Nachschlagetabelle für die grundlegenden Standardpakete
([die Verifikationsoberfläche](framework-axioms.md)) plus `owl2_fs` und die
neutrale Actic-Artikulation:

| Framework | ν | Begründung |
|---|---|---|
| `actic.raw` | 0 | Keine Grundlage; neutrales Element des Verbands. |
| `lurie_htt` | ω | ∞-kat. Vervollständigungen, ω-Stratum-Infrastruktur. |
| `schreiber_dcct` | ω + 2 | Kohäsiver ∞-Topos erweitert `lurie_htt` um `∫ ⊣ ♭ ⊣ ♯` (zwei zusätzliche Modalitäten). |
| `connes_reconstruction` | ω | Operator-algebraische ∞-Präsentation; gleiche Tiefe wie Lurie HTT. |
| `petz_classification` | 2 | Endlichdim. Matrixmetriken; beschränkte Analysis. |
| `arnold_catastrophe` | 2 | Kodim. ≤ 4 Normalform-Klassifikator; beschränkte Kodimension. |
| `baez_dolan` | ω + 1 | n-Kategorien mit Stabilisierungshypothese. |
| `owl2_fs` | 1 | SROIQ-DL-entscheidbares Fragment; erste Stufe mit beschränkter Modaltiefe. |

Unbekannte / benutzerdefinierte Frameworks werden auf `MsfsCoordOrigin.Unregistered`
abgebildet (und `"diakrisis"` auf `MsfsCoordOrigin.MetaClassifier`), wofür
`coord_label()` `Maybe.None` anstelle eines Standard-Tupels `(0, intensional)`
zurückgibt. Der kuratierte Katalog in `core/theory_interop/coord.vr` umfasst
derzeit 28 Framework-Einträge plus `"diakrisis"`.

---

## 4. Das τ-Flag {#4-the-τ-flag}

τ trennt *intensionale* Grundlagen (Per Martin-Löf — Typen
sind Propositionen, Gleichheit ist Pfad) von *extensionalen* Grundlagen
(Bishop — Typen sind Mengen, Gleichheit ist entscheidbar). Verums Kernel
ist τ=1 (intensional, CCHM-kubische Basis); ein Framework-Axiompakt
hat τ=1, wenn sein Rumpf über intensionale Struktur spricht
(Äquivalenz, Pfade, Homotopie), und τ=0, wenn er über
extensionale Struktur spricht (Operatoralgebren, Hilbertraum-Projektionen,
beschränkte Matrixmetriken).

| Framework | τ | Anmerkungen |
|---|---|---|
| `actic.raw` | extensional | Trivial extensional — keine Grundlage. |
| `lurie_htt` | intensional | Quasi-Kategorien, ∞-kategorielle Äquivalenz. |
| `schreiber_dcct` | intensional | Primitive des kohäsiven ∞-Topos sind Pfade. |
| `connes_reconstruction` | extensional | Definitorischer Kollaps spektraler Tripel. |
| `petz_classification` | extensional | Operatormonotone Funktionen bis auf definitorische Gleichheit entschieden. |
| `arnold_catastrophe` | intensional | Topologische Katastrophen-Normalformen. |
| `baez_dolan` | intensional | n-kategorielle Infrastruktur ist intensional. |
| `owl2_fs` | intensional | DL-Syntaxbaum trägt intensionale Pfadinformationen. |

Die Funktion `coord_of(α)` liefert ein `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`,
wobei `origin` `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier` ist;
rufen Sie `coord_label(c)` auf, um das `Maybe<MsfsLabel>` (`{ ordinal, tau }`) zu projizieren.

---

## 5. Die Projektion `theorem_coord` {#5-the-theoremcoord-projection}

Ein Theorem hängt typischerweise von **mehreren** Framework-Axiomen ab.
`theorem_coord` faltet eine Liste von MSFS-Koordinaten zu einem
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensional, false = extensional
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Verbandstheoretische Semantik:

- **`dependencies`** (`dependency_coords`) — bewahrt jedes eingehende
  `MsfsCoord` in Reihenfolge zusammen mit seinem `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — Supremum (lexikographisches Maximum) der
  Ordinalzahlen pro Axiom, wenn jede Abhängigkeit ein gültiges Label hat.
  Ein Theorem, das `lurie_htt` (ω) und `petz_classification` (2) heranzieht,
  hat ν = ω; eines, das `schreiber_dcct` (ω+2) und `lurie_htt` (ω)
  heranzieht, hat ν = ω+2.
- **`dependency_max.tau`** — *konjunktiv*: Ein Theorem ist nur dann intensional,
  wenn jede Abhängigkeit intensional ist. Eine einzige extensionale
  Abhängigkeit kippt das gesamte Theorem ins Extensionale — Extensionalität ist
  das *absorbierende* Element der τ-Konjunktion.

Leere Eingaben — oder jede Eingabeliste, die einen `Unregistered`-,
`MetaClassifier`- oder ungültigen Ordinal-Eintrag enthält — liefern
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Ausgearbeitetes Beispiel {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// Supremum über { ω, ω+2, 2 } = ω+2, und petz_classification ist extensional (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Drei Abhängigkeiten erfasst.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. Die CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` durchläuft jeden `@framework(name, "citation")`-Marker
im Projekt (Theoreme, Lemmata, Korollare, Axiome) und
projiziert jedes eindeutige Framework auf seine `(Framework, ν, τ)`-Koordinate.
Die einfache Ausgabe gruppiert nach Framework mit einem Zusammenfassungsabschnitt
pro Theorem; die JSON-Ausgabe (`schema_version: 3`) liefert `parsed_files`,
`skipped_files`, `frameworks` (jeweils mit `origin` und dem strukturierten Paar
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` und `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

JSON-Ausgabe (gekürzt):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

Das strukturierte Paar `(ordinal_omega_coefficient,
ordinal_finite_offset)` ermöglicht es Dashboards,
`{ω, ω+2, 2, 0}` korrekt zu sortieren, ohne Unicode-Glyphen zu parsen.

---

## 7. Die drei Theorie-Interop-Operationen {#7-the-three-theory-interop-operations}

`core.theory_interop.core` liefert die drei zentralen
Theorie-Interoperabilitäts-Operationen:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — Yoneda-Einbettung {#7-1-loadtheory-yoneda-embedding}

Registriert eine benannte `Theory` (Aussagen und Abhängigkeitsgraph) in einer
`TheoryRegistry` und liefert `Maybe.Some(LoadedTheory)` mit einem monotonen
Registry-Handle zurück (oder `Maybe.None`, falls der Name leer oder bereits
registriert ist).

### 7.2 `translate` — Kan-Erweiterung {#7-2-translate-kan-extension}

Berechnet konservative/optimistische Aussageschranken sowie die
Obstruktionsschwere `Obs(F) ∈ [0, 1]` aus einer partiellen
Aussageindex-Abbildung `partial_map` zwischen `source` und `target` und liefert
`Maybe.Some(TranslationResult)` zurück (oder `Maybe.None` bei ungültigen
Indizes oder doppelten Quellen).

Die Schwellenwerte für das Urteil nach §10.2 (in
`core.theory_interop.coord.TranslationVerdict`):

| Bereich | Urteil | Lässt zu? |
|---|---|---|
| `Obs(F) == 0` | Morita-Äquivalenz-Zeuge | ja |
| `(0, 0.05]` | Starke Übersetzung | ja |
| `(0.05, 0.20]` | Moderate Übersetzung | ja |
| `(0.20, 0.50]` | Schwache Übersetzung | ja |
| `(0.50, 1]` | Unübersetzbar (zurückweisen) | nein |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — Čech-Abstieg {#7-3-checkcoherence-čech-descent}

Prüft die in `translation_pairs` aufgeführten registrierten paarweisen
Übersetzungen gegen `registry`, verifiziert die Dreiecks-/Kompositionskohärenz
über Überlappungen hinweg und liefert ein `CoherenceResult` mit erfassten
Verstößen und Obstruktionsschwere zurück.

Dies ist die **Abstiegsoperation (Descent)**, mit der ein *Netz* von Theorie-Übersetzungen
ein global konsistentes Bild ergibt: Die Übersetzungen
stimmen auf dreifachen Überlappungen überein und verkleben daher zu einem einzigen globalen
Schnitt.

---

## 8. Wo man in der Codebasis sucht {#8-where-to-look-in-the-codebase}

| Oberfläche | Quelle |
|---|---|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` und `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` und `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` obere Schranke über mehrere Frameworks | `core/theory_interop/coord.vr` |
| `verum audit --coord` einfache + JSON-Ausgabe | `crates/verum_cli/src/commands/audit.rs` |
| Strukturierter Typ `Ordinal` (Cantor-Normalform) | `core/theory_interop/coord.vr` |
| Auto-induzierte `ε(α)`-Erhaltungshilfen | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Weiterführende Lektüre {#9-further-reading}

- [Framework-Axiome](framework-axioms.md) — das `@framework(name,
  citation)`-System, das die hier konsumierten Articulations erzeugt.
- [Duale OC-/DC-Standardbibliothek](actic-dual.md) — die abhängigkeitszentrierte Seite
  der Dualität; die Quelle von `Articulation` und `Enactment`.
- [Artikulations-Hygiene](articulation-hygiene.md) — Oberflächenhygiene
  für selbstreferenzielle Konstrukte, die mit der
  Framework-Axiom-Schicht interagieren.
- [Vertrauenswürdiger Kernel](trusted-kernel.md) — die Kernel-Regeln
  (`K-FwAx`, `K-Refine`), die Framework-Axiome konsumieren.
- Die MSFS-Spezifikation — definiert den Modul-2-Stack `𝔐` und die
  `(Fw, ν, τ)`-Projektion, der die API dieses Moduls folgt. Das
  Upstream-Dokument (Sereda-Preprint, MSFS) ist die normative
  Referenz für die vier Strata `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  und den AFN-T-Beweis, dass `L_Abs == ∅`.
