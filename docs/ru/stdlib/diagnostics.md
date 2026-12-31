---
sidebar_position: 3
title: core.diagnostics
description: "Зонтичный модуль интроспекции времени выполнения (только чтение): PanicReport, представления аллокаций CBGR, кольцо аудита полномочий, кадры вызовов и снимки асинхронных задач."
status: partial
status_detail: "Набор core-tests/diagnostics имеет частичное покрытие в интерпретаторе для PanicReport, композиции Location и форматирования контекста паники; построители времени выполнения для асинхронных TaskInfo и MemHeaderView продолжают отслеживаться."
locale: "ru"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/ru/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` — пользовательский зонтичный модуль наблюдаемости Verum (кольцо 4, `language-services`, определён в `core/diagnostics.vr`). Он объединяет интерфейсы интроспекции только для чтения из трёх нижележащих слоёв в единую стабильную точку импорта и добавляет `PanicReport` для сборки многослойных дампов паники:

| Исходный модуль | Кольцо | Поверхность, реэкспортируемая `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, вспомогательные функции `record_*`, функции фиксации, чтения и переключения кольца |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Импортируйте типы и функции из `core.diagnostics`, вместо того чтобы обращаться к локальным модулям отдельных слоёв — так код приложений и обработчиков паники останется защищён от внутренних изменений структуры.

## Гарантии проектирования {#design-guarantees}

- **Снимки только для чтения.** Каждый диагностический тип представляет собой снимок метаданных, передаваемый по значению. Ни один из них не открывает доступ к изменяемому состоянию среды выполнения, сырым продолжениям задач, футурам или указателям полезной нагрузки `&unsafe T`, которые могли бы обойти CBGR (ссылки с поколениями и полномочиями) или асинхронную отмену.
- **Безопасность между потоками.** Значения снимков не содержат заимствованных ссылок на стек в состоянии паники или активный кадр исполнителя, поэтому отчёты можно безопасно передавать между потоками и сериализовать в журналы.
- **Опциональные накладные расходы во время выполнения.** Реэкспорт не создаёт никаких затрат, если не используется, а кольцо аудита полномочий изначально отключено за атомарным флагом (`enable_cap_audit` / `disable_cap_audit`), благодаря чему горячий путь CBGR сохраняет бюджет проверки менее 15 нс.

## Выбор диагностического примитива {#choosing-a-diagnostic-primitive}

| Задача | Примитив | Примечания |
| --- | --- | --- |
| Собрать дамп в точке паники, объединяющий контекст потока, задачи и CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | Компактная однострочная запись `Display` для путей OOM; многосекционный дамп для журналов сбоев |
| Проверить заголовки аллокаций CBGR или счётчики активных аллокаций | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Снимки только для чтения, передаваемые по значению, без раскрытия указателей полезной нагрузки `&unsafe` |
| Проводить аудит проверок полномочий CBGR по запросу | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Отключено по умолчанию за атомарным флагом, чтобы не затрагивать горячий путь с бюджетом менее 15 нс |
| Захватить кадры вызовов от самого внутреннего к внешнему | `CallFrame`, `current_call_stack(skip)` | Передайте `1`, чтобы пропустить кадр обработчика паники, или `0`, чтобы начать с места захвата |
| Снять снимок метаданных задачи асинхронного исполнителя | `TaskInfo`, `TaskLifecycleState` | Потокобезопасный снимок метаданных без заимствования активных продолжений |
| Непрерывные промышленные счётчики, гистограммы или распределённые спаны | [`core.metrics`](/ru/docs/stdlib/metrics) / [`core.tracing`](/ru/docs/stdlib/tracing) | Используйте модули операционной телеметрии вместо диагностических снимков момента сбоя |

## Быстрый старт {#quick-start}

Создайте `PanicReport` из `PanicInfo`, добавьте доступный контекст потока, задачи, CBGR или стека вызовов и отформатируйте его либо как компактную однострочную запись журнала (`Display`), либо как многосекционный дамп (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Однострочная сводка через Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Многосекционный дамп с отступами:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` — составной тип-запись зонтичного модуля для дампов в точке паники. Обязательно только поле `info`; каждое из остальных полей отражает контекст, который может присутствовать или отсутствовать в месте паники (синхронный код, задача исполнителя или нарушение указателя CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Поле | Назначение |
| --- | --- |
| `info` | Присутствует всегда. Сообщение паники и необязательное исходное расположение `Location`. |
| `task` | Снимок асинхронной задачи, если паника произошла внутри задачи, управляемой исполнителем, при наличии диагностики задач. |
| `header` | Снимок аллокации CBGR, если панику вызвала операция с указателем (использование после освобождения, нарушение полномочий) и имелся доступ к `AllocationHeader`. |
| `call_stack` | Кадры вызовов от самого внутреннего к внешнему (в соответствии с `current_call_stack`). Пустой список, если обход кадров недоступен или пропущен. |
| `thread_name` | Метка потока ОС, если задана. Пустой `Text` трактуется как безымянный поток. |

### Конструкторы, построители и предикаты {#constructors-builders-and-predicates}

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

- `from_info(info)` создаёт минимальный отчёт, в котором `task` и `header` равны `Maybe.None`, `call_stack` пуст, а `thread_name` — пустая строка (все предикаты `has_*()` возвращают `false`).
- `with_thread_name("")` оставляет `has_thread_name()` равным `false`.
- `with_call_stack(current_call_stack(1))` пропускает кадр самого обработчика паники; передайте `0`, чтобы начать с кадра вызова захвата.

### Протоколы форматирования {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** формирует многосекционный дамп, начинающийся со строки `PanicReport at panic site:`, с секциями с отступом в два пробела по порядку: `panic`, `at` (когда `info.location()` равно `Some`), `thread`, `task` (через `TaskInfo.format_panic_context`), `header` (через `MemHeaderView.format_panic_context`) и `call stack` (`#0`, `#1`, …). Поскольку метод выделяет владеющий `Text`, обработчикам паники на пути нехватки памяти (OOM) следует предпочесть `Display` или форматтеры отдельных компонентов.
- **`Display`** выводит одну удобную для журналов строку: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, опуская любой отсутствующий необязательный сегмент.
- **`Debug`** выводит многострочный структурированный дамп, делегируя форматирование реализации `Debug` каждого присутствующего компонента.

## Идентификация паники (`PanicInfo` и `Location`) {#panic-identity-panicinfo-and-location}

Реэкспортируются из `core.base.panic`:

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

| Тип / Метод | Сигнатура / Поведение |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Форматируется как `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Форматируется как `PanicInfo { message: ..., at file:line:column }` (опуская `at`, если `location` равно `Maybe.None`). |

## Интроспекция аллокаций CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Реэкспортируемый из `core.mem.diagnostics`, `MemHeaderView` захватывает согласованный снимок 32-байтового заголовка `AllocationHeader` CBGR с упорядочением Acquire, не открывая ни одного сырого указателя на пользовательские данные.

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

| Элемент | Сигнатура / Поведение |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — загружает `generation`/`epoch` через быстрый путь Acquire и снимает полномочия, поля раскладки, флаги и счётчик ссылок. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — отступает на `HEADER_SIZE` (32 байта) назад от пользовательского указателя, управляемого CBGR. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — возвращает `Maybe.None` для нулевого указателя; иначе снимает заголовок, стоящий за `ptr`. Рекомендуемая точка входа для обработчиков паники. |
| `generation(&self)` / `flags(&self)` | Аксессоры, возвращающие `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Предикаты битов полномочий (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (байты заголовка плюс полезная нагрузка). |
| `format_panic_context(&self)` | Блок заголовка CBGR с отступом в два пробела для дампов паники. |
| `Display` / `Debug` | Однострочный вид `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) и многострочная разбивка по полям (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — граница перечисления со стабильным форматом. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — граница счётчика живых аллокаций со стабильным форматом. |

## Стеки вызовов (`CallFrame` и `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Реэкспортируемый из `core.mem.diagnostics`, `CallFrame` представляет один передаваемый по значению кадр стека вызовов в порядке от самого внутреннего к внешнему:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Элемент | Сигнатура / Поведение |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — конструирует несимволизированный кадр из сырого адреса возврата или смещения инструкции VBC (байткод Verum) (`0` зарезервирован как маркер отсутствия кадра). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — конструирует символизированный кадр. |
| `is_symbolicated(&self)` | Возвращает `true`, если `function` не пусто. |
| `Display` / `Debug` | `Display` форматирует `function (file:line:column)`, если кадр символизирован, или `<unsymbolicated 0xIP>` в противном случае. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — захватывает кадры от самого внутреннего к внешнему, пропуская верхние `skip` кадров. |

:::note{title="Граничные функции, ожидающие поставщиков времени выполнения"}
`live_allocations()`, `live_allocation_count()` и `current_call_stack(skip)` — это API-границы со стабильным форматом, чьи перехватчики со стороны поставщиков в среде выполнения ещё не подключены. Пока не появятся глобальный боковой индекс аллокаций и обходчики кадров Уровня 0 VBC / Уровня 1 DWARF, `live_allocations()` и `current_call_stack(_)` возвращают пустой `List`, а `live_allocation_count()` возвращает `0`. Таким образом, пустой результат означает, что поставщик неактивен, а не то, что в программе ноль аллокаций или кадров.
:::

## Кольцо аудита полномочий CBGR (`CapEvent` и `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

В то время как `MemHeaderView` снимает текущее состояние аллокации, кольцо аудита полномочий записывает ограниченную историю зафиксированных переходов состояний CBGR для посмертной отладки ошибок использования после освобождения, двойного отзыва, сужения полномочий и подсчёта ссылок.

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

Реализует `Display` (имена в snake_case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` и `Eq`.

| Вариант | Записываемый переход |
| --- | --- |
| `Revoke` | Успешный CAS `try_revoke` (поколение увеличено; проигранные гонки ничего не записывают). |
| `Attenuate` | Монотонное сужение полномочий через `attenuate_capabilities`. |
| `RefIncr` | Увеличение счётчика ссылок на медленном пути (заимствования `&checked` не изменяют `ref_count`). |
| `RefDecr` | Уменьшение счётчика ссылок. |
| `GenBump` | Явный вызов `increment_generation` при повторном использовании сегмента. |
| `EpochAdvance` | Продвижение глобальной эпохи при переполнении поколения (`ptr_id == 0`; дельта эпохи передаётся в полях `capabilities_before` / `capabilities_after`). |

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

| Метод | Сигнатура / Поведение |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — конструирует незафиксированное событие (`seq == 0`). |
| `sequence(&self)` | Возвращает монотонный порядковый номер, назначенный кольцом (`0` до фиксации). |
| `is_committed(&self)` | Возвращает `self.seq != 0`. |
| `bumped_generation(&self)` | Возвращает `true` для `CapEventKind.Revoke` и `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Возвращает `true` для `CapEventKind.Revoke` и `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Возвращает `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Блок события аудита с отступом в два пробела для дампов паники. |
| `Display` / `Debug` | Однострочный вид `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) и многострочный дамп (`Debug`). |

### Управление кольцевым буфером, запись и чтение {#ring-buffer-controls-recorders-and-readers}

Реэкспортируются под стабильными именами из `core.mem.cap_audit_ring`:

| Элемент | Сигнатура | Роль |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Фиксированная ёмкость глобального кольца аудита (степень двойки). |
| `enable_cap_audit` | `fn enable_cap_audit()` | Переводит флаг записи времени выполнения во включённое состояние с упорядочением Release (идемпотентно). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Отключает новые записи; уже зафиксированные события остаются доступными для чтения. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Проверка активности записи на горячем пути с упорядочением Relaxed. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Возвращает `0`, если аудит отключён; иначе резервирует монотонный порядковый номер, публикует событие в lock-free кольце слотов и возвращает назначенный номер. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Снимает до `n` (с ограничением `CAP_AUDIT_RING_CAPACITY`) последних зафиксированных событий в порядке возрастания `seq`, пропуская занятые в данный момент или перезаписанные слоты. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Возвращает наибольший порядковый номер, зарезервированный с момента запуска процесса. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает переход `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает переход `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает переход `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает переход `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает переход `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Записывает глобальный переход `CapEventKind.EpochAdvance`. |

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

## Интроспекция асинхронных задач (`TaskInfo` и `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Реэкспортируемые из `core.async.diagnostics`, эти типы предоставляют проекцию состояния задачи исполнителя со стёртым типом, подходящую для гетерогенных таблиц задач и отчётов о панике.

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

Реализует `Display` (в нижнем регистре: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` и `Eq`. `Completed`, `Cancelled` и `Failed` являются терминальными состояниями.

### `TaskInfo` {#taskinfo}

Все пять полей `TaskInfo` приватны; создавайте значения через `TaskInfo.new` и читайте поля через публичные геттеры ниже:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Метод | Сигнатура / Поведение |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Возвращает `&TaskId` (вызовите `.as_int()` для получения числового идентификатора задачи). |
| `state(&self)` | Возвращает `&TaskLifecycleState` — текущее состояние жизненного цикла задачи. |
| `name(&self)` | Возвращает `&Text` — диагностическое имя задачи (пустое, если имя не задано). |
| `poll_count(&self)` | Возвращает `Int` — общее число опросов (polls), выполненных задачей к текущему моменту. |
| `last_error(&self)` | Возвращает `&Text` — последнее зафиксированное описание сбоя (пустое при отсутствии ошибок). |
| `is_terminal(&self)` | Возвращает `true` для `Completed`, `Cancelled` или `Failed`; `false` для `Pending`, `Running` или `Parked`. |
| `format_panic_context(&self)` | Блок асинхронной задачи с отступом в два пробела (включает `last_error`, если поле не пусто). |
| `Display` / `Debug` | Однострочный вид `task[id=...,state=...,polls=...,name=...]` (`Display`) и многострочный структурированный дамп (`Debug`). |

## Статус соответствия {#conformance-status}

| Модуль | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — покрывает `PanicReport.from_info`, `with_thread_name`, предикаты `has_*`, `format_panic_context`, `Display`/`Debug` и композицию `Location` в интерпретаторе. Интеграционные пути с `with_task`, `with_header` и живым `with_call_stack`, зонтичные тесты аудита полномочий и паритет нативного AOT остаются открытыми. |

Определения меток см. в [соглашении о статусах](/ru/docs/stdlib/status-convention).

## Связанная документация {#related-documentation}

- [`core.mem`](/ru/docs/stdlib/mem) — аллокатор CBGR, `AllocationHeader` и маски полномочий.
- [`core.async`](/ru/docs/stdlib/async) — задачи, исполнители, nursery и отмена.
- [`core.tracing`](/ru/docs/stdlib/tracing) — распределённая трассировка, совместимая с OpenTelemetry.
- [`core.metrics`](/ru/docs/stdlib/metrics) — счётчики, измерители (gauges) и гистограммы, совместимые с Prometheus.
- [Диагностика сбоев](/ru/docs/tooling/diagnostics) — отчёты о сбоях на уровне инструментария и `verum diagnose`.
