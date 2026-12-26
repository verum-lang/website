---
sidebar_position: 10
title: "Tre assi ortogonali — Capability, Proprietà, Contesto"
description: "Perché Verum mantiene tre dimensioni indipendenti di tracciamento statico, cosa traccia ciascuna e perché fonderle è un errore di categoria."
slug: "/it/docs/architecture-types/orthogonality"
locale: "it"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Tre assi ortogonali — Capability, Proprietà, Contesto {#three-orthogonal-axes-capability-property-context}

Un'interpretazione errata frequente di Verum è: *«capability,
proprietà e sistema di contesti descrivono tutti cosa fa una funzione
— non sono forse la stessa cosa in tre sintassi?»* Non lo sono. I
tre sono **ortogonali**: ciascuno traccia un aspetto diverso, viene
eseguito in una fase diversa, ha un costo diverso e fallisce per una
ragione diversa. Confonderli è un errore di categoria che lascia le
basi di codice sottospecificate in modi sottili.

Questa pagina spiega, con esempi, perché Verum mantenga distinti i
tre meccanismi, come cooperano e quale tipo di bug ciascuno intercetta
che gli altri non possono cogliere.

## 1. I tre assi — a colpo d'occhio {#1-the-three-axes-at-a-glance}

| Asse | Dove risiede | Cosa traccia | Fase | Costo | Modalità di fallimento |
|------|--------------|--------------|------|-------|------------------------|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | Cosa è *consentito* fare al cog | architetturale a tempo di compilazione | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — il corpo esercita una capability oltre il vincolo esplicito `requires` |
| **Proprietà** | `PropertySet` associato ai tipi funzione (controlli `pure fn`) | Cosa fa *effettivamente* il corpo della funzione | sui tipi funzione a tempo di compilazione | 0 ns | `E503` — una `pure fn` invoca un'operazione `IO`, `Async`, `Mutates`, `FFI` o `Spawns` |
| **Contesto** | clausola `using [Database, Logger]` su `fn` | Quali provider il runtime deve iniettare *ora* | firma DI a tempo di compilazione; ricerca a runtime | ~5–30 ns | `E600` / `E613` — `provide` mancante al sito di chiamata o contesto non dichiarato in `using [...]` |

Tre assi, tre fasi, tre superfici di fallimento — scelti perché
corrispondono a tre diverse *domande ingegneristiche* che un revisore
pone su una funzione:

- *«Questo è consentito in questa parte del sistema?»* — capability.
- *«Cosa calcola effettivamente questa funzione?»* — proprietà.
- *«Di cosa ha bisogno questa funzione al momento della chiamata?»* —
  contesto.

Un singolo meccanismo non può rispondere a tutte e tre senza perdere
precisione in almeno due di esse.

## 2. L'ortogonalità dimostrata {#2-the-orthogonality-demonstrated}

Si considerino quattro funzioni, ciascuna dotata di combinazioni
diverse dei tre assi:

### 2.1 Aritmetica pura — nessuno dei tre {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** nessuna — calcolo puro.
- **Proprietà:** `{Pure}` — nessun I/O, async, mutazione o lettura/scrittura esterna.
- **Contesto:** nessuno — nessun provider necessario.

La funzione più semplice possibile. Tutti e tre gli assi sono a zero.
Il type checker verifica ciascuno separatamente; nessuno è implicato
dagli altri.

### 2.2 Logging — proprietà + contesto, capability a livello di cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** il *cog* dichiara
  `Capability.Read(ResourceTag.Logger)` (oppure la capability personalizzata
  canonica scritta `Capability.Custom("logger")` dentro `@arch_module(...)`,
  corrispondente alla variante Verum `Capability.CustomCapability("logger")`
  in `core.architecture.types.Capability`) nel proprio `requires` quando
  fissa la propria superficie architetturale di capability. La funzione
  in sé non introduce una nuova dichiarazione architetturale.
- **Proprietà:** `{IO}` — il corpo esegue I/O tramite `Logger`.
- **Contesto:** `using [Logger]` — il runtime deve iniettare un
  provider `Logger`.

Una funzione che *usa* un contesto porta un requisito di DI a runtime,
mentre il cog fissa separatamente le capability architetturali. Una
funzione che possiede una proprietà computazionale non richiede
necessariamente un contesto (ad esempio `{IO}` causato da operazioni
dirette su file senza alcun provider di contesto).

### 2.3 Scrittura diretta su file — capability + proprietà, nessun contesto {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** il pin architetturale del cog tiene conto di
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Proprietà:** `{IO, Fallible}` — il corpo esegue I/O su file che
  può fallire.
- **Contesto:** nessuno — `write_bytes` è una funzione libera in
  `core.io.file`, non un provider estratto da `using [...]`.

Qui capability e proprietà procedono insieme, mentre i contesti no.
La funzione accede al file attraverso un livello di libreria senza
stato; la lista dei contesti a runtime è vuota.

### 2.4 La tripla completa — gRPC in uscita + DI + proprietà {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** il cog fissa
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (per gRPC in uscita), `Capability.Read(ResourceTag.Logger)` e
  `Capability.Custom("tracing")` in `@arch_module(...)` (rappresentata come
  `Capability.CustomCapability("tracing")` sull'enum `Capability` di Verum
  e registrata in `core.architecture.capability_ontology`).
- **Proprietà:** `{Async, Fallible, IO}`.
- **Contesto:** `using [FraudClient, Logger, Tracer]`.

Tutti e tre gli assi sono non banali. Ciascuno intercetta una classe
diversa di bug:

- *Capability* intercetta: il cog fissa `requires` senza consentire
  gRPC in uscita, eppure il corpo lo esercita — `ATS-V-AP-001`.
- *Proprietà* intercetta: una `pure fn` invoca `fetch_score` — errore
  di proprietà computazionale (`E503`).
- *Contesto* intercetta: il sito di chiamata non fornisce tramite
  `provide` un `FraudClient` — errore di verifica del contesto
  (`E600`).

Rimuovere uno qualsiasi dei tre assi permetterebbe silenziosamente a
una di queste classi di bug di passare inosservata.

## 3. Perché non unificarli? {#3-why-not-unify-them}

Un istinto progettuale naturale è: «sembra ridondante; riuniamo tutti
e tre in un unico meccanismo». Le ragioni in contrario sono le
seguenti:

### 3.1 Livelli di astrazione diversi {#3-1-different-abstraction-levels}

- **Capability** vive a livello di *cog* — un fatto architetturale
  statico relativo all'unità di compilazione.
- **Proprietà** vive a livello di *funzione* — un fatto statico
  relativo al corpo di una particolare funzione e ai suoi chiamati.
- **Contesto** vive a livello di *chiamata* — una dipendenza dinamica
  risolta a ogni chiamata tramite gli ambiti `provide`.

Ciascuno è significativo a un ambito diverso. Un singolo asse su uno
qualsiasi di questi ambiti perde informazioni sugli altri.

### 3.2 Destinatari diversi {#3-2-different-audiences}

- Capability parla all'**architetto/revisore**: «che cosa può fare
  questo cog?»
- Proprietà parla al **chiamante**: «cosa devo aspettarmi quando
  invoco questa funzione?»
- Contesto parla al **runtime/operatore**: «quali provider devo
  collegare?»

Un meccanismo unificato costringerebbe ogni destinatario a setacciare
informazioni rivolte agli altri.

### 3.3 Profili di costo diversi {#3-3-different-cost-profiles}

- I controlli di Capability e Proprietà avvengono interamente a tempo
  di compilazione; costo zero.
- La risoluzione dei Contesti avviene a runtime — la ricerca del
  provider costa ~5–30 ns per chiamata.

Promuovere il contesto al livello architetturale (capability) ne fa
perdere il dispatch dinamico; degradare la capability a runtime fa
perdere l'applicazione a tempo di compilazione. L'asimmetria di costo
impone la separazione.

### 3.4 Recuperi da errore diversi {#3-4-different-failure-recoveries}

- Un fallimento di capability è un difetto *architetturale* — le
  chiamate effettive del cog superano il pin `requires` dichiarato.
- Una mancata corrispondenza di proprietà è un errore di *contratto di
  funzione* — una `pure fn` viola il proprio vincolo di purezza.
- Un fallimento di risoluzione di contesto è un errore di *cablaggio*
  — l'ambito contenitore non ha eseguito `provide` per la dipendenza
  richiesta.

Ogni categoria di errore richiede una diversa disciplina di
correzione.

## 4. Come cooperano — la catena di implicazione {#4-how-they-cooperate-the-implication-chain}

I tre assi sono indipendenti nel fallimento ma correlati nella
sufficienza:

```text
contesto    →  capability   :  using [Database] motiva il fissaggio di Read(Database) in requires
proprietà   →  capability   :  {IO} / Reads(Network) / Writes(FileSystem) del corpo riflette l'I/O del cog
capability  ↛  proprietà    :  dichiarare una capability NON implica che ogni corpo di funzione la usi
proprietà   ↛  contesto     :  {IO} del corpo NON implica DI guidata da contesti
```

Come il compilatore verifica oggi il confine:

- L'inferenza delle capability basata su righe (`phase_ats_v` e
  `verum arch query`) estrae atomi di capability dalle chiamate a
  primitive riconosciute nei corpi delle funzioni, li propaga
  transitivamente attraverso chiamate risolte e limiti `@max_shape`
  dei protocolli e li giudica rispetto a un pin esplicito
  `@arch_module(requires: [...])`.
- `exposes` dichiara indipendentemente la superficie offerta ai cog
  pari durante la composizione (`B.requires ⊆ A.exposes`); non amplia
  ciò che il corpo è autorizzato a esercitare.
- La sovradichiarazione viene segnalata separatamente come
  `dead_rights` quando la superficie inferita è chiusa; la
  sottodichiarazione rispetto a un pin `requires` esplicito costituisce
  l'errore di escalation `AP-001`.

## 5. La separazione tempo di compilazione / runtime {#5-the-compile-time-runtime-split}

Il lavoro a tempo di compilazione avviene in fasi sequenziali:

```text
   ┌─────────────────────────────────────┐
   │  Fase 1: type-check dei valori      │
   │  (Hindley-Milner + raffinamenti)    │
   │                                     │
   │  → verifica proprietà computazionali│
   │  → verifica firme di contesto (E6xx)│
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Fase 2: verifica architetturale    │
   │  ATS-V (phase_ats_v: Shape + righe) │
   │                                     │
   │  → verifica disciplina capability   │
   │  → verifica pin di confine e ciclo  │
   │  → verifica input di onestà prove   │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Fase 3: catalogo anti-pattern      │
   │  (46 controlli codificati RFC)      │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Il type checking dei valori e la verifica architetturale ATS-V sono
livelli indipendenti; il catalogo da 46 pattern consuma la `Shape`
analizzata, la superficie di capability inferita, il registro tra cog
e gli input di onestà delle prove.

A runtime persiste *solo* la DI del sistema di contesti. Le
capability e le proprietà computazionali vengono cancellate; esistono
solo a tempo di compilazione.

## 6. Superfici diagnostiche concrete {#6-concrete-diagnostic-surfaces}

Ogni asse dispone della propria famiglia diagnostica con codici di
errore stabili:

### 6.1 Diagnostica delle capability — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnostica delle proprietà computazionali — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnostica dei contesti — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Si vedano il [Glossario](/it/docs/reference/glossary) e la
[Panoramica sugli anti-pattern](./anti-patterns/overview.md) per la
terminologia canonica e il registro `ATS-V-AP-NNN`.

## 7. Esempio svolto — lo stesso codice, tre prospettive {#7-worked-example-the-same-code-three-perspectives}

Una singola funzione vista da ciascun asse:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

La stessa funzione da ciascuna angolazione:

| Angolazione | Cosa ci dice |
|-------------|--------------|
| **Architetto** (asse capability) | Il pin `requires` di questo cog consente gRPC in uscita, lettura del database `users`, logging e lettura della configurazione `fraud`; la superficie `exposes` offre la lettura del database ai pari. |
| **Chiamante** (asse proprietà) | Questa funzione possiede `{Async, Fallible, IO}` — sospende, può restituire `Err` ed esegue I/O. |
| **Operatore** (asse contesto) | A runtime, il sito di chiamata deve fornire tramite `provide` un provider `FraudClient`, un `Logger` e un `Config`. |

Tre destinatari, tre specifiche indipendenti, tutte trasportate dallo
stesso codice. Nessuna delle tre è derivabile dalle altre senza
perdita di informazione.

## 8. L'ortogonalità applicata — scegliere l'asse giusto {#8-the-orthogonality-applied-choosing-the-right-axis}

Una linea guida per i revisori di codice:

- *«Questo cog non dovrebbe mai scrivere su disco.»* → Vincolo di
  **Capability**. Esprimere tramite `@arch_module(requires: [...])` e
  affidarsi ad `AP-001` (e `verum arch query`) per l'applicazione.
- *«Questa funzione non deve eseguire I/O né mutare lo stato del
  chiamante.»* → Vincolo di **Proprietà**. Marcare la funzione
  `pure fn` in modo che il compilatore rifiuti `IO`, `Async`,
  `Mutates`, `ReadsExternal`, `WritesExternal`, `FFI` e `Spawns`.
- *«Questa chiamata ha bisogno di un logger adesso.»* → Vincolo di
  **Contesto**. Esprimere tramite `using [Logger]` sulla funzione.

Scegliere l'asse che corrisponde al livello di granularità. Un
vincolo di capability si applica a *tutto* il codice del cog; un
vincolo di proprietà si applica a *una* funzione; un vincolo di
contesto si applica a *una* chiamata.

## 9. Confusioni comuni risolte {#9-common-confusions-resolved}

### «`using [Logger]` non è già una capability?» {#isn-t-using-logger-already-a-capability}

No. `using [Logger]` è un *binding DI a runtime* — un provider
`Logger` deve essere fornito tramite `provide` al sito di chiamata. La
capability architetturale corrispondente è
`Capability.Read(ResourceTag.Logger)` (oppure la grafia per
`@arch_module(...)` `Capability.Custom("logger")`, rappresentata come
`Capability.CustomCapability("logger")` in
`core.architecture.types.Capability`), che è un permesso architetturale a
tempo di compilazione in `@arch_module(...)`. I due meccanismi vivono
su livelli diversi e rispondono a domande diverse.

### «Non sono esattamente gli effetti algebrici?» {#aren-t-algebraic-effects-exactly-this}

Verum *non* possiede effetti algebrici. Il sistema delle proprietà
computazionali traccia `PropertySet` (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`, `Allocates`, `Deallocates`,
`ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`, oltre a
`Reads` / `Writes` / `SpawnsKind` con tag di risorsa) a tempo di
compilazione con zero meccanismi di handler. Il sistema di contesti è
iniezione di dipendenze con verifica statica dei requisiti, non
handler di effetti algebrici. Chiamare le proprietà computazionali
«effetti algebrici» travisa entrambi i meccanismi.

### «Perché non mettere le capability sulle funzioni anziché sui cog?» {#why-not-put-capabilities-on-functions-instead-of-cogs}

Le righe di capability per funzione esistono come vista *inferita*
(`verum arch query` emette `functions[].atoms` e variabili di riga
`open_over` per singola funzione, e le giunture di protocollo
limitano le implementazioni tramite `@max_shape(...)`). Il pin
primario *dichiarato* delle capability risiede a livello di cog perché
la revisione architetturale è alla granularità del cog — i revisori
ispezionano moduli e giunture di composizione anziché mantenere
annotazioni duplicate su ogni helper privato.

## 10. Riferimenti incrociati {#10-cross-references}

- [Primitiva Capability](./primitives/capability.md) — il tipo di
  permesso architetturale.
- [Funzioni — purezza e proprietà computazionali](../language/functions.md#purity-and-computational-properties) —
  controllo a livello di funzione di `pure fn` e `PropertySet`.
- [Sistema di contesti](../language/context-system.md) — il meccanismo
  DI a runtime (`context`, `provide`, `using`).
- [Architettura ATS-V-2 inference-first](./ats-v2-direction.md) —
  inferenza delle capability basata su righe e `verum arch query`.
- [Anti-pattern AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Anti-pattern AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — escalation multi-hop delle capability attraverso catene di composizione.
- [Verifica → gate di solidità](../verification/soundness-gates.md)
  — gate di verifica a livello di audit tra le release.
