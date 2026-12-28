---
sidebar_position: 15
title: "Środowisko wykonawcze (θ+)"
description: "Jak pamięć, uprawnienia, odzyskiwanie po błędach i współbieżność łączą się w jedną strukturę uruchomieniową — wnętrze środowiska uruchomieniowego Verum, udokumentowane zgodnie z implementacją."
locale: "pl"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/pl/docs/architecture/execution-environment"
---

# Zunifikowane środowisko wykonawcze (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` przechowuje ustawienia pamięci, powiązania
uprawnień, stan odzyskiwania po błędach oraz tożsamość zadania jawnie
utworzonego środowiska wykonawczego. `ExecutionEnv.new()` tworzy samodzielny
korzeń. `core.runtime.run` dostarcza świeży korzeń do synchronicznego wywołania
zwrotnego jako `&mut ExecutionEnv`. Zapożyczenie należy zachować wewnątrz
wywołania zwrotnego. `fork()` tworzy potomka z własną tożsamością i łączem do
identyfikatora rodzica.

## Szybki start {#quick-start}

Dostarcz jawną wartość kontekstu i odczytaj ją przez granicę wywołania, aby zobaczyć w działaniu model zależności środowiska wykonawczego Verum:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## Pola środowiska {#environment-fields}

| Sekcja | Zawartość |
| --- | --- |
| Nagłówek | ID środowiska, czas utworzenia, ID rodzica, flagi |
| `MemoryContext` | Poziom CBGR, alokator, śledzenie generacji, stan granicy wysyłania (`send-boundary`) |
| `CapabilityContext` | Gniazda kontekstów i powiązania dynamiczne |
| `RecoveryContext` | Nadzorca (supervisor), wyłączniki (circuit breakers), polityki ponowień, odroczone procedury obsługi |
| `ConcurrencyContext` | Planista, sterownik I/O, izolacja, równoległość i tożsamość zadania |

## Filar 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

Samodzielny korzeń nie ma podłączonego alokatora. Skonfigurowane środowisko
zapożycza alokator ze swojego profilu nadrzędnego.

### Poziomy bezpieczeństwa w czasie wykonania (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` w `core/runtime/env.vr` wybiera ustawienie środowiska
dla bieżącej kompilacji: `Tier0_Full` w `@cfg(debug_assertions)`,
`Tier3_Unchecked` w `@cfg(runtime = "embedded")` oraz `Tier1_Epoch`
w pozostałych przypadkach.

Przypisywany faktycznie przez kompilator poziom dla pojedynczej referencji to
trójwariantowy `CbgrTier` w `crates/verum_cbgr`; zobacz
[poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers), aby poznać powody,
dla których oba nie pokrywają się jeden do jednego. Poniższe cztery warianty to
własny typ wyliczeniowy tego pola:

| Wariant           | Budżet projektowy na dereferencję | Gwarancja                                    |
|-------------------|-----------------------------------|----------------------------------------------|
| `Tier0_Full`      | cel < 15 ns                       | Pełny CBGR: generacja + epoka + granice      |
| `Tier1_Epoch`     | budżet ~8 ns                      | Wyłącznie generacja + epoka                  |
| `Tier2_Gen`       | budżet ~3 ns                      | Wyłącznie generacja                          |
| `Tier3_Unchecked` | 0 ns                              | Brak sprawdzeń w czasie wykonania (wymaga `unsafe`) |

Dla poszczególnych referencji kompilator wybiera minimalny `CbgrTier`, którego
poprawność potrafi udowodnić. Zobacz [wnętrze CBGR](/pl/docs/architecture/cbgr-internals),
aby poznać analizę ucieczki (escape analysis) kierującą tym wyborem.

### Semantyka rozwidlenia (zadania potomne) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

Potomek dziedziczy alokator i startuje z własnym śledzeniem generacji.
Rozwidlenie ustawia flagę `send_boundary`.

Każda alokacja `Shared<T>` przechowuje własne liczniki silnych i słabych
odwołań. Nowy właściciel zaczyna z licznikiem silnych odwołań równym jeden.
Sklonowanie właściciela podnosi ten licznik do dwóch. Gdy sklonowany właściciel
opuszcza swój blok, licznik wraca do jednego.

## Filar 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### Dostarczanie i pobieranie wartości {#providing-and-retrieving-a-value}

Utwórz `CapabilityLoan<T>` z istniejącej wartości i przekaż referencję do tego
uchwytu funkcji `provide`. Powiązanie utrzymuje zapożyczenie uchwytu. Zarówno
uchwyt, jak i jego wartość muszą żyć aż do ostatniego użycia środowiska.
`get<T>()` zwraca `Maybe<&T>` i sprawdza żądany typ względem typu
zarejestrowanego przez uchwyt. Inny rekord o identycznych polach jest innym
typem. Kompilacja natywna tego sprawdzanego wyszukiwania zatrzymuje się na
teście typu w czasie wykonania. Interpreter obsługuje je w kodzie skompilowanym
ze źródeł oraz w zapisanym kodzie bajtowym.

### Numerowane gniazda {#numbered-slots}

`set_slot` instaluje typowany uchwyt pod jawnym indeksem. `get_slot<T>` sprawdza
granice gniazda oraz zarejestrowany typ. Wpisy numerowane oraz wpisy dynamiczne
mają osobne mapy. Wyszukanie może zwrócić `Maybe.None` bez dostępu do wartości.

### Rozwidlanie powiązań {#forking-bindings}

`fork()` kopiuje obie tabele powiązań. Rodzic i potomek mogą odczytywać tę samą
dostarczoną wartość. Zastąpienie powiązania u potomka pozostawia tabelę rodzica
nienaruszoną. Oryginalny uchwyt musi pozostać żywy tak długo, jak długo
któraś z tabel odwołuje się do niego.

## Filar 3 — `RecoveryContext` {#pillar-3-recoverycontext}

Odporność na awarie zintegrowana z drzewem nadzoru. Kluczowym szczegółem
jest to, że typowe przypadki są przechowywane **w linii (inline)**, a nie na
stercie: gorąca ścieżka nie ponosi żadnych alokacji.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64 bajty {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

Każde środowisko posiada osiem zwartych gniazd `EnvInlineCircuitBreaker` oraz
tabelę przepełnienia (`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`).
Zwarte gniazdo mieści nazwę usługi do 24 bajtów UTF-8, 16-bitowe liczniki awarii
(`<= 65535`) i prób (`<= 65535`) oraz 32-bitowy czas wyciszenia w milisekundach
(`<= 4294967295`). Szersze polityki, dłuższe nazwy i dodatkowe wpisy trafiają
do mapy przepełnienia; ponowna rejestracja usługi inline z parametrami spoza
zwartych granic usuwa jej gniazdo inline i przenosi ją do `overflow`. Usługi
rejestruje się przez `register_circuit_breaker` i odpytuje przez
`get_circuit_breaker`, który zwraca `Maybe.None` dla niezarejestrowanej nazwy.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 bajty {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

Cztery gniazda przechowują polityki ponowień inline (`EnvInlineRetryPolicy`
wewnątrz `RecoveryContext` w `core/runtime/env.vr`, korzystający z powyższego
układu z polami `backoff_strategy`, `jitter_factor` oraz `_padding: [Byte; 12]`;
`core/runtime/recovery.vr` definiuje osobny 32-bajtowy typ `InlineRetryPolicy`
z polami `backoff_type`, `jitter_type`, `jitter_value` oraz `_padding: [Byte; 11]`).
Opcjonalna mapa `retry_policies_overflow` należy do środowiska.

### Reguły dziedziczenia {#inheritance-rules}

Potomek dziedziczy nadzorcę i ustawienia ponowień. Rozpoczyna z pustą tabelą
wyłączników (breakers) oraz pustym stosem `defer`. Rodzic zachowuje własne
tabele.

### Odroczone procedury obsługi {#deferred-handlers}

`push_defer` rejestruje `fn()` w tym środowisku. `run_defers()` zdejmuje
procedury obsługi w odwrotnej kolejności rejestracji i wywołuje każdą
jednokrotnie. Ten jawny stos może być używany niezależnie od leksykalnego
`defer` języka.

## Filar 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

Nowo utworzone środowisko ma własny identyfikator zadania. Rozwidlenie zapisuje
tożsamość rodzica, dziedziczy skonfigurowane usługi i startuje z własną pamięcią
lokalną zadania (task-local storage). Samodzielny korzeń pozostawia egzekutor
i sterownik I/O puste.

## Modele izolacji {#isolation-models}

`Shared`, `SendOnly` i `Full` to ustawienia środowiska. Ustawienie nadpisania
izolacji lub priorytetu w `SupervisorSpawnConfig` opisuje potomka o ograniczonym
zakresie. Odłączone API przesyłania zadań zwraca przyszłość (future)
wywołującemu dla ustawień, których jego planista nie potrafi zastosować.

## Profile uruchomieniowe {#runtime-profiles}

Biblioteka standardowa jest zorganizowana wokół **sześciu profili uruchomieniowych**
oznaczonych przez `@cfg(runtime = "...")` w katalogach `core/runtime/` oraz
`core/sys/`. Taksonomia odpowiada **[Poziomom i profilom uruchomieniowym](/pl/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**:

:::caution{title="Wybór profilu uruchomieniowego"}
Te sześć profili definiuje docelową taksonomię biblioteki standardowej, a moduły
są odpowiednio opatrzone atrybutami `@cfg(runtime = "...")`. Nie istnieje flaga
CLI ani klucz manifestu `[build] runtime` pozwalający wybrać profil, a
odrzucanie nieobsługiwanych funkcji w czasie kompilacji (takie jak odmowa
konsolidacji `Heap<T>` w trybie `no_heap`) nie jest zaimplementowane.
Prekompilator stdlib wyklucza profile `embedded` i `none` poprzez
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` w `verum_compiler::module_utils`,
podczas gdy pozostałe cztery są wkompilowywane.
:::

| Profil | Egzekutor | Sterta | Wątki | Sterownik I/O | Zastosowanie |
|---|---|---|---|---|---|
| `full` | Work-stealing | Alokator systemowy | Wątki OS | `io_uring` / `kqueue` / IOCP | Serwery, narzędzia CLI, aplikacje desktopowe |
| `single_thread` | Kooperacyjny | Alokator systemowy | Tylko bieżący | Jednowątkowy reaktor | WASM, przeglądarka, jednordzeniowe systemy wbudowane |
| `no_async` | — | Alokator systemowy | Wątki OS | Blokujące POSIX / Windows | Narzędzia wsadowe, CLI bez futures |
| `no_heap` | Kooperacyjny | Wyłącznie stos | Tylko bieżący | Wyłącznie odpytywanie (polling) | Czas rzeczywisty, krytyczne pod względem bezpieczeństwa |
| `embedded` | — | Wyłącznie stos | Tylko bieżący | Wyłącznie MMIO / rejestry | Mikrokontrolery, systemy wolnostojące (freestanding) |
| `no_runtime` (`@cfg(runtime = "none")`) | — | Wyłącznie stos | Tylko bieżący | Brak | Brak jakiegokolwiek środowiska uruchomieniowego — `core/sys/no_runtime.vr` |

W `core/runtime/config.vr` typy `FullRuntime`, `SingleThreadRuntime` oraz
`SyncRuntime` implementują `RuntimeIoDriver` przez `PlatformIOEngine`
(ograniczone transfery blokujące podczas `submit` z zakolejkowanymi
zakończeniami o pojedynczym dostarczeniu będącymi na własność), podczas gdy
`@cfg(any(runtime = "no_heap", runtime = "embedded"))` mapuje zarówno
`no_heap`, jak i `embedded` na `EmbeddedRuntime` (`StackAllocator<4096>`,
`NoopExecutor`, `NoopDriver`).

## Cykl życia zakresu i zadania {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` sprawdza `ctx_has(RUNTIME_SCOPE_SLOT)` (gniazdo
`12_u8`), aby zaraportować, czy wątek wywołujący znajduje się wewnątrz
aktywnego zakresu uruchomieniowego. `run`, `run_operation` (nad `RuntimeOperation`)
oraz `with_runtime<R, F>` wchodzą w afiniczną ramkę `RuntimeFrame`, która
odkłada na stos lokalną dla wątku ramkę kontekstu i instaluje swój token
w `RUNTIME_SCOPE_SLOT`, zwracając `Result<(), RuntimeScopeError>`
(`Initialization(RuntimeInitError) | Context(SysContextError)`). `with_runtime`
opakowuje również zainicjalizowany profil w afiniczny typ `RuntimeOwner<R>`,
którego `Drop` uruchamia `profile.shutdown()` po wyjściu z wywołania zwrotnego
i środowiska. Zagnieżdżone zakresy odkładają niezależne ramki i otrzymują
odrębne środowiska; przy powrocie lub rozwijaniu stosu (unwind) interpreter
przywraca poprzednie lokalne dla wątku gniazda kontekstu. Natywne rozwijanie
stosu może zakończyć się niepowodzeniem przed dotarciem do wywołania zwrotnego.

Środowisko jest przekazywane bezpośrednio do wywołania zwrotnego z zakresem jako
`&mut ExecutionEnv`, zamiast być udostępnianym przez globalne wyszukiwanie
otoczenia lub osobne funkcje wejścia/wyjścia. `ExecutionEnv` udostępnia
`id()`, `parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`,
`capabilities()` / `capabilities_mut()`, `error_recovery()` /
`error_recovery_mut()`, `concurrency()` / `concurrency_mut()` oraz `cleanup()`
(wywoływane również automatycznie przez `Drop`).

`SupervisorSpawnConfig.apply_to_env(parent.fork())` aplikuje typowane
powiązania oraz obsługiwane ustawienia środowiska do potomka o ograniczonym
zakresie. Zwrócone środowisko zachowuje zapożyczenia swoich dostawców
i pozostaje w ich zakresie. Odłączone przesyłanie zadań korzysta z aktywnego
`AsyncRuntime` oraz typowanego `JoinHandle`. Odrzucone przesłanie zwraca swoją
oryginalną przyszłość (future) poprzez `ConfiguredSpawnError`. Zobacz
[dokumentację uruchomieniową biblioteki standardowej](/pl/docs/stdlib/runtime#execution-environment-runtime-env).

Wstrzykiwanie zależności na poziomie języka oraz asynchroniczne odpytywanie
(polling) mają własne API. Aplikacja może korzystać z jawnych powiązań
uprawnień niezależnie od `provide` i `using`.

## Kod bajtowy a granica systemu operacyjnego {#zero-ffi-execution-path}

Środowisko uruchomieniowe modeluje operacje OS poprzez **funkcje wewnętrzne
(intrinsics) VBC oraz opkody systemowe** zdefiniowane w
`crates/verum_vbc/src/instruction.rs`. Poniższe tabele opisują granicę kodu
bajtowego; same w sobie nie przesądzają o tym, w jaki sposób procedura obsługi
interpretera lub natywne obniżanie docierają do systemu operacyjnego.

### Bezpośrednie opkody systemowe (`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| Opkod | Nazwa | Rola |
|---:|---|---|
| `0xE0` | `SyscallLinux` | Surowe wywołanie systemowe Linux: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | Mapowanie regionu pamięci (`sys.mmap`) |
| `0xE2` | `Munmap` | Odmapowanie regionu pamięci (`sys.munmap`) |
| `0xE3` | `AtomicLoad` | Atomowy odczyt (`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | Atomowy zapis (`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | Atomowe porównanie i zamiana (`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | Bariera pamięciowa (`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | Przekazanie operacji I/O do aktywnego silnika I/O (`io_uring`, `kqueue`, IOCP) |
| `0xE8` | `IoPoll` | Odpytanie aktywnego silnika I/O o zakończenia |
| `0xE9` | `TlsGet` | Odczyt gniazda pamięci lokalnej wątku (TLS) |
| `0xEA` | `TlsSet` | Zapis gniazda pamięci lokalnej wątku (TLS) |

### Rozszerzone bramy rodzin systemowych (`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

Rozszerzone rodziny systemowe wykorzystują kodowanie kopertowe
`[opcode][sub_op:u8][len:varint][operands...]`:

| Opkod | Brama | Typ wyliczeniowy pod-opkodów | Pokryte operacje |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | Zegary monotoniczne/czasu rzeczywistego/CPU (`clock_gettime`), `nanosleep`, usypianie w milisekundach, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, środowisko/argv, operacje na gniazdach kontekstu, oczekiwanie na gotowość I/O, introspekcja poziomów, ślady stosu |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Operacje Apple/Mach: `vm_allocate` / `vm_deallocate` / `vm_protect`, semafory Mach, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | Wieloplatformowy `futex` / `__ulock_wait`, blokady wirujące (spinlocks), parkowanie/wybudzanie wątków, grupy oczekiwania (waitgroups), atomowe RMW, bariery wątkowe/kompilatora, operacje na gniazdach TLS |

Kod bajtowy pakietu `cog` i zadeklarowane uprawnienia mogą być walidowane
offline. Taka walidacja nie dowodzi zależności interpretera ani wygenerowanego
pliku wykonywalnego. Procedury obsługi interpretera na hoście mogą korzystać
z bazowych bibliotek OS; generowany kod AOT musi spełniać ścisłą docelową
granicę bez libc (no-libc), a żaden poziom nie może używać napisanych w projekcie
warstw pośrednich C/C++ dla operacji Verum. Oba poziomy muszą implementować tę
samą zadeklarowaną semantykę operacji. Zobacz
[osobne sprawdzenia artefaktów hosta i AOT](/pl/docs/architecture/no-libc-architecture).

## Zobacz także {#see-also}

- **[Poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers)** — wybór
  między interpreterem a AOT oraz sposób interakcji θ+ z każdym z nich.
- **[Asynchroniczność i współbieżność](/pl/docs/language/async-concurrency)** —
  planowanie i łączenie zadań na poziomie języka.
- **[Wnętrze CBGR](/pl/docs/architecture/cbgr-internals)** —
  semantyka `MemoryContext`.
- **[System kontekstów](/pl/docs/language/context-system)** —
  semantyka `CapabilityContext`.
- **[Obsługa błędów](/pl/docs/language/error-handling)** —
  semantyka `RecoveryContext` oraz drzewo nadzoru.
- **[stdlib → runtime](/pl/docs/stdlib/runtime)** — API dla użytkowników
  (`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
