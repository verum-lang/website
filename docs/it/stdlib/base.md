---
sidebar_position: 1
title: base
description: Il preludio di Verum — Maybe, Result, Iterator, protocolli di operatori, panic, env, celle.
status: partial
status_detail: "Le suite di conformità dell'interprete superano i test nei sottomoduli di core.base (con base/env e base/coercion contrassegnati come complete e i tipi principali come partial in INVENTORY.md); la parità nativa AOT e i casi limite residui di iterator/data/display restano tracciati per singolo sottomodulo."
locale: "it"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/it/docs/stdlib/base"
---

# `core.base` — Tipi e protocolli fondamentali {#core-base-foundational-types-and-protocols}

`core.base` fornisce il vocabolario fondamentale, i protocolli di operatori e capability, il modello di iterazione, le celle con mutabilità interna, i puntatori intelligenti, gli helper per panic e asserzioni, l'accesso all'ambiente, i dati JSON dinamici, i contratti di serializzazione, il logging, il versioning, il pattern matching, i combinatori di retry e gli algoritmi di distanza tra stringhe.

### Scegliere una primitiva di base {#choosing-a-core-primitive}

| Esigenza | Tipo / Sottomodulo | Perché |
|---|---|---|
| Valore opzionale | `Maybe<T>` (`core.prelude`) | Presenza (`Some(v)`) o assenza (`None`) esplicita senza puntatori nulli |
| Errore recuperabile | `Result<T, E>` (`core.prelude`) | Propagazione di errori tipizzati con `?` e `try { ... } recover` |
| Box su heap a singolo proprietario o handle condiviso | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Proprietà deterministica su heap o condivisione con conteggio dei riferimenti |
| Mutabilità interna single-thread | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Mutazione controllata o inizializzazione lazy una tantum |
| Albero dinamico di valori JSON | `Data`, `parse_json`, `to_json` (`core.base.data`) | Parsing, costruzione e navigazione di percorsi JSON senza schema |
| Retry, logging, semver, glob, corrispondenza fuzzy | `core.base.{retry, log, semver, glob, string_distance}` | Utility dell'Anello 2 importate esplicitamente quando servono |

## Avvio rapido {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List e assert sono in core.prelude;
    // i sottomoduli di anelli superiori come core.base.semver si importano esplicitamente.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Struttura multi-anello e `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` si estende su quattro anelli di dipendenza in `core/rings.toml`:

| Anello | Livello | Membri di `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (protocolli di serializzazione privi di dipendenze) |
| **1** | `platform` | `base.env` (argomenti di processo, variabili d'ambiente, interrogazioni sul sistema operativo) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Cosa importa automaticamente core.prelude"}
`core.prelude` (definito inline in `core/mod.vr`) è **curato in modo rigoroso** secondo la Language Inclusion Law — **non** è un glob della directory `core.base.*`. Porta automaticamente nello scope soltanto ciò che la grammatica, il type checker e `@derive(...)` richiedono: `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, i protocolli, gli intervalli e i costruttori fondamentali di `iterator` (non tutti i nomi delle struct degli adattatori), `panic`, `memory`, `cell`, `primitives`, `coercion`, oltre a `Text`, `List`, `Map` e `Set` dai rispettivi moduli di definizione nell'Anello 0. I sottomoduli esterni all'Anello 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) vanno importati esplicitamente nel punto di utilizzo.
:::

### Tabella riassuntiva dei combinatori di `Result` e `Maybe` {#result-maybe-cheat-sheet}

| Operazione | `Maybe<T>` | `Result<T, E>` | Scopo |
|---|---|---|---|
| Trasforma il valore interno | `m.map(f)` | `r.map(f)` | Applica `f` su `Some`/`Ok`, lascia invariato `None`/`Err` |
| Trasforma il valore di errore | — | `r.map_err(f)` | Converte il tipo di errore `E` in `E2` |
| Concatena un passo fallibile | `m.and_then(f)` | `r.and_then(f)` | Flat-map che restituisce un altro `Maybe`/`Result` |
| Ripristina con fallback | `m.or_else(f)` | `r.or_else(f)` | Calcola un `Maybe`/`Result` sostitutivo su `None`/`Err` |
| Estrai con predefinito | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Produce `T` senza andare in panic |
| Collega `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Converte tra valore assente ed errore tipizzato |
| Propagazione con ritorno anticipato | `m?` | `r?` | Propaga `None` o `Err(e)` alla funzione chiamante |
| Ripristino con scope | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Gestisce errori strutturati lungo un blocco |

### Indice dei sottomoduli {#submodule-index}

| File | Anello | Contenuto |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Protocolli di operatori, confronto, formattazione, numerici, atomici e capability (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, adattatori lazy, intervalli e trasduttori (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, helper per puntatori grezzi e allocazione |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Costanti e metodi intrinseci su `Int`, `Float`, `Bool`, `Char`, `Byte` e sulle primitive intere e in virgola mobile con dimensione specifica |
| `coercion.vr` | 0 | Protocolli marcatore di coercizione per l'unificatore (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Argomenti di processo, variabili d'ambiente (`var`, `set_var`, `VarError`), stato di uscita, interrogazioni sulla piattaforma e posizioni standard |
| `data.vr` | 2 | Albero di valori dinamici in stile JSON `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, protocollo di contesto `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Parser e comparatore di precedenza `SemVer` secondo Semantic Versioning 2.0.0 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, corrispondenza di intervalli consapevole delle prerelease |
| `glob.vr` | 2 | Corrispondenza di pattern glob in stile shell (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Analisi corecursiva di produttività e bisimulazione (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(identificatori)* | 2 | I generatori di identificatori univoci (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) risiedono in [`core.id`](/it/docs/stdlib/id). |

## Stato dei moduli {#module-status}

Ogni modulo `core.base.*` riporta uno stato esplicito di conformità che indica
cosa è verificato rispetto a ciò che rimane parziale. Lo stato rappresenta la
tabella di verità sull'intera superficie API pubblica del modulo esercitata
da `core-tests/base/<module>/` sia con `verum test --interp` (interprete VBC
di Livello 0) sia con `verum test --aot` (LLVM AOT di Livello 1). Lo stesso
file sorgente DEVE superare entrambi: una divergenza tra interprete e AOT
costituisce di per sé un fallimento del test (si veda [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)
per il contratto di discovery).

| Stato | Significato |
|---|---|
| **complete** | Tutto ciò che richiede **stable**, più la soglia di copertura stabilita dall'inventario di conformità per il punteggio massimo: leggi algebriche fissate da test basati su proprietà, integrazione cross-stdlib verificata e risultati dell'audit del modulo integrati o instradati. Un modulo **stable** viene promosso a **complete** quando questi requisiti sono soddisfatti: i due termini non sono sinonimi. |
| **stable** | Ogni metodo pubblico è sottoposto a test di conformità con `--interp` e `--aot`. Le leggi algebriche sono fissate da test basati su proprietà esaustivi o su domini ampi. L'integrazione cross-stdlib è verificata. Sicuro per l'uso in produzione. |
| **partial** | Un sottoinsieme dell'API pubblica è testato per la conformità e stabile. Il resto è esercitato in `regression_test.vr` tramite test marcati `@ignore` che fissano i difetti specifici che bloccano la copertura. La superficie API non ignorata è sicura; tutto il resto è documentato per singolo modulo sotto «Open defects». |
| **regression-only** | Il modulo è bloccato da difetti a monte della stdlib o del linguaggio (rimappatura degli ID di funzione, dispatch dei metodi predefiniti guidato dall'archivio, tracciamento delle generazioni CBGR su `&Text` restituito, …). I test dell'API pubblica non passano: esistono solo regressioni `@ignore` per fissare le forme dei bug. Evitare in produzione fino alla promozione. |
| **undocumented** | La documentazione in questo riferimento è autorevole, ma il modulo non è stato instradato attraverso la suite di conformità `core-tests/`. La pagina è uno snapshot best-effort del sorgente; può divergere dal comportamento a runtime. |
| **unverified** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla in questa riga costituisce una misurazione. Distinto da **undocumented**: il modulo È instradato in `core-tests/`, ma non è stato registrato alcun risultato dal controllo di attività che ha iniziato a richiederne uno. |

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — le suite unit, property e integration passano con `--interp`. `Maybe<T>` implementa `Deref`, e un `None` nudo si risolve rispetto al tipo atteso anziché rispetto al primo genitore registrato. |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — le suite unit, property, integration, try-block e try-protocol passano con `--interp`. |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — il dispatcher esegue l'inlining di `Int.cmp`, `Float.cmp` (NaN confronta come Equal), `Bool.cmp` (false &lt; true) e `Text.cmp`. I confronti tramite riferimento — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — seguono lo stesso percorso dei confronti su valori. `f"{x}"` viene instradato attraverso un'implementazione utente `implement Display for T` quando esiste. |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — le suite unit, property, integration e regression passano con `--interp`, coprendo la superficie `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — le suite unit, property, integration e protocol-agnostic passano con `--interp`, coprendo `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` e da `Add` fino a `Shr`. |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — le suite basic, property, integration, protocol-agnostic e regression passano con `--interp`; la suite unit conserva una coda documentata di casi differiti. **I trasduttori funzionano end-to-end:** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` e `.compose2` operano tramite `.transduce(…)`, mentre `.take`, `.drop`, `.drop_while` e `.dedupe` operano tramite `.transduce_stateful(…)`. `Range.reduce_with` funziona direttamente; **limitazione:** `reduce_with` su ricevitori `Iterator` cross-modulo (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) richiede un adattatore intermedio (come `.map`, `.take`, `.rev` o `.filter`). |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` e `LazyCell` passano con `--interp`. Dereferenziare una guardia `RefCell` (`*rc.borrow()`) e una `LazyCell` (`*cell`) restituisce direttamente il valore interno; chiamare metodi sul valore interno tramite una guardia `Ref` / `RefMut` richiede un dereferenziamento esplicito con `*`. |
| `memory.vr`          | **partial** | L'interprete e il backend nativo esercitano la costruzione di `Heap<T>`, i prestiti e la mutazione del payload, i trasferimenti di proprietà raw e la distruzione. [Test sul ciclo di vita di Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Suite di conformità di Memory](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — le suite unit, property, integration e regression passano con `--interp`, coprendo `panic`, `abort`, `exit`, `unreachable`, `todo`, la famiglia `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` e `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — le suite unit, property, integration e regression passano con `--interp`, coprendo gli argomenti di processo (`args`, `arg`, `args_count`), le variabili d'ambiente (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), gli helper per lo stato di uscita e gli accessor alle directory standard (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — le suite unit, property, integration e regression passano con `--interp`, coprendo l'ADT `Data` a sette varianti (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` e l'attraversamento dei percorsi. La risoluzione dei metodi sul valore restituito da catene `.new().set(...).build()` rimane parziale; quando necessario, associare il valore `Data` costruito a una variabile locale tipizzata. |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — le suite unit, property, integration e regression passano con `--interp`, coprendo le factory di `SerdeError`, `SerdeResult<T>` e i protocolli `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. I round-trip del formato wire sono esercitati in `core-tests/encoding/`. |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, l'uguaglianza e la formattazione passano; la formattazione dei payload delle varianti e il dispatch dei formattatori `Display`/`Debug` tramite `f"{...}"` rimangono parziali. |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — le suite unit, property, integration e regression passano con `--interp`, coprendo `LogLevel` (`Trace`..`Error`), i costruttori `level_*()`, `LogRecord`, `LogRecordBuilder` e `NullLogger`. L'accesso diretto ai campi sul valore restituito da una catena `LogRecordBuilder.new()...build()` rimane parziale; associare prima il record costruito a una variabile locale tipizzata. |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — le suite unit, property, integration e regression passano con `--interp`, coprendo `CorecursiveCall`, `ProductivityResult`, `Observation` e `ObservationTrace`. L'accesso diretto a un campo annidato tramite `t.steps[i].payload` richiede di associare prima `t.steps[i]` a una variabile locale tipizzata. |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, le famiglie `wrapping_*` e `saturating_*` e le costanti numeriche (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) passano. Un metodo chiamato su un ricevitore sottoposto a cast, `(n as Byte).count_ones()`, preserva la semantica del tipo di cast. **Limitazioni:** la parità AOT per la conversione dell'endianness resta soggetta alle [limitazioni della conversione di byte](/it/docs/stdlib/intrinsics#byte-conversion-limitations); la propagazione della larghezza attraverso `saturating_add` sugli interi con dimensione specifica e il folding dei cast associati a `let` rimangono parziali. |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — le suite unit, property, integration e regression passano con `--interp`, coprendo `compile`, `compile_with` e `GlobPattern.matches_path` su `*`, `**`, `?`, classi di caratteri (`[abc]`, `[a-z]`, `[!abc]`), sequenze di escape e modalità di sensibilità alle maiuscole/minuscole. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — le suite unit, property e integration passano con `--interp`, coprendo i protocolli marcatore `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` e `BytewiseFfi` e il reticolo di coercizione numerico/wrapper. |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — le suite unit, property, integration, prelude e regression passano con `--interp`, coprendo le riesportazioni del preludio (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), gli alias di tipo (`Byte`, `Bytes`, `TextResult`), le costanti di versione e l'accessibilità di `Eq`/`Ord`/`Clone`. Limitazioni note: `(1..=10).sum()` inclusivo e la semantica di reset di `take(&mut x)` rimangono parziali. |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — le suite unit, property, integration e regression passano con `--interp`, coprendo la distanza di Levenshtein completa e limitata, la similarità di Jaro e Jaro-Winkler e `closest_text` / `closest_n`. L'accesso diretto ai componenti di tupla tramite `List<(Text, Int)>[i].0` richiede prima la destrutturazione tramite una variabile locale tipizzata. |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Precedenza delle versioni](#semver-semantic-versioning-2-0-0) e accesso in sola lettura ai componenti della versione. |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Requisiti di versione](#version-requirements) per la pubblicazione e le espressioni estese. `SemVerConstraint.Comparator` registra quali componenti sono stati omessi. |
| `retry.vr`           | **partial** | [Test di conformità di Retry](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Gli helper di retry restituiscono il primo successo oppure l'errore del tentativo che ha interrotto l'operazione. I tipi di errore possono essere usati senza un'implementazione di `Clone`. |

La tabella di stato riflette la copertura di conformità a runtime, mentre i metadati sorgente di ciascun modulo (`lifecycle: Lifecycle.Definition`) ne registrano il ciclo di vita di dichiarazione nella libreria standard. Consultare la tabella precedente per la copertura attuale dei backend.

## Retry con backoff (`core.base.retry`) {#retry-behavior}

Anello 2 (`data`). Importare esplicitamente con `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // tentativo con indice da 0
}
```

| Variante | Formula del ritardo (millisecondi) |
|---|---|
| `None` / `Immediate` | `0` (nessuna attesa tra i tentativi) |
| `Linear { delay_ms }` | Costante `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Backoff esponenziale `2.0^attempt` con fattore di jitter `0.5`, limitato a `max_ms` |

### `RetryOptions<E>` e combinatori {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

L'argomento `max_attempts` include la prima chiamata e deve essere almeno uno
(asserito all'ingresso). `retry_with_strategy` chiama `should_retry` con un
riferimento all'errore corrente quando è disponibile un altro tentativo. Un
risultato falso restituisce immediatamente tale errore senza sospendere l'esecuzione.
Un risultato vero attende `delay_for_attempt(attempt)` millisecondi (a partire
dall'indice di tentativo `0`) e richiama l'operazione. All'ultimo tentativo
fallito, l'helper restituisce direttamente l'errore di quel tentativo; `E` non
deve implementare `Clone`.

La compilazione nativa di un'operazione di retry può fallire quando il
compilatore perde la convenzione di chiamata del callback durante la
specializzazione.

## Tracce di osservazione {#observation-traces}

`ObservationTrace.prefix(n)` restituisce una traccia di proprietà contenente
fino alle prime `n` osservazioni. Ogni osservazione selezionata ha la propria
etichetta e il proprio testo di payload. La traccia sorgente può essere letta
nuovamente o uscire dallo scope mentre il prefisso rimane in uso. Un prefisso
di lunghezza zero non contiene osservazioni.

## Superficie di dispatch dei metodi {#method-dispatch-surface}

Il flusso di dispatch dei metodi dell'interprete combina diversi meccanismi:
ciascuno contribuisce a una classe di comportamenti su cui fa affidamento il
codice utente. Sapere quale meccanismo interviene per un determinato sito di
chiamata aiuta a circoscrivere la diagnostica a runtime per «method not found».

| Livello | Cosa instrada | Esempio |
|---|---|---|
| **Corpo numerico dichiarato** | Un metodo numerico risolto esattamente con un corpo sorgente mantiene il contratto della propria dichiarazione prima del dispatch per larghezza primitiva. | `USize` e `UInt64` possono dichiarare tipi di ritorno diversi per lo stesso nome di metodo. |
| **Inline di Livello 0** | Metodi primitivi integrati (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) gestiti dall'interprete quando nessun corpo sorgente numerico selezionato ha la precedenza. | `42.cmp(&43) == Less` |
| **Ricerca qualificata sul tipo del ricevitore** | `<TypeName>.<method>` nella tabella delle funzioni; utilizza il TypeId dell'intestazione heap del ricevitore per recuperare il nome del tipo. | `MyError.message(&err)` |
| **Fallback TypeId integrato → nome canonico** | Quando il ricevitore porta un TypeId integrato codificato staticamente (Range/List/Map/Set/Maybe/Result/...) ma non esiste alcun `TypeDescriptor` in `self.types`, il dispatcher mappa il TypeId al nome canonico (`Range` per `TypeId(517)` ecc.) e ritenta la ricerca. | `range.collect()` dove `range` ha il `TypeId` di intervallo |
| **Override del tipo del ricevitore (mancata corrispondenza qualificata)** | Quando la generazione di codice emette `T.method` ma il ricevitore a runtime è in realtà di un altro tipo (deriva di alias o inferenza), il dispatcher ritenta con `<actual>.<bare>`. | `r.is_err()` generato come `Text.is_err` su un ricevitore `Result` |
| **Fallback del metodo predefinito del protocollo** | Attraversa `TypeDescriptor.protocols` del ricevitore; per ogni implementazione, prova il corpo predefinito del protocollo (`<ProtocolName>.<method>`). | `err.message()` su un `MyError` utente con `implement ErrorProtocol` senza ridefinire `message` |
| **Auto-deref del protocollo Deref** | Quando il dispatch del metodo fallisce su un ricevitore su heap, attraversa la catena Deref (profondità limitata a 4) chiamando `deref()` per estrarre i valori interni, quindi ritenta il dispatch per nome qualificato. | `refmut.push(item)` su `RefMut<List<T>>` |
| **Riscrittura `.into()` consapevole del tipo target** | In fase di generazione del codice, `let x: T = expr.into()` viene riscritto in `T.from(expr)` quando `T.from` esiste nella tabella delle funzioni. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Corrispondenza unica per suffisso nudo** | Ultima risorsa quando il nome nudo del metodo è unico nella tabella delle funzioni (una sola funzione che termina con `.<name>`); saltata in caso di ambiguità. | `it.next()` non qualificato che risolve a un unico `*.next` |

La larghezza di memorizzazione di un tipo numerico non seleziona la
dichiarazione del metodo. Ad esempio, `USize.to_be_bytes` dichiara
`List<Byte>`, mentre `UInt64.to_be_bytes` dichiara `[Byte; 8]`. Una
dichiarazione anticipata priva di corpo sorgente mantiene il fallback
integrato esistente. Queste regole di dichiarazione preservano il contratto
di ritorno di ciascuna chiamata selezionata. I controlli LLVM/JIT su sorgente
e bytecode decodificato coprono sia le liste espandibili sia gli array fissi
impacchettati; il supporto AOT ordinario resta soggetto alle
[limitazioni della conversione di byte](/it/docs/stdlib/intrinsics#byte-conversion-limitations).

La tabella riassume i meccanismi di dispatch; il loro ordine dipende inoltre
dal ricevitore e dalla chiamata selezionata dal compilatore. I valori
predefiniti dei protocolli e l'inoltro tramite Deref gestiscono le chiamate
non risolte. Una diagnostica «method not found» può indicare che un modulo
richiesto non è stato caricato, che manca un'implementazione di protocollo
oppure che il nome della chiamata diverge dalla dichiarazione archiviata.

---

## `Maybe<T>` — valore opzionale {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

L'equivalente in Verum di `Option`. Usato ovunque un valore possa essere assente.

### Costruzione {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // oppure "42".try_to_int()
```

### Ispezione {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // richiede T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Estrazione {#unwrapping}

```verum
m.unwrap()                 // va in panic se None
m.expect("must exist")     // va in panic con messaggio
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // richiede T: Default
```

Se un `Maybe<&T>` contiene un riferimento, `expect` restituisce tale riferimento.
La sua durata proviene dal valore memorizzato; `expect` marca il parametro
del messaggio come `@noescape msg: &Text`, per cui un messaggio di errore
locale di tipo `Text` può uscire dallo scope prima che il chiamante utilizzi
il riferimento restituito.

### Trasformazione {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | bind monadico (`flat_map` è fornito come alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. Qualsiasi livello assente produce `None`. |

### Combinazione {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // esclusivo: Some/None oppure None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Interoperabilità con Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutazione {#mutating}

```verum
m.take()                       // -> Maybe<T>, lascia *self = None
m.replace(value)               // -> Maybe<T>, imposta *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Un riferimento memorizzato conserva il proprio referente originale attraverso `take()`. Se si reinserisce una risorsa affine nello slot, la distruzione di `Maybe` esegue il distruttore di quella risorsa una sola volta.

### Iterazione {#iteration}

```verum
for x in m.iter() { ... }       // 0 o 1 elemento
for x in m.iter_mut() { ... }
```

### Helper a livello di modulo {#module-level-helpers}

`collect_maybe` consuma un `ConsumingIterator<Item = Maybe<T>>`. Restituisce
`None` al primo elemento assente. Un cursore vuoto produce `Some` con una lista
vuota. `flatten_maybe_iter` consuma lo stesso tipo di cursore fino
all'esaurimento, salta gli elementi assenti e preserva l'ordine dei valori
presenti. Passare `items.into_iter()` per trasferire una lista a uno dei due
helper.

`flatten_maybe(&items)` prende in prestito una `List<Maybe<T>>` e clona ogni
elemento presente nella lista di uscita. Richiede `T: Clone`.

### Operatore `?` {#operator}

Al di fuori di un `try` locale, `?` propaga `None` dalla funzione o chiusura
più vicina che restituisce `Maybe`:

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // restituisce None in anticipo
    Maybe.Some(text.slice(0, space))
}
```

### Trappola — mascheramento accidentale {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` scarta l'informazione che il valore fosse assente.
Quando l'assenza potrebbe indicare un bug, preferire `expect` (con un
messaggio preciso) affinché il panic mantenga valore diagnostico.

---

## `Result<T, E>` — valore fallibile {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Il tipo canonico per gli errori. Per convenzione `E` è un tipo somma di errore
dedicato (`type ParseError is …`) oppure, per codice rapido, `Text`.

### Costruzione {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Ispezione {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Conversione {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Estrazione {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug; va in panic su Err |
| `r.unwrap_err()` | T: Debug; va in panic su Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text`; non lega i prestiti restituiti a `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`; non lega i prestiti restituiti a `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Trasformazione {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap su Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap su Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Entrambi i livelli di un `Result` annidato devono usare lo stesso tipo di errore per chiamare `flatten()`. Un errore proveniente da uno qualsiasi dei due livelli viene propagato invariato.

### Prestito e ispezione {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // passaggio trasparente con effetto collaterale su Ok
r.inspect_err(|e| log(e))  // passaggio trasparente con effetto collaterale su Err
```

### Iterazione {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elementi su Err, 1 su Ok
for v in r.iter_mut() { ... }
```

### `Error` (tipo generico leggero) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implementa `Debug + Display + Describable + Eq + Clone`. Utile prima di
introdurre una gerarchia di errori tipizzata. Sostituirlo con un tipo somma di errore
dedicato (`type MyError is | NotFound | Timeout(Duration)`) una volta
stabilizzate le modalità di guasto.

### Operatore `?` {#operator-1}

In una funzione o chiusura che restituisce `Result<_, E>`, `?` estrae un `Ok`
oppure, al di fuori di un `try` locale, restituisce l'errore in anticipo. Un
operando con tipo di errore `F` richiede `E: From<F>` quando è necessaria la
conversione; l'errore restituito è `E.from(error)`. I suggerimenti di tipo sui
campi dei record e su altre espressioni non modificano il tipo di ritorno del
callable che li racchiude.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Trappola — `unwrap` nelle librerie {#pitfall-unwrap-in-libraries}

`unwrap` va bene nei test e nei prototipi. Nel codice di libreria, preferire
`?` lasciando decidere al chiamante. `expect("invariant: …")` è accettabile
quando si può spiegare perché il panic è l'unica risposta sensata.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Il risultato di `cmp`. Primitive per l'ordinamento totale.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // catena lessicografica
o.then_with(|| compute())   // catena lazy
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // analizza da -1/0/1
```

Idioma di confronto lessicografico:

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` e `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Il protocollo alla base di `?`. Raramente lo si scrive direttamente, ma
alimenta i tipi personalizzati con ritorno anticipato:

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` separa un risultato di successo da un residuo di fallimento.
Per il ritorno anticipato, il tipo di ritorno della funzione o chiusura più
vicina che lo racchiude deve fornire la conversione `FromResidual`
corrispondente. Implementare `Try` per un operando da solo non fornisce tale
conversione.

La libreria standard dichiara queste conversioni di fallimento in
[`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr)
e [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr):

| Operando | Tipo di ritorno del callable | Fallimento propagato | Vincolo richiesto |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`; l'errore viene scartato | — |

Un `try` nello stesso callable fornisce un confine locale di ripristino. Le
chiusure annidate mantengono i propri tipi di ritorno e i propri gestori; non
ereditano l'ambito di ripristino del callable che le racchiude. Si veda
[callable annidati e ripristino](/it/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) è il tipo bottom; può essere convertito tramite coercizione
in qualsiasi tipo. Viene restituito da `panic`, `exit`, cicli infiniti, ecc.

---

## Protocolli di operatori {#operator-protocols}

Implementare questi protocolli fa sì che il proprio tipo funzioni con la
sintassi corrispondente. Da `protocols.vr`:

| Protocollo | Sintassi | Metodi |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (marcatore) | estende `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (ordinabile) | `cmp(&self, other: &Self) -> Ordering`; `min`, `max`, `clamp` |
| `Hash` | hashing | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | copia implicita | estende `Clone`; solo marcatore |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | uscita dallo scope | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | aritmetica | analogo |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bit a bit | analogo |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | assegnamento composto in-place |
| `Length` | `len(x)`, `is_empty(x)` | protocollo lunghezza contenitore + helper UFCS |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-deref | `deref(&self) -> &Self.Target` |
| `DerefMut` | auto-deref mutabile | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | varianti fallibili | con tipo associato `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | prestito chiave di hash | `borrow(&self) -> &B` |

Un assegnamento come `target = source.clone()` verifica se il valore
precedente possa essere scartato. Per conservare la proprietà di quel valore,
chiamare `core.base.memory.replace(&mut target, replacement)` e utilizzarne il
risultato; le chiamate dirette `@intrinsic("replace", slot, replacement)`
applicano gli stessi controlli verificati di provenienza della scrittura nello
slot, slot mutabile esclusivo, tipizzazione della sostituzione, prestito di
chiamata, consumo affine e origine del vecchio payload. Per un buffer `Text`
esistente, `target.clone_from(&source)` riutilizza la sua allocazione quando
la capacità è sufficiente.

La clonazione di un `TypeId` preserva l'intero identificatore a 64 bit.
Soddisfa inoltre il vincolo `Clone` sugli elementi di `List<TypeId>`.
Le tuple di arietà 2, 3 e 4 — `(A, B)`, `(A, B, C)` e `(A, B, C, D)` —
implementano `PartialEq`, `Eq` e `Clone` ogniqualvolta tutti i tipi dei
componenti li implementano.

### Protocolli numerici {#numeric-protocols}

| Protocollo | Genitori | Significato |
|---|---|---|
| `Zero` | — | Identità additiva: `zero()` e `is_zero()` |
| `One` | — | Identità moltiplicativa: `one()` e `is_one()` |
| `Numeric` | `Copy + Sized` | Aritmetica intera e in virgola mobile primitiva |
| `SignedNumeric` | `Numeric` | Aritmetica con segno |
| `Integer` | `Numeric` | Aritmetica intera, inclusi gli interi a 128 bit |
| `SignedInteger` | `Integer` | Aritmetica intera con segno |
| `Atomic` | `Copy + Sized` | Rappresentazioni ammesse dalle operazioni atomiche |

`Integer` non implica `Atomic`. Le operazioni aritmetiche e bit a bit atomiche
generiche richiedono entrambi i vincoli, `T: Atomic + Integer`. Il supporto del
target rimane separato: utilizzare `target_has_atomic<T>()` per il target di
esecuzione selezionato.

### Protocolli di capability {#capability-protocols}

| Protocollo | Significato |
|---|---|
| `Sized` | Capability esplicita a layout fisso |
| `Send` | Sicuro da spostare tra thread |
| `Sync` | Sicuro per condividere `&Self` tra thread |
| `Unpin` | Non vincolato strutturalmente in memoria (pinned) |
| `Any` | Identità di tipo a runtime tramite `type_id(&self) -> TypeId` |

`Send` e `Sync` sono derivati automaticamente; è possibile escluderli con
`!Send` / `!Sync` nei vincoli generici (`fn f<T: Send + !Sync>(x: T)`).

Le implementazioni di `Sized` sono dichiarate insieme ai tipi primitivi. Un
record non acquisisce questo protocollo per il solo fatto che i suoi campi
abbiano dimensioni note.

### Protocolli di errore {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implementazioni fornite dalla stdlib {#implementations-the-stdlib-provides}

| Protocollo | Per |
|---|---|
| `Numeric` | ogni intero primitivo + ogni `Float*` |
| `Integer` | ogni intero primitivo |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | interi primitivi a 8, 16, 32 e 64 bit, i relativi alias e `Bool`; esclude gli interi a 128 bit |
| `Hasher` | `DefaultHasher` (basato su FxHash, nucleo `wrapping_mul`) |

Un `Hasher` personalizzato implementa `write_byte` per aggiornare il proprio
stato e `finish` per leggere l'hash. Il metodo predefinito `write` elabora una
slice di byte in ordine. Il metodo predefinito `write_int` inserisce tutti gli
otto byte in ordine little-endian. Un'implementazione massiva può
specializzare `write` preservando il risultato di chiamate successive a
`write_byte`.

### La tripla Display + Debug + Eq — contratto dei tipi di errore {#the-display-debug-eq-triple-error-type-contract}

Ogni tipo pubblico della stdlib il cui nome termina con `Error` (e ogni tipo
macchina a stati / stato / esito i cui valori attraversano i confini dei
moduli) implementa **tutti e tre** i protocolli `Display`, `Debug` ed `Eq`.
Il contratto è applicato su circa 280 tipi di errore della stdlib che coprono
async, base, collections, compress, database/{common,sqlite,mysql,postgres},
encoding, intrinsics, io, mem, mesh/{k8s,xds}, meta,
net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}, runtime,
security, sys/{common,linux,darwin,windows,signal}, text, time.

Perché tutti e tre:

  * **`Display`** — messaggio rivolto all'utente instradato attraverso
    `print(...)`, `panic(...)`, renderizzatori di errori, righe di log, corpi
    di errore dei protocolli di rete. Messaggio in minuscolo / sentence-case;
    nessun nome di simbolo interno. Es. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — payload di log strutturato instradato attraverso
    `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, serializzatori di
    snapshot, dump compatibili con gdb. Rappresentazione in forma simbolica
    che effettua il round-trip verso il costruttore sorgente letterale. Es.
    `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — disciplina dei pattern-test: `assert_eq(err, ExpectedKind)`
    nei test, `if err == NetworkError.Timeout { … }` nella logica di retry,
    `Set<MyError>` nei flussi di deduplicazione.

Ricetta in base alla forma del tipo di errore (i quattro pattern canonici):

```verum
// Pattern 1 — Tutte varianti unit. Un helper tag-int evita la
// confusione path-type che colpisce il match a coppie sui tipi
// con singola variante.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Pattern 2 — Varianti unit e con payload miste. Match-pair diretto
// con ridenominazione dei campi sui bracci con payload; fall-through tra varianti diverse.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Pattern 3 — Tipo unit con singola variante. Eq banale; evita
// deliberatamente la forma `(SoleVariant, SoleVariant) => true` che il
// type checker legge come ricerca path-type per il nome nudo della variante.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Pattern 4 — Errore in forma record con più campi. Confronta
// ogni campo; uguaglianza strutturale.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Quando **non** aggiungere `Eq`:

  * L'errore avvolge un oggetto di protocollo (`Heap<dyn Error>`,
    `List<Heap<dyn Error>>`). Il protocollo `Error` intenzionalmente non estende
    `Eq`: confrontare due oggetti di protocollo tramite il testo di `.message()`
    sarebbe un'evasione mascherata da uguaglianza strutturale. Rimandare `Eq`
    con un commento esplicativo inline.

  * L'errore trasporta un payload di tipo `Span` (o qualsiasi altro tipo la
    cui implementazione di `Eq` è instabile o dipendente dalla posizione) e il
    confronto strutturale degli span farebbe emergere falsi negativi tra
    diverse analisi sintattiche. Confrontare solo i campi significativi e
    documentare l'omissione.

---

## `Iterator` e adattatori {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... oltre 60 metodi predefiniti
}
```

### Metodi di consumo (terminali) {#consuming-methods-terminal}

Il metodo predefinito `collect<C>()` consuma il cursore e chiama
l'implementazione `C.from_iter` selezionata. Una deque preserva l'ordine in
cui il cursore produce i propri elementi. Ad esempio, raccogliere 12, 40 e 21
in `Deque<Int>` produce tali valori in quell'ordine. Una collezione di
riferimenti può sopravvivere al proprio cursore quando i referenti originali
restano in vita. Una factory che conserva un elemento non può restituire un
riferimento a un campo del cursore consumato. Una factory che ignora il
cursore può restituire la propria collezione vuota.

`last()` consuma il proprio cursore. Un cursore vuoto restituisce `Maybe.None`.
Per una lista come `[8, 13]`, `list.iter().last()` restituisce un riferimento
all'elemento finale, 13. La lista deve rimanere in vita finché quel riferimento
è in uso. Un cursore personalizzato può analogamente restituire un riferimento
ricevuto dal chiamante. Un riferimento nella memoria di proprietà del cursore
consumato non può sopravvivere alla chiamata. Una funzione generica può
inoltrare questa operazione attraverso un confine di modulo. Il chiamante deve
mantenere in vita la memoria che ha fornito l'elemento finale.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

Il metodo predefinito `fold(initial, step)` restituisce `initial` per un
cursore vuoto. Per ciascun elemento chiama `step` con l'accumulatore corrente
e l'elemento, quindi passa il valore restituito alla chiamata successiva. Una
fold può quindi restituire un riferimento proveniente dall'accumulatore
iniziale, da un elemento o dai valori catturati dal callback. La memoria che
fornisce tale riferimento deve restare in vita finché il risultato è in uso.

Per un cursore di tipo `OneItem` che produce un riferimento fornito dal
chiamante, questa fold seleziona l'elemento finale.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

Il metodo predefinito `reduce(step)` chiama `next()` una volta. Se il cursore
è vuoto, il risultato è `Maybe.None`. Altrimenti passa il primo elemento e
`step` al `fold` del cursore e restituisce `Maybe.Some` del risultato. Un
cursore che implementa il proprio `fold` controlla come vengono combinati gli
elementi rimanenti.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

Il metodo predefinito `try_fold(initial, step)` restituisce
`Result.Ok(initial)` per un cursore vuoto. Un passo riuscito fornisce
l'accumulatore successivo. Al primo `Result.Err`, il metodo restituisce
immediatamente tale errore, senza richiedere un altro elemento. Un errore può
portare un riferimento da un elemento quando il suo referente sopravvive al
risultato restituito.

Il metodo predefinito `partition(predicate)` crea due accumulatori con
`Default.default()`. Il primo accumulatore riceve gli elementi che soddisfano
il predicato. Il secondo riceve gli elementi rimanenti. Ogni elemento accettato
viene aggiunto con `extend_one`.

Il metodo predefinito `unzip()` avvia due accumulatori con
`Default.default()`. Per ogni coppia chiama `extend_one` sull'accumulatore
sinistro con il primo valore e sull'accumulatore destro con il secondo.
Entrambi gli accumulatori ricevono i rispettivi elementi nell'ordine del
cursore.

La funzione libera `unzip(cursor)` restituisce due liste. Interroga
direttamente il cursore e sposta ciascun componente nella relativa lista
nell'ordine di ingresso. Una chiamata a `cursor.unzip()` utilizza
l'implementazione selezionata per quel cursore. Per un cursore proprietario su
liste di coppie come `(Int, &Int)`, la prima lista contiene gli interi e la
seconda contiene i riferimenti originali. I loro referenti devono restare in
vita mentre tali riferimenti sono utilizzati.

Il metodo predefinito `try_collect()` chiama `extend_one` per ogni elemento
`Result.Ok` e restituisce l'accumulatore in `Result.Ok` quando il cursore è
esaurito. La raccolta si arresta al primo errore. Il suo valore viene restituito
in `Result.Err`.

Il metodo predefinito `sum()` parte da `Self.Item.zero()` e somma ogni elemento
in ordine. Il metodo predefinito `product()` parte da `Self.Item.one()` e
moltiplica ogni elemento in ordine. Un cursore vuoto restituisce la
corrispondente identità. Entrambi i metodi chiamano direttamente `next()`, anche
sui cursori che ridefiniscono `fold`.

I metodi predefiniti `sum_by(map)` e `product_by(map)` chiamano `map` una
volta con un riferimento condiviso a ciascun elemento, nell'ordine del cursore.
Partono dall'identità additiva o moltiplicativa del tipo di risultato. Per un
cursore che produce 4, 3, 2, 1, il mapper seguente produce una somma di 14 e
un prodotto di 120. Un cursore di interi vuoto produce rispettivamente 0 e 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Un mapper può inoltrare un riferimento già memorizzato nell'elemento quando il
suo referente sopravvive al risultato. Un riferimento a un campo proprio di un
elemento temporaneo non può sfuggire alla chiamata. Un record accumulatore
personalizzato che trasporta un riferimento condiviso può sollevare un errore
di distruzione tipizzato nell'interprete durante `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> qualsiasi C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (cortocircuita su false)
.any(|x| pred(x))        // -> Bool (cortocircuita su true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Il predicato passato a `try_find` prende in prestito ogni elemento una sola
volta, nell'ordine di ingresso. Un risultato vero restituisce
`Result.Ok(Maybe.Some(item))`. Quando il cursore è esaurito, il risultato è
`Result.Ok(Maybe.None)`. Il primo errore arresta la ricerca. Un errore può
portare un riferimento già memorizzato nell'elemento finché il suo bersaglio
resta in vita. Il compilatore rifiuta un errore che prende in prestito un
campo inline dell'elemento temporaneo, anche se il chiamante legge
immediatamente l'errore.

I metodi di estremo a risultato singolo restituiscono il primo elemento con il
valore o la chiave vincente. Un cursore vuoto restituisce `Maybe.None`. Un
singoletto restituisce il proprio elemento senza chiamare il comparatore o la
funzione chiave. Con ogni elemento successivo, `min_by` e `max_by` passano per
primo il candidato e per secondo il vincitore corrente. I metodi con chiave
calcolano la chiave di ciascuno di questi due elementi per il confronto.

Ad esempio, si considerino cinque record con chiavi 2, 1, 4, 1, 4, in
quest'ordine. Con tali chiavi nell'ordinamento ordinario, `min()` restituisce
il secondo record e `max()` restituisce il terzo. Un comparatore che ordina le
chiavi dal più grande al più piccolo inverte questi risultati. Il comparatore
viene eseguito quattro volte su questi cinque record.

Un cursore può produrre un record contenente un riferimento a dati esterni. Un
metodo di estremo può restituire quel record quando il referente sopravvive al
risultato. Il type checker rifiuta la restituzione di un elemento che prende in
prestito un campo del cursore consumato stesso.

`List<Int>.iter()` produce `&Int`, quindi una funzione chiave per questo
cursore riceve `&&Int`. Dereferenziare due volte per confrontare gli interi.
Sulla lista seguente, `low` vale 1 e `high` vale 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Un comparatore per lo stesso cursore riceve due argomenti `&&Int`. Ad esempio,
`l.iter().min_by(|a, b| (*(*a)).cmp(*b))` confronta gli interi sottostanti e
restituisce un riferimento dentro `l`. La lista deve sopravvivere a quel
riferimento.

Su un iteratore a doppia estremità, `items.rev().fold(initial, combine)`
chiama `items.rfold(initial, combine)`. Nella direzione opposta,
`items.rev().rfold(initial, combine)` chiama `items.fold(initial, combine)`.
L'iteratore inverso passa il valore iniziale e il callback al metodo
selezionato. Per un iteratore sulle cifre 1, 2, 3 con le fold predefinite, il
ripiegamento dell'iteratore inverso con valore iniziale 0 e callback
`|acc, digit| acc * 10 + digit` produce 321.

I metodi predefiniti `is_sorted()`, `is_sorted_by(compare)` e
`is_sorted_by_key(key)` si fermano alla prima coppia fuori ordine. Un iteratore
vuoto è ordinato. Il comparatore riceve per primo l'elemento precedente. La
funzione chiave viene eseguita su entrambi gli elementi di ogni coppia
adiacente, quindi per l'ingresso `1, 3, 2` vede `1, 3, 3, 2`. Il metodo
predefinito `is_partitioned(predicate)` si ferma al primo elemento che soddisfa
il predicato dopo un elemento che non lo soddisfa.

Il metodo predefinito `min_max_by_key(f)` confronta le chiavi memorizzate in
cache tramite il loro metodo `Ord.cmp`. Chiavi uguali mantengono il primo
elemento nell'ordine di ingresso. Per un cursore non vuoto chiama `f` due
volte sul primo elemento e una volta su ciascun elemento successivo. Un cursore
vuoto non effettua chiamate a `f`. Qualsiasi riferimento in una chiave in cache
deve rimanere valido mentre il cursore avanza. Per un record con i campi
`score: &Int` e `serial: Int`, una chiave contenente `reading.score` mantiene
il riferimento originale. La ricerca rifiuta una chiave contenente
`&reading.serial` perché potrebbe conservare tale chiave dopo che l'elemento è
stato distrutto.

Il metodo predefinito `min_max()` trova entrambi gli estremi in un unico
attraversamento. Per gli interi 7, 2, 6, 9, 1, 4 restituisce
`Maybe.Some((1, 9))`. Un cursore contenente solo 7 restituisce
`Maybe.Some((7, 7))`, e un cursore vuoto restituisce `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Metodi adattatori (lazy — restituiscono nuovi iteratori) {#adapter-methods-lazy-return-new-iterators}

La costruzione di un ciclo chiama `clone()` sul cursore e memorizza il
cursore originale insieme alla copia. Un cursore può copiare un riferimento a
dati esterni. Se il suo `clone` prende l'indirizzo di un campo inline del
cursore originale, il compilatore rifiuta la costruzione. Il passo generico di
riavvio fallisce il controllo stretto dei tipi quando sostituisce il cursore
attivo.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — gli elementi esterni implementano IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — produce (Int, Item)
.peekable()                   // PeekableIter — aggiunge .peek()
.dedup()                      // DedupIter — rimuove uguali consecutivi
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — passaggio trasparente con effetto collaterale
.fuse()                       // FuseIter — None rimane None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — gruppi non sovrapposti fino a n elementi
.windows(n)                   // WindowsIter — finestra scorrevole
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — produce (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — si ferma su None
.by_ref()                     // ByRef — itera senza consumare
```

`take_while` scarta il primo elemento che non soddisfa il predicato e termina
lì. Termina anche se la sua sorgente restituisce `Maybe.None`. `skip_while`
produce il primo elemento che non soddisfa il predicato e tutti quelli
successivi. Una fine temporanea durante lo scarto lascia attivo il predicato.

`successors(first, f)` produce gli elementi a partire da `first`. Ad ogni
passo, chiama `f` una volta con un riferimento condiviso all'elemento corrente,
salva il successore e restituisce l'elemento corrente per valore. Un seme
vuoto non produce elementi. Interrogazioni successive di un cursore esaurito
non chiamano il callback. Distruggere un cursore parzialmente consumato
distrugge il suo elemento in sospeso. Un successore può portare un riferimento
già memorizzato nel suo predecessore finché il bersaglio è in vita.

`dedup()` produce il primo elemento di ogni sequenza di elementi consecutivi
uguali. Salva un clone per il confronto e distrugge ogni elemento saltato. Una
volta prodotto un elemento, il limite inferiore di dimensione è zero perché
ogni elemento rimanente potrebbe essere uguale a quello salvato.

`pairwise()` interroga la propria sorgente una volta alla costruzione. Ogni
coppia contiene l'elemento precedente salvato e l'elemento successivo dalla
sorgente. Il cursore salva un clone di quell'elemento successivo per la coppia
seguente. Sorgenti vuote o con un solo elemento non producono coppie.

`map_while(f)` termina al primo risultato vuoto della sorgente o del callback.
Interrogazioni successive restano vuote e non chiamano mai più né la sorgente
né il callback.

Quando `chain` raggiunge la fine del suo primo cursore procedendo in avanti,
distrugge quel cursore e prosegue con il secondo. Dal fondo interroga prima il
secondo cursore. `fuse` distrugge il proprio cursore interno alla prima
interrogazione vuota da una delle due estremità. Interrogazioni successive
restano vuote.

`peekable().peek()` prende in prestito l'elemento successivo e `peek_mut()`
consente al chiamante di modificarlo. Sbirciate ripetute riutilizzano lo stesso
elemento. La chiamata successiva a `next()` preleva l'elemento memorizzato in
cache con il suo valore corrente. Anche un'interrogazione vuota viene salvata
in cache. Dopo che `next()` ha restituito quel risultato vuoto,
un'interrogazione successiva riprende il cursore sottostante. Distruggere
l'adattatore distrugge qualsiasi elemento ancora nella sua cache.

`chunks(n)` sposta elementi consecutivi in liste di al massimo `n` elementi.
Restituisce una sola volta il gruppo parziale finale. Dopo che la sorgente ha
restituito `Maybe.None` per la prima volta, il cursore resta esaurito. La
dimensione deve essere positiva.

Usare `windows(n)` per leggere gruppi sovrapposti di `n` elementi da un cursore
il cui tipo di elemento implementa `Clone`. Ogni finestra completa clona i
propri elementi in una nuova lista. Dopo la prima finestra, ogni nuovo elemento
della sorgente fa avanzare la finestra di una posizione. Una sorgente più
corta della finestra produce `Maybe.None`.

`zip_longest(other)` interroga i due cursori in modo indipendente. Quando un
lato termina, il suo posto in ogni coppia successiva è `Maybe.None`. Il cursore
combinato termina quando entrambi i lati sono terminati.

`step_by(n)` produce il primo elemento e distrugge gli elementi che salta tra
una produzione e l'altra. `inspect(f)` presta ciascun elemento prodotto al
callback una volta, nell'ordine in cui il chiamante lo legge. Il chiamante
riceve lo stesso elemento dopo il ritorno del callback.

`cloned()` chiama `Clone.clone` dell'elemento una volta per ogni riferimento
prodotto da una delle due estremità. Un'interrogazione vuota evita la
clonazione. `cycle()` salva un clone del proprio cursore iniziale. Quando il
cursore corrente termina, lo distrugge e interroga una volta un nuovo clone. Se
tale interrogazione è vuota, la chiamata restituisce `Maybe.None`.

`enumerate().next_back()` legge la lunghezza esatta del cursore interno prima
di interrogarne la coda, anche su un cursore vuoto. Le letture all'indietro
mantengono gli stessi indici a base zero delle letture in avanti.

`scan(state, f)` chiama `f` quando il cursore interno produce un elemento. Il
callback può modificare lo stato memorizzato e restituire `Maybe.None`.
Un'interrogazione successiva prosegue dallo stato aggiornato.

`filter(predicate)` verifica gli elementi finché non ne trova uno da produrre.
Il predicato riceve un riferimento condiviso a ciascun elemento visitato. Su un
cursore a doppia estremità, `next_back()` verifica gli elementi in ordine
inverso.

Quando il cursore interno è a doppia estremità e ha dimensione esatta,
`take(n).next_back()` produce l'ultimo elemento rimanente nei primi `n`
elementi. Distrugge eventuali elementi oltre quel prefisso prima di
restituire. Se `skip(n)` incontra `Maybe.None` mentre salta, quell'interrogazione
conta ai fini di `n`. Una chiamata successiva continua con il conteggio di
salti rimanente.

`flat_map(f)` legge in ordine ciascun cursore restituito da `f`. Il callback
viene eseguito una volta per ogni elemento esterno raggiunto. Legge l'elemento
esterno successivo dopo che il cursore interno corrente restituisce
`Maybe.None` per la prima volta. Quando il cursore esterno è fused, anche il
cursore risultante è fused.

`flatten()` chiama `into_iter()` su ciascun elemento esterno e produce in
ordine gli elementi interni. Il primo `Maybe.None` da un cursore interno
termina quel cursore. Un cursore esterno fused rende fused il cursore
appiattito anche quando i suoi cursori interni possono riprendere dopo
`Maybe.None`.

Il cursore restituito da `intersperse(separator)` clona il proprio separatore
memorizzato una volta tra ogni coppia di elementi successivi.
`intersperse_with(make_separator)` chiama la factory fornita nelle stesse
posizioni. Ingressi vuoti o con un solo elemento non usano alcun separatore.
Entrambi gli adattatori leggono l'elemento successivo prima di produrre un
separatore e conservano tale elemento per la chiamata seguente.

`interleave` legge dal primo cursore, poi dal secondo, alternando finché
entrambi producono elementi. Quando un cursore è esaurito, l'altro fornisce
gli elementi rimanenti. Due cursori fused con lo stesso tipo di elemento
producono un cursore fused. Ad esempio, intercalare `1, 2, 3` con `7` produce
`1, 7, 2, 3`.

### Catene idiomatiche {#idiomatic-chains}

```verum
// somma dei quadrati dei numeri dispari in 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// primo numero primo > 1000
let p = count_from(1001).find(|n| is_prime(n));

// deduplica una lista ordinata e unisce con virgole
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produce una Map<Int, List<Text>> raggruppata per lunghezza
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Trasduttori (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

I trasduttori compongono trasformazioni di sequenze indipendentemente dalla sorgente o dall'accumulatore sottostante, eseguendo in un unico passaggio con funzioni di passo polimorfe di rango 2 (`fn<R>(...)`). Tutti e quattro i tipi — più i costruttori `Continue` e `Reduced` — sono riesportati da `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Metodi: unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* trasformazione di passo polimorfa di rango 2 */ };
public type StatefulTransducer<A, B, S> is { /* stato iniziale + trasformazione con stato di rango 2 */ };
```

#### Factory per trasduttori senza stato e con stato (modulo `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Factory | Tipo risultato | Comportamento |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Avvolge una trasformazione di passo di rango 2 personalizzata. |
| `Transducer.identity()` | `Transducer<A, A>` | Lascia passare tutti gli elementi invariati. |
| `Transducer.map(f)` | `Transducer<A, B>` | Applica `f: fn(A) -> B` a ciascun elemento. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Mantiene gli elementi per cui `pred(&item)` è `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Trasforma con `f: fn(A) -> Maybe<B>` e scarta `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Lascia passare gli elementi finché `pred(&item)` vale, poi segnala `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Invoca `f(&item)` senza alterare il flusso. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Compone `first: Transducer<A, B>` seguito da `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Esegue il fold da sinistra a destra di una `List<Transducer<A, A>>`. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Produce al massimo `n` elementi poi si arresta in anticipo. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Salta i primi `n` elementi. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Salta gli elementi iniziali che soddisfano `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Scarta i duplicati consecutivi (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Abbina ciascun elemento al proprio indice in base zero. |

I trasduttori con stato personalizzati possono essere costruiti con `StatefulTransducer.new(initial, transform)` e spacchettati con `into_parts()`. I trasduttori si eseguono tramite `Iterator`:

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (cortocircuita su `ReduceResult.Reduced`; si noti che i ricevitori `Iterator` cross-modulo richiedono attualmente un adattatore intermedio prima di chiamare `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Trappola — riutilizzo di un iteratore consumato {#pitfall-re-using-a-consumed-iterator}

Gli iteratori sono monouso a meno che non implementino `Clone`. Usare
`.by_ref()` quando si vuole consumare solo una parte di un iteratore e
continuare a iterare in seguito.

### Costruttori di iteratori e adattatore inverso {#iterator-constructors-and-reverse-adapter}

`core.base` riesporta costruttori di iteratori standalone e tipi da
`core.base.iterator`: `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` e
l'adattatore inverso bidirezionale `Rev`.

---

## Celle (mutabilità interna) {#cells-interior-mutability}

### `Cell<T>` — basata su copia, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // richiede T: Clone
c.replace(100);      // restituisce il vecchio valore
c.take();            // restituisce il valore, lascia Default (T: Default)
c.update(|v| v + 1); // applica la funzione in-place
```

### `RefCell<T>` — controllo dei prestiti a runtime, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // va in panic se è attivo qualsiasi prestito
    w.push(1);
}
{
    let r = rc.borrow();           // va in panic se è attivo un prestito mutabile
    print(f"{r.len()}");
}

// Varianti senza panic:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — scrittura singola {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — calcolo lazy {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // calcola alla prima chiamata, mette in cache
```

### Implementazioni dei protocolli {#protocol-implementations}

| Tipo | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutabilità interna) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutabilità interna) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | sì | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` e `RefCell` **omettono intenzionalmente `Hash`**: la mutabilità interna
permetterebbe al valore contenuto (e quindi all'hash) di cambiare tra
l'inserimento e la ricerca in una `Map<Cell<T>, V>`, violando l'invariante
della mappa. `OnceCell<T>` è a scrittura singola: una volta che `set()` ha
successo, sia `Eq` sia `Hash` vedono lo stesso valore per sempre, quindi
l'invariante Hash–Eq regge e `Map<OnceCell<T>, V>` è valida.

`Display` per `Cell` / `OnceCell` delega in modo trasparente al `Display` del
valore interno; il wrapper è invisibile nella visualizzazione rivolta
all'utente. `Display` per `RefCell` fa lo stesso quando non è attivo alcun
prestito mutabile e ricade altrimenti sul valore sentinella `<borrowed>`
(perché concedere un prestito condiviso per `fmt` in concorrenza con un
prestito mutabile violerebbe il controllo dinamico dei prestiti; stampare la
sentinella è preferibile ad andare in panic all'interno dei meccanismi di
formattazione).

Per gli equivalenti thread-safe, si veda [`core.sync`](/it/docs/stdlib/sync)
(`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Tipo | Semantica |
|---|---|
| `Heap<T>` | allocazione su heap univoca; tracciata da CBGR |
| `Shared<T>` | con conteggio dei riferimenti atomico; `Send + Sync` se `T: Send + Sync` |
| `Weak<T>` | riferimento non proprietario a un `Shared<T>` (interrompe i cicli) |
| `Cow<T>` | clone-on-write — `&T` in prestito finché non si chiama `.to_mut()` |
| `Pin<T>` | avvolge un valore e vi fornisce accesso condiviso |
| `ManuallyDrop<T>` | avvolge `T` per impedirne la distruzione automatica |
| `MaybeUninit<T>` | avvolge memoria potenzialmente non inizializzata; inizializzazione sicura |

### `Heap<T>` {#heap}

Un `Heap<T>` possiede una singola allocazione. Passare il proprietario per
valore ne trasferisce la proprietà. Per prendere in prestito il payload,
`as_ref()` e `as_mut()` confrontano la generazione e l'epoca memorizzate sul
proprietario con l'intestazione dell'allocazione. Una mancata corrispondenza
solleva un panic.

**Costruzione**

```verum
Heap.new(value: T) -> Heap<T>                          // va in panic su OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // pattern di bit 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // senza panic
```

`Heap.new_default()` e l'implementazione di `Default` per `Heap<T>` allocano
il valore restituito da `T.default()`. Un record può fornire i propri valori
iniziali dei campi tramite la propria implementazione di `Default`.

**Dereferenziamento (verificato da CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // deref implicito tramite protocollo Deref — stesso controllo CBGR
```

**Estrazione o trasferimento del payload**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` sposta il valore all'esterno e rilascia l'allocazione.
`into_raw()` mantiene viva l'allocazione e ne trasferisce la responsabilità
al chiamante. Per riappropriarsene, chiamare `Heap.from_raw(p)` una sola
volta all'interno di un blocco `unsafe` con il puntatore restituito da
`into_raw()`. `leak()` consuma il proprietario e restituisce un riferimento
mutabile. L'allocazione rimane in vita dopo che il proprietario esce dallo
scope.

**Introspezione CBGR**

Utilizzare i seguenti metodi per ispezionare un proprietario e la relativa
intestazione dell'allocazione.

```verum
h.generation()         -> UInt32     // valore in cache dalla costruzione
h.epoch()              -> UInt16     // valore in cache dalla costruzione
h.is_valid()           -> Bool       // sia gen sia epoch concordano con l'intestazione
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // rilegge l'intestazione atomicamente (Acquire)
h.current_epoch()      -> UInt16     // rilegge l'epoca dall'intestazione
h.header_epoch()       -> UInt32     // alias di current_epoch (forma UInt32)
h.capabilities()       -> UInt16     // bit di capability dell'intestazione
h.header_size()        -> Int        // dimensione in byte dell'intestazione CBGR (32)
```

`generation()` ed `epoch()` leggono i valori memorizzati sul proprietario.
`header_generation()` e `current_epoch()` leggono i valori corrispondenti
dall'intestazione dell'allocazione con ordinamento acquire.

**Implementazioni dei protocolli**

| Protocollo | Vincolo | Comportamento |
|---|---|---|
| `Deref` / `DerefMut` | sempre | `*h` chiama `as_ref` / `as_mut` (verificato da CBGR) |
| `Drop` | sempre | Percorso rapido verso la distruzione del payload e `cbgr_dealloc` quando nessun dominio hazard è attivo; altrimenti delega a `core.mem.hazard.retire_cbgr_with_drop`, revocando immediatamente la generazione e differendo la distruzione del payload e la deallocazione finché una `HazardGuard` / `ThinRefGuard<T>` blocca il blocco. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — allocazione indipendente |
| `Debug` | `T: Debug` | avvolge come `Heap(<inner>)` |
| `Display` | `T: Display` | trasparente — delega a `T.fmt`, wrapper invisibile |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` e `Weak<T>` {#shared-and-weak}

```verum
// `new` è l'unica funzione associata qui; il resto sono METODI.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Una copia per valore di un handle debole e un `clone()` esplicito aggiungono
ciascuno un osservatore debole. Memorizzare l'handle in un record assegna a
quel record un proprio osservatore. Dopo la distruzione dell'ultimo
proprietario forte, gli osservatori esistenti possono comunque essere copiati e
le loro chiamate a `upgrade()` restituiscono `Maybe.None`.

`Weak<T>` implementa **`Eq`** e **`Hash`** basati sull'identità: due
`Weak<T>` risultano uguali se e solo se sono stati prodotti dalla stessa
allocazione `Shared<T>` (con `pointer + generation + epoch` corrispondenti).
Questa è l'unica uguaglianza corretta per gli handle deboli: confrontare i
valori interni richiederebbe un'operazione upgrade-then-deref, ma l'upgrade può
fallire a metà confronto se un altro thread distrugge l'ultimo `Shared`,
violando la transitività. L'uguaglianza per identità consente il funzionamento
di `Map<Weak<T>, V>` (cache per interrompere cicli, registri di osservatori con
chiavi deboli). `Debug` su `Weak<T>` produce `Weak { gen: N, epoch: M, alive }`
oppure `… dropped }` per i dump post-mortem senza esporre puntatori grezzi.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clona se Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) possiede il proprio payload in un'allocazione `Heap<T>` a un indirizzo stabile attraverso gli spostamenti del wrapper. L'accesso condiviso tramite `get_ref()` / `as_ref()` mantiene il payload in posizione per qualsiasi `T`.

`pin.set(value)` richiede `T: Unpin`. Memorizza la sostituzione e restituisce
il valore precedente. Il chiamante assume la proprietà di tale valore e deve
consumarlo quando `T` è lineare. La chiamata a `pin.into_inner()` estrae il
payload (richiedendo anch'essa `T: Unpin`).

### Helper per puntatori grezzi e memoria {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // mem leak
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // scambia valori in place
copy(dst, src, count)                          // copia sicura su sovrapposizione
copy_nonoverlapping(dst, src, count)           // copia senza sovrapposizione
memcmp(a, b, count)                            // confronto grezzo di byte
slice_from_raw_parts(ptr, len)                 // &[T] unsafe
slice_from_raw_parts_mut(ptr, len)             // &mut [T] unsafe
try_alloc(layout)  try_alloc_zeroed(layout)    // allocazione fallibile
try_realloc(ptr, old_layout, new_size)
```

### Implementazioni dei protocolli — Display è trasparente, Debug è avvolto {#protocol-implementations-display-is-transparent-debug-is-wrapped}

I tipi di puntatori intelligenti in `core.base.memory` seguono un'asimmetria
deliberata tra **Display** e **Debug**:

| Tipo | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — wrapper invisibile | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — wrapper invisibile | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — invisibile | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Motivazione**:

  * `Display` serve per la **visualizzazione rivolta all'utente** —
    `print(x)`, `f"…{x}…"`, corpi di errore dei protocolli di rete, righe di
    log. I puntatori in stile box sono concettualmente invisibili a questo
    livello: `print(Heap.new(42))` deve produrre `42`, non `Heap(42)`.

  * `Debug` serve per il **payload dei log strutturati** —
    `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, dump in stile
    gdb, serializzatori di snapshot. Qui il wrapper È informazione: sapere
    `Heap("hello")` rispetto a `"hello"` grezzo distingue ciò che è allocato
    su heap da un valore su stack durante l'analisi degli incidenti.

Questa separazione si allinea con il più ampio
[contratto della tripla Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract)
precedente: ogni tipo puntatore pubblico della stdlib fornisce
`Display + Debug + Eq + Hash + Clone + Default + Ord` (subordinato ai vincoli
del tipo interno).

Per le primitive complete di memoria si veda [`mem`](/it/docs/stdlib/mem).

---

## `panic` e asserzioni {#panic-and-assertions}

### Generare panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immediato; senza unwinding
exit(code) -> !
```

### Asserzioni {#assertions}

Asserzioni principali — sempre attive, vanno in panic in caso di fallimento:

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Asserzioni estese (aggiunte per i test di qualità di riferimento — si veda
**[Strumenti → Testing](/it/docs/tooling/testing)**):

```verum
// Confronto di Float con tolleranza — usare QUESTO al posto di assert_eq
// su qualsiasi valore di tipo Float; l'uguaglianza IEEE-754 diretta non è quasi
// mai ciò che si desidera dopo operazioni aritmetiche.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Controllo su intervallo inclusivo: fallisce se v < lo oppure v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Controllo di ordinamento crescente su &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Controllo di appartenenza. Scansione lineare O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Si attende che la chiusura vada in panic. Ha successo se e solo se ciò avviene;
// fallisce l'asserzione se la chiusura termina normalmente. Implementato tramite
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Varianti solo per debug — rimosse nelle build release:

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Marcatori {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Catturare i panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Usare `catch_unwind_async` quando il callback esegue `await`. Un ritorno
normale produce `Result.Ok(value)`. Un panic che svolge lo stack attraverso
tale callback produce lo stesso messaggio e la stessa posizione sorgente
dell'operazione sincrona.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Helper a tempo di compilazione {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Con l'unwinding abilitato, `catch_unwind` restituisce `Result.Err(PanicInfo)`
quando il callback va in panic. Per un panic sollevato da `panic_at`,
`info.location()` restituisce il file, la riga e la colonna registrati in
`Maybe.Some`. Per `panic(message)`, restituisce `Maybe.None`. `resume_unwind`
preserva il messaggio e la posizione originali.

La funzione non sicura [`core.sys.init.set_panic_handler`](./sys.md#initialization)
installa un callback che viene eseguito una volta quando inizia un panic.
Riceve il messaggio, il file, la riga e la colonna tramite
`&SysInitPanicInfo`. Il compilatore deve poter dimostrare che sia la chiamata
sia la pulizia di eventuali valori catturati terminano senza sospendere. Il
gestore predefinito scrive i dettagli del panic sullo standard error.

### `dbg` — stampa e passaggio trasparente {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — ambiente del processo {#env-process-environment}

### Argomenti CLI {#cli-arguments}

`args()` restituisce il nome del programma seguito dai relativi argomenti come
`List<Text>`. Nell'interprete, l'indice zero è il percorso di ingresso. In un
eseguibile nativo è il nome del programma fornito dal sistema operativo.
Argomenti vuoti e valori letterali `--` passati al programma occupano ciascuno
una posizione.

`args_count()` restituisce il numero di voci. `arg(i)` legge una voce come
`Maybe<Text>` e restituisce `Maybe.None` per un indice al di fuori della
lista. `args_os()` restituisce un iteratore `Args` sulle stesse voci come testo. Al confine del sistema
operativo, l'UTF-8 malformato viene decodificato con il carattere di
sostituzione standard.

### Variabili d'ambiente {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iteratore su (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` è `NotPresent | NotUnicode(List<Byte>)`.

`vars()` acquisisce uno snapshot dell'ambiente del processo. Ciascuna coppia
contiene il nome e il relativo valore, compreso un valore vuoto o eventuali
caratteri `=` all'interno del valore. Le modifiche apportate dopo la chiamata
sono visibili a un nuovo iteratore.

### Posizioni standard {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME o USERPROFILE
user() -> Maybe<Text>           // USER o USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL o COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP oppure /tmp
```

### Informazioni sulla piattaforma {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" o "windows"
```

### Uscita {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Utilità per i percorsi {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // suddivide una stringa in stile PATH
```

---

## `Data` — valore dinamico tipizzato {#data-dynamic-typed-value}

Quando lo schema è effettivamente sconosciuto (ad esempio nella lettura di
configurazioni JSON arbitrarie), `Data` è il valore dinamico in stile JSON:

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Costruzione e parsing {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Predicati di tipo e accessor {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Accesso a oggetti e array {#object-and-array-access}

Un oggetto utilizza una chiave `Text` e un array utilizza un indice `Int`. Le
parentesi quadre selezionano il valore `Data` memorizzato, quindi espressioni
come `root["items"][0]` possono seguire valori annidati. Una chiave mancante,
un indice fuori intervallo o il tipo errato di contenitore provocano un panic.

Su macOS, il codice nativo può interrompersi con abort durante la costruzione
di un oggetto `Data` contenente un array e un secondo campo, prima della prima
ricerca. L'interprete riesce a costruire e indicizzare lo stesso oggetto.

| Operazione | Risultato |
|---|---|
| `value.get(key)`, `value.at(index)` | Un riferimento condiviso in `Maybe.Some` quando lo slot esiste. |
| `value.get_mut(key)`, `value.at_mut(index)` | Un riferimento mutabile in `Maybe.Some`. Scrivere attraverso di esso aggiorna il contenitore. |
| `value.keys()`, `value.values()` | Una lista opzionale delle chiavi o dei valori di un oggetto. |

Le ricerche opzionali restituiscono `Maybe.None` per una chiave mancante, un
indice negativo o fuori intervallo, oppure un diverso tipo di contenitore. Uno
slot contenente `Data.Null` produce comunque `Maybe.Some`.

### Fusione e output testuale {#merging-and-text-output}

`value.merge(&other)` e `value.deep_merge(&other)` combinano valori.
`value.to_json()` produce JSON e `value.to_json_pretty()` aggiunge
l'indentazione. Le chiavi degli oggetti e i valori testuali vengono racchiusi
tra virgolette e sottoposti a escape. `value.to_string()` restituisce i
caratteri originali di un valore testuale e utilizza la forma JSON compatta
per le altre varianti.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Per gli schemi tipizzati, preferire tipi record dedicati con
`@derive(Serialize, Deserialize)` — si veda
[`serde.vr`](#serialisation-serialize-deserialize) di seguito.

---

## Serializzazione — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Il formato è fornito da un'implementazione dei protocolli duali
`Serializer` / `Deserializer` (uno per formato: JSON, TOML, YAML, …). La
maggior parte dei tipi utente usa semplicemente
`@derive(Serialize, Deserialize)` lasciando che un driver di formato in
[`core.encoding`](/it/docs/stdlib/encoding) o
[`core.configuration`](/it/docs/stdlib/configuration) gestisca la serializzazione.

Builder di supporto:

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Un driver di formato prende in prestito il proprio serializzatore attivo quando inizia un record. |
| `RecordSerializer.serialize_field(name, &value)` | Scrive il nome del campo, poi chiede al valore di serializzarsi nello stesso formato. |
| `RecordSerializer.end()` | Consuma il writer e restituisce l'output di `serialize_none()` del formato. |

Un errore sul nome interrompe la scrittura del campo prima che il formato
riceva il valore. Un errore sul valore viene restituito al chiamante dopo che
il nome è stato scritto. Un formato che memorizza solo contatori scalari può
concludere lo stesso writer con `end()` dopo la scrittura riuscita di un campo
o dopo aver gestito un errore di campo. Se il formato mantiene un riferimento a
un valore di campo, tale valore deve vivere finché il formato lo utilizza.

`SerdeError` è l'errore comune: i costruttori includono
`unexpected_type(expected, found)`, `missing_field(name)`,
`unknown_field(name)`.

---

## `error` — backtrace e catene {#error-backtraces-and-chains}

Un `StackFrame` espone nome della funzione, nome del file, riga e colonna.
Leggere i frame di un `Backtrace` tramite `frames()` in ordine dal più interno
al più esterno.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Metodo | Risultato |
|---|---|
| `Backtrace.capture()` | Cattura lo stack di chiamate VBC corrente nell'interprete. Il codice nativo restituisce una traccia vuota. |
| `Backtrace.from_frames(frames)` | Conserva i frame forniti nell'ordine dato. |
| `bt.frames()` | Prende in prestito la lista di frame. |
| `bt.is_empty()`, `bt.len()` | Riportano se la lista è vuota e quanti frame contiene. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Formattazione delle catene {#chain-rendering}

`format_error_chain(&error)` restituisce la prima descrizione seguita da una
riga che inizia con `caused by: ` per ciascuna sorgente.
`ErrorChain.new(&error)` implementa sia `Iterator` sia `IntoIterator` e produce
le stesse descrizioni in ordine, quindi puoi consumarlo direttamente in un ciclo
`for cause in ErrorChain.new(&error)` oppure farlo avanzare manualmente con
`next()`. Una volta che l'iteratore restituisce `Maybe.None`, le chiamate
successive continuano a restituire `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protocollo di logging strutturato {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaco */ };
```

### Costruttori di livello (funzioni libere) {#level-constructors-free-functions}

Per i siti di importazione `mount` che preferiscono lo stile a funzioni libere
rispetto a `LogLevel.Trace`:

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` stesso implementa `Eq`, `Ord`, `Clone`, `Copy`, `Hash`,
`Display`, `Debug`, `Default` (il valore predefinito è `Info`); `severity()`
→ `0..4` e `name()` → `"TRACE".."ERROR"` sono gli accessor principali.

### Costruzione di `LogRecord` {#logrecord-construction}

*Metodi builder concatenabili (ciascuno restituisce un nuovo record):*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | canonico a 3 argomenti |
| `LogRecord.simple(level, message)` | scorciatoia, fields = [] |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — builder imperativo {#logrecordbuilder-imperative-builder}

Per i punti in cui un record viene assemblato lungo diversi percorsi del
flusso di controllo (ad es. aggiungendo campi in modo condizionale prima di
finalizzare):

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Valori predefiniti: `Info` / messaggio vuoto / nessun campo / nessuna posizione
sorgente.

### Logging con un provider {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` ed `error` inoltrano il proprio livello e
messaggio al logger nello scope corrente. Dichiarare `using [Logger]` sulle
funzioni che usano queste operazioni e fornire un backend tramite `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` scarta i messaggi. Per fornire un backend applicativo,
implementare `Logger.log` e `Logger.is_enabled` sul relativo tipo. Un
`provide Logger` annidato seleziona il backend interno per quel blocco e
ripristina il backend esterno al termine del blocco.
[Provider di contesto](./context.md)

---

## `coinductive` — analisi di produttività e bisimulazione {#coinductive-productivity-bisimulation-analysis}

Usare `corec_call` per registrare una chiamata ricorsiva e la relativa
profondità di guardia. `check_productivity` segnala i nomi delle chiamate non
protette da guardia. Per il comportamento osservato, costruire una traccia da
osservazioni etichettate con `trace`.

`bisimilar_up_to(left, right, depth)` confronta etichette e payload in ordine.
`Distinct.divergence_at` è l'indice a base zero della prima osservazione
differente, inclusa un'osservazione presente su un solo lato.
`Bisimilar.observed_depth` conta quante osservazioni concordano entro il limite
richiesto. Un limite pari a zero non ispeziona nessuna delle due tracce.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Protocolli marcatore di coercizione (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Anello 0 (`primitive`, riesportato da `core.prelude`). `core.base.coercion` sostituisce gli elenchi codificati di nomi di tipi nel type checker con protocolli marcatore vuoti ai quali i tipi aderiscono tramite blocchi `implement`.

| Protocollo | Regola di coercizione dell'unificatore | Implementatori tipici |
|---|---|---|
| `IntCoercible` | Coercizione bidirezionale `Self ↔ Int` in contesti aritmetici, di confronto e di indicizzazione (la conversione a runtime dipende ancora da `Cast` / `From<Int>`). | Handle FFI, `FileDesc`, `Duration`, bitflag |
| `TensorLike` | Coercizione bidirezionale `Float ↔ Tensor<Float>` nelle espressioni matematiche. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Solo marcatore dichiarativo** — non letto dall'unificatore; documenta il supporto all'indicizzazione `[i: Int]` per i lettori. | `List<T>`, slice, `Range` |
| `RangeLike` | Accetta valori di intervallo laddove è attesa una forma di intervallo di slice `(Maybe<USize>, Maybe<USize>)`. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Coercizione bidirezionale `[Byte]` ↔ record FFI impacchettato attraverso confini OS/ABI. | `Sockaddr`, `SockaddrIn`, record `sockaddr` di piattaforma |
| `SizedNumeric` | Coercizione incrociata tra tipi numerici con dimensione specifica e wrapper scalari; **distinto da `Numeric`** (non richiede metodi aritmetici). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Ammette letterali di array a dimensione fissa `[T; N]` laddove è atteso un contenitore ordinato a singolo parametro `C<T>`. | `List<T>` (**non** implementare per insiemi o mappe non ordinati) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Metodi primitivi (`primitives.vr`) {#primitive-methods-primitives-vr}

Metodi intrinseci sui tipi numerici, booleani e di carattere integrati (`core/base/primitives.vr`).
Selezione dei punti salienti — consultare il sorgente per la matrice completa degli interi con dimensione specifica (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`).

Per i ricevitori interi con segno e senza segno, `x.min(y)` e `x.max(y)`
selezionano l'operando minore o maggiore secondo l'ordinamento intero del
ricevitore. Con `lo <= hi`, `x.clamp(lo, hi)` restituisce `lo` al di sotto
dell'intervallo, `hi` al di sopra e `x` al suo interno. Tutti e tre i metodi
preservano l'intera larghezza dell'intero, inclusi `Int128` e `UInt128`.

Il metodo numerico `value.format_width(width, fill)` produce il testo
decimale predefinito e aggiunge riempimento a sinistra. Il segno conta ai
fini della larghezza. Ad esempio, una larghezza di quattro con `.` come
carattere di riempimento produce `..-7` per `-7`. Una larghezza minore o uguale
alla lunghezza del numero conserva tutte le cifre.

I metodi numerici `to_ne_bytes` e `from_ne_bytes` utilizzano l'ordine dei byte
del target di compilazione. Ogni valore occupa la propria intera larghezza di
memorizzazione. Ad esempio, `Int` produce una `List<Byte>` di otto elementi e
`UInt128` produce una `List<Byte>` di 16 elementi. Queste liste sono possedute
in modo indipendente e sono mutabili. `Int32`, `UInt32` e i tipi in virgola
mobile usano array di byte di dimensione fissa. `ISize` e `USize` usano una
`List<Byte>` la cui lunghezza corrisponde alla larghezza del puntatore del
target in byte. Una lista passata a `from_ne_bytes` deve contenere esattamente
il numero di byte richiesto dal tipo del ricevitore.

### `Int` (64 bit con segno) {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Usare `n.unsigned_abs()` quando il valore assoluto deve essere rappresentabile
per ogni `Int`. Il risultato `UInt64` rappresenta il valore assoluto di
`Int.MIN` esattamente come `9223372036854775808_u64`. Per analizzare testo in base 10, usare `text.parse_int()` (in `core.text`) oppure `FromStr`.

### `Float` (64 bit IEEE 754) {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

Per analizzare testo decimale in `Float`, usare `text.parse_float()` (in `core.text`) oppure `FromStr`.

`Float32` usa la precisione IEEE 754 binary32. Un cast da `Float`, un
letterale `_f32` e un letterale assegnato a un binding `Float32` arrotondano
tutti a tale precisione. Ad esempio, `16777217.0 as Float32` riesteso torna a
`16777216.0`. `Float32.to_bits()` restituisce un `UInt32`. La codifica di
`1.0_f32` è `0x3f800000`, e `1e-40` è subnormale in binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 oppure 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` implementa `Display`, `Debug` e `ToString` (producendo `"true"` / `"false"`). Per analizzare un booleano da testo, chiamare `text.parse_bool()` (in `core.text`).

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Ulteriori funzioni di classificazione Unicode (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, helper ASCII e `CharPattern`) si trovano in [`core.text`](/it/docs/stdlib/text#char).

### `Byte` (alias per `UInt8`) {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

Poiché `Byte` è un alias di tipo per `UInt8`, sono disponibili anche tutte le costanti di `UInt8` (`MIN = 0`, `MAX = 255`, `BITS = 8`) e i relativi metodi numerici e bit a bit (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, ecc.). Convertire da `Int` mediante cast esplicito (`n as Byte`) oppure `TryFrom` verificato.

---

## Versioning, pattern matching e distanza tra stringhe {#ids-and-versioning}

:::info{title="Gli identificatori univoci risiedono in core.id"}
I generatori di identificatori UUID (RFC 9562 v4/v7), ULID, NanoID e Snowflake appartengono ad Anello 2 [`core.id`](/it/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` espone campi pubblici (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) insieme ai metodi di accesso
`major()`, `minor()`, `patch()` (che restituiscono `UInt64`) e `prerelease_identifiers()`
(che restituisce `&List<Text>`, vuota per una release). `SemVer.parse` legge una
stringa di versione completa. `SemVer` implementa `Display` (inclusi i metadati di build),
`Debug` (`SemVer(...)`), `Eq`, `Ord`, `Clone` e `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` ordina le versioni per major, minor e quindi patch. A parità di numeri,
una prerelease precede la release. Confrontare gli identificatori di
prerelease in ordine, con gli identificatori numerici prima di quelli
alfanumerici. A parità di prefisso comune, viene prima la lista più corta. I
metadati di build non influenzano la precedenza.

`compare_prerelease` confronta solo la parte di prerelease con una
`&List<Text>` già analizzata e restituisce `Ordering` senza validare gli
identificatori. Gli identificatori di prerelease numerici possono superare
`UInt64`.

### Requisiti di versione {#version-requirements}

Per le [dipendenze pubblicate](/it/docs/reference/verum-toml#version-requirements),
usare `core.base.semver_constraint.parse_cargo`. `parse_extended` e il suo
alias `parse` consentono inoltre alternative `||` e spazi o tabulazioni tra
confronti. Ogni alternativa ammette fino a 32 confronti. Gli intervalli con
trattino e le parentesi non sono supportati.

Entrambi i parser restituiscono
`Result<SemVerConstraint, SemVerConstraintError>`. I componenti numerici della
versione devono rientrare in `UInt64`. Gli zeri iniziali non sono validi in
questi componenti né negli identificatori di prerelease numerici. I suffissi
di prerelease e di build richiedono una versione completa `major.minor.patch`.

`matches_default` accetta una prerelease solo se un'alternativa corrispondente
menziona esplicitamente una prerelease con gli stessi major, minor e patch.
`matches_allow_prerelease` rimuove questa condizione ma verifica comunque i
confronti. I metadati di build non hanno alcun effetto sulla corrispondenza.

### `glob` — corrispondenza di pattern in stile shell {#glob-shell-style-pattern-matching}

Anello 2 (`data`). Importare tramite `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * non attraversa /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Funzione / Tipo | Firma / Varianti |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (sensibile a maiuscole/minuscole) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (compilazione + verifica immediata; restituisce `false` su pattern non valido) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Forma | Corrispondenza |
| ---- | ------- |
| `*` | sequenza di caratteri diversi dal separatore |
| `**` | qualsiasi numero di segmenti di percorso |
| `?` | singolo carattere diverso dal separatore |
| `[abc]` / `[a-z]` / `[!abc]` | classe / intervallo / negata (`^` è anch'esso accettato) |
| `\c` | carattere letterale `c` |

`**` segue `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — la convenzione standard di `.gitignore` e dei manifest dei workspace. La corrispondenza viene eseguita iterativamente su una singola riga booleana con complessità temporale nel caso peggiore `O(|pattern| * |path|)` e senza backtracking ricorsivo.

### `string_distance` — Levenshtein e Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Anello 2 (`data`). Distanza di editing a livello di byte e helper di similarità per suggerimenti di errori di battitura, ricerca fuzzy e collegamento di record. Importare tramite `mount core.base.string_distance;`.

| Funzione | Firma | Note |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Distanza di editing esatta (inserimento/eliminazione/sostituzione); tempo `O(m * n)`, spazio `O(min(m, n))` tramite riga scorrevole. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Interrompe in anticipo con `Maybe.None` non appena ogni cella di una riga supera `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Similarità di Jaro in `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro con incremento per prefisso comune fino a 4 byte (`0.1 * prefix * (1 - jaro)`) quando la similarità di base è almeno `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Restituisce `(best_index, distance)` entro `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Wrapper di comodo su `Text` per `levenshtein`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Wrapper di comodo su `Text` per `jaro`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Wrapper di comodo su `Text` per `jaro_winkler`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Restituisce un clone del candidato più vicino entro `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Le prime `n` coppie `(candidate, distance)` ordinate in senso crescente per distanza (a parità di distanza vale l'ordine di ingresso). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Alias di risultato alla radice e costanti di versione {#root-result-aliases-and-version-constants}

`core.base` esporta anche gli alias di risultato di comodità `TextResult<T>`
(`Result<T, Text>`) e `StdResult<T>` (`Result<T, Error>`), oltre alle
costanti di versione della libreria standard `VERSION` (`&Text`), `VERSION_MAJOR` /
`MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` e `VERSION_PATCH` /
`PATCH_VERSION`.

---

## Vedi anche {#see-also}

- **[collections](/it/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/it/docs/stdlib/text)** — `Text` (stringa UTF-8), `Char`, formattatore, regex, letterali etichettati.
- **[mem](/it/docs/stdlib/mem)** — allocatore CBGR e l'implementazione sottostante a `Heap` / `Shared`.
- **[sync](/it/docs/stdlib/sync)** — equivalenti thread-safe di `Cell`, operazioni atomiche, `Mutex`, `RwLock`.
- **[Linguaggio → pattern](/it/docs/language/patterns)** — sintassi dei pattern usata con `Maybe` / `Result`.
- **[Linguaggio → gestione degli errori](/it/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
