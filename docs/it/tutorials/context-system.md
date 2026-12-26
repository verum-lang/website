---
sidebar_position: 9
title: Sistema di contesti (DI)
description: Rifattorizzare una funzione caotica piena di variabili globali in codice pulito, testabile e guidato dai contesti.
locale: "it"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/it/docs/tutorials/context-system"
---

# Tutorial: Sistema di contesti {#tutorial-context-system}

Il sistema di contesti di Verum sostituisce lo stato globale implicito, le variabili
thread-local e i framework di dependency injection con un meccanismo **tipizzato,
esplicito e verificato a tempo di compilazione**.

Questo tutorial parte da una funzione scritta nello stile "variabili globali implicite"
e la rifattorizza passo dopo passo. Alla fine avrai una funzione pulita le cui
dipendenze compaiono tutte nella firma — e test che non richiedono alcun framework
di mocking.

**Tempo: 30 minuti.**

**Prerequisiti:** [Hello, World](/it/docs/getting-started/hello-world).

## Il punto di partenza — un caos familiare {#the-starting-point-a-familiar-mess}

```verum
// CODICE ERRATO — solo illustrativo

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // variabili globali implicite:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Problemi:

- **`static mut`** — stato implicito, nascosto dalla firma, ostile ai test.
- **`unsafe`** per accedervi — il compilatore non ha idea di cosa stia succedendo.
- **`.unwrap()`** — se le variabili globali non sono inizializzate, la funzione va in
  panic a runtime.
- **I test richiedono un ripristino globale** — ogni test rischia di sovrascrivere lo stato.

Sistemiamolo.

## Passo 1 — Definire i tipi di dominio e le dipendenze {#step-1-define-the-domain-types-and-dependencies}

Inizia con i record di dominio e gli errori condivisi in tutta l'applicazione:

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

Ora dichiara `Logger` e `Database` come protocolli di contesto in modo che l'applicazione
possa fornire un'implementazione concreta per ciascuno (la forma equivalente
`context type Logger is protocol { ... };` ha semantica identica). Nota che
`core.context.standard` fornisce contesti `Logger` e `Database` generici;
qui definiamo protocolli di contesto specifici per il dominio adattati ai record `Order`.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Ciascuna dichiarazione assegna a un'implementazione il suo contratto di metodi e fornisce
ai chiamanti un nome da richiedere con `using`. In corrispondenza di `provide`, il compilatore
verifica che il valore fornito implementi il protocollo selezionato.

## Passo 2 — Dichiarare le dipendenze nella firma {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Niente variabili globali. Niente `unsafe`. Niente `.unwrap()`. La firma della funzione
ora racconta tutta la verità su ciò di cui la funzione ha bisogno.

## Passo 3 — Implementare i contesti {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` è sincrono e restituisce un
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Accedi al `Mutex` interno
tramite `Shared.get()`.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Due implementazioni concrete — una che scrive i log su console, una che
memorizza gli ordini in memoria. Con la stessa facilità puoi implementare
`Logger` per un logger su file, un gestore syslog o un sink che scarta l'output.

## Passo 4 — Fornire i contesti al punto di ingresso {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

Il costrutto multi-contesto `provide A = x, B = y { ... }` accetta associazioni separate
da virgola e un blocco obbligatorio. Per un singolo contesto puoi scrivere
`provide Logger = logger;` (attivo fino alla fine del blocco che lo racchiude),
`provide Logger = logger { ... }` oppure `provide Logger = logger in { ... }`. All'interno
dello scope, qualsiasi funzione che dichiari `using [Context]` risolve il valore fornito.

## Passo 5 — Test, senza framework di mocking {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

Nessun `when(x).thenReturn(y)`. Nessun `@MockBean`. Nessuna gerarchia di ereditarietà
per le fixture di test. Solo valori ordinari e `provide`.

## Passo 6 — Avanzato: contesti negativi per prove di purezza {#step-6-advanced-negative-contexts-for-purity-proofs}

Le funzioni possono **dichiarare quali contesti dichiarati rifiutano** di utilizzare con `!`:

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

Se `sum` chiama una qualsiasi funzione la cui clausola `using` include `IO`, il
compilatore la rifiuta. Ogni nome escluso deve riferirsi a un contesto dichiarato nello
scope (un nome non dichiarato viene rifiutato con `error<E605>: undefined context`), quindi
un errore di battitura non può mai sembrare silenziosamente una garanzia. Nota che `IO`
qui sopra è un contesto dichiarato dall'applicazione — le proprietà computazionali inferite
dal compilatore (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) sono tracciate separatamente
e non compaiono mai in `using`.

## Passo 7 — Avanzato: contesti condizionali {#step-7-advanced-conditional-contexts}

Funzionalità opzionali tramite flag a tempo di compilazione:

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

Compilando senza `--features cache` il requisito `Cache` scompare;
compilando con `--features cache`, i chiamanti devono fornire una `Cache`.

## Passo 8 — Scegliere le identità dei contesti {#step-8-choose-context-identities}

Supponi che un ordine debba essere scritto su un database primario e su una replica in una
sola operazione. Assegna a ciascun ruolo la propria dichiarazione di contesto e richiedile
entrambe nella firma dell'operazione. Chi fornisce i contesti può collegare ciascun ruolo a
un database diverso.

Usa un alias come `Database as db` (o `db: Database`) per scegliere il nome locale
di una dipendenza. Due alias della stessa dichiarazione condividono un unico slot a runtime.

## Cosa hai imparato {#what-you-learned}

- Come **estrarre lo stato implicito** in contesti tipizzati.
- Come `using [...]` renda le dipendenze parte della firma.
- Come `provide` inietti implementazioni concrete.
- Come il sistema di contesti renda **i test lineari** — basta fornire
  valori diversi.
- Come i contesti negativi (`!IO`) escludano contesti specifici a tempo di compilazione.
- Come i contesti condizionali (`X if cfg.flag`) offrano DI basata su feature flag.
- Quando dipendenze indipendenti richiedano dichiarazioni di contesto separate.

## Dove andare adesso {#where-to-go-next}

- **[language/context-system](/it/docs/language/context-system)** — il
  riferimento normativo.
- **[language/capability-types](/it/docs/language/capability-types)** —
  attenuazione delle capability a livello di tipo `Database with [Read]`.
- **[`stdlib/context`](/it/docs/stdlib/context)** — i tipi `Provider`,
  `Scope` e `ContextError`.
- **[tutorials/async-pipeline](/it/docs/tutorials/async-pipeline)** —
  propagazione dei contesti attraverso i confini asincroni.
- **[tutorials/http-service](/it/docs/tutorials/http-service)** — un servizio
  reale progettato a partire dai contesti.
