---
sidebar_position: 3
title: runtime
description: "core.runtime — środowisko wykonawcze Verum (ExecutionEnv, egzekutor, nadzór, pula wątków, odzyskiwanie po błędach, timery, TLS) udokumentowane na podstawie implementacji w core/runtime."
status: partial
status_detail: "Dostęp do nadzorcy w interpreterze działa; natywne użycie zapożyczonych wyników poprzez akcesory leniwej inicjalizacji może zawodzić. Czas życia strażnika muteksu oraz ogólne natywne zwalnianie zasobów pozostają niekompletne. Zapoznaj się z ograniczeniami API i podmodułów poniżej."
status_defects:
  - area: "natywne wątki w interpreterze"
    summary: "Tworzenie, dołączanie (join) i odłączanie (detach) wątków pthread są jawnie odrzucane. Interpreter nie zapewnia izolowanego, współbieżnego wykonywania natywnych wywołań zwrotnych wątków."
  - area: "pula wątków"
    summary: "Zlecanie zadań i pobieranie wyników całkowitoliczbowych przez PoolTaskHandle.join działa w interpreterze; ogólne typowane wartości zwracane nadal przekazuje się przez kanał."
  - area: "mostek kontekstów"
    summary: "Sloty kontekstów działają poprawnie przy odczycie i zapisie z jednego zadania. Równoległy zapis dwóch zadań do tego samego slotu nie jest spójny; ogranicz kontekst do zadania, które go dostarczyło."
  - area: "alokacja na stosie"
    summary: "Alokatory są samowystarczalne i dostępne, ale metoda w bloku implement sparametryzowanym stałą generyczną nie jest rozwiązywana, co dotyczy większości ergonomicznego interfejsu. Wywołuj bezpośrednio funkcje wolne."
  - area: "tekst"
    summary: "Jedna para kategorii wielkości liter Unicode jest klasyfikowana błędnie. Cała reszta interfejsu tekstowego środowiska wykonawczego działa poprawnie."
  - area: "operacje asynchroniczne"
    summary: "Pomiar czasu upływającego podczas uśpienia jest w interpreterze zawodny. Zamiast tego odczytuj zegar bezpośrednio po obu stronach."
locale: "pl"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/pl/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **Legenda statusów.** Zobacz [system odznak statusu biblioteki standardowej](/pl/docs/stdlib/overview#stdlib-status-badge-system).

Moduł runtime jest jedynym miejscem, w którym język styka się z systemem
operacyjnym. Wszystko, pod czym kryje się wywołanie `sys.*` — szeregowanie,
obiekty future, wątki, timery, areny pamięci, TLS, pętle ponowień — znajduje
się tutaj. `core/runtime/` definiuje pięć profili środowiska wykonawczego
(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`), obok gołego profilu
`none` (`core/sys/no_runtime.vr`) w sześcioprofilowej taksonomii; każdy profil
podmienia kompatybilną implementację poniższych interfejsów. Zobacz
[poziomy środowiska wykonawczego → profile](/pl/docs/architecture/runtime-tiers#axis-3-runtime-profiles),
aby dowiedzieć się, kiedy wybrać dany profil.

Wszystko, co tu udokumentowano, odpowiada źródłom `.vr` w `core/runtime/`.
Elementy oznaczone jako *(protokół)* to typowane interfejsy implementowane przez
wiele profili; elementy oznaczone jako *(rekord)* to typy konkretne.

## Wybór powierzchni środowiska wykonawczego {#choosing-a-runtime-surface}

| Cel | Podmoduł | Kluczowe typy i punkty wejścia |
|---|---|---|
| Przenoszenie filarów pamięci, uprawnień, odzyskiwania i współbieżności na zadanie | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| Wybór docelowego profilu środowiska wykonawczego (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| Nadzorowanie restartowalnych zadań potomnych i drzew nadzoru | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| Ponawianie przejściowych błędów lub przerywanie kaskadowych awarii | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| Odciążanie pracy blokującej do ograniczonych wątków roboczych | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| Bezpośrednie tworzenie lub inspekcja wątków systemu operacyjnego | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| Areny alokacji o stałym buforze / bez sterty | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## Szybki start {#quick-start}

Sprawdź kontrakty poziomów wykonania CBGR oraz tożsamość zadania głównego za pomocą `core.runtime.env`:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## Przegląd statusu podmodułów {#submodule-status-overview}

Poniższa tabela podsumowuje stan zgodności poszczególnych podmodułów w
`core-tests/runtime/` (Pierścień 3, gdzie `runtime.thread` oraz `runtime.pool`
dostarczają bazowe prymitywy wątków systemu operacyjnego i puli workerów dla `core.async`):

| Moduł | Status | Zestaw zgodności i uwagi |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — kanoniczny reeksport powierzchni runtime CBGR |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — cienki reeksport `spin_loop_hint` (z `core.intrinsics.runtime.sync`) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — cienki kanoniczny reeksport surowych intrynzyków wywołań systemowych |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — cienki reeksport `core.intrinsics.runtime.time` |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — reeksporty slotów pamięci lokalnej wątku (TLS) |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — intrynzyki parsowania tekstu, formatowania, kodowania UTF-8 oraz klasyfikacji znaków |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — pomiar czasu upływającego podczas uśpienia jest w interpreterze zawodny |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — aktywne testy w interpreterze i kodzie natywnym przechodzą; równoległe zapisy do jednego slotu kontekstu pozostają śledzone |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — zlecanie i dołączanie działają; `ThreadPool` akceptuje wywołania zwrotne `fn(Int) -> Int` / `fn(Int)` |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — ograniczone do `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`; natywne wątki na macOS obsługują spawn/join/detach, natomiast interpreter odrzuca tworzenie natywnych wątków |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — konfiguracja profili (`RuntimeConfig`, `IoOp`); dwie ścieżki wyświetlania niekompletne |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — alokatory na stosie, arenie i puli działają w VBC skompilowanym ze źródeł i zapisanym; wyszukiwanie w archiwum dla metod ze stałymi generycznymi ma osobne ograniczenie |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — polityki ponowień i wyłączniki obwodowe; obca implementacja `Drop` na strażniku zakresu nie jest uruchamiana |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — skonfigurowane zadania odłączone wymagają wsparcia planisty dla swoich opcji |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — kolejki generyczne używają muteksu na każdy pierścień; natywna współbieżność wymaga osobnej walidacji |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — dostęp do głównego nadzorcy w interpreterze przechodzi; natywny dostęp do zapożyczonego głównego nadzorcy może zawodzić |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — zakresy synchroniczne przywracają stan lokalny wątku w interpreterze; natywne wejście do wywołania zwrotnego ma ograniczenie własności |

Pokrycie backendów musi być walidowane osobno. Pomyślne testy w interpreterze
nie dowodzą poprawności natywnie zwracanych referencji ani czasu życia zasobów.

**Znane ograniczenia:** wielokrotny dostęp do głównego nadzorcy działa w
interpreterze. W wykonaniu natywnym leniwa inicjalizacja tworzy oczekiwaną wartość
raz, ale użycie zapożyczonego wyniku przez łańcuch akcesorów wykorzystywany przez
`root_supervisor()` może zawieść. Sama udana inicjalizacja nie gwarantuje
bezpiecznego dostępu do zwróconej referencji.

Czas życia strażnika muteksu również pozostaje niekompletny: sprawdzenie w
interpreterze może zgłosić odblokowany muteks, gdy strażnik jest nadal w zakresie.
Ogólne natywne niszczenie posiadanych zasobów i sprzątanie strażników blokad
pozostają niekompletne. Zobacz [ograniczenia muteksu](./sync.md#mutex) oraz
[czas życia zasobów](/pl/docs/language/references#resource-lifetime).

## Mapa modułu {#module-map}

| Podmoduł          | Zawartość                                                         |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — pamięć / uprawnienia / odzyskiwanie / współbieżność. |
| `runtime.config`  | Protokół `RuntimeConfig` i implementacje specyficzne dla profili. |
| `runtime.executor` | Protokół `RuntimeExecutor` i `NoopExecutor`.                     |
| `runtime.supervisor` | Drzewo nadzoru — `Supervisor`, `SupervisorHandle`, `ChildSpec`, strategie restartu. |
| `runtime.recovery` | Polityki ponowień, wyłączniki obwodowe (circuit breakers), wycofanie (backoff) i rozproszenie (jitter). |
| `runtime.pool`    | Zadania blokujące, ograniczone kolejki workerów i uchwyty wyników (`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | Wątki systemu operacyjnego (`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | Reeksportuje `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns`. |
| `runtime.tls`     | Prymityw pamięci lokalnej wątku (TLS).                            |
| `runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator` i `PoolAllocator` o stałym buforze. |
| `runtime.task_queue` | Kolejki kradnące pracę (work-stealing) i kolejki ograniczone (`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | Importy funkcji wewnętrznych `sys.*` dla platformy.               |
| `runtime.sync`    | Cienki reeksport wyłącznie `spin_loop_hint` (z `core.intrinsics.runtime.sync`). |
| `runtime.cbgr`    | Łącznik CBGR–runtime: śledzenie generacji / epok.                |
| `runtime.ctx_bridge` | Most między dostępem do kontekstu opartym na slotach a klauzulą `using [...]` języka. |
| `runtime.text`    | Reeksportuje funkcje wewnętrzne tekstu środowiska wykonawczego.    |
| `runtime.async_ops` | Implementacja `await` / `select` na poziomie kodów operacji.    |
| `runtime.spawn`   | Opcje środowiska zakresowego i typowane zlecanie do aktywnego egzekutora asynchronicznego. |

## Środowisko wykonawcze — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` tworzy samodzielny korzeń bez dołączonego alokatora,
egzekutora ani sterownika I/O; `root.fork()` tworzy potomka ze świeżym identyfikatorem,
śledzeniem generacji, tablicą wyłączników obwodowych i stosem odroczeń (defer stack),
dziedzicząc powiązania uprawnień, polityki ponowień i skonfigurowane usługi
środowiska wykonawczego. Jego cztery filary to `MemoryContext` (przenoszący
`ExecutionTier`), `CapabilityContext`, `RecoveryContext` oraz
`ConcurrencyContext` (przenoszący `EnvIsolationLevel` i
`RuntimeRestartPolicy`). `ExecutionEnv` udostępnia `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`,
`error_recovery()` / `error_recovery_mut()`, `concurrency()` /
`concurrency_mut()` oraz `cleanup()` (wywoływane automatycznie przez `Drop`).

Aby przypisać środowisko do zakresu operacji synchronicznej, wywołaj
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`
albo zaimplementuj protokół `RuntimeOperation` (`fn apply(self, env: &mut ExecutionEnv)`)
i przekaż wartość do `run_operation`. Wejście do zakresu umieszcza na stosie ramkę
kontekstu lokalną dla wątku i zapisuje jej token ramki w `RUNTIME_SCOPE_SLOT`
(slot `12_u8`), dzięki czemu `core.runtime.is_initialized()` informuje, czy
wątek wywołujący znajduje się wewnątrz aktywnego zakresu runtime; samo środowisko
jest przekazywane jawnie jako `&mut ExecutionEnv` do wywołania zwrotnego, zamiast
pobierania go przez niejawny akcesor globalny. Zagnieżdżone wywołania odkładają
niezależne ramki i otrzymują odrębne środowiska; zniszczenie wewnętrznego afinicznego
strażnika `RuntimeFrame` zdejmuje ramkę ze stosu zarówno przy normalnym powrocie,
jak i przy rozwijaniu stosu (unwind) w interpreterze. Błędy inicjalizacji i ramki
kontekstu zwracają `RuntimeScopeError` (`Initialization(RuntimeInitError) | Context(SysContextError)`).
Natywne wejście do wywołania zwrotnego może zawieść podczas kopiowania posiadanej wartości.

`CapabilityLoan<T>` (`CapabilityLoan.new(&value)`) przechowuje typowane zapożyczenie,
które `CapabilityBinding.from(&loan)` zapisuje w numerowanych tablicach `slots`
lub dynamicznych tablicach `dynamic_ctx` obiektu `CapabilityContext`. Utrzymuj przy
życiu zarówno wartość, jak i posiadacza wypożyczenia dla każdego środowiska,
które z nich korzysta. Poniższy przykład nadpisuje limit (quota) w potomku i odczytuje
z powrotem oba limity. Sprawdzane wyszukiwanie działa w interpreterze; kompilacja
natywna zatrzymuje się na dynamicznym teście typu.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` osadza lokalny dla zadania stan odporności na awarie w linii
(inline), aby uniknąć alokacji na stercie w gorącej ścieżce:

- **Wyłączniki obwodowe (`EnvCircuitBreakers`):** osiem wbudowanych 64-bajtowych
  slotów `EnvInlineCircuitBreaker` przechowuje usługi, których nazwy mieszczą się
  w 24 bajtach UTF-8, a limity polityki spełniają warunki `failures_to_open <= 65535`,
  `trial_limit <= 65535` oraz `cooldown_ms <= 4294967295`. Szersze polityki,
  dłuższe nazwy oraz wpisy powyżej ośmiu trafiają do posiadanej mapy na stercie
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`); ponowna rejestracja usługi
  wbudowanej z parametrami przekraczającymi zwarte limity usuwa jej wbudowany slot
  i przenosi ją do `overflow`. Rejestruj i odpytuj usługi poprzez
  `register_circuit_breaker(name, config)` i `get_circuit_breaker(&name)`.
- **Polityki ponowień i odroczenia:** cztery wbudowane 32-bajtowe sloty
  `EnvInlineRetryPolicy` z opcjonalną mapą `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`
  oraz stosem LIFO `defer_stack` obsługiwanym przez `push_defer` / `run_defers`
  (uruchamianym automatycznie przez `ExecutionEnv.cleanup` przy `Drop`).

`SupervisorSpawnConfig.with_context(&holder)` (możliwy do zbudowania także
przez `SpawnConfigBuilder` z priorytetem zadania `PriorityLevel`) dostarcza ten
sam rodzaj
powiązania do `apply_to_env(parent.fork())`. Odłączone `spawn_with` przyjmuje
obiekt future typu `Send` o wyniku typu `Send` i zwraca `Result`. Jego wartością
sukcesu jest typowany uchwyt dołączenia (join handle) aktywnego egzekutora. Każdy
błąd przejmuje własność wejściowego obiektu future. `NoActiveExecutor` zgłasza brak
egzekutora, `ScopedEnvironment` jawnie aktywne zapożyczone środowisko, a
`UnsupportedConfiguration` nadpisanie, którego egzekutor nie może utrzymać pomiędzy
kolejnymi wywołaniami `poll`. Zobacz [pola środowiska i semantyka fork](/pl/docs/architecture/execution-environment).

## Konfiguracja środowiska wykonawczego {#runtime-configuration}

`with_runtime<R, F>(operation)` inicjalizuje profil `R: RuntimeConfig`, wchodzi
do ramki `RUNTIME_SCOPE_SLOT`, buduje `ExecutionEnv` skonfigurowany z zapożyczonymi
uchwytami do alokatora profilu (oraz egzekutora i sterownika I/O, gdy aktywne są
funkcje `async` / `io`), po czym użycza `(&R, &mut ExecutionEnv)` synchronicznemu
wywołaniu zwrotnemu. Wewnętrzny afiniczny strażnik `RuntimeOwner<R>` gwarantuje,
że `profile.shutdown()` uruchomi się raz po zakończeniu wywołania zwrotnego i jego
środowiska, zarówno przy normalnym powrocie, jak i przy rozwijaniu stosu w
interpreterze. `run` i `run_operation` tworzą zakres bez inicjalizacji własnego profilu.

Profile hostowe (`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`) opierają
swój `RuntimeAllocator` na `TieredAllocator` lub `SimpleAllocator` (w parze ze
śledzeniem dzierżaw lokalnych dla wątku `ProfileTls` na macOS); `EmbeddedRuntime`
używa wbudowanego `StackAllocator<4096>` z `NoopExecutor` i `NoopDriver`.

`core.runtime.config.RuntimeConfig` wiąże każdy profil z alokatoriem,
egzekutorem i sterownikiem I/O. Każdy egzekutor ma swój cykl życia. Kod
generyczny względem `RuntimeExecutor` może sprawdzać liczbę jego zadań i go
zamykać. Na przykład profil synchroniczny nie ma zaplanowanej pracy asynchronicznej.

Profil użycza własnych usług poprzez `allocator_ref()`, `executor_handle()`
oraz `io_driver_ref()`. Zamontuj `RuntimeConfig`, aby je wywołać. Metody te
stanowią część protokołu w każdym profilu, nawet gdy aplikacja nie włącza żadnych
cech (features) pakietu. Własne profile implementują wszystkie trzy akcesory.
Profile synchroniczne mogą zwracać `NoopExecutor`, a profile wbudowane mogą
zwracać `NoopDriver`. Konkretna usługa decyduje o tym, które operacje działają.

Aby przygotować żądanie, zamontuj `IoOp` z `core.runtime.config` (sterowniki
implementują `RuntimeIoDriver`, zwracają `IoCompletion` i zgłaszają błędy przez
`RuntimeIoError`).
Każdy wariant udostępnia pola potrzebne do jego skonstruowania. `Read` i `Write`
przyjmują deskryptor, zapożyczony bufor i przesunięcie. `Connect` przyjmuje
deskryptor i zapożyczony adres gniazda. `Accept` i `Close` przyjmują deskryptor.
Samo skonstruowanie żądania nie wykonuje operacji I/O.

Sterownik pełnego profilu wykonuje operację podczas wywołania `submit` i może
zablokować wywołującego. Pomyślne zlecenie zwraca nieprzezroczysty uchwyt `IoHandle`.
Przekaż go do `wait` na tym samym sterowniku, aby jednorazowo odebrać wynik.
Operacja może zakończyć się błędem nawet wtedy, gdy samo zlecenie powiodło się.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### Wybór profilu środowiska wykonawczego {#choosing-a-runtime-profile}

Domyślna konfiguracja dla macOS i Linuksa na architekturach x86-64 lub ARM64
oraz Windows na x86-64 włącza `runtime = "full"`. Jawne ustawienie runtime
zastępuje tę wartość domyślną. Profil użyty do przygotowania biblioteki określa,
jakie deklaracje zawiera jej archiwum. Okrojone archiwum nie może dostarczyć
`FullRuntime` aplikacji, która go wymaga.

Profile `full` i `single_thread` udostępniają `core.runtime.task_queue`.
Właściciel `WorkDeque` zdejmuje najnowsze zadanie. Złodziej (stealer) pobiera
najstarsze. Zajęty pierścień zwraca `StealResult.Retry` dla `steal()`. Operacje
oczekujące na muteks pierścienia obejmują `push`, `pop`, `try_pop` oraz
`steal_retry`. Egzekutor używa osobnej kolejki dla zaplanowanych zadań.

Platformowy sterownik I/O w profilach `full`, `single_thread` i `no_async`
wykonuje operację podczas `submit`. Zlecenie może blokować. Sterownik kolejkuje
wynik i zwalnia zapożyczony bufor wywołującego przed powrotem. Odczyty i zapisy
mogą zakończyć się częściowo, z maksymalnie 4096 bajtami na jedno zlecenie.
Odbierz każdy wynik dokładnie raz za pomocą `wait(handle)` lub `poll`.
Brakujący uchwyt zwraca `WouldBlock`, dopóki sterownik jest otwarty.

`FullRuntime` i `SingleThreadRuntime` używają `ProfileExecutor`. Jego
kontrakt `AsyncExecutor` dodaje dwie operacje. `block_on(future)` zwraca
powiązany typ `Output` konkretnego obiektu future. `spawn(future)` zwraca
`JoinHandle<F.Output>` i wymaga, aby zarówno obiekt future, jak i jego wynik
spełniały `Send`. Kod potrzebujący którejkolwiek z tych operacji może
zadeklarować ograniczenie `AsyncExecutor`.

## Konfigurowanie workerów asynchronicznych {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` nadpisuje liczbę workerów profilu.
Zero utrzymuje odpytywanie (polling) w wątku wywołującym. Wartość dodatnia
żąda tylu właśnie workerów. Wartość ujemna zwraca błąd.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

Przekaż zwalidowaną konfigurację do `AsyncRuntime.with_config`. Pełny profil
żąda liczby logicznych CPU hosta. Profil jednowątkowy ustawia tę liczbę na zero
i wyłącza kradzież pracy (work stealing).

## Metryki i benchmarki środowiska wykonawczego — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` definiuje również lekką fasadę metryk `Runtime` oraz wbudowane
środowisko benchmarkowe używane przez funkcje `@bench`:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

Metody fasady `Runtime` są akcesorami zastępczymi, które zwracają `0`
(`current_epoch`, `memory_usage`, `allocation_count`) albo wykonują puste
wywołania (`advance_epoch`, `validate_all`).

Do pomiaru czasu opartego na iteracjach `core.runtime` udostępnia `Bencher`
(`new`, `iter`, `ns_per_iter`, `elapsed`, `with_iterations`), funkcję pomocniczą
`benchmark(name, f) -> BenchmarkResult`, typ `BenchmarkResult` (`name`,
`ns_per_iter`, `iterations`, `total_ns`) oraz kontekst `Benchmark` (`new`, `run`,
`report`).

`core.runtime` reeksportuje również niskopoziomowe funkcje wewnętrzne środowiska
wykonawczego z `core.intrinsics` na potrzeby łączenia egzekutora i nadzorcy:
`global_allocator`, `default_executor`, `default_io_driver`,
`middleware_chain_empty`, `single_thread_block_on`, `exec_with_recovery`,
`spawn_supervised`, `supervisor_log_escalation` oraz `supervisor_set_parent`.

## Nadzór — `runtime.supervisor` {#supervision-runtime-supervisor}

Nadzór w stylu Erlang/OTP nad zadaniami asynchronicznymi. Nadzorca jest
właścicielem zbioru dzieci; każde dziecko ma specyfikację `ChildSpec`, która
deklaruje sposób reakcji nadzorcy na awarię dziecka.

### Kluczowe typy {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // zrestartuj tylko zawodzące dziecko
    | OneForAll          // zrestartuj wszystkie dzieci przy dowolnej awarii
    | RestForOne;        // zrestartuj zawodzące dziecko i jego następców

// NIE `RestartStrategy` — ta nazwa należy do innego typu w
// `runtime.env`. Wariant nadzorcy ma prefiks.
public type SupervisorRestartStrategy is
    | Permanent          // zawsze restartuj
    | Transient          // restartuj tylko przy nienormalnym zakończeniu
    | Temporary;         // nigdy nie restartuj

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // restart zainicjowany przez operatora
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// Śledzenie, a nie para ustawień: liczniki są atomowe i żyją
// w typie, więc nadzorca odczytuje okno bez blokady.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// Brak fabryki `start`, brak listy `modules`, brak `ty`, brak `significant` —
// dziecko jest nazwane i zaplanowane, a praca trafia do
// `SupervisorHandle.supervise` zamiast być przechowywana w specyfikacji.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // wyższy uruchamia się wcześniej, zatrzymuje później
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // anuluj, poczekaj, potem wymuś
    | Brutal   { public timeout_ms: UInt32 }   // wymuś po minimalnym limicie czasu
    | Infinite;                                // czekaj w nieskończoność
```

`ChildSpec.new(name)` daje Transient / 5000 ms / 10 restartów na 60 s /
priorytet 100; `ChildSpec.permanent(name)` różni się wyłącznie strategią restartu.
`ShutdownStrategy.graceful()` to 5000 ms, a `ShutdownStrategy.brutal()` to 100 ms.

`ChildSpec` i `SupervisorRestartStrategy` implementują `Clone`. Klonowanie
specyfikacji dziecka zachowuje jego nazwę, politykę restartu, limity, limit
czasu i priorytet. Konfiguracja może również przechowywać i klonować opcjonalną
specyfikację dziecka.

### Tworzenie nadzorcy {#creating-a-supervisor}

```verum
// Okno występuje tu jako dwie zwykłe liczby; `RestartIntensity` to
// śledzący typ wykonawczy, który nadzorca buduje z nich. Nie ma
// `AutoShutdownStrategy`, a nazwa to `Text`, nie `Maybe<Text>`.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // oraz pozostałe dwie
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

Przekaż fabrykę do `supervise`, aby każdy restart tworzył świeży obiekt future.
Użyj `status()`, aby sprawdzić liczbę zarejestrowanych i działających dzieci.
Podczas `shutdown()` nadzorca zamyka rejestrację i zatrzymuje swoje dzieci
w kolejności priorytetów.

`set_parent(&parent)` utrzymuje słabe dowiązanie. Utrzymuj uchwyt do rodzica tak
długo, jak długo powinien on odbierać eskalacje. Próba powiązania nadzorcy z samym
sobą lub z jednym z jego potomków zwraca `SupervisorError.InvalidSpec` i zachowuje
dotychczasowego rodzica.

### Wbudowane skróty {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### Eskalacja {#escalation}

Gdy nadzorca przekroczy `RestartIntensity`, eskaluje do swojego nadzorcy
nadrzędnego zgodnie z `EscalationPolicy`:

```verum
public type EscalationPolicy is
    | RestartSubtree         // zrestartuj każde dziecko tego nadzorcy
    | EscalateToParent       // wariant @default
    | Terminate              // zatrzymaj całe drzewo
    | LogAndIgnore;          // dla niekrytycznych dzieci

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` podąża za aktywnymi łączami do rodzica, aż dotrze do nadzorcy
z inną polityką. Jeśli ostatni nadzorca w łańcuchu również używa
`EscalateToParent`, loguje awarię i zamyka swoje dzieci. Komunikat eskalacji
zawiera pierwotną awarię oraz identyfikatory nadzorców, którzy go przekazali dalej.

## Odzyskiwanie po błędach — `runtime.recovery` {#recovery-runtime-recovery}

Pętle ponowień, wyłączniki obwodowe, wycofanie (backoff) i rozproszenie
(jitter). Dostępne w każdym profilu (w tym `no_async` — postać synchroniczna
korzysta z tych samych typów).

### Ponawianie prób {#retry}

Każda nazwa w tym module nosi prefiks `Recovery` — nieprefiksowane
`BackoffStrategy` i `RetryPolicy` nie są zadeklarowane. Opóźnienia wyrażane
są w milisekundach, nie w `Duration`, i nie ma wariantu Fibonacciego.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // natychmiastowe ponowienie

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // mnożnik 2
}

// Typ sumaryczny, a nie typ funkcyjny.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // przekroczenia czasu, zerwanie połączenia
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // procent 0-100 opóźnienia
    | Fixed(UInt64)                    // plus lub minus tyle ms
    | Full;                            // 0 .. opóźnienie

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// Konfiguracja i polityka to dwa osobne typy: polityka przechowuje
// bieżący stan wykonania.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // zarejestrowane ponowienia; zaczyna od zera
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

Polityka ponowień przejmuje własność komunikatu przekazanego do
`record_retry(message)`. Najnowszy komunikat jest dostępny w `last_error`.
Wywołanie `reset()` czyści go i zeruje `current_attempt`. Licznik całego
czasu życia `total_retries` zostaje zachowany.

### Wyłącznik obwodowy {#circuit-breaker}

```verum
// Trzy gołe warianty — termin i liczba prób to stan na
// wyłączniku, a nie ładunek samego stanu.
public type RecoveryCircuitState is
    | Closed                 // normalny
    | Open                   // odrzucający
    | HalfOpen;              // testowanie powrotu do sprawności

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // Open -> HalfOpen po tym czasie
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* stan atomowy */ };
public type CircuitBreakerStats is { /* liczniki */ };
public type CircuitBreakerError<E> is
    | Open                     // wyłącznik odrzucił wywołanie; brak błędu wewnętrznego
    | Failed(E);               // wywołanie zostało uruchomione i zawiodło, niosąc E
```

`execute_with_retry` przyjmuje mutowalną politykę oraz bezargumentową funkcję.
Każda próba wywołuje tę funkcję, aby utworzyć świeży obiekt future o typie
`Output = Result<T, E>`. `execute_with_circuit_breaker` przyjmuje współdzielony
wyłącznik oraz ten sam rodzaj funkcji. Otwarty wyłącznik zwraca
`CircuitBreakerError.Open` przed wywołaniem funkcji. Nieudane wywołanie zwraca
`CircuitBreakerError.Failed(error)`, nawet gdy skonfigurowany predykat wyklucza
ten błąd z licznika awarii.

Obie funkcje pomocnicze mogą zwrócić referencję, którą fabryka już przechowuje.
Wskazywany obiekt musi przeżyć zwrócony wynik. Obiekt future może zostać
zawieszony, a następnie zwrócić tę referencję. Zwrócenie referencji do pola
będącego własnością tymczasowego obiektu future pozostawiłoby wywołującego
z wiszącą referencją, dlatego kompilator odrzuca taką implementację.

### Warianty wbudowane (inline) {#the-inline-variants}

`InlineCircuitBreaker` i `InlineRetryPolicy` są przechowywane przez wartość,
aby uniknąć alokacji na stercie w gorącej ścieżce; opisane wyżej
`RecoveryCircuitBreaker` i `RecoveryRetryPolicy` służą do długowiecznego stanu
współdzielonego między zadaniami. `RuntimeRecoveryStrategy` wybiera między nimi.

## Wątki — `runtime.thread` {#threads-runtime-thread}

Wątki na poziomie systemu operacyjnego. Dostępne wyłącznie w profilach
obsługujących wielowątkowość (`full`, `no_async`). Zawieszone w `single_thread`,
`no_heap`, `embedded`. Moduł deklaruje
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`
jako swoją granicę wspieranych platform; FreeBSD jest wykluczony na granicy
modułu, zamiast spadać do implementacji hosta.

Na macOS `ThreadId.current()` i `Thread.current_id()` zwracają identyfikator
jądra Darwin dla wątku wywołującego. Oddanie sterowania (yield) zachowuje ten
identyfikator. `Thread.available_parallelism()` zwraca liczbę procesorów
dostępnych dla procesu. `Thread.sleep_ms(n)` i `Thread.sleep(duration)`
usypiają wątek wywołujący. Zerowy lub ujemny czas trwania powoduje natychmiastowy
powrót. Szeregowanie zadań może sprawić, że dodatni czas uśpienia potrwa dłużej
niż żądano.

Na natywnym macOS `Thread.builder().name("sum").spawn(calculate)` uruchamia
wątek dołączalny (joinable). Jeśli `calculate` zwraca `19 * 4 - 3`, dołączenie
uchwytu zwraca `Result.Ok(73)`. Wywołanie zwrotne musi być synchroniczne i nie
może przechwytywać żadnych wartości. Domknięcie z przechwyconą zmienną lokalną
lub odrzucony rozmiar stosu zwraca `ThreadError.SpawnFailed` przed uruchomieniem
wywołania zwrotnego. Użyj `ThreadBuilder.spawn`, aby obsłużyć błąd uruchomienia.
Wygodna funkcja `Thread.spawn` panikuje w razie błędu. Wysokopoziomowy
budowniczy zwraca `SpawnFailed` na natywnym Linuksie i Windowsie.

Uchwyt można dołączyć raz. Jego identyfikator staje się dostępny w momencie
uruchomienia workera. Dołączenie czeka na workera i przenosi jego wynik do
wywołującego. Panika w wywołaniu zwrotnym daje `ThreadError.Panicked`. Nieudane
natywne dołączenie daje `ThreadError.JoinFailed`. Zniszczenie niedołączonego
uchwytu odłącza workera. Jego wynik jest zwalniany po zakończeniu pracy workera.

Interpreter zgłasza nieobsługiwaną operację dla `pthread_create`, `pthread_join`
oraz `pthread_detach`, w tym deklaracji z jawną obcą nazwą linkowania. Odrzuca
również surowe linuksowe wywołania systemowe `clone` i `clone3`.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* pola prywatne */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` zapisuje do 64 aktywnych ramek w wątku wywołującym,
zaczynając od wywołania najbardziej wewnętrznego. Interpreter dostarcza nazwy
funkcji i dostępne lokalizacje w źródłach. Jego ramki mają zerowy wskaźnik
instrukcji. Natywne ramki na macOS zawierają adresy powrotu. Ich pola symbolu
i źródła są puste. Inne cele natywne mogą zwracać pusty ślad.

Użyj `trace.len()` lub `trace.is_empty()` przed indeksowaniem `trace.frames()`.
Na przykład `trace.frames()[0].ip` odczytuje najbardziej wewnętrzny adres powrotu
na natywnym macOS. `StackTrace.empty()` konstruuje pusty ślad na każdym poziomie.

## Blokujące pule workerów {#blocking-worker-pools}

Używaj `ThreadPool` do zadań blokujących z argumentem całkowitym. Używaj wolnej
funkcji lub domknięcia bez przechwyconych wartości. Zlecenie sprawdza obiekt
wywoływalny nawet wtedy, gdy trafia ono przez inną funkcję. Wywołanie zwrotne
przechwytujące wartość lub referencję jest odrzucane, zanim zadanie wejdzie do
kolejki.

Pula lokalna ponownie wykorzystuje swoje workery. Pula ogólnoprocesowa uruchamia
się przy pierwszym zleceniu. `pool.submit(func, arg)` jest metodą instancji,
natomiast `ThreadPool.global_submit(func, arg)` jest metodą **statyczną** na
`ThreadPool`; obie przyjmują `fn(Int) -> Int` i zwracają `PoolTaskHandle`, dzięki
czemu zadania można odbierać w dowolnej kolejności.

| Metoda | Rodzaj | Sygnatura |
|---|---|---|
| `ThreadPool.new` | Statyczna | `fn new(num_workers: Int) -> ThreadPool` (domyślnie `4`, gdy `<= 0`) |
| `ThreadPool.submit` | Instancji | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | Statyczna | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | Instancji | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | Statyczna | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | Instancji | `fn join(&mut self) -> Int` (idempotentna; kolejne wywołania zwracają `0`) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

Interpreter wykonuje zadania zlecone przez `submit` i `global_submit` w wątku
wywołującym. Na Darwinie natywne workery wykonują wywołanie zwrotne w wątkach
systemu operacyjnego. Inne cele natywne nie udostępniają tej puli. Dodatnia
liczba workerów określa rozmiar puli lokalnej. Przekazanie zera lub wartości
ujemnej wybiera czterech workerów.

Dla zadania, które samo publikuje swoje zakończenie, użyj
`pool.dispatch(callback, arg)` lub `ThreadPool.global_dispatch(callback, arg)`.
Obie przyjmują `fn(Int)` i zwracają `Unit`. Publiczne wywołania zwrotne puli
muszą zakończyć się bez zawieszania. Na Darwinie `dispatch` powraca, gdy kolejka
przyjmie zadanie. Pełna kolejka czeka na zwolnienie miejsca. Interpreter
uruchamia lokalne wywołanie zwrotne podczas zlecania i kolejkuje zagnieżdżone
wywołania globalne na następną turę planisty. Zamknięcie puli lokalnej opróżnia
przyjęte przez nią zadania.

Asynchroniczni workerzy bazodanowi i obserwatorzy systemu plików wchodzą przez
odrębną operację planisty. Interpreter kolejkuje workera przed uruchomieniem
jego pierwszej instrukcji i zachowuje jego wartości lokalne pomiędzy oddaniami
sterowania (yield).

Zniszczenie puli lokalnej dołącza jej workery. Uchwyt zakończenia może przeżyć
tę pulę. Jego pierwsze `join()` zwraca wynik wywołania zwrotnego, a kolejne
wywołania zwracają zero. Zniszczenie nieodebranego uchwytu czeka na zakończenie
i odrzuca wynik.

## Czas — `runtime.time` {#time-runtime-time}

`runtime.time` jest cienkim reeksportem kanonicznych, podłączonych deklaracji
z `core.intrinsics.runtime.time` — jednego źródła prawdy dla obu poziomów,
utrzymującego pojedynczą definicję kanoniczną zamiast powielania drzew
środowiska wykonawczego. `Instant`, `Duration` oraz typy kalendarzowe
znajdują się w [`core.time`](/pl/docs/stdlib/time), a nie tutaj.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — monotoniczne nanosekundy
    realtime_secs,     // fn() -> Int64  — sekundy Uniksowe
    realtime_nanos,    // fn() -> UInt64 — nanosekundy Uniksowe
    num_cpus,          // fn() -> Int    — liczba logicznych CPU
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

Zamontowania u konsumentów zachowują kwalifikowany cel każdego reeksportu.
`core-tests/runtime/time/` sprawdza `monotonic_nanos` oraz `num_cpus` poprzez
ten łącznik, aby upewnić się, że docierają do właściwych implementacji
środowiska wykonawczego.

## Pamięć lokalna wątku — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` to cienki reeksport `core.intrinsics.runtime.tls` — surowego
API slotów nad dedykowanym magazynem `user_tls_slots` (kody operacji VBC
`TlsGet` `0xE9` / `TlsSet` `0xEA`, podkody `SyncExtended` `0xF3` `TlsSlot*`
`0x50–0x54` oraz `PushContext` / `PopContext` `0xB3` / `0xB4`; system
kontekstów wypełnia osobne wysokie sloty i nie może kolidować).

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — zbalansowana para:
    tls_frame_pop,     // fn()                  — zdejmuje GÓRNĄ ramkę
    tls_read_ptr, tls_write_ptr,      // <T> surowy dostęp z przesunięciem
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

Zwróć uwagę na dyscyplinę ramek: `tls_frame_pop()` NIE przyjmuje żadnego
argumentu — jest to zdjęcie ze zbalansowanego stosu, a nie przywracanie
adresowane tokenem.

## Alokatory stosu / areny / puli — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

Alokatory o deterministycznym opóźnieniu na stałych buforach `[Byte; SIZE]`.
PODSTAWOWYM zastosowaniem są profile `no_heap` / `embedded` (alokator
EmbeddedRuntime). Moduł nie jest bramkowany przez cfg; jego samowystarczalne
implementacje są również dostępne w pełnym środowisku wykonawczym (areny żądań,
pule połączeń). Rzeczywisty interfejs API:

```verum
public type StackAllocator<const SIZE: Int> is { /* bufor + wierzchołek bump + watermark */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* porcjowany */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* lista wolnych */ };
// Predefiniowane: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // wyłącznie LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // zachowuje najwyższy poziom zużycia (watermark)
    public fn reset_all(&mut self);   // zeruje również watermark
}
```

Wszystkie trzy alokatory implementują `core.mem.allocator.Alloc`. Alokacje na
stosie wyrównują zwracany adres wewnątrz bufora bazowego. Arena przechodzi do
kolejnego fragmentu, gdy żądany rozmiar i wyrównanie nie mieszczą się w
bieżącym. Pula śledzi swoje wolne bloki oddzielnie od ich zawartości, w tym
bloki mniejsze od słowa maszynowego. Zbyt duże żądanie lub wyczerpanie pamięci
zachowuje żywe alokacje. Realokacja zachowuje zainicjalizowany prefiks mieszczący
się w nowym rozmiarze.

Ta pula ma miejsce na jeden blok. Druga alokacja zgłasza wyczerpanie, a bajt w
pierwszym bloku pozostaje czytelny aż do jego zwolnienia.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

Konkretne typy i wywołania przez `Alloc` działają w VBC skompilowanym ze źródeł
oraz zapisanym. Ładowanie metody ze stałą generyczną z archiwum biblioteki
standardowej ma osobne ograniczenie wyszukiwania metod.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` oraz `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` opakowują
mutowalne zapożyczenie `StackAllocator` lub `ArenaAllocator` i automatycznie
przywracają jego punkt zapisu przy `Drop`. Wygodne aliasy obejmują `SmallArena`
(4 KiB × 16), `MediumArena` (16 KiB × 32) oraz `ConnectionPool`
(`PoolAllocator<1024, 128>`).

Wymuszanie profili na etapie budowania — na przykład odrzucanie `Heap.new(v)` w
`no_heap` — jest niezaimplementowane; zobacz
[poziomy środowiska wykonawczego → profile](/pl/docs/architecture/runtime-tiers#axis-3-runtime-profiles).

## Mostek kontekstów — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` łączy emitowane w AOT instrukcje `CtxGet`, `CtxProvide`,
`CtxEnd` oraz trampoliny uruchamiania zadań z kanonicznym magazynem slotów w
`core.sys.common` (sloty TLS platformy w trybie AOT; `ContextStack` interpretera
na Poziomie 0).

| Funkcja | Sygnatura | Zachowanie |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | Odczytuje surowe słowo slotu dla `slot_id` lub `0`, jeśli nieustawione albo poza zakresem. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | Zapisuje `value` w slocie `slot_id`; panikuje, jeśli `slot_id` jest poza `0..CONTEXT_SLOT_COUNT`. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | Czyści slot `slot_id` przy wyjściu z zakresu; panikuje, jeśli `slot_id` jest poza `0..CONTEXT_SLOT_COUNT`. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | Zlicza aktualnie zajęte sloty kontekstów w `0..CONTEXT_SLOT_COUNT`. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | Kopiuje `count` spakowanych 16-bajtowych wpisów `(slot_id: Int64, value: Int64)` z bufora uruchamiania rodzica do slotów TLS wątku potomnego ze strażnikami wskaźnika pustego, ujemnej liczby oraz przepełnienia. |

## Kolejki kradnące pracę i kolejki ograniczone — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` dostarcza chronione muteksem generyczne kolejki
dwustronne kradnące pracę (work-stealing) oraz ograniczoną kolejkę MPMC FIFO
(odrębną od wewnętrznej kolejki `ChaseLevDeque` o stałym rozmiarze używanej przez
egzekutor). Właściciele zdejmują najnowsze zadanie (`pop_back`), podczas gdy
złodzieje pobierają najstarsze (`pop_front`).

| Typ | Główne metody | Semantyka |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | Wynik nieblokującej próby kradzieży (`Retry`, gdy blokada kolejki ofiary jest zajęta). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | Kolejka dwustronna po stronie właściciela (`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). Implementuje `Send` + `Sync`, gdy `T: Send`. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | Klonowalny uchwyt złodzieja. `steal()` pomija zajęte pierścienie z wynikiem `Retry`; `steal_retry()` i `steal_batch()` oczekują na blokadę. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | Zbiór kolejek per worker z cyklicznym (round-robin) kradnięciem od rówieśników, które przesuwa `start_index` po sukcesie. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | Ograniczona kolejka MPMC FIFO (pojemność zaokrąglona w górę do potęgi dwójki, minimum 2). Pełna kolejka zwraca `Result.Err(value)` bez porzucania elementu. |

## Typowana współbieżność — `core.concurrency` {#typed-concurrency-core-concurrency}

Wyższopoziomowe modele typowanej współbieżności wykraczające poza `core.async`
oraz `core.sync` opisano w **[`core.concurrency`](/pl/docs/stdlib/concurrency)**:

- `core.concurrency.process` — algebra procesów Hoare-CSP oraz rachunku π, w
  której współbieżne procesy komponują się przez typowane kanały.
- `core.concurrency.session` — protokoły kanałów z typami sesyjnymi
  Honda-Vasconcelosa-Kubo (`Send`, `Recv`, `End`) sprawdzane w czasie kompilacji,
  aby zapobiegać niezgodnościom protokołu i zakleszczeniom.

Wykonywanie procesów potomnych systemu operacyjnego (`Command`, `Child`,
`ExitStatus`, `Stdio`) opisano w **[`core.io`](/pl/docs/stdlib/io)** (`core.io.process`).
Sterowanie terminalem i TTY opisano w **[`core.term`](/pl/docs/stdlib/term)**.

## Zobacz też {#see-also}

- **[architektura → środowisko wykonawcze](/pl/docs/architecture/execution-environment)**
  — pełny układ θ+ i cykl życia.
- **[architektura → poziomy środowiska wykonawczego](/pl/docs/architecture/runtime-tiers)**
  — tryb wykonania, poziomy bezpieczeństwa CBGR i sześć profili środowiska wykonawczego.
- **[stdlib → async](/pl/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, kanały, strumienie.
- **[stdlib → współbieżność](/pl/docs/stdlib/concurrency)** — algebra procesów
  rachunku π oraz protokoły z typami sesyjnymi.
- **[stdlib → io](/pl/docs/stdlib/io)** — pliki, strumienie i procesy potomne (`core.io.process`).
- **[stdlib → sync](/pl/docs/stdlib/sync)** — muteksy, rwlocki,
  operacje atomowe, bariery.
- **[stdlib → term](/pl/docs/stdlib/term)** — stylowanie terminala, układ oraz prymitywy TTY.
- **[język → asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)**
  — konstrukcje językowe widoczne dla użytkownika.
- **[język → obsługa błędów](/pl/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
