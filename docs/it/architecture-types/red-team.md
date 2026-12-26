---
sidebar_position: 91
title: "Modellazione avversaria delle minacce — vettori di attacco chiusi"
description: "Dieci vettori di attacco espliciti contro il sistema di tipi architetturale ATS-V (5 sulla superficie + 5 della banda CVE-AH), gli assiomi di chiusura che li neutralizzano e la disciplina di modellazione avversaria delle minacce alla base del catalogo."
slug: "/it/docs/architecture-types/red-team"
locale: "it"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# Modellazione avversaria delle minacce — vettori di attacco chiusi {#adversarial-threat-modelling-closed-attack-vectors}

Un sistema di tipi che intercetta gli errori in buona fede è necessario ma
non sufficiente. Un avversario che scrive dichiarazioni `@arch_module(...)`
sonderà i confini: quali verifiche sono decidibili sulla sola superficie,
quali dipendono dallo stato del kernel e quali mancano silenziosamente.
Questa pagina documenta i dieci vettori di attacco canonici contro
ATS-V — cinque contro la superficie canonica (AT-1..AT-5) e cinque contro
i concetti portanti della
[architettura CVE](./cve/overview.md) (AT-6..AT-10) — gli assiomi di
chiusura che li neutralizzano e la disciplina di modellazione avversaria
delle minacce usata per enumerare nuovi vettori.

## Vettore di attacco AT-1 — Falsificazione dell'ontologia delle capability {#attack-vector-at-1-capability-ontology-forgery}

**Configurazione.** Un cog malevolo dichiara una capability personalizzata
non registrata:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

In `core.architecture.types`, le capability personalizzate usano
`Capability.CustomCapability(Text)`, rispecchiata lato kernel da
`verum_kernel::arch::Capability::Custom { tag, schema }` con un record
`CapabilitySchema` (`description`, `transfers_privilege`, `subsumed_by`).
A tempo di parsing, `@arch_module(...)` converte `Capability.Custom("admin")`
(e qualsiasi espressione di capability non riconosciuta) in
`verum_kernel::arch::Capability::Custom` con valori predefiniti conservativi
dello schema (`transfers_privilege: false`).

**Perché funzionerebbe senza chiusura.** Il parser del kernel popola lo
schema con valori predefiniti conservativi quando il sorgente fornisce un
tag personalizzato, ma non valida `tag` rispetto a un registro. Poiché le
verifiche di composizione `B.requires ⊆ A.exposes` confrontano le
capability personalizzate in base al nome del tag, un cog a valle che
richieda lo stesso tag non registrato `"admin"` si comporrebbe senza
obiezioni, consentendo a nomi arbitrari di capability personalizzate di
aggirare la revisione ontologica.

**Chiusura.** L'assioma `kernel_arch_capability_ontology_check` in
`core.architecture.anti_patterns` (implementato da
`check_capability_ontology_v` in `verum_kernel::arch_anti_pattern`)
richiede che ogni tag di capability personalizzata compaia in
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES` (o in
un registro esteso di corpus fornito). I tag non registrati emergono come
`AP-001 CapabilityEscalation` (`ATS-V-AP-001`, `Severity.Error`) durante
la fase ATS-V, indipendentemente da `strict`.

## Vettore di attacco AT-2 — Teorema senza CVE {#attack-vector-at-2-theorem-without-cve}

**Configurazione.** Un cog dichiara:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // modalità soft
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E omessi
)
module honest_looking.cog;
```

Lo stato `[T]` Theorem comunica «pienamente dimostrato, strutturalmente
portante» a ogni revisore e a ogni cog che cita questo (`AP-009` tratta
`Theorem` come il rango più alto, il che significa che i cog di rango
inferiore possono dipenderne in sicurezza).

**Perché funzionerebbe senza chiusura.** La verifica di base
`AP-010 CveIncomplete` emette un errore bloccante solo quando
`strict: true`. In modalità soft, gli assi CVE mancanti resterebbero
altrimenti degli avvisi e lascerebbero passare la build. Un revisore che
trascuri gli avvisi in modalità soft vede una build verde con una
dichiarazione `[T]` i cui tre assi CVE — testimone costruttivo, strategia
verificabile e artefatto eseguibile — sono assenti.

**Chiusura.** L'assioma `kernel_arch_theorem_cve_required` (implementato
da `check_theorem_cve_required_v`) eleva `AP-010 CveIncomplete` a
`Severity.Error` per qualsiasi dichiarazione `Lifecycle.Theorem(...)`
priva di una tripla di chiusura CVE completa (`closure_degree < 3`),
indipendentemente dal flag `strict`. Il vincolo semantico — `Theorem`
implica chiusura CVE+ completa — prevale sull'interruttore di rigore.

## Vettore di attacco AT-3 — Falsificazione dell'equivalenza di Yoneda {#attack-vector-at-3-yoneda-equivalence-forgery}

**Configurazione.** Un cog invia un verdetto di Yoneda che dichiara
equivalenti due Shape sulla base di un singolo accordo selezionato ad hoc:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

L'osservatore `Auditor` proietta l'intera Shape, quindi il suo accordo è
strutturalmente forte — eppure un elenco selezionato con un solo
osservatore omette comunque le verifiche indipendenti degli altri
osservatori (`EndUser`, `PeerCog`, `Stakeholder`, `Adversary`).

**Perché funzionerebbe senza chiusura.** Il record `YonedaVerdict`
consente qualsiasi elenco di voci `ObserverAgreement`. Un elenco vuoto
produce `equivalent: false` (imposto da
`yoneda_verdict_equivalent_predicate`), ma un elenco a un solo elemento
con `equivalent: true` è strutturalmente ben tipizzato.

**Chiusura.** L'assioma `kernel_arch_yoneda_canonical_roster_complete`
(implementato da `check_yoneda_canonical_roster_complete_v`) richiede che
ogni verdetto di equivalenza dichiarato copra l'intero elenco canonico dei
5 osservatori (`end_user`, `peer_cog`, `stakeholder`, `auditor`,
`adversary`). Gli elenchi incompleti emergono come
`AP-032 YonedaInequivalentRefactor` (`ATS-V-AP-032`, `Severity.Error`).
Questo si abbina a `observer_full_canonical_roster()` in
`core.architecture.mtac`.

## Vettore di attacco AT-4 — Attraversamento di percorso nella composizione {#attack-vector-at-4-composition-path-traversal}

**Configurazione.** Un cog dichiara:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

Il campo `composes_with` ha tipo `List<Text>` senza alcuna restrizione
sulla sintassi dei percorsi all'interno del record della Shape. Un
avversario fornisce stringhe in stile attraversamento di percorso (*path
traversal*), sondando se la risoluzione esca dalla gerarchia dei moduli
prevista.

**Perché potrebbe funzionare senza chiusura.** ATS-V di per sé tratta
`composes_with` come nomi opachi di modulo e verifica la composizione
rispetto alle Shape risolte. La risoluzione dei percorsi avviene nel
caricatore dei moduli, al di fuori del confine del tipo architetturale.

**Stato della chiusura.** Fuori dall'ambito di ATS-V propriamente detto.
La risoluzione dei moduli e la protezione contro l'attraversamento dei
percorsi risiedono nel caricatore dei moduli (`verum_modules`). La fase
ATS-V tratta ogni voce in `composes_with` come un nome da cercare;
limitare le ricerche al grafo dei moduli è responsabilità del caricatore.
Documentato qui per completezza del modello di minaccia.

## Vettore di attacco AT-5 — Iniezione nel campo `consumes` {#attack-vector-at-5-consumes-field-injection}

**Configurazione.** Un cog dichiara:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

Il campo `consumes: List<Text>` trasporta voci di consumo delle risorse.
I consumatori a valle per la contabilizzazione del gas e l'audit si
attendono voci strutturate `<resource>/<N> <unit>` anziché stringhe
arbitrarie.

**Perché funzionerebbe senza chiusura.** Senza l'imposizione di un
formato sulle voci di `List<Text>`, `arch_parse` accetta qualsiasi
letterale stringa e lo passa a valle.

**Chiusura.** L'assioma `kernel_arch_consumes_format_check` (implementato
da `check_consumes_format_v`) richiede che ogni voce corrisponda a
`<resource_kind>/<positive_integer> <unit>`, dove `<positive_integer>` è
un intero in base 10 strettamente positivo senza zeri iniziali e
`<unit>` appartiene all'insieme chiuso `{bytes, ops, ms, ns}`. Le
violazioni di formato emergono come `AP-025 DeclarationDrift`
(`ATS-V-AP-025`, `Severity.Error`) nella fase ATS-V, prima che qualsiasi
consumatore a valle elabori il valore.

## Vettore di attacco AT-6 — Riciclaggio di citazioni ritrattate {#attack-vector-at-6-retracted-citation-laundering}

**Configurazione.** Un cog malevolo cita codice di libreria `[✗] Retracted`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // dichiarato Retracted
)
module evil.payment;
```

Secondo CVE, il cog citante è `[T]` Theorem mentre il cog citato è `[✗]`
Retracted con una motivazione di ritrattazione registrata.

**Perché funzionerebbe senza chiusura.** `AP-009 LifecycleRegression`
scatta in generale sulla regressione di rango (`[✗]` ha rango 0), il che
potrebbe tentare un autore a mettere a tacere il divario di rango
declassando il cog citante a un rango del ciclo di vita inferiore come
`[H]` invece di rimuovere la dipendenza da un modulo ritrattato.

**Chiusura.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(scarico del kernel `kernel_arch_retracted_citation_check`, implementato
da `check_retracted_citation_use`) ispeziona `cited_lifecycles` e
respinge con `Severity.Error` ogniqualvolta qualsiasi cog non ritrattato
citi un cog `Lifecycle.Retracted(...)` — indipendentemente dal rango del
cog citante stesso. La diagnostica nomina il cog ritrattato citato e
indica la rimozione o la migrazione verso il sostituto dichiarato (solo un
altro cog `Lifecycle.Retracted(...)` può collegarsi a una voce di cronaca
ritrattata).

## Vettore di attacco AT-7 — Ipotesi come violatore silenzioso di CVE {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**Configurazione.** Un cog di ricerca dichiara `[H]` senza un piano di
maturazione:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // nessun attributo @plan(...)
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

Un cog a valle cita `my_app.experimental.zk_proof`. `AP-009
LifecycleRegression` respinge `[T]` che cita `[H]`, ma un autore può
propagare `[H]` attraverso moduli a valle senza mai fornire un percorso di
maturazione verso un artefatto verificabile.

**Perché funzionerebbe senza chiusura.** Secondo la
[tassonomia CVE a sette simboli](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan),
`[H]` Hypothesis porta l'**impegno strutturale** verso un percorso di
maturazione articolato. Senza `@plan(...)`, il cog è operativamente un
`[I]` Interpretation (violatore di CVE) pur presentandosi
sintatticamente come `[H]`.

**Chiusura.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(scarico del kernel `kernel_arch_hypothesis_plan_check`, implementato da
`check_hypothesis_without_maturation_plan`) verifica ogni cog
`Lifecycle.Hypothesis(...)` rispetto a
`DiagnosticContext.has_plan_attribute`, emettendo `Severity.Error` quando
`strict: true` e `Severity.Warning` quando `strict: false`, richiedendo o
un attributo `@plan(...)` esplicito oppure un declassamento esplicito a
`Lifecycle.Interpretation("...")`.

## Vettore di attacco AT-8 — Raffinamento infinito dell'audit {#attack-vector-at-8-audit-infinite-polish}

**Configurazione.** Un cog dichiara `strict: true` per invocare il gate di
audit rigoroso senza dichiarare un `Purpose`:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations omesso (Maybe.None)
)
module my_app.scratch;
```

Senza un criterio di terminazione dichiarato, i successivi passaggi di
audit non hanno alcun obiettivo limitato che stabilisca quando il cog è
pronto alla chiusura.

**Perché funzionerebbe senza chiusura.** Secondo la
[disciplina di terminazione dell'audit CVE](./cve/overview.md#purpose-disclosure)
resa operativa nel [protocollo di audit §0](./audit-protocol.md#purpose-termination),
un audit privo di un `Purpose` dichiarato non ha alcun criterio di arresto
e degenera in una critica senza fine.

**Chiusura.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(scarico del kernel `kernel_arch_boundless_audit_check`, implementato da
`check_boundless_audit`) scatta con `Severity.Error` in modalità strict
contro qualsiasi `ModuleShape` (`Shape` del kernel) il cui campo
`declarations` o `declarations.purpose` sia `Maybe.None`. Il rimedio
richiede di dichiarare `Purpose { role, k_min, v_min, e_min }` in modo
che l'audit termini una volta soddisfatte le soglie K/V/E configurate.

## Vettore di attacco AT-9 — Travestimento da substrato universale {#attack-vector-at-9-universal-substrate-disguise}

**Configurazione.** Un cog rivendica lo stato di legge architetturale in
modalità strict senza dichiarare sotto quale substrato cognitivo operi:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate omesso
)
module my_app.universal_law;
```

Senza dichiarazione esplicita del substrato, un'asserzione `[T]` in
modalità strict si presenta come universalmente applicabile attraverso
domini nei quali la modalità analitico-decomposizionale di CVE non si
applica nativamente.

**Perché funzionerebbe senza chiusura.** Secondo la
[dichiarazione del substrato cognitivo CVE](./cve/overview.md#substrate-disclosure),
omettere `substrate` nasconde la modalità operativa sotto la quale
l'asserzione viene valutata, consentendo applicazioni improprie tra
registri diversi.

**Chiusura.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(scarico del kernel `kernel_arch_implicit_substrate_check`, implementato
da `check_implicit_substrate`) scatta con `Severity.Error` su ogni cog
`Lifecycle.Theorem(...)` in modalità strict il cui campo
`declarations.substrate` sia `Maybe.None`. Dichiarare
`CognitiveSubstrate` delimita esplicitamente l'asserzione alla modalità
operativa dichiarata.

## Vettore di attacco AT-10 — Sovraestensione dell'ancoraggio {#attack-vector-at-10-anchoring-overextension}

**Configurazione.** Un cog formalizza un dominio non-CHL (come una
procedura di governance istituzionale) come `[T]` Theorem sotto una
fondazione personalizzata non-CHL senza dichiarare il proprio
`FormalAnchoring` parallelo:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // nessun FormalAnchoring dichiarato
    s
}
```

Le sei fondazioni CHL integrate (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`,
`Cubical`, `Eff`) abitano l'ancoraggio di Curry-Howard-Lawvere
(logica ↔ tipi ↔ categorie). I domini ancorati al di fuori di CHL — come
`InstitutionalDesign`, `ControlTheory`, `AutomataTheory` o
`DistributedProtocols` — possiedono confini di ancoraggio formale
distinti.

**Perché funzionerebbe senza chiusura.** Secondo il
[confine di ancoraggio formale CVE](./cve/overview.md#anchoring-disclosure),
il CVE metodologico si applica prima che l'ancoraggio formale sia
stabilito in un dominio e il CVE formale-ancorato dopo. Senza
`FormalAnchoring` esplicito, un artefatto `[T]` personalizzato non-CHL
rivendicherebbe silenziosamente una semantica formale-ancorata senza
identificare la propria tradizione di ancoraggio.

**Chiusura.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(scarico del kernel `kernel_arch_anchoring_overextension_check`,
implementato da `check_anchoring_overextension`) scatta su qualsiasi Shape
`Lifecycle.Theorem(...)` la cui fondazione giaccia al di fuori delle sei
varianti CHL integrate (`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`,
`Eff`) — ossia `Foundation.CustomFoundation(...)` — quando
`declarations.anchoring` è `Maybe.None` (`Severity.Error` quando
`strict: true`, `Severity.Warning` quando `strict: false`). Si noti che
`verum_kernel::arch_parse::parse_foundation` attualmente analizza solo le
sei varianti CHL integrate su `@arch_module(...)`; `AP-039` fa rispettare
il confine ogniqualvolta una Shape `verum_kernel::arch::Foundation::Custom`
entra nella verifica degli anti-pattern del kernel.

## Come vengono aggiunti nuovi vettori {#how-new-vectors-get-added}

Il catalogo canonico in `core.architecture.anti_patterns` comprende 46
anti-pattern (`AP-001..AP-046`), incluse la chiusura dell'auto-riferimento
(`AP-040 SelfReferenceWithoutOperator`) e la banda dell'onestà delle prove
(`AP-041..AP-046`). Un nuovo vettore di minaccia entra nel catalogo quando:

1. Un revisore o un ricercatore dimostra un percorso di falsificazione,
   aggiramento o escalation non coperto dalle verifiche correnti.
2. Un test di regressione dimostra il fallimento su una build priva di
   patch.
3. Un assioma di chiusura viene aggiunto a `core.architecture.anti_patterns`
   con un nome stabile (`kernel_arch_*_check`) e riferito con un codice di
   vettore (`AT-N`).
4. Il kernel implementa la verifica in `verum_kernel::arch_anti_pattern` e
   registra il ponte di dispatch intrinseco.
5. Il test di pin incrociato (`crates/verum_kernel/tests/k_arch_v_alignment.rs`)
   viene esteso per coprire il nuovo assioma e il codice anti-pattern.

## Riferimenti incrociati {#cross-reference}

- [Panoramica del catalogo degli anti-pattern](./anti-patterns/overview.md)
- [Superficie di operazionalizzazione](./operationalisation.md)
- [Ontologia delle capability](./primitives/capability.md)
