---
sidebar_position: 2
title: "Capability — possibilità di prima classe"
description: "La primitiva Capability: ogni permesso architetturale è un valore, conservato lungo la composizione e ortogonale al sistema di contesti."
slug: "/it/docs/architecture-types/primitives/capability"
locale: "it"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — possibilità di prima classe {#capability-first-class-possibility}

Una **capability** è un permesso architetturale di prima classe: un valore
di tipo `Capability`, dichiarato esplicitamente, conservato attraverso la
composizione dei cog e verificato a tempo di compilazione. Le capability rispondono
alla domanda *«che cosa può fare questo cog?»* — non *«quali provider devono essere
collegati a runtime»* (questo è compito del [sistema di
contesti](../../language/context-system.md)) e non *«quali
proprietà computazionali possiede il corpo»* (questo è compito delle
[proprietà computazionali](../../language/functions.md#purity-and-computational-properties)).

L'ortogonalità di questi tre assi è documentata in
[Tre assi ortogonali](../orthogonality.md). Questa pagina si concentra
sulla primitiva Capability in sé.

## 1. Il tipo capability {#1-the-capability-type}

```verum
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
```

Nove varianti coprono l'intera superficie dei permessi architetturali.
Ogni variante trasporta un payload sufficiente affinché gli auditor possano distinguere due
capability dello stesso tipo — `Read(File("./config"))` è
distinta da `Read(File("./users"))`.

I tipi delle varianti di supporto descrivono gli *obiettivi* di ciascuna
capability:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (library_name, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // durata della scadenza in millisecondi

public type ExpirationPolicy is
    | AtUnixTime(Int)        // secondi dall'epoca Unix
    | AfterDuration(Int)     // durata in millisecondi
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Le 12 varianti di `NetProtocol` coprono l'insieme canonico di protocolli wire
che ATS-V traccia al livello architetturale. La famiglia HTTP
distingue `Http` (HTTP/1.x) da `Http2` e `Http3` perché
le verifiche di audit rispetto alla configurazione distribuita differiscono — `Http2` espone
la superficie Rapid-Reset CVE-2023-44487, `Http3` introduce
considerazioni sul trasporto QUIC e `Http` (1.x) ha un proprio
profilo operativo. Le varianti `WebSocket`, `Mqtt` e `Amqp`
coprono i protocolli bidirezionali in stile coda di messaggi in cui la semantica
della direzione è tipicamente `Bidirectional`.

## 2. I due slot — `exposes` vs `requires` {#2-the-two-slots-exposes-vs-requires}

La `Shape` di un cog porta due vincoli redatti in modo indipendente:

- **`requires`** limita le capability richieste dal componente. Il compilatore
  confronta l'uso inferito dal corpo con questo vincolo. Un uso riconosciuto al di fuori
  di un requisito esplicito costituisce un `AP-001 CapabilityEscalation`.
- **`exposes`** descrive le capability offerte agli altri componenti per la
  composizione. Non concede al corpo permessi aggiuntivi e la sola inferenza
  dell'uso nel corpo non verifica questa superficie offerta.

Un campo omesso non impone alcun vincolo su quella superficie. Una lista vuota esplicita
la vincola a essere vuota. Metadati come `foundation` o `lifecycle` non
implicano `requires: []`. Le dichiarazioni di capability non installano provider di contesto
a runtime; tale ruolo spetta a `provide` e `using` nel
[sistema di contesti](../../language/context-system.md).

## 3. Conservazione delle capability attraverso la composizione {#3-capability-conservation-across-composition}

La verifica strutturale della composizione confronta i requisiti di un consumatore con le
capability esposte da un provider. Ciò controlla i valori architetturali forniti;
di per sé non dimostra che l'implementazione fornisca effettivamente tali capability,
che sia installato un provider a runtime o che la sostituzione di un componente preservi
il comportamento e la proprietà delle risorse.

L'inferenza delle capability del compilatore propaga separatamente i fatti attraverso le chiamate risolte.
Rendere privato un helper non ne rimuove le capability richieste. Le chiamate non risolte
e le righe aperte restano visibili nella query e la loro assenza non può essere
inferita da un grafo incompleto. Un'affermazione solida di corrispondenza implementativa
necessita anche di evidenze per il codice selezionato, la configurazione e il contratto di confine.

## 4. Costruttori ergonomici {#4-ergonomic-constructors}

Nel codice Verum che costruisce programmaticamente valori `Capability`, `Boundary` o
`ModuleShape` (ad esempio helper di audit lato Verum, fixture di test o builder di shape),
scrivere ripetutamente `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
risulta prolisso. La libreria standard fornisce tredici
**builder ergonomici di capability** e due **builder di
`ExpirationPolicy`** in
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
che restituiscono direttamente le varianti canoniche di `Capability`.

:::note{title="Sintassi degli attributi vs builder di libreria"}
Negli attributi `@arch_module(requires: [...], exposes: [...])`,
il parser del kernel (`verum_kernel::arch_parse::parse_capability`)
analizza **forme canoniche del costruttore `Capability.<Variant>(...)`**
direttamente dall'AST. Utilizza i costruttori canonici all'interno delle
annotazioni `@arch_module(...)` e usa le funzioni `capability_*`
nel codice Verum che costruisce valori `Capability` a livello di
libreria.
:::

### 4.1 Builder delle capability di rete {#4-1-network-capability-builders}

| Builder | Forma canonica equivalente | Uso |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 in ingresso (client legacy) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 in ingresso (browser + CLI moderne) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 in ingresso (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP in uscita (qualsiasi versione, astratto) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Server gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Server WebSocket |

### 4.2 Builder delle capability di persistenza {#4-2-persistence-capability-builders}

| Builder | Forma canonica equivalente | Uso |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Connessione SQL (es. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | URI filesystem / object store (es. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Topic Kafka / NATS / Redis-Streams |

### 4.3 Builder delle capability di spawn {#4-3-spawn-capability-builders}

| Builder | Forma canonica equivalente | Uso |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Spawn con concorrenza strutturata (predefinito canonico) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Demone a lunga esecuzione con arresto controllato dall'operatore |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Worker con scadenza esplicita |

### 4.4 Builder delle capability temporizzate {#4-4-time-bound-capability-builders}

| Builder | Forma canonica equivalente | Uso |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capability che scade dopo una durata tipizzata (sessioni, lease di URL firmati) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | La forma `ExpirationPolicy` sottostante da usare direttamente con `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | La forma `ExpirationPolicy` sottostante per scadenze assolute |

### 4.5 Dichiarazione tramite attributo vs costruzione in libreria {#4-5-attribute-declaration-vs-library-construction}

Una dichiarazione di modulo che usa costruttori di variante **canonici** in
`@arch_module(...)` (analizzata direttamente da `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Costruzione della stessa identica lista di capability in **codice di libreria Verum**
usando i builder ergonomici di `core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Entrambe producono gli stessi identici valori canonici delle varianti di `Capability`.
La suite di verifica incrociata ([cross-side-pin](../cross-side-pin.md),
tramite `pin_capability_variants_aligned`) fissa le nove varianti di
`Capability`, `capability_tag` e `CapabilitySchema` tra
`core/architecture/types.vr` e `verum_kernel`; i tredici builder helper
`capability_*` e i due `expiration_*` sono costruttori di convenienza in
puro Verum costruiti direttamente su tali varianti.

### 4.6 Quando usare direttamente le varianti canoniche {#4-6-when-to-use-canonical-variants-directly}

Tre situazioni richiedono o preferiscono i costruttori canonici:

1. **Attributi `@arch_module(...)`**: il parser degli attributi del kernel
   riconosce direttamente le forme canoniche del costruttore `Capability.<Variant>(...)`.
2. **Pattern matching**: un consumatore di audit che scorre `exposes` o
   `requires` effettua il match su `Capability.Read(...)`,
   `Capability.Network(...)`, ecc.
3. **Forme non comuni**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` non ha un builder — i costruttori
   canonici coprono l'intero spazio `NetProtocol × NetDirection`.

## 5. Inferenza delle capability basata su righe {#5-row-based-capability-inference}

Il compilatore inferisce le capability richieste dai corpi delle funzioni tramite
analisi transitiva basata su righe (`verum_kernel::arch_capability_inference`
e `phase_ats_v`):

- Le chiamate dirette ai percorsi registrati in `canonical_ontology()` (ad
  esempio `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  producono atomi di capability `computed`.
- Gli archi di chiamata propagano i riepiloghi transitivamente attraverso gli helper locali
  (incluse le SCC mutualmente ricorsive) e i moduli precedentemente compilati
  nella sessione.
- Le chiamate attraverso parametri di protocollo contribuiscono con il limite
  `@max_shape(...)` del protocollo come fatto `cited`; i chiamati non risolti
  e le righe di callback aperte vengono esposti esplicitamente anziché essere
  indovinati.

Quando un modulo dichiara `@arch_module(requires: [...])`, qualsiasi
capability inferita al di fuori di quel vincolo attiva
`ATS-V-AP-001 CapabilityEscalation`. Ispeziona la superficie inferita,
i vincoli dichiarati, le escalation, i diritti inutilizzati e le chiamate non risolte
direttamente tramite:

```bash
verum arch query --at src/avatar_store.vr --json
```

Consulta [ATS-V-2 architettura inference-first](../ats-v2-direction.md#what-ships-today)
per il contratto completo di interrogazione.

## 6. Il campo `consumes` {#6-the-consumes-field}

Accanto a `exposes` e `requires` su `ModuleShape` si trova
`consumes: List<Text>`, che dichiara le risorse limitate consumate
dal cog (come budget di entropia o di calcolo):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Laddove `requires` elenca le capability consentite per il corpo del cog,
`consumes` traccia voci esplicite di consumo. Per evitare
l'iniezione di stringhe a formato libero nella contabilità a valle (chiusura `AT-5`
`kernel_arch_consumes_format_check`), ogni voce DEVE
rispettare la grammatica canonica:

```text
<resource_kind>/<positive_int> <unit>
```

dove `<unit>` è uno tra `{bytes, ops, ms, ns}`. Le voci malformate
attivano [`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
con severità `Error`.

| Voce di esempio | Significato |
|---------------|-------------|
| `"randomness/16384 bytes"` | 16 384 byte di casualità crittografica |
| `"compute/1000000 ops"` | 1 000 000 di operazioni di calcolo limitate |
| `"deadline/50 ms"` | 50 millisecondi di budget di scadenza |
| `"timer/500 ns"` | 500 nanosecondi di budget di timer |

## 7. Capability — proprietà — contesto: l'ortogonalità {#7-capability-property-context-the-orthogonality}

Un equivoco frequente: «capability equivale a effetto collaterale, solo
scritto in forma architetturale». Non è così. I tre concetti sono
*ortogonali* e svolgono ruoli diversi.

| Asse | Dove risiede | Quando viene verificato | Costo |
|------|--------------|-------------------------|-------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | architetturale a tempo di compilazione | 0 ns |
| **Proprietà** | `fn f(...) -> T {...}` porta `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | tipo di funzione a tempo di compilazione | 0 ns |
| **Contesto** | clausola `using [Database, Logger]` su `fn` | firma DI a tempo di compilazione, lookup a runtime | ~5–30 ns lookup |

Una funzione può contemporaneamente:

- Appartenere a un cog il cui `requires` consente
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Portare le proprietà computazionali `{Async, Fallible, IO}` (il suo corpo
  esegue effettivamente I/O asincrono che può fallire).
- Richiedere il contesto `using [Logger, MetricsSink]` (il runtime
  deve fornire questi provider).

Ciascuno dei tre assi copre un aspetto distinto:

- Una funzione il cui corpo esercita I/O di rete al di fuori del
  vincolo `requires` dichiarato dal proprio cog è un `ATS-V-AP-001 CapabilityEscalation`.
- Una `pure fn` il cui corpo esegue I/O è un errore di proprietà
  computazionale (`E503`, intercettato dal controllo dei tipi, non da ATS-V).
- Una funzione `using [Logger]` il cui sito di chiamata non effettua `provide`
  di un `Logger` è un errore di risoluzione del contesto (`E600`, intercettato dal
  sistema di contesti, non da ATS-V).

Per la trattazione completa consulta [Tre assi ortogonali](../orthogonality.md).

## 8. Quantità sottostrutturale {#8-substructural-quantity}

La molteplicità di una capability — se un binding viene cancellato, usato
esattamente una volta o usato liberamente — *non* è espressa dentro la
variante di `Capability`. Verum applica una disciplina di Quantitative Type Theory
(QTT) sui binding tramite `@quantity(0 | 1 | omega)`:

| Quantità | Significato |
|----------|-------------|
| `0` | cancellato — binding solo a tempo di compilazione / prova, zero usi a runtime |
| `1` | lineare — il binding deve essere usato esattamente una volta |
| `omega` | non vincolato — il binding può essere usato liberamente (impostazione predefinita) |

Un *binding* di capability eredita la disciplina di quantità del proprio
sito di binding. Una capability lineare — che può essere esercitata
esattamente una volta — è legata sotto `@quantity(1)` (le violazioni
corrispondono ad `AP-002 CapabilityLeak` e `AP-016 CapabilityDuplication`
in `verum_kernel::arch_anti_pattern`, che sono esercitati tramite
test/probe del kernel e non ancora collegati in `PhaseInputs` o
`verum audit --arch-corpus`). Il *tipo* `Capability` stesso resta
piccolo (nove varianti) e delega la molteplicità alla superficie
sottostrutturale esistente.

## 9. Capability e sistema di contesti — collegare i due {#9-capability-and-the-context-system-bridging-the-two}

Il sistema di contesti (`using [Database, Logger]`) è il meccanismo di DI
a runtime di Verum; la primitiva capability è il meccanismo architetturale
a tempo di compilazione di Verum. Cooperano in modo asimmetrico:

```text
context    →  capability  : using [Database, Logger] motiva il vincolo di tali risorse in requires
capability ↛  context     : dichiarare una capability NON installa né implica un provider a runtime
```

Un cog le cui funzioni dipendono da `Database` e `Logger` registra
i corrispondenti vincoli architetturali in `@arch_module(requires: [...])` —
come `Capability.Read(ResourceTag.Database("main"))` e
`Capability.Read(ResourceTag.Logger)` — mentre i siti di chiamata forniscono le
implementazioni a runtime con `provide`. Le dichiarazioni di capability
non sintetizzano mai provider a runtime, e i blocchi `provide` a runtime
non ampliano mai il vincolo `@arch_module(requires: [...])` dichiarato da un cog.

## 10. Capability personalizzate {#10-custom-capabilities}

I codebase che necessitano di tag di capability oltre le otto varianti
predefinite usano `Capability.CustomCapability(Text)` sul lato Verum
(e `Capability.Custom("tag")` all'interno di `@arch_module(...)`).

Per chiudere il vettore di attacco `AT-1` (`kernel_arch_capability_ontology_check`
in `core.architecture.anti_patterns`), i tag di capability personalizzati **non** sono
stringhe arbitrarie non validate: ogni tag personalizzato usato in una
dichiarazione `@arch_module(...)` deve essere registrato nell'ontologia
canonica delle capability (`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
o in un registro esteso dal corpus. I sette tag personalizzati registrati
di base sono:

- `"logger"`, `"metrics"`, `"tracing"` (osservabilità)
- `"config_read"`, `"config_admin"` (configurazione; `config_admin`
  imposta `transfers_privilege: true`)
- `"supervisor_spawn"` (supervisione della concorrenza strutturata)
- `"kernel_intrinsic"` (invocazione di kernel-discharge;
  `transfers_privilege: true`)

I tag personalizzati non registrati vengono rifiutati nella fase ATS-V anziché
passare silenziosamente come privilegi non controllati.

## 11. Esempio pratico — flusso delle capability {#11-worked-example-capability-flow}

Considera uno stack a tre cog:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (confine HTTP)          (logica Avatar)           (chiamate wire S3)
```

Le shape architetturali:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOTA: NON espone Network — incapsula s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Ciò che le verifiche architetturali confermano:

1. `storage.s3_client` vincola il TCP in uscita in `requires` e lo offre
   in `exposes`.
2. `app.avatar_store` si compone con `storage.s3_client` (il cui
   `exposes` soddisfa il requisito TCP in uscita) ed espone
   solo lettura/scrittura su database ai chiamanti a monte senza riesporre
   `Network`.
3. `app.web_handler` si compone con `app.avatar_store` (il cui
   `exposes` soddisfa i requisiti database di `web_handler`) ed
   espone HTTP in ingresso.

Un auditor legge le tre Shape e vede l'incapsulamento previsto delle capability
lungo lo stack; `verum arch query` verifica il corpo di ciascun
cog rispetto al proprio vincolo `requires` dichiarato.

## 12. Capability e confini di sicurezza {#12-capability-and-security-boundaries}

Le capability ATS-V sono una disciplina *architetturale*, non una
sandbox. Indicano agli auditor *che cosa può fare il programma*; da sole non
impediscono a un cog malevolo di raggiungere lo
strato syscall. Per il sandboxing a runtime consulta
[security/regions](../../stdlib/security/regions.md) e
[security/labels](../../stdlib/security/labels.md), che
implementano il controllo del flusso di etichette a runtime sotto lo stesso vocabolario
di capability.

Le capability architetturali e le regioni a runtime cooperano: un cog
che dichiara `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`
ed è eseguito dentro una regione che rimuove l'accesso di rete a runtime è
ben tipizzato architetturalmente ma *farà scattare* la verifica a runtime. I
due livelli sono quality gate indipendenti.

## 13. Riferimenti incrociati {#13-cross-references}

- [Tre assi ortogonali](../orthogonality.md) — Capability /
  Proprietà / Contesto.
- [Boundary](./boundary.md) — ciò che attraversa il confine del cog.
- [Shape](./shape.md) — il contenitore aggregato.
- [ATS-V-2 architettura inference-first](../ats-v2-direction.md) —
  inferenza delle capability basata su righe e `verum arch query`.
- [Anti-pattern AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Anti-pattern AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Sistema di contesti](../../language/context-system.md) — il meccanismo DI
  a runtime che espone le dipendenze come provider.
- [Funzioni — purezza e proprietà computazionali](../../language/functions.md#purity-and-computational-properties) —
  il sistema di proprietà computazionali a livello di funzione.
- [Capability di sicurezza](../../stdlib/security/capabilities.md) —
  l'applicazione del flusso di etichette a runtime.
