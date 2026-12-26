---
sidebar_position: 9
locale: "de"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/de/docs/tutorials/context-system"
title: "Kontextsystem (DI)"
description: "Refaktorisierung einer Funktion mit globalem Zustand in sauberen, testbaren, kontextgesteuerten Code."
---

# Tutorial: Kontextsystem {#tutorial-context-system}

Verums Kontextsystem ersetzt impliziten globalen Zustand, Thread-Locals und
Dependency-Injection-Frameworks durch einen **typisierten, expliziten, zur
Kompilierzeit geprüften** Mechanismus.

Dieses Tutorial nimmt eine Funktion im Stil „impliziter globaler Variablen“ und
refaktorisiert sie Schritt für Schritt. Am Ende erhalten Sie eine saubere
Funktion, deren Abhängigkeiten vollständig in der Signatur stehen — samt Tests,
die ohne Mocking-Framework auskommen.

**Zeitaufwand: 30 Minuten.**

**Voraussetzungen:** [Hallo Welt](/de/docs/getting-started/hello-world).

## Der Ausgangspunkt — ein bekanntes Durcheinander {#the-starting-point-a-familiar-mess}

```verum
// SCHLECHTER CODE — nur zur Veranschaulichung

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // implizite globale Variablen:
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

Probleme:

- **`static mut`** — impliziter Zustand, vor der Signatur verborgen und
  testfeindlich.
- **`unsafe`** für den Zugriff — der Compiler hat keine Ahnung, was passiert.
- **`.unwrap()`** — sind die globalen Variablen nicht initialisiert, stürzt die
  Funktion zur Laufzeit mit einer Panic ab.
- **Tests erfordern ein globales Zurücksetzen** — jeder Test kann fremden
  Zustand überschreiben.

Beheben wir das.

## Schritt 1 — Domänentypen und Abhängigkeiten definieren {#step-1-define-the-domain-types-and-dependencies}

Beginnen Sie mit den anwendungsweit geteilten Domänen-Records und Fehlern:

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

Deklarieren Sie nun `Logger` und `Database` als Kontextprotokolle, damit die
Anwendung jeweils eine konkrete Implementierung bereitstellen kann (die
äquivalente Form `context type Logger is protocol { ... };` hat dieselbe
Semantik). Beachten Sie, dass `core.context.standard` allgemeine `Logger`- und
`Database`-Kontexte mitliefert; hier definieren wir domänenspezifische
Kontextprotokolle, die auf `Order`-Datensätze zugeschnitten sind.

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

Jede Deklaration gibt einer Implementierung ihren Methodenvertrag und gibt
Aufrufern einen Namen, den sie mit `using` anfordern können. Bei `provide`
prüft der Compiler, dass der übergebene Wert das gewählte Protokoll
implementiert.

## Schritt 2 — Abhängigkeiten in der Signatur deklarieren {#step-2-declare-the-dependencies-in-the-signature}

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

Keine globalen Variablen. Kein `unsafe`. Kein `.unwrap()`. Die Funktionssignatur
sagt nun die volle Wahrheit darüber, was die Funktion benötigt.

## Schritt 3 — Kontexte implementieren {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()` ist synchron und liefert ein
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Auf den inneren `Mutex`
greifen Sie über `Shared.get()` zu.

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

Zwei konkrete Implementierungen — eine, die auf die Konsole protokolliert, und
eine, die Bestellungen im Speicher hält. Genauso leicht können Sie `Logger` für
einen Datei-Logger, einen Syslog-Handler oder eine Senke implementieren, die
Ausgaben verwirft.

## Schritt 4 — Am Einstiegspunkt bereitstellen {#step-4-provide-at-the-entry-point}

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

Mehrkontext-`provide A = x, B = y { ... }` nimmt kommagetrennte Bindungen und
einen zwingenden Block entgegen. Für einen einzelnen Kontext können Sie
`provide Logger = logger;` (aktiv bis zum Ende des umschließenden Blocks),
`provide Logger = logger { ... }` oder `provide Logger = logger in { ... }`
schreiben. Innerhalb des Geltungsbereichs löst jede Funktion, die
`using [Context]` deklariert, den bereitgestellten Wert auf.

## Schritt 5 — Tests ohne Mocking-Framework {#step-5-tests-no-mocking-framework}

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

Kein `when(x).thenReturn(y)`. Kein `@MockBean`. Keine Vererbungshierarchie für
Test-Fixtures. Einfach gewöhnliche Werte und `provide`.

## Schritt 6 — Fortgeschritten: Negative Kontexte für Reinheitsnachweise {#step-6-advanced-negative-contexts-for-purity-proofs}

Funktionen können mit `!` **deklarieren, welche deklarierten Kontexte sie
ausschließen**:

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

Ruft `sum` irgendeine Funktion auf, deren `using`-Klausel `IO` enthält, weist
der Compiler dies zurück. Jeder ausgeschlossene Name muss auf einen im
Geltungsbereich deklarierten Kontext verweisen (ein nicht deklarierter Name
wird mit `error<E605>: undefined context` abgewiesen), sodass ein Tippfehler
niemals stillschweigend wie eine Garantie wirkt. Beachten Sie, dass `IO` oben
ein von der Anwendung deklarierter Kontext ist — vom Compiler abgeleitete
Berechnungseigenschaften (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) werden
getrennt verfolgt und erscheinen niemals in `using`.

## Schritt 7 — Fortgeschritten: Bedingte Kontexte {#step-7-advanced-conditional-contexts}

Optionale Funktionen über Kompilierzeit-Flags:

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

Kompilieren Sie ohne `--features cache`, verschwindet die `Cache`-Anforderung;
kompilieren Sie mit `--features cache`, müssen Aufrufer einen `Cache`
bereitstellen.

## Schritt 8 — Kontextidentitäten wählen {#step-8-choose-context-identities}

Angenommen, eine Bestellung muss innerhalb einer einzigen Operation in eine
Primärdatenbank und eine Replik geschrieben werden. Geben Sie jeder Rolle eine
eigene Kontextdeklaration und fordern Sie beide in der Signatur der Operation
an. Der Bereitsteller kann jede Rolle mit einer eigenen Datenbank verbinden.

Verwenden Sie einen Alias wie `Database as db` (oder `db: Database`), um den
lokalen Namen einer Abhängigkeit zu wählen. Zwei Aliase derselben Deklaration
teilen sich denselben Laufzeit-Slot.

## Was Sie gelernt haben {#what-you-learned}

- Wie Sie **impliziten Zustand** in typisierte Kontexte auslagern.
- Wie `using [...]` Abhängigkeiten zum Bestandteil der Signatur macht.
- Wie `provide` konkrete Implementierungen injiziert.
- Wie das Kontextsystem **Tests geradlinig** macht — einfach andere Werte
  bereitstellen.
- Wie negative Kontexte (`!IO`) bestimmte Kontexte zur Kompilierzeit
  ausschließen.
- Wie bedingte Kontexte (`X if cfg.flag`) Feature-Flag-gesteuerte DI bieten.
- Wann unabhängige Abhängigkeiten getrennte Kontextdeklarationen benötigen.

## Wie es weitergeht {#where-to-go-next}

- **[language/context-system](/de/docs/language/context-system)** — die
  normative Referenz.
- **[language/capability-types](/de/docs/language/capability-types)** —
  typgestützte Capability-Einschränkung mit `Database with [Read]`.
- **[`stdlib/context`](/de/docs/stdlib/context)** — die Typen `Provider`,
  `Scope` und `ContextError`.
- **[tutorials/async-pipeline](/de/docs/tutorials/async-pipeline)** —
  Kontextweitergabe über `async`-Grenzen hinweg.
- **[tutorials/http-service](/de/docs/tutorials/http-service)** — ein realer
  Dienst im Context-First-Design.
