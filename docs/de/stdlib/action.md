---
sidebar_position: 25
title: "core.action — DC-seitige Diakrisis-Enactments"
description: "Die abhängigkeitszentrierte Hälfte der AC/OC-Dualität: ε-Primitive, Artikulationen, Enactments, Eichkanonisierung, Kleisli-Monaden, begrenzte Ludics und Kohärenzüberwachung."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über alle Submodule von core.action hinweg (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy sowie Monaden-Suiten: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge und verify liefern zudem native LLVM-Nachweise. Bind-Kombinatoren über Funktionszeigern unterliegen weiterhin Effekt-Schranken-Einschränkungen."
slug: "/de/docs/stdlib/action"
locale: "de"
canonicalId: "stdlib/action"
canonicalSha256: "0ebb53968438168a"
---

# `core.action` — die DC-seitigen Diakrisis-Enactments {#core-action-the-dc-side-diakrisis-enactments}

`core.action` ist die **abhängigkeitszentrierte (Dependency-Centric, DC)**
Hälfte der AC/OC-Dualität von Verum. Während [`core.math`](./math.md) die
*Objekte* definiert — Artikulationen, Theoreme und mathematische Strukturen —,
definiert `core.action` die *Aktionen*: die operationale Aufzeichnung darüber,
welche ε-Primitive aktiviert wurden, wie Enactments komponiert und bis auf
Eichmaß kanonisiert werden, wie Kleisli-Monadenfamilien nebenläufige Kohärenz
klassifizieren und wie begrenzte Ludics-Interaktionen über Orthogonalität
entscheiden.

- **Ring-Schicht:** Ring 3 (`runtime`) in `core/rings.toml`.
- **Mount-Pfad:** `core.action` (Submodule `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy` und
  `monads`).
- **Wann `core.action` statt Alternativen wählen:** Verwenden Sie `core.action`
  für operationale Enactment-Aufzeichnungen, Eichäquivalenz,
  ε-Primitiv-Audits, Kleisli-Monadengesetz-Modelle und Ludics-Schnittelimination.
  Für Anwendungs-Dependency-Injection verwenden Sie [`core.context`](./context.md);
  für alltägliche Container und Fehlerbehandlung verwenden Sie `List`, `Maybe`
  und `Result` in [`core.base`](./base.md).

Die beiden Hälften der AC/OC-Dualität sind durch das Diakrisis-Theorem 108.T
(AC/OC-Morita-Dualität) verbunden: Jede `Articulation` α besitzt eine
kanonische syntaktische Selbst-Aktivierung `epsilon(α)`, und jedes `Enactment`
trägt eine eindeutige `Articulation`, die durch `alpha_of(e)` zurückgewonnen
wird. Die Einheitsidentität `α ⊣ ε` gilt direkt, und die Koeinheitsidentität
wird bis auf Eichkanonisierung über `core.action.gauge` bezeugt.

Den konzeptionellen Hintergrund finden Sie unter
[Verifikation → Actic-Dual](../verification/actic-dual.md).

## Ein `core.action`-Submodul wählen {#choosing-an-action-submodule}

| Ziel | Starten mit | Wichtige Typen & Einstiegspunkte |
|---|---|---|
| ε-Primitive aufzeichnen, Enactments komponieren und Eichkohärenz prüfen | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Effekt-Kommutativität und Kleisli-Monadengesetze klassifizieren | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, konkrete Modelle `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Begrenzte Ludics-Orthogonalität im Girard-Stil & Schnittelimination prüfen | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Alltägliche App-DI oder Fehlerbehandlung (keine Diakrisis-Aufzeichnungen) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Modulübersicht {#module-overview}

| Submodul | Rolle |
| --- | --- |
| `core.action.primitives` | Acht ε-Primitive (`Primitive`), kanonische Text-Tags und sechs Klassifikationsprädikate |
| `core.action.articulation` | `Articulation`-Records, rohe Actic-Konstruktoren, strukturelle Gleichheit und Formatierung |
| `core.action.enactments` | `Enactment`-Komposition (`compose`, `enact_then`, `enact_par`), Aktivierungsmodalität, Autopoiesis und `α ⊣ ε`-Adjunktionsoperatoren |
| `core.action.gauge` | Eichkanonisierung (`canonicalise`), Äquivalenzprüfung (`gauge_equivalent`) und Idempotenz-Prädikate |
| `core.action.verify` | Audit-Urteile (`AuditVerdict`), Batch-`gauge_consistency` und Streaming-`CoherenceMonitor` |
| `core.action.effects` | Kleisli-Monadenprotokolle (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` und Kommutativitätstheoreme |
| `core.action.ludics` | Ludics-Protokolle im Girard-Stil (`Locus`, `Design`, `Dessein`), begrenzte Schnitteliminations-Gates und Orthogonalitätstheoreme |
| `core.action.ludics_lazy` | Koinduktives `LazyDesign`, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` und dreiwertiges `OrthogonalityVerdict` |
| `core.action.monads` | Konkrete starke Monaden (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) mit erststufigen Gesetzmodellen |

## Schnellstart {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Den α ⊣ ε-Adjunktions-Roundtrip bezeugen
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Primitive Enactments komponieren und aufeinanderfolgende Beobachtungen kanonisieren
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Eichkohärenz über einen Strom von Enactments hinweg verfolgen
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitive und Artikulationen {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

Die DC-Seite erkennt acht ε-Primitive — die sieben kanonischen Diakrisis-Actic-Primitive
plus `EpsilonClassify` für Ontologie-Klassifikationsaufgaben (Subsumtion,
Instanzprüfungen und Taxonomiedurchläufe). Jede Variante trägt das Präfix
`Epsilon` und muss in einem erschöpfenden `match` behandelt werden:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implementiert `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(rendert den kanonischen ε-Tag aus `primitive_as_text`) und `Debug` (rendert den
Variantennamen).

| Variante | `primitive_as_text` | Klassifikationsprädikat(e), die `true` zurückgeben | Rolle |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Eine mathematische Behauptung artikulieren |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Eine Berechnung ausführen |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Eine Beobachtung aufzeichnen |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Einen Beweis konstruieren |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Eine algorithmische Entscheidung treffen |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Zwischen Darstellungen abbilden |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Einen expliziten Zeugen bauen |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Innerhalb einer Ontologie oder Taxonomie klassifizieren |

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Kanonischer Unicode-ε-Tag (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` nur für `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` für `EpsilonConstruct`, `EpsilonMath` und `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` nur für `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` nur für `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` nur für `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` nur für `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Gleichheit über kanonischen ε-Tag-Vergleich |

Das CLI-Audit-Gate `verum audit --epsilon` zählt jeden
`@enact(epsilon = ...)`-Marker gruppiert nach Primitiv auf — das DC-seitige
Gegenstück zu `--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` ist die syntaktische Laufzeitprojektion eines Framework-Axioms
oder Actic-Primitivs und paart einen Framework-Namen, ein Zitat sowie eine
Abstammungslinie (Lineage). Es implementiert `Clone`, `PartialEq`, `Eq`,
`Hash`, `Display` (rendert `"<framework>:<lineage>"`) und `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Eine Artikulation direkt konstruieren |
| `raw_actic_articulation` | `fn() -> Articulation` | Neutrale Actic-Artikulation (`framework: "actic.raw"`, `lineage: "actic.raw"`) für nackte Enactments |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Rohe Actic-Artikulation, deren `lineage` gleich `primitive_as_text(p)` ist |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Feldweise strukturelle Gleichheit über `framework`, `citation` und `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Rendert `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` genau dann, wenn `a.framework == "actic.raw"` |

## 2. Enactments und die α ⊣ ε-Adjunktion {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` definiert `Enactment`, dessen Kompositions- und
Aktivierungsoperatoren, autopoietischen Abschluss sowie die
`α ⊣ ε`-Adjunktionszeugen. `Enactment` implementiert `Clone`, `PartialEq`,
`Eq`, `Display` und `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Methoden auf `Enactment` {#methods-on-enactment}

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Anzahl der aufgezeichneten Primitive in `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Nullbasierter Primitiv-Zugriff; gibt außerhalb der Grenzen `Maybe.None` zurück |
| `activation_rank` | `fn(&self) -> Int` | Aktueller Aktivierungsrang |

### Konstruktoren, Komposition, Aktivierung und Adjunktion {#constructors-composition-activation-and-adjunction}

| Element | Signatur | Semantik |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Einschrittiges Enactment auf Rang `0` mit `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Leeres Enactment (`name: "id_ε"`, Rang `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Sequentielle Komposition (`"a ∘ b"`): verkettet `steps`, nimmt das `max` von `activation_rank` und löst `articulation` über die unten stehende Absorptionsregel auf |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Diakrisis-Schreibweisen-Alias für `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Parallele Komposition (`"a ∥ b"`): delegiert Schritte, Rang und Artikulation derzeit an `compose`, bewahrt dabei die parallele semantische Absicht in `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Erhöht `activation_rank` um `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias für `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Addiert `k` zu `activation_rank`; gibt `e.clone()` unverändert zurück, wenn `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias für `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | Minimaler `activation_rank` für autopoietischen Abschluss |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` genau dann, wenn `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Gibt die Eich-Normalform von `e` zurück, wenn `is_autopoietic(e)` gilt; andernfalls `e` unverändert |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Syntaktische Selbst-Aktivierung `ε(α)` mit leeren `steps`, Rang `0` und `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Linksadjungierter Funktor, der `e.articulation` zurückgibt |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Einheits-/Koeinheitszeuge: `true` genau dann, wenn `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Prüft `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Prüft, ob `e` bei `activation_rank` und `articulation` mit `epsilon(alpha_of(e))` übereinstimmt |

**Artikulationsabsorption in `compose` und `enact_par`:** Trägt einer der
beiden Operanden eine rohe Actic-Artikulation (`is_raw_actic`), gewinnt der
artikulierte Operand. Tragen beide Operanden gleiche nicht-rohe Artikulationen,
bleibt diese Artikulation erhalten. Tragen beide unterschiedliche nicht-rohe
Artikulationen, wird das komponierte Enactment auf `raw_actic_articulation()`
zurückgesetzt, um die artikulationsübergreifende Unstimmigkeit zu markieren.

## 3. Kleisli-Monadenkatalog (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Kleisli-Monaden vs. Berechnungseigenschaften"}
Verum hat **keine** algebraischen Effekte; der Compiler verfolgt
Compile-Time-Seiteneffekte über **Berechnungseigenschaften** (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`). `core.action.effects` ist der kategoriale
Kleisli-Monadenkatalog aus Diakrisis-Theorem 17.T1 und Korollar 17.C2 und
klassifiziert Monadenfamilien nach Tensor-Kommutativität und ε-Koordinate für
das `@verify(coherent)`-Schließen.
:::

### Monadenprotokolle {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Laufzeit-Klassifikatortypen und -Funktionen {#runtime-classifier-types-and-functions}

`EffectKind` zählt die acht Standard-Monadenfamilien auf und implementiert
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` und `Debug`. `EffectEpsilon`
klassifiziert deren strukturellen Diakrisis-ε-Koordinatenbereich (`EpsZero`,
`EpsOmega` oder `EpsOmegaPlusOne`).

| `EffectKind`-Variante | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` für die fünf kommutativen Familien; `false` für `StateEffect`, `ExceptionEffect` und `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Struktureller ε-Koordinatenbereich |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Unicode-Zeichenkettendarstellung (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Kanonischer Name in Titel-Schreibweise für Audit- und JSON-RPC-Ausgabe |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` genau dann, wenn sowohl `k1` als auch `k2` kommutativ sind |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` genau dann, wenn jedes Element `is_commutative_effect` erfüllt (leere Liste liefert `true`) |

### Bewiesene Klassifikationstheoreme {#proved-classification-theorems}

Alle Klassifikationsbehauptungen pro Familie und das paarweise Korollar für
nebenläufige Kohärenz werden strukturell (`proof by auto`) gegen
`is_commutative_effect` und `effect_epsilon` bewiesen und mit
`@framework(diakrisis, ...)` markiert:

- `effect_pure_is_commutative` (`PureEffect`: kommutativ, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: kommutativ, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: kommutativ, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: kommutativ, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: kommutativ, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: nicht-kommutativ, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: nicht-kommutativ, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: nicht-kommutativ, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (symmetrisches `parallel_pair_coherent` für jedes kommutative Paar)

## 4. Konkrete starke Monaden (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` liefert konkrete Datentypen, eigenständige
Kleisli-Kombinatoren sowie entscheidbare erststufige Gesetzmodelle mit
bewiesenen Monadengesetz-Theoremen (`proof by auto`) für jede Monadenfamilie
des Katalogs sowie für `Quantum<A>`.

### Referenz konkreter Monaden {#concrete-monad-reference}

| Submodul | Typ & Darstellung | Kommutativ / ν | Eigenständige Kombinatoren | Erststufiges Gesetzmodell & bewiesene Theoreme |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Ja / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Ja / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Wenn `W` kommutiert / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | Nein / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Ja / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Ganzzahlige Basispunkt-Algebra (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Nur vor Messung / `ω` oder `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | Nein / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Ja (Multimenge) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Kardinalitätsmodell (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | Nein / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Beispiel: Zustand durchreichen mit `State<S, A>` {#example-threading-state-with-state}

`state_run` gibt den berechneten Wert gefolgt vom Endzustand zurück. In diesem
Beispiel inkrementiert `state_modify` die Eingabe, und `state_bind` übergibt
den aktualisierten Zustand an `state_get`. Der Aufruf `value_and_state(18)`
liefert `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Ausleih-, Klon- und Reihenfolgesemantik {#borrowing-cloning-and-ordering-semantics}

- `state_get` dupliziert den eingehenden Wert über seine `Clone`-Implementierung.
  Ein Klon kann eine bereits in diesem Wert gespeicherte geteilte Referenz
  tragen. Die Rückgabe einer Referenz auf ein Inline-Feld des Zustands würde den
  Aufruf überleben und wird zurückgewiesen. Wird dieselbe lokale Berechnung
  zweimal an `state_run` übergeben, kann der zweite Aufruf einen möglichen
  Schreibzugriff melden; bei einer kopierbaren Berechnung binden Sie deren
  zweite Kopie vor dem ersten Aufruf.
- `nondeterm_map(m, f)` ruft `f` einmal pro Kandidat auf und bewahrt deren
  Reihenfolge. `nondeterm_bind(m, f)` verkettet die von jedem Aufruf
  zurückgegebenen Alternativen in derselben Reihenfolge, und leere Alternativen
  tragen keine Werte bei. Beide schließen den Typ des Callables aus einer
  benannten Funktion oder Closure. Eine aus einer Eingabe oder einem Capture
  zurückgegebene Referenz muss das Ergebnis überleben, das sie speichert.
- `nondeterm_strength` und `prob_strength` leihen ihre geteilte Eingabe (`&A`)
  aus und rufen deren `Clone`-Implementierung für jede Alternative auf, wobei
  Kandidatenreihenfolge und Wahrscheinlichkeitsgewichte erhalten bleiben. Leiht
  ein Klon aus seiner Quelle aus, halten Sie die Quelle während der Verwendung
  des Ergebnisses am Leben.
- `prob_bind` multipliziert jedes äußere Gewicht mit dem Gewicht des
  entsprechenden inneren Ergebnisses, ohne doppelte Werte zusammenzuführen.
  `prob_bernoulli(p)` begrenzt `p` auf `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` übergibt die frühere Ausgabe als erstes Argument
  an `combine` und die Callback-Ausgabe als zweites.

## 5. Ludics und begrenzte verzögerte Schnittelimination {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` stellt eine zweiteilige **Ludics**-Schicht (Girards
interaktionsbasierte Beweissemantik) bereit, die von der Verifikationsstrategie
`coherent` konsumiert wird
([graduelle Verifikation](../verification/gradual-verification.md)).

### Protokolloberfläche (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Element | Signatur / Art | Semantik |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Prüft positives Budget und Locus-Polarität auf einem Design |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Konjunktion der Schnitteliminations-Gates beider Designs |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Wendet `cut_elim_admits_normal_form_at` auf beide Designs an |
| `cut_elim_normal_form_exists` | Bewiesenes `theorem` | Positives Budget mit `steps_used <= depth_budget` lässt Reduktion zu |
| `cut_elim_commutes_with_composition` | Bewiesenes `theorem` | Positive Budgets komponieren additiv und bleiben zulässig |
| `orthogonal_iff_cut_succeeds` | Bewiesenes `theorem` | Positive linke und rechte Budgets implizieren `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | Bewiesenes `theorem` | Polaritätsdualität ist involutiv |
| `ludics_lazy_evaluation_required` | Bewiesenes `theorem` | Verzögerter Cofix-Modus schließt Eager-Auswertung aus |

### Begrenzte verzögerte Schnittelimination (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Da Ludics-Designs unendlich verzweigen können, stellt
`core.action.ludics_lazy` Strategien verzögert über Beobachtungsspuren und
Produktivitätszeugen aus `core.base.coinductive` dar.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implementiert `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`) und
`Debug`. `OrthogonalityVerdict` implementiert `Clone`, `Copy`, `PartialEq`,
`Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`, `"depth-bound-reached"`)
und `Debug`.

| Element | Signatur | Semantik |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Ein verzögertes Ludics-Design konstruieren |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Prüft Bewachtheit von `corec_calls` über `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Standardmäßige begrenzte Reduktionstiefe |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Produktivitätsgesteuerte Schnittelimination: gibt sofort `DepthExceeded` zurück, wenn eines der Designs nicht produktiv ist; führt sonst `bisimilar_up_to(trace1, trace2, depth_bound)` aus |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Bildet `Normalised` auf `Orthogonal`, `NotBisimilar` auf `NonOrthogonal` und `DepthExceeded` auf `DepthBoundReached` ab |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` für `Orthogonal` und `NonOrthogonal`; `false` für `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` nur für `DepthBoundReached` |

Bewiesene Theoreme (`proof by auto`) in `core.action.ludics_lazy`:
`bounded_cut_elim_sound`,
`depth_bound_reached_distinct_from_non_orthogonal` und
`productivity_gate_necessary`.

## 6. Eichkanonisierung (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

Die Kanonisierung ersetzt jede Folge aufeinanderfolgender `EpsilonObserve`-Schritte
durch eine einzelne Beobachtung und bewahrt die Reihenfolge aller anderen
Primitive. Ein leeres Enactment wird zur Rang-Null-Identität (`name: "id_ε"`)
für seine ursprüngliche Artikulation; ein nicht-leeres Enactment behält seinen
Aktivierungsrang und seine Artikulation mit `name: "ε_canonical"`.

`gauge_equivalent` vergleicht die Aktivierungsränge und die geordneten
Primitiv-Sequenzen zweier kanonischer Formen. Lesen Sie den Rang mit
`activation_rank()`, die Länge mit `step_count()` und ein einzelnes Primitiv
mit `step(index)` (nullbasiert; außerhalb der Grenzen liefert `Maybe.None`).

| Funktion | Signatur | Semantik |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Reduziert `e` auf seine Eich-Normalform |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` genau dann, wenn `canonicalise(a)` und `canonicalise(b)` denselben Rang und dieselbe Primitiv-Sequenz teilen |
| `canonical_size` | `fn(e: Enactment) -> Int` | Schrittanzahl von `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` genau dann, wenn `e` in Rang und Schrittsequenz bereits seiner kanonischen Form entspricht |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Laufzeitprüfung, dass `canonicalise(canonicalise(e))` mit `canonicalise(e)` übereinstimmt |

Das Audit-Gate `verum audit --round-trip` durchläuft den `α ⊣ ε`-Roundtrip
jedes Theorems und meldet die Zugehörigkeit zu Eich-kanonischen
Äquivalenzklassen.

## 7. Audit-Urteile und Kohärenzüberwachung (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` bietet eine Einzel-Enactment-ε-Prüfung,
Batch-Berichte zur Eichkonsistenz sowie einen Streaming-`CoherenceMonitor`.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Funktion | Signatur | Semantik |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Rendert `"consistent"`, `"too-weak"`, `"too-strong"` oder `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Kanonisiert `observed` und validiert gegen `declared` (siehe Regeln unten) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Vergleicht jeden Eintrag in `observed` über `gauge_equivalent` mit dem kanonisierten ersten Eintrag |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Delegiert an `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Erstellt einen leeren Monitor mit `representative: Maybe.None` und Zählern auf null |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | Die erste Beobachtung setzt `representative` und gibt `true` zurück; nachfolgende Beobachtungen erhöhen `consistent` (`true`) oder `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Erstellt eine `ConsistencyReport`-Momentaufnahme des Monitors |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` genau dann, wenn `m.divergent == 0` (vakuös `true`, wenn leer) |

**Von `verify_epsilon` durchgesetzte Regeln:**

- `Primitive.EpsilonObserve`: gibt `AuditVerdict.TooWeak` zurück, wenn ein
  Schritt im kanonisierten Enactment nicht beobachtend ist; andernfalls `Consistent`.
- `Primitive.EpsilonProve`: gibt `AuditVerdict.TooStrong` zurück, wenn kein
  Schritt `is_proof_producing` erfüllt; andernfalls `Consistent`.
- `Primitive.EpsilonConstruct`: gibt `AuditVerdict.TooStrong` zurück, wenn das
  kanonisierte Enactment nicht leer ist und keinen Schritt enthält, der
  `is_constructive` erfüllt; andernfalls `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` und
  `EpsilonClassify`: geben `AuditVerdict.Consistent` zurück.

Weder `ConsistencyReport` noch `CoherenceMonitor` aggregieren über mehrere
Primitive hinweg: Beide sind auf ein einzelnes `epsilon` beschränkt, zählen
konsistente und divergierende Enactments als `Int`-Felder und behalten nur
das erste kanonisierte Enactment als `representative`.

:::tip{title="Namenskollisionen mit verdict_as_text vermeiden"}
`core.theory_interop.coord` definiert ebenfalls eine öffentliche Funktion
namens `verdict_as_text` für `TranslationVerdict`. Wenn Sie beide Module in
derselben Datei importieren, qualifizieren Sie den Aufruf
(`core.action.verify.verdict_as_text`) oder importieren Sie nur die benötigte
Variante.
:::

## Aktuelle Einschränkungen {#current-limitations}

- **Strukturelle parallele Komposition:** `enact_par` führt Schritte und
  Aktivierungsrang derzeit identisch zu `compose` zusammen; eine gesonderte
  Verschränkungs- oder Prozesskalkül-Eichkanonisierung ist noch nicht
  implementiert.
- **Konkrete Monadenträger:** `Quantum<A>` umhüllt derzeit ein opakes
  `state_tag: Text` und den Wertträger `A` statt komplexer
  Hilbertraum-Amplitudenvektoren, Gatter oder physikalischer Messprimitive.
  `Probability<A>` modelliert nur endliche diskrete Träger (keine
  stetigen Verteilungen; siehe `core.math.giry` für Referenzmaßdichten).
- **Erststufige Monadengesetz-Modelle:** Bewiesene Monadengesetz-Theoreme in
  `core.action.monads.*` werden über entscheidbare erststufige Trägermodelle
  entladen (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`,
  Basispunktmassen, `QuantumState`, `ExcModel`, Kandidatenzahlen,
  `IoTraceModel`) statt über höherstufige extensionale Funktionsgleichheit.
- **Begrenzte Ludics:** Schnittelimination und Orthogonalität in
  `core.action.ludics_lazy` arbeiten auf Beobachtungsspuren endlicher Tiefe,
  die durch `depth_bound` begrenzt sind. `DepthExceeded` /
  `DepthBoundReached` wird gemeldet, wenn eines der Designs das
  Produktivitäts-Gate nicht besteht (`!lazy_design_is_productive(...)`);
  produktive Spuren, die bis `depth_bound` übereinstimmen, geben
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`) zurück.

## Status {#status}

| Submodul | Status | Konformitätssuite |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` und `writer` bestehen unter dem Interpreter; `io` und `reader_state` bleiben unverifiziert) |

## Siehe auch {#see-also}

- [Verifikation → Actic-Dual](../verification/actic-dual.md) — das AC/OC-Dualitätstheorem.
- [Verifikation → Graduelle Verifikation](../verification/gradual-verification.md) — die Verifikationsstrategien `coherent_static`, `coherent_runtime` und `coherent`.
- [Verifikation → Kohärenz](../verification/coherence.md) — operationale Kohärenzgarantien.
- [Werkzeuge → CLI](../tooling/cli.md#audit-subcommands) — die Audit-Gates `--epsilon`, `--round-trip` und `--coherent`.
- [Stdlib → math](./math.md) — das OC-seitige Gegenstück, auf dessen Objekte Enactments abzielen.
- [Stdlib → Theory Interop](./theory-interop.md) — die Roundtrip-Brücke `oc_dc_bridge` und MSFS-Koordinaten.
