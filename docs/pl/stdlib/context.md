---
sidebar_position: 1
title: context
description: "Zakresy, dostawcy, warstwy, 10 standardowych kontekstów, propagacja asynchroniczna — warstwa wykonawcza dla using / provide."
status: partial
status_detail: "Zgodność w interpreterze obejmuje core.context.{scope,error,provider,random,standard,mod} (przy czym wybrane przypadki provider i mod są zweryfikowane na obu poziomach); kompozycja warstw jest obniżana przez kompilator i testowana w zestawie zgodności języka."
locale: "pl"
canonicalId: "stdlib/context"
canonicalSha256: "7549254c3448610e"
slug: "/pl/docs/stdlib/context"
---

# `core.context` — Prymitywy wstrzykiwania zależności {#core-context-dependency-injection-primitives}

Warstwa czasu wykonania dla systemu kontekstów na poziomie języka. Użytkownicy
korzystają ze składni `using [...]` oraz `provide ... = ... in { ... }`;
zawarte tu typy są tym, do czego kompilator obniża te konstrukcje, wraz z
typowanym API do budowania dostawców, warstw i zakresów.

Moduł zbiorczy (`core.context`, Pierścień 3) reeksportuje zakresy,
dostawców, błędy kontekstów oraz standardowe typy kontekstów. Kompozycją
warstw zarządza kompilator.

### Warstwy pierścieniowe: Pierścień 0.5 vs Pierścień 3 {#ring-layering-ring-0-5-vs-ring-3}

Biblioteka standardowa oddziela niezależny od zależności kontrakt `Random`
od pozostałych standardowych kontekstów, aby moduły z niższych pierścieni
mogły wymagać losowości bez tworzenia zależności skierowanej w górę:

| Moduł | Pierścień | Zależności | Zawartość |
|---|---|---|---|
| `core.context.random` | **Pierścień 0.5 (`contract`)** | Wyłącznie typy podstawowe (`Int`, `Float`, `Bool`, `List<Byte>`) | Kontrakt kontekstu `Random`. Pozwala modułom Pierścienia 2 (takim jak `core.math`) deklarować `using [Random]`. |
| `core.context` / `core.context.standard` | **Pierścień 3 (`runtime`)** | `core.time`, `core.io`, `core.tracing`, `core.sys` | `Scope`, `ContextScope`, `ContextError`, `Provider<T>`, `LazyProvider<T>`, `ScopedProvider<T>`, 9 standardowych kontekstów zależnych od platformy oraz reeksport `Random` z `core.context.random`. |

Przewodnik dla użytkowników znajduje się w sekcji
**[Język → system kontekstów](/pl/docs/language/context-system)**.
Metakonteksty czasu kompilacji opisano w
**[stdlib → meta](/pl/docs/stdlib/meta)**.

## Status modułu {#module-status}

Obsługa kontekstów jest częściowa. Wywołanie zwrotne z zakresem działa
synchronicznie. Kompilator może odrzucić wywołanie zwrotne, jeśli nie potrafi
ustalić, że każde wywołanie i sprzątanie w jego ciele kończy się bez
zawieszania wykonania. Dotyczy to także niektórych ścieżek zgłaszania błędów.

Dostawca może również zostać odrzucony, jeśli kompilator nie potrafi ustalić
czasu życia przechowywanych referencji po zapisie. Odczyty przez `get_ref()`
należy utrzymywać w obrębie czasu życia bieżącej wartości w pamięci podręcznej.

## Szybki start {#quick-start}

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

## Dwa poziomy DI {#two-levels-of-di}

| Poziom | Rozwiązywanie | Narzut | Zastosowanie |
|---|---|---|---|
| **Statyczny** (`@injectable` / `inject`) | czas kompilacji | 0 ns | singletony, dobrze znane backendy |
| **Dynamiczny** (`context Name` / `provide` / `using`) | gniazda lokalne dla zadania | ~2–30 ns | powiązane z żądaniem, późne wiązanie, łatwe do mockowania w testach |

### Wybór między statycznym a dynamicznym DI {#choosing-di-mode}

- Wybierz **dynamiczne `context` + `using [...]` + `provide`**, gdy testy podmieniają atrapy/mocki, gdy stan ma zakres na żądanie/zadanie lub gdy kod biblioteczny powinien pozostać oddzielony od konkretnych implementacji.
- Wybierz **statyczne `@injectable` + `inject`** dla singletonów w skali procesu (pule połączeń, migawki konfiguracji, rejestry metryk), gdzie rozstrzyganie w czasie kompilacji i zerowy narzut (0 ns) są ważniejsze niż podmiana dla pojedynczego żądania.
- Mechanikę gniazd lokalnych dla wątku/zadania pod spodem `using [...]` opisuje [`core.runtime.ctx_bridge`](./runtime.md).

### Statyczny — `@injectable` / `inject` {#static-injectable-inject}

```verum
@injectable(Scope.Singleton)
type ConnectionPool is { ... };

fn process(req: Request) {
    let pool: &ConnectionPool = inject ConnectionPool;  // 0 ns — rozwiązane w czasie kompilacji
}
```

### Dynamiczny — `provide` / `using` {#dynamic-provide-using}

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

## Zakresy (`scope.vr`) {#scopes-scope-vr}

```verum
public type Scope is
    | Singleton     // jedna instancja na program
    | Request       // jedna instancja na drzewo zadań
    | Transient;    // nowa instancja dla każdego miejsca wstrzyknięcia
```

### Reguły hierarchii zakresów {#scope-hierarchy-rules}

```mermaid
flowchart TD
    S["<b>Singleton</b><br/><i>najdłuższy czas życia · jeden na program</i>"]
    R["<b>Request</b><br/><i>jeden na drzewo zadań</i>"]
    T["<b>Transient</b><br/><i>nowy w każdym miejscu wstrzyknięcia</i>"]
    S --> R --> T
```

Zakres może zależeć wyłącznie od zakresów o równym lub dłuższym czasie życia:

| Zakres zależny | Może zależeć od |
|-----------------|-----------------|
| `Singleton` | tylko `Singleton` |
| `Request` | `Singleton`, `Request` |
| `Transient` | dowolnego |

Naruszenie tej reguły jest błędem czasu kompilacji. Powyższy wariant
`ScopeViolation` należy do błędu czasu wykonania `ContextError`, niezależnie
od kodów diagnostycznych kompilatora.

```verum
implement Scope {
    fn can_depend_on(&self, dependency: Scope) -> Bool;
    fn name(&self) -> Text;       // "Singleton" / "Request" / "Transient"
    fn rank(&self) -> Int;        // Singleton=0, Request=1, Transient=2
}

// Rejestr śledzenia głębokości czasu wykonania dla zagnieżdżenia leksykalnego
// `provide ... in { ... }`. `root()` ma głębokość 0; `enter()` zwraca NOWY zakres
// o głębokości depth+1 (nie mutuje odbiorcy).
public type ContextScope is { depth: Int, parent_depth: Int };
implement ContextScope {
    fn root() -> Self;            // głębokość 0, rodzic 0
    fn enter(&self) -> Self;      // depth+1, parent = self.depth
    fn current_depth(&self) -> Int;
    fn parent(&self) -> Int;      // głębokość rodzica (do sprzątania LIFO)
}
```

---

## Typ błędu (`error.vr`) {#error-type-error-vr}

Pięć wariantów ma publiczne pola. Wywołaj `message()`, aby uzyskać opis błędu. `ContextError` implementuje `Display`, `Debug`, `PartialEq` i `Eq`.

```verum
public type ContextError is
    NotFound { public context_name: Text }
    | NotProvided { public context_name: Text, public function_name: Text }
    | TypeMismatch { public context_name: Text, public expected: Text, public found: Text }
    | CircularDependency { public chain: List<Text> }
    | ScopeViolation { public dependent: Text, public dependency: Text, public dependent_scope: Text, public dependency_scope: Text };
```

`ContextError` jest typem błędu **czasu wykonania** (zwracanym/propagowanym,
gdy nie można rozwiązać ani dostarczyć kontekstu):

| Wariant | Kiedy |
|---|---|
| `NotFound` | kontekst nie jest obecny w bieżącym środowisku |
| `NotProvided` | zadeklarowano `using [X]`, ale żaden `provide X` nie dotarł do tego wywołania |
| `TypeMismatch` | typ dostarczonej wartości nie pasuje do zadeklarowanego typu kontekstu |
| `CircularDependency` | graf zależności między dostawcami zawiera cykl |
| `ScopeViolation` | zakres o dłuższym czasie życia zależy od zakresu o krótszym czasie życia |

Są one odrębne od kodów diagnostycznych **czasu kompilacji**, które
sprawdzanie typów emituje dla analizy statycznej `@injectable` / `using` (w
`crates/verum_types`): **E611** (bezpośrednie) i **E609** (przechodnie)
naruszenia *kontekstu negatywnego* `!Ctx`, **E608** (użyto wykluczonego
kontekstu) oraz **E808** (zduplikowane `provide` dla tego samego kontekstu w
jednym zakresie). Kody pochodzą z `crates/verum_error/src/registry.rs`, które
stanowi źródło autorytatywne. Nie istnieje odwzorowanie 1:1 pomiędzy wariantami
błędu czasu wykonania `ContextError` a tymi kodami czasu kompilacji — działają
one na różnych warstwach.

---

## Dostawcy (`provider.vr`) {#providers-provider-vr}

### `Provider<T>` — leniwa fabryka z buforowaniem {#provider-lazy-factory-with-caching}

```verum
implement<T: Clone> Provider<T> {
    fn new(factory: fn() -> T) -> Self;   // utwórz z fabryki
    fn of(value: T) -> Self;              // utwórz z wcześniej obliczonej wartości
    fn get(@noescape &mut self) -> T;     // rozwiąż (leniwie; buforuje wynik)
    fn get_ref(&mut self) -> &T;          // rozwiąż + pożycz bez klonowania
    fn is_resolved(&self) -> Bool;
    fn reset(@noescape &mut self);

    // Kompozycja funktora / monady (gorliwa: rozwiąż self, następnie zastosuj f).
    fn map<U: Clone, F: fn(T) -> U>(@noescape &mut self, f: F) -> Provider<U>;
    fn flat_map<U: Clone, F: fn(T) -> Provider<U>>(@noescape &mut self, f: F) -> Provider<U>;
}
```

### `LazyProvider<T>` — alias zgodności {#lazyprovider-compatibility-alias}

```verum
public type LazyProvider<T> is Provider<T>;
```

`LazyProvider<T>` jest publicznym aliasem typu dla `Provider<T>`, reeksportowanym
zarówno z `core.context.provider`, jak i z modułu zbiorczego `core.context`.
Udostępnia dokładnie ten sam interfejs fabryki, buforowania i resetowania co `Provider<T>`.

`reset()` oznacza dostawcę jako nierozwiązanego. Dla `Provider.new(factory)`
zwalnia buforowaną wartość, a kolejny odczyt ponownie wywołuje fabrykę. Dla
`Provider.of(value)` zachowuje dostarczoną wartość, a kolejny odczyt ponownie
oznacza ją jako rozwiązaną. `get()` zwraca posiadaną kopię. Wartość pożyczona
przez `get_ref()` musi przestać być używana, zanim dostawca zostanie
zresetowany.

`map` / `flat_map` są **gorliwe**: rozwiązują `self` (uruchamiając jego
fabrykę) i natychmiast aplikują `f`, zwracając już rozwiązany `Provider<U>`.
Leniwy wariant, który odracza `f` do pierwszego dostępu do pochodnego
dostawcy, wymaga domknięć przechwytujących środowisko i nie jest dostępny.

### `ScopedProvider<T>` — dostarcza i sprząta w zakresie {#scopedprovider-provides-and-cleans-up-in-a-scope}

```verum
public type ScopedProvider<T> is { public slot_id: Int, public value: T };

implement ScopedProvider<T> {
    fn new(slot_id: Int, value: T) -> Self;
    fn run<R>(&self, body: fn() -> R) -> R;  // instaluje wartość na czas trwania body
    // Ciało mogące zakończyć się błędem: gniazdo jest zdejmowane ZE STOSU PRZED zwróceniem Result,
    // dzięki czemu sprzątanie następuje zarówno dla Ok, jak i Err (bezpieczne dla propagacji z `?`).
    fn try_run<R, E>(&self, body: fn() -> Result<R, E>) -> Result<R, E>;
}
```

Użyj `ScopedProvider.new`, aby utworzyć wiązanie. Zagnieżdżone wywołania
tymczasowo przesłaniają zewnętrzną wartość w tym samym gnieździe. Wartość
nadrzędna staje się ponownie widoczna, gdy wywołanie zwrotne powróci, zwróci
błąd lub rozwinie stos. Mostek gniazd przenosi słowo maszynowe. Używaj
ładunków całkowitoliczbowych i pobieraj każdą wartość dokładnie tym typem,
którego użyto do jej dostarczenia. Ogólne przenoszenie własności obiektów
przez ten interfejs nie jest obsługiwane.

### Akcesory czasu wykonania {#runtime-accessors}

To są wywołania emitowane przez kompilator dla konstrukcji takich jak
`Logger.info(...)` wewnątrz `using [Logger]`:

```verum
get_context<T>(slot_id: Int) -> Maybe<T>       // odczyt gniazda w O(1), ~2 ns
has_context(slot_id: Int) -> Bool
```

Mostek kontekstowy języka używa gniazd czasu wykonania. Aplikacje, które jawnie
konstruują `core.runtime.env.CapabilityContext`, posiadają własną tablicę wiązań.

---

## `Layer` — deklaratywne łączenie (`layer.vr`) {#layer-declarative-wiring-layer-vr}

Warstwy grupują wiele wiązań `provide` na potrzeby modularnego składania
aplikacji. Kompilator rozwiązuje zależności między warstwami i generuje
optymalną kolejność inicjalizacji.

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

:::note{title="Nazwy warstw należą do aplikacji, konteksty do biblioteki"}
`core/context/standard.vr` deklaruje dziewięć kontekstów — `Logger`, `Database`,
`Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem` — a
`layer` jest rzeczywistą składnią (`grammar/verum.ebnf`, `layer_def`). To, co
przykład DO NICH wiąże, należy do Ciebie: `QueryExecutor`, `Migrations`,
`PrometheusMetrics` oraz `ConsoleLogger` nie znajdują się w `core/`, a warstwa
jest właśnie miejscem do nadania własnych nazw.

```verum
// Zadeklarowane przez aplikację, nie przez core.
type QueryExecutor is {};
type Migrations is {};
type PrometheusMetrics is {};
```
:::

Komponuj operatorem `+` (od lewej do prawej; kompilator rozwiązuje kolejność
zależności i wykrywa cykle w czasie kompilacji):

```verum
layer AppLayer = DatabaseLayer + LoggingLayer;

fn main() {
    provide AppLayer;   // rozwija wszystkie `provide` w kolejności zależności
    run_server();
}
```

:::note{title="Moduł wyłącznie dokumentacyjny"}
`core/context/layer.vr` nie dostarcza **żadnych typów Verum** — `layer { … }`
oraz `layer A = B + C;` są konstrukcjami *kompilatora* (produkcje gramatyki
`layer_def` / `layer_expr`), obniżanymi w `crates/verum_compiler`. W
bibliotece standardowej nie ma typu budowniczego czasu wykonania
`Layer.new().with_singleton(...).run(...)`; budowniczy `Layer` na poziomie
wartości nie jest obecnie dostarczany (zob.
[`core-tests/context/layer`](https://github.com/verum-lang/verum/tree/main/core-tests/context/layer)).
:::

---

## 10 standardowych kontekstów {#the-10-standard-contexts}

Wszystkie dziesięć jest zadeklarowanych jako czyste konteksty wstrzykiwalne (`public context Name { ... }`, bez parametru `self` — w odróżnieniu od dwurodzajowych deklaracji `context protocol`). Każdy z nich stosuje ten sam wzorzec: deklaracja przez `using [Name]`, dostarczenie przez `provide Name = impl`.

Dziewięć z nich jest zadeklarowanych w `core/context/standard.vr`; `Random`
znajduje się w `core/context/random.vr`.

### `Logger` — logowanie strukturalne (9 metod) {#logger-structured-logging-9-methods}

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

`ContextLogLevel` to poziom ważności logów systemu kontekstów (`Trace | Debug |
Info | Warn | Error | Fatal`, implementujący `PartialEq`, `Eq`, `Ord`,
`Clone`, `Copy`, `Debug` i `Display`) — odrębny od `core.base.log.LogLevel` (który nie
ma wariantu `Fatal`). To powielenie jest zamierzone: różni odbiorcy, różne
zbiory wariantów.

```verum
implement ContextLogLevel {
    fn severity(&self) -> Int;                          // 0=Trace .. 5=Fatal
    fn name(&self) -> Text;                             // "TRACE" .. "FATAL"
    fn is_enabled(&self, min: ContextLogLevel) -> Bool; // severity >= min
    fn from_severity(n: Int) -> Maybe<ContextLogLevel>; // odwrotność severity()
}
```

`from_severity` odtwarza wartość po konwersji z `severity()` w zakresie
`0..=5` (`from_severity(l.severity()) == Some(l)`) i zwraca `Maybe.None` dla
dowolnego numeru porządkowego spoza zakresu — przydatne przy serializacji
poziomu jako liczby porządkowej (np. jako etykiety Prometheusa).

`ContextLogRecord` przenosi ustrukturyzowane metadane dla `Logger.log_record` oraz implementuje `Debug` i `Display`:

| Pole | Typ | Opis |
|---|---|---|
| `level` | `public level: ContextLogLevel` | Poziom ważności (`Trace`..`Fatal`). |
| `message` | `public message: Text` | Czytelny dla człowieka komunikat logu. |
| `target` | `public target: Text` | Etykieta docelowego podsystemu lub modułu. |
| `timestamp` | `public timestamp: SystemTime` | Znacznik czasu zegara ściennego dla rekordu. |
| `fields` | `public fields: List<(Text, Text)>` | Uporządkowane pary klucz–wartość dołączone do wpisu logu. |

### `Database` — dostęp relacyjny (6 metod) {#database-relational-access-6-methods}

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

`QueryRow` i `QueryResult` przechowują tabelaryczne wyniki zapytań (oba typy implementują `Debug` i `Display`):

| Typ | Składnik | Sygnatura / Typ | Opis |
|---|---|---|---|
| `QueryRow` | `columns` | `public columns: List<Text>` | Nazwy kolumn w kolejności wyników. |
| `QueryRow` | `values` | `public values: List<Maybe<Text>>` | Wartości komórek (`Maybe.None` reprezentuje SQL `NULL`). |
| `QueryRow` | `get` | `fn get(&self, column: &Text) -> Maybe<&Text>` | Pożycza wartość dla pierwszej kolumny pasującej do `column` albo `Maybe.None`, jeśli brakuje kolumny lub wartość to `NULL`. |
| `QueryRow` | `get_index` | `fn get_index(&self, index: Int) -> Maybe<&Text>` | Pożycza wartość pod indeksem `index` albo `Maybe.None`, jeśli indeks jest poza zakresem lub wartość to `NULL`. |
| `QueryResult` | `rows` | `public rows: List<QueryRow>` | Zmaterializowane wiersze zwrócone przez `Database.query`. |
| `QueryResult` | `rows_affected` | `public rows_affected: Int` | Liczba wierszy zmodyfikowanych przez instrukcję. |

### `Auth` — uwierzytelnianie i autoryzacja (4 metody) {#auth-authentication-authorisation-4-methods}

```verum
context Auth {
    fn current_user() -> Maybe<AuthUser>;
    fn is_authenticated() -> Bool;
    fn has_permission(permission: Text) -> Bool;
    fn has_role(role: Text) -> Bool;
}
```

`AuthUser` opisuje uwierzytelniony podmiot (implementuje `Debug` i `Display`):

| Składnik | Sygnatura / Typ | Opis |
|---|---|---|
| `id` | `public id: Text` | Stabilny identyfikator podmiotu. |
| `name` | `public name: Text` | Nazwa wyświetlana uwierzytelnionego użytkownika. |
| `roles` | `public roles: List<Text>` | Przypisane role autoryzacji. |
| `has_role` | `fn has_role(&self, role: &Text) -> Bool` | Zwraca `true`, jeśli `roles` zawiera `role`. |

### `Config` — konfiguracja aplikacji (5 metod) {#config-application-configuration-5-methods}

```verum
context Config {
    fn get(key: Text) -> Maybe<Text>;
    fn get_int(key: Text) -> Maybe<Int>;
    fn get_bool(key: Text) -> Maybe<Bool>;
    fn get_or(key: Text, default: Text) -> Text;
    fn has(key: Text) -> Bool;
}
```

### `Cache` — pamięć podręczna klucz–wartość (5 metod) {#cache-key-value-caching-5-methods}

```verum
context Cache {
    fn get(key: Text) -> Maybe<Text>;
    fn set(key: Text, value: Text, ttl: Maybe<Duration>);
    fn delete(key: Text) -> Bool;
    fn exists(key: Text) -> Bool;
    fn clear();
}
```

### `Metrics` — liczniki, wskaźniki, histogramy (5 metod) {#metrics-counters-gauges-histograms-5-methods}

```verum
context Metrics {
    fn increment(name: Text);
    fn increment_by(name: Text, amount: Float);
    fn gauge(name: Text, value: Float);
    fn histogram(name: Text, value: Float);
    fn timing(name: Text, duration_ms: Int);
}
```

### `Tracer` — śledzenie rozproszone (5 metod) {#tracer-distributed-tracing-5-methods}

```verum
context Tracer {
    fn start_span(name: Text) -> core.tracing.span.Span;
    fn end_span(span: core.tracing.span.Span);
    fn add_attribute(key: Text, value: Text);
    fn add_event(name: Text);
    fn current_trace_id() -> Maybe<Text>;
}
```

### `Clock` — testowalny czas (3 metody) {#clock-testable-time-3-methods}

```verum
context Clock {
    fn now() -> Instant;
    fn system_time() -> SystemTime;
    fn sleep(duration: Duration);
}
```

Możliwy do zamockowania: w testach `provide Clock = FakeClock.at(epoch())`.

### `Random` — testowalna losowość (5 metod, Pierścień 0.5) {#random-testable-randomness-5-methods-ring-0-5}

Zdefiniowany w `core.context.random` (Pierścień 0.5), aby biblioteki numeryczne z niższych pierścieni mogły polegać na `Random` bez wciągania `core.time` lub `core.io`; reeksportowany przez `core.context.standard` i `core.context`.

```verum
context Random {
    fn int(max: Int) -> Int;
    fn int_range(min: Int, max: Int) -> Int;
    fn float() -> Float;
    fn bytes(count: Int) -> List<Byte>;
    fn bool() -> Bool;
}
```

### `FileSystem` — testowalne operacje plikowe (8 metod) {#filesystem-testable-file-operations-8-methods}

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

## Reguły propagacji asynchronicznej {#async-propagation-rules}

Co dzieje się ze stosem kontekstów zadania, gdy jest ono uruchamiane lub
zawieszane?

| Zdarzenie | Zachowanie |
|---|---|
| `spawn task` | zadanie potomne klonuje stos kontekstów rodzica |
| `.await` | stos kontekstów zostaje zachowany pomiędzy zawieszeniami |
| `yield` / wznowienie generatora | migawka stosu zapisywana przy `yield`, przywracana przy wznowieniu |
| kanał `send` / `recv` | **brak** propagacji — kanały to potoki danych |
| `nursery { spawn ... }` | każde zadanie potomne dziedziczy stos z `nursery` |
| `provide X = v in { ... }` | `v` jest instalowane na czas bloku i odwiązywane przy wyjściu |

Zaimplementowane w `runtime.ctx_bridge` przez `env_ctx_get`, `env_ctx_set`,
`env_ctx_end`.

---

## Konteksty negatywne i przekształcone {#negative-and-transformed-contexts}

Zaawansowane formy `using [...]`:

```verum
// Negatywny — jawnie zabrania IO w tym zakresie
fn pure_compute() using [!IO] { ... }

// Przekształcony — zawęża uprawnienia
fn audit() using [Database.readonly()] { ... }

// Warunkowy — wymagany tylko wtedy, gdy ustawiono flagę cfg
fn optionally_log() using [Logger if cfg.debug] { ... }

// Z aliasem — wiele kontekstów tego samego typu
fn forward(msg: Msg) using [Database as primary, Database as replica] { ... }
```

Konteksty negatywne są egzekwowane w czasie kompilacji: funkcja deklarująca
`using [!IO]` nie może przechodnio wywołać żadnej funkcji, której klauzula
`using` zawiera `IO`. Naruszenia powodują błędy **E611** (bezpośrednie) lub
**E609** (przechodnie).

---

## Szczegóły wewnętrzne CapabilityContext {#capabilitycontext-internals}

`core.runtime.env.CapabilityContext` jest właścicielem tablicy dla
numerowanych gniazd oraz drugiej tablicy indeksowanej przez `TypeId`. Każdy
wpis pożycza typowany `CapabilityLoan`. Posiadacz oraz jego pierwotna wartość
muszą pozostawać żywe przez cały czas trwania wszystkich odczytów.

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Semantyka rozwidlenia (fork) {#fork-semantics}

`parent.fork()` kopiuje obie tablice. Wywołanie `provide(&loan)` na dziecku
zwraca dziecko z nowym wiązaniem. `get<T>()` odczytuje typowany wpis dynamiczny,
a `get_slot<T>(slot)` odczytuje wpis zainstalowany przez `set_slot`. Niezgodny
żądany typ zwraca `Maybe.None`. Rodzic zachowuje własne wiązania.
[Praktyczny przykład](/pl/docs/stdlib/runtime#execution-environment-runtime-env)
odczytuje dwa różne limity poprzez rodzica i dziecko.

---

## Powiązania {#cross-references}

- **[Język → system kontekstów](/pl/docs/language/context-system)** — interfejs na poziomie użytkownika.
- **[Język → system kontekstów → metakonteksty](/pl/docs/language/context-system#meta-contexts-the-compile-time-mirror)** — odpowiednik czasu kompilacji.
- **[Stdlib → meta](/pl/docs/stdlib/meta)** — 14 metakontekstów uprawnień.
- **[Stdlib → runtime](/pl/docs/stdlib/runtime)** — `ExecutionEnv`, `ctx_bridge`.
- **[Architektura → środowisko wykonawcze](/pl/docs/architecture/execution-environment)** — jak składają się cztery filary.
