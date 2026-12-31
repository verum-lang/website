---
sidebar_position: 3
title: core.diagnostics
description: "Парасольковий модуль інтроспекції середовища виконання лише для читання — PanicReport, представлення алокацій CBGR, кільце аудиту повноважень, кадри викликів і знімки асинхронних задач."
status: partial
status_detail: "core-tests/diagnostics має часткове покриття в інтерпретаторі над PanicReport, композицією Location і форматуванням контексту паніки; будівельники часу виконання для асинхронного TaskInfo і MemHeaderView залишаються на відстеженні."
locale: "uk"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/uk/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` — це орієнтований на користувача парасольковий модуль спостережуваності Verum (Кільце 4, `language-services`, визначений у `core/diagnostics.vr`). Він об'єднує поверхні інтроспекції лише для читання з трьох нижчих рівнів в одну стабільну ціль імпорту та додає `PanicReport` для формування багаторівневих дампів паніки:

| Вихідний модуль | Кільце | Інтерфейс, реекспортований через `core.diagnostics` |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, допоміжні функції `record_*`, функції фіксації/запиту/перемикання кільця |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Підключайте модулі через `mount` із `core.diagnostics`, а не безпосередньо з локальних для рівня модулів, щоб прикладний код і обробники паніки залишалися ізольованими від внутрішніх змін компонування.

## Гарантії проєктування {#design-guarantees}

- **Знімки лише для читання.** Кожен діагностичний тип є знімком метаданих, що передається за значенням. Жоден із них не розкриває змінюваного стану середовища виконання, сирих продовжень задач, ф'ючерів або вказівників на корисне навантаження `&unsafe T`, які могли б обійти CBGR (посилання з поколіннями та повноваженнями) або асинхронне скасування.
- **Безпека між потоками.** Значення-знімки не містять запозичених посилань на стек із панікою або живий кадр виконавця, тож звіти можуть безпечно перетинати межі потоків і серіалізуватися в журнали.
- **Опційна вартість виконання.** Реекспорти не мають жодних накладних витрат, коли не використовуються, а кільце аудиту повноважень початково вимкнене за атомарним затвором (`enable_cap_audit` / `disable_cap_audit`), щоб гарячий шлях CBGR вкладався у свій бюджет валідації менше 15 нс.

## Вибір діагностичного примітива {#choosing-a-diagnostic-primitive}

| Потреба | Примітив | Примітки |
| --- | --- | --- |
| Зібрати дамп у точці паніки, що поєднує контекст потоку, задачі та CBGR | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | Компактний однорядковий `Display` для шляхів OOM; багатосекційний дамп для журналів аварійних завершень |
| Перевірити заголовки алокацій CBGR або лічильники активних алокацій | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | Знімки лише для читання за значенням без розкриття вказівників корисного навантаження `&unsafe` |
| Проводити аудит перевірок повноважень CBGR за запитом | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | Типово вимкнено за атомарним затвором, щоб не впливати на гарячий шлях із бюджетом менше 15 нс |
| Захопити кадри викликів у порядку від найвнутрішнішого | `CallFrame`, `current_call_stack(skip)` | Передайте `1`, щоб пропустити кадр обробника паніки, або `0`, щоб почати з точки захоплення |
| Зробити знімок метаданих задачі асинхронного виконавця | `TaskInfo`, `TaskLifecycleState` | Безпечний між потоками знімок метаданих без запозичення живих продовжень |
| Безперервні виробничі лічильники, гістограми або розподілені спани | [`core.metrics`](/uk/docs/stdlib/metrics) / [`core.tracing`](/uk/docs/stdlib/tracing) | Використовуйте модулі операційної телеметрії замість діагностичних знімків моменту аварії |

## Швидкий старт {#quick-start}

Створіть `PanicReport` із `PanicInfo`, додайте доступний контекст потоку, задачі, CBGR або стека викликів і відформатуйте його як компактний однорядковий запис журналу (`Display`) або як багатосекційний дамп (`format_panic_context`):

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Однорядкове зведення через Display:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Багатосекційний дамп із відступами:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` — це компонувальний запис парасолькового модуля для дампів у точці паніки. Обов'язковим є лише `info`; кожне інше поле відображає контекст, який може існувати або бути відсутнім у точці паніки (синхронний код проти задачі виконавця проти порушення вказівника CBGR).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Поле | Значення |
| --- | --- |
| `info` | Завжди присутнє. Повідомлення паніки та опційне `Location` у вихідному коді. |
| `task` | Знімок асинхронної задачі, якщо паніка сталася всередині задачі під керуванням виконавця з доступною діагностикою задач. |
| `header` | Знімок алокації CBGR, якщо операція з вказівником (use-after-free, порушення повноважень) спричинила паніку та мала доступ до `AllocationHeader`. |
| `call_stack` | Кадри викликів у порядку від найвнутрішнішого (відповідає `current_call_stack`). Порожній, якщо обхід кадрів недоступний або пропущений. |
| `thread_name` | Мітка потоку ОС, якщо встановлена. Порожній `Text` трактується як безіменний. |

### Конструктори, будівники та предикати {#constructors-builders-and-predicates}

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

- `from_info(info)` створює мінімальний звіт, у якому `task` і `header` мають значення `Maybe.None`, `call_stack` порожній, а `thread_name` порожній (усі `has_*()` повертають `false`).
- `with_thread_name("")` залишає результат `has_thread_name()` рівним `false`.
- `with_call_stack(current_call_stack(1))` пропускає сам кадр обробника паніки; передайте `0`, щоб почати безпосередньо з виклику захоплення.

### Протоколи форматування {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** формує багатосекційний дамп, що починається з `PanicReport at panic site:`, із секціями з відступом у два пробіли в такому порядку: `panic`, `at` (коли `info.location()` є `Some`), `thread`, `task` (через `TaskInfo.format_panic_context`), `header` (через `MemHeaderView.format_panic_context`) та `call stack` (`#0`, `#1`, …). Оскільки метод конструює власницький `Text`, обробникам паніки на шляху вичерпання пам'яті (OOM) варто надавати перевагу `Display` або окремим форматувальникам компонентів.
- **`Display`** виводить єдиний зручний для журналу рядок: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`, опускаючи будь-який відсутній опційний сегмент.
- **`Debug`** виводить багаторядковий структурований дамп, делегуючи реалізації `Debug` кожного наявного компонента.

## Ідентичність паніки (`PanicInfo` та `Location`) {#panic-identity-panicinfo-and-location}

Реекспортовано з `core.base.panic`:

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

| Тип / Метод | Сигнатура / Поведінка |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | Форматується як `file:line:column`. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | Форматується як `PanicInfo { message: ..., at file:line:column }` (опускаючи `at`, коли `location` має значення `Maybe.None`). |

## Інтроспекція алокацій CBGR (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

Реекспортований із `core.mem.diagnostics`, `MemHeaderView` захоплює узгоджений знімок 32-байтового CBGR `AllocationHeader` із впорядкуванням Acquire, не розкриваючи жодного сирого вказівника на дані користувача.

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

| Елемент | Сигнатура / Поведінка |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — завантажує `generation`/`epoch` через швидкий шлях Acquire та знімає повноваження, поля компонування, прапорці й лічильник посилань. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — відступає назад на `HEADER_SIZE` (32 байти) від керованого CBGR вказівника користувача. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — повертає `Maybe.None` для нульового вказівника; інакше знімає заголовок, що стоїть за `ptr`. Рекомендована точка входу для обробників паніки. |
| `generation(&self)` / `flags(&self)` | Аксесори, що повертають `UInt32`. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Предикати бітів повноважень (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (заголовок плюс байти корисного навантаження). |
| `format_panic_context(&self)` | Блок заголовка CBGR з відступом у два пробіли для дампів паніки. |
| `Display` / `Debug` | Однорядковий `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) та багаторядковий розбір полів (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — границя переліку зі стабільним форматом. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — границя лічильника живих алокацій зі стабільним форматом. |

## Стеки викликів (`CallFrame` і `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

Реекспортований із `core.mem.diagnostics`, `CallFrame` представляє один кадр за значенням у стеку викликів у порядку від найвнутрішнішого:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Елемент | Сигнатура / Поведінка |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — конструює несимволізований кадр із сирого адреса повернення або зміщення інструкції VBC (`0` зарезервовано як сентинел відсутності кадра). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — конструює символізований кадр. |
| `is_symbolicated(&self)` | Повертає `true`, коли `function` непорожній. |
| `Display` / `Debug` | `Display` форматує `function (file:line:column)`, якщо кадр символізований, або `<unsymbolicated 0xIP>` інакше. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — захоплює кадри в порядку від найвнутрішнішого, пропускаючи верхні `skip` кадрів. |

:::note{title="Граничні функції, що очікують постачальників часу виконання"}
`live_allocations()`, `live_allocation_count()` і `current_call_stack(skip)` є API-границями зі стабільним форматом, чиї перехоплювачі з боку постачальника в середовищі виконання ще не підключені. Доки не з'являться глобальний сайдкар індексу алокацій та обхідники кадрів VBC Рівня 0 / DWARF Рівня 1, `live_allocations()` і `current_call_stack(_)` повертають порожній `List`, а `live_allocation_count()` повертає `0`. Отже, порожній результат означає, що постачальник неактивний, а не те, що не існує жодної алокації чи кадра.
:::

## Кільце аудиту повноважень CBGR (`CapEvent` і `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

Тоді як `MemHeaderView` знімає поточний стан алокації, кільце аудиту повноважень записує обмежену історію зафіксованих переходів стану CBGR для криміналістичного налагодження помилок use-after-free, double-revoke, звуження повноважень і лічильника посилань.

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

Реалізує `Display` (імена у snake_case: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` та `Eq`.

| Варіант | Зафіксований перехід |
| --- | --- |
| `Revoke` | Успішний CAS у `try_revoke` (покоління збільшено; невдалі гонки нічого не емітують). |
| `Attenuate` | Монотонне звуження повноважень через `attenuate_capabilities`. |
| `RefIncr` | Інкремент лічильника посилань повільним шляхом (запозичення `&checked` не змінюють `ref_count`). |
| `RefDecr` | Декремент лічильника посилань. |
| `GenBump` | Явний `increment_generation` при повторному використанні сегмента. |
| `EpochAdvance` | Глобальний поступ епохи при переповненні покоління (`ptr_id == 0`; дельта епохи передається в полях `capabilities_before` / `capabilities_after`). |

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

| Метод | Сигнатура / Поведінка |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — конструює незафіксовану подію (`seq == 0`). |
| `sequence(&self)` | Повертає призначений кільцем монотонний порядковий номер (`0` до фіксації). |
| `is_committed(&self)` | Повертає `self.seq != 0`. |
| `bumped_generation(&self)` | Повертає `true` для `CapEventKind.Revoke` та `CapEventKind.GenBump`. |
| `modified_capabilities(&self)` | Повертає `true` для `CapEventKind.Revoke` та `CapEventKind.Attenuate`. |
| `cleared_capabilities(&self)` | Повертає `self.capabilities_before & !self.capabilities_after`. |
| `format_panic_context(&self)` | Блок події аудиту з відступом у два пробіли для дампів паніки. |
| `Display` / `Debug` | Однорядковий `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) та багаторядковий дамп (`Debug`). |

### Керування кільцевим буфером, реєстратори та читачі {#ring-buffer-controls-recorders-and-readers}

Реекспортовано під стабільними іменами з `core.mem.cap_audit_ring`:

| Елемент | Сигнатура | Роль |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Фіксована ємність глобального кільця аудиту в слотах, що дорівнює степеню двійки. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Записує з впорядкуванням Release прапорець увімкнення реєстрації в середовищі виконання (ідемпотентно). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Вимикає нові фіксації; уже зафіксовані події залишаються доступними для читання. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Перевірка активності реєстрації з впорядкуванням Relaxed на гарячому шляху. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Повертає `0`, коли вимкнено; інакше резервує монотонний порядковий номер, публікує в кільце слотів без блокувань (lock-free) і повертає призначений порядковий номер. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Знімає до `n` (обмежено `CAP_AUDIT_RING_CAPACITY`) найсвіжіших зафіксованих подій у порядку зростання `seq`, пропускаючи слоти, що зараз зайняті або перезаписані. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Повертає найбільший порядковий номер, зарезервований від моменту запуску процесу. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє перехід `CapEventKind.Revoke`. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє перехід `CapEventKind.Attenuate`. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє перехід `CapEventKind.RefIncr`. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє перехід `CapEventKind.RefDecr`. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє перехід `CapEventKind.GenBump`. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Реєструє глобальний перехід `CapEventKind.EpochAdvance`. |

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

## Інтроспекція асинхронних задач (`TaskInfo` і `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

Реекспортовані з `core.async.diagnostics`, ці типи забезпечують проєкцію стану задачі виконавця зі стертим типом, придатну для гетерогенних таблиць задач і звітів про паніку.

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

Реалізує `Display` (у нижньому регістрі: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` та `Eq`. `Completed`, `Cancelled` і `Failed` є термінальними станами.

### `TaskInfo` {#taskinfo}

Усі п'ять полів `TaskInfo` є приватними; конструюйте значення через `TaskInfo.new` і зчитуйте поля за допомогою наведених нижче публічних геттерів:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Метод | Сигнатура / Поведінка |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | Повертає `&TaskId` (викличте `.as_int()` для числового ідентифікатора задачі). |
| `state(&self)` | Повертає `&TaskLifecycleState` — поточний стан життєвого циклу задачі. |
| `name(&self)` | Повертає `&Text` — діагностичне ім'я задачі (порожнє, якщо безіменна). |
| `poll_count(&self)` | Повертає `Int` — загальну кількість опитувань, завершених задачею на цей момент. |
| `last_error(&self)` | Повертає `&Text` — опис останньої зафіксованої помилки (порожній, якщо її немає). |
| `is_terminal(&self)` | Повертає `true` для `Completed`, `Cancelled` або `Failed`; `false` для `Pending`, `Running` або `Parked`. |
| `format_panic_context(&self)` | Блок асинхронної задачі з відступом у два пробіли (включає `last_error`, коли непорожній). |
| `Display` / `Debug` | Однорядковий `task[id=...,state=...,polls=...,name=...]` (`Display`) та багаторядковий структурований дамп (`Debug`). |

## Стан відповідності {#conformance-status}

| Модуль | Стан | Набір тестів відповідності |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — охоплює `PanicReport.from_info`, `with_thread_name`, предикати `has_*`, `format_panic_context`, `Display`/`Debug` і композицію `Location` на інтерпретаторі. Інтеграційні шляхи `with_task`, `with_header` і живий `with_call_stack`, парасолькові тести аудиту повноважень і паритет нативного AOT залишаються відкритими. |

Визначення міток див. у [угоді про стани](/uk/docs/stdlib/status-convention).

## Пов'язана документація {#related-documentation}

- [`core.mem`](/uk/docs/stdlib/mem) — алокатор CBGR, `AllocationHeader` і маски повноважень.
- [`core.async`](/uk/docs/stdlib/async) — задачі, виконавці, розсадники (nurseries) та скасування.
- [`core.tracing`](/uk/docs/stdlib/tracing) — розподілене трасування, сумісне з OpenTelemetry.
- [`core.metrics`](/uk/docs/stdlib/metrics) — лічильники, вимірювачі та гістограми, сумісні з Prometheus.
- [Діагностика аварійних завершень](/uk/docs/tooling/diagnostics) — звіти про збої рівня інструментарію та `verum diagnose`.
