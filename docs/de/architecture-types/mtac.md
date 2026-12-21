---
sidebar_position: 12
title: "Modal-Temporaler Architekturkalkül (MTAC)"
description: "Schließen darüber, WANN Architekturentscheidungen getroffen werden, WER sie beobachtet und unter WELCHER Modalität sie gelten. Sechs MAL-Operatoren, fünf kanonische Beobachter, sechs Anti-Patterns."
slug: "/de/docs/architecture-types/mtac"
locale: "de"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Modal-Temporaler Architekturkalkül (MTAC) {#modal-temporal-architectural-calculus-mtac}

Statische architektonische Typisierung beantwortet, *was genau jetzt
zulässig ist*. Reale Systeme benötigen jedoch auch Antworten auf
*wann wurde das entschieden?*, *wer beobachtet es?* und *unter welcher
Modalität gilt es?*. Der **Modal-Temporale Architekturkalkül (MTAC)**
ist ATS-Vs Erweiterung in Richtung verzweigender Zeit,
Architekturentscheidungen, Yoneda-Beobachter und modal-temporaler
Qualifizierung.

Klassische statische Notationen behandeln Architektur als einzelnen Punkt
im Shape-Raum. MTAC behandelt Architektur als Funktor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC fügt Primitive in `core.architecture.mtac` hinzu (als Spiegel von
`crates/verum_kernel/src/arch_mtac.rs`), die eine eigene Klasse von
Anti-Patterns durchsetzen — Defekte, die eher das *Wann*, *unter welchem
Entscheidungszweig* und *für welchen Beobachter* betreffen als das *Was*.
Die sechs MTAC-Anti-Patterns (`AP-027` .. `AP-032`) sind in dieser
Schicht angesiedelt.

Diese Seite behandelt die Primitive, die fünf kanonischen Beobachter, die
sechs Operatoren der Modalen Architekturlogik (MAL) und wie die
Audit-Gates sie auswerten.

## 1. Warum eine temporal-modale Schicht? {#1-why-a-temporal-modal-layer}

Drei konkrete Fehlerklassen, die rein statische Typisierung nicht
erfassen kann:

### 1.1 Zeitliche Inkonsistenz {#1-1-temporal-inconsistency}

Die architektonischen Eigenschaften eines Cogs bleiben über abgetastete
Zeitpunkte hinweg nicht stabil. Was zum Zeitpunkt `t₀` galt, driftet bis
`t₁` ab.

Beispiel: Die `temporal_samples` eines Cogs verzeichnen `Foundation.Hott`
zu `TimePoint.Now` und `Foundation.Cubical` zu `TimePoint.Future(...)`
ohne explizite Foundation-Bridge — die Invariante
`Always(FoundationStable)` schlägt entlang der Trajektorie fehl.

Dies ist [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Kontrafaktische Fragilität {#1-2-counterfactual-brittleness}

Ein kontrafaktisches Entscheidungspaar wird ohne explizite
Stabilitätsinvarianten deklariert (`stability_invariants: []`), oder eine
Stabilitätsinvariante gilt nur in einem Zweig des Tauschs
(`HoldsBaseOnly` / `HoldsAltOnly`).

Beispiel: Die Bewertung eines Tauschs zwischen zwei Transport- oder
Foundation-Wahlen ohne Deklaration, welche `ArchProposition`s (etwa
`PublicApiUnchanged` oder `FoundationStable`) den Tausch überstehen
müssen, beansprucht Stabilität aus Mangel an Evidenz.

Dies ist [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Verletzung einer universellen Eigenschaft {#1-3-universal-property-violation}

Eine Eindeutigkeitsaussage über eine universelle Eigenschaft wird ohne
Eindeutigkeitszeugen aufgestellt (`claimed_universal_property` gesetzt
bei `uniqueness_witness: None`). Ohne Vorlage des Zeugen kann das Cog
nicht als Yoneda-kanonisches Modell dienen.

Beispiel: Ein Cog beansprucht eine Eindeutigkeitsgarantie einer
universellen Eigenschaft für eine Faktorisierung, ohne den Bezeichner
`uniqueness_witness` anzugeben, der die Eindeutigkeit entlädt.

Dies ist [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Der MTAC-Primitivsatz {#2-the-mtac-primitive-set}

Verums Modul `core.architecture.mtac` (als Spiegel von
`verum_kernel::arch_mtac`) definiert die kanonischen MTAC-Typen:

```verum
public type TimePoint is
    | Past(Int)              // Unix-Epochensekunden (konkrete Vergangenheit)
    | Now                    // Aktueller Zeitpunkt
    | Future(Int)            // Projizierter Zeitstempel
    | Counterfactual(Text);  // Tag eines alternativen Verlaufszweigs

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // Art
    | PeerCog(Text)          // Modulpfad
    | Stakeholder(Text)      // Rolle
    | Auditor(Text)          // Audit-Art
    | Adversary(Text);       // Bedrohungsmodell

public type ArchProposition is
    | HasCapability(Text)    // Capability-Tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // Zeitfenster in Sekunden

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` bildet eine nicht-lineare Halbordnung (keine strikte
Totalordnung): `time_point_precedes` ordnet `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, während verschiedene `Counterfactual(branch)`-Labels
unvergleichbar sind (`time_counterfactual_branches_isolated()`).

Auf der Kernel-Seite (`verum_kernel::arch_mtac`) verwenden
`ModalAssertion::Counterfactual` und `ArchProposition::Custom` benannte
Struct-Felder mit denselben Tags (`"counterfactual"` und `"custom"`),
seitenübergreifend gepinnt durch
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. Das Fünf-Rollen-Beobachtersystem {#3-the-five-roster-observer-set}

MTACs fünf kanonische Beobachterarten sind erschöpfend und werden von
`observer_full_canonical_roster()` zurückgegeben (Größe durch
`observer_roster_size_invariant()` auf 5 gepinnt). Nach dem auf
Architektur angewandten algorithmischen Yoneda-Lemma ist das
`ModuleShape` eines Cogs durch seine Projektionen auf alle fünf
Beobachter eindeutig charakterisiert (siehe
`core.architecture.yoneda.ShapeObservation`):

| Beobachter | Tag | Projektionsoberfläche |
|------------|-----|-----------------------|
| **`EndUser(kind)`** | `end_user` | Öffentliche Schnittstelle: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Kompositionszugehörigkeit + Grenz-Capabilities (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Profil auf Deployment-Ebene: `at_tier`, `foundation`, `lifecycle`, Persistenz-Capabilities. |
| **`Auditor(audit_kind)`** | `auditor` | Vollständige `ModuleShape`-Projektion (der strengste Beobachter). |
| **`Adversary(threat_model)`** | `adversary` | Angriffsfläche: `exposes` + ausgehende Netzwerk-/Ausführungs-Capabilities. |

Die Beobachter sind *kein* Laufzeit-Berechtigungssystem — sie sind die
darstellbaren Funktor-Projektionen für Yoneda-Äquivalenz und
Audit-Zuordnung. Ein Refactoring ist nur dann Yoneda-äquivalent, wenn
jeder Beobachter in der vollständigen 5er-Liste übereinstimmt
(der `AT-3`-Abschluss `kernel_arch_yoneda_canonical_roster_complete`
weist kuratierte Teilmengen zurück).

Abweichungen zwischen Beobachterrolle und Register in der Prosa von
Audit-Chroniken werden vom CVE-AH-Band über
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
abgefangen, das auslöst, wenn eine Beobachterrolle in einem
widersprüchlichen Register behauptet (etwa wenn eine `EndUser`-Beobachtung
eine Aussage im Auditoren- oder Architekturgesetz-Register trifft). Dies
unterscheidet sich von
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), das bei
architektonischen Refactorings auslöst, die ohne ihre inverse Adjunktion
deklariert werden.

## 4. Die sechs Modaloperatoren {#4-the-six-modal-operators}

Die sechs `ModalAssertion`-Operatoren bilden die **Modale
Architekturlogik (MAL)** — sie kombinieren zwei S4/S5-Modaloperatoren,
drei temporale LTL-Operatoren und ein kontrafaktisches Konditional:

| Operator | Notation | Klassifikation | Operationale Bedeutung |
|----------|----------|----------------|------------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` muss in jeder möglichen Zukunft / jedem Entscheidungszweig gelten. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` gilt in mindestens einer möglichen Zukunft / einem Entscheidungszweig. |
| `Eventually(A)` | `◇F A` | Temporal (`modal_is_temporal`) | `A` gilt an einem künftigen `TimePoint`. |
| `Always(A)` | `□G A` | Temporal (`modal_is_temporal`) | `A` gilt an jedem künftigen `TimePoint`. |
| `Until(A, B)` | `A U B` | Temporal (`modal_is_temporal`) | `A` gilt, bis `B` gilt. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Kontrafaktisch (weder modal noch temporal) | Würde `A` unter einer alternativen Entscheidung gelten, so würde `B` gelten; schlägt die Brücke zur [Engine für kontrafaktisches Schließen](./counterfactual.md). |

Der Soundness-Pin `modal_temporal_disjoint()` erzwingt, dass
`modal_is_modal` und `modal_is_temporal` über alle sechs Varianten
strikt disjunkt sind, während `CounterfactualImpl` seinen eigenen Zweig
belegt.

## 5. Der Diagnosekontext {#5-the-diagnostic-context}

Das Kernel-Struct `verum_kernel::arch_anti_pattern::DiagnosticContext`
trägt die MTAC-Eingabeslots, die von den Prüfern der Bundle-Phase
ausgewertet werden:

| Feld in `DiagnosticContext` | Typ (Kernel) | Was es verfolgt |
|-----------------------------|--------------|-----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Über Zeitpunkte abgetastete Shapes zur Prüfung zeitlicher Stabilität. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Entscheidungstausche und ihre deklarierten `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | Behauptete Refactorings ohne inversen Adjunktionszeugen. |
| `claimed_universal_property` | `Option<String>` | An das Cog geheftete Eindeutigkeitsbehauptung einer universellen Eigenschaft. |
| `uniqueness_witness` | `Option<String>` | Zeugen-Term, der `claimed_universal_property` entlädt. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Deklarierte künftige Evolutionen und ihre Auslöser-Strings. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Übereinstimmungs-Flags pro Beobachter für ein als Yoneda-äquivalent behauptetes Refactoring. |

Jedes MTAC-Anti-Pattern wertet seinen dedizierten Slot (oder seine Slots)
aus, während `AP-036` im CVE-AH-Band `observer_role_register_mismatches`
auswertet:

| Anti-Pattern | Ausgewertete Felder |
|--------------|---------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjunktionen — Refactoring als typisierte Transformation {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` ist der Einstiegspunkt für den
[Adjunktions-Analysator](./adjunctions.md), der **vier kanonische
architektonische Adjunktionen** (sowie `CustomAdjunction(Text)`) erkennt
und deren Erhaltungs-/Gewinn-Manifeste meldet:

- **Inline ⊣ Extract** (`InlineExtract`) — Einbetten eines Moduls oder
  einer Hilfsfunktion inline (linksadjungiert) vs. Herauslösen in ein
  eigenes Cog (rechtsadjungiert).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — Konkretisieren
  einer generischen Schnittstelle (links) vs. Anheben einer konkreten
  Schnittstelle auf eine generische (rechts).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — Aufteilen eines Cogs in
  Unter-Cogs (links) vs. Zusammenführen von Unter-Cogs zu einem einzigen
  (rechts).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — Verschärfen von
  Grenzinvarianten in `preserves` (links) vs. Lockern derselben (rechts).

Für jedes erkannte Paar verifiziert der Analysator die Spiegelsymmetrie
(`adjunction_witness_is_adjoint_of(f, g)`) und gibt ein
**Erhaltungs-/Gewinn-Manifest** (`PreservedCoverage` und
`GainedCoverage`) aus. Audit-Chroniken archivieren diese Manifeste,
sodass die Architekturentwicklungs-Historie des Projekts selbst
auditierbar bleibt.

## 7. Das MTAC-Anti-Pattern-Band {#7-the-mtac-anti-pattern-band}

Die sechs MTAC-Anti-Patterns (`AP-027` .. `AP-032`) lösen sämtlich in der
**Bundle-Phase** aus — sie benötigen über den Projektgraphen gelieferte
Mehrpunkt-Zeitstichproben, Entscheidungspaare, Refactoring-Zeugen oder
Beobachterprojektionen statt eines einzelnen statischen Modul-ASTs.

Eine Zusammenfassung:

- **AP-027 TemporalInconsistency** — die Foundation driftet über zwei
  oder mehr abgetastete Zeitpunkte in `temporal_samples` hinweg (Fehler).
- **AP-028 CounterfactualBrittleness** — ein `CounterfactualPair`
  deklariert eine leere `stability_invariants`-Liste (Warnung).
- **AP-029 MissedAdjoint** — ein Refactoring wird ohne sein inverses
  Adjunktionspaar deklariert (Warnung).
- **AP-030 UniversalPropertyViolation** — eine Eindeutigkeitsbehauptung
  einer universellen Eigenschaft wird mit `uniqueness_witness: None`
  aufgestellt (Fehler).
- **AP-031 PhantomEvolution** — eine deklarierte `ArchEvolution` besitzt
  einen leeren Auslöser oder `"never"` (Warnung).
- **AP-032 YonedaInequivalentRefactor** — ein als Yoneda-äquivalent
  behauptetes Refactoring verändert mindestens eine Beobachterprojektion
  in `yoneda_observer_diff` (Fehler).

Fehlzuordnungen von Beobachterrollen-Registern in der Prosa von
Audit-Chroniken werden durch
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
aus dem CVE-AH-Band abgefangen, nicht durch ein MTAC-Anti-Pattern.

Jedes einzelne ist vollständig in
[Modal-temporale Anti-Patterns](./anti-patterns/mtac.md) spezifiziert.

## 8. Ausgearbeitetes Beispiel — Evolution und modale Verpflichtungen {#8-worked-example-evolution-and-modal-commitments}

Direkte Verwendung der Datentypen aus `core.architecture.mtac` in
Verum-Code, um eine entschiedene Schlüsselrotations-Wahl, einen
reversiblen Evolutionspfad und ein kontrafaktisches Stabilitätspaar zu
deklarieren:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Was die MTAC-Prüfungen anhand dieser Daten verifizieren:

- `trigger` ist nicht leer und nicht `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` löst nicht aus.
- `stability_invariants` ist nicht leer (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` löst nicht
  aus.
- Beide `Decision`-Werte lösen auf deklarierte Optionen auf
  (`decision_is_resolved` gibt `true` zurück).

Auf Attributebene parst `verum_kernel::arch_parse::parse_mtac_decision`
außerdem das Hilfsattribut `@mtac_decision(...)` mit parameterfreien
Variantennamen (`TimePoint.Now`, jeder der fünf `Observer`-Namen,
`ArchProposition.FoundationStable` / `PublicApiUnchanged` sowie jede der
sechs MAL-Modalitäten):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Warum MTAC Teil von ATS-V und nicht des Eigenschaftensystems ist {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Eine naheliegende Frage: *Warum ist MTAC architektonisch statt
funktionsbezogen?* Dafür gibt es zwei Gründe:

1. **Granularität.** MTAC verfolgt Entscheidungen und Evolutionspfade
   über die *Lebensdauer des Projekts* hinweg — eine bei v1.0 getroffene
   Foundation- oder Kompositionsentscheidung kann bei v3.5 noch tragend
   sein. Modale Annotationen pro Funktion würden den Annotationsaufwand
   vervielfachen, ohne Präzision zu gewinnen.
2. **Beobachterprojektionen.** Das kanonische Fünf-Beobachter-Roster
   (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)
   projiziert das `ModuleShape` eines Cogs (`exposes`, `requires`,
   `foundation`, `at_tier`, `lifecycle`, `composes_with`). Diese
   Projektionen liegen inhärent auf Cog- und Korpusebene.

MTAC lebt daher in der architektonischen Oberfläche, wo Entscheidungen,
Evolutionen und Beobachteräquivalenzen über Shapes geprüft und in der
Audit-Chronik festgehalten werden.

## 10. Querverweise {#10-cross-references}

- [MTAC-Anti-Patterns (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Kontrafaktisches Schließen](./counterfactual.md) — die Engine, die
  `CounterfactualPair` und `InvariantStatus` auswertet.
- [Adjunktionen](./adjunctions.md) — die vier kanonischen
  architektonischen Adjunktionen.
- [Audit-Protokoll](./audit-protocol.md) — die Gates
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`), die
  MTAC-Primitive auswerten.
- [Operationalisierung](./operationalisation.md) — reine
  MTAC-Datenhelfer und Soundness-Pins in `core.architecture.mtac`.
- [Drei orthogonale Achsen](./orthogonality.md) — warum MTAC
  architektonisch ist und nicht funktionsbezogen.
