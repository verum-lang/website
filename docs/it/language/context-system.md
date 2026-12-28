---
sidebar_position: 14
title: Sistema di contesti
description: "Documentazione di Verum: Sistema di contesti."
locale: "it"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/it/docs/language/context-system"
---

# Sistema di contesti {#context-system}

Il sistema di contesti sostituisce lo stato ambientale — variabili globali, thread-local,
singleton, dependency injection «magica» — con capability tipizzate e
dichiarate esplicitamente.

## Due livelli {#two-levels}

Verum offre due meccanismi di DI complementari.

:::info{title="Quali contesti esistono già"}
Un contesto deve essere **dichiarato** prima che `using [...]` lo accetti —
altrimenti si ottiene `error<E605>: undefined context`.

I dieci a cui ricorrerai nel codice ordinario sono `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`
(tutti in `core/context/standard.vr`) e `Random`
(`core/context/random.vr`). Vedi
[stdlib → context](/it/docs/stdlib/context#the-10-standard-contexts).

**Sono disponibili altri contesti.** Elenca le loro dichiarazioni con:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Trentaquattro dichiarazioni distribuite in dieci file. Oltre ai dieci contesti
runtime standard (incluso `context type Logger is protocol` in
`core/base/log.vr` accanto a `context Logger` in
`core/context/standard.vr`): quattordici contesti a tempo di compilazione in
`core/meta/contexts.vr` — `TypeInfo`, `AstAccess`, `CompileDiag`,
`Hygiene`, `StageInfo`, `MacroState`, `MetaRuntime`, `MetaBench`,
`BuildAssets`, `CodeSearch`, `DepGraph`, `ProjectInfo`, `Schema`,
`SourceMap` — tre per la differenziazione automatica (`AutodiffContext`, `GradientTape`,
`GradientAccumulation`), due per il calcolo distribuito (`RdmaContext`,
`Supervision`), oltre a `PrecisionMode`, `ComputeDevice`,
`AllocationContext` e `Benchmark`. Dichiarane di nuovi solo dopo aver
controllato questo elenco.

Ogni altro nome che incontri in queste pagine — `IO`, `Http`, `Store`,
`Network` e simili — è un contesto **che l'esempio dichiara per
sé stesso**. Sono illustrativi, non predefiniti: scrivere `using [Http]`
senza un `context Http { ... }` nello scope è un errore. Dichiararne uno richiede
una sola riga:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Nota anche che `IO` è il nome di un contesto in questi esempi, non la
proprietà computazionale `IO`. Le proprietà (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`) sono inferite dal compilatore e non compaiono mai in
una clausola `using`.
:::

### Livello 1: `@injectable` statico {#level-1-static-injectable}

Dependency injection a tempo di compilazione con costo zero a tempo di esecuzione.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

L'espressione `inject Logger` viene risolta a tempo di compilazione. Il
compilatore attraversa il grafo dell'iniettore, collega le istanze singleton /
request / transient per ciascuno scope e consegna a `process` il riferimento
`&Logger` già costruito.

### Livello 2: `provide` / `using` dinamico {#level-2-dynamic-provide-using}

Una funzione dichiara le proprie dipendenze a tempo di esecuzione con `using`. Un chiamante seleziona
l'implementazione con `provide`. Per un protocollo di contesto, il valore
fornito deve implementare quel protocollo. Un provider generico può stabilirlo
attraverso il suo vincolo dichiarato.

Un contesto può dichiarare un'operazione con `unsafe fn`. Chiamarla o assumerla
come valore funzione richiede un blocco unsafe o un corpo funzione unsafe.
Fornire il contesto con `provide` mantiene attivo questo requisito.
Le operazioni sicure sullo stesso provider restano invocabili da codice sicuro.

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

Qui la chiamata interna legge da `Mirror`. All'uscita da quel blocco, la chiamata successiva
legge nuovamente dal `Local` esterno. Fornire un numero o un tipo con un metodo
`read` non correlato produce un errore di compilazione in corrispondenza di `provide Store`.

Un contesto semplice come `context Storage { fn read(key: Int) -> Int; }`
usa i metodi accessibili del provider concreto. Il compilatore verifica
ogni metodo richiesto rispetto agli argomenti di tipo di quel provider, ai permessi
del ricevitore, ai tipi di parametri e risultato e alle dipendenze dichiarate.

Le chiamate attraverso un alias di contesto usano i metodi selezionati al momento di `provide`. In questo
esempio, `lookup()` restituisce `12` prima del blocco interno, `22` al suo interno e
nuovamente `12` dopo di esso. `scoped_reads()` restituisce `46`.

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

Un provider può essere un'istanziazione concreta di un tipo generico. Un metodo che
introduce un proprio parametro di tipo, come `echo<T>(value: T) -> T`, può
superare il controllo del sorgente e fallire la validazione del bytecode quando viene installato in un contesto
semplice.

I provider hanno visibilità lessicale (lexical scope). `provide Context = value;` dura fino alla
fine del blocco che lo racchiude; `provide Context = value in { ... }` dura
solo per quel corpo. Un provider annidato oscura il valore esterno, che viene
ripristinato all'uscita, incluso in caso di ritorno anticipato (`return`). I provider duplicati nello
stesso scope e i nomi di contesto non dichiarati vengono rifiutati.

Una funzione annidata con nome dichiara le proprie dipendenze con `using [...]`
oppure installa i provider all'interno del proprio corpo. Un provider attivo nel punto in cui tale
funzione è dichiarata non diventa parte del suo contratto. Le chiamate usano il
provider attivo al sito di chiamata.

## Scegliere tra i due {#choosing-between-the-two}

| Usa `@injectable` statico | Usa `provide`/`using` dinamico |
|---------------------------|--------------------------------|
| Backend singleton / noti in anticipo | Con durata per richiesta o selezionati a runtime |
| Zero overhead richiesto | Late binding flessibile accettabile |
| Protocolli con un'unica istanza sensata | Protocolli con più istanze valide |

Puoi combinarli. Un contesto `Database` può essere fornito dinamicamente
per ogni richiesta; un contesto `Metrics` può essere un singleton a tempo di compilazione.

## Sintassi delle clausole di contesto {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // contesti richiesti
fn f_neg() using [A, !Network] { /* ... */ }       // A richiesto, Network vietato
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // condizionale
fn f_tr()  using [A.readonly()] { /* ... */ }      // capability trasformata
fn f_als() using [A as primary] { /* ... */ }      // con alias
fn f_nam() using [db: Database] { /* ... */ }      // con nome (binding di identificatore)
```

La grammatica completa consente cinque tipi di elementi in una lista di contesti:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Contesti negativi {#negative-contexts}

`!Ctx` significa «questa funzione non può usare `Ctx`, e nemmeno
qualunque cosa essa chiami». Una funzione che dichiara `using [!Ctx]` e ne chiama
una la cui clausola `using` include `Ctx` viola il contratto, e il
compilatore lo segnala:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Cosa fa il compilatore al riguardo"}
È un **errore**, e la compilazione fallisce. `[context] unresolved_policy`
in `Verum.toml` (o nel legacy minuscolo `verum.toml`) controlla la severità:

| `unresolved_policy` | uscita | diagnostica | messaggio |
|---|---|---|---|
| assente (predefinito) | diverso da zero | error | mostrato |
| `"error"` | diverso da zero | error | mostrato |
| `"warn"` | 0 | warning | mostrato |
| `"allow"` | 0 | nessuna | silenzioso |

Anche l'esclusione nomina un contesto reale: `using [!Databse]` produce
`error<E605>: undefined context`, non un'operazione nulla silenziosa, così un refuso non può
apparire come una garanzia.
:::

I contesti negativi escludono i contesti di runtime dichiarati (come `Network` o `Database`); **non** sostituiscono la purezza a tempo di compilazione. Contrassegna le funzioni prive di effetti collaterali con `pure fn` (una proprietà computazionale a tempo di compilazione) e usa i gruppi di contesti negativi per vietare specifiche dipendenze di runtime iniettate:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Gruppi di contesti {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

I gruppi sono semplicemente liste con nome. Si compongono tra loro.

### Contesti trasformati {#transformed-contexts}

Una voce di `using` può chiamare metodi sul contesto, e il corpo della funzione
vede quindi il RISULTATO di tali chiamate anziché il contesto così come è stato
fornito:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Ogni segmento è un metodo ordinario sul contesto, ed è
letteralmente così che avviene il lowering: il compilatore recupera il contesto fornito,
chiama su di esso il metodo nominato e installa il risultato come contesto
per il corpo. I segmenti si concatenano da sinistra a destra:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Non esiste una lista fissa di nomi di trasformazione — qualsiasi metodo dichiarato dal contesto
può essere utilizzato. Ciò che significa una trasformazione dipende quindi dal
contesto che la dichiara: `readonly()` sopra restituisce uno `Store` la cui
`write` non fa nulla o va in panic, e il linguaggio non fa rispettare tale
promessa al posto tuo.

:::info{title="I metodi dei contesti sono controllati a tempo di compilazione"}
Chiamare un metodo che il contesto non dichiara viene rifiutato a tempo di compilazione
con `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Contesti con nome e con alias {#named-and-aliased-contexts}

Un requisito scritto come `Database as db` o `db: Database` associa il
nome locale `db`. Le chiamate attraverso quel nome usano il provider registrato per
la dichiarazione di contesto selezionata.

Due alias di una stessa dichiarazione indirizzano lo stesso slot a runtime. Per fornire
provider indipendenti simultaneamente, dichiara un contesto per ciascun ruolo.
Un `provide` annidato per la stessa dichiarazione sostituisce temporaneamente il proprio
provider e ripristina il binding esterno all'uscita dallo scope.

### Contesti condizionali (feature flag) {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

All'interno di `using [...]`, `cfg.<flag>` è una condizione a tempo di
compilazione basata su `Verum.toml` `[features]`; all'interno dei corpi delle
funzioni, usa `@cfg(feature = "...")` (vedi
[Attributi → Compilazione condizionale](/it/docs/language/attributes#conditional-compilation-cfg)).
Compilare con `--features analytics_enabled` abilita la capability
condizionale; senza di essa il contesto non viene né richiesto né emesso.

La condizione può essere anche:

- `identifier` — una costante a tempo di compilazione.
- `cfg.identifier` — una feature di compilazione.
- `platform.linux`, `platform.windows`, ecc. — la piattaforma di destinazione.
- `T: Bound` — una condizione di vincolo di tipo.
- Qualsiasi combinazione booleana di queste tramite `&&`, `||`, `!`, `(…)`.

## Propagazione oltre i confini asincroni {#propagation-across-async-boundaries}

Gli stack di contesti sono **locali al task** (task-local). La concorrenza asincrona e strutturata
li preserva:

- **`spawn`** clona lo stack di contesti del genitore.
- **`.await`** preserva lo stack attraverso la sospensione.
- **`for await`** in un generatore preserva gli stack a ogni yield.
- **`nursery`** eredita gli stack nei task figli.
- **`send`/`recv` su canali** _non_ propaga — i canali sono condotti di dati,
  non condotti di capability.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // eredita Database + Logger
        primary_flow(req).await
    }
}
```

## Protocolli di contesto {#context-protocols}

Un `context protocol` è allo stesso tempo un protocollo (i tipi lo implementano) e un
contesto (le funzioni lo richiedono). È questo doppio ruolo che consente
a `Logger` di comparire sia in `implement Logger for Console {}` sia in `using
[Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

La forma equivalente di definizione di tipo è `context type Clock is protocol { ... };`.
Entrambe le forme preservano gli stessi parametri generici, tipi associati, vincoli
e contratti dei metodi di contesto. Un record di contesto semplice non è un protocollo e
non può essere il protocollo in una dichiarazione `implement`; viceversa, un semplice
protocollo di vincolo dichiarato senza `context` non può essere richiesto in una
clausola `using [...]`. I metodi dei protocolli di contesto possono anche essere associati come valori
di metodo oltre a essere chiamati direttamente.

Un `mount` rinominato conserva l'identità del protocollo selezionato. Le chiamate tramite il suo
binding `using` controllano i tipi di argomenti e risultato dichiarati, inclusi eventuali
contesti aggiuntivi richiesti dal metodo. Importare un tipo non esegue automaticamente
il mount dei tipi o dei contesti usati dai suoi campi; importa esplicitamente ciascun nome che usi nel
tuo sorgente.

## Meta contesti — lo specchio a tempo di compilazione {#meta-contexts-the-compile-time-mirror}

Il sistema di contesti si estende alla programmazione a tempo di compilazione: le funzioni `meta fn`
dichiarano le proprie capability con la **stessa sintassi `using [...]`**
delle funzioni runtime, ma i contesti sono forniti dal compilatore
ed eseguono a tempo di compilazione con costo zero a tempo di esecuzione.

```verum
// Contesto runtime — provider esplicito al sito di chiamata
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Meta contesto — il provider è il compilatore, implicito
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Quattordici contesti specifici per `meta` sono forniti dal linguaggio: `BuildAssets`,
`TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`,
`CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
`MetaBench`, `StageInfo`, `Hygiene`. Gruppi composti come
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` rispecchiano lo schema
`using WebRequest = [...]` dei contesti runtime. Vedi
**[stdlib → meta](/it/docs/stdlib/meta)** per l'intera superficie delle API.

## Dove i contesti vengono cancellati {#where-contexts-are-erased}

I contesti forniti staticamente (tramite `@injectable` con risoluzione a tempo di compilazione,
oppure `provide` in un grafo di chiamate monomorfico) vengono **completamente
cancellati** — il codice generato chiama direttamente la funzione concreta.

I contesti forniti dinamicamente costano un caricamento di puntatore dalla memoria
locale al task per accesso (~5–30 ns).

## Cosa *non* sono i contesti: un'alternativa deliberata agli effetti algebrici {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Il sistema di contesti di Verum è **dependency injection basata su capability**,
non un sistema a effetti algebrici. La distinzione è una scelta progettuale consapevole
e merita di essere chiarita perché i due meccanismi vengono spesso
confusi.

### La tradizione dei sistemi a effetti {#the-effect-system-tradition}

In linguaggi come **Koka**, **Effekt**, **Eff**, **Frank** e
**OCaml 5**, ogni interazione con il mondo esterno (logging, I/O,
non-determinismo, stato mutabile, eccezioni) è modellata come un'*operazione di effetto*
interpretata da un *handler* circostante. Gli handler possono
riprendere la computazione sospesa con un valore, interromperla, eseguirla molte
volte (supportando la ricerca non deterministica) o comporsi con altri
handler per impilare le interpretazioni. Ciò sussume dependency injection,
gestione delle eccezioni, coroutine, generatori, stato transazionale e
programmazione logica in un unico meccanismo elegante.

```koka
// Koka — Logger come effetto algebrico
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // questo potrebbe sospendere!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // l'handler sceglie cosa fare
  }
  greet("world")
}
```

### Perché Verum non fa così {#why-verum-does-not-do-this}

Le operazioni di effetto non sono normali chiamate di funzione. Un'operazione può
in linea di principio catturare la propria continuazione, quindi ogni sito di chiamata deve essere
compilato come se potesse avvenire uno switch di stack. La trasformazione evidence-passing di Koka,
lo stile capability-passing di Effekt e il runtime basato su fibre di OCaml 5
riducono tutti questo costo, ma il prezzo dell'intero apparato degli effetti
viene pagato anche da operazioni che non riprendono mai davvero.

L'osservazione empirica che ha guidato il design di Verum: nel codice reale,
**la stragrande maggioranza delle operazioni «con effetti» è semplice
dependency injection.** «Dammi un `Logger`.» «Dammi un `Database`.»
«Dammi un `Clock`.» Quelle chiamate non vogliono catturare la propria
continuazione. Vogliono un dispatch tramite vtable e un modo per essere simulate (mock) nei
test.

### Il compromesso scelto da Verum {#the-tradeoff-verum-makes}

Il sistema di contesti di Verum risponde a quel caso comune con un meccanismo che ogni
programmatore di sistema conosce già:

| Dimensione            | Effetti algebrici (Koka, Effekt, OCaml 5)    | Contesti Verum (`using [...]`)                     |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **Potenza**           | Gli handler possono fare `resume`, `abort`, multi-shot | Semplice dispatch virtuale; nessuna ripresa |
| **Compilazione**      | Evidence-passing / CPS / switch di stack su fibre | Dispatch tramite vtable su memoria task-local  |
| **Costo per chiamata**| Decine di nanosecondi anche per op banali     | ~5–30 ns dinamico, zero quando monomorfizzato      |
| **Modello di costo**  | Ogni op con effetti può sospendere            | Costo di una chiamata a funzione, indipendente dal numero di op |
| **Testing**           | Sostituisci l'handler                         | Sostituisci il provider (`provide X = mock`)       |
| **Interazione async** | Gli effetti sussumono async                   | Async ortogonale ai contesti, si compongono in modo pulito |
| **Modello mentale**   | Imparare algebra degli handler / monadi libere| «È DI con una sintassi a livello di linguaggio»    |

Per il **5 % dei casi** in cui la reinterpretazione *è* il punto —
ricerca non deterministica, programmazione probabilistica, parser con
backtracking, ricerca di dimostrazioni — Verum offre metaprogrammazione, combinatori
di tattiche e continuazioni esplicite (`async`/`await`,
generatori in stile coroutine). Nessuno di questi impone un costo a runtime su
ogni funzione del programma.

### Cosa significa in pratica {#what-this-means-in-practice}

- **Una chiamata `Logger.info` è un dispatch tramite vtable**, non un punto di sospensione.
- **I provider di contesto si compongono tramite scoping lessicale**, non tramite
  handler impilati.
- **Aggiungere un contesto alla firma di una funzione non ne cambia l'ABI**
  oltre ad aggiungere un requisito di capability; il percorso di codice generato
  ha la stessa forma.
- **DI a tempo di compilazione e a runtime condividono un'unica superficie** — `using [...]`
  per entrambi. I sistemi a effetti non unificano `meta` a tempo di compilazione con la
  DI a runtime in questo modo.

Se provieni da Koka o OCaml 5, l'adattamento mentale è:
**i contesti di Verum fanno meno per scelta progettuale.** Perdi `resume`. Guadagni un
modello di costo che rimane piatto man mano che il programma cresce, la possibilità di passare
uno stack di contesti a uno `spawn` facendolo funzionare senza sforzo, e l'intera
algebra della dependency injection senza alcuna delle cerimonie di framework
che i linguaggi privi di un meccanismo DI nativo devono stratificare sopra.

## Grammatica {#grammar}

Dal [riferimento della grammatica](/it/docs/reference/grammar-ebnf):

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## Esempio svolto — cablare un servizio web {#worked-example-wiring-a-web-service}

Un tipico punto di ingresso di livello superiore collega ogni contesto una sola volta. Questo è
uno schema strutturale, non un programma autonomo: `ConsoleLogger`,
`PrometheusMetrics`, `HttpServer`, `Request`/`Response` e
`ok_response` sono forniti dall'applicazione — `core` distribuisce `PgConfig`,
`PgAdapter`, `LogLevel` e `SystemClock` (tramite
`core.database.sqlite.native.l0_vfs.clock.system_clock()`).

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

La forma `provide` multipla accetta binding separati da virgola e un
blocco OBBLIGATORIO — i binding sono nello scope per il blocco e
nient'altro. Un singolo binding può usare `provide X = v;` per estendersi fino alla
fine dello scope che lo racchiude, oppure `provide X = v { ... }`.

La funzione `handle` dichiara ogni capability di cui ha bisogno nella propria
firma. Chiamare un'operazione di contesto o una funzione che richiede un contesto
senza dichiarare la capability richiesta (o fornirla tramite `provide`)
viene rifiutato con `error<E613>: context 'Database' used but not declared in
function signature`.

L'obbligo si propaga. Chiamare `handle(req)` da una funzione che
non dichiara contesti viene rifiutato:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Neanche dichiarare un contesto *diverso* soddisfa il requisito — il
controllo confronta i nomi, non la semplice presenza di una clausola `using`. Così un
requisito non può andare perduto incapsulando la chiamata in una funzione, che è
ciò che deve significare «nessuno stato nascosto» per avere valore.

I test sostituiscono i provider con un mock:

```verum
@test
async fn test_handler() {
    // Più contesti insieme: binding separati da virgola, UN solo blocco.
    // `in` limita lo scope di un SINGOLO binding e non si concatena.
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="Quali dei quattro sono inclusi e quali scrivi tu"}
`core/` include i contesti runtime standard — `Logger`, `Clock`,
`Database`, `Metrics` e altri cinque in `core/context/standard.vr`,
oltre a `Random` in `core/context/random.vr` (con altri 24 contesti di dominio e
meta nel resto di `core/`) — e uno dei test double
sopra: `NullLogger` (`core/base/log.vr`). Gli altri tre spettano a te,
da definire in base allo schema della tua applicazione:

```verum
// I tre sostituiti dall'esempio sono dichiarati dal test, non da core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Nessun framework di mocking. Nessun container di DI. I contesti sono
interfacce di capability dichiarate (non normali tipi di valore); `provide`
associa un'implementazione concreta a uno scope lessicale e il compilatore
verifica il resto.

Build completa nel [tutorial del servizio HTTP](/it/docs/tutorials/http-service).

## Vedi anche {#see-also}

- **[Stdlib → context](/it/docs/stdlib/context)** — i tipi `Provider`, `Scope`
  e `ContextError`.
- **[Asincronia e concorrenza](/it/docs/language/async-concurrency)** —
  come i contesti fluiscono attraverso i task.
- **[Architettura → ambiente di esecuzione (θ+)](/it/docs/architecture/execution-environment)**
  — come il contesto interagisce con memoria / ripristino / concorrenza.
- **[Architettura → livelli di runtime](/it/docs/architecture/runtime-tiers)**
  — come il runtime implementa la memoria locale al task.
- **[Tutorial del servizio HTTP](/it/docs/tutorials/http-service)** —
  context injection end-to-end e test con mock in un servizio HTTP.
- **[Ricettario → stato condiviso](/it/docs/cookbook/shared-state)** — quando
  un contesto avvolto in un `Mutex` è la forma giusta.
