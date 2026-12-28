---
sidebar_position: 1
title: "Architettura come tipi (ATS-V)"
description: "Il sistema di tipi architetturali di Verum: rendere l'architettura stessa un artefatto tipizzato e verificato dal compilatore. Otto primitive, quarantasei anti-pattern, superficie a doppio pubblico."
slug: "/it/docs/architecture-types"
locale: "it"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Architettura come tipi (ATS-V) {#architecture-as-types-ats-v}

L'**Architectural Type System for Verum (ATS-V)** è il framework che
promuove l'intento architetturale — *chi può fare cosa, attraverso
quale confine, sotto quale disciplina* — dalla prosa al sistema di
tipi. Un diagramma è un'istantanea nel tempo; una `Shape` di ATS-V è
un obbligo verificato dal compilatore che viaggia insieme al codice.

Questa pagina costituisce il punto di ingresso concettuale. Introduce
le otto primitive, la loro disciplina composizionale, il catalogo
canonico dei 46 anti-pattern e la superficie a doppio pubblico
(ergonomia orientata allo sviluppatore + rigore orientato al
revisore) esposta da ATS-V.

## Avvio rapido {#quick-start}

Annota un modulo con `@arch_module(...)`, quindi ispezionane e verificane la forma architetturale dalla CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # capability inferite vs vincolo @arch_module
verum arch check src/config_loader.vr              # esegue il catalogo degli anti-pattern su @arch_module
verum arch explain [COG]                           # riepilogo leggibile della Shape (attualmente stub a Shape predefinita)
verum arch catalog                                 # elenca i codici canonici ATS-V-AP-NNN
```

## 1. Il problema della deriva {#1-the-drift-problem}

Ogni sistema longevo porta con sé due artefatti architetturali:

- Una **mappa** — diagrammi (C4 / UML / ArchiMate), README in prosa,
  schizzi alla lavagna.
- Un **territorio** — il codice in esecuzione: firme di funzioni,
  confini di moduli, capability a runtime, binari distribuiti.

I due divergono nel momento stesso in cui il team rilascia. Le mappe
restano indietro rispetto ai refactoring; i refactoring violano
invarianti che le mappe codificavano; il codebase diventa l'unica
fonte autorevole, ma il codebase non racconta *perché* sia strutturato
in quel modo. I revisori devono ricostruire l'intento tramite grep,
blame e memoria condivisa del team.

ATS-V elimina la deriva **facendo collassare la mappa nel
territorio**. L'intento architetturale viene espresso nella stessa
sintassi superficiale dei tipi ordinari — varianti, record,
protocolli, attributi — ed è verificato dallo stesso compilatore che
controlla `Int + Int : Int`. Esiste un'unica fonte di verità, ed è il
codice.

## 2. Le otto primitive architetturali {#2-the-eight-architectural-primitives}

Ogni annotazione ATS-V è costruita a partire da otto primitive
fondamentali per singolo cog (affiancate dall'attestazione CVE e
dalle superfici a livello di corpus), ciascuna espressa tramite la
sintassi Verum esistente. Nessuna di esse introduce una nuova
produzione grammaticale: varianti, record, attributi e protocolli già
presenti nel linguaggio sostengono l'intero impianto.

| Primitiva | Vettore | Domanda a cui risponde |
|-----------|---------|------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variante) | Che cosa può *fare* questo cog? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (record) | Che cosa attraversa il bordo del cog e sotto quale disciplina? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Quali altri cog possono comporsi legalmente con questo? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variante) | In quale stadio di maturazione si trova questo artefatto? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variante) | Quale profilo meta-teorico abita il corpus delle prove? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variante) | Dove viene eseguito questo codice? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variante) | Quale strato di ammissibilità logica (costruttivo → classico → +riflessione → assoluto) occupa? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` del kernel) | Il vettore aggregato — una `Shape` *è* un'impronta architetturale tipizzata. |

Un cog (l'unità di compilazione) dichiara la propria `Shape` tramite
l'attributo `@arch_module(...)` sulla propria istruzione `module …;`.

### Forma minima {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Il compilatore interpreta questa dichiarazione come un obbligo. Ogni
asserzione scritta dall'autore — *richiedo queste capability, espongo
queste altre per la composizione, preservo questi invarianti di
confine, eseguo a questo livello, il mio corpus di prove poggia su
questa fondazione* — viene verificata rispetto al corpo effettivo del
codice e rispetto al grafo circostante dei cog.

### Forma strict di livello produttivo {#production-grade-strict-form}

I cog di produzione in modalità strict forniscono la chiusura CVE
completa insieme alle [primitive CVE](./primitives/cve.md) sotto
`declarations:`, utilizzando costruttori canonici
`Capability.<Variant>(...)` negli attributi `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Riepilogo dei campi principali** (consultare
[primitives/overview](./primitives/overview.md) per gli approfondimenti):

| Campo | Tipo | Dove leggere |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | primitive per singolo cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | elenchi di capability + invarianti di confine | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | archi del grafo di composizione | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | superficie di attestazione CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (o record `cve_closure`) | citazioni di scarico per singolo asse (richieste in modalità strict) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | indica se il cog impone la presenza completa della chiusura CVE e di CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Controllo di tipo architetturale — cosa fa il compilatore {#3-architectural-type-checking-what-the-compiler-does}

Un normale type checker chiede: *il valore che confluisce in questo
slot ha il tipo giusto?* Il type checker architetturale pone la stessa
domanda a un livello superiore: *il cog che confluisce in questo slot
di composizione ha la Shape giusta, e il corpo del cog rimane entro il
vincolo di capability dichiarato?*

Il controllo è strutturale, non nominale:

- **Corpo vs `requires`** — l'inferenza transitiva delle capability
  basata su righe (row-based) estrae le capability esercitate dalle
  chiamate riconosciute nel corpo del cog e le confronta con un elenco
  `requires` dichiarato esplicitamente dall'autore
  (`AP-001 CapabilityEscalation`). L'omissione di `requires` non impone
  alcun vincolo; `requires: []` fissa il corpo a zero capability
  richieste.
- **Composizione (`B.requires ⊆ A.exposes`)** — se `Shape.exposes`
  del cog A contiene `Capability.Read(ResourceTag.Database("ledger"))`
  e `Shape.requires` del cog B la elenca, il controllo di composizione
  strutturale ammette il passaggio di consegne (handoff); in caso
  contrario la composizione rifiuta con un codice RFC stabile
  (`AP-018 MissingHandoff`, `AP-005 FoundationDrift`, …) indicando
  entrambi i cog per nome.

È possibile ispezionare direttamente le superfici inferite rispetto a
quelle vincolate con `verum arch query --at FILE [--json]` oppure
verificare un file con `verum arch check FILE [--strict]` (si veda
[architettura inference-first ATS-V-2](./ats-v2-direction.md)).

Le diagnostiche architetturali emergono attraverso la stessa
infrastruttura diagnostica dei normali errori di tipo — stessi
puntatori di span, stessa integrazione LSP, stesso flusso di lavoro
`verum check`. L'architettura non è più una fase di revisione separata;
è parte del compilatore.

La fase ATS-V (`phase_ats_v`) viene eseguita su **ogni percorso che
effettua il parsing di un modulo** — `verum check`, `verum build`,
`verum run`, modalità singolo file o modalità progetto — nel momento in
cui esistono le dichiarazioni del modulo. Un `@arch_module(...)`
malformato costituisce di per sé un errore di compilazione, mai
silenzio: un campo sconosciuto (`UnknownField`, con un suggerimento
ortografico), un valore enum sconosciuto (`UnknownVariant` — ad es. uno
strato al di fuori di `{LFnd, LCls, LClsTop, LAbs}`) o un argomento
obbligatorio mancante indicano ciascuno con esattezza ciò che il parser
non ha potuto accettare. Un modulo del tutto privo di
`@arch_module(...)` supera il controllo in modo vacuo — l'annotazione è
opt-in, mentre il giudizio su ciò che viene annotato non lo è.

## 4. Il catalogo dei quarantasei anti-pattern {#4-the-forty-six-anti-pattern-catalog}

Il controllo sopra descritto costituisce le fondamenta; su di esso ATS-V
sovrappone un catalogo canonico di **quarantasei** difetti
architetturali, ciascuno registrato come predicato in
`verum_kernel::arch_anti_pattern` e rispecchiato in
`core.architecture.anti_patterns`. Il catalogo è suddiviso in cinque
bande:

- **Nucleo capability / composizione (`AP-001` .. `AP-010`)** —
  escalation di capability, fuga di capability, ciclo di dipendenze,
  commistione di livelli, deriva della fondazione, commistione di
  registri, sconfinamento su transazioni/risorse, regressione del ciclo
  di vita, completezza della chiusura CVE. Si vedano gli
  [anti-pattern classici](./anti-patterns/classical.md).

- **Ontologia di confine / ciclo di vita / capability (`AP-011` .. `AP-026`)** —
  ammissibilità dello strato, invarianti di confine, tipi di messaggio
  pendenti, attraversamenti di rete non autenticati, disciplina
  `@deterministic`, varianti lineari / rilevanti delle capability,
  handoff mancanti, declassamenti della fondazione, contratti di
  persistenza e limiti temporali, riciclaggio di capability, ciclo di
  vita transitivo, deriva tra dichiarazione e corpo, allineamento
  fondazione-contenuto. Si vedano gli
  [anti-pattern di ontologia di confine / ciclo di vita / capability](./anti-patterns/articulation.md).

- **Modale-temporale (`AP-027` .. `AP-032`)** — inconsistenza
  temporale, fragilità controfattuale, aggiunto mancato, violazione
  della proprietà universale, evoluzione fantasma, refactoring non
  Yoneda-equivalente. Si vedano gli
  [anti-pattern modali-temporali](./anti-patterns/mtac.md) e l'insieme
  delle [primitive MTAC](./mtac.md).

- **Igiene dell'articolazione CVE (`AP-033` .. `AP-040`)** — rende
  operativi i concetti portanti dell'[architettura CVE](./cve/overview.md):
  uso di citazioni ritrattate, ipotesi senza piano di maturazione,
  interpretazione in un corpus maturo, impersonificazione
  dell'osservatore, audit illimitato, substrato implicito,
  sovraestensione dell'ancoraggio, autoreferenzialità priva di
  operatore+punto fisso. Si veda la
  [banda di igiene dell'articolazione CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Onestà delle prove e anti-reward-hacking (`AP-041` .. `AP-046`)** —
  contratti vacui (`ensures true`, `requires == ensures`, premesse
  insoddisfacibili), perdite silenziose di `admit`/`sorry`, campi
  testimone di tipo mero `Bool`, testimoni di non-vacuità mancanti,
  builtin o assiomi non certificati e controlli negativi semantici
  mancanti. Si veda la
  [banda di onestà delle prove](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Ogni anti-pattern pubblica:

1. **Un codice RFC stabile** (`ATS-V-AP-NNN`) — il codice non cambia
   mai nemmeno quando la spiegazione in prosa viene riscritta.
2. **Un predicato di controllo** — la condizione formale sotto la quale
   il pattern si attiva.
3. **Una sonda eseguibile** — il più piccolo controesempio sintetico
   `Shape` + `DiagnosticContext` abbinato alla baseline pulita in
   `verum_kernel::arch_probe`.
4. **Una ricetta di rimedio** — la trasformazione concreta del codice
   che risolve il difetto.

L'intero catalogo è enumerabile tramite `verum audit --arch-discharges`
e `verum arch catalog`, e fa quindi parte dell'interfaccia esterna del
corpus, non di un dettaglio privato del compilatore.

## 5. L'allineamento CVE — Constructive / Verifiable / Executable {#5-the-cve-alignment-constructive-verifiable-executable}

La primitiva `Lifecycle` di ATS-V veicola la **tassonomia canonica a
sette simboli CVE**:

| Glifo | Variante | Constructive | Verifiable | Executable |
|-------|----------|--------------|------------|------------|
| `[T]` | `Theorem(since)` | sì | sì | sì |
| `[D]` | `Definition` | sì | banale | sì |
| `[C]` | `Conditional(conds)` | condizionale | condizionale | condizionale |
| `[P]` | `Postulate(citation)` | sì | esterna | sì |
| `[H]` | `Hypothesis(confidence)` | parziale | assente | assente |
| `[I]` | `Interpretation(reason)` | assente | assente | assente |
| `[✗]` | `Retracted(reason, repl)` | n/a (ritirata) | — | — |

CVE è il *quadro universale di correttezza* che Verum applica a ogni
proposizione, non solo all'architettura. Il corpo di una funzione è
tipizzato CVE: *possiede un costruttore (C), ammette una verifica (V),
si riduce a codice eseguibile (E)?* L'enunciato di un teorema è
tipizzato CVE. Una `Shape` architetturale è tipizzata CVE. I sette
simboli costituiscono la tassonomia trasversale che consente al
revisore di enumerare, per glifo, esattamente quali slot siano maturi
(`[T]`/`[D]`) e quali debbano ancora uno scarico (`[H]`/`[I]`).

Il framework CVE completo — tre assi, sette configurazioni, sette
strati L0..L6 — è documentato in:

- [CVE — tre assi](./cve/three-axes.md) — Constructive, Verifiable,
  Executable come dimensioni ortogonali.
- [CVE — sette configurazioni](./cve/seven-configurations.md) — la
  tavola di verità sui tre assi e il significato di ciascuna cella.
- [CVE — sette simboli](./cve/seven-symbols.md) — la tassonomia
  canonica dei glifi usata in `Lifecycle`, nei report di audit e nella
  superficie a doppio pubblico.
- [CVE — sette strati](./cve/seven-layers.md) — da L0 (oggetto) fino a
  L6 (anti-filosofico), e perché i sotto-strati interni L0..L7 di ATS-V
  abitano esclusivamente CVE-L4.
- [Igiene dell'articolazione](./cve/articulation-hygiene.md) — la
  disciplina di divieto di registro CVE-L6.

## 6. Tre assi ortogonali — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum dispone di tre dimensioni indipendenti che vengono spesso
confuse. ATS-V rende tale ortogonalità esplicita e verificabile.

| Asse | Vettore | Fase | Costo | Che cosa traccia |
|------|---------|------|-------|------------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | architetturale a compile-time | 0 ns | Ciò che al cog è *permesso* fare |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | a compile-time sui tipi funzione | 0 ns | Ciò che il *corpo* della funzione fa effettivamente |
| **Context** | `using [Database, Logger, Clock]` | DI a runtime | lookup ~5–30 ns | Quali provider la funzione necessita *ora* |

I tre assi si compongono liberamente. Una funzione può simultaneamente:

- Appartenere a un cog vincolato da
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (è architetturalmente autorizzata ad aprire connessioni TCP in uscita).
- Avere proprietà computazionali `{Async, Fallible, IO}` (il suo corpo
  esegue effettivamente I/O asincrono che può fallire).
- Richiedere il contesto a runtime `using [Logger, MetricsSink]` (il
  chiamante deve fornire tramite `provide` queste dipendenze).

Ogni fallimento appartiene al proprio livello:

- Un corpo che esercita una capability riconosciuta al di fuori
  dell'elenco `requires` dichiarato dal cog attiva
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Una `pure fn` che invoca un'operazione `{IO}` o `{Mutates}` fallisce
  il controllo delle proprietà computazionali (`E503`).
- Un sito di chiamata che invoca una funzione `using [...]` senza un
  `provide` racchiudente fallisce il controllo del contesto (`E600`).

Per la trattazione completa si veda [Tre assi ortogonali](./orthogonality.md).

## 7. La superficie a doppio pubblico {#7-the-dual-audience-surface}

ATS-V si rivolge a due tipi di pubblico simultanei, e ogni artefatto
che produce viene renderizzato per entrambi:

**Superficie sviluppatore** — concisa, ergonomica, opzionale.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

L'annotazione si legge in pochi secondi. Il compilatore non emette
alcuna diagnostica quando il corpo corrisponde; allo sviluppatore non
viene chiesto di ripetere alcuna informazione già inferibile dal codice.

**Superficie revisore** — esaustiva, leggibile dalle macchine,
obbligatoria.

```bash
$ verum arch query --at src/checkout.vr --json # righe di capability inferite vs vincolate
$ verum audit --arch-discharges                # 46 anti-pattern + intrinseche architetturali del kernel
$ verum audit --counterfactual                 # cosa cambia se scambiamo una decisione?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # controllo a 3 slot: sostituzione + NbE + wrapper di policy kernel_v0
$ verum audit --reflection-tower               # diagnostiche strutturali di riflessione (structural_only; nessun replay di teoremi)
$ verum audit --bundle                         # diagnostiche correnti di esecuzione dei gate; nessuna pretesa di prova aggregata
```

Il revisore vede codici RFC stabili, citazioni, dipendenze transitive
nel grafo delle prove e inventari degli assiomi del framework — nulla
di tutto ciò ha richiesto manutenzione manuale da parte dello
sviluppatore. La stessa sorgente produce entrambe le viste.

La disposizione dettagliata è descritta in
[Superficie a doppio pubblico](./dual-audience.md); i gate di audit
sono catalogati nel [Protocollo di audit](./audit-protocol.md).

## 8. Oltre i controlli statici — ragionamento modale e controfattuale {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V non è soltanto un verificatore statico di forme. Integra tre
motori di ragionamento che operano sul grafo architetturale:

- **[Calcolo architetturale modale-temporale (MTAC)](./mtac.md)** —
  primitive per esprimere *quando* è stata presa una decisione
  architetturale (`TimePoint`: `Past`, `Now`, `Future`,
  `Counterfactual`), *chi* la osserva e *sotto quale modalità* vale.
  Sei operatori di Modal Architectural Logic (`Necessity` □,
  `Possibility` ◇, `Eventually` ◇F, `Always` □G, `Until` U,
  `CounterfactualImpl` ⇨) si compongono con cinque osservatori di
  Yoneda canonici (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
  `Adversary`).

- **[Motore di ragionamento controfattuale](./counterfactual.md)** —
  un valutatore non distruttivo che risponde a domande *what if?* sul
  grafo architetturale. Scambiare una decisione, cambiare una
  Foundation o modificare un insieme di capability: il motore riporta
  quali invarianti valgono in entrambi gli scenari (`HoldsBoth` —
  stabile), solo nella base (`HoldsBaseOnly` — regressione), solo
  nell'alternativa (`HoldsAltOnly` — miglioramento) o in nessuno dei
  due (`HoldsNeither` — instabile). Un report controfattuale è un
  artefatto di prima classe; possiede una forma JSON con versione di
  schema ed è adatto all'archiviazione a lungo termine nelle cronache
  di audit.

- **[Analizzatore di aggiunzioni](./adjunctions.md)** — riconosce
  quattro aggiunzioni canoniche nel grafo di progettazione
  (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
  `Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`, oltre a
  `CustomAdjunction`). Ogni istanza è accompagnata da un manifesto di
  preservazione/guadagno che descrive quali invarianti si conservano
  lungo la trasformazione e quali obblighi vengono acquisiti.

## 9. Auto-applicazione — ATS-V tipizza sé stesso {#9-self-application-ats-v-types-itself}

Secondo la disciplina *nessun concetto estraneo*, ATS-V stesso è un
cog Verum: `core.architecture.types` dichiara la propria annotazione
`@arch_module(...)`. Le definizioni di tipo per `Capability`,
`Boundary`, `Lifecycle`, `ModuleShape`, ecc. risiedono in file `.vr`
validati dallo stesso type checker. Non esiste alcuna scappatoia
privilegiata. Se il sistema di tipi di ATS-V rifiuta una `Shape`, ciò
include le `Shape` appartenenti alla sua stessa implementazione.

Questo va oltre l'estetica. L'auto-applicazione è la *prova* che le
primitive di ATS-V sono sufficienti. Una primitiva di cui ATS-V stesso
ha bisogno ma che non riesce a esprimere nella propria superficie è,
per costruzione, una primitiva che non appartiene all'insieme canonico.

Per l'auto-attestazione formale si veda
[Auto-applicazione](./self-application.md).

## 10. Contenuto di questa sezione {#10-what-this-section-contains}

Questa categoria si dirama da questa panoramica nei seguenti documenti
approfonditi. Ciascuno è autosufficiente: è possibile leggere uno
qualsiasi di essi come punto di partenza e seguire i riferimenti
incrociati interni verso gli altri.

```text
architecture-types/
├── index.md                         (questa pagina)
│
├── primitives/
│   ├── overview.md                  · sintesi delle primitive
│   ├── capability.md                · possibilità di prima classe
│   ├── boundary.md                  · disciplina del traffico tipizzato tra cog
│   ├── composition.md               · algebra di composizione dei cog
│   ├── lifecycle.md                 · tassonomia CVE a 7 simboli
│   ├── foundation.md                · profilo meta-teorico
│   ├── tier.md                      · collocazione dell'esecuzione
│   ├── stratum.md                   · strato di ammissibilità logica
│   ├── shape.md                     · vettore aggregato
│   ├── cve.md                       · dichiarazioni di attestazione CVE
│   └── corpus.md                    · invarianti del corpus tra cog
│
├── cve/
│   ├── overview.md                  · il quadro universale di correttezza
│   ├── three-axes.md                · dimensioni C / V / E
│   ├── seven-configurations.md      · semantica della tavola di verità
│   ├── seven-symbols.md             · tassonomia canonica dei glifi
│   ├── seven-layers.md              · stratificazione L0 .. L6
│   ├── articulation-hygiene.md      · disciplina di auto-applicazione CVE-L6
│   └── architectural-revisions.md   · cronaca delle revisioni L4
│
├── anti-patterns/
│   ├── overview.md                  · catalogo dei 46 pattern + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · indice completo dei pattern AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — tre assi
├── mtac.md                          · calcolo architetturale modale-temporale
├── counterfactual.md                · motore di ragionamento controfattuale
├── adjunctions.md                   · aggiunzioni architetturali canoniche
├── audit-protocol.md                · il flusso di lavoro dell'audit del corpus
├── dual-audience.md                 · superficie sviluppatore vs superficie revisore
├── self-application.md              · ATS-V annotato da ATS-V
├── operationalisation.md            · helper di dati puri e vincoli di solidità
├── ats-v2-direction.md              · architettura inference-first e verum arch query
├── red-team.md                      · modellazione avversaria delle minacce — vettori di attacco e chiusure
└── cross-side-pin.md                · disciplina di allineamento kernel ↔ Verum
```

La libreria `core/architecture/` lato Verum dispone di undici
sottomoduli riesportati da `mod.vr` che espongono il livello operativo
di ATS-V: `types.vr`, `capability_ontology.vr`, `anti_patterns.vr`,
`mtac.vr`, `counterfactual.vr`, `adjunction.vr`, `yoneda.vr`,
`composition.vr`, `corpus.vr`, `phase.vr` e `parse.vr`. Ciascuno
fornisce i propri tipi, funzioni di supporto e ponti di assiomi
`@kernel_discharge(...)` verso la controparte lato kernel in
`crates/verum_kernel/src/arch*.rs`. Si veda
[operazionalizzazione](./operationalisation.md) per il catalogo completo
e [vincolo trasversale](./cross-side-pin.md) per la garanzia di
allineamento che mantiene entrambi i lati sincronizzati.

Chi si avvicina per la prima volta alla tipizzazione architetturale
dovrebbe seguire il percorso
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Chi proviene da un contesto di ingegneria della verifica può preferire
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Dove si colloca ATS-V nel quadro generale di Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V è una delle tre dimensioni intersecanti del sistema di tipi
offerto da Verum:

- Il **sistema di tipi dei valori** — Hindley-Milner con tipi di
  raffinamento, tipi dipendenti, linearità e polimorfismo di riga.
  Documentato in [Linguaggio → Tipi](/it/docs/language/types).
- La **scala di verifica** — strategie semantiche ordinate da
  `runtime` fino a `certified` e `synthesize` (con nove livelli ordinati
  `VerifyStrategy` in `core.architecture.types` e tredici parole chiave
  grammaticali `@verify(...)`). Documentata in
  [Verifica](/it/docs/category/verification).
- Il **sistema di tipi architetturali** — ciò che tratta *questa*
  categoria.

Le tre dimensioni condividono lo stesso compilatore, la stessa
infrastruttura diagnostica e lo stesso confine fidato. Un bug nel
meccanismo di verifica non può rendere ATS-V non solido; un bug nel
verificatore architetturale non può iniettare falsi teoremi nel corpus
delle prove. L'ortogonalità è strutturale, non solo stilistica.

Per la visione ad alto livello che unisce tutte e tre le dimensioni si
veda [Filosofia → Principi](/it/docs/foundations/principles).
