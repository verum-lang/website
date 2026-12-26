---
sidebar_position: 9
title: "System kontekstów (DI)"
description: Refaktoryzacja funkcji pełnej globalnego stanu w czysty, testowalny kod oparty na kontekstach.
locale: "pl"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/pl/docs/tutorials/context-system"
---

# Samouczek: System kontekstów {#tutorial-context-system}

System kontekstów w Verum zastępuje ukryty stan globalny, zmienne thread-local
oraz frameworki wstrzykiwania zależności mechanizmem **typowanym, jawnym i sprawdzanym
w czasie kompilacji**.

Ten samouczek bierze funkcję napisaną w stylu „niejawnych zmiennych globalnych”
i krok po kroku poddaje ją refaktoryzacji. Na końcu otrzymasz czystą funkcję,
której wszystkie zależności znajdują się w sygnaturze — oraz testy, które nie potrzebują
żadnego frameworka do mockowania.

**Czas: 30 minut.**

**Wymagania wstępne:** [Hello, World](/pl/docs/getting-started/hello-world).

## Punkt wyjścia — znajomy bałagan {#the-starting-point-a-familiar-mess}

```verum
// ZŁY KOD — wyłącznie do celów ilustracyjnych

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // niejawne zmienne globalne:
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

Problemy:

- **`static mut`** — niejawny stan, ukryty przed sygnaturą, wrogi
  testowaniu.
- **`unsafe`**, aby uzyskać do niego dostęp — kompilator nie ma pojęcia, co się dzieje.
- **`.unwrap()`** — jeśli zmienne globalne nie są zainicjalizowane, funkcja
  wpada w panikę w czasie wykonania.
- **Testowanie wymaga globalnego resetu** — każdy test może nadpisać stan innego.

Naprawmy to.

## Krok 1 — Zdefiniuj typy domenowe i zależności {#step-1-define-the-domain-types-and-dependencies}

Zacznij od rekordów domenowych i błędów współdzielonych w całej aplikacji:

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

Teraz zadeklaruj `Logger` i `Database` jako protokoły kontekstowe (context protocols), aby
aplikacja mogła dostarczyć konkretną implementację każdego z nich (równoważna postać
`context type Logger is protocol { ... };` ma identyczną semantykę). Zauważ, że
`core.context.standard` dostarcza ogólne konteksty `Logger` i `Database`;
tutaj definiujemy domenowe protokoły kontekstowe dopasowane do rekordów `Order`.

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

Każda deklaracja nadaje implementacji jej kontrakt metod, a wywołującym daje
nazwę, o którą mogą poprosić przez `using`. W miejscu użycia `provide` kompilator
sprawdza, czy dostarczona wartość implementuje wybrany protokół.

## Krok 2 — Zadeklaruj zależności w sygnaturze {#step-2-declare-the-dependencies-in-the-signature}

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

Zero zmiennych globalnych. Zero `unsafe`. Zero `.unwrap()`. Sygnatura funkcji
mówi teraz całą prawdę o tym, czego funkcja potrzebuje.

## Krok 3 — Zaimplementuj konteksty {#step-3-implement-the-contexts}

Metoda `core.sync.mutex.Mutex.lock()` jest synchroniczna i zwraca
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`. Dostęp do wewnętrznego obiektu `Mutex`
uzyskujemy przez `Shared.get()`.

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

Dwie konkretne implementacje — jedna logująca do konsoli, druga
przechowująca zamówienia w pamięci. Równie łatwo możesz zaimplementować
`Logger` dla loggera plikowego, obsługi sysloga lub ujścia odrzucającego komunikaty.

## Krok 4 — Dostarcz konteksty w punkcie wejścia {#step-4-provide-at-the-entry-point}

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

Wielokontekstowe `provide A = x, B = y { ... }` przyjmuje wiązania rozdzielone przecinkami
oraz obowiązkowy blok. Dla pojedynczego kontekstu możesz napisać `provide Logger = logger;`
(aktywne do końca otaczającego bloku), `provide Logger = logger { ... }`
lub `provide Logger = logger in { ... }`. Wewnątrz zakresu każda funkcja, która
deklaruje `using [Context]`, odnajduje dostarczoną wartość.

## Krok 5 — Testy bez frameworka do mockowania {#step-5-tests-no-mocking-framework}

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

Żadnego `when(x).thenReturn(y)`. Żadnego `@MockBean`. Żadnej hierarchii
dziedziczenia klas testowych. Tylko zwykłe wartości i `provide`.

## Krok 6 — Zaawansowane: negatywne konteksty do dowodów czystości {#step-6-advanced-negative-contexts-for-purity-proofs}

Funkcje mogą **deklarować, których zadeklarowanych kontekstów odmawiają** użycia za pomocą `!`:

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

Jeśli `sum` wywoła jakąkolwiek funkcję, której klauzula `using` zawiera `IO`, kompilator
ją odrzuci. Każda wykluczona nazwa musi odnosić się do zadeklarowanego kontekstu w zakresie
(niezadeklarowana nazwa jest odrzucana błędem `error<E605>: undefined context`), więc literówka
nie może po cichu udawać gwarancji. Zauważ, że `IO` powyżej jest
kontekstem zadeklarowanym przez aplikację — wnioskowane przez kompilator własności obliczeniowe
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) są śledzone osobno i nigdy nie pojawiają się
w `using`.

## Krok 7 — Zaawansowane: konteksty warunkowe {#step-7-advanced-conditional-contexts}

Opcjonalne funkcje sterowane flagami czasu kompilacji:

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

Zbuduj projekt bez `--features cache`, a wymaganie `Cache`
zniknie; zbuduj z `--features cache`, a wywołujący będą musieli dostarczyć `Cache`.

## Krok 8 — Wybór tożsamości kontekstów {#step-8-choose-context-identities}

Załóżmy, że zamówienie musi zostać zapisane w jednej operacji do głównej bazy danych
oraz repliki. Nadaj każdej roli własną deklarację kontekstu i wymagaj obu
w sygnaturze operacji. Dostawca (provider) może podłączyć każdą rolę do innej bazy danych.

Użyj aliasu takiego jak `Database as db` (lub `db: Database`), aby wybrać lokalną nazwę
zależności. Dwa aliasy tej samej deklaracji współdzielą jedno gniazdo w czasie wykonania.

## Czego się nauczyłeś {#what-you-learned}

- Jak **wydzielić niejawny stan** do typowanych kontekstów.
- Jak `using [...]` czyni zależności częścią sygnatury.
- Jak `provide` wstrzykuje konkretne implementacje.
- Jak system kontekstów sprawia, że **testy stają się proste** — wystarczy dostarczyć
  inne wartości.
- Jak negatywne konteksty (`!IO`) wykluczają konkretne konteksty w czasie kompilacji.
- Jak konteksty warunkowe (`X if cfg.flag`) dają wstrzykiwanie zależności oparte na flagach funkcji.
- Kiedy niezależne zależności wymagają osobnych deklaracji kontekstów.

## Gdzie iść dalej {#where-to-go-next}

- **[language/context-system](/pl/docs/language/context-system)** —
  dokumentacja normatywna.
- **[language/capability-types](/pl/docs/language/capability-types)** —
  ograniczanie uprawnień na poziomie typów `Database with [Read]`.
- **[`stdlib/context`](/pl/docs/stdlib/context)** — typy `Provider`,
  `Scope` i `ContextError`.
- **[tutorials/async-pipeline](/pl/docs/tutorials/async-pipeline)** —
  propagacja kontekstów przez granice asynchroniczne.
- **[tutorials/http-service](/pl/docs/tutorials/http-service)** — prawdziwa
  usługa zbudowana w architekturze context-first.
