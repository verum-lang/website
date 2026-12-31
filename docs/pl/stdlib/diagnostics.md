---
sidebar_position: 3
title: core.diagnostics
description: "Parasol introspekcji środowiska uruchomieniowego tylko do odczytu — PanicReport, widoki alokacji CBGR, pierścień audytu uprawnień, ramki wywołań i migawki zadań asynchronicznych."
status: partial
status_detail: "core-tests/diagnostics ma częściowe pokrycie w interpreterze dla PanicReport, kompozycji Location oraz formatowania kontekstu paniki; asynchroniczne konstruktory czasu wykonania TaskInfo i MemHeaderView pozostają śledzone."
locale: "pl"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/pl/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` jest przeznaczonym dla użytkownika parasolem obserwowalności w języku Verum (Pierścień 4, `language-services`, zdefiniowany w `core/diagnostics.vr`). Składa powierzchnie introspekcji tylko do odczytu z trzech niższych warstw w jeden stabilny cel importu oraz dodaje typ `PanicReport` do tworzenia wielowarstwowych zrzutów paniki:

| Moduł źródłowy | Pierścień | Powierzchnia reeksportowana przez `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, funkcje pomocnicze `record_*`, funkcje zatwierdzania/odpytywania/przełączania pierścienia |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Importuj z `core.diagnostics`, zamiast sięgać bezpośrednio do modułów lokalnych dla warstw, aby kod aplikacji i uchwytów paniki pozostał odizolowany od wewnętrznych zmian układu.

## Gwarancje projektowe {#design-guarantees}

- **Migawki tylko do odczytu.** Każdy typ diagnostyczny jest migawką metadanych przekazywaną przez wartość. Żaden nie ujawnia mutowalnego stanu środowiska uruchomieniowego, surowych kontynuacji zadań, obiektów future ani wskaźników ładunku `&unsafe T`, które mogłyby ominąć CBGR (referencje generacyjne oparte na uprawnieniach) lub anulowanie asynchroniczne.
- **Bezpieczeństwo między wątkami.** Wartości migawek nie zawierają zapożyczonych referencji do stosu w stanie paniki ani aktywnej ramki egzekutora, dzięki czemu raporty mogą bezpiecznie przekraczać granice wątków i być serializowane do logów.
- **Opcjonalny koszt w czasie wykonania.** Reeksporty nic nie kosztują, gdy nie są używane, a pierścień audytu uprawnień startuje wyłączony za bramką atomową (`enable_cap_audit` / `disable_cap_audit`), dzięki czemu gorąca ścieżka CBGR zachowuje swój budżet walidacji poniżej 15 ns.

## Wybór prymitywu diagnostycznego {#choosing-a-diagnostic-primitive}

| Potrzeba | Prymityw | Uwagi |
| --- | --- | --- |
| Utworzenie zrzutu miejsca paniki łączącego kontekst wątku, zadania i CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | Zwarty jednowierszowy `Display` dla ścieżek braku pamięci (OOM); wielosekcyjny zrzut dla logów awarii |
| Inspekcja nagłówków alokacji CBGR lub liczników aktywnych alokacji | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Migawki tylko do odczytu przekazywane przez wartość bez ujawniania wskaźników ładunku `&unsafe` |
| Audyt sprawdzeń uprawnień CBGR na żądanie | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Domyślnie wyłączony za bramką atomową, aby nie obciążać gorącej ścieżki poniżej 15 ns |
| Przechwytywanie ramek wywołań w kolejności od najbardziej wewnętrznej | `CallFrame`, `current_call_stack(skip)` | Przekaż `1`, aby pominąć ramkę uchwytu paniki, lub `0`, aby rozpocząć w miejscu przechwycenia |
| Migawka metadanych zadań asynchronicznego egzekutora | `TaskInfo`, `TaskLifecycleState` | Bezpieczna między wątkami migawka metadanych bez zapożyczania aktywnych kontynuacji |
| Ciągłe liczniki produkcyjne, histogramy lub rozproszone przedziały (spany) | [`core.metrics`](/pl/docs/stdlib/metrics) / [`core.tracing`](/pl/docs/stdlib/tracing) | Używaj modułów telemetrii operacyjnej zamiast migawek diagnostycznych z chwili awarii |

## Szybki start {#quick-start}

Utwórz `PanicReport` na podstawie `PanicInfo`, dołóż dostępny kontekst wątku, zadania, CBGR lub stosu wywołań i sformatuj go jako zwarty jednowierszowy wpis logu (`Display`) albo wielosekcyjny zrzut (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Jednowierszowe podsumowanie przez Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Wielosekcyjny zrzut z wcięciami:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` to rekord kompozycyjny tego parasola służący do zrzutów miejsca paniki. Obowiązkowe jest wyłącznie pole `info`; każde inne pole odzwierciedla kontekst, który może, ale nie musi istnieć w miejscu paniki (kod synchroniczny vs. zadanie egzekutora vs. naruszenie wskaźnika CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Pole | Znaczenie |
| --- | --- |
| `info` | Zawsze obecne. Komunikat paniki oraz opcjonalna lokalizacja źródłowa `Location`. |
| `task` | Migawka zadania asynchronicznego, gdy panika wystąpiła wewnątrz zadania prowadzonego przez egzekutor z dostępną diagnostyką zadań. |
| `header` | Migawka alokacji CBGR, gdy operacja wskaźnikowa (use-after-free, naruszenie uprawnień) wywołała panikę i miała dostęp do `AllocationHeader`. |
| `call_stack` | Ramki wywołań w kolejności od najbardziej wewnętrznej (zgodnie z `current_call_stack`). Pusta lista, gdy przechodzenie po ramkach jest niedostępne lub pominięte. |
| `thread_name` | Etykieta wątku OS, jeśli została ustawiona. Pusty `Text` jest traktowany jako brak nazwy. |

### Konstruktory, buildery i predykaty {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` tworzy minimalny raport, w którym `task` i `header` mają wartość `Maybe.None`, `call_stack` jest puste, a `thread_name` jest puste (wszystkie metody `has_*()` zwracają `false`).
- `with_thread_name("")` sprawia, że `has_thread_name()` nadal zwraca `false`.
- `with_call_stack(current_call_stack(1))` pomija ramkę samego uchwytu paniki; przekaż `0`, aby zacząć od wywołania przechwytującego.

### Protokoły formatowania {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** renderuje wielosekcyjny zrzut rozpoczynający się od `PanicReport at panic site:`, z sekcjami wciętymi dwiema spacjami w kolejności: `panic`, `at` (gdy `info.location()` ma wartość `Some`), `thread`, `task` (przez `TaskInfo.format_panic_context`), `header` (przez `MemHeaderView.format_panic_context`) oraz `call stack` (`#0`, `#1`, …). Ponieważ tworzy posiadaną wartość `Text`, procedury obsługi paniki na ścieżce braku pamięci (OOM) powinny preferować `Display` lub formatery poszczególnych komponentów.
- **`Display`** emituje pojedynczy wiersz przyjazny dla logów: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, pomijając każdy opcjonalny segment, który jest nieobecny.
- **`Debug`** emituje wielowierszowy zrzut strukturalny delegujący do implementacji `Debug` każdego obecnego komponentu.

## Tożsamość paniki (`PanicInfo` i `Location`) {#panic-identity-panicinfo-and-location}

Reeksportowane z `core.base.panic`:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Typ / Metoda | Sygnatura / Zachowanie |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Formatuje jako `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Formatuje jako `PanicInfo { message: ..., at file:line:column }` (pomijając `at`, gdy `location` wynosi `Maybe.None`). |

## Introspekcja alokacji CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Reeksportowany z `core.mem.diagnostics`, typ `MemHeaderView` przechwytuje spójną migawkę z porządkiem Acquire 32-bajtowego nagłówka CBGR `AllocationHeader` bez ujawniania jakiegokolwiek surowego wskaźnika do danych użytkownika.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Element | Sygnatura / Zachowanie |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — wczytuje `generation`/`epoch` przez szybką ścieżkę Acquire oraz tworzy migawkę uprawnień, pól układu pamięci, flag i licznika referencji. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — cofa się o `HEADER_SIZE` (32 bajty) od wskaźnika użytkownika zarządzanego przez CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — zwraca `Maybe.None` dla wskaźnika pustego (null); w przeciwnym razie tworzy migawkę nagłówka stojącego za `ptr`. Zalecany punkt wejścia dla uchwytów paniki. |
| `generation(&self)` / `flags(&self)` | Akcesory zwracające `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Predykaty bitów uprawnień (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (bajty nagłówka plus ładunek). |
| `format_panic_context(&self)` | Blok nagłówka CBGR wcięty dwiema spacjami dla zrzutów paniki. |
| `Display` / `Debug` | Jednowierszowy `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) oraz wielowierszowy rozkład pól (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — granica wyliczania o stabilnym formacie. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — granica licznika aktywnych alokacji o stabilnym formacie. |

## Stosy wywołań (`CallFrame` i `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Reeksportowany z `core.mem.diagnostics`, typ `CallFrame` reprezentuje jedną ramkę przekazywaną przez wartość na stosie wywołań w kolejności od najbardziej wewnętrznej:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Element | Sygnatura / Zachowanie |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — konstruuje ramkę bez symboli z surowego adresu powrotu lub przesunięcia instrukcji VBC (`0` jest zarezerwowane jako znacznik braku ramki). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — konstruuje ramkę z informacją o symbolach. |
| `is_symbolicated(&self)` | Zwraca `true`, gdy pole `function` jest niepuste. |
| `Display` / `Debug` | `Display` formatuje jako `function (file:line:column)` po rozwinięciu symboli albo `<unsymbolicated 0xIP>` w przeciwnym razie. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — przechwytuje ramki w kolejności od najbardziej wewnętrznej, pomijając `skip` najwyższych ramek. |

:::note{title="Funkcje graniczne oczekujące na producentów czasu wykonania"}
`live_allocations()`, `live_allocation_count()` oraz `current_call_stack(skip)` stanowią granice API o stabilnym formacie, których uchwyty po stronie producenta w środowisku uruchomieniowym nie zostały jeszcze podpięte. Dopóki nie wylądują globalny indeks alokacji sidecar oraz mechanizmy przechodzenia ramek Poziomu 0 VBC / Poziomu 1 DWARF, `live_allocations()` i `current_call_stack(_)` zwracają pustą listę `List`, a `live_allocation_count()` zwraca `0`. Pusty wynik oznacza więc, że producent jest nieaktywny, a nie że istnieje zero alokacji lub ramek.
:::

## Pierścień audytu uprawnień CBGR (`CapEvent` i `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Podczas gdy `MemHeaderView` tworzy migawkę bieżącego stanu alokacji, pierścień audytu uprawnień rejestruje ograniczoną historię zatwierdzonych przejść stanu CBGR na potrzeby diagnostyki powłamaniowej i śledzenia błędów typu use-after-free, double-revoke, zawężania uprawnień oraz licznika referencji.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

Implementuje `Display` (nazwy w stylu snake_case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` oraz `Eq`.

| Wariant | Zarejestrowane przejście |
| --- | --- |
| `Revoke` | Udana operacja CAS `try_revoke` (zwiększona generacja; nieudane wyścigi niczego nie emitują). |
| `Attenuate` | Monotoniczne zawężenie uprawnień przez `attenuate_capabilities`. |
| `RefIncr` | Zwiększenie licznika referencji na wolnej ścieżce (zapożyczenia `&checked` nie modyfikują `ref_count`). |
| `RefDecr` | Zmniejszenie licznika referencji. |
| `GenBump` | Jawne wywołanie `increment_generation` przy ponownym użyciu segmentu. |
| `EpochAdvance` | Globalny awans epoki przy przepełnieniu generacji (`ptr_id == 0`; delta epoki przenoszona w polach `capabilities_before` / `capabilities_after`). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Metoda | Sygnatura / Zachowanie |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — konstruuje niezatwierdzone zdarzenie (`seq == 0`). |
| `sequence(&self)` | Zwraca nadany przez pierścień monotoniczny numer sekwencyjny (`0` przed zatwierdzeniem). |
| `is_committed(&self)` | Zwraca `self.seq != 0`. |
| `bumped_generation(&self)` | Zwraca `true` dla `CapEventKind.Revoke` oraz `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Zwraca `true` dla `CapEventKind.Revoke` oraz `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Zwraca `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Blok zdarzenia audytu wcięty dwiema spacjami dla zrzutów paniki. |
| `Display` / `Debug` | Jednowierszowy `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) oraz zrzut wielowierszowy (`Debug`). |

### Sterowanie buforem pierścieniowym, rejestratory i odczyt {#ring-buffer-controls-recorders-and-readers}

Reeksportowane pod stabilnymi nazwami z `core.mem.cap_audit_ring`:

| Element | Sygnatura | Rola |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Stała pojemność slotów globalnego pierścienia audytu będąca potęgą dwójki. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Zapisuje z porządkiem Release flagę rejestracji w czasie wykonania jako włączoną (idempotentne). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Wyłącza nowe zatwierdzenia; już zatwierdzone zdarzenia pozostają czytelne. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Sprawdzenie w porządku Relaxed na gorącej ścieżce, czy rejestracja jest aktywna. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Zwraca `0`, gdy wyłączone; w przeciwnym razie rezerwuje monotoniczny numer sekwencyjny, publikuje w bezblokadowym pierścieniu slotów i zwraca przydzielony numer. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Tworzy migawkę do `n` (obciętego do `CAP_AUDIT_RING_CAPACITY`) najnowszych zatwierdzonych zdarzeń w rosnącej kolejności `seq`, pomijając sloty aktualnie zajęte lub nadpisane. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Zwraca najwyższy numer sekwencyjny zarezerwowany od uruchomienia procesu. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje przejście `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje przejście `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje przejście `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje przejście `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje przejście `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Rejestruje globalne przejście `CapEventKind.EpochAdvance`. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Introspekcja zadań asynchronicznych (`TaskInfo` i `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Reeksportowane z `core.async.diagnostics`, typy te zapewniają projekcję stanu zadania egzekutora z wymazywaniem typu, odpowiednią dla heterogenicznych tabel zadań i raportów paniki.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

Implementuje `Display` (małe litery: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` oraz `Eq`. Stany `Completed`, `Cancelled` i `Failed` są stanami końcowymi.

### `TaskInfo` {#taskinfo}

Wszystkie pięć pól typu `TaskInfo` jest prywatnych; wartości należy konstruować za pomocą `TaskInfo.new`, a pola odczytywać przez poniższe publiczne gettery:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Metoda | Sygnatura / Zachowanie |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Zwraca `&TaskId` (wywołaj `.as_int()`, aby uzyskać liczbowy identyfikator zadania). |
| `state(&self)` | Zwraca `&TaskLifecycleState` — bieżący stan cyklu życia zadania. |
| `name(&self)` | Zwraca `&Text` — diagnostyczną nazwę zadania (pustą, gdy nienazwane). |
| `poll_count(&self)` | Zwraca `Int` — łączną liczbę wywołań poll ukończonych dotąd przez zadanie. |
| `last_error(&self)` | Zwraca `&Text` — opis ostatniego zarejestrowanego błędu (pusty, gdy brak). |
| `is_terminal(&self)` | Zwraca `true` dla `Completed`, `Cancelled` lub `Failed`; `false` dla `Pending`, `Running` lub `Parked`. |
| `format_panic_context(&self)` | Blok zadania asynchronicznego wcięty dwiema spacjami (zawiera `last_error`, gdy nie jest pusty). |
| `Display` / `Debug` | Jednowierszowy `task[id=...,state=...,polls=...,name=...]` (`Display`) oraz wielowierszowy zrzut strukturalny (`Debug`). |

## Status zgodności {#conformance-status}

| Moduł | Status | Zestaw testów zgodności |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — obejmuje `PanicReport.from_info`, `with_thread_name`, predykaty `has_*`, `format_panic_context`, `Display`/`Debug` oraz kompozycję `Location` w interpreterze. Ścieżki integracji `with_task`, `with_header` oraz działającego `with_call_stack`, testy parasola audytu uprawnień oraz pełna zgodność natywnego AOT pozostają otwarte. |

Definicje etykiet znajdują się w [konwencji statusów](/pl/docs/stdlib/status-convention).

## Powiązana dokumentacja {#related-documentation}

- [`core.mem`](/pl/docs/stdlib/mem) — alokator CBGR, `AllocationHeader` i maski uprawnień.
- [`core.async`](/pl/docs/stdlib/async) — zadania, egzekutory, szkółki (nurseries) i anulowanie.
- [`core.tracing`](/pl/docs/stdlib/tracing) — śledzenie rozproszone zgodne z OpenTelemetry.
- [`core.metrics`](/pl/docs/stdlib/metrics) — liczniki, wskaźniki i histogramy zgodne z Prometheusem.
- [Diagnostyka awarii](/pl/docs/tooling/diagnostics) — raporty awarii na poziomie zestawu narzędzi i `verum diagnose`.
