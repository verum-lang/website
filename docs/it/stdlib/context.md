---
sidebar_position: 1
title: context
description: "Scope, provider, layer, 10 contesti standard, propagazione asincrona — il lato runtime di using / provide."
status: partial
status_detail: "La conformità dell'interprete copre core.context.{scope,error,provider,random,standard,mod} (con casi selezionati di provider e mod verificati su entrambi i livelli); la composizione dei layer è abbassata dal compilatore e testata nella suite di conformità del linguaggio."
locale: "it"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/it/docs/stdlib/context"
---

# `core.context` — Primitive per la dependency injection {#core-context-dependency-injection-primitives}

Il lato runtime del sistema di contesti a livello di linguaggio. Gli utenti
interagiscono tramite `using [...]` e `provide ... = ... in { ... }`; i tipi
definiti qui sono ciò in cui il compilatore abbassa tali costrutti, oltre a
fornire un'API tipizzata per costruire provider, layer e scope.

Il modulo ombrello (`core.context`, Anello 3) riesporta scope,
provider, errori di contesto e i tipi di contesto standard. La composizione
dei layer è gestita dal compilatore.

### Stratificazione degli anelli: Anello 0.5 vs Anello 3 {#ring-layering-ring-0-5-vs-ring-3}

La libreria standard separa il contratto `Random`, privo di dipendenze,
dai restanti contesti standard in modo che i moduli degli anelli inferiori
possano richiedere la casualità senza creare una dipendenza verso l'alto:

| Modulo | Anello | Dipendenze | Contenuto |
|---|---|---|---|
| `core.context.random` | **Anello 0.5 (`contract`)** | Solo tipi fondamentali (`Int`, `Float`, `Bool`, `List<Byte>`) | Contratto di contesto `Random`. Consente ai moduli dell'Anello 2 (come `core.math`) di dichiarare `using [Random]`. |
| `core.context` / `core.context.standard` | **Anello 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, i 9 contesti standard consapevoli della piattaforma e una riesportazione di `Random` da `core.context.random`. |

Consulta **[Linguaggio → sistema di contesti](/it/docs/language/context-system)**
per la guida rivolta all'utente. Per i meta-contesti a tempo di compilazione,
consulta **[stdlib → meta](/it/docs/stdlib/meta)**.

## Stato del modulo {#module-status}

Il supporto ai contesti è parziale. Una callback con scope viene eseguita in modo
sincrono. Il compilatore può rifiutare una callback se non riesce a stabilire
che ogni chiamata e pulizia nel suo corpo termina senza sospendersi. Ciò
include alcuni percorsi di segnalazione degli errori.

Un provider può inoltre essere rifiutato se il compilatore non riesce a
stabilire la durata di vita dei riferimenti memorizzati dopo una scrittura.
Mantieni le letture tramite `get_ref()` all'interno della durata di vita del
valore attualmente memorizzato nella cache.

## Avvio rapido {#quick-start}

```verum
mount core.context.scope.{Scope, ContextScope};
mount core.context.error.ContextError;
mount core.context.provider.Provider;
mount core.context.standard.ContextLogLevel;

fn main() {
    assert(Scope.Request.can_depend_on(Scope.Singleton));
    assert(!Scope.Singleton.can_depend_on(Scope.Request));

    let root = ContextScope.root();
    assert_eq(root.current_depth(), 0);
    let nested = root.enter();
    assert_eq(nested.current_depth(), 1);

    let mut provider = Provider.of(42);
    assert_eq(provider.get(), 42);
    assert_eq(ContextLogLevel.from_severity(ContextLogLevel.Warn.severity()), Maybe.Some(ContextLogLevel.Warn));

    let err = ContextError.NotFound { context_name: "Database" };
    assert(err is ContextError.NotFound { .. });
    print("context quick start ok\n");
}
```

## Due livelli di DI {#two-levels-of-di}

| Livello | Risoluzione | Overhead | Caso d'uso |
|---|---|---|---|
| **Statica** (`@injectable` / `inject`) | tempo di compilazione | 0 ns | singleton, backend ben noti |
| **Dinamica** (`context Name` / `provide` / `using`) | slot locali del task | ~2–30 ns | scope di richiesta, binding tardivo, mock nei test |

### Scegliere tra DI statica e dinamica {#choosing-di-mode}

- Scegli **`context` dinamico + `using [...]` + `provide`** ogni volta che i test sostituiscono implementazioni fittizie o mock, quando lo stato ha ambito per richiesta o per task, oppure quando il codice di libreria deve restare disaccoppiato dalle implementazioni concrete.
- Scegli **`@injectable` statico + `inject`** per singleton a livello di processo (pool di connessioni, snapshot di configurazione, registri di metriche) in cui la risoluzione a tempo di compilazione e l'overhead pari a 0 ns contano più della sostituzione per singola richiesta.
- Per i meccanismi thread-local / task-slot sottostanti a `using [...]`, consulta [`core.runtime.ctx_bridge`](./runtime.md).

### Statica — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — risolto a tempo di compilazione
}
```

### Dinamica — `provide` / `using` {#dynamic-provide-using}

```verum
context protocol AppLogger {
    fn info(&self, msg: Text);
}

context protocol AppDatabase {
    fn query(&self, sql: Text) -> Result<Text, Text>;
}

type ConsoleLogger is {};
implement AppLogger for ConsoleLogger {
    fn info(&self, msg: Text) { print(f"[info] {msg}"); }
}

type MemoryDb is {};
implement AppDatabase for MemoryDb {
    fn query(&self, sql: Text) -> Result<Text, Text> { Result.Ok(sql) }
}

type Request is { path: Text };

fn handle(req: Request) -> Result<Text, Text> using [AppLogger, AppDatabase] {
    AppLogger.info(f"handling {req.path}");
    AppDatabase.query("SELECT 1")
}

fn main() {
    provide AppLogger = ConsoleLogger {},
            AppDatabase = MemoryDb {} {
        let res = handle(Request { path: "/health" });
        assert(res is Result.Ok(_));
    }
}
```

---

## Scope (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // un'istanza per programma
    | Request       // un'istanza per albero di task
    | Transient;    // nuova istanza per sito di iniezione
```

### Regole della gerarchia degli scope {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>durata massima · uno per programma</i>"]
    R["<b>Request</b><br/><i>uno per albero di task</i>"]
    T["<b>Transient</b><br/><i>nuovo per sito di iniezione</i>"]
    S --> R --> T
```

Uno scope può dipendere soltanto da scope di durata uguale o superiore:

| Scope dipendente | Può dipendere da |
|---|---|
| `Singleton` | solo `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | qualsiasi |

La violazione di questa regola è un errore a tempo di compilazione.
`ScopeViolation` riportato di seguito è una variante dell'errore a runtime
`ContextError`, distinta dai codici diagnostici del compilatore.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Record a runtime per il tracciamento della profondità dell'annidamento lessicale
// di `provide ... in { ... }`. `root()` ha profondità 0; `enter()` restituisce
// un NUOVO scope a profondità+1 (non muta il ricevente).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // profondità 0, genitore 0
    fn enter(&self) -> Self;      // profondità+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // profondità del genitore (per pulizia LIFO)
}
```

---

## Tipo di errore (`error.vr`) {#error-type-error-vr}

Le cinque varianti hanno campi pubblici. Chiama `message()` per ottenere una descrizione dell'errore. `ContextError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` è il tipo di errore **a runtime** (restituito/propagato quando
un contesto non può essere risolto o fornito):

| Variante | Quando |
|---|---|
| `NotFound` | contesto non presente nell'ambiente corrente |
| `NotProvided` | `using [X]` dichiarato ma nessun `provide X` ha raggiunto questa chiamata |
| `TypeMismatch` | il tipo del valore fornito non corrisponde al tipo di contesto dichiarato |
| `CircularDependency` | il grafo delle dipendenze tra i provider contiene un ciclo |
| `ScopeViolation` | uno scope a durata maggiore dipende da uno a durata minore |

Questi sono distinti dai codici diagnostici **a tempo di compilazione** che il
type checker emette per l'analisi statica di `@injectable` / `using` (in
`crates/verum_types`): **E611** (diretta) e **E609** (transitiva) per
violazioni di *contesto negativo* `!Ctx`, **E608** (viene usato un contesto
escluso) ed **E808** (`provide` duplicato per lo stesso contesto in uno stesso
scope). I codici sono quelli presenti in `crates/verum_error/src/registry.rs`,
che funge da fonte autorevole. Non esiste una corrispondenza 1:1 tra le varianti
a runtime di `ContextError` e questi codici a tempo di compilazione — operano
a livelli diversi.

---

## Provider (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — factory pigra con caching {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // crea da factory
    fn of(value: T) -> Self;              // crea da valore precalcolato
    fn get(@noescape &mut self) -> T;     // risolve (pigro; memorizza il risultato)
    fn get_ref(&mut self) -> &T;          // risolve + prende in prestito senza clonare
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Composizione funtore / monade (eager: risolve self, poi applica f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — alias di compatibilità {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` è un alias di tipo pubblico per `Provider<T>` riesportato sia da `core.context.provider` sia dal modulo ombrello `core.context`. Espone esattamente la stessa API di factory, caching e reset di `Provider<T>`.

`reset()` contrassegna il provider come non risolto. Per `Provider.new(factory)`,
rilascia il valore memorizzato nella cache e la lettura successiva chiama
nuovamente la factory. Per `Provider.of(value)`, conserva il valore fornito e
la lettura successiva lo contrassegna nuovamente come risolto. `get()`
restituisce un clone di proprietà. Un valore preso in prestito tramite
`get_ref()` deve terminare di essere utilizzato prima che il provider possa
essere resettato.

`map` / `flat_map` sono **eager**: risolvono `self` (eseguendo la sua factory)
e applicano immediatamente `f`, restituendo un `Provider<U>` già risolto. Una
variante pigra che differisca `f` fino al primo accesso al provider derivato
richiede closure con cattura dell'ambiente e non è disponibile.

### `ScopedProvider<T>` — fornisce e ripulisce in uno scope {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // installa il valore per la durata di body
    // Corpo fallibile: lo slot viene rimosso PRIMA che il Result venga restituito,
    // così la pulizia avviene sia su Ok sia su Err (sicuro da propagare con `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Usa `ScopedProvider.new` per costruire un binding. Esecuzioni annidate
oscurano temporaneamente il valore esterno nello stesso slot. Il genitore
diventa nuovamente visibile quando la callback ritorna, produce un errore o
esegue l'unwinding. Il ponte degli slot trasporta una parola di macchina. Usa
payload interi e recupera ciascun valore con il tipo utilizzato per fornirlo.
Il trasferimento generale della proprietà degli oggetti tramite questa
interfaccia non è supportato.

### Funzioni di accesso a runtime {#runtime-accessors}

Queste sono ciò che il compilatore emette per chiamate come `Logger.info(...)`
all'interno di `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // lettura slot O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

Il ponte dei contesti del linguaggio utilizza gli slot a runtime. Le
applicazioni che costruiscono esplicitamente un
`core.runtime.env.CapabilityContext` dispongono della propria tabella di binding.

---

## `Layer` — cablaggio dichiarativo (`layer.vr`) {#layer-declarative-wiring-layer-vr}

I layer raggruppano più binding `provide` per un assemblaggio modulare
dell'applicazione. Il compilatore risolve le dipendenze tra i layer e genera
l'ordine di inizializzazione ottimale.

```verum
layer DatabaseLayer {
    provide ConnectionPool = ConnectionPool.new(
        Config.get_or("database.url", "postgres://localhost/app"));
    provide QueryExecutor = QueryExecutor.new(ConnectionPool);
    provide Migrations = Migrations.new(ConnectionPool);
}

layer LoggingLayer {
    provide Logger = ConsoleLogger.new(Config.get_or("log.level", "info"));
    provide Metrics = PrometheusMetrics.new();
}
```

:::note{title="I nomi dei layer appartengono all'applicazione, i contesti alla libreria"}
`core/context/standard.vr` dichiara nove contesti — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — e
`layer` è sintassi reale (`grammar/verum.ebnf`, `layer_def`). Ciò che l'esempio
collega AL LORO INTERNO appartiene al tuo codice: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` e `ConsoleLogger` non si trovano in `core/`, e un layer è
esattamente il luogo in cui definire i propri tipi.

```verum
// Dichiarati dall'applicazione, non da core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Componi con `+` (da sinistra a destra; il compilatore risolve l'ordine delle
dipendenze e rileva eventuali cicli a tempo di compilazione):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // espande ogni `provide` in ordine di dipendenza
    run_server();
}
```

:::note{title="Modulo solo documentale"}
`core/context/layer.vr` non fornisce **alcun tipo Verum** — `layer { … }` e
`layer A = B + C;` sono costrutti del *compilatore* (grammatica `layer_def` /
`layer_expr`), abbassati in `crates/verum_compiler`. Non esiste alcun tipo
builder a runtime `Layer.new().with_singleton(...).run(...)` nella libreria
standard; un builder `Layer` a livello di valore non è attualmente fornito
(vedi [`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## I 10 contesti standard {#the-10-standard-contexts}

Tutti e dieci sono dichiarati come contesti iniettabili puri (`public context Name { ... }`, senza un parametro `self` — distinti dalle dichiarazioni duali `context protocol`). Ciascuno segue lo stesso schema: dichiara con `using [Name]`, fornisci con `provide Name = impl`.

Nove sono dichiarati in `core/context/standard.vr`; `Random` risiede in
`core/context/random.vr`.

### `Logger` — logging strutturato (9 metodi) {#logger-structured-logging-9-methods}

```verum
context Logger {
    fn log(level: ContextLogLevel, message: Text);
    fn log_record(record: ContextLogRecord);
    fn is_enabled(level: ContextLogLevel) -> Bool;
    fn trace(message: Text);
    fn debug(message: Text);
    fn info(message: Text);
    fn warn(message: Text);
    fn error(message: Text);
    fn fatal(message: Text);
}
```

`ContextLogLevel` è la gravità di log del sistema di contesti (`Trace | Debug |
Info | Warn | Error | Fatal`, che implementa `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` e `Display`) — distinta da `core.base.log.LogLevel`
(che non ha `Fatal`). La duplicazione è intenzionale: destinatari diversi,
insiemi di varianti diversi.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // inversa di severity()
}
```

`from_severity` effettua il round-trip con `severity()` su `0..=5`
(`from_severity(l.severity()) == Some(l)`), e restituisce `Maybe.None` per
qualsiasi ordinale fuori intervallo — utile per serializzare un livello tramite
il proprio ordinale (ad esempio un'etichetta Prometheus).

`ContextLogRecord` trasporta metadati strutturati per `Logger.log_record` e implementa `Debug` e `Display`:

| Campo | Tipo | Descrizione |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Livello di gravità (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Messaggio di log leggibile dall'utente. |
| `target` | `public target: Text` | Etichetta del sottosistema o del modulo target. |
| `timestamp` | `public timestamp: SystemTime` | Timestamp dell'orologio di sistema del record. |
| `fields` | `public fields: List<(Text, Text)>` | Coppie chiave-valore ordinate allegate alla voce di log. |

### `Database` — accesso relazionale (6 metodi) {#database-relational-access-6-methods}

```verum
context Database {
    fn query(sql: Text, params: List<Text>) -> Result<QueryResult, Text>;
    fn execute(sql: Text, params: List<Text>) -> Result<Int, Text>;
    fn begin() -> Result<(), Text>;
    fn commit() -> Result<(), Text>;
    fn rollback() -> Result<(), Text>;
    fn is_connected() -> Bool;
}
```

`QueryRow` e `QueryResult` trasportano i risultati tabellari delle query (entrambi implementano `Debug` e `Display`):

| Tipo | Membro | Firma / Tipo | Descrizione |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Nomi delle colonne nell'ordine del risultato. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Valori delle celle (`Maybe.None` rappresenta SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Prende in prestito il valore per la prima colonna corrispondente a `column`, oppure `Maybe.None` se mancante o `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Prende in prestito il valore a `index`, oppure `Maybe.None` se fuori limiti o `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Righe materializzate restituite da `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Numero di righe modificate dall'istruzione. |

### `Auth` — autenticazione e autorizzazione (4 metodi) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` descrive il principal autenticato (implementa `Debug` e `Display`):

| Membro | Firma / Tipo | Descrizione |
|---|---|---|
| `id` | `public id: Text` | Identificatore stabile del principal. |
| `name` | `public name: Text` | Nome visualizzato dell'utente autenticato. |
| `roles` | `public roles: List<Text>` | Ruoli di autorizzazione assegnati. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Restituisce `true` se `roles` contiene `role`. |

### `Config` — configurazione dell'applicazione (5 metodi) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — caching chiave-valore (5 metodi) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — contatori, gauge, istogrammi (5 metodi) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — tracciamento distribuito (5 metodi) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — tempo testabile (3 metodi) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Sostituibile con mock: nei test, `provide Clock = FakeClock.at(epoch())`.

### `Random` — casualità testabile (5 metodi, Anello 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Definito in `core.context.random` (Anello 0.5) in modo che le librerie numeriche degli anelli inferiori possano dipendere da `Random` senza introdurre `core.time` o `core.io`; riesportato da `core.context.standard` e `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — operazioni su file testabili (8 metodi) {#filesystem-testable-file-operations-8-methods}

```verum
context FileSystem {
    fn read_text(path: Text) -> Result<Text, Text>;
    fn read_bytes(path: Text) -> Result<List<Byte>, Text>;
    fn write_text(path: Text, content: Text) -> Result<(), Text>;
    fn write_bytes(path: Text, content: List<Byte>) -> Result<(), Text>;
    fn exists(path: Text) -> Bool;
    fn remove(path: Text) -> Result<(), Text>;
    fn list_dir(path: Text) -> Result<List<Text>, Text>;
    fn create_dir(path: Text) -> Result<(), Text>;
}
```

---

## Regole di propagazione asincrona {#async-propagation-rules}

Quando un task viene avviato o sospeso, cosa succede al suo stack di contesti?

| Evento | Comportamento |
|---|---|
| `spawn task` | il figlio clona lo stack di contesti del genitore |
| `.await` | lo stack di contesti viene preservato attraverso la sospensione |
| generatore `yield` / ripresa | stack catturato allo yield, ripristinato alla ripresa |
| canale `send` / `recv` | **nessuna** propagazione — i canali sono pipe di dati |
| `nursery { spawn ... }` | ciascun figlio eredita lo stack della nursery |
| `provide X = v in { ... }` | `v` installato per il blocco, rimosso all'uscita |

Implementato in `runtime.ctx_bridge` tramite `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Contesti negativi e trasformati {#negative-and-transformed-contexts}

Forme avanzate di `using [...]`:

```verum
// Negativo — vieta esplicitamente IO in questo scope
fn pure_compute() using [!IO] { ... }

// Trasformato — attenua le capability
fn audit() using [Database.readonly()] { ... }

// Condizionale — richiesto solo se un flag cfg è impostato
fn optionally_log() using [Logger if cfg.debug] { ... }

// Con alias — più contesti dello stesso tipo
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

I contesti negativi vengono verificati a tempo di compilazione: una funzione che
dichiara `using [!IO]` non può chiamare transitivamente alcuna funzione la cui
clausola `using` includa `IO`. Le violazioni producono **E611** (diretta) o
**E609** (transitiva).

---

## Dettagli interni di CapabilityContext {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` possiede una tabella per gli slot numerati
e una seconda tabella indicizzata per `TypeId`. Ciascuna voce prende in prestito
un `CapabilityLoan` tipizzato. Il detentore e il valore originale devono
rimanere vivi durante tutte le letture.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Semantica di fork {#fork-semantics}

`parent.fork()` copia entrambe le tabelle. Chiamare `provide(&loan)` sul figlio
restituisce un figlio con il nuovo binding. `get<T>()` legge una voce dinamica
tipizzata e `get_slot<T>(slot)` legge una voce installata con `set_slot`. Un
tipo richiesto non corrispondente produce `Maybe.None`. Il genitore mantiene i
propri binding. Un [esempio svolto](/it/docs/stdlib/runtime#execution-environment-runtime-env)
legge due quote diverse attraverso il genitore e il figlio.

---

## Riferimenti incrociati {#cross-references}

- **[Linguaggio → sistema di contesti](/it/docs/language/context-system)** — superficie a livello utente.
- **[Linguaggio → sistema di contesti → meta-contesti](/it/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — riflesso a tempo di compilazione.
- **[Stdlib → meta](/it/docs/stdlib/meta)** — i 14 meta-contesti di capability.
- **[Stdlib → runtime](/it/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Architettura → ambiente di esecuzione](/it/docs/architecture/execution-environment)** — come si compongono i quattro pilastri.
