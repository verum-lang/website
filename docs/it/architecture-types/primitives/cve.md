---
sidebar_position: 9
title: "CVE — Primitive costruttive / verificabili / eseguibili"
description: "Il lato CVE di ATS-V: dichiarazioni Purpose con soglie K/V/E, contenitore ShapeDeclarations, classificatori CognitiveSubstrate / FormalAnchoring / ExecutabilitySense, SelfReferenceWitness con FixpointClass. Ogni valore che un cog può inserire sotto declarations: ShapeDeclarations { ... }."
slug: "/it/docs/architecture-types/primitives/cve"
locale: "it"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — Primitive costruttive / verificabili / eseguibili {#cve-constructive-verifiable-executable-primitives}

Le otto primitive per-cog di ATS-V ([Capability](./capability.md) …
[Shape](./shape.md)) descrivono **che cosa fa un cog**. Le **primitive CVE**
descritte in questa pagina illustrano **come il cog attesta il proprio
scarico** — ciò che dichiara costruttivamente *presente*, ciò che dichiara
verificabilmente *controllato* e ciò che dichiara eseguibilmente *pronto*.

Il meccanismo CVE è ciò che trasforma l'intento architetturale in un
obbligo verificabile. Un cog che dichiara `lifecycle: Lifecycle.Theorem("v1.0")`
sta formulando un'asserzione; il suo `CveClosure` insieme a `ShapeDeclarations`
registrano le citazioni di scarico e le soglie K / V / E che delimitano
l'audit di tale asserzione.

Questa pagina è il **punto di ingresso delle primitive** per CVE — ogni
variante, ogni costruttore intelligente e ogni scala di soglie in
`core.architecture.types` (rispecchiati in `verum_kernel::arch`). Per il
quadro concettuale (la tassonomia Lifecycle a sette simboli, il protocollo
di audit a sette livelli e la chiusura CVE a tre assi), consultare la
sottodirectory [`cve/`](../cve/overview.md).

## 1. Il contenitore — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

Ogni dichiarazione `@arch_module(...)` può includere un campo di livello
superiore `declarations: ShapeDeclarations { ... }`. Il record contenitore:

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

Tutti e cinque i campi sono `Maybe<...>` — ogni dichiarazione CVE è
**opzionale** in modalità soft (`shape_declarations_empty()` riempie ogni
slot con `Maybe.None`). I cog nelle fasi iniziali del Lifecycle (`Hypothesis`,
`Postulate`) possono omettere `declarations`; in modalità `strict: true`,
omettere `purpose` attiva
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) e,
per un cog `Theorem` `[T]` in modalità rigorosa, omettere `substrate` attiva
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

Cinque campi, cinque aspetti distinti:

| Campo | Domanda a cui risponde |
|---|---|
| `purpose`        | Qual è il ruolo di questo cog e quali soglie minime K/V/E ne terminano l'audit? |
| `substrate`      | Quale modalità cognitiva di articolazione adotta il cog — analitico-decomposizionale, olistico-relazionale, centrata sull'azione o di trasmissione della tradizione? |
| `anchoring`      | Quale tradizione formale garantisce la chiusura sui tre assi — Curry-Howard-Lawvere, teoria degli automi, teoria del controllo, protocolli distribuiti, sistemi funzionali o progettazione istituzionale? |
| `e_sense`        | Quale accezione di «eseguibile» si applica — prontezza strutturale (canonica per CVE-E), esecuzione corrente o cronaca post-factum? |
| `self_reference` | Se il cog presenta una forma autoreferenziale, quale operatore `T_X`, punto fisso `Fix(T_X)` e teorema del punto fisso (`Banach` / `Tarski` / `Adamek` / `Custom`) la scaricano? |

## 2. `Purpose` — ruolo + soglie K/V/E {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

Un `Purpose` è il **contratto di terminazione dell'audit** del cog. Il campo
`role` è un'etichetta concisa leggibile dall'uomo per il ruolo del cog, e i
tre campi soglia stabiliscono i livelli minimi K / V / E sufficienti per
chiudere l'audit per quel ruolo. Quando viene omesso in modalità soft,
`purpose_default()` fornisce `role: "unspecified"` con soglie
`(FullWitness, TypecheckPlusTests, StructurallyReady)`.

### 2.1 L'asse K — Costruttivo {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // testimone esplicito, computabile e di prima classe
    | TypedSchema            // uno schema tipizzato con parametri è sufficiente
    | ReferenceImplBounded;  // un'implementazione di riferimento limitata è sufficiente
```

Lettura: quanto deve essere *costruttivamente presente* l'artefatto per il proprio ruolo?

| Soglia K | Lettura | Uso tipico |
|---|---|---|
| `FullWitness`            | Un testimone costruttivo esplicito, computabile e di prima classe senza lacune. | Cog di grado teorema con testimoni formali |
| `TypedSchema`            | È sufficiente uno schema con parametri tipizzati (ad esempio, un'interfaccia generica sotto vincoli di tipo). | Gran parte dei cog della stdlib di produzione |
| `ReferenceImplBounded`   | È sufficiente un'implementazione di riferimento limitata a un dominio dichiarato. | Cog in fase iniziale o a dominio limitato |

### 2.2 L'asse V — Verificabile {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

Lettura: con quale soglia di verifica si chiude l'audit sull'asse V?

| Soglia V | Lettura | Uso tipico |
|---|---|---|
| `FullFormalProof`     | Una prova automatica controllata dal kernel nella metateoria scelta scarica le asserzioni del cog. | Primitive crittografiche, solidità del kernel |
| `TypecheckPlusTests`  | Il type checker di Verum più una batteria di test nominata con copertura dichiarata. | Gran parte dei cog della stdlib |
| `NamedCertification`  | Superamento di un audit esterno nominato o di una suite di conformità (come FIPS o Common Criteria). | Primitive di grado di conformità |

### 2.3 L'asse E — Eseguibile {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

Lettura: in quale accezione di eseguibilità (all'interno del quadro canonico
`StructuralReadiness`) deve chiudersi il cog sull'asse E?

| Soglia E | Lettura | Uso tipico |
|---|---|---|
| `StructurallyReady`  | Distribuibile in qualsiasi ambiente della classe dichiarata. | Librerie portabili e cog di produzione |
| `DeployedInOneEnv`   | È sufficiente la distribuibilità in uno specifico ambiente di destinazione. | Servizi e integrazioni vincolati a un ambiente |
| `FunctorialOnly`     | È sufficiente un funtore in una categoria; non è richiesta alcuna distribuzione runtime autonoma. | Cog puramente matematici o metateorici |

### 2.4 Composizione delle tre soglie {#2-4-composing-the-three-thresholds}

Le tre soglie insieme formano una **tripla (K, V, E)** che delimita
l'audit. Un cog che dichiara
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`
si impegna allo scarico portabile più rigoroso.

Composizioni convenzionali:

| Tipo di cog | Tipica (K, V, E) |
|---|---|
| Cog stdlib di produzione | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| Servizio vincolato all'ambiente | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| Primitiva crittografica | `(FullWitness, FullFormalProof, StructurallyReady)` |
| Cog di teoria pura       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| Cog esplorativo          | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — stile di spiegazione {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

Quattro substrati canonici. CVE stesso opera sotto
`AnalyticDecompositional`; i substrati alternativi sono pari grado nei
rispettivi domini di validità, e l'autodichiarazione del substrato fa parte
dell'igiene operativa di CVE:

| Substrato | Lettura | Focus dell'audit |
|---|---|---|
| `AnalyticDecompositional` | Artefatto scomposto in proiezioni K / V / E separate i cui verdetti vengono assemblati. | Struttura dei tipi, disciplina di decomposizione (predefinito CVE) |
| `HolisticRelational`      | Artefatto valutato come nodo non scomponibile in una rete di relazioni. | Composizione tra cog, accordo tra osservatori |
| `ActionCentric`           | L'azione stessa è l'oggetto primario (padronanza pratica, esecuzione). | Disciplina delle capability, comportamento osservabile a runtime |
| `TraditionTransmitting`   | Identità preservata attraverso la riproduzione multigenerazionale lungo un lignaggio. | Disciplina delle citazioni, allineamento del lignaggio |

L'helper predefinito:

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

In modalità rigorosa, un cog `Lifecycle.Theorem` `[T]` privo di `substrate`
dichiarato attiva
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038).

## 4. `FormalAnchoring` — fondamento teorico-dimostrativo {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

Sette varianti (sei tradizioni nominate più un'uscita aperta per estensioni).
Ciascuna nomina il triplice registro formale che ancora la chiusura
K / V / E del cog:

| Ancoraggio | Apparato a triplice registro |
|---|---|
| `CurryHowardLawvere`   | Logica ↔ tipi ↔ categorie — l'ancoraggio canonico per artefatti matematici e di ingegneria del software |
| `AutomataTheory`       | Grammatiche ↔ automi ↔ linguaggi — linguaggi formali e parser |
| `ControlTheory`        | Equazioni di stato ↔ funzioni di trasferimento ↔ realizzazioni — sistemi dinamici |
| `DistributedProtocols` | Specifiche ↔ modelli di esecuzione ↔ tracce osservabili — sistemi distribuiti |
| `FunctionalSystems`    | Sintesi afferente ↔ programma d'azione ↔ accettore del risultato — sistemi fisiologici comportamentali e cognitivi |
| `InstitutionalDesign`  | Struttura normativa ↔ procedura decisionale ↔ pratiche stabilizzate — istituzioni sociali e di governance |
| `CustomAnchoring(name)`| Ancoraggio registrato dall'utente al di fuori delle sei tradizioni nominate |

Valore predefinito:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

Quando un cog `Lifecycle.Theorem` `[T]` utilizza una `Foundation` al di fuori
dei sei profili di dominio CHL (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) senza dichiarare `anchoring`, si attiva
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
(`Error` in modalità strict, `Warning` in modalità soft). Si noti che
`@arch_module(declarations: ShapeDeclarations { anchoring: ... })`
analizza direttamente le sei varianti unitarie tramite risoluzione dei nomi serde.

## 5. `ExecutabilitySense` — che cosa significa «eseguibile» {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

Tre accezioni che disambiguano l'asse CVE-E (si veda
[Tre assi CVE §3.0](../cve/three-axes.md#three-senses)):

| Accezione | Lettura |
|---|---|
| `StructuralReadiness`  | L'artefatto ammette una rappresentazione funzionante distribuibile in un ambiente idoneo. È l'**unica accezione canonica** di CVE-E. |
| `CurrentExecution`     | L'artefatto è attualmente in esecuzione in produzione al momento della dichiarazione. Più forte di E, ma non equivalente alla ridistribuibilità strutturale. |
| `PostFactumChronicle`  | Storico accumulato delle esecuzioni passate (materiale per la cronaca dell'antifragilità, non prova di CVE-E). |

L'helper `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(fissato da `executability_sense_canonical_unique()`) restituisce `true`
esclusivamente per `StructuralReadiness`.

## 6. `SelfReferenceWitness` — scarico del punto fisso {#6-selfreferencewitness-fixed-point-discharge}

Quando la `ModuleShape` di un cog presenta un pattern autoreferenziale — il
suo stesso percorso di modulo compare in `composes_with`, oppure il suo stesso
percorso compare in un target di capability su `exposes` o `requires` — il
cog deve dichiarare un `SelfReferenceWitness` che indichi l'operatore `T_X`,
il punto fisso `Fix(T_X)` e la classe di teorema del punto fisso che scaricano
la ricorsione:

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

Tre sottoclassificatori codificano la tripla di proprietà universale
`(category, endomorphism_class, theorem)`:

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` fornisce quattro costruttori intelligenti che
rispecchiano `verum_kernel::arch::FixpointClass`:

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

All'interno di `@arch_module(declarations: ShapeDeclarations { self_reference: ... })`,
`verum_kernel::arch_parse::parse_fixpoint_class` accetta queste quattro
chiamate a costruttori intelligenti (ad esempio `fixpoint_class: fixpoint_class_banach()`).

### 6.1 I tre teoremi canonici {#6-1-the-three-canonical-theorems}

| Categoria | Endomorfismo | Teorema | Costruttore intelligente | Quando usarlo |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | Endomorfismo contraente in uno spazio metrico (punto fisso unico convergente) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | Operatore monotono su un reticolo completo (punto fisso minimo / massimo) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | Endofuntore continuo su una categoria cocompleta (punto fisso dell'algebra iniziale) |

Per teoremi del punto fisso personalizzati (`fixpoint_class_custom_fixpoint("...")`),
abbinare la citazione a `@framework(...)` affinché
`verum audit --framework-axioms` enumeri la base citata. (Si noti che
`check_self_reference_without_operator` stessa controlla soltanto
`d.self_reference.is_some()` quando `ctx.self_module_path` non è vuoto —
non ispeziona il lifecycle del cog operatore né esegue controlli incrociati su
`@framework(...)` automaticamente.)

### 6.2 Cog non autoreferenziali {#6-2-non-self-referential-cogs}

I cog non autoreferenziali lasciano `self_reference: Maybe.None`. In
`verum_kernel::arch_anti_pattern`,
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)
si attiva (`Error` in modalità strict, `Warning` in modalità soft) ogni volta
che `ctx.self_module_path` non è vuoto e compare in `composes_with` o in un
target di capability `exposes` / `requires` mentre `self_reference` è
`Maybe.None`. (`ctx.self_module_path` è esercitato dai test del kernel e da
`arch_probe`; non è ancora popolato da `phase_ats_v`, `verum arch check`
o `verum audit --arch-corpus`.)

## 7. `CveAxisMode` — flag di presenza per asse {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` modella le tre valutazioni per asse nello spazio di
configurazione a 3³ = 27 celle `CveAxisMode³`. L'helper totale a 27 rami
`seven_configurations_closure_witness(c, v, e) -> Text` (fissato da
`seven_configurations_closure_exhaustive()`) mappa ogni cella sul suo
glifo CVE produttivo canonico (`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`,
`"[H]"` o `"[I]"`; `"[✗]"` Retracted è un metastato di ritiro esterno a
`CveAxisMode³`).

## 8. `CveClosure` — il record a doppia forma {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

La tripla di scarico per i tre assi CVE:

| Campo | Contiene |
|---|---|
| `constructive`          | Percorso di funzione o costruttore che produce il testimone costruttivo |
| `verifiable_strategy`   | Strategia dalla scala rigorosamente ordinata a nove gradini `VerifyStrategy`: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | Punto di ingresso eseguibile o comando di build/audit che dimostra il testimone |

All'interno di `@arch_module(...)`, `verum_kernel::arch_parse::parse_arch_module`
accetta sia la scrittura a record `cve_closure: CveClosure { ... }` sia i
tre campi piatti `cve_closure_C`, `cve_closure_V_strategy` e `cve_closure_E`.
Gli helper `cve_closure_degree(cve) -> Int` (0..=3) e
`cve_closure_is_fully_closed(cve) -> Bool` ispezionano direttamente la
completezza della chiusura. Si veda la [verifica graduale](../../verification/gradual-verification.md)
per la semantica della scala di verifica.

## 9. Lettura e scrittura di CVE — esempio completo {#9-reading-and-writing-cve-full-example}

Un cog gestore di registry che dichiara sia `cve_closure` sia l'intero
`ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

Lettura della dichiarazione:

- Il cog possiede un `cve_closure` completo (`constructive`,
  `verifiable_strategy`, `executable`), soddisfacendo `AP-010` e i
  requisiti di parsing strict.
- Il suo `purpose` si impegna alle soglie `(TypedSchema, TypecheckPlusTests,
  DeployedInOneEnv)`, soddisfacendo `AP-037`.
- Il suo `substrate` è `ActionCentric`, soddisfacendo `AP-038`.
- Il suo `anchoring` è `DistributedProtocols`, nominando la disciplina di
  verifica delle tracce di protocollo.
- Il suo `e_sense` è il canonico `StructuralReadiness`.
- Il suo testimone `self_reference` nomina il cog operatore, il cog punto
  fisso e `fixpoint_class_banach()`, soddisfacendo `AP-040` (`d.self_reference.is_some()`).

## 10. Tag diagnostici stabili e helper {#10-stable-diagnostic-tags-and-helpers}

Ogni primitiva CVE fornisce helper puri per tag e costruttori in
`core.architecture.types` (rispecchiati lato kernel in
`verum_kernel::arch`):

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

Ogni stringa di tag è verificata da test pin per l'allineamento incrociato
tramite [`cross-side-pin`](../cross-side-pin.md).

## 11. Valori predefiniti — cosa accade quando CVE viene omesso {#11-defaults-what-happens-when-cve-is-omitted}

Un cog che dichiara `@arch_module(...)` senza campo `declarations:`
riceve `declarations: Maybe.None`. In fase di audit, i valori predefiniti
e le regole in modalità rigorosa sono:

| Campo | Valore predefinito se omesso | Comportamento in modalità strict / verifica |
|---|---|---|
| `purpose`        | `Maybe.None` (fallback `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `strict: true` senza `purpose` attiva `AP-037 BoundlessAudit` (`Error`) |
| `substrate`      | `Maybe.None` (predefinito `AnalyticDecompositional`) | `strict: true` + `Lifecycle.Theorem` senza `substrate` attiva `AP-038 ImplicitSubstrate` (`Error`) |
| `anchoring`      | `Maybe.None` (predefinito `CurryHowardLawvere`) | `Lifecycle.Theorem` sotto fondazione non-CHL senza `anchoring` attiva `AP-039 AnchoringOverextension` (`Error` in strict, `Warning` in soft); si noti che oggi `parse_foundation` accetta solo le 6 fondazioni CHL, quindi `AP-039` viene esercitato programmaticamente |
| `e_sense`        | `Maybe.None` (predefinito canonico `StructuralReadiness`) | Le accezioni non canoniche sono distinte da CVE-E tramite `executability_sense_is_canonical_e` |
| `self_reference` | `Maybe.None` (non autoreferenziale) | Forma autoreferenziale senza testimone attiva `AP-040 SelfReferenceWithoutOperator` (`Error` in strict, `Warning` in soft) quando `ctx.self_module_path` è fornito (non ancora collegato in compilatore/CLI) |

## 12. Autoapplicazione — il meccanismo CVE tipizza sé stesso {#12-self-application-the-cve-machinery-types-itself}

Come ogni primitiva ATS-V, il meccanismo CVE tipizza sé stesso:
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
dichiara `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` — il cog che
definisce `Purpose`, `CognitiveSubstrate`, `FormalAnchoring`,
`ExecutabilitySense`, `SelfReferenceWitness` e `ShapeDeclarations` è
esso stesso verificato dallo stesso type checker architetturale.

Si veda [autoapplicazione](../self-application.md) per il modo in cui ATS-V
annota la propria implementazione.

## 13. Riferimenti incrociati {#13-cross-reference}

- [Tassonomia Lifecycle CVE a sette simboli](../cve/seven-symbols.md)
- [Protocollo di audit CVE a sette livelli](../cve/seven-layers.md)
- [Sette configurazioni CVE](../cve/seven-configurations.md)
- [Chiusura CVE a tre assi](../cve/three-axes.md)
- [Igiene dell'articolazione — approfondimento su `FixpointClass`](../cve/articulation-hygiene.md)
- [Cronaca delle revisioni architetturali](../cve/architectural-revisions.md)
- [Protocollo di audit — terminazione e gate](../audit-protocol.md)
- [Autoapplicazione](../self-application.md)
- [Test pin incrociati](../cross-side-pin.md)
