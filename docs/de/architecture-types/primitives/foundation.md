---
sidebar_position: 6
title: "Foundation — metatheoretisches Profil"
description: "Das Foundation-Primitiv: ZfcTwoInacc, Hott, Cubical, Cic, Mltt, Eff und CustomFoundation — jedes Cog deklariert das Grundlagenprofil, auf dem sein Beweiskorpus ruht."
slug: "/de/docs/architecture-types/primitives/foundation"
locale: "de"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "aef57ac7ef4c4b2b"
---

# Foundation — metatheoretisches Profil {#foundation-meta-theoretic-profile}

Eine **Foundation** in ATS-V ist das metatheoretische Profil, auf dem das
Beweiskorpus eines Cogs ruht. Verums Verifikationsmaschinerie lässt
mehrere Foundations zu, und nicht jedes Paar ist automatisch kompatibel —
die Komposition zweier Cogs, deren Foundations sich widersprechen, ohne
explizite Funktor-Brücke löst
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) aus.

Das Foundation-Primitiv beantwortet *„In welchem mathematischen Universum
lebt das Beweiskorpus dieses Cogs?“*. Foundation-übergreifende Zitate und
Foundation-Profile sind auditierbar über
`verum audit --framework-axioms`, `verum audit --foundation-profiles`,
`verum audit --framework-conflicts` und `verum audit --arch-corpus`.

## 1. Die `Foundation`-Variante {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (name, framework_corpus)
```

Sechs kanonische Profile plus eine benutzerdefinierte Erweiterung
(gespiegelt auf Kernel-Seite als
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

| Foundation | Tag (`foundation_tag`) | Lesart | Typische Verwendung |
|------------|------------------------|--------|---------------------|
| **`ZfcTwoInacc`** | `"zfc_two_inacc"` | Zermelo-Fraenkel-Mengenlehre + 2 stark unerreichbare Kardinalzahlen | Der Standard. Verums Kernel-Regeln sind unter diesem Profil korrekt. |
| **`Hott`** | `"hott"` | Homotopietypentheorie (Univalent Foundations) | Höhere induktive Typen, Äquivalenzen als Gleichheit. |
| **`Cubical`** | `"cubical"` | Kubische Typentheorie | Berechnungsorientierte Interpretation der Pfadtypen von HoTT. |
| **`Cic`** | `"cic"` | Calculus of Inductive Constructions | Abhängige induktive Typentheorie im Stil von Coq/Rocq. |
| **`Mltt`** | `"mltt"` | Martin-Löf-Typentheorie | Der intuitionistische Kern der abhängigen Typentheorie. |
| **`Eff`** | `"eff"` | Effektiver Topos | Hylands Realisierbarkeitstopos (konstruktive Realisierbarkeitssemantik). |
| **`CustomFoundation(name, framework_corpus)`** | `"custom"` | Projektspezifisch | Benutzerdefinierte Foundation unter Zitierung eines registrierten Framework-Korpus. |

## 2. Der Standard — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Wenn `@arch_module(...)` keine Foundation angibt, setzt der Compiler
standardmäßig `Foundation.ZfcTwoInacc`. Dies ist die Foundation, unter der:

- Verums Kernel-Regeln als korrekt bewiesen sind,
- die Universenhierarchie des Vertrauenskerns interpretierbar ist,
- die endlichen Reflexionsdiagnosen des Reflexionsturms entladen werden.

### Tag-Verwendungskonvention {#tag-usage-convention}

Der Variantentyp `Foundation` besitzt sieben Konstruktoren, während
`ZfcTwoInacc` das Standard-Tag in ganz `core/` ist — einschließlich
`core/math/hott.vr` und `core/math/cubical.vr`. Diese Module *exponieren*
HoTT- und kubische Primitive, doch ihr eigener `.vr`-Quelltext ist in
Verums Standard-ZFC-Metatheorie implementiert.

Die nicht-ZFC-basierten kanonischen Varianten (`Hott`, `Cubical`, `Cic`,
`Mltt`, `Eff`) sind Cogs vorbehalten, deren eigene `.vr`-Semantik für ihre
Korrektheit die Axiome dieser Foundation benötigt. In
`verum_kernel::arch_anti_pattern` entspricht das Beanspruchen einer
Foundation, die zitierten Axiomen widerspricht,
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
(derzeit in Kernel-Tests/-Probes abgedeckt; `foundation_forgeries` wird von
`phase_ats_v` und `verum audit --arch-corpus` noch nicht befüllt).

## 3. Foundation-Kompatibilitätstabelle {#3-foundation-compatibility-table}

`foundation_directly_subsumed_by(src, target)` (als Spiegel von
`verum_kernel::arch::Foundation::directly_subsumed_by`) erkennt ohne
explizite Brücke ausschließlich Identität sowie zwei asymmetrische
kanonische Inklusionen an:

| `src` | `target` | Begründung |
|-------|----------|------------|
| `F` | `F` (beliebiges kanonisches `F`) | Identität (Reflexivität) |
| `Mltt` | `Cic` | CIC subsumiert Martin-Löf-Typentheorie (MLTT + induktive Familien) |
| `Hott` | `Cubical` | Kubische Typentheorie subsumiert Book-HoTT |

`foundation_directly_subsumed_by` ist bewusst **asymmetrisch**:
`foundation_directly_subsumed_by(Cic, Mltt)` ist `false`, und
`foundation_directly_subsumed_by(Cubical, Hott)` ist `false` (fixiert durch
`foundation_canonical_inclusions_hold()` in `core.architecture.types`).

Bei der Komposition zweier Cogs `A` und `B` akzeptieren
`check_foundation_drift` (`AP-005`), `compose(A, B)` und
`CorpusInvariant.FoundationConsistency` das Paar genau dann, wenn
`A.foundation == B.foundation` oder eine direkte Subsumtion in eine der
beiden Richtungen gilt (`Mltt ↔ Cic`, `Hott ↔ Cubical`). Alle
paradigmenübergreifenden Paare — etwa `ZfcTwoInacc ↔ Hott`,
`ZfcTwoInacc ↔ Cic`, `ZfcTwoInacc ↔ Mltt` oder jedes Paar unter Beteiligung
von `CustomFoundation` — erfordern eine explizite Funktor-Brücke.

## 4. Foundations überbrücken — `@framework(bridge_corpus, ...)` und `@arch_corpus` {#4-bridging-foundations-framework-bridgecorpus-and-archcorpus}

Wenn zwei Cogs in inkompatiblen Foundations miteinander komponieren müssen,
dokumentiert ATS-V die Foundation-übergreifende Nahtstelle über zwei
Attributoberflächen:

1. **Zitationsmarker am Brücken-Axiom oder -Theorem** über
   `@framework(bridge_corpus, "...")`:

```verum
@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model of UF (Hott → ZfcTwoInacc)")
public axiom lift_hott_to_zfc() -> Bool;
```

2. **Brückendeklaration auf Korpusebene** über
   `@arch_corpus(foundation_bridges: [...])` (geparst durch
   `verum_kernel::arch_parse::parse_arch_corpus`, das außerhalb von
   Kernel-Unit-Tests derzeit keine Compiler-/CLI-Aufrufer hat):

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.research.eq_proofs", "hott_to_zfc_simplicial_bridge"),
    ],
)
module my_app.root;
```

Hinweis zur aktuellen Prüfer-Verdrahtung:

- `@framework(bridge_corpus, "...")` erscheint in
  `verum audit --framework-axioms` und
  `verum audit --foundation-profiles` als Teil der maschinenlesbaren
  Vertrauensgrenze des Projekts und macht den Interpretationssatz für
  Auditoren explizit.
- Weder `check_foundation_drift` (`AP-005`) noch
  `check_foundation_consistency` (`CorpusInvariant.FoundationConsistency`)
  unterdrückt derzeit inkompatible Foundation-Paare anhand von
  `foundation_bridges` oder `@framework(bridge_corpus, ...)`; eine
  automatische brückenbewusste Unterdrückung ist noch nicht in Compiler
  oder CLI verdrahtet.

## 5. Warum Foundations wichtig sind — Konsequenzen für die Korrektheit {#5-why-foundations-matter-soundness-consequences}

Zwei Gründe, warum ATS-V Foundations explizit verfolgt, statt beliebige
Foundation-übergreifende Kompositionen zuzulassen:

### 5.1 Unterschiedliche Foundations haben inkompatible Axiome {#5-1-different-foundations-have-incompatible-axioms}

Voevodskys Univalenzaxiom gilt in `Hott` und `Cubical`, ist aber
inkompatibel mit UIP (Uniqueness of Identity Proofs) in klassischen
`MlttUip`-/`Cic`-Umgebungen. Die Komposition eines von Univalenz
abhängigen Cogs mit einem von UIP abhängigen Cog ohne Isolation oder
explizite Brücke leitet einen Widerspruch ab.

Das Foundation-Primitiv verhindert stille paradigmenübergreifende
Komposition und fängt direkte Kanten über
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) sowie
mehrstufige Ketten (`Tiefe ≥ 2`) über
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) ab.

### 5.2 Unterschiedliche Foundations haben unterschiedliche Universenhierarchien {#5-2-different-foundations-have-different-universe-hierarchies}

`ZfcTwoInacc` modelliert Universen über zwei stark unerreichbare
Kardinalzahlen (`κ₁ < κ₂`), während `Cic`, `Mltt` und `Hott` jeweils
eigene Kumulativitäts- und Universenpolymorphie-Disziplinen tragen. Das
Mischen von Universenannahmen über Foundations hinweg ohne explizite
Interpretation führt zu inkorrektem Schließen auf Universenebene.

## 6. Foundations und Framework-Zitate auditieren {#6-auditing-foundations-and-framework-citations}

Vier `verum audit`-Flags inspizieren die Grundlagenoberfläche eines
Projekts:

- **`verum audit --framework-axioms`** — zählt jeden
  `@framework(name, "citation")`-Marker an `axiom`-, `theorem`-, `lemma`-
  und `corollary`-Deklarationen auf, gruppiert nach Framework-Name:

```text
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).

  Found 4 marker(s) across 2 framework(s):

  ▸ bridge_corpus (1 marker)
    · axiom lift_hott_to_zfc  —  Voevodsky 2014 — simplicial set model of UF  (src/bridges/hott_to_zfc.vr)

  ▸ lurie_htt (3 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7  (src/category.vr)
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9  (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2    (src/category.vr)
```

- **`verum audit --foundation-profiles`** — klassifiziert jedes
  `@framework(...)`-Zitat in seine zugrundeliegende logische Foundation
  (`FoundationProfile` in `verum_kernel::foundation_profile`), gibt
  Zählungen pro Foundation sowie unaufgelöste Framework-Namen aus, markiert
  inkompatible Paare (etwa UIP ⊥ Univalenz) und schreibt
  `target/audit-reports/foundation-profiles.json`.
- **`verum audit --framework-conflicts`** — prüft verschiedene zitierte
  Framework-Namen gegen die bekannte Inkompatibilitätsmatrix und beendet
  sich bei Konflikten mit einem Exit-Code ungleich null.
- **`verum audit --arch-corpus`** — meldet das deklarierte
  `@arch_module(foundation: ...)`-Tag jedes annotierten Cogs zusammen mit
  Cog-übergreifenden `AP-005`-/`AP-019`-Verstößen in
  `target/audit-reports/arch-corpus.json`.

## 7. Benutzerdefinierte Foundations {#7-custom-foundations}

Projekte, die eine Foundation außerhalb der sechs kanonischen Profile
benötigen, konstruieren auf Verum-Seite
`Foundation.CustomFoundation(name, framework_corpus)` (als Spiegel von
`verum_kernel::arch::Foundation::Custom { name, framework_corpus }`):

```verum
mount core.architecture.types.{Foundation, foundation_tag};

public fn lambda_pi_foundation() -> Foundation {
    Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — lambda-Pi calculus modulo",
    )
}
```

Benutzerdefinierte Foundations:

- tragen sowohl einen menschenlesbaren `name` als auch ein
  `framework_corpus`-Zitat und liefern über `foundation_tag` das Tag
  `"custom"`;
- sind gegenüber `foundation_directly_subsumed_by` **opak** — jede
  Komposition mit einer anderen Foundation erfordert eine explizite
  Brücke;
- lösen [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  aus, wenn sie mit `Lifecycle.Theorem(...)` ohne explizites Feld
  `declarations.anchoring` kombiniert werden (da benutzerdefinierte
  Foundations außerhalb der sechs Profile der CHL-Domäne liegen).

**Parser-Einschränkung:** `verum_kernel::arch_parse::parse_foundation`
akzeptiert in `@arch_module(foundation: ...)` die sechs kanonischen
einfachen Varianten (`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`,
`Eff`). Cogs, die unter einer benutzerdefinierten Foundation operieren,
zitieren ihr externes Korpus über `@framework(<corpus>, "<citation>")`
begleitend zum programmatischen Wert `Foundation.CustomFoundation(...)`.

## 8. Foundation-Anti-Patterns {#8-foundation-anti-patterns}

Vier Anti-Patterns setzen die Foundation-Disziplin über Deklarationen,
Rümpfe und Cog-übergreifende Graphen hinweg durch:

| Anti-Pattern | Geltungsbereich | Auslöser |
|--------------|-----------------|----------|
| [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) | Direkte Komposition | Komposition zweier Cogs, deren Foundations weder gleich noch direkt subsumiert sind (`Mltt → Cic`, `Hott → Cubical`), ohne Brücke |
| [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019) | Mehrstufig (`Tiefe ≥ 2`) | Transitive `composes_with`-Kette erreicht eine inkompatible Foundation ohne Brücke |
| [`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023) | Deklaration ↔ Zitat | Deklarierte `Shape.foundation` widerspricht zitierten Framework-Axiomen (Kernel-Prädikat durch Tests/Probes abgedeckt; `foundation_forgeries` noch nicht in Compiler/CLI verdrahtet) |
| [`AP-026 FoundationContentMismatch`](../anti-patterns/articulation.md#ap-026) | Deklaration ↔ Rumpf | Der Rumpf zitiert Konstrukte einer fremden Foundation, die nicht direkt von `Shape.foundation` subsumiert wird |

Zusätzlich verlangt
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039),
dass jedes `[T]`-`Theorem`-Cog außerhalb der sechs Foundations der
CHL-Domäne `declarations.anchoring` explizit deklariert.

## 9. Ausgearbeitetes Beispiel — Multi-Foundation-Projekt {#9-worked-example-multi-foundation-project}

Ein Projekt, das ein ZFC-gegründetes Produktions-Cog, ein HoTT-gegründetes
Forschungs-Cog und eine explizite Korpusbrücke kombiniert:

```verum
// Produktions-Cog — ZFC-gegründet
@arch_module(
    lifecycle:  Lifecycle.Definition,
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Forschungs-Cog — HoTT-gegründet
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Brücken-Cog — explizites Framework-Zitat
@arch_module(
    lifecycle:  Lifecycle.Postulate("Voevodsky 2014 · simplicial set model"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.bridges.hott_to_zfc;

@framework(bridge_corpus, "Voevodsky 2014 — simplicial set model (Hott → ZfcTwoInacc)")
public axiom interpret_hott_in_zfc() -> Bool;
```

`verum audit --arch-corpus` zählt die deklarierte Foundation jedes Cogs
auf (und markiert nicht überbrückte Foundation-übergreifende Peers über
`AP-005` / `AP-019`), während `verum audit --framework-axioms` und
`verum audit --foundation-profiles` das tragende
`@framework(bridge_corpus, ...)`-Zitat ausweisen.
(`@arch_corpus(foundation_bridges: ...)` wird von
`verum_kernel::arch_parse::parse_arch_corpus` in Kernel-Tests geparst und
ist noch nicht so verdrahtet, dass es `AP-005` in der CLI unterdrückt.)

## 10. Querverweise {#10-cross-references}

- [Lifecycle-Primitiv](./lifecycle.md) — die CVE-7-Symbol-Taxonomie, die
  zusammen mit Foundation komponiert.
- [Stratum-Primitiv](./stratum.md) — das logische Zulässigkeitsstratum, das
  mit Foundation gepaart wird.
- [Shape](./shape.md) — der aggregierende Träger.
- [Anti-Pattern AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-Pattern AP-019 FoundationDowngrade](../anti-patterns/articulation.md#ap-019).
- [Anti-Pattern AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Anti-Pattern AP-026 FoundationContentMismatch](../anti-patterns/articulation.md#ap-026).
- [Verifikation → Framework-Axiome](../../verification/framework-axioms.md)
  — die `@framework(...)`-Zitations- und Inventarmaschinerie.
- [Verifikation → Reflexionsturm](../../verification/reflection-tower.md)
  — die metatheoretische Hierarchie, an der Foundation teilnimmt.
