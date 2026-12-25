---
sidebar_position: 12
title: "Calcolo architetturale modale-temporale (MTAC)"
description: "Ragionare su QUANDO vengono prese le decisioni architetturali, CHI le osserva e sotto QUALE modalità valgono. Sei operatori MAL, cinque osservatori canonici, sei anti-pattern."
slug: "/it/docs/architecture-types/mtac"
locale: "it"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Calcolo architetturale modale-temporale (MTAC) {#modal-temporal-architectural-calculus-mtac}

La tipizzazione architetturale statica risponde a *che cosa è
permesso in questo momento*. I sistemi reali richiedono risposte anche
a *quando è stato deciso?*, *chi lo osserva?* e *sotto quale modalità
vale?*. Il **Calcolo architetturale modale-temporale (MTAC)** è
l'estensione di ATS-V nel tempo ramificato, nelle decisioni
architetturali, negli osservatori di Yoneda e nella qualificazione
modale/temporale.

Le notazioni statiche classiche trattano l'architettura come un
singolo punto nello spazio delle forme. MTAC tratta l'architettura
come un funtore:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC aggiunge primitive in `core.architecture.mtac` (che rispecchiano
`crates/verum_kernel/src/arch_mtac.rs`) per far rispettare una classe
dedicata di anti-pattern — difetti che riguardano *quando*, *sotto
quale ramo decisionale* e *per quale osservatore* anziché *che cosa*.
I sei anti-pattern MTAC (`AP-027` .. `AP-032`) risiedono in questo
livello.

Questa pagina tratta le primitive, i cinque osservatori canonici, i sei
operatori della Modal Architectural Logic (MAL) e il modo in cui i gate
di audit li consumano.

## 1. Perché un livello temporale/modale? {#1-why-a-temporal-modal-layer}

Tre classi concrete di bug che la pura tipizzazione statica non può
intercettare:

### 1.1 Inconsistenza temporale {#1-1-temporal-inconsistency}

Le proprietà architetturali di un cog non restano stabili attraverso i
punti temporali campionati. Ciò che valeva a `t₀` subisce una deriva
entro `t₁`.

Esempio: i `temporal_samples` di un cog registrano `Foundation.Hott` a
`TimePoint.Now` e `Foundation.Cubical` a `TimePoint.Future(...)` senza
un ponte esplicito tra fondazioni — l'invariante
`Always(FoundationStable)` fallisce lungo la traiettoria.

Questo è [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilità controfattuale {#1-2-counterfactual-brittleness}

Una coppia decisionale controfattuale viene dichiarata senza invarianti
di stabilità espliciti (`stability_invariants: []`), oppure un
invariante di stabilità vale in un solo ramo dello scambio
(`HoldsBaseOnly` / `HoldsAltOnly`).

Esempio: valutare uno scambio tra due scelte di trasporto o di
fondazione senza dichiarare quali `ArchProposition` (come
`PublicApiUnchanged` o `FoundationStable`) debbano sopravvivere allo
scambio equivale a dichiarare la stabilità dall'assenza di evidenze.

Questo è [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violazione della proprietà universale {#1-3-universal-property-violation}

Un'asserzione di unicità per proprietà universale viene formulata
senza un testimone di unicità (`claimed_universal_property` impostato
con `uniqueness_witness: None`). Senza esibire il testimone, il cog
non può fungere da modello Yoneda-canonico.

Esempio: un cog rivendica una garanzia di unicità da proprietà
universale per una fattorizzazione senza fornire l'identificatore
`uniqueness_witness` che ne scarica l'unicità.

Questo è [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. L'insieme delle primitive MTAC {#2-the-mtac-primitive-set}

Il modulo `core.architecture.mtac` di Verum (che rispecchia
`verum_kernel::arch_mtac`) definisce i tipi MTAC canonici:

```verum
public type TimePoint is
    | Past(Int)              // Secondi Unix-epoch (passato concreto)
    | Now                    // Istante corrente
    | Future(Int)            // Timestamp proiettato
    | Counterfactual(Text);  // Etichetta di ramo di storia alternativa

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
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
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
    | BoundedReversible(Int);  // window_seconds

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

`TimePoint` forma un ordine parziale non lineare (non un ordine totale
stretto): `time_point_precedes` ordina `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, mentre etichette `Counterfactual(branch)`
distinte sono incomparabili (`time_counterfactual_branches_isolated()`).

Sul lato kernel (`verum_kernel::arch_mtac`), `ModalAssertion::Counterfactual`
e `ArchProposition::Custom` usano campi struct con nome corrispondenti
agli stessi tag (`"counterfactual"` e `"custom"`), vincolati su entrambi
i lati da `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. L'insieme canonico dei cinque osservatori {#3-the-five-roster-observer-set}

I cinque tipi canonici di osservatore di MTAC sono esaustivi e vengono
restituiti da `observer_full_canonical_roster()` (dimensione fissata a 5
da `observer_roster_size_invariant()`). Per il lemma di Yoneda
algoritmico applicato all'architettura, la `ModuleShape` di un cog è
univocamente caratterizzata dalle sue proiezioni su tutti e cinque gli
osservatori (si veda `core.architecture.yoneda.ShapeObservation`):

| Osservatore | Tag | Superficie di proiezione |
|-------------|-----|--------------------------|
| **`EndUser(kind)`** | `end_user` | Interfaccia pubblica: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Appartenenza alla composizione + capability di confine (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Profilo a livello di deployment: `at_tier`, `foundation`, `lifecycle`, capability di persistenza. |
| **`Auditor(audit_kind)`** | `auditor` | Proiezione completa di `ModuleShape` (l'osservatore più rigoroso). |
| **`Adversary(threat_model)`** | `adversary` | Superficie d'attacco: `exposes` + capability di rete in uscita / esecuzione. |

Gli osservatori *non* sono un sistema di permessi a runtime — sono le
proiezioni di funtori rappresentabili usate per l'equivalenza di Yoneda
e l'attribuzione di audit. Un refactoring è Yoneda-equivalente solo
quando ogni osservatore nell'intero insieme di 5 concorda (la chiusura
`AT-3` `kernel_arch_yoneda_canonical_roster_complete` rifiuta i
sottoinsiemi curati manualmente).

Le mancate corrispondenze di registro dell'osservatore nella prosa
della cronaca di audit vengono intercettate da
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
nella banda CVE-AH, che si attiva quando un ruolo di osservatore
asserisce in un registro in conflitto (ad esempio, un'osservazione
`EndUser` che formula una pretesa in un registro da revisore o da legge
architetturale). Questo è distinto da
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), che si attiva
su refactoring architetturali dichiarati privi del rispettivo aggiunto
inverso.

## 4. I sei operatori modali {#4-the-six-modal-operators}

I sei operatori `ModalAssertion` formano la **Modal Architectural Logic
(MAL)** — combinando due operatori modali S4/S5, tre operatori
temporali LTL e un condizionale controfattuale:

| Operatore | Notazione | Classificazione | Significato operativo |
|-----------|-----------|-----------------|-----------------------|
| `Necessity(A)` | `□ A` | Modale (`modal_is_modal`) | `A` deve valere in ogni futuro / ramo decisionale possibile. |
| `Possibility(A)` | `◇ A` | Modale (`modal_is_modal`) | `A` vale in almeno un futuro / ramo decisionale possibile. |
| `Eventually(A)` | `◇F A` | Temporale (`modal_is_temporal`) | `A` vale in qualche `TimePoint` futuro. |
| `Always(A)` | `□G A` | Temporale (`modal_is_temporal`) | `A` vale in ogni `TimePoint` futuro. |
| `Until(A, B)` | `A U B` | Temporale (`modal_is_temporal`) | `A` vale finché non vale `B`. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Controfattuale (né modale né temporale) | Se `A` valesse sotto una decisione alternativa, varrebbe `B`; fa da ponte verso il [motore controfattuale](./counterfactual.md). |

Il vincolo di solidità `modal_temporal_disjoint()` garantisce che
`modal_is_modal` e `modal_is_temporal` siano strettamente disgiunti su
tutte e sei le varianti, con `CounterfactualImpl` che occupa il proprio
ramo dedicato.

## 5. Il contesto diagnostico {#5-the-diagnostic-context}

`verum_kernel::arch_anti_pattern::DiagnosticContext` del kernel
contiene gli slot di input MTAC consumati dai verificatori della fase
bundle:

| Campo in `DiagnosticContext` | Tipo (kernel) | Che cosa traccia |
|------------------------------|---------------|------------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Forme campionate attraverso punti temporali per la stabilità temporale. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Scambi decisionali e i relativi `stability_invariants` dichiarati. |
| `refactorings_without_adjoint` | `Vec<String>` | Refactoring dichiarati senza un testimone aggiunto inverso. |
| `claimed_universal_property` | `Option<String>` | Asserzione di unicità per proprietà universale associata al cog. |
| `uniqueness_witness` | `Option<String>` | Termine testimone che scarica `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Evoluzioni future dichiarate e relative stringhe trigger. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Flag di concordanza per singolo osservatore per un refactoring dichiarato Yoneda-equivalente. |

Ogni anti-pattern MTAC consuma i propri slot dedicati, mentre `AP-036`
nella banda CVE-AH consuma `observer_role_register_mismatches`:

| Anti-pattern | Campi consumati |
|--------------|-----------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Aggiunzioni — il refactoring come trasformazione tipizzata {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` è il punto di ingresso per
l'[analizzatore di aggiunzioni](./adjunctions.md), che riconosce
**quattro aggiunzioni architetturali canoniche** (oltre a
`CustomAdjunction(Text)`) e ne riporta i manifesti di
preservazione/guadagno:

- **Inline ⊣ Extract** (`InlineExtract`) — incorporare in linea un
  modulo/helper (aggiunto sinistro) vs estrarlo in un proprio cog
  (aggiunto destro).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — rendere
  concreta un'interfaccia generica (sinistro) vs generalizzare
  un'interfaccia concreta (destro).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — suddividere un cog in
  sotto-cog (sinistro) vs fondere più sotto-cog in uno solo (destro).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — rendere più restrittivi
  gli invarianti di confine in `preserves` (sinistro) vs allentarli
  (destro).

Per ciascuna coppia riconosciuta, l'analizzatore verifica la simmetria
speculare (`adjunction_witness_is_adjoint_of(f, g)`) ed emette un
**manifesto di preservazione/guadagno** (`PreservedCoverage` e
`GainedCoverage`). Le cronache di audit archiviano questi manifesti in
modo che la storia dell'evoluzione architetturale del progetto sia a
sua volta verificabile.

## 7. La banda degli anti-pattern MTAC {#7-the-mtac-anti-pattern-band}

I sei anti-pattern MTAC (`AP-027` .. `AP-032`) si attivano tutti nella
**fase bundle** — richiedono campioni temporali multi-punto, coppie
decisionali, testimoni di refactoring o proiezioni di osservatori
fornite sull'intero grafo del progetto anziché su un singolo AST di
modulo statico.

Un riepilogo:

- **AP-027 TemporalInconsistency** — la fondazione subisce una deriva
  tra due o più punti temporali campionati in `temporal_samples`
  (errore).
- **AP-028 CounterfactualBrittleness** — una `CounterfactualPair`
  dichiara un elenco `stability_invariants` vuoto (avviso).
- **AP-029 MissedAdjoint** — un refactoring è dichiarato senza la sua
  coppia aggiunta inversa (avviso).
- **AP-030 UniversalPropertyViolation** — un'asserzione di unicità per
  proprietà universale è formulata con `uniqueness_witness: None`
  (errore).
- **AP-031 PhantomEvolution** — un'istanza `ArchEvolution` dichiarata
  presenta un trigger vuoto o `"never"` (avviso).
- **AP-032 YonedaInequivalentRefactor** — un refactoring dichiarato
  Yoneda-equivalente modifica almeno una proiezione di osservatore in
  `yoneda_observer_diff` (errore).

Le mancate corrispondenze di registro di ruolo dell'osservatore nella
prosa della cronaca di audit sono intercettate da
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
nella banda CVE-AH, non da un anti-pattern MTAC.

Ciascuno è specificato integralmente in
[Anti-pattern modali-temporali](./anti-patterns/mtac.md).

## 8. Esempio pratico — evoluzione e impegni modali {#8-worked-example-evolution-and-modal-commitments}

Utilizzo diretto dei tipi di dati `core.architecture.mtac` nel codice
Verum per dichiarare una decisione risolta sulla rotazione delle
chiavi, un percorso di evoluzione reversibile e una coppia di stabilità
controfattuale:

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

Che cosa verificano i controlli MTAC su questi dati:

- `trigger` non è vuoto né `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` non si attiva.
- `stability_invariants` non è vuoto (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` non si
  attiva.
- Entrambi i valori `Decision` risolvono verso opzioni dichiarate
  (`decision_is_resolved` restituisce `true`).

A livello di attributo, `verum_kernel::arch_parse::parse_mtac_decision`
effettua anche il parsing della forma ausiliaria `@mtac_decision(...)`
usando nomi di variante privi di parametri (`TimePoint.Now`, uno
qualsiasi dei cinque nomi `Observer`,
`ArchProposition.FoundationStable` / `PublicApiUnchanged` e una
qualsiasi delle sei modalità MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Perché MTAC fa parte di ATS-V e non del sistema di proprietà {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Una domanda naturale: *perché MTAC è architetturale anziché per
singola funzione?* Due ragioni:

1. **Granularità.** MTAC traccia decisioni e percorsi evolutivi lungo
   l'*intero ciclo di vita del progetto* — una decisione sulla
   fondazione o sulla composizione presa alla v1.0 può essere ancora
   portante alla v3.5. Annotazioni modali per singola funzione
   moltiplicherebbero l'onere di annotazione senza aggiungere
   precisione.
2. **Proiezioni degli osservatori.** L'insieme canonico dei cinque
   osservatori (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
   `Adversary`) proietta la `ModuleShape` di un cog (`exposes`,
   `requires`, `foundation`, `at_tier`, `lifecycle`, `composes_with`).
   Tali proiezioni sono intrinsecamente a livello di cog e di corpus.

MTAC risiede pertanto nella superficie architetturale, dove decisioni,
evoluzioni ed equivalenze tra osservatori vengono verificate sulle
forme e registrate nella cronaca di audit.

## 10. Riferimenti incrociati {#10-cross-references}

- [Anti-pattern MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Ragionamento controfattuale](./counterfactual.md) — il motore che
  valuta `CounterfactualPair` e `InvariantStatus`.
- [Aggiunzioni](./adjunctions.md) — le quattro aggiunzioni
  architetturali canoniche.
- [Protocollo di audit](./audit-protocol.md) — i gate
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) che
  consumano le primitive MTAC.
- [Operazionalizzazione](./operationalisation.md) — helper MTAC su dati
  puri e vincoli di solidità in `core.architecture.mtac`.
- [Tre assi ortogonali](./orthogonality.md) — perché MTAC è
  architetturale e non per singola funzione.
