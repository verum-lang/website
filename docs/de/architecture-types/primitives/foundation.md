---
sidebar_position: 6
title: "Foundation — metatheoretisches Profil"
description: "Das Foundation-Primitiv: ZFC-2-inacc, HoTT, Cubical, CIC, MLTT, EFF, benutzerdefiniert — jedes Cog deklariert das Grundlagenprofil, auf dem sein Beweiskorpus ruht."
slug: "/de/docs/architecture-types/primitives/foundation"
locale: "de"
canonicalId: "architecture-types/primitives/foundation"
canonicalSha256: "5322644ce211488a"
---

# Foundation — metatheoretisches Profil {#foundation-meta-theoretic-profile}

Eine **Foundation** in ATS-V ist das metatheoretische Profil, auf dem
der Beweiskorpus eines Cogs ruht. Verums Verifikationsmaschinerie lässt
mehrere Foundations zu, und nicht jedes Paar ist automatisch
kompatibel — die Komposition zweier Cogs, deren Foundations sich
widersprechen, ohne eine explizite Funktorbrücke anzugeben, löst
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005) aus.

Das Foundation-Primitiv beantwortet die Frage: *„In welchem
mathematischen Universum lebt der Beweiskorpus dieses Cogs?“* und lässt
sich über `verum audit --framework-axioms` auflisten.

## 1. Die Foundation-Variante {#1-the-foundation-variant}

```verum
public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);   // (Name, Zitat)
```

Sechs kanonische Profile sowie ein benutzerdefinierter Ausweg.

| Foundation | Lesart | Typische Verwendung |
|------------|--------|---------------------|
| **ZfcTwoInacc** | Zermelo-Fraenkel-Mengenlehre + 2 stark unerreichbare Kardinalzahlen | Der Standardwert. Verums Kernel-Regeln sind unter diesem Profil korrekt. |
| **Hott** | Homotopietypentheorie (Univalent Foundations) | Höhere induktive Typen, Äquivalenzen als Gleichheit. |
| **Cubical** | Kubische Typtheorie | Berechenbare Interpretation der Pfadtypen von HoTT. |
| **Cic** | Calculus of Inductive Constructions | Die Foundation von Coq. |
| **Mltt** | Martin-Löf-Typtheorie | Der intuitionistische Kern der abhängigen Typtheorie. |
| **Eff** | Effektvolle Typtheorie | Durch Effekte geprägte Fundierung. |
| **CustomFoundation(name, citation)** | Projektspezifisch | Wenn die sechs kanonischen Profile die Anforderung nicht abdecken. |

## 2. Der Standardwert — `ZfcTwoInacc` {#2-the-default-zfctwoinacc}

Wenn `@arch_module(...)` keine Foundation angibt, verwendet der Compiler
standardmäßig `Foundation.ZfcTwoInacc`. Dies ist die Foundation, unter
der:

- Verums Kernel-Regeln als korrekt bewiesen sind.
- Die Universenhierarchie des vertrauenswürdigen Basis-Kernels
  interpretierbar ist.
- Die REF^2-Ebene des Reflexionsturms entlastet wird.

Ein Projekt, das keine Foundation deklariert, lebt daher in ZFC +
2-inacc. Der Großteil des Produktivcodes verbleibt hier.

## 3. Kompatibilitätstabelle der Foundations {#3-foundation-compatibility-table}

Verum erkennt eine kleine Menge von Foundation-Paaren auch ohne
explizite Brücke als kompatibel an:

| Von | Nach | Zitat |
|-----|------|-------|
| `Cic` | `ZfcTwoInacc` | Standardmäßige mengentheoretische Interpretation |
| `Mltt` | `ZfcTwoInacc` | Aczel 1978 |
| `Hott` | `Cubical` | Cohen, Coquand, Huber, Mörtberg 2018 |
| `Cubical` | `Hott` | (dasselbe — bidirektional) |

Alle anderen Paare erfordern ein explizites `@bridge_foundation(...)`-Attribut,
das das jeweilige Interpretationstheorem zitiert.

## 4. Das Attribut `@bridge_foundation(...)` {#4-the-bridgefoundation-attribute}

Wenn zwei Cogs unter inkompatiblen Foundations miteinander komponiert
werden müssen, deklariert das brückenbildende Cog die Brücke explizit:

```verum
@bridge_foundation(
    from:     Foundation.Hott,
    to:       Foundation.ZfcTwoInacc,
    citation: "Voevodsky 2014 — simplicial set model of UF",
)
public fn lift_research_to_production(...) -> ...
```

Die Brücke:

- Hebt das architektonische Verbot auf (`AP-005 FoundationDrift` schlägt
  für Kompositionen über diese Brücke nicht mehr an).
- Fügt die Zitation dem Framework-Axiom-Inventar des Projekts hinzu
  (`verum audit --framework-axioms` weist sie aus).
- Wird tragend — die Korrektheit des Projekts stützt sich nun auf das
  zitierte Interpretationstheorem.

## 5. Warum Foundations wichtig sind — Konsequenzen für die Korrektheit {#5-why-foundations-matter-soundness-consequences}

Eine naive Frage: *„Warum nicht einfach alle Foundations universell
zulassen?“* Zwei Gründe:

### 5.1 Verschiedene Foundations haben verschiedene Theoreme {#5-1-different-foundations-have-different-theorems}

Voevodskys Univalenzaxiom ist ein Theorem in HoTT, in reinem MLTT
jedoch *nicht* zulässig. Ein Cog, dessen Beweis auf Univalenz beruht,
kann nicht korrekt mit einem Cog komponiert werden, das Univalenz
ablehnt — es sei denn, eine Brücke stellt sicher, dass das zitierte
Ergebnis in der empfangenden Foundation beweisbar ist.

Das Foundation-Primitiv verhindert die stille Komposition, durch die
sonst ein reines HoTT-Theorem in einen MLTT-fundierten Beweiskorpus
einfließen könnte.

### 5.2 Verschiedene Foundations haben verschiedene *Universen*-Hierarchien {#5-2-different-foundations-have-different-universe-hierarchies}

ZFC + 2-inacc stellt eine Folge von Universen `U_0 ⊆ U_1 ⊆ U_2`
bereit, die durch die unerreichbaren Kardinalzahlen modelliert werden.
CIC besitzt eine eigene Universenhierarchie, die in reinem ZFC *nicht*
direkt interpretierbar ist. Das Vermischen von Universentypen über
Foundations hinweg ohne Brücke führt zu stillschweigend falschen
Universenebenen-Prüfungen.

Die Compile-Zeit-Prüfung des Foundation-Primitivs schützt vor dieser
Drift.

## 6. Die Integration von `verum audit --framework-axioms` {#6-the-verum-audit-framework-axioms-integration}

Jede Foundation-Deklaration eines Cogs wird durch das
Framework-Axiom-Audit aufgelistet. Die Ausgabe gruppiert nach
Foundation:

```text
$ verum audit --framework-axioms

Framework axiom inventory · 2026-05-02

foundation: ZfcTwoInacc                     (default — implicit)
  cogs: 256
  axioms cited: 17
    - K-Universe-Ascent           (verum_internal_meta)
    - K-Norm                      (verum_internal_meta)
    - separation_logic_alignment  (verum_internal)
    ...

foundation: Hott                            (declared in 8 cogs)
  cogs: 8
  axioms cited: 3
    - voevodsky_univalence_axiom  (HoTT-Book 2.10.3)
    - hott_function_extensionality (HoTT-Book 2.9.3)
    ...

bridge_foundation: Hott → ZfcTwoInacc       (declared in 1 cog)
  citation: "Voevodsky 2014 — simplicial set model of UF"
  cogs using bridge: 8
```

Das Inventar macht die *vollständige* Vertrauensgrenze des Projekts
maschinenlesbar: jede deklarierte Foundation, jede zitierte Brücke,
jedes Foundation-spezifische Axiom wird aufgeführt.

## 7. Benutzerdefinierte Foundations {#7-custom-foundations}

Projekte mit Grundlagenanforderungen außerhalb der sechs kanonischen
Profile verwenden `CustomFoundation(name, citation)`:

```verum
@arch_module(
    foundation: Foundation.CustomFoundation(
        "lambda_pi_modulo",
        "Cousineau-Dowek 2007 — λΠ-calculus modulo",
    ),
)
module my_app.lambda_pi_dispatch;
```

Benutzerdefinierte Foundations:

- Tragen zwingend eine *Zitation* — ohne veröffentlichte Quelle ist die
  Foundation nicht zulässig.
- Sind für die Kompatibilitätstabelle *opak* — jede Komposition mit
  einer nicht-benutzerdefinierten Foundation erfordert eine explizite
  Brücke.
- Werden in `--framework-axioms` gesondert aufgeführt.

## 8. Zusammenspiel von Foundation und CVE-Lifecycle {#8-foundation-and-cve-lifecycle-interaction}

Ein subtiles Zusammenspiel: Der stärkste CVE-Lifecycle, den ein Cog
deklarieren darf, ist durch seine Foundation nach oben begrenzt. Im
Einzelnen:

- Ein `[T]` Theorem-Cog unter einer kanonischen Foundation ist
  vollständig tragend.
- Ein `[T]` Theorem-Cog unter einer `CustomFoundation` setzt voraus,
  dass die Zitation das Theorem trägt; andernfalls ist der stärkste
  zulässige Status `[P]` Postulate.

Diese Grenze wird von der L4-Prüfung von `verum audit --bundle`
durchgesetzt: Ein Cog, dessen Lifecycle die Stärke übersteigt, die seine
Foundation zulässt, wird als
[`AP-023 FoundationForgery`](../anti-patterns/articulation.md#ap-023)
gemeldet.

## 9. Durchgearbeitetes Beispiel — Multi-Foundation-Projekt {#9-worked-example-multi-foundation-project}

Ein forschungsnahes Projekt mischt ZFC-fundierten Produktivcode mit
HoTT-fundierter Forschung:

```verum
// Produktiv-Cog — ZFC-fundiert
@arch_module(
    lifecycle:  Lifecycle.Theorem("v3.2"),
    foundation: Foundation.ZfcTwoInacc,
)
module my_app.production.payment;

// Forschungs-Cog — HoTT-fundiert
@arch_module(
    lifecycle:  Lifecycle.Conditional(["univalence axiom admitted"]),
    foundation: Foundation.Hott,
)
module my_app.research.eq_proofs;

// Brücken-Cog — explizite Interpretation
@arch_module(lifecycle: Lifecycle.Postulate(
    "Voevodsky 2014 · simplicial set model"
))
@bridge_foundation(from: Foundation.Hott, to: Foundation.ZfcTwoInacc,
                   citation: "Voevodsky 2014")
module my_app.bridges.hott_to_zfc;
```

Die Audit-Chronik listet anschließend auf:

- 256 Cogs unter `ZfcTwoInacc`.
- 8 Cogs unter `Hott`.
- 1 explizite Brücke zwischen beiden.
- Das zitierte Interpretationstheorem (Voevodsky 2014) als
  Framework-Axiom.

Die Komposition ist auf Architekturebene wohlgetypt; die Brücke ist die
tragende Annahme.

## 10. Querverweise {#10-cross-references}

- [Lifecycle-Primitiv](./lifecycle.md) — die 7-Symbol-Taxonomie von CVE,
  die mit Foundation interagiert.
- [Shape](./shape.md) — der Aggregatträger.
- [Anti-Pattern AP-005 FoundationDrift](../anti-patterns/classical.md#ap-005).
- [Anti-Pattern AP-023 FoundationForgery](../anti-patterns/articulation.md#ap-023).
- [Verification → Framework-Axiome](../../verification/framework-axioms.md)
  — die vollständige Inventarmaschinerie.
- [Verification → Reflexionsturm](../../verification/reflection-tower.md)
  — die metatheoretische Hierarchie, an der Foundation teilhat.
