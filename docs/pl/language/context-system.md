---
sidebar_position: 14
title: System kontekstów
description: "Dokumentacja języka Verum: System kontekstów."
locale: "pl"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/pl/docs/language/context-system"
---

# System kontekstów {#context-system}

System kontekstów zastępuje stan otoczenia — zmienne globalne, zmienne
lokalne wątku, singletony, „magiczną” iniekcję zależności — typowanymi,
jawnie deklarowanymi uprawnieniami.

## Dwa poziomy {#two-levels}

Verum oferuje dwa uzupełniające się mechanizmy iniekcji zależności (DI).

:::info{title="Które konteksty już istnieją"}
Kontekst musi być **zadeklarowany**, zanim `using [...]` go zaakceptuje —
w przeciwnym razie wystąpi błąd `error<E605>: undefined context`.

Dziesięć kontekstów, po które sięgniesz w zwykłym kodzie, to `Logger`,
`Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`,
`FileSystem` (wszystkie w `core/context/standard.vr`) oraz `Random`
(`core/context/random.vr`). Zobacz
[stdlib → context](/pl/docs/stdlib/context#the-10-standard-contexts).

**Dostępne są również inne konteksty.** Wypisz ich deklaracje poleceniem:

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

Trzydzieści cztery deklaracje w dziesięciu plikach. Oprócz dziesięciu
standardowych kontekstów czasu wykonania (w tym `context type Logger is protocol`
w `core/base/log.vr` obok `context Logger` w `core/context/standard.vr`):
czternaście kontekstów czasu kompilacji w `core/meta/contexts.vr` — `TypeInfo`,
`AstAccess`, `CompileDiag`, `Hygiene`, `StageInfo`, `MacroState`,
`MetaRuntime`, `MetaBench`, `BuildAssets`, `CodeSearch`, `DepGraph`,
`ProjectInfo`, `Schema`, `SourceMap` — trzy do automatycznego różniczkowania
(`AutodiffContext`, `GradientTape`, `GradientAccumulation`), dwa do obliczeń
rozproszonych (`RdmaContext`, `Supervision`), a także `PrecisionMode`,
`ComputeDevice`, `AllocationContext` i `Benchmark`. Deklaruj własne konteksty
dopiero po sprawdzeniu tej listy.

Każda inna nazwa spotykana na tych stronach — `IO`, `Http`, `Store`, `Network`
i tym podobne — to kontekst, **który dany przykład deklaruje sam dla siebie**.
Są one ilustracyjne, a nie wbudowane: napisanie `using [Http]` bez
`context Http { ... }` w zakresie spowoduje błąd. Deklaracja zajmuje jeden
wiersz:

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

Zauważ też, że `IO` jest w tych przykładach nazwą kontekstu, a nie własnością
obliczeniową `IO`. Własności obliczeniowe (`Pure`, `IO`, `Async`, `Fallible`,
`Mutates`) są wnioskowane przez kompilator i nigdy nie pojawiają się w klauzuli
`using`.
:::

### Poziom 1: statyczne `@injectable` {#level-1-static-injectable}

Iniekcja zależności w czasie kompilacji o zerowym koszcie w czasie wykonania.

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

Wyrażenie `inject Logger` jest rozwiązywane w czasie kompilacji. Kompilator
przechodzi graf wstrzykiwania, spina instancje singletonowe / żądaniowe /
przejściowe zgodnie z zakresem i przekazuje funkcji `process` gotową
referencję `&Logger`.

### Poziom 2: dynamiczne `provide` / `using` {#level-2-dynamic-provide-using}

Funkcja deklaruje swoje zależności czasu wykonania za pomocą `using`.
Wywołujący wybiera implementację za pomocą `provide`. Dla protokołu kontekstu
dostarczona wartość musi implementować ten protokół. Generyczny dostawca może
to zagwarantować poprzez zadeklarowane ograniczenie.

Kontekst może zadeklarować operację jako `unsafe fn`. Jej wywołanie lub pobranie
jej jako wartości funkcyjnej wymaga bloku `unsafe` albo ciała funkcji `unsafe`.
Dostarczenie kontekstu za pomocą `provide` utrzymuje ten wymóg w mocy.
Bezpieczne operacje na tym samym dostawcy pozostają wywoływalne z bezpiecznego
kodu.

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

W tym przykładzie wywołanie wewnętrzne czyta z `Mirror`. Po opuszczeniu tego
bloku kolejne wywołanie znów czyta z zewnętrznego `Local`. Dostarczenie liczby
lub typu z niepowiązaną metodą `read` powoduje błąd kompilacji w miejscu
`provide Store`.

Zwykły kontekst, taki jak `context Storage { fn read(key: Int) -> Int; }`,
korzysta z dostępnych metod konkretnego dostawcy. Kompilator sprawdza każdą
wymaganą metodę pod kątem argumentów typowych tego dostawcy, uprawnień
odbiorcy, typów parametrów i wyniku oraz zadeklarowanych zależności.

Wywołania przez alias kontekstu używają metod wybranych w `provide`. W tym
przykładzie `lookup()` zwraca `12` przed blokiem wewnętrznym, `22` wewnątrz
niego i ponownie `12` po nim. `scoped_reads()` zwraca `46`.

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

Dostawca może być konkretną konkretyzacją typu generycznego. Metoda
wprowadzająca własny parametr typu, taka jak `echo<T>(value: T) -> T`, może
przejść sprawdzanie źródła i zakończyć się niepowodzeniem podczas walidacji kodu
bajtowego po zainstalowaniu w zwykłym kontekście.

Dostawcy mają zakres leksykalny. `provide Context = value;` obowiązuje do końca
otaczającego bloku; `provide Context = value in { ... }` obowiązuje wyłącznie w
obrębie tego ciała. Zagnieżdżony dostawca przesłania wartość zewnętrzną, która
jest przywracana przy wyjściu, w tym przy wczesnym `return`. Zduplikowani
dostawcy w tym samym zakresie oraz niezadeklarowane nazwy kontekstów są
odrzucane.

Zagnieżdżona funkcja nazwana deklaruje własne zależności za pomocą `using [...]`
lub instaluje dostawców wewnątrz własnego ciała. Dostawca aktywny w miejscu
deklaracji tej funkcji nie staje się częścią jej kontraktu. Wywołania korzystają
z dostawcy aktywnego w miejscu wywołania.

## Wybór między dwoma poziomami {#choosing-between-the-two}

| Użyj statycznego `@injectable` | Użyj dynamicznego `provide`/`using` |
|--------------------------------|-------------------------------------|
| Singletony / dobrze znane backendy | Zasięg żądania lub wybór w czasie wykonania |
| Wymagany zerowy narzut         | Dopuszczalne elastyczne późne wiązanie |
| Protokoły z jedną sensowną instancją | Protokoły z wieloma możliwymi instancjami |

Możesz je łączyć. Kontekst `Database` może być dostarczany dynamicznie dla
każdego żądania, podczas gdy kontekst `Metrics` może być singletonem z czasu
kompilacji.

## Składnia klauzuli kontekstów {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // wymagane konteksty
fn f_neg() using [A, !Network] { /* ... */ }       // wymagane A, zabronione Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // warunkowy
fn f_tr()  using [A.readonly()] { /* ... */ }      // przekształcone uprawnienie
fn f_als() using [A as primary] { /* ... */ }      // z aliasem
fn f_nam() using [db: Database] { /* ... */ }      // nazwany (wiązanie identyfikatora)
```

Pełna gramatyka dopuszcza pięć rodzajów elementów na liście kontekstów:

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### Konteksty negatywne {#negative-contexts}

`!Ctx` oznacza „ta funkcja nie może używać `Ctx`, podobnie jak nic, co ona
wywołuje”. Funkcja deklarująca `using [!Ctx]` i wywołująca funkcję, której
klauzula `using` zawiera `Ctx`, narusza kontrakt, o czym informuje kompilator:

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="Co kompilator z tym robi"}
Jest to **błąd** i kompilacja kończy się niepowodzeniem. Ustawienie
`[context] unresolved_policy` w `Verum.toml` (lub starszym pliku pisanym
małymi literami `verum.toml`) steruje poziomem ważności:

| `unresolved_policy` | kod wyjścia | diagnostyka | komunikat |
|---|---|---|---|
| brak (domyślnie) | niezerowy | błąd | wyświetlany |
| `"error"` | niezerowy | błąd | wyświetlany |
| `"warn"` | 0 | ostrzeżenie | wyświetlany |
| `"allow"` | 0 | brak | cichy |

Wykluczenie wskazuje też istniejący kontekst: `using [!Databse]` powoduje
`error<E605>: undefined context`, a nie cichą operację pustą, dzięki czemu
literówka nie może uchodzić za gwarancję.
:::

Konteksty negatywne wykluczają zadeklarowane konteksty czasu wykonania (takie jak `Network` lub `Database`); **nie** zastępują one czystości w czasie kompilacji. Oznaczaj funkcje bez skutków ubocznych słowami kluczowymi `pure fn` (właściwość obliczeniowa czasu kompilacji), a grup kontekstów negatywnych używaj do zabraniania określonych wstrzykiwanych zależności czasu wykonania:

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### Grupy kontekstów {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

Grupy to po prostu nazwane listy. Komponują się swobodnie.

### Konteksty przekształcone {#transformed-contexts}

Wpis w `using` może wywoływać metody na kontekście, a ciało funkcji widzi
wówczas WYNIK tych wywołań zamiast kontekstu w pierwotnej postaci:

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

Każdy segment jest zwykłą metodą kontekstu i dokładnie w ten sposób jest
obniżany: kompilator pobiera dostarczony kontekst, wywołuje na nim wskazaną
metodę i instaluje wynik jako kontekst dla ciała funkcji. Segmenty łączą się
łańcuchowo od lewej do prawej:

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

Nie ma stałej listy nazw transformacji — można użyć wszystkiego, co deklaruje
kontekst. To, co oznacza transformacja, zależy więc od kontekstu, który ją
deklaruje: `readonly()` powyżej zwraca `Store`, w którym `write` jest operacją
pustą albo paniką, a język nie wymusza tej obietnicy za Ciebie.

:::info{title="Metody kontekstów są sprawdzane w czasie kompilacji"}
Wywołanie metody, której kontekst nie deklaruje, jest odrzucane w czasie
kompilacji z błędem `error<E606>`:

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### Konteksty nazwane i z aliasem {#named-and-aliased-contexts}

Wymaganie zapisane jako `Database as db` lub `db: Database` wiąże lokalną nazwę
`db`. Wywołania przez tę nazwę korzystają z dostawcy zarejestrowanego dla
wybranej deklaracji kontekstu.

Dwa aliasy jednej deklaracji wskazują to samo gniazdo w czasie wykonania. Aby
dostarczać jednocześnie niezależnych dostawców, zadeklaruj osobny kontekst dla
każdej roli. Zagnieżdżone `provide` dla tej samej deklaracji tymczasowo
zastępuje jej dostawcę i przywraca wiązanie zewnętrzne po wyjściu z zakresu.

### Konteksty warunkowe (flagi funkcji) {#conditional-contexts-feature-flags}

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

Wewnątrz `using [...]` zapis `cfg.<flag>` jest warunkiem czasu kompilacji
opartym na sekcji `[features]` w `Verum.toml`; wewnątrz ciał funkcji używaj
`@cfg(feature = "...")` (zobacz
[Atrybuty → kompilacja warunkowa](/pl/docs/language/attributes#conditional-compilation-cfg)).
Kompilacja z `--features analytics_enabled` włącza warunkowe uprawnienie;
bez niej kontekst nie jest ani wymagany, ani emitowany.

Warunkiem może być również:

- `identifier` — stała z czasu kompilacji.
- `cfg.identifier` — funkcja kompilacji (build feature).
- `platform.linux`, `platform.windows` itd. — platforma docelowa.
- `T: Bound` — warunek ograniczenia typu.
- Dowolna kombinacja logiczna powyższych z użyciem `&&`, `||`, `!`, `(…)`.

## Propagacja przez granice asynchroniczne {#propagation-across-async-boundaries}

Stosy kontekstów są **lokalne dla zadania (task-local)**. Współbieżność
asynchroniczna i strukturalna zachowuje je:

- **`spawn`** klonuje stos kontekstów rodzica.
- **`.await`** zachowuje stos przez punkt zawieszenia.
- **`for await`** w generatorze zachowuje stosy dla każdego `yield`.
- **`nursery`** dziedziczy stosy do zadań potomnych.
- **`send`/`recv` na kanale** _nie_ propaguje kontekstów — kanały są
  przewodami dla danych, a nie dla uprawnień.

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // dziedziczy Database + Logger
        primary_flow(req).await
    }
}
```

## Protokoły kontekstów {#context-protocols}

`context protocol` jest jednocześnie protokołem (typy go implementują) oraz
kontekstem (funkcje go żądają). Ta podwójna rola sprawia, że `Logger` może
występować zarówno w `implement Logger for Console {}`, jak i w `using [Logger]`.

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

Równoważną postacią definicji typu jest `context type Clock is protocol { ... };`.
Obie formy zachowują te same parametry generyczne, typy powiązane, ograniczenia
oraz kontrakty metod kontekstu. Zwykły rekord kontekstu nie jest protokołem i nie
może występować jako protokół w deklaracji `implement`; i odwrotnie, zwykły
protokół ograniczeń zadeklarowany bez `context` nie może być żądany w klauzuli
`using [...]`. Metody protokołu kontekstu można również wiązać jako wartości
metod oraz wywoływać bezpośrednio.

Zmiana nazwy przy `mount` zachowuje tożsamość wybranego protokołu. Wywołania
przez jego wiązanie `using` sprawdzają zadeklarowane typy argumentów i wyniku,
w tym wszelkie dodatkowe konteksty wymagane przez metodę. Zaimportowanie typu
nie powoduje automatycznego zamontowania typów ani kontekstów używanych przez
jego pola; każdą nazwę używaną we własnym kodzie źródłowym należy zamontować
jawnie.

## Metakonteksty — lustro czasu kompilacji {#meta-contexts-the-compile-time-mirror}

System kontekstów rozciąga się na programowanie w czasie kompilacji: funkcje
`meta fn` deklarują swoje uprawnienia za pomocą **tej samej składni `using [...]`**
co funkcje czasu wykonania, ale konteksty są dostarczane przez kompilator i
wykonują się w czasie kompilacji z zerowym kosztem w czasie wykonania.

```verum
// Kontekst czasu wykonania — dostawca jawny w miejscu wywołania
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// Metakontekst — dostawcą jest kompilator, niejawnie
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

Wraz z językiem dostarczanych jest czternaście kontekstów specyficznych dla
metaprogramowania: `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`,
`MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`,
`DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`. Grupy złożone, takie jak
`MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]`, odzwierciedlają wzorzec
`using WebRequest = [...]` znany z kontekstów czasu wykonania. Zobacz
**[stdlib → meta](/pl/docs/stdlib/meta)**, aby poznać pełne API.

## Gdzie konteksty są wymazywane {#where-contexts-are-erased}

Konteksty dostarczone statycznie (przez `@injectable` z rozwiązywaniem w
czasie kompilacji albo przez `provide` w monomorficznym grafie wywołań) są
**całkowicie wymazywane** — wygenerowany kod wywołuje bezpośrednio konkretną
funkcję.

Konteksty dostarczane dynamicznie kosztują jedno pobranie wskaźnika z pamięci
lokalnej zadania (task-local storage) na dostęp (~5–30 ns).

## Czym konteksty *nie są*: świadoma alternatywa dla efektów algebraicznych {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

System kontekstów w Verum to **iniekcja zależności oparta na uprawnieniach**,
a nie system efektów algebraicznych. To rozróżnienie jest świadomą decyzją
projektową i warto je omówić, ponieważ oba mechanizmy bywają często mylone.

### Tradycja systemów efektów {#the-effect-system-tradition}

W językach takich jak **Koka**, **Effekt**, **Eff**, **Frank** i **OCaml 5**
każda interakcja ze światem zewnętrznym (logowanie, I/O, niedeterminizm,
zmienny stan, wyjątki) jest modelowana jako *operacja efektu*, którą interpretuje
otaczająca *procedura obsługi (handler)*. Handlery mogą wznowić zawieszone
obliczenie z wartością, przerwać je, uruchomić wielokrotnie (wspierając
niedeterministyczne przeszukiwanie) lub komponować się z innymi handlerami,
tworząc stosy interpretacji. W jednym eleganckim mechanizmie zamyka to
iniekcję zależności, obsługę wyjątków, współprogramy, generatory, stan
transakcyjny oraz programowanie logiczne.

```koka
// Koka — Logger jako efekt algebraiczny
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // to może zawiesić wykonanie!
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // handler decyduje, co zrobić
  }
  greet("world")
}
```

### Dlaczego Verum tego nie robi {#why-verum-does-not-do-this}

Operacje efektów nie są zwykłymi wywołaniami funkcji. Operacja może co do
zasady przechwycić własną kontynuację, więc każde miejsce wywołania musi
zostać skompilowane tak, jakby mogło dojść do przełączenia stosu. Transformacja
przekazywania dowodów (evidence-passing) w Koce, styl przekazywania uprawnień
w Effekcie oraz środowisko uruchomieniowe oparte na włóknach w OCaml 5
obniżają ten koszt, ale cenę pełnej maszynerii efektów płacą nawet operacje,
które nigdy faktycznie nie wznawiają wykonania.

Empiryczna obserwacja, która ukształtowała projekt języka Verum, brzmi: w
rzeczywistym kodzie **przytłaczająca większość operacji „efektowych” to zwykła
iniekcja zależności.** „Daj mi `Logger`.” „Daj mi `Database`.” „Daj mi `Clock`.”
Te wywołania nie chcą przechwytywać swojej kontynuacji. Potrzebują wywołania
przez tablicę wirtualną (vtable) oraz możliwości podmiany na atrapę w testach.

### Kompromis wybrany przez Verum {#the-tradeoff-verum-makes}

System kontekstów w Verum obsługuje ten typowy przypadek za pomocą mechanizmu,
który każdy programista systemowy już rozumie:

| Wymiar                | Efekty algebraiczne (Koka, Effekt, OCaml 5)     | Konteksty Verum (`using [...]`)                  |
|-----------------------|-------------------------------------------------|--------------------------------------------------|
| **Siła wyrazu**       | Handlery mogą wywołać `resume`, `abort`, wielokrotnie wznawiać | Zwykłe wywołanie wirtualne; brak wznawiania      |
| **Kompilacja**        | Przekazywanie dowodów / CPS / przełączanie stosu włókien | Wywołanie vtable względem pamięci lokalnej zadania |
| **Koszt wywołania**   | Dziesiątki nanosekund nawet dla trywialnych operacji | ~5–30 ns dynamicznie, zero po monomorfizacji     |
| **Model kosztów**     | Każda operacja efektowa może zawiesić wykonanie | Koszt wywołania funkcji, niezależny od liczby operacji |
| **Testowanie**        | Podmiana handlera                               | Podmiana dostawcy (`provide X = mock`)           |
| **Interakcja z async**| Efekty wchłaniają asynchroniczność             | Async ortogonalny do kontekstów, czysta kompozycja |
| **Model mentalny**    | Nauka algebry handlerów / wolnych monad         | „To DI ze składnią na poziomie języka”           |

Dla pozostałych **5 % przypadków**, w których reinterpretacja *jest* istotą
— niedeterministycznego przeszukiwania, programowania probabilistycznego,
parserów z nawrotami, przeszukiwania dowodów — Verum oferuje metaprogramowanie,
kombinatory taktyk oraz jawne kontynuacje (`async`/`await`, generatory w stylu
współprogramów). Żadne z nich nie nakłada narzutu w czasie wykonania na każdą
funkcję w programie.

### Co to oznacza w praktyce {#what-this-means-in-practice}

- **Wywołanie `Logger.info` to wywołanie przez vtable**, a nie punkt zawieszenia.
- **Dostawcy kontekstów komponują się przez zasięg leksykalny**, a nie przez
  piętrzące się handlery.
- **Dodanie kontekstu do sygnatury funkcji nie zmienia jej ABI** poza dodaniem
  wymagania uprawnienia; kształt wygenerowanej ścieżki kodu pozostaje taki sam.
- **DI czasu kompilacji i czasu wykonania współdzielą jedną składnię** —
  `using [...]` w obu przypadkach. Systemy efektów nie łączą w ten sposób
  metaprogramowania czasu kompilacji z DI czasu wykonania.

Jeśli przechodzisz z Koki lub OCaml 5, zmiana mentalna polega na tym, że:
**konteksty Verum robią mniej z założenia.** Tracisz `resume`. Zyskujesz
model kosztów, który pozostaje płaski wraz ze wzrostem programu, możliwość
przekazania stosu kontekstów do `spawn` tak, aby po prostu działało, oraz pełną
algebrę iniekcji zależności bez całej ceremonii frameworków, którą języki bez
mechanizmu DI na poziomie języka muszą dokładać na wierzchu.

## Gramatyka {#grammar}

Z [dokumentacji gramatyki](/pl/docs/reference/grammar-ebnf):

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

## Przykład praktyczny — spięcie serwisu WWW {#worked-example-wiring-a-web-service}

Typowy punkt wejścia najwyższego poziomu nakłada warstwowo wszystkie konteksty
raz. Poniższy kod jest szkicem strukturalnym, a nie samodzielnym programem:
`ConsoleLogger`, `PrometheusMetrics`, `HttpServer`, `Request`/`Response` oraz
`ok_response` dostarcza aplikacja — `core` zawiera `PgConfig`, `PgAdapter`,
`LogLevel` oraz `SystemClock` (przez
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

Postać wielokrotnego `provide` przyjmuje wiązania oddzielone przecinkami oraz
OBOWIĄZKOWY blok — wiązania znajdują się w zakresie tego bloku i nigdzie
indziej. Pojedyncze wiązanie może używać `provide X = v;`, aby obowiązywać do
końca otaczającego zakresu, lub `provide X = v { ... }`.

Funkcja `handle` deklaruje w swojej sygnaturze każde uprawnienie, którego
potrzebuje. Wywołanie operacji kontekstu lub funkcji wymagającej kontekstu bez
zadeklarowania wymaganego uprawnienia (albo dostarczenia go przez `provide`)
zostaje odrzucone z błędem `error<E613>: context 'Database' used but not declared in
function signature`.

Zobowiązanie propaguje się dalej. Wywołanie `handle(req)` z funkcji, która
nie deklaruje żadnych kontekstów, zostaje odrzucone:

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

Zadeklarowanie *innego* kontekstu również nie spełnia tego wymagania — kontrola
porównuje nazwy, a nie obecność klauzuli `using`. Wymaganie nie może więc
zostać zgubione przez opakowanie wywołania w funkcję, co musi być spełnione,
aby „brak ukrytego stanu” miał rzeczywistą wartość.

Testy podstawiają atrapę (mock):

```verum
@test
async fn test_handler() {
    // Kilka kontekstów naraz: wiązania oddzielone przecinkami, JEDEN blok.
    // `in` ogranicza zakres POJEDYNCZEGO wiązania i nie łączy się łańcuchowo.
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

:::note{title="Które z tych czterech są wbudowane, a które piszesz samodzielnie"}
`core/` dostarcza standardowe konteksty czasu wykonania — `Logger`, `Clock`,
`Database`, `Metrics` oraz pięć innych w `core/context/standard.vr`, a także
`Random` w `core/context/random.vr` (wraz z 24 kolejnymi kontekstami dziedzinowymi
i metakontekstami w pozostałej części `core/`) — oraz jedną z powyższych atrap
testowych: `NullLogger` (`core/base/log.vr`). Pozostałe trzy definiujesz
samodzielnie pod schemat swojej aplikacji:

```verum
// Trzy typy podstawiane w przykładzie są deklarowane przez test, a nie przez core.
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

Bez frameworka do mockowania. Bez kontenera DI. Konteksty to deklarowane
interfejsy uprawnień (nie zwykłe typy wartościowe); `provide` wiąże
konkretną implementację dla zakresu leksykalnego, a resztą zajmuje się
kompilator.

Pełna implementacja w [Samouczku serwisu HTTP](/pl/docs/tutorials/http-service).

## Zobacz także {#see-also}

- **[Stdlib → context](/pl/docs/stdlib/context)** — typy `Provider`, `Scope`
  oraz `ContextError`.
- **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** —
  jak konteksty przepływają między zadaniami.
- **[Architektura → środowisko wykonania (θ+)](/pl/docs/architecture/execution-environment)**
  — jak kontekst współdziała z pamięcią, odzyskiwaniem i współbieżnością.
- **[Architektura → poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers)**
  — jak środowisko uruchomieniowe implementuje pamięć lokalną zadania.
- **[Samouczek serwisu HTTP](/pl/docs/tutorials/http-service)** — kompletne
  wstrzykiwanie kontekstów i testowanie z atrapami w serwisie HTTP.
- **[Księga przepisów → stan współdzielony](/pl/docs/cookbook/shared-state)** —
  kiedy właściwym rozwiązaniem jest kontekst opakowany w `Mutex`.
