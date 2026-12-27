---
sidebar_position: 2
title: sync
description: "Operacje atomowe, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — prymitywy synchronizacji wątków."
status: partial
status_detail: "Interfejsy API synchronizacji mają częściowe pokrycie w backendach. Czas życia strażnika Mutex pozostaje niekompletny w obu backendach wykonawczych. Natywny OnceLock obsługuje publikowanie i odczyt liczby całkowitej z konkurujących wątków w systemie macOS. Wywołania generycznego inicjalizatora oraz niektóre opakowania przekazujące zapożyczony rekord mają ograniczone wsparcie natywne."
status_defects:
  - area: "MutexGuard"
    summary: "Interpreter może zgłosić zwolnienie blokady, gdy jej strażnik nadal znajduje się w zakresie. Natywne czyszczenie przy wyjściu z zakresu również jest niekompletne."
  - area: "Condvar"
    summary: "Wątek roboczy ThreadBuilder wywołujący lock lub notify_one może zostać odrzucony podczas sprawdzania typów. Natywne czyszczenie strażnika oraz obsługa futex specyficzna dla celu ograniczają blokujące oczekiwania."
  - area: "OnceLock"
    summary: "Kompilacja natywna może odrzucić wywołania przez generyczny inicjalizator. Opakowanie przekazujące referencję do przechowywanego rekordu może zawieść, gdy wywołujący odczytuje pole."
locale: "pl"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/pl/docs/stdlib/sync"
---

# `core.sync` — Prymitywy synchronizacji {#core-sync-synchronisation-primitives}

Operacje atomowe, typy blokujące, zmienne warunkowe, bariery
oraz protokoły znacznikowe `Send`/`Sync`.

### Warstwowanie pierścieni i ścieżki importu {#ring-layering-and-mount-paths}

`core.sync` obejmuje dwa pierścienie biblioteki standardowej, ponieważ prymitywy atomowe leżą na granicy sprzętu i wywołań systemowych, podczas gdy kontenery blokujące należą do warstwy danych:

| Warstwa | Moduł | Pierścień | Czy reeksportowany przez `core.sync`? |
|---|---|---|---|
| **Operacje atomowe i niskopoziomowe blokady** | `core.sync.atomic` | **Ring 1 (`platform`, spójny)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence` są reeksportowane; `SpinLock` i `FutexLock` montuj jawnie z `core.sync.atomic`. |
| **Prymitywy wyższego poziomu** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | Podstawowe typy są reeksportowane przez `core.sync`; `OnceLock` montuj jawnie z `core.sync.once`, a `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError` z `core.sync.mutex`. |

| Plik | Pierścień | Zawartość |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), alias `AtomicOrdering`, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | Reeksporty najwyższego poziomu + implementacje protokołów znacznikowych `Send`/`Sync` + `prelude` |

Wszystkie blokady w tym module są **oparte na mechanizmie futex**: rywalizacja o zasób
parkuje wątek (lub zadanie w środowiskach asynchronicznych) zamiast aktywnego oczekiwania.

## Szybki start {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### Wybór prymitywu synchronizacji {#choosing-a-primitive}

| Potrzeba | Prymityw | Uwagi |
|---|---|---|
| Pojedynczy licznik, flaga lub wskaźnik bez blokad | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | Najniższy narzut; wybierz jawne `MemoryOrdering`. |
| Wzajemne wykluczanie dla współdzielonego stanu mutowalnego | `Mutex<T>` | Wyłączny dostęp; doradcze zatrucie (`mutex.poison()`). |
| Stan współdzielony z przewagą odczytów i rzadkimi zapisami | `RwLock<T>` | Współbieżni czytelnicy, wyłączne zapisy faworyzujące pisarzy. |
| Jednorazowa leniwa inicjalizacja | `Once` / `OnceLock<T>` | Uruchamia inicjalizator raz; `OnceLock<T>` przechowuje wynik. |
| Ograniczone pozwolenia współbieżności | `Semaphore` / `SemaphoreGuard` | Zliczane pozwolenia; `Semaphore.binary()` odpowiada `new(1)`. |
| Oczekiwanie na spełnienie predykatu | `Condvar` + `Mutex<T>` | Ponownie sprawdzaj predykat w pętli przez `wait_while`. |
| Punkt spotkania / fazy dla ustalonej liczby N wątków | `Barrier` / `Phaser` / `CountDownLatch` | Jeden `is_leader()` na generację `Barrier`. |
| Oczekiwanie na zakończenie dynamicznej grupy zadań | `WaitGroup` | `add(n)` przed uruchomieniem, `done()` na wątek roboczy, `wait()` do złączenia. |
| Nieblokujące zadania asynchroniczne na egzekutorze | [`core.async`](/pl/docs/stdlib/async) | Preferuj kanały asynchroniczne, `AsyncSemaphore` i `Nursery` zamiast blokowania wątków OS. |

## Status modułów {#module-status}

Każdy moduł `core.sync.*` ma jawny status zgodności — ten sam
kontrakt co w [`core.base`](./base.md#module-status),
[`core.collections`](./collections.md#module-status) i
[`core.time`](./time.md#module-status). Wiersz statusu jest tabelą prawdy
dla publicznego API modułu przetestowanego przez `core-tests/sync/<module>/`
w interpreterze (Poziom 0) oraz w natywnym AOT (Poziom 1). Zakres każdego wiersza
należy czytać razem z ograniczeniami backendów opisanymi poniżej; wynik z interpretera
nie stanowi gwarancji parytetu natywnego. Nazwy statusów są zgodne ze
[wspólną konwencją](./status-convention.md#status-keywords).

| Moduł | Status | Zestaw testów zgodności |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — rozłączność wariantów `MemoryOrdering`, iniektywność kanonicznego tokenu `name()` oraz prawa `Eq`; jednowątkowe cykle load/store/fetch_add dla `AtomicInt`/`AtomicBool`. Rzeczywista rywalizacja atomowa jest objęta testami w pakiecie zgodności na poziomie języka. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — konstrukcja oraz sprawdzenia stanu zatrucia nie dowodzą poprawnego czasu życia strażnika. Zobacz ograniczenia backendów poniżej. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — kod źródłowy definiuje priorytet pisarza, odzyskiwanie po zatruciu oraz osobne kolejki oczekiwania; przekazywanie strażników w warunkach współbieżnych nadal wymaga walidacji uruchomieniowej end-to-end. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — sekwencyjne cykle `try_acquire`/`release`/`try_acquire_many`/`release_many`, aktualizacje pojemności i dostępności przez `add_permits`, `forget_permit` oraz równoważność `binary()` z `new(1)`. Rzeczywista rywalizacja znajduje się w specyfikacjach L2. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — publiczne API obsługuje oczekiwania z predykatem, limity czasu i odzyskiwanie strażnika. Dostarczanie wybudzeń blokujących ma ograniczenia w interpreterze i kodzie natywnym opisane poniżej. [Zmienna warunkowa](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, akcesory, `BarrierWaitResult`, `Default`, `Phaser.new`, akcesory atomowe oraz szybka ścieżka zerowego licznika `CountDownLatch.new` przechodzą pomyślnie; ścieżki oczekiwania zależne od futex są pokryte na poziomie L2. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — wspierane przez tablicę uchwytów interpretera Poziomu 0 w `crates/verum_vbc/src/interpreter/waitgroup.rs`; pokrycie współbieżnego `wait()`/`done()` na żywo znajduje się na poziomie L2. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — rozłączność wariantów `OnceState`, kanoniczne tokeny `name()` (`New` / `InProgress` / `Done` / `Poisoned`) oraz prawa `Eq`. Wielowątkowe pokrycie `Once.call_once` / `call_once_force` znajduje się na poziomie L2. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — rozwiązywanie re-eksportów najwyższego poziomu, równoważność bezpośrednia podmodułów oraz rozwiązywanie wyselekcjonowanego preludium (`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

Powyższa tabela statusów rejestruje bieżącą zgodność uruchomieniową niezależnie od
źródłowej deklaracji `@arch_module(..., lifecycle: Lifecycle.Definition)` w każdym pliku.
Oceniając to, co dany backend dostarcza dzisiaj, należy polegać na powyższej tabeli oraz
powiązanych zestawach testów zgodności.

---

## Operacje atomowe {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // alias dla kontekstów atomowych
```

`MemoryOrdering` implementuje `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`
— przydatne przy asercjach maszyn stanów:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### Atomowe typy całkowitoliczbowe {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` oraz
`AtomicBool` udostępniają operacje na wartościach skalarnych (wszystkie
implementują `Default` i `Debug`; `AtomicPtr`, `SpinLock` i `FutexLock`
również implementują `Default`). `AtomicBool` udostępnia `new`, `load`,
`store`, `swap`, `compare_exchange`, `compare_exchange_weak` oraz `get_mut`
(bez metod `fetch_*`); `AtomicInt` dostarcza dodatkowo `increment(order)`
i `decrement(order)`.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // bitowe (fetch_xor wyłącznie dla AtomicU8)
a.fetch_max(value, order) / fetch_min                   // monotoniczne (AtomicInt)
a.get_mut() -> &mut V                                   // wyłączny dostęp
```

Na typie `AtomicU16` operacje `swap`, `fetch_add`, `fetch_sub`, `fetch_and` oraz
`fetch_or` zwracają poprzednią wartość 16-bitową. Dodawanie i odejmowanie zawijają się
modulo 65 536. Udany `compare_exchange` zwraca poprzednią wartość
w `Ok`. Nieudane porównanie zwraca zaobserwowaną wartość w `Err` i pozostawia
licznik bez zmian. Każda operacja odwołuje się do adresowanego licznika.

Atomowe operacje load, store, compare-exchange oraz read-modify-write działają
jednolicie ponad granicami wywołań zarówno na wyeksponowanych lokalnych rejestrach skalarnych,
jak i na polach rekordów na Poziomie 0 i Poziomie 1, jednocześnie czysto odrzucając przed dostępem
do pamięci niekompatybilne nośniki (zarządzane nagłówki obiektów sterty, niedopasowane szerokości
skalarów, wycofane adresy wyeksponowanych rejestrów, operandy niebędące liczbami całkowitymi oraz
zapisy przez pożyczenia tylko do odczytu).

### Bariera pamięci {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // samodzielna bariera sprzętowa (mfence/lfence/sfence na x86_64;
                                       // warianty dmb na aarch64)
compiler_fence(MemoryOrder.SeqCst);    // zapobiega wyłącznie przestawianiu przez kompilator (z core.intrinsics)
```

`core.sync` reeksportuje `fence(order: MemoryOrdering)` z `core.sync.atomic`, natomiast `compiler_fence(order: MemoryOrder)` nie jest reeksportowana przez `core.sync` i musi zostać zamontowana jawnie z `core.intrinsics` (lub `core.intrinsics.atomic`).

### Przewodnik po porządkach pamięci {#ordering-guide}

| Porządek | Kiedy używać |
|---|---|
| `Relaxed` | liczniki, statystyki — nie jest wymagane porządkowanie między wątkami |
| `Acquire` | odczyt, który musi widzieć wcześniejsze zapisy `Release` (strona odczytu blokady) |
| `Release` | zapis publikujący wcześniejsze zapisy (strona zapisu blokady) |
| `AcqRel`  | operacja read-modify-write, która jednocześnie przejmuje (acquire) i zwalnia (release) |
| `SeqCst`  | całkowity porządek wszystkich operacji `SeqCst` (najsilniejszy; użyj w razie wątpliwości) |

### Własność na stercie i wskaźniki atomowe {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()` tworzy puste gniazdo adresu. `Heap.new(value)` tworzy
właściciela zaalokowanej wartości.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange` przyjmuje oczekiwany adres oraz adres zastępczy,
oba typu `&unsafe T`. Udana wymiana publikuje
adres. Wywołujący musi utrzymać alokację przy życiu do czasu zakończenia pracy wszystkich
czytelników oraz odzyskać każdą alokację wydaną przez `Heap.into_raw()` dokładnie raz
poprzez `unsafe { Heap.from_raw(raw) }` z jej oryginalnym typem elementu.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // doradcze — jawne, nie wywoływane przez panikę
m.clear_poison()
m.is_locked() -> Bool                    // best-effort

m.get_mut() -> LockResult<&mut T>        // wyłączne pożyczenie, bez blokady
m.into_inner() -> LockResult<T>          // konsumuje
```

`MutexGuard<T>` implementuje `Deref<Target=T>` + `DerefMut`. Jego kontraktem
jest utrzymywanie blokady aż do porzucenia strażnika i zwolnienie jej przy destrukcji.

**Znane ograniczenie:** ten kontrakt czasu życia nie jest
jeszcze niezawodny w żadnym z backendów. Interpreter może zgłosić odblokowany
muteks, gdy jego strażnik nadal jest w zakresie; natywne czyszczenie strażnika może
nie zwolnić blokady przy wyjściu z zakresu. Nie należy polegać na poniższym docelowym
wzorcu wyjścia z zakresu jako na zweryfikowanej gwarancji synchronizacji.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // docelowy punkt zwolnienia; zobacz ograniczenie czasu życia powyżej
```

### Zatrucie w Verum jest doradcze {#poisoning-is-advisory-in-verum}

W przeciwieństwie do Rusta, Verum NIE zatruwa automatycznie muteksu przy panice
podczas porzucania strażnika — język nie udostępnia jeszcze predykatu
„aktualnie trwa rozwijanie stosu”. Wywołujący, którzy wykryją niespójny stan podczas
posiadania strażnika, MUSZĄ jawnie wywołać `mutex.poison()` przed zgłoszeniem błędu.
Zobacz `core/sync/mutex.vr` oraz
[zestaw testów regresyjnych](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr).

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

Wielu czytelników może utrzymywać blokadę jednocześnie. Pisarz wymaga wyłącznego dostępu. Gdy czytelnik zauważy oczekującego pisarza w kolejce, czeka, aż będzie mógł uzyskać strażnika bez opóźniania tego pisarza. Ostatni czytelnik budzi jednego oczekującego pisarza. Pisarz zwalnia blokadę i sygnalizuje obie kolejki, aby uprawnieni czytelnicy mogli ruszyć razem. Planista decyduje o tym, jak długo czeka pojedynczy pisarz.

Udane pozyskanie zwraca strażnika. Zatrute pozyskanie zwraca błąd zawierający strażnika. Użyj `into_inner()` na błędzie zatrucia, aby zbadać lub naprawić chronioną wartość. `try_read()` i `try_write()` zwracają `WouldBlock` przy rywalizacji. [Implementacja RwLock](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---

## `Once` — jednorazowa inicjalizacja {#once-one-time-initialisation}

`Once.call_once(f)` uruchamia jeden synchroniczny inicjalizator. Wywołujący przybywający w trakcie inicjalizacji czeka na jej zakończenie. Wywołujący widzący ukończone `Once` wraca natychmiast. `state()` raportuje `OnceState.New`, `InProgress`, `Done` lub `Poisoned`, a `is_completed()` informuje, czy inicjalizacja została zakończona.

Jeśli inicjalizator spanikuje, wywołujący otrzymuje panikę, a późniejsze `call_once` zgłasza, że komórka jest zatruta. `call_once_force` może przejąć zatrutą komórkę i uruchomić inicjalizator naprawczy. `try_call_once` przyjmuje także inicjalizator zwracający `Result`. Zwrócenie `Err(e)` przekazuje błąd z powrotem do wywołującego i sprawia, że komórka znów jest dostępna do kolejnej próby.

`OnceLock<T>` przechowuje wartość wyprodukowaną przez zwycięski inicjalizator (`is_initialized()` sprawdza obecność wartości bez jej pożyczania). `get()` zwraca `Maybe<&T>`. Użyj `get_or_init(f)`, aby pożyczyć przechowywaną wartość lub najpierw ją zainicjalizować. Pożyczenie musi się zakończyć, zanim `take(&mut self)` przeniesie wartość na zewnątrz i ponownie zwolni gniazdo.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)` zwraca `Ok(())`, gdy instaluje wartość. `try_get_or_set(value)` zwraca `Ok(&T)` zwycięskiemu wywołującemu. Obie metody zwracają wartość podaną przez wywołującego w `Err(value)`, jeśli gniazdo jest już zainicjalizowane. `get_or_try_init(f)` pozostawia gniazdo dostępnym, gdy inicjalizator zwróci błąd. Po panice inicjalizatora wyłączne `take()` czyści zatrucie.

W systemie macOS konkurujące wywołania `set` i `try_get_or_set` mogą opublikować liczbę całkowitą, którą każdy wątek odczytuje następnie przez `get()`. Kompilacja natywna nadal może odrzucić wywołanie przez generyczny inicjalizator. Przekazywanie zapożyczonego rekordu przez opakowanie również może zawieść, gdy wywołujący odczytuje pole. [Pokrycie środowiska uruchomieniowego](./runtime.md#submodule-status-overview)

---

## `Semaphore` — zliczanie pozwoleń {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // alias dla new(1)

sem.acquire()                            // blokuje przez futex do momentu dostępności
sem.try_acquire() -> Bool                // nieblokujące
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // obcięte do wartości nieujemnych
sem.max_permits() -> Int
sem.add_permits(n)                       // zwiększa pojemność ORAZ dostępność
sem.forget_permit()                      // trwale zmniejsza pojemność
```

`SemaphoreGuard` zwalnia przetrzymywane pozwolenia przy porzuceniu (wywołaj `guard.forget()`, aby skonsumować strażnika bez zwracania pozwoleń).

### Uzasadnienie porządkowania zapobiegającego pominięciu wybudzenia {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()` używają porządku `Release` przy operacji
`waiters.fetch_add`, aby rejestracja oczekującego synchronizowała się z
odczytem `Acquire` w `release()` / `release_many()` / `add_permits()`. Przy
porządku `Relaxed` współbieżny wątek zwalniający mógłby odczytać `waiters == 0`,
zanim inkrementacja oczekującego stałaby się widoczna, i pominąć `futex_wake`.
Zobacz `core/sync/semaphore.vr`.

---

## `Condvar` — zmienna warunkowa {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // bezwarunkowe — bez bramki `if waiters > 0`
cv.notify_all()
cv.waiter_count() -> Int
```

Wątek oczekujący wykonuje migawkę 32-bitowej sekwencji, trzymając muteks, zwalnia strażnika i parkuje, jeśli sekwencja nadal się zgadza. Każde powiadomienie inkrementuje sekwencję przed wybudzeniem oczekujących. Obejmuje to również producenta, który zwalnia muteks predykatu przed wysłaniem powiadomienia. `wait_while` sprawdza predykat pod ponownie przejętym muteksem po każdym wybudzeniu.

`wait_timeout` zwraca `LockResult<(MutexGuard<T>, Bool)>`: ponownie przejętego strażnika połączonego bezpośrednio z logiczną flagą przekroczenia limitu czasu (`true` przy przekroczeniu czasu, `false` przy powiadomieniu lub fałszywym wybudzeniu). Niedodatni czas trwania żąda natychmiastowego ponownego przejęcia. Zatruty muteks zwraca `PoisonError<(MutexGuard<T>, Bool)>` niosący zarówno strażnika, jak i flagę przekroczenia limitu czasu. `core.sync.condvar` eksportuje również `WaitTimeoutResult` (`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`) oraz `CondvarNotifyGuard` (strażnik RAII wywołujący `notify_one()` lub `notify_all()` przy porzuceniu).

Interpreter porównuje sekwencję i rejestruje oczekującego pod jedną blokadą kolejki. Wybudzenie pustego adresu zwraca zero. Rozgłoszenie dociera wyłącznie do wątków zarejestrowanych pod tym adresem. Wywołanie zwrotne `ThreadBuilder.spawn`, które wywołuje `Mutex.lock` lub `Condvar.notify_one`, może zostać odrzucone, ponieważ kompilatorowi brakuje dowodu własności synchronicznej dla zaimportowanej metody. Blokowanie natywne zależy także od czyszczenia strażnika i implementacji futex celu (wybierającej operacje systemu Darwin `__ulock_wait`/`__ulock_wake` w systemie macOS oraz bezpośrednie wywołanie `SYS_futex` w systemie Linux poprzez sprawdzenia tripleta celu `target_is_darwin` / `target_is_linux`). [Implementacja parkowania w interpreterze](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [Natywna implementacja futex](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)` przyjmuje
// cokolwiek chcesz chronić. W bibliotece nie ma gołego typu `Queue` —
// dwustronną kolejką jest `Deque`.
let (mu, cv) = producer_consumer_pair(Deque.new());
// Producent
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// Konsument
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: przód, nie tył
}
```

---

## `Barrier` — punkt spotkania N wątków {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: dokładnie jeden na synchronizację
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // przybliżona
barrier.generation() -> Int               // inkrementuje się przy każdym przejściu
```

`Barrier` jest wielokrotnego użytku — `generation` zwiększa się za każdym razem, gdy
wszystkie N wątków dotrą do bariery, a bariera resetuje się, aby przyjąć kolejną partię.

### `Phaser` — wielokrotnego użytku, rozszerzalna i przerywalna bariera {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // zwraca bieżącą fazę
phaser.arrive_and_await() -> Int          // zwraca fazę, która właśnie się zakończyła
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**Kodowanie upakowanego stanu** (zobacz `core/sync/barrier.vr`):

```
Bity 0-15:  parties (≤ 0xFFFF)
Bity 16-31: arrived (≤ 0xFFFF)
Bity 32-61: phase (30 bitów = ~1,07 miliarda faz)
Bit  62:    terminated
Bit  63:    NIEUŻYWANY (bit znaku — historycznie przechowywał terminated, co
            cicho psuło dekodowanie fazy przez arytmetyczne przesunięcie
            w prawo; flaga znajduje się teraz na bicie 62)
```

Przejście fazy przy współbieżnym `register` / `arrive_and_await` używa pętli
CAS, która MUSI zachować `TERMINATED_BIT` — jej utrata cicho od-zakańcza
phaser przy kolejnym przybyciu. Ta sama klasa utraty danych co w poprawce
`arrive_and_deregister`; oba przypadki są przypięte w
[core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr).

### `CountDownLatch` — jednorazowa bariera odliczająca {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // implementuje Debug
```

`wait_for_zero_timeout` zapętla się na predykacie pod muteksem,
przeliczając `remaining_ns` względem bezwzględnego monotonicznego terminu w każdej
iteracji. Fałszywe wybudzenia muszą ponownie sprawdzać predykat zamiast zgłaszać
przekroczenie limitu czasu. Zobacz `CountDownLatch.wait_for_zero_timeout` w `core/sync/barrier.vr`.

---

## `WaitGroup` — bariera zakończenia zadań w stylu Go {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // blokuje do czasu, aż counter == 0
wg.try_wait() -> Bool                     // nieblokujące
wg.destroy();                             // jawnie zwalnia gniazdo w tablicy uchwytów
```

### Tablica uchwytów interpretera Poziomu 0 {#tier-0-interpreter-handle-table}

Interpreter (`crates/verum_vbc/src/interpreter/waitgroup.rs`) udostępnia
bezpieczną wątkowo tablicę uchwytów obsługującą `WaitGroup` (`__waitgroup_new_raw`,
`__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`,
`__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`). Tablica uchwytów
alokuje świeże, monotonicznie rosnące uchwyty przy każdym `new()`, śledzi licznik
każdej grupy pod `Mutex`em i obcina `done()` na już wyczerpanym liczniku,
zamiast powodować niedomiar (underflow).

### Rozsyłanie metod dla jednopolowego `WaitGroup` {#single-field-record-add-intercept-removed}

Nawet przy rozpakowywaniu (unboxing) rekordów jednopolowych `WaitGroup.add(delta)`
rozsyła wywołanie przez własne ciało metody `WaitGroup` i `__waitgroup_add_raw`, podczas
gdy `Add.add` typu `Duration` rozsyła oddzielnie przez swoje ciało w bibliotece standardowej
i `time_duration_add`.

---

## `Send` i `Sync` {#send-and-sync}

Protokoły znacznikowe importowane z `core.base.protocols` i reeksportowane przez
`core.sync`. `core/sync/mod.vr` dostarcza implementacje dla prymitywów,
`Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`,
`Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt` oraz `AtomicBool`
przy odpowiednich ograniczeniach `T: Send` / `T: Send + Sync`.
Asynchroniczne kanały przekazywania komunikatów znajdują się w
[`core.async.channel`](/pl/docs/stdlib/async#channels) (`Sender<T>` i
`Receiver<T>`), a nie w `core.sync`.

```verum
type Send is protocol {};      // wartości mogą być przekazywane między wątkami
type Sync is protocol {};      // &T może być współdzielone między wątkami
```

### Tabela automatycznego wyprowadzania {#auto-derivation-table}

| Typ | `Send` gdy | `Sync` gdy |
|---|---|---|
| prymitywy (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | zawsze | zawsze |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (blokada gwarantuje wyłączność) |
| `Maybe<T>` / `Result<T, E>` | wszyscy członkowie `Send` | wszyscy członkowie `Send + Sync` |
| `AtomicInt` / `AtomicBool` | zawsze | zawsze |

### Rezygnacja (opt-out) {#opting-out}

```verum
// Wyklucz Sync w ograniczeniach generycznych lub warunkowych implementacjach protokołów:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## Preludium {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

Zaimportuj wyselekcjonowane preludium, pełny parasol `core.sync` lub konkretne typy dostępne tylko w podmodułach:

```verum
mount core.sync.prelude.*;                              // wyselekcjonowane podstawowe typy sync i znaczniki Send/Sync
mount core.sync.*;                                      // reeksporty parasola
mount core.sync.once.OnceLock;                          // wyłącznie w podmodule (brak w parasolu core.sync)
mount core.sync.atomic.{SpinLock, FutexLock};           // niskopoziomowe blokady wyłącznie w podmodule
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## Odsyłacze {#cross-references}

- **[base → Cell/RefCell](/pl/docs/stdlib/base)** — odpowiedniki niebędące bezpiecznymi wątkowo (mutacja bez blokowania).
- **[async](/pl/docs/stdlib/async)** — egzekutor obsługujący blokady świadome asynchroniczności.
- **[intrinsics](/pl/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/pl/docs/stdlib/runtime)** — rozruch globalnego kontekstu uruchomieniowego (używa `Once`).
