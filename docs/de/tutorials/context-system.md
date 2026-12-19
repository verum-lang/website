---
sidebar_position: 9
title: "Kontextsystem (DI)"
description: "Eine unübersichtliche Funktion mit globalem Zustand schrittweise in sauberen, testbaren, kontextgesteuerten Code umbauen."
locale: "de"
canonicalId: "tutorials/context-system"
canonicalSha256: "66f9366e1378a5fc"
slug: "/de/docs/tutorials/context-system"
---

# Tutorial: Kontextsystem {#tutorial-context-system}

Das Kontextsystem von Verum ersetzt das übliche Durcheinander aus globalem Zustand,
Thread-Locals und Dependency-Injection-Frameworks durch einen **typisierten,
expliziten und zur Kompilierzeit geprüften** Mechanismus.

Dieses Tutorial nimmt eine im Stil „impliziter globaler Variablen“ geschriebene Funktion
und refaktorisiert sie Schritt für Schritt. Am Ende erhalten Sie eine saubere
Funktion, deren Abhängigkeiten vollständig in der Signatur stehen — sowie Tests,
die ganz ohne Mocking-Framework auskommen.

**Dauer: 30 Minuten.**

**Voraussetzungen:** [Hello, World](/de/docs/getting-started/hello-world).

## Ausgangspunkt — ein vertrautes Chaos {#the-starting-point-a-familiar-mess}

```verum
// SCHLECHTER CODE — nur zur Veranschaulichung

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // implizite globale Variablen:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order  = db.find_order(order_id).unwrap();
    let total  = order.items.iter().map(|i| i.price * i.quantity).sum();
    logger.info(f"order {order_id} total = {total}");
    total
}
```

Probleme:

- **`static mut`** — impliziter Zustand, vor der Signatur verborgen,
  testfeindlich.
- **`unsafe`** für den Zugriff — der Compiler hat keine Ahnung, was passiert.
- **`.unwrap()`** — sind die globalen Variablen nicht initialisiert, stürzt
  die Funktion zur Laufzeit ab.
- **Testen erfordert einen globalen Reset** — jeder Test kann Zustand überschreiben.

Beheben wir das.

## Schritt 1 — Abhängigkeiten identifizieren {#step-1-identify-the-dependencies}

Deklarieren Sie `Logger` und `Database` als Kontextprotokolle, damit die Anwendung jeweils eine konkrete Implementierung bereitstellen kann.

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

Jede Deklaration gibt einer Implementierung ihren Methodenvertrag vor und stellt
Aufrufern einen Namen zur Anforderung über `using` bereit. Bei `provide` prüft der
Compiler, ob der übergebene Wert das gewählte Protokoll implementiert.

## Schritt 2 — Abhängigkeiten in der Signatur deklarieren {#step-2-declare-the-dependencies-in-the-signature}

```verum
fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order  = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let total  = order.items.iter()
        .map(|i| i.price * i.quantity)
        .sum();
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

Keine globalen Variablen. Kein `unsafe`. Kein `.unwrap()`. Die Funktionssignatur
sagt nun die volle Wahrheit darüber, was die Funktion benötigt.

## Schritt 3 — Kontexte implementieren {#step-3-implement-the-contexts}

```verum
type ConsoleLogger is { prefix: Text };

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

type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        self.orders.lock().await.get(&id).cloned()
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        self.orders.lock().await.insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

Zwei konkrete Implementierungen — eine protokolliert auf die Konsole, die andere
speichert Bestellungen im Arbeitsspeicher. Ebenso leicht ließe sich `Logger`
für einen Datei-Logger, einen Syslog-Handler oder `/dev/null` implementieren.

## Schritt 4 — Am Einstiegspunkt bereitstellen (`provide`) {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase {
        orders: Shared.new(Mutex.new(Map.new())),
    };

    provide Logger = logger,
            Database = db {
        seed_test_data();
        match order_total(42) {
            Result.Ok(total)  => print(f"total: {total}"),
            Result.Err(e)     => print(f"error: {e}"),
        }
    }
}
```

`provide Context = value in { ... }` injiziert den Kontext in den
Gültigkeitsbereich des Blocks. Darin findet jede Funktion, die `using [Context]`
deklariert, den bereitgestellten Wert.

## Schritt 5 — Tests ohne Mocking-Framework {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        self.messages.lock().await.push(f"INFO: {msg}");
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

    let messages = log.messages.lock().await.clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains(&Text.from("computing total")));
}
```

Kein `when(x).thenReturn(y)`. Kein `@MockBean`. Keine Vererbungshölle bei
Test-Fixtures. Nur gewöhnliche Werte und `provide`.

## Schritt 6 — Fortgeschritten: negative Kontexte für Reinheitsbeweise {#step-6-advanced-negative-contexts-for-purity-proofs}

Reine Funktionen können **deklarieren, was sie ablehnen** zu verwenden:

```verum
using Pure = [!IO, !State<_>, !Random];

fn sum(xs: &List<Int>) -> Int using Pure {
    xs.iter().sum()
}
```

Ein Aufrufer, der `sum` einen `IO`-Kontext bereitstellt, wird zur Kompilierzeit abgewiesen.
So kodiert Verum „reinen Code“, ohne aus Reinheit ein zweites Typsystem zu
machen — rein bedeutet schlicht „Abwesenheit von IO, State, Random“.

## Schritt 7 — Fortgeschritten: bedingte Kontexte {#step-7-advanced-conditional-contexts}

Opt-in-Funktionen über Compile-Time-Flags:

```verum
fn fast_path(x: &Data)
    using [Database,
           Cache if cfg.enable_cache,
           Metrics if cfg.metrics]
{
    if cfg.enable_cache {
        if let Maybe.Some(v) = Cache.get(x.key) { return v; }
    }
    let result = Database.query(x);
    if cfg.metrics {
        Metrics.increment("db_hits");
    }
    result
}
```

Bauen Sie ohne `--features cache`, entfällt die `Cache`-Anforderung;
bauen Sie damit, müssen Aufrufer einen `Cache` bereitstellen.

## Schritt 8 — Kontextidentitäten wählen {#step-8-choose-context-identities}

Angenommen, eine Bestellung muss in einem Vorgang in eine Primärdatenbank und in ein
Replikat geschrieben werden. Geben Sie jeder Rolle eine eigene Kontextdeklaration und
verlangen Sie beide in der Signatur der Operation. Der Bereitsteller kann jede Rolle mit
einer anderen Datenbank verbinden.

Verwenden Sie einen Alias wie `Database as db`, um den lokalen Namen einer
Abhängigkeit zu wählen. Zwei Aliase derselben Deklaration teilen sich denselben Laufzeit-Slot.

## Was Sie gelernt haben {#what-you-learned}

- Wie man **impliziten Zustand** in typisierte Kontexte auslagert.
- Wie `using [...]` Abhängigkeiten zum Bestandteil der Signatur macht.
- Wie `provide` konkrete Implementierungen injiziert.
- Wie das Kontextsystem **Tests trivial macht** — man stellt einfach
  andere Werte bereit.
- Wie negative Kontexte (`!IO`) Reinheit ausdrücken.
- Wie bedingte Kontexte (`X if cfg.flag`) Feature-Flag-gestützte DI ermöglichen.
- Wann unabhängige Abhängigkeiten getrennte Kontextdeklarationen benötigen.

## Weiterführende Themen {#where-to-go-next}

- **[language/context-system](/de/docs/language/context-system)** — die
  normative Referenz.
- **[language/capability-types](/de/docs/language/capability-types)** —
  Capability-Abschwächung auf Typebene mit `Database with [Read]`.
- **[`stdlib/context`](/de/docs/stdlib/context)** — die Typen `Provider`,
  `Scope` und `ContextError`.
- **[tutorials/async-pipeline](/de/docs/tutorials/async-pipeline)** —
  Kontextweitergabe über asynchrone Grenzen hinweg.
- **[tutorials/http-service](/de/docs/tutorials/http-service)** — ein realer
  Dienst, von Grund auf mit Kontexten gebaut.
