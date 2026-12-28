---
sidebar_position: 15
title: "Autoapplicazione — ATS-V annotato da ATS-V"
description: "ATS-V tipizza se stesso. Ogni primitiva del sistema di tipi architetturale è dichiarata in un cog Verum la cui ModuleShape è verificata dallo stesso type checker architetturale."
slug: "/it/docs/architecture-types/self-application"
locale: "it"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Autoapplicazione — ATS-V annotato da ATS-V {#self-application-ats-v-annotated-by-ats-v}

Una rivendicazione di solidità in un sistema che classifica altri sistemi è
più forte quando *il sistema stesso supera la propria classificazione*. Un
sistema di tipi architetturale che non riesce ad annotare le proprie primitive è
più debole degli artefatti che pretende di governare.

ATS-V è **autoapplicabile**. Ogni primitiva del sistema di tipi
architetturale — `Capability`, `Boundary`, `Composition`, `Lifecycle`,
`Foundation`, `Tier`, `MsfsStratum` e `CveClosure`, aggregate in
`ModuleShape` (rispecchiando `verum_kernel::arch::Shape` lato kernel) — è
dichiarata in moduli Verum le cui forme `@arch_module(...)` sono verificate
dallo stesso type checker architetturale.

Questa pagina documenta l'autoapplicazione: quale cog dichiara i tipi di
ATS-V, che cosa afferma la sua forma, come la ricorsione viene fondata senza
circolarità e che cosa registra `verum audit --arch-corpus`.

## 1. Il cog che dichiara ATS-V {#1-the-cog-that-declares-ats-v}

Le primitive di ATS-V risiedono in `core.architecture.types`. La sua
dichiarazione `@arch_module(...)` effettiva e i suoi mount in
`core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` — come i moduli fratelli sotto `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) — si
dichiara come `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` e
`MsfsStratum.LFnd` (`anti_patterns` scrive
`@arch_module(lifecycle = Lifecycle.Definition)` ed eredita i valori
predefiniti `Foundation.ZfcTwoInacc` e `MsfsStratum.LFnd` da
`Shape::default_for_unannotated()`). Tale disciplina di
auto-attestazione si estende all'intera libreria standard: il **100%** dei
file `.vr` dotati di modulo sotto `core/` reca dichiarazioni
`@arch_module(...)`, imposte strutturalmente da
`pin_universal_arch_module_coverage_in_core` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Il compilatore verifica
queste dichiarazioni rispetto a ciascun modulo esattamente come fa per
qualsiasi altro cog annotato.

## 2. La disciplina — nessuna scappatoia privilegiata {#2-the-discipline-no-privileged-escape}

Non esiste **alcuna scappatoia privilegiata**. Il type checker architetturale
che valida il codice applicativo valida anche `core.architecture.types` e i
moduli fratelli `core.architecture.*`. Qualsiasi violazione di forma nei moduli
ATS-V della libreria standard emerge attraverso la stessa pipeline diagnostica
del codice utente.

Tre conseguenze concrete:

1. **Onestà del ciclo di vita a livello di definizione.** Poiché
   `core.architecture.types` definisce tipi e funzioni helper su dati puri
   anziché rivendicare un teorema autonomo su un corpo di prova esterno,
   dichiara `Lifecycle.Definition` (`[D]`) — in linea con la tassonomia CVE, in
   cui le definizioni sono costruttive ed eseguibili con verifica banale.
2. **Coerenza fondazionale rispetto ai mount.** La sua dichiarazione
   `Foundation.ZfcTwoInacc` viene verificata rispetto al modulo montato
   (`core.io`), che occupa anch'esso `ZfcTwoInacc`.
3. **Disciplina del grafo tra cog.** I moduli a valle in
   `core.architecture` — inclusi `anti_patterns`, `composition`, `corpus`,
   `phase`, `mtac`, `counterfactual`, `adjunction` e `yoneda` — montano
   `core.architecture.types` in modo pulito senza cicli (`AP-003`) né
   regressioni del ciclo di vita (`AP-009`).

## 3. Perché l'autoapplicazione è più che estetica {#3-why-self-application-is-more-than-aesthetics}

Una primitiva di cui lo stesso ATS-V ha bisogno ma che non riesce a esprimere
nella propria superficie segnalerebbe un vocabolario incompleto.
L'autoapplicazione verifica che le primitive canoniche siano sufficienti a
descrivere i moduli stessi di ATS-V.

Tre verifiche concrete:

### 3.1 Test: ATS-V riesce a esprimere il proprio carattere fondazionale? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` dichiara `Foundation.ZfcTwoInacc` e
`MsfsStratum.LFnd`. Non è richiesta alcuna variante speciale di fondazione o di
strato per tipizzare i moduli stessi di ATS-V.

### 3.2 Test: ATS-V riesce a esprimere la propria disciplina delle capability? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` definisce tipi di dati puri e funzioni helper totali
(`tier_tag`, `tier_compatible_with`, `lifecycle_rank`, `stratum_is_admissible`,
`foundation_directly_subsumed_by` e i pin di solidità) senza esporre né
richiedere capability ambientali. Omettere `exposes` e `requires` (assumendo
liste vuote con flag di presenza non specificati in `CapabilityFieldPresence`)
esprime direttamente questa proprietà.

### 3.3 Test: ATS-V riesce a esprimere le proprie regole di composizione? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` monta `core.io` ed è montato dagli altri sottomoduli
`core.architecture.*`. Il grafo di composizione aciclico standard, la
compatibilità fondazionale e le regole di ordinamento del ciclo di vita
tipizzano queste relazioni senza eccezioni.

## 4. Fondare la ricorsione senza circolarità {#4-the-recursion-grounded-by-lifecycle-theorem}

L'autoapplicazione sarebbe circolare se la solidità del checker dipendesse
dall'esecuzione delle stesse definizioni Verum sottoposte a verifica. La
ricorsione è fondata su due confini strutturali:

1. **`Lifecycle.Definition` evita rivendicazioni di prova circolari.**
   `core.architecture.types` dichiara `[D]` Definition anziché un `[T]` Theorem
   autoreferenziale privo di fondamento. I suoi pin di solidità su dati puri
   (`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`) sono
   funzioni totali decidibili su tali definizioni.
2. **La base fidata del checker è indipendente.** I tipi di superficie di ATS-V
   risiedono in Verum (`core/architecture/*.vr`), mentre il parser
   architetturale, l'algebra di composizione e il verificatore di anti-pattern
   sono implementati in Rust in `crates/verum_kernel/src/arch*.rs`. Il kernel
   Rust è verificabile in modo indipendente e i moduli Verum ne rispecchiano i
   tipi.

La ricorsione è quindi una *autodescrizione* (i moduli di superficie di ATS-V
recano annotazioni ATS-V valide verificate dal compilatore) piuttosto che un
*bootstrapping* circolare (il kernel non si affida al corrispettivo in Verum
per validare se stesso).

## 5. La prospettiva a sette livelli di CVE {#5-the-cve-seven-layer-perspective}

L'autoapplicazione è una questione di livello CVE-L6: *il framework soddisfa la
disciplina C-V-E quando viene applicato a se stesso?* Consulta
[CVE — igiene dell'articolazione](./cve/articulation-hygiene.md)
per le regole di divieto di registro L6.

Per `core.architecture.types` al livello `[D]` Definition:

- **C (Constructive):** le primitive e gli helper su dati puri sono realizzati
  direttamente come tipi e funzioni Verum.
- **V (Verifiable):** il modulo viene verificato da ATS-V durante la
  compilazione e vincolato al kernel Rust mediante test di allineamento.
- **E (Executable):** i tipi e le funzioni helper su dati puri compilano ed
  eseguono come normale codice della libreria standard Verum.

## 6. La registrazione della cronaca di audit {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` esamina ogni file `.vr` annotato nel progetto e in
`core/`, costruisce il grafo globale dei mount tra cog, esegue
`check_all_anti_patterns` per ciascun cog e scrive
`target/audit-reports/arch-corpus.json`. Ogni voce di cog in `cogs` segue lo
schema emesso da `audit_arch_corpus_with_format`:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Il report contenitore registra `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` se e solo se
`total_violation_count == 0`), `annotated_cog_count`, `total_violation_count`,
`violations_by_code` e `cogs`. Il report del corpus tratta
`core.architecture.types` con esattamente lo stesso schema e le stesse verifiche
di violazione di qualsiasi altro cog annotato — non esiste alcun flag di
esenzione speciale.

## 7. Il corrispettivo lato kernel {#7-the-kernel-side-mirror}

I moduli `core.architecture.*` lato Verum rispecchiano i moduli Rust sotto
`crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`). La suite
di allineamento trasversale in `crates/verum_kernel/tests/k_arch_v_alignment.rs`
verifica gli elenchi delle varianti, le funzioni helper, le voci dell'ontologia
delle capability e i nomi degli assiomi di scarico del kernel su entrambi i lati.

Il lato kernel è la *base fidata* che esegue la verifica architetturale; il
lato Verum è la *superficie di autoapplicazione* disponibile per le librerie
Verum e gli strumenti di audit. Qualsiasi divergenza tra i due emerge come un
fallimento in `k_arch_v_alignment`.

## 8. La chiusura finale {#8-the-final-closure}

L'autoapplicazione chiude la disciplina del framework: ogni cog annotato
dichiara la propria `ModuleShape`, il kernel verifica tale forma rispetto al
catalogo degli anti-pattern e le violazioni emergono come diagnostiche con
codice RFC (`ATS-V-AP-NNN`). ATS-V include in tale verifica i propri moduli
della libreria standard anziché esentarli.

## 9. Riferimenti incrociati {#9-cross-references}

- [Panoramica di Architecture-as-Types](./index.md) — il framework applicato
  al codice utente.
- [Le otto primitive architetturali](./primitives/overview.md) — l'insieme
  canonico esercitato dall'autoapplicazione.
- [CVE — igiene dell'articolazione](./cve/articulation-hygiene.md) — la
  disciplina di divieto di registro L6 soddisfatta dall'autoapplicazione.
- [Protocollo di audit](./audit-protocol.md) — il flusso di lavoro di audit e
  i report sul corpus.
