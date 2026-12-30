---
sidebar_position: 1
title: async
description: Futures, zadania, kanały, strumienie, timery, nursery, select, pomocnicze funkcje równoległe.
status: partial
status_detail: "Pokrycie testami zgodności zależy od API i backendu. Niektóre programy asynchroniczne kompilują się i działają natywnie, ale nie dowodzi to równorzędności dla każdego egzekutora, terminu (deadline), ścieżki anulowania czy zwalniania zasobów. Sekwencja LocalExecutor opisana na tej stronie wywołuje panikę, gdy tylko otrzyma zadanie do wykonania, a block_on również zawodzi; spawn wraz z oczekiwaniem na uchwyt działa — zobacz sekcję LocalExecutor."
locale: "pl"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/pl/docs/stdlib/async"
---

# `core.async` — Wykonanie asynchroniczne {#core-async-asynchronous-execution}

**Weryfikacje backendów:** testy HTTP w interpreterze obejmują
odpowiedzi binarne, terminy (deadlines) dla nagłówków, anulowanie przed odczytem oraz
łączny termin dla powoli napływających nagłówków. Ta sama pełna ścieżka HTTP
nie ma natywnej walidacji AOT. Testy natywne obejmują powodzenie chętnych (eager)
procedur obsługi, typowane błędy oraz przechwycone paniki; nie dowodzą one
ogólnej poprawności anulowania ani zwalniania zasobów. Zobacz
[chętna ewaluacja asynchroniczna](/pl/docs/language/async-concurrency#async-functions)
oraz [czas życia strażnika](/pl/docs/language/async-concurrency#mutex-rwlock).

Pełny zestaw narzędzi asynchronicznych w **Pierścieniu 3 (`runtime`)**: protokół `Future`, egzekutory, kanały, strumienie
asynchroniczne, timery i interwały, współbieżność strukturalna (`nursery`), wyścigi (`select`), protokoły asynchronicznego we/wy,
granice paniki, diagnostyka, wyłączniki automatyczne (circuit breakers), polityki ponawiania oraz pomocnicze funkcje równoległe.

## Wybór prymitywu asynchronicznego {#choosing-an-async-primitive}

Zacznij od wysokopoziomowego prymitywu odpowiadającego Twojemu wzorcowi koordynacji; po `Poll<T>` i `Waker` poniżej sięgaj dopiero wtedy, gdy implementujesz własne obiekty future lub strumienie.

| Potrzeba | Użyj | Moduł |
|---|---|---|
| Pojedyncza operacja asynchroniczna | `async fn` + `.await` | Konstrukcja wbudowana w język + `core.async.future` |
| Współbieżne zadania potomne ograniczone do zakresu | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| Odłączone zadanie w tle | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| Przekazywanie komunikatów punkt-punkt (MPSC / ograniczone) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| Rozgłaszanie zdarzeń jeden-do-wielu | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| Wyścig wielu gałęzi asynchronicznych | `select { ... }` / `Either<A, B>` | `core.async.select` |
| Asynchroniczna sekwencja wartości | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| Ograniczenie współbieżnych operacji | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| Uśpienie, limit czasu lub cykliczne tyknięcie | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| Izolacja panik wewnątrz jawnego obiektu future | `panic_safe(future)` | `core.async.panic_fence` |

## Szybki start {#quick-start}

Pisz `async fn` oraz `.await` bezpośrednio albo składaj typowane maszyny stanów `Poll<T>`, gdy implementujesz własne obiekty future:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## Status modułów {#module-status}

Każdy moduł `core.async.*` posiada jawny status zgodności
opisujący zmierzone pokrycie i zakres backendowy danej powierzchni API.
Status stanowi tabelę prawdy dla powierzchni API modułu w zakresie
przetestowanym przez `core-tests/async/<module>/` zarówno w `verum test
--interp` (interpreter VBC Poziomu 0), jak i w `verum test --aot` (LLVM AOT
Poziomu 1, `--test-threads 1`).

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, plus próg pokrycia wyznaczony przez inwentarz zgodności dla najwyższej oceny: prawa algebraiczne przypięte testami własnościowymi, zweryfikowana integracja między modułami biblioteki standardowej oraz wdrożone lub rozpisane wnioski z audytu modułu. Ukończenie wymaga także testów end-to-end zarówno w interpreterze, jak i w natywnym backendzie AOT; sam status **stable** tego nie implikuje. |
| **stable** | Pokryty zestaw testów przechodzi w interpreterze. Pokrycie natywne musi być podane osobno; ten status nie ustanawia równorzędności backendów. Zobacz [wspólną konwencję statusów](./status-convention.md#status-keywords). |
| **partial** | Zmierzone pokrycie dotyczy tylko podzbioru API. Przed użyciem należy zapoznać się z ograniczeniami specyficznymi dla backendu; sam przechodzący lub nieoznaczony jako ignorowany test nie stanowi gwarancji bezpieczeństwa produkcyjnego. |
| **regression-only** | Moduł jest zablokowany przez nadrzędne defekty na poziomie biblioteki standardowej lub języka. Testy publicznego API nie przechodzą; jedynie testy regresji oznaczone `@ignore` dokumentują znane objawy awarii. Unikać w produkcji. |
| **undocumented** | Dokumentacja w tym opisie jest wiążąca, ale moduł nie jest podpięty do zestawu testów zgodności `core-tests/`; szczegóły działania w czasie wykonania należy sprawdzić w deklaracjach źródłowych. |
| **unverified** | Zestaw testów zgodności nie został uruchomiony dla tego modułu, więc żaden wpis w tym wierszu nie jest wynikiem pomiaru. W odróżnieniu od **undocumented**: moduł JEST podpięty do `core-tests/`, ale w inwentarzu zgodności nie zapisano żadnego wyniku. |

| Moduł | Status | Zestaw testów zgodności |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — testy jednostkowe, własnościowe, integracyjne oraz regresyjne jako zabezpieczenia pokrywają algebrę dwustanową. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` porównuje adres danych oraz dwa wywołania zwrotne budzenia. Klon jest równy swojemu źródłu. Dwie niezależnie utworzone wartości `noop_waker()` mogą okazać się nierówne w interpreterze. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — konstrukcja, warianty `SelectResult` oraz współdziałanie z `Maybe`. Samonapędzające się futures mogą zwracać wartość posiadaną lub referencję utrzymywaną dla wywołującego. Generyczne `join` i `select` mają dodatkowe ograniczenia własności. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — warianty `BackoffStrategy`, pokrycie dopasowania oraz generatory opóźnień z losowym rozrzutem (jitter) w `Backoff` (`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`) oparte na `random_u64` przechodzą w trybie `--interp`. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — identyfikatory zadań oraz algebra błędów złączenia (join-error) mają ukierunkowane pokrycie; pełne wykonanie przez harmonogram pozostaje ograniczone przez integrację ze środowiskiem uruchomieniowym. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — warianty cyklu życia `TaskLifecycleState`, partycjonowanie, klasyfikacja stanów końcowych oraz histogramy `List`. Czysty moduł typów danych — brak zależności od środowiska uruchomieniowego. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — oczekujący obserwator może podmienić swój waker lub wyrejestrować się przy usunięciu (drop). Anulowanie budzi zarejestrowanych obserwatorów i publikuje powód przed wywołaniem funkcji zwrotnych. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — algebra wariantów `TrySendError` i `TryRecvError`, odzyskiwanie ładunku oraz klasyfikacja sygnałów ponowienia. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` oraz współdziałanie z `Maybe`. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` oraz ewidencja wyników wyścigów. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — polityki `NurseryErrorBehavior` oraz porządkowanie priorytetu/ważności. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, porządkowanie `Priority` oraz klasyfikacja restartów. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — cykl życia wyłącznika `CircuitState` (`Closed` → `Open` → `HalfOpen` → `Closed`) oraz klasyfikacja prób. |
| `executor.vr`      | **partial** (powierzchnia konfiguracyjna) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — powierzchnia konfiguracyjna przechodzi w trybie `--interp`: konstrukcja `RuntimeBuilder`, jego settery i pełne łańcuchy budowniczych, predefiniowane profile `AsyncRuntimeConfig` (`default` / `cpu_bound` / `io_bound`) oraz powierzchnia setterów, zbiorcze kontenery budowniczych i prawa algebraiczne spełniane przez profile. Pełne przebiegi `block_on(future)` na żywo nie mają równorzędności w natywnym środowisku uruchomieniowym. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — zestawy testów jednostkowych, własnościowych, integracyjnych i regresyjnych przechodzą w trybie `--interp`, obejmując prawa `size_hint` na granicach empty / once / repeat, trwałość wyczerpania w pętli odpytywania, kończenie sterowane generatorem przez `stream_from_fn`, opróżnianie `List` za pomocą ręcznego sterownika odpytywania oraz klonowanie elementów generycznych. Pokrycie łańcuchowych adapterów (`map` / `filter` / `take` składanych jeden na drugim) pozostaje częściowe z powodu ograniczonej dyspozycji `implement`. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — powiązany ze środowiskiem uruchomieniowym; wymaga pokrycia na stanowisku testowym egzekutora |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — powierzchnia konstrukcyjna dla `Sleep`, `SleepUntil` i `Delay`, podział `TimerInterval` na wariant natychmiastowy i pierwszego tyknięcia, przebiegi maszyn stanowych debounce i throttle, odrzucanie niemonotonicznego `Instant`, resetowanie i ponowne pozyskiwanie dla reprezentatywnych interwałów oraz równość `TimeoutError`. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — kompensacja dryftu blokującego `Interval.tick()`, konstruktory `AsyncInterval`, `reset()` oraz ograniczanie ujemnych okresów do zera; odpytywanie na żywo strumienia `AsyncInterval` wymaga aktywnego egzekutora. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — odpytywanie `AsyncRead`, `AsyncWrite`, `AsyncBufRead` oraz posiadanego `WriteFuture<W>` w stanach oczekiwania, częściowego postępu, `WriteZero` i błędów we/wy. |
| `parallel.vr` | **partial** (interpreter) | Funkcje pomocnicze dla kolekcji przetwarzają elementy w kolejności. Interpreter obsługuje przechwytywanie przez własność (owned captures) i odrzuca mutowalne przechwycenia ze stosu w funkcji odwiedzającej (visitor). [Testy kolekcji](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (interpreter) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — opakowanie jawnego future za pomocą `panic_safe(future)`. Oczekujące odpytywanie (pending poll) można ponowić. Gotowe odpytywanie zwraca `Result.Ok(value)`, a panika podczas wewnętrznego odpytywania zwraca `Result.Err(info)` z komunikatem i opcjonalną lokalizacją. Oba wyniki zamykają barierę (fence). Ponowne jej odpytanie wywołuje panikę. Bariera utrzymuje wewnętrzne future aż do własnego usunięcia, dzięki czemu gotowa wartość może je zapożyczać. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — kolejkowane pozyskiwanie, anulowanie, zwrot pozwolenia (permit) i zamykanie. |
| `async_iterator.vr`| **complete** (powierzchnia protokołu) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — testy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą w interpreterze. Obejmują podłączanie `AsyncIterator` i `IntoAsyncIterator`, typy generyczne z ograniczeniami protokołowymi (`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), ogólną (blanket) konwersję własną `IntoAsyncIterator`, projekcję typu stowarzyszonego `B.IntoAsyncIter` na granicach funkcji oraz sygnatury przebiegów `List<A: AsyncIterator>`. Ogólna implementacja `Stream`→`AsyncIterator` nie jest dostarczana; każdy typ o kształcie `Stream` posiada własną bezpośrednią implementację `AsyncIterator` w swoim module macierzystym. |
| `intrinsics.vr`    | **partial**  | [Testy odpytywania](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) pokrywają gotowe ładunki, oczekujące future oraz powiadomienie o wybudzeniu dostarczone przez wywołującego. Operacje `spawn` i `sleep` wymagają skonfigurowanego egzekutora. |

### Pokrycie backendów {#backend-coverage}

Podstawowy chętny (eager) program asynchroniczny kompiluje się do natywnego pliku wykonywalnego:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` tworzy natywny plik binarny, którego zarejestrowane wyjście to `async=42`.
Ten test kontrolny potwierdza podstawowe chętne wykonanie asynchroniczne, a nie pełną
poprawność egzekutora czy zwalniania zasobów.

Pozyskane pozwolenie (permit) semafora zużywa jedno miejsce. Jawne zwolnienie oraz wyjście
ze zakresu zwracają to miejsce dokładnie raz. Oczekujący pozyskują je w kolejności kolejki.
Jeśli powiadomiony oczekujący zostanie usunięty przed przejęciem pozwolenia, wybudzany jest
kolejny żywy oczekujący. Zamknięcie semafora wybudza oczekujących z błędem `SemaphoreError.Closed`.

## `Poll<T>` — algebra dwustanowa {#poll-the-two-state-algebra}

> **Status: partial.**
> Pokryty zestawami testów jednostkowych, własnościowych, integracyjnych oraz regresyjnych jako
> zabezpieczenia w interpreterze (`--interp`) i AOT (`--aot --test-threads 1`).
> Obejmuje prawa kształtu `Functor` (identyczność, złożenie, `Pending` jako element
> pochłaniający), izomorfizm z `Maybe` w obie strony oraz protokoły `Eq` / `Clone` /
> `Default` dla reprezentatywnej dziedziny ładunków `Int`.
> Zestaw testów zgodności:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

Podstawowa algebra stanów odpytywania (poll-state). Każda powierzchnia asynchroniczna w stdlib
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, sprawdzenia anulowania, …)
zwraca `Poll<T>` jako sygnał zakończenia na gorącej ścieżce.

```verum
public type Poll<T> is
    | Ready(T)      // obliczenie zakończone z wartością
    | Pending;      // nieukończone — wywołujący musi ponowić odpytywanie
```

### Predykaty {#predicates}

```verum
p.is_ready() -> Bool         // O(1), wstawiane (inlined)
p.is_pending() -> Bool       // O(1), wstawiane; is_ready ⊕ is_pending = true ∀ p
```

### Odwzorowanie funktorowe {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` jest elementem pochłaniającym: `Pending.map(f) == Pending` dla dowolnego
`f`; domknięcie nigdy nie jest wywoływane. `Ready(t).map(f)` materializuje
`Ready(f(t))`.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### Ekstrakcja {#extraction}

```verum
p.unwrap(self)            -> T                  // panikuje przy Pending
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` jest kanonicznym pomostem do `Maybe<T>`: `Ready(t) ↔ Some(t)`
oraz `Pending ↔ None`. Kierunek odwrotny zapewnia poniższa implementacja `From<Maybe<T>>`;
obie razem tworzą izomorfizm strukturalny między `Poll<T>` a `Maybe<T>` na obserwowalnej powierzchni.

### Konwersje {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **Konstruowanie `Poll.Ready`.** Dostarczona jest wyłącznie implementacja
> `From<Maybe<T>> for Poll<T>`, aby konwersja z `Maybe<U>` nigdy nie kolidowała
> z ogólną implementacją blankietową `From<T>`. Aby opakować konkretną wartość,
> napisz bezpośrednio `Poll.Ready(value)` — jest to jawne, jednoznaczne i obniżane
> bezpośrednio do konstruktora wariantu.

### `Poll<Result<T, E>>` — składanie wyników asynchronicznych {#poll-async-result-composition}

`map_ok` / `map_err` są zdefiniowane dla kształtu `Poll<Result<T, E>>`, dzięki czemu
funkcje asynchroniczne o `Output` równym `Result<T, E>` składają się bez
pośredniej destrukturyzacji.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // skrót dla Ready(Ok(t))
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // skrót dla Ready(Err(e))

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` pozostaje elementem pochłaniającym w obu gałęziach:
`Pending.map_ok(f) == Pending` oraz `Pending.map_err(f) == Pending`.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))` (bez ponownego opakowywania); symetrycznie
dla `map_err`.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### Implementacje protokołów {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // strukturalne na Ready/Pending
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### Prawa algebraiczne {#algebraic-laws}

Wszystkie przypięte w `core-tests/async/poll/property_test.vr`:

| Prawo | Sformułowanie |
|---|---|
| **Identyczność funktora** | `p.map(\|x\| x) == p` |
| **Złożenie funktora** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending pochłania map** | `Pending.map(f) == Pending` |
| **Przejście przez Maybe w obie strony** | `Poll.from(p.ready()) == p` |
| **Zachowanie gałęzi Result** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; symetrycznie dla `map_err` |
| **Zwrotność / symetria / przechodniość Eq** | standardowe prawa równości dla nośnika dwuwariantowego |
| **Niezmienniczość Default** | `Poll.default() = Pending` dla każdego typu ładunku |

### Dopasowanie wzorców {#pattern-matching}

`Poll<T>` jest wyczerpujące w dwóch gałęziach; w typowych złożonych wzorcach należy je
zagnieżdżać z `Maybe` lub `Result`:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## Protokół `Future` {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` wywołuje swoją funkcję zwrotną raz, gdy wejściowe future zwróci `Ready`.
Na przykład załóżmy, że `reading` zwraca `Pending` dwukrotnie, a następnie `Ready(41)`.
Jeśli `adjust` dodaje `32` do liczby całkowitej, `reading.map(adjust).await` zwraca `73`.

`FutureExt.block()` konsumuje future i odpytuje je z użyciem pustego wakera (no-op waker). Po
`Pending` ustępuje bieżącemu wątkowi i odpytuje ponownie. Należy używać go dla futures, które
robią postępy w kolejnych wywołaniach `poll`. Dla futures wymagających wybudzenia przez zdarzenie
I/O, timer lub kanał należy użyć środowiska uruchomieniowego async.

Future może zwrócić referencję dostarczoną przez wywołującego. Na przykład future przechowujące
`source: &Int` może zwracać `Pending`, aktualizując pole `Bool`, a następnie zwrócić
`Poll.Ready(self.source)`. Wywołujący musi utrzymać oryginalną liczbę całkowitą przy życiu
podczas korzystania z wyniku. Referencja do własnego pola skonsumowanego future lub do tymczasowego
kontekstu odpytywania nie może opuścić `block()`.

Gdy konkretne future zwraca referencję dostarczoną przez wywołującego, `.await`
zachowuje czas życia tej referencji poprzez `Pending` i `Ready`. Jeśli `poll` zwraca
`&self.value`, należy trzymać future w lokalnym wiązaniu. Referencji należy użyć przed
ponownym odpytaniem lub modyfikacją future.

W interpreterze oczekiwanie (`.await`) na tymczasowym future usuwa je (drop) raz, gdy
odpytywanie zwraca `Ready` lub rzuca wyjątek. Wywołujący otrzymuje oryginalną rzuconą wartość.
Oczekiwanie na nazwanym future utrzymuje je przy życiu, dopóki właściciel go nie usunie.

Oczekiwanie na parametrze typu `F: Future` wywołuje jego wybraną metodę `poll`.
Generyczna funkcja `async` może przekazać future dalej i zwrócić `F.Output`.
W przypadku wyniku zapożyczającego wartość wywołującego należy utrzymać tę wartość przy życiu aż do
ostatniego użycia wyniku. W kodzie natywnym dereferencja referencji przechwyconej przez
gałąź `select` może zwrócić jej adres.

Funkcja generyczna może ujawnić, na którym future oczekuje. Na przykład
`async fn finish<F: Future>(job: F) -> F.Output { job.await }` może zostać
zaimportowana i wywołana z future zwracającym referencję dostarczoną przez
wywołującego. Wywołujący potrzebuje dowodu, że wybrane `poll` zwraca tę
referencję. Wynik wskazujący do skonsumowanego future lub jego tymczasowego
kontekstu odpytywania otrzymuje `E312`. Funkcja, która zwraca wyłącznie osobną
wartość zapasową, może przyjąć to samo future bez odpytywania go.

Zaimportowana implementacja, której archiwum dostarcza jedynie deklarację `poll`,
może wywołać `E312` dla wyniku referencyjnego, w tym zwróconego przez
`Poll.Ready(self.source)`. Narzędzie sprawdzające potrzebuje źródła pochodzenia tej referencji.

### Fabryki {#factories}

```verum
ready(value) -> ReadyFuture<T>             // kończy natychmiastowo
pending<T>() -> PendingFuture<T>         // nigdy nie kończy
lazy(|| compute()) -> Lazy<F, T>           // odroczone domknięcie
```

### Kombinatory (dostępne także w `FutureExt`) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // dla dzieci zwracających Result<T, E>
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // szybkie niepowodzenie przy Err
select(fut1, fut2)             -> Select2                 // wygrywa pierwsze ukończone
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // zwycięzca; przegrany anulowany
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` odpytuje futures w kolejności wejściowej, aż jedno będzie
gotowe. Jego `value` oraz indeks liczony od zera `index` identyfikują zwycięzcę. Lista
`remaining` przekazuje pozostałe futures wywołującemu w ich pierwotnej kolejności.
Puste wejście zwraca `SelectError.EmptyInput`.

`core.async.select.try_first` oczekuje na każde future w kolejności wejściowej, aż jedno
zakończy się powodzeniem. Zwraca tę wartość i zwalnia nieodpytane futures. Jeśli każde
future zawiedzie, zwraca `TryFirstError.LastError` z ostatnim błędem. Puste wejście
zwraca `TryFirstError.EmptyInput`.

`try_join_all(futures).await` odpytuje dzieci w kolejności wejściowej. Gdy któreś dziecko
zwróci błąd, wywołanie natychmiast zwraca ten błąd i zwalnia pozostałe dzieci.
W razie powodzenia wartości pojawiają się w kolejności wejściowej, nawet jeśli późniejsze
dzieci skończą wcześniej. Puste wejście kończy się powodzeniem i zwraca pustą listę.

`join(left, right).await` zachowuje kolejność obu wejść. Jeśli każde dziecko
zwraca referencję dostarczoną przez wywołującego, para przechowuje te dwie referencje.
Obie referencje nadal wskazują na oryginalne liczby całkowite. Na przykład dereferencja
wyników dla wejść odnoszących się do `41` i `32` daje sumę `73`.

Oczekujące odpytywanie (pending poll) utrzymuje oba dzieci przy życiu. Gdy oba zakończą się w kolejnym
odpytaniu, `join` zwraca ich wyniki i zwalnia każde dziecko dokładnie raz. W przypadku `select`,
jeśli lewe dziecko oczekuje, a prawe dziecko zwraca `73`, wynikiem jest
`SelectResult.Right(73)`. Oba dzieci zostały zwolnione w chwili powrotu z tego odpytywania.

`core.async.future.select(left, right).await` odpytuje najpierw lewe dziecko.
Jeśli oba są gotowe, zwraca `SelectResult.Left` i usuwa prawe dziecko.
Zwycięskie dziecko może zwrócić referencję do wartości posiadanej przez wywołującego. Każde dziecko
musi utrzymywać referencje do własnych pól oraz do kontekstu odpytywania w obrębie swojego
`poll`. Jeśli narzędzie sprawdzające nie może ustalić tego czasu życia, wywołanie otrzymuje `E312`.

---

## Zadania {#tasks}

Interfejsy API zadań są zadeklarowane w
[`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr).
Uzyskaj `TaskId` za pomocą `Task.id()`, `JoinHandle.id()` lub `TaskId.new()` (jego
pole `public id: Int` można odczytać bezpośrednio lub przez `as_int()`), a
identyfikatory porównuj lub haszuj za pomocą `PartialEq`, `Eq`, `Hash` i `Debug`.
`JoinError` implementuje `PartialEq`, `Eq`, `Debug` oraz `Display`; jego przypadki
to `Cancelled` i `Panicked`.

| Operacja | Wynik / zachowanie |
| --- | --- |
| `spawn(future)` | `JoinHandle<F.Output>` dla dostarczonego future |
| `spawn_blocking(f)` | `JoinHandle<T>` dla funkcji blokującej zwracającej `T` |
| `spawn_detached(future)` | Uruchamia zadanie bez uchwytu złączenia (join handle) |
| `yield_now()` | `YieldNow`, future szeregowania kooperatywnego |
| `h.cancel()` | Zgłasza żądanie anulowania `JoinHandle` |
| `h.detach()` | Odłącza uchwyt, dzięki czemu zadanie działa dalej niezależnie |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | `Result<T, JoinError>` poprzez implementację `Future` dla uchwytu |

Blokująca funkcja zwrotna może przenieść posiadaną wartość do swojego wątku roboczego. Przekaż nazwaną
funkcję synchroniczną lub przekaż domknięcie `move` bezpośrednio do `spawn_blocking`.
Przechwycone wartości oraz wynik muszą implementować `Send`. Na przykład jeśli
`input` posiada rekord `Send` z polem `n` równym `74`, to
`spawn_blocking(move || { input.n + 3 })` tworzy uchwyt, który kończy się
z `Result.Ok(77)`. Przechwycenie referencji do zmiennej lokalnej wywołującego
nie przechodzi kontroli transferu.

Jego implementacja `Future` dodaje wynik złączenia: dla zadania o typie `T` równym
`Result<Value, WorkError>`, jego `Output` wynosi
`Result<Result<Value, WorkError>, JoinError>`. Błąd aplikacji i błąd złączenia
zajmują różne warstwy; `Cancelled` oraz `Panicked` nie mają ładunku.

**Znane ograniczenie:** słowo kluczowe `spawn` ma także ścieżkę kompilatorową dla
uchwytu zadania, która zwraca wynik ciała zadania bezpośrednio. Nie wolno zakładać istnienia
metod rekordu bibliotecznego ani `Future.Output` dla każdego uchwytu ze słowa kluczowego,
ani uzyskiwać ich przez dodanie adnotacji. Zobacz
[kontrakty ukończenia zadań](/pl/docs/cookbook/async-basics#task-results-and-join-errors)
przed umieszczaniem uchwytów w kolekcji lub w generycznym opakowaniu.

### `JoinSet<T>` — dynamiczna kolekcja zadań {#joinset-dynamic-task-collection}

Zaimportuj `JoinSet` jawnie z `core.async.task` (korzeń `core.async` go nie reeksportuje):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` SAM JEST future — `implement<T> Future for JoinSet<T>`
// z `Output = Result<T, JoinError>`. Oczekiwanie na niego zwraca PIERWSZE
// zakończone zadanie i usuwa je ze zbioru, więc warunkiem pętli jest
// niepustość zbioru. Nie ma metody `join_next`.
// Udostępnia także `len()`, `cancel_all()` oraz `detach_all()`.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // brak ładunku
    }
}
```

---

## Kanały {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

Każdy punkt końcowy jest afiniczny. Przeniesienie nadawcy do rekordu przenosi tego nadawcę do
rekordu. Wywołaj `tx.clone()`, gdy dwóch właścicieli potrzebuje wysyłać. Usunięcie jednego nadawcy
pozostawia jego odpowiedników połączonych. Po usunięciu ostatniego nadawcy odbiorca może
opróżnić zakolejkowane komunikaty, a następnie `try_recv()` zgłasza `TryRecvError.Disconnected`.
Usunięcie odbiorcy sprawia, że `try_send(value)` zwraca niewysłaną wartość w
`TrySendError.Disconnected(value)`.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // nieograniczony (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // alias w `core.async.channel`
bounded_channel<T>(cap)                                 // alias w `core.async.channel`

// API synchroniczne
tx.send(value)  -> Result<(), SendError<T>>               // blokuje (futex), gdy ograniczony jest pełny
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // z terminem (deadline)

// API asynchroniczne — oczekiwalne z przeciwciśnieniem (backpressure) opartym na wakerach
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; kończy się przy zamknięciu

// Inspekcja
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// Odbiorca (implementuje także Future<Output = Maybe<T>> i AsyncIterator<Item = T>)
rx.recv() -> Maybe<T>                                     // synchroniczne blokujące
rx.recv_fut() -> RecvFut<T>                               // jawne asynchroniczne Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // opróżnianie wsadowe do buf pod jedną blokadą
rx.recv_batch(max) -> List<T>                             // opróżnianie wsadowe zwracające List<T>
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver implementuje Stream<Item = T> — działa z `for await msg in rx { ... }`
// oraz ze wszystkimi kombinatorami StreamExt (map, filter, take itd.).
```

### Przeciwciśnienie asynchroniczne {#async-backpressure}

Punkt końcowy wysyłający można klonować. Punkt końcowy odbierający ma jednego właściciela
i można go przenosić. Kanał ograniczony przyjmuje `send_async(value)` natychmiast,
gdy ma wolne miejsce. Gotowe wysyłanie kończy się bez klonowania swojego wakera. Gdy
kolejka jest pełna, odpytywanie rejestruje waker nadawcy. Jeśli podczas rejestracji
zwolni się miejsce lub odbiorca zostanie zamknięty, nadawca planuje kolejne odpytywanie.
Usunięcie komunikatu budzi oczekujących nadawców w celu ponowienia próby. Usunięcie (drop)
oczekującego wysyłania usuwa jego rejestrację.

Każde wywołanie `rx.recv_fut()` tworzy future z własną rejestracją budzenia.
Kilka futures odbioru może oczekiwać na tym samym punkcie końcowym. Usunięcie jednego
anuluje jego oczekiwanie i pozostawia pozostałych czytelników zarejestrowanych. Ponowne
odpytanie oczekującego odbioru zastępuje jego waker. Zbuforowany komunikat jest dostarczany
raz, a zamknięty, opróżniony kanał zwraca `Maybe.None`. Obie ścieżki natychmiastowej gotowości
pomijają klonowanie wakera.

Zamknięcie odbiorcy budzi oczekujące operacje wysyłania. Kolejne odpytywanie zwraca
`Result.Err(SendError(value))` z oryginalną niewysłaną wartością. Referencja
przechowywana w komunikacie zachowuje czas życia wskazywanego obiektu. Komunikaty znajdujące się
już w kolejce pozostają dostępne dla odbiorcy. Synchroniczne
`send(value)` czeka na ten sam warunek pojemności za pomocą słowa oczekiwania systemu operacyjnego.

### Integracja z anulowaniem {#cancellation-integration}

Oba warianty asynchroniczne przyjmują parametr `&CancellationToken` poprzez
`*_cancellable` — w chwili wyzwolenia tokena future rozwiązuje się natychmiast
z wynikiem `Err(CancellationError)` lub `Err(CancellableSendError.Cancelled(..))`,
wyrejestrowuje swój waker i zwraca sterowanie. Wzorzec:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // kanał zamknięty
        Err(_)      => return,   // wyzwolono zatrzymanie (shutdown)
    },
    _ = idle_timeout.await => return,
}
```

### Jednorazowy — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

Każdy punkt końcowy ma jednego właściciela. `oneshot<T>()` synchronizuje publikację
(`OneshotSender.send`), zamknięcie przy usunięciu nadawcy (`Drop for OneshotSender<T>`),
odpytywanie odbiorcy (`Future for OneshotReceiver<T>`) oraz usunięcie odbiorcy
(`Drop for OneshotReceiver<T>`) pod pojedynczą blokadą stanu, dzięki czemu współbieżni
wywołujący nie mogą zaobserwować fałszywego `RecvError`, gdy nadawca publikuje wartość,
a wysłana wartość jest konsumowana co najwyżej raz. Usunięcie nadawcy bez wysłania budzi
oczekującego odbiorcę z `Err(RecvError)`. Jeśli odbiorca został już usunięty,
`send(value)` zwraca niewysłaną wartość w `Err(value)`. Usunięcie
`OneshotReceiver` natychmiast zwalnia zarówno dowolny oczekujący waker, jak i każdą
nieskonsumowaną wysłaną wartość, a wszystkie wywołania zwrotne wakera oraz zwalnianie ładunku
lub wakera wykonują się poza strażnikiem muteksu.

### Rozgłoszeniowy (MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// Nadawca
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // zwraca liczbę słuchaczy
tx.clone() -> BroadcastSender<T>                           // wielu producentów
tx.subscribe() -> BroadcastReceiver<T>                     // nowy odbiorca startujący od teraz
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// Odbiorca — implementuje Future ORAZ Stream
rx.recv() -> BroadcastRecv<T>                              // oczekiwalne future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### Polityki opóźnień — `LagPolicy` {#lag-policies-lagpolicy}

Odbiorca stosuje swoją politykę opóźnień przy kolejnym odpytaniu lub wywołaniu `try_recv()`,
gdy bufor pierścieniowy nadpisał nieodczytany komunikat.

| Wariant | Semantyka |
|---|---|
| `LagTolerant` (domyślna) | Zwraca `BroadcastRecvError.Lagged(n)`; przechodzi do najstarszego dostępnego komunikatu. |
| `DropOldest` | Przechodzi bezgłośnie naprzód; nigdy nie zwraca `Lagged`. Nadawcy nigdy nie blokują. |
| `DropSlowReceiver` | Zamyka tę subskrypcję i jednorazowo zmniejsza licznik aktywnych odbiorców. Kolejne próby odbioru zwracają `Closed`. |

Każdy punkt końcowy jest afiniczny. Przypisanie go do nowego wiązania przenosi uchwyt.
Wywołaj `tx.clone()`, aby utworzyć drugiego producenta, oraz `tx.subscribe()`, aby utworzyć
odbiorcę z własnym kursorem. Nowy odbiorca rozpoczyna od bieżącej pozycji publikacji.

Każdy odbiór pobiera typowaną kopię opublikowanej wartości. Czytelnicy `Text` są właścicielami
swojego tekstu, a kopie `Shared<T>` zachowują tę samą alokację. Aby rozdzielić dostęp do
obiektu afinicznego, opublikuj uchwyt `Shared<T>` do niego. Odczyt nieopakowanej wartości
afinicznej z kanału rozgłoszeniowego nie przechodzi kontroli własności.

`BroadcastReceiver<T>` implementuje zarówno `Future<Output = Result<T, BroadcastRecvError>>`
(bezpośrednie `.await`), jak i `Stream<Item = Result<T, BroadcastRecvError>>` (pętle `for-await`
oraz kombinatory). Usunięcie ostatniego nadawcy zamyka kanał i budzi oczekujących
odbiorców. Każdy odbiorca może opróżnić pozostałe wartości przed zaobserwowaniem
`Closed`. Wakery uruchamiają się po zwolnieniu przez kanał jego blokad publikacji i rejestracji.

---

## Strumienie {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
};
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` tworzy future dla następnego elementu. Po oczekującym odpytaniu
usunięcie tego future zwalnia jego zapożyczenie strumienia. Nowe future może wznowić odpytywanie
tego samego strumienia.

### Fabryki {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // wymaga I: Iterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // nieskończony (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // lekki obiekt zastępczy strumienia; dla interwałów czasowych użyj core.async.interval.interval(Duration)
```

`once_future(fut)` dalej odpytuje to samo future po `Pending`. Zwraca jeden element po
zakończeniu. Kolejne odpytywania zwracają koniec strumienia. Dostarczone future pozostaje żywe
aż do usunięcia strumienia.

`stream_repeat_n(item, n)` wywołuje `clone()` dla pierwszych `n - 1` elementów, a przy
ostatnim odpytaniu przenosi przechowaną wartość na zewnątrz. Niedodatnia liczba powtórzeń daje
pusty strumień z dokładną podpowiedzią rozmiaru (size hint) równą zero.

`stream_unfold(initial, step)` wywołuje `step` z bieżącym stanem i odpytuje
zwrócone przez niego future. `Maybe.Some((item, next_state))` zwraca element i zapisuje
kolejny stan. Każdy kursor zachowuje własny krok pomiędzy `Pending`.
Usunięcie kursora usuwa również jego oczekujący krok. Gdy krok zwróci `Maybe.None`,
kolejne odpytywania zgłaszają wyczerpanie bez ponownego wywoływania fabryki.

### Adaptery (zwracają nowe strumienie) {#adapters-return-new-streams}

`first.chain(second)` przyjmuje dwa typy strumieni o tym samym typie elementu. Gdy
pierwszy strumień zwraca `Pending`, drugi strumień pozostaje bezczynny. Usunięcie adaptera
w tym momencie zwalnia oba kursory. Gdy pierwszy strumień zgłosi wyczerpanie,
adapter usuwa go i w tym samym wywołaniu odpytuje drugi.

Strumień z podglądem (peekable) przechowuje gotowy element, dopóki `poll_next` nie przekaże go wywołującemu.
Wielokrotne wywołania `peek` zapożyczają ten sam element. Usunięcie kursora zwalnia
zbuforowany element. Kursor zapamiętuje również koniec strumienia. Po `Pending` kolejne
wywołanie `peek` ponownie odpytuje źródło.

`then(make)` odpytuje po jednym odwzorowanym future naraz. Jeśli to future zwróci `Pending`,
kolejne odpytywanie wznawia je przed zażądaniem następnego elementu źródłowego. Usunięcie adaptera zwalnia jego oczekujące future.

Oczekujące źródło pozostawia licznik pominięć bez zmian. Dla wejścia `3`, `5`, `7`, `9`,
`skip(2)` zwraca `7` oraz `9`. Predykat `skip_while`, który sprawdza, czy element jest
poniżej `6`, bada `3`, `5` oraz `7`. Zwraca `7` i `9` i kończy po
trzech wywołaniach predykatu.

`intersperse(separator)` zwraca klon separatora pomiędzy sąsiednimi
elementami. Dla źródła, które zwraca `2`, robi przerwę, a następnie zwraca `3` i `5`, użycie
`0` jako separatora daje `2, 0, 3, 0, 5`. Po zwróceniu separatora
adapter przechowuje kolejny element, dopóki wywołujący nie odpyta ponownie lub nie usunie kursora.

`fuse()` usuwa swoje źródło przy pierwszym końcu strumienia. Kolejne odpytywania zwracają
natychmiast `Poll.Ready(Maybe.None)`. Usunięcie kursora, gdy jego źródło
oczekuje, również zwalnia źródło.

`filter`, `take_while`, `find`, `any` oraz `all` przekazują każdy dostępny element do predykatu przez referencję współdzieloną. Oczekujące źródło pozostawia predykat nietknięty. Dla strumienia `41`, `6` i `8` predykat parzystości sprawia, że `filter` zwraca `6` i `8` w tej kolejności. Dla tego samego wejścia `find` zwraca `6` po zbadaniu dwóch elementów. `take_while` zatrzymuje się na `41`, a kolejne odpytywania nie wywołują już predykatu.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` wywołuje `into_stream()` raz dla każdego zewnętrznego elementu. Utrzymuje wewnętrzny kursor poprzez `Pending` i odpytuje go do końca przed przejściem do zewnętrznego strumienia. Usunięcie adaptera usuwa także jego aktywny wewnętrzny kursor. `flat_map(f)` stosuje `f` do każdego zewnętrznego elementu, konwertuje wynik na strumień i utrzymuje ten kursor poprzez `Pending`.

`inspect` obserwuje każdy gotowy element, a następnie przekazuje go bez zmian. Dla wejść `2`, `3` i `5` funkcja zwrotna `scan`, która zaczyna od `10`, dodaje każdy element i zwraca `Maybe.Some(total)`, daje wyniki `12`, `15` oraz `20`. Oczekujące odpytywanie źródła pozostawia obie funkcje zwrotne bezczynne.

`buffered(capacity)` wyprzedza odczyt maksymalnie o `capacity` elementów i zwraca je w
kolejności źródłowej. Pojemność musi być dodatnia. Jeśli źródło zwróci `Pending`,
adapter nadal może zwrócić zbuforowany element. Opróżnia bufor przed
zgłoszeniem końca strumienia.

`StreamExt` nie posiada metod `buffer_unordered` ani `timeout_each`. Aby uzyskać limit czasu
dla pojedynczego elementu, należy opakować każde future w `timeout`.

### Konsumenci (końcowi) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` zwraca future `StreamNext<Self>`, którego `Output`
to `Maybe<Self.Item>` (w `StreamExt` nie ma metody `try_next`; dla strumieni
zawodnych dopasuj `Result<T, E>` zwracany wewnątrz `Maybe.Some`).

`for_each_concurrent(limit, f)` zwraca future, które wywołuje `f` dla każdego elementu
i odpytuje powstałe futures. Każde musi zwracać `()`. Użyj `Maybe.Some(n)`
z dodatnim `n`, aby ograniczyć liczbę nieukończonych futures. `Maybe.None`
pozostawia tę liczbę nieograniczoną.

Jeśli źródło zwraca `Pending`, konsument pozostaje w stanie oczekiwania nawet wtedy, gdy nie działają
żadne futures potomne. Kończy się, gdy źródło się skończy i wszystkie
dzieci zostaną ukończone. Przy niektórych funkcjach zwrotnych kompilator może odrzucać wielokrotne
wywołania `StreamForEachConcurrent.poll` błędem `E312`. Logika odpytywania znajduje się w
`core/async/stream.vr`.

### Przykład {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## Generatory {#generators}

Konstruktory w `core.async.generator` wytwarzają elementy na żądanie. Wszystkie
synchroniczne typy generatorów (`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>` oraz
`SuccessorGenerator<T, F>`) implementują zarówno `Iterator`, jak i `IntoIterator`,
dzięki czemu można ich używać bezpośrednio w pętlach `for`. Synchroniczna
funkcja zwrotna przekazana do `Generator.from_fn` lub `generator_from_fn` zwraca kolejne
`Maybe.Some(item)`. Pierwsze `Maybe.None` zwalnia funkcję zwrotną wraz z jej przechwyceniami.
`AsyncGenerator.from_fn` przyjmuje funkcję zwrotną odpytywania o sygnaturze
`fn(&mut Context) -> Poll<Maybe<T>>`. Otrzymuje ona kontekst wywołującego przy każdym
odpytaniu. `Pending` utrzymuje funkcję zwrotną przy życiu, a `Ready(None)` kończy strumień.
`close()` zwalnia aktywną funkcję zwrotną wcześniej. Kolejne odpytywania zgłaszają wyczerpanie.

| Konstruktor | Sekwencja |
| --- | --- |
| `generator_range(start, end)` | Liczby całkowite od `start` aż do wyłączonego `end`. Pusty lub malejący zakres nie zwraca żadnych elementów. |
| `generator_repeat(value)` | Klony ziarna aż do zwolnienia go przez `close()`. |
| `generator_successors(first, step)` | Ziarno, a następnie kolejne wyniki `step`. Element implementuje `Copy`, a funkcja zwrotna przyjmuje go przez wartość. |
| `generator_unfold(initial, step)` | Każde wywołanie przejmuje własność stanu i zwraca `(item, next_state)`. Pozwala to na stan afiniczny. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` zwraca 15. Pętla `for` może napędzać iterator zawierający funkcję zwrotną
przez wiele elementów. Dwa osobne wyrażenia `next()` na tej samej
zmiennej lokalnej przechowującej funkcję zwrotną mogą zostać odrzucone podczas sprawdzania czasu życia, nawet dla
nazwanej funkcji bez przechwyceń.

W przypadku generatora zakresowego łączenie `filter` i `map` może zawieść podczas wyszukiwania
metod. Zbieranie adaptera `take` do listy może zawieść w interpreterze
podczas rozwiązywania `FromIterator`.

### Składnia funkcji generatorowych {#generator-function-syntax}

Funkcje generatorowe deklarowane za pomocą `fn*` używają zawieszanej ramki językowej.
Interpreter kodu bajtowego może odrzucić pierwsze wznowienie funkcji takiej jak
`fn* numbers(seed: Int) -> Int { yield seed; }` z błędem
`incompatible owned parameter calling conventions`. Powyższe konstruktory oparte na funkcjach zwrotnych
działają poprzez zwykłe metody iteratorów i strumieni. [Składnia i przykłady
generatorów](/pl/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — generator synchroniczny; zwraca `Iterator<Item=T>`.
- `async fn* name(...) -> T` — generator asynchroniczny; zwraca `AsyncIterator<Item=T>` (`Stream<T>`).

Wewnątrz generatora:

```verum
yield value;                // wyemituj
// `return` (bez wartości) kończy generator
```

Generatory asynchroniczne obsługują `.await`:

```verum
// `Http.get_streaming` oraz `body.next_chunk()` nie istnieją —
// `Response` przechowuje swoje ciało jako pole `List<Byte>`, a odpowiedź jest
// w pełni odebrana, zanim ją otrzymasz. Jedyne `.await`, jakiego może użyć
// generator, to samo żądanie.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — współbieżność strukturalna {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // nazwa pola odpowiada składni powierzchniowej
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // błąd pojedynczego zadania
    | Multiple(List<Heap<Error>>)            // WaitAll zebrał wiele błędów
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// Budowniczy (Builder)
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // alias dla new
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// Zakresowe funkcje biblioteki standardowej:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` przekazuje funkcji zwrotnej `Shared<Nursery>`. Wywołaj
`scope.get().try_spawn(future)`, aby przesłać zadanie potomne do aktywnego środowiska uruchomieniowego.
Future oraz jego wynik muszą spełniać `Send`. Udane wywołanie zwraca
`TaskHandle<T>` do oczekiwania na wynik lub zgłoszenia anulowania za pomocą
`abort()`. Usunięcie tego uchwytu pozostawia odpowiedzialność za zadanie potomne po stronie nursery.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

Wszystkie kopie uchwytu obserwują ten sam stan przyjmowania zadań. Po normalnym
zakończeniu zakresu `try_spawn` zwraca `NurseryError.Closed`. Anulowanie
zwraca `NurseryError.Cancelled`. Osiągnięcie skonfigurowanego limitu współbieżności
zwraca `NurseryError.TaskLimitExceeded { limit, attempted }`. Metoda pomocnicza `spawn`
wywołuje panikę przy tych błędach.

### Termin (deadline) dla leksykalnego nursery {#a-deadline-on-a-lexical-nursery}

W interpreterze ta funkcja zwraca 504. Śpiące zadanie zostaje przerwane w najbliższym punkcie zawieszenia, a nursery czeka na nie przed powrotem. Budżet wykorzystuje całkowite milisekundy. Operacja blokująca może wydłużyć oczekiwanie.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### Gwarancje {#guarantees}

- Funkcje zakresowe czekają, aż każdy przyjęty producent zakończy pracę, zawiedzie lub
  potwierdzi anulowanie. Usunięcie bezpośrednio posiadanego `Nursery` zgłasza
  anulowanie dla pozostałych zadań potomnych.
- `spawned_count()` zlicza przyjęcia. `pending_count()` oraz
  `completed_count()` odzwierciedlają zakończenie producentów niezależnie od
  konsumpcji wyników.
- `CancelAll` zgłasza anulowanie rodzeństwa przy pierwszym zaobserwowanym błędzie.
  `WaitAll` zbiera wszystkie błędy. `FailFast` zachowuje pierwszy zaobserwowany
  błąd, po czym anuluje i opróżnia pozostałe zadania potomne przed powrotem.
- Przekroczenie czasu rejestruje liczniki zadań oczekujących i ukończonych oraz rozpoczyna anulowanie.
  Funkcje zakresowe czekają następnie na wycofanie się pozostałych producentów.
- Tworzone zadania dziedziczą stos kontekstów.

---

## Anulowanie {#cancellation}

Kooperatywne anulowanie jest zaimplementowane w `core.async.cancellation`.
Anulowane zadanie działa dalej, dopóki nie trafi na *punkt anulowania* —
`.await` na future świadomym anulowania, jawne sprawdzenie `throw_if_cancelled`
lub wyjście z `CancelScope`.

### Typy podstawowe {#core-types}

```verum
// Źródło flagi anulowania.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // konstruktor statyczny; źródło potomne propagujące z rodzica
  .token()     -> CancellationToken                  // uchwyt obserwatora (tanie klonowanie)
  .cancel()                                          // z domyślnym CancelReason.Cancelled
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// Uchwyt do obserwowania lub anulowania współdzielonej flagi.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // synchroniczny callback; wyrejestrowanie RAII
  .child_source() -> CancellationTokenSource          // drzewo propagacji
  .combine(&[t1, t2, ...]) -> CancellationToken       // agregacja any-of (funkcja statyczna)
  .with_timeout(Duration) -> CancellationToken        // auto-anulowanie (funkcja statyczna)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // wartownik; nigdy nie wyzwala
```

`CancellationTokenSource.token()` zwraca posiadanego obserwatora. Można zwrócić go razem z jego źródłem lub zatrzymać po wyjściu źródła z zakresu. Token zwracany przez `core.net.shutdown.GracefulShutdown.token()` (w [`core.net`](/pl/docs/stdlib/net), nie w `core.async.cancellation`) również współdzieli flagę bez zapożyczania kontrolera.

### Współdzielony stan — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` to publiczny rekord stanu atomowego współdzielony przez
`Shared<CancellationFlag>` pomiędzy wszystkimi obiektami `CancellationToken`,
`CancellationTokenSource` i `CancelScope` w grupie anulowania:

| Metoda | Sygnatura | Zachowanie |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | Tworzy aktywną (nieanulowaną) flagę z pustymi rejestrami oczekujących, wywołań zwrotnych i słabych potomków. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | Bezblokadowe sprawdzenie `Acquire` słowa stanu anulowania. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | Zwraca klon zwycięskiego powodu anulowania lub `Maybe.None`, dopóki flaga jest aktywna. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | Przechodzi jednokrotnie ze stanu aktywnego w anulowany, opróżnia oczekujących, synchroniczne wywołania zwrotne i słabe flagi potomne poza ich blokadami oraz zwraca `true` wyłącznie dla wygrywającego wywołującego. |

`CancellationToken` implementuje `Clone`. Oryginał i jego kopie współdzielą jedną flagę anulowania, również wtedy, gdy token jest kopiowany wewnątrz `Maybe<CancellationToken>`. Wywołanie `cancel()` na dowolnym z tych uchwytów sprawia, że `is_cancelled()` staje się prawdziwe dla wszystkich z nich. Osobne `CancellationToken.new()` ma własną flagę.

### Powody strukturalne {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` implementuje `Clone`, `Display`, `Debug`, `PartialEq` oraz `Eq`
i udostępnia `message(&self) -> Maybe<&Text>` oraz `is_timeout(&self) -> Bool`.
Dzieci anulowanego rodzica widzą `ParentCancelled` — nie własny
powód rodzica. Dzięki temu strukturalna identyfikowalność pozostaje jawna.

### Integracja z oczekiwaniem {#awaitable-integration}

`token.cancelled()` zwraca `CancelledFuture`, które kończy się z wartością
`CancelReason` tokena. Składaj z `select`:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

Wielokrotne oczekujące odpytywania z równoważnym wakerem utrzymują jedną rejestrację. Gdy zmieni się adres danych lub wywołanie zwrotne budzenia, kolejne odpytywanie zastępuje poprzedni waker. Anulowanie tokena budzi bieżący waker raz. Usunięcie oczekującego future usuwa jego rejestrację.

### Mostek dla synchronicznych wywołań zwrotnych — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... wykonaj pracę ...
// Usunięcie `reg` wyrejestrowuje PRZED wyzwoleniem anulowania. Jeśli anulowanie już
// nastąpiło, funkcja zwrotna wykonała się synchronicznie wewnątrz `register()`.
```

### Anulowanie zakresowe — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... praca ...
// Usunięcie `scope` anuluje `token` (chyba że wywołano `scope.dismiss()`).
```

Warianty zakresu:

```verum
CancelScope.new()                              // auto-anulowanie przy usunięciu (drop)
CancelScope.linked_to(&parent_token)           // wzorzec źródła potomnego
CancelScope.with_timeout(Duration)             // auto-anulowanie + limit czasu
scope.dismiss()                                // rezygnacja z anulowania przy usunięciu
scope.cancel()                                 // jawne
```

### Reguły propagacji (normatywne) {#propagation-rules-normative}

1. **Rodzic → dziecko**: `source.cancel()` propaguje się do każdego tokena powiązanego
   przez `child_source()` / `linked_to()`. Dzieci wyzwalają się z
   `CancelReason.ParentCancelled`.
2. **Łączenie (`combine`)**: tokeny z `CancellationToken.combine(&inputs)` wyzwalają się, gdy
   wyzwoli się dowolne z wejść.
3. **Idempotentność**: kolejne wywołania `cancel_with()` po anulowaniu są
   operacjami pustymi (no-op); wygrywa powód pierwszego wywołania.
4. **Zarejestrowane funkcje zwrotne i wakery** są opróżniane pod blokadą, a następnie
   wywoływane bez utrzymywania blokady (brak reentrancji).
5. **Usunięte rejestracje / futures** wyrejestrowują się automatycznie.

## Asynchroniczna subskrypcja sygnałów — `core.signal` {#async-signal-subscription-core-signal}

W systemach Linux i macOS `ctrl_c()`, `terminate()` oraz `hup()` czekają odpowiednio na sygnały SIGINT, SIGTERM i SIGHUP. Wszystkie trzy zwracają `Result<(), SignalStreamError>`. Usługi obsługujące kilka sygnałów zatrzymania mogą użyć zwróconego sygnału do podjęcia decyzji, czy przeładować konfigurację, czy zakończyć działanie.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

Aby otrzymywać powtarzające się powiadomienia, `signal_stream(&signals)?` tworzy `AsyncIterator` zwracający `Result<Signal, SignalStreamError>`. Każdy subskrybent może obserwować dostarczenie niezależnie, a nadejścia tego samego sygnału mogą ulegać scaleniu (coalesce). Zobacz [dokumentację subskrypcji sygnałów](./signal.md).

## Timery {#timers}

Monotoniczne timery asynchroniczne znajdują się w `core.async.timer`, a okresowe
typy interwałowe w `core.async.interval` (jak również `TimerInterval` w
`core.async.timer`).

### Uśpienie, opóźnienie i limit czasu (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

Zwróć uwagę, że **`delay` i `timeout` przyjmują najpierw `duration`, a dopiero potem `future`**:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### Struktury stanowe `Debounce` i `Throttle` (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` i `Throttle` to stanowe struktury kontroli tempa (a nie wolne
funkcje opakowujące pojedyncze future):

| Typ | Konstruktory i metody | Semantyka |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | Każde `trigger()` przesuwa termin o `delay`; `settled().await` kończy się, gdy upłynie `delay` bez nowszego wywołania. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | Dopuszcza co najwyżej jedną operację na `interval`; pierwsze wywołanie przechodzi natychmiast, kolejne czekają do `last_allowed + interval`. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // wykonuje się natychmiast przy pierwszym wywołaniu
    limiter.acquire().await;   // czeka do 100 ms po poprzednim wywołaniu
}
```

### Porównanie typów interwałów {#interval-types-comparison}

W `core.async` istnieją cztery typy interwałów dla różnych modeli wykonania —
wybierz ten, który pasuje do pętli blokującej, asynchronicznego `.tick().await`
albo komponowalnego `Stream`:

| Typ / Fabryka | Moduł | Kształt API | Zachowanie |
|---|---|---|---|
| `Interval` | `core.async.interval` | Blokujące `tick(&mut self) -> Int` | Usypia **wątek wywołujący** przez `Time.sleep`; zwraca liczbę upłyniętych okresów (`1` normalnie, `> 1` przy pominiętych tyknięciach) i nadrabia bez dryftu. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | Nieblokujący strumień zwracający `()` co `period` (ujemne okresy ograniczane do `0`); komponuje się z kombinatorami `StreamExt`. |
| `TimerInterval` | `core.async.timer` | Asynchroniczne `tick(&mut self).await -> Instant` | Metoda asynchroniczna zwracająca zaplanowany monotoniczny `Instant` każdego tyknięcia z użyciem `sleep_until`. Konstruktory: `TimerInterval.new(period)` i `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | Lekki obiekt zastępczy strumienia w milisekundach całkowitych, którego `poll_next` obecnie natychmiast zwraca `Poll.Ready(Maybe.Some(()))`; dla rzeczywistego odmierzania czasu wybieraj `core.async.interval.interval(Duration)` lub `TimerInterval`. |

### Interwały okresowe (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. Blokujący licznik wątku (zwraca liczbę upłyniętych tyknięć)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. Asynchroniczna metoda tyknięć (zwraca zaplanowany Instant)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. Licznik oparty na strumieniu (komponuje się ze StreamExt)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| Typ | Konstruktory i metody |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## Środowisko uruchomieniowe i egzekutor {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select` definiuje też alias `TimeoutError` dla `SelectTimeoutError`)
// ExecutionEnv znajduje się w `core.runtime.env` (`core.runtime`), a nie w `core.async.executor`.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // nie istnieje wariant z terminem (deadline)
```

Wewnątrz działającego `AsyncRuntime` wyrażenie `.await` na `Future` nadaje mu waker. Dopóki to future oczekuje, środowisko uruchomieniowe obsługuje zakolejkowane zadania oraz wymagalne timery. Zadanie może oczekiwać na `JoinHandle` swojego rodzeństwa natychmiast po jego utworzeniu. Poza zarejestrowanym środowiskiem uruchomieniowym oczekiwanie na samodzielne future dalej je odpytuje po kooperatywnych ustąpieniach (`yield`).

### Globalne funkcje pomocnicze {#global-helpers}

```verum
block_on(future) -> Output                 // samodzielna pętla odpytująca z noop_context(); nie wchodzi do AsyncRuntime
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

Jednowątkowy egzekutor dla futures `!Send`:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` nie przyjmuje żadnego future i zwraca
// liczbę zadań, które napędził. Najpierw utwórz wszystkie zadania, potem napędź wykonanie.
// Nie istnieje `run_until`.
let completed = exec.run_until_complete();
```

:::warning

**Znane ograniczenie:** powyższa sekwencja wywołuje panikę,
gdy tylko pojawi się zadanie do wykonania.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

Każde wywołanie z osobna działa poprawnie — `new()`, pojedyncze `spawn_local` oraz
`run_until_complete` na pustym egzekutorze wracają bez błędu. Panika wymaga
utworzonego zadania, które faktycznie zostaje napędzone, więc sonda zatrzymująca się
wcześniej zgłosiłaby API jako sprawne. `block_on` również zawodzi, inaczej:
`method 'poll' not found on receiver of runtime kind Int`.

**Napędzanie future za pomocą `spawn` i `.await`:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` zwraca uchwyt, a oczekiwanie na ten uchwyt napędza zadanie aż do
ukończenia — oczekiwanie działa także z synchronicznego `fn main`. To jest
wspierany punkt wejścia do uruchamiania zadań asynchronicznych.

:::

---


## Konfiguracja uruchamiania zadań (`spawn`) {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` przekazuje future do aktywnego środowiska
uruchomieniowego i zwraca `JoinHandle` dla jego wyniku. Zarówno future, jak i jego wynik
muszą implementować `Send`. Szeregowanie wykorzystuje wartości domyślne aktywnego środowiska
uruchomieniowego. Ustawienia priorytetu, izolacji, odzyskiwania, restartu, limitu czasu i nazwy
nie mają wpływu na szeregowanie przy użyciu tej funkcji.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## Ponawianie i wyłącznik automatyczny {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` wywołuje synchroniczną operację zwracającą
`Result<T, Text>`. Po każdym niepowodzeniu czeka przez podstawowe opóźnienie pomnożone przez
liczbę nieudanych prób. Zwraca pierwszy pomyślny wynik albo ostatni błąd. Pusty budżet prób
natychmiast zwraca błąd.

`execute_with_retry_config(f, config)` stosuje wykładnicze wycofywanie (exponential backoff).
`RetryConfig.new` przyjmuje łączną liczbę prób, początkowe opóźnienie w milisekundach,
maksymalne opóźnienie w milisekundach oraz całkowitoliczbowy współczynnik wzrostu. Maksimum
dotyczy każdego opóźnienia, w tym pierwszego. Domyślna konfiguracja zezwala na trzy próby,
z początkowym opóźnieniem 100 ms, współczynnikiem dwa i limitem 5 s.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### Wyłącznik automatyczny (circuit breaker) {#circuit-breaker}

`CircuitBreakerConfig.new` przyjmuje liczbę kolejnych niepowodzeń, która otwiera obwód,
czas schładzania (cooldown) w milisekundach oraz maksymalną liczbę wywołań próbnych podczas
odzyskiwania. Wszystkie trzy wartości muszą być nieujemne. Zerowy próg niepowodzeń otwiera
obwód już przy pierwszym błędzie. Zerowy limit prób powstrzymuje otwarty obwód przed
dopuszczaniem wywołań naprawczych.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

Po upływie czasu schładzania każde pomyślne sprawdzenie `is_call_allowed()` rezerwuje jedną
próbę. Kolejne sprawdzenia zwracają `false` po osiągnięciu limitu prób. Udana próba zamyka
obwód. Nieudana próba rozpoczyna kolejny okres schładzania. Zgłoszenie sukcesu, gdy obwód
jest już otwarty, pozostawia go otwartym.

---

## Funkcje pomocnicze równoległe {#parallel-helpers}

Funkcje pomocnicze konsumują listę w kolejności wejściowej. `parallel_map` zwraca jedną wartość
na element wejściowy, `parallel_filter_map` zachowuje każdy ładunek `Some`, a
`parallel_for_each` wywołuje funkcję odwiedzającą raz dla każdego elementu. Funkcja mapująca może
zwrócić wartość posiadaną albo referencję do zewnętrznego argumentu o wystarczająco długim
czasie życia. Interpreter obsługuje funkcję odwiedzającą, która przechwytuje `Shared<AtomicInt>`
przez wartość. Odrzuca funkcję odwiedzającą, która mutuje przechwyconą zmienną ze stosu.

`parallel_reduce` wykonuje zwijanie w lewo (left fold) i zwraca `Maybe.None` dla pustej listy.
Te cztery funkcje pomocnicze przetwarzają dane wejściowe sekwencyjnie dla każdej liczby wątków
roboczych, włącznie z zerem.

`parallel_scan_exclusive` (importowana z `core.async.parallel`) przyjmuje operację łączną oraz wartość początkową. Jego pierwszym
wynikiem jest wartość początkowa, a każdy kolejny wynik uwzględnia poprzedzające elementy
wejściowe. Pusta lista daje pustą listę. Niepusta długość musi być potęgą dwójki. Inne
długości wywołują panikę.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## Niskopoziomowe operacje wewnętrzne (`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // reeksportowane z core.intrinsics.runtime.async_ops
```

`ExecutorHandle.current()` odczytuje lokalne dla wątku gniazdo kontekstu `0` (`SLOT_RUNTIME = 0`)
przez `core.sys.common.ctx_get(0_u8)`, zwracając `Maybe.Some(ExecutorHandle { handle: ptr as Int })`,
gdy w tym wątku aktywne jest `AsyncRuntime`, oraz `Maybe.None` w przeciwnym razie.
`ExecutorHandle.in_async_context()` zwraca `ExecutorHandle.current().is_some()`.

`future_poll_sync` odpytuje `Future` jeden raz. Zwraca `Maybe.Some(output)` po ukończeniu oraz
`Maybe.None`, gdy oczekuje. Future otrzymuje waker z `Context` wywołującego. W przypadku ręcznej
pętli odpytywania należy utrzymywać waker przy życiu i tworzyć z niego kontekst dla każdego
odpytywania. Zapożyczony wynik podąża za czasem życia swojego źródła. `yield_now()` zwraca
future `IntrinsicsYieldNow`, które wywołuje `cx.waker().wake_by_ref()` i zwraca `Poll.Pending`
przy pierwszym odpytywaniu, a przy kolejnym zwraca `Poll.Ready(())`.

---

## `Waker` i `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| Operacja | Sygnatura / Zachowanie |
|---|---|
| `noop_waker()` | `-> Waker` — tworzy waker bez operacji (*no-op*) |
| `noop_context()` | `-> Context` — tworzy kontekst odpytywania oparty na wakerze bez operacji |
| `Context.from_waker(waker: &Waker)` | `-> Context` — opakowuje pożyczony waker na potrzeby odpytywania |
| `cx.waker()` | `-> &Waker` — pożycza waker z `Context` |
| `waker.wake()` | konsumuje waker i kolejkuje zadanie |
| `waker.wake_by_ref()` | kolejkuje zadanie bez konsumowania wakera |
| `waker.will_wake(&other)` | `-> Bool` — informuje, czy dwa wakery wskazują to samo zadanie |
| `waker.clone()` | `-> Waker` — klonuje uchwyt powiadomień |

Klon jest właścicielem swojego uchwytu powiadomień i może przeżyć oryginalny waker lub kontekst
odpytywania. Adaptery implementujące surowe wywołania zwrotne konstruują waker za pomocą
`unsafe { Waker.from_raw(raw) }`. Wywołujący przekazuje jeden żywy uchwyt i gwarantuje, że
każdy klon zachowuje poprawne dane oraz wywołania zwrotne. `wake_by_ref` zachowuje uchwyt.
Zarówno `wake`, jak i `drop` go konsumują.

---

## Dziedziczenie kontekstu poprzez `.await` i `spawn` {#context-inheritance-across-await-and-spawn}

- `.await` zachowuje bieżący stos kontekstów bez zmian.
- `spawn` wykonuje migawkę stosu kontekstów rodzica w chwili utworzenia zadania.
- `nursery { spawn ... }` — zadania dziedziczą konteksty nursery.
- Kanały **nie** propagują kontekstów (są czystymi potokami danych).

Zobacz **[Język → system kontekstów](/pl/docs/language/context-system)**, aby poznać szczegółowe reguły.

---

## `semaphore` — kooperatywny ogranicznik zadań {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

Użyj `try_acquire()`, aby spróbować pozyskać pozwolenie bez czekania. Przekaż pozwolenie do
operacji będącej właścicielem miejsca albo wywołaj `permit.release()`, aby zwrócić je wcześniej.
`add_permits(n)` zwiększa dostępną pojemność. Zamknięcie semafora odrzuca nowe próby
pozyskania i budzi oczekujących.

Typowe zastosowania:

  - ograniczony rozsył wychodzący (N współbieżnych pobrań HTTP)
  - pobieranie połączeń z puli bazy danych
  - ograniczanie częstotliwości asynchronicznych zadań obciążających CPU (N równoległych wnioskowań)
  - przeciwciśnienie producent/konsument bez kanału

## `backoff` — polityki opóźnień ponawiania {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

Cztery standardowe w branży strategie:

| Strategia | Wzór | Uwagi |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | deterministyczna |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | domyślna w AWS |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | dokumentacja techniczna AWS; najlepsza dla dużych flot |
| `FibonacciFullJitter` | `base × F(n+1)` z rozrzutem (jitter) | łagodniejszy przyrost |

Arytmetyka całkowitoliczbowa nad mikrosekundami z ochroną przed przepełnieniem. Gdy
`base × 2^attempt` przekroczyłoby zakres `UInt64`, surowa wartość
nasyca się na poziomie `cap_us` — patologiczne wartości `max_attempts`
stabilizują się na skonfigurowanym limicie zamiast się zawijać.

---

## Protokoły asynchronicznego we/wy (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

Protokoły asynchronicznego we/wy oparte na odpytywaniu oraz posiadane adaptery
future jednokrotnego użycia (ponownie eksportujące `IoResult`, `IoErrorKind`
i `StreamError` z `core.io.protocols`):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| Adapter / Fabryka | Sygnatura | Zachowanie |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; odpytuje `reader.poll_read(cx, &mut self.buf)`. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; ponawia przez zapisy częściowe, aż wszystkie bajty zostaną zapisane, zgłaszając `WriteZero` przy zerowym zapisie dla niepustego wejścia oraz `InvalidData` dla liczby bajtów spoza zakresu. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; odpytuje `writer.poll_flush(cx)`. |

Zobacz [`core.io`](/pl/docs/stdlib/io), aby poznać synchroniczne protokoły
`Read`/`Write`/`Seek`/`BufRead` oraz konkretne opakowania plików i strumieni.

---

## Asynchroniczna granica paniki (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` opakowuje jawne `Future`, dzięki czemu paniki zgłoszone podczas
`F.poll` są przechwytywane i zamieniane na `Result.Err(IntrinsicPanicInfo)`
zamiast cichego rozwijania stosu zadania egzekutora:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **Ponawialna podczas oczekiwania:** `Poll.Pending` resetuje flagę ukończenia, dzięki czemu kolejne odpytywania normalnie napędzają wewnętrzne future.
- **Jednorazowe ukończenie:** zarówno `Poll.Ready(Result.Ok(value))`, jak i przechwycona panika (`Poll.Ready(Result.Err(info))`) zamykają barierę; ponowne odpytanie wywołuje panikę z komunikatem `"PanicFence polled after completion"`.
- **Własność w miejscu:** bariera utrzymuje `inner` przy życiu aż do usunięcia samej bariery, pozwalając gotowej wartości zapożyczać z `inner` lub kontekstu wywołującego.
- **Jawna granica `Future`:** przekazuj jawną wartość `Future`; zwykłe chętne (eager) wywołania `async fn` wykonują się w momencie wywołania i wymagają granicy w miejscu wywołania. Stosuj `panic_safe` na granicach procedur obsługi pojedynczych żądań lub połączeń zamiast masowego opakowywania infrastruktury egzekutora.

---

## Diagnostyka środowiska uruchomieniowego (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

Migawki introspekcyjne stanu zadań asynchronicznych tylko do odczytu, bez
powierzchni mutacji i bez wycieków kontynuacji (uzupełnienie dla
`core.mem.diagnostics` oraz `core.diagnostics`):

### `TaskLifecycleState` {#tasklifecyclestate}

Implementuje `Display` (małymi literami `"pending"`..`"failed"`), `Debug`, `PartialEq` oraz `Eq`:

| Wariant | Końcowy? | Znaczenie |
|---|---|---|
| `Pending` | Nie | Utworzone, ale jeszcze nieodpytane. |
| `Running` | Nie | Aktualnie wykonywane przez egzekutor. |
| `Parked` | Nie | Zwróciło `Poll.Pending`; czeka na `Waker`. |
| `Completed` | Tak | Zakończone normalnie z wartością. |
| `Cancelled` | Tak | Jawnie anulowane przed wyprodukowaniem wartości. |
| `Failed` | Tak | Spanikowało podczas wykonania (komunikat w `last_error`). |

### `TaskInfo` {#taskinfo}

Implementuje `Display` (jednowierszowe podsumowanie do logów) oraz `Debug` (wielowierszowy zrzut pośmiertny):

| Składowa | Sygnatura / Typ | Opis |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | Konstruuje migawkę zadania. |
| `id` | `fn id(&self) -> &TaskId` | Stabilny identyfikator zadania. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `true` dla `Completed`, `Cancelled` lub `Failed`. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | Dwuspacjowo wcięty blok kontekstu paniki zawierający `id`, `state`, `name`, `poll_count` oraz opcjonalne `last_error`. |

---

## Zobacz także {#see-also}

- **[sync](/pl/docs/stdlib/sync)** — operacje atomowe, muteksy i zmienne warunkowe używane w kodzie asynchronicznym.
- **[runtime](/pl/docs/stdlib/runtime)** — `ExecutionEnv`, nadzór.
- **[time](/pl/docs/stdlib/time)** — `Duration`, `Instant`, operacje wewnętrzne czasu.
- **[Język → asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** — składnia powierzchniowa (`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[Architektura → poziomy wykonania](/pl/docs/architecture/runtime-tiers)** — wewnętrzna budowa egzekutora.
