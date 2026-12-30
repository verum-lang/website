---
sidebar_position: 4
title: mem
description: "CBGR (ссылки с поколениями и возможностями) — Heap, Shared, аллокатор, низкоуровневые операции."
status: partial
status_detail: "Раскладка CBGR ThinRef/FatRef, маски полномочий, арены с поколениями, указатели опасности, освобождение на основе эпох и классы размеров аллокатора имеют частичное покрытие в интерпретаторе и нативном бэкенде в core-tests/mem/*."
locale: "ru"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/ru/docs/stdlib/mem"
---

# `core.mem` — управление памятью {#core-mem-memory-management}

`core.mem` — это уровень управления памятью **Кольца 1 (`platform`)**, реализующий CBGR (ссылки с поколениями и возможностями), трёхуровневое представление ссылок (`ThinRef`, `FatRef`), ослабление полномочий, освобождение на базе эпох и указателей опасности, бамп-арены с поколениями и стек аллокаторов в стиле Mimalloc (`Segment`, 73 класса размеров, локальная для потока `LocalHeap`).

- **Путь монтирования:** `mount core.mem.{...};` (для корневых реэкспортов) или явные подмодули, такие как `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` и `core.mem.arena`.
- **Когда использовать `core.mem` вместо `core.base`:** прикладной код обычно выделяет память через `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` и типизированные ссылки из [`core.base`](/ru/docs/stdlib/base) (в `core.prelude`). Обращайтесь к `core.mem` при написании пользовательских аллокаторов, ограниченных областью видимости арен, неблокирующих читателей с защитой указателями опасности, логики ослабления полномочий или диагностики времени выполнения.

## Выбор стратегии выделения памяти {#choosing-an-allocation-strategy}

| Потребность | Тип / модуль | Область и накладные расходы |
|---|---|---|
| Одиночное значение в куче | `Heap<T>` (`core.base` / прелюдия) | Единственный владелец, детерминированное удаление, отслеживание CBGR |
| Разделяемое владение между задачами | `Shared<T>` / `Weak<T>` (`core.base` / прелюдия) | Атомарный подсчёт ссылок + слабые ссылки для разрыва циклов |
| Массовые аллокации запроса/кадра с общим освобождением | `GenerationalArena` (`core.mem.arena`) | Быстрое бамп-выделение + сброс всей арены через `reset()` |
| Неблокирующие конкурентные чтения с отложенным освобождением | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Безопасная lock-free утилизация памяти без глобальных блокировок |
| Ослабление прав чтения/записи/делегирования сырого указателя | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Явные проверки битовых масок полномочий |
| Пользовательское выделение по слэбам / классам размеров | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 класса размеров в стиле Mimalloc для внутренних компонентов рантайма |

## Быстрый старт {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Статус модуля {#module-status}

Каждый исходный модуль `core.mem` содержит объявление `@arch_module(..., lifecycle: Lifecycle.Definition)` наряду с покрытием тестами соответствия в `core-tests/mem/`. В таблице ниже приведены объявленный жизненный цикл каждого подмодуля и текущее покрытие тестами соответствия во время выполнения на Уровне 0 (`--interp`) и Уровне 1 (`--aot`).

| Ось | Обозначения | Значение |
|---|---|---|
| **Уровень** | `--interp` ✓ / `--aot` ✓ | Оба уровня задействуют публичный интерфейс модуля; `--interp` обязателен, `--aot` отслеживает нативный паритет. |
| **Покрытие тестами** | full / partial / none | Статус «Full» требует наличия наборов unit-, property-, integration- и regression-тестов в `core-tests/<x>/<y>/`. |

### Статус по подмодулям `core.mem` {#core-mem-per-module-status}

Таблица отражает жизненный цикл `@arch_module`, объявленный в каждом исходном файле, плюс состояние тестового покрытия в `core-tests/mem/`.

| Файл | Жизненный цикл | Уровень | Тесты | Примечания |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — биты полномочий, маски и законы ослабления |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — 32-байтовая раскладка `AllocationHeader` и методы доступа к поколению и эпохе |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — поиск класса размера, выравнивание и размер заголовка страницы |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — передача полей в конструктор и обратно, `.message()` и `.eq()` покрыты под интерпретатором |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — 32-байтовая раскладка широкой ссылки и методы доступа к метаданным |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — реальные вызовы `hazard_stats()`, `force_reclaim_all()` и `cleanup_thread_hazards()` проходят под интерпретатором |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — поверхность чтения и записи покрыта; продвижение эпохи использует ту же скалярную ячейку и атомарные операции, что `current_epoch` и вспомогательная функция сброса |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — статические формы и реальный цикл `cbgr_alloc` через `Heap<T>` / `Shared<T>`; межграничный `realloc`, контекстный аллокатор и полные AOT-прогоны остаются частичными |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — константы, конструкторы `ArenaConfig` (`default`, `fixed`, `custom`), полезная нагрузка вариантов `ArenaError` и реальный жизненный цикл поблочного роста, снимков/отката и сброса |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — фрагменты по 32 МиБ в стиле Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — локальный для потока быстрый путь, реальный `Heap.new`, варианты `HeapError`, поля `HeapStats`, преобразование `From<SegmentError>` и ключи кодирования указателей на системной энтропии (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — интерфейс наблюдателя только для чтения |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — события переходов возможностей |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — неблокирующий SPMC-кольцевой буфер |
| `mem_raw.vr` (в `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` и сырые примитивы чтения/записи — см. `core-tests/intrinsics/` |
| `mod.vr` (корень модуля) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — типы корня модуля (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), методы доступа к уровню исполнения и зонтичные реэкспорты (включая `init_encoding_keys` и `encoding_keys_are_seeded`) через `mount core.mem.{Name}` |

Модули переходят в статус `--interp` ✓ · `--aot` ✓ после того, как наборы unit-, property-, integration- и regression-тестов проходят на обоих уровнях.

### Границы покрытия {#coverage-boundaries}

Сфокусированный контрольный пример с итератором даёт совпадающие результаты в интерпретаторе и нативном коде:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Это не доказывает корректность каждого адаптера итератора или пути конструктора. Уровни ссылок, `Heap<T>`, арены и эпохи имеют наборы тестов соответствия для интерпретатора; нативное покрытие должно быть подтверждено для конкретного используемого API. Точную область покрытия смотрите в наборе тестов соответствия каждого модуля в `core-tests/mem/`.

## Структура API по файлам {#file-by-file-api-surface}

| Файл | Содержимое |
|---|---|
| `allocator.vr` | Протокол `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32-байтовые метаданные CBGR), `MemValidationError` / псевдоним `ValidationError`, биты FLAG_* |
| `thin_ref.vr` | `ThinRef<T>` (16 байт), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 байта) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — отслеживание эпох и обратные вызовы инвалидации |
| `capability.vr` | `MemCapability` и биты `CAP_*`, вспомогательные функции проверки включения/ослабления/делегирования/отзыва/валидации, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — байтовая бамп-арена с поблочным ростом с фиксацией блоков и поколенческой инвалидацией за O(1) |
| `segment.vr` | `Segment` — виртуальные регионы по 32 МиБ в стиле mimalloc |
| `size_class.vr` | Таблица из 73 классов размеров (в стиле Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — локальная для потока аллокация; `init_encoding_keys` / `encoding_keys_are_seeded` для ключей кодирования указателей списка свободных блоков |
| `diagnostics.vr` | Интерфейс наблюдателя `MemHeaderView` только для чтения; `live_allocations` |
| `cap_audit.vr` | Тип события перехода возможностей `CapEvent` |
| `cap_audit_ring.vr` | Неблокирующий кольцевой буфер SPMC для `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (в `core.intrinsics.runtime`, не `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — все принимают адреса |

---

## Ссылки — три уровня {#references-three-tiers}

### `ThinRef<T>` — 16 байт {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // биты 0-15: флаги возможностей; биты 16-31: эпоха
};
```

Используется для `&T`, когда `T: Sized`. Значения `generation` и `epoch_and_caps` фиксируются при создании ссылки; проверка CBGR сравнивает их с `AllocationHeader` аллокации во время валидации. Нативная валидация проверяет принадлежность к живым аллокациям под блокировкой корзины реестра аллокаций перед чтением ненулевого поколения, эпохи и пересечения снимка возможностей с текущими возможностями, что предотвращает сбои даже после возврата страницы ОС аллокатором. Проверяемое разыменование через `ThinRef<T>.try_deref(&self)` или `deref_thin` возвращает ограниченный областью видимости аффинный страж `ThinRefGuard<T>`, который удерживает опубликованный слот указателя опасности на протяжении всех чтений до освобождения.

Ссылка упаковывает **возможности в младшие биты, эпоху в старшие**: `pack_epoch_caps` (`capability.vr`) вычисляется как `((epoch as UInt32) << 16) | (caps as UInt32)`. Читайте их через `unpack_epoch` / `unpack_caps` или с помощью методов доступа `.epoch()` / `.capabilities()` на самой ссылке, вместо того чтобы выполнять битовые сдвиги вручную.

### `FatRef<T>` — 32 байта {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // тип стёрт до Byte; тип элемента остаётся в `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // биты 0-15: возможности; биты 16-31: эпоха
    metadata: Int,            // длина среза, указатель на vtable dyn-протокола и т.д.
    offset_from_base: UInt32, // ненулевое значение для внутренних ссылок
    reserved: UInt32,         // формат хранения среза
};
```

Снимок среза хранит количество элементов и байтовое смещение от исходной аллокации. Его формат хранения фиксирует, насколько далеко друг от друга располагаются элементы в памяти. Ноль обозначает восьмибайтовые слоты значений, 1, 2, 4 и 8 обозначают упакованные целые числа, а `0x84` и `0x88` — упакованные числа с плавающей запятой. Поле `metadata` объекта протокола хранит указатель на его vtable. Операции со срезами принимают `FatRef<[T]>`.

Для живой CBGR-аллокации небезопасный конструктор `fat_ref_from_heap` считывает поколение, эпоху и текущие права из заголовка аллокации. Передайте количество инициализированных элементов, запрашиваемые права и фактический формат хранения. `slice_view` и `split_at` сохраняют эту идентичность и вычисляют смещения в байтах, в том числе для вложенных срезов.

При обращении к элементу передавайте исходный типизированный буфер. `read_element` копирует значение, тип которого реализует `Copy`. Два посетителя принимают срез из одного элемента: разделяемый для `with_element` и эксклюзивный для `with_element_mut`. В этом примере запись попадает в индекс 3 исходного буфера.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Отзыв прав также заимствует исходный буфер. При наличии права отзыва `snapshot.revoke(backing)` инвалидирует каждую копию и подсрез данного поколения. Повторный отзыв возвращает ошибку.

Физический носитель имеет показанную выше раскладку. Запрос байткода вроде `FatRef<[Int]>.size` требует сведений о целевой раскладке для этого C-представления. Образ без таких сведений сообщает `unresolved declared type layout`.

### `AllocationHeader` — 32 байта, выровнен по границе кэш-линии {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // смещение  0 — байты полезной нагрузки, без учёта заголовка
    alignment:      UInt16,   // смещение  4 — запрошенное выравнивание (проверяется <= 4096)
    base_offset:    UInt16,   // смещение  6 — адрес заголовка - база malloc
    generation:     UInt32,   // смещение  8 — атомарное; увеличивается при освобождении (HOT)
    epoch_and_caps: UInt32,   // смещение 12 — атомарное; эпоха в младших битах, возможности в старших
    type_id:        UInt32,   // смещение 16
    flags:          UInt32,   // смещение 20
    ref_count:      UInt32,   // смещение 24 — атомарное; аллокация начинается с 1
    total:          UInt32,   // смещение 28 — начальный отступ + заголовок + полезная нагрузка
};
```

Ровно 32 байта с выравниванием на 32 байта, и порядок полей ЕСТЬ порядок байтов — `ALLOCATION_HEADER_EPOCH_OFFSET` (12) и `_CAPABILITIES_OFFSET` (14) индексируются непосредственно в `epoch_and_caps` заголовка на целевой платформе с порядком байтов little-endian. Это представление заголовка аллокации отличается от снимка в ссылке. Читайте поля заголовка через `load_epoch()` и `load_capabilities()`; вспомогательные функции упаковки/распаковки ссылок применимы только к снимкам `ThinRef` и `FatRef`.

Располагается перед каждой аллокацией, отслеживаемой CBGR. Заголовок находится в той же кэш-линии, что и объект (или рядом с ним), поэтому проверка CBGR обычно является горячим попаданием в кэш L1.

### Валидация ссылок {#reference-validation}

Безопасный доступ требует, чтобы метаданные аллокации оставались живыми на протяжении всей валидации и последующего обращения к памяти. Для живой аллокации проверка сравнивает ненулевое поколение и эпоху ссылки с заголовком аллокации, а затем пересекает возможности ссылки с текущими возможностями владельца. Чтение требует `Read`; изменение дополнительно требует `Write`. Отозванную возможность нельзя восстановить, создав ссылку на поле из более старого снимка.

В нативном AOT уровня 1 валидация CBGR (`verum_cbgr_validate_ref`, `verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) и отзыв (`verum_cbgr_invalidate`) проверяют принадлежность к живым аллокациям под блокировкой корзины реестра аллокаций до чтения полей поколения, эпохи или возможностей. Проверка принадлежности под блокировкой предотвращает сбои при обращении к неотображённым или освобождённым аллокациям (включая крупные страницы, возвращённые ОС) и устраняет гонки TOCTOU при параллельном выводе из эксплуатации без маскирования сигналов и без непроверенных чтений заголовков после валидации. Интерпретатор аналогично проверяет свой реестр аллокаций перед чтением заголовков мостовых аллокаций.

Архитектура среды выполнения нацелена на проверку CBGR быстрее 15 нс. Это целевой бюджет производительности, а не гарантия для каждого бэкенда и не доказательство безопасности памяти.

---

## `Heap<T>` — уникальная владеемая аллокация {#heap-unique-owned-allocation}

`Heap<T>` и `Shared<T>` объявлены в `core.base.memory`, а не в `core.mem` — импортируйте их из `core.base` (`mount core.base.{Heap, Shared};`). Они документированы здесь, поскольку их раскладка представляет собой тройку CBGR (`ptr`, `generation`, `epoch`), и каждая операция над ними проходит через аллокатор `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // паникует при OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Владение {#ownership}

У `Heap<T>` аффинный владелец. Передача аргумента по значению переносит этого владельца. Заимствование через `&Heap<T>` или `&mut Heap<T>` оставляет владение у вызывающей стороны. Привязка с выведенным типом, например `let item = Heap.new(value)`, несёт тот же контракт владения, что и привязка с явно указанным типом.

`into_raw` передаёт аллокацию вызывающей стороне. Чтобы вернуть её под управление, передайте тот же указатель ровно один раз в `Heap.from_raw` с исходным типом элемента.

`Heap` может владеть функцией или замыканием. Его сохранённая сигнатура включает типы параметров и возвращаемого значения, требуемые контексты и признак того, может ли функция приостанавливаться. Операция, ожидающая другую сигнатуру, завершается ошибкой до освобождения сохранённого обратного вызова. Замыкание удерживает захваченные значения живыми до тех пор, пока его не освободит последний владелец.

`List<Heap<T>>` владеет каждой помещённой в него аллокацией. Передача именованного значения кучи в `push` переносит ответственность за освобождение этой аллокации, в том числе когда передавшая функция возвращается до того, как список будет прочитан.

### Интроспекция {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // утечка; возвращает mut-ссылку со статическим временем жизни
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // эпоха заголовка, а не ссылки
```

### Реализуемые протоколы {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (если `T: Clone`), `Debug`, `Display` (оба, если их реализует `T`), `Eq`, `Ord`, `Hash`, `Default` (если `T: Default`).

Объявленная реализация `Heap<T>.clone()` выделяет новый `Heap`, содержащий результат `T.clone()`. Новая аллокация не делает этот результат рекурсивно независимым: вложенные ссылки и дескрипторы `Shared` сохраняют совместное использование, определённое их собственными контрактами клонирования. См. [глубину копирования](/ru/docs/language/memory-model#copy-depth); одного ограничения `T: Clone` недостаточно, чтобы обещать глубоко изолированный снимок или поддержку в каждом бэкенде.

Интерпретатор отклоняет явный вызов `Heap.clone()` на своей нативной CBGR-аллокации с диагностикой раскладки носителя; нативные CBGR-аллокации не поддерживают `Heap.clone()` в интерпретаторе. [Проверки носителя в интерпретаторе](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — с атомарным подсчётом ссылок {#shared-atomically-ref-counted}

Каждый успешный вызов `Shared.new(value)` создаёт отдельную аллокацию. Клонирование дескриптора добавляет сильного владельца той же аллокации. Если `s` изначально является единственным владельцем, `s.ptr_eq(&copy)` возвращает `true` для `let copy = s.clone();`. Счётчик сильных ссылок увеличивается с единицы до двух и возвращается к единице, когда `copy` выходит из области видимости.

Модуль, объявляющий собственный `Shared<T>`, может импортировать стандартный тип с помощью `mount core.base.memory.Shared as SharedAllocation;`. В таком модуле `SharedAllocation.new(37)` вызывает стандартный конструктор, а `Shared.new(36)` вызывает локально объявленный конструктор.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // увеличивает счётчик ссылок
s.downgrade() -> Weak<T>            // не увеличивает счётчик сильных ссылок
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; НИЧЕГО не говорит о weak
s.get_mut() -> Maybe<&mut T>        // Some, когда strong == 1 И weak == 0
s.make_unique() -> &mut T           // copy-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok, когда уникален
s.ptr_eq(&other) -> Bool            // та же аллокация, не то же значение
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Эти два условия различаются: после одного вызова `downgrade()` метод `is_unique()` остаётся `true` (счётчик сильных ссылок по-прежнему равен 1), тогда как `get_mut()` возвращает `Maybe.None`, поскольку существует слабый наблюдатель.

`Weak<T>` несёт ту же тройку и не удерживает значение живым:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some, пока цель жива
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Копирование слабого дескриптора увеличивает `weak_count()` на единицу. Удаление этой копии освобождает одного наблюдателя. Аллокация остаётся доступной для других наблюдателей после удаления последнего сильного владельца, и тогда `upgrade()` возвращает `Maybe.None`.

---

## Протокол `Allocator` {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

В этой сигнатуре принципиально важны две вещи:

* протокол принимает **`size` и `align` раздельно**, а не `Layout` — `Layout` является вспомогательным типом, используемым кодом контейнеров, и не входит в этот протокол;
* `alloc` возвращает **тройку** `(ptr, generation, epoch)`, а не голый указатель. Это компоненты указателя, поколения и эпохи, необходимые для конструирования валидированного `ThinRef` напрямую из ответа самого аллокатора, вместо того чтобы читать заголовок обратно.

`GlobalAllocator` является реализацией по умолчанию; он перенаправляет вызовы к `cbgr_alloc` и связанным с ним функциям ниже.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // байты
    public align_: Int,   // байты (степень 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // паникует при некорректном вводе
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // с обработкой ошибок
    fn from_size(size: Int) -> Layout                       // естественное выравнивание
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // раскладка [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // последовательная раскладка
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` паникует при некорректном выравнивании (неположительном или не являющемся степенью двойки) или отрицательном размере — используйте `try_from_size_align` на любой границе доверия (FFI, десериализованный ввод).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // человекочитаемое сообщение
```

Реализует `Display` (перенаправляет через `.message()`), `Debug` и `Eq` (по вариантам; варианты с полезной нагрузкой сравнивают её содержимое).

### Аллокатор по умолчанию — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Низкоуровневое освобождение и изменение размера требуют области `unsafe`. Вызывающая сторона обладает эксклюзивным владением живым блоком, передаёт его исходный размер при изменении размера и прекращает любое использование старого адреса при успехе. Неудавшееся изменение размера оставляет исходную аллокацию доступной. `cbgr_dealloc` считывает размер из заголовка аллокации.

### Контекстный аллокатор {#context-scoped-allocator}

Функция объявляет `using [AllocationContext]`, чтобы использовать аллокатор вызывающей стороны. Привяжите экземпляр с помощью `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Вложенная область видимости может предоставить собственный экземпляр. Выход из этой области восстанавливает охватывающий провайдер.

`alloc`, `alloc_zeroed` и `realloc` возвращают доступный для записи сырой указатель, поколение аллокации и эпоху. Передавайте указатель обратно тому же аллокатору. Для `MemStackAllocator` вызов `reset()` делает зарезервированные байты доступными для повторного использования, а `shutdown()` освобождает базовый блок. Завершите использование всех выданных указателей до этого. У арены один владелец. Её удаление освобождает базовый блок.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Сырые записи фиксированной ширины (`store_byte`, `store_i32`, `store_i64` и сырое `*ptr = value`) нативно отслеживают локальные права записи слота как на Уровне 1 AOT, так и на Уровне 0, отклоняя запись через указатели, полученные из заимствований только для чтения, и сохраняя права записи удерживаемых аллокаций при `retain_copy`.

### Статистика слэб-кучи {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` создаёт явную кучу (наряду с
`TieredAllocator`, `SimpleAllocator` и `MemStackAllocator`). Снимок её
`stats() -> AllocStats` подсчитывает успешные аллокации, освобождения,
прямые крупные отображения, суммарно запрошенные байты и отображённые в
данный момент слэб-страницы. Глобальная для процесса функция
`mapped_slab_pages()` подсчитывает слэб-отображения по этим кучам. Пустая
страница может оставаться отображённой для повторного использования. Вызовите
`release_empty_pages()` на владельце, чтобы собрать возвращённые слоты и
снять отображение пустых страниц. При успехе возвращается количество
освобождённых страниц.

Для живого блока, полученного напрямую из `cbgr_alloc` или `cbgr_realloc`, небезопасная функция `get_header_from_ptr` считывает его встроенный заголовок CBGR.

---

## Выравнивание {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Функции `is_aligned(value, align)` не существует — проверяйте это как `align_down(value, align) == value`. Предикаты уровня указателей находятся в `core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Указатели опасности (Hazard pointers) {#hazard-pointers}

Читатель вызывает `acquire_hazard(ptr)`, повторно проверяет разделяемый источник, из которого получен указатель, и удерживает возвращённый `HazardGuard` живым на протяжении всего обращения. Каждый поток может удерживать восемь стражей. Удаление стража освобождает его слот для немедленного повторного использования в любом порядке. Потребляющий метод `guard.release()` прекращает защиту явно, а `guard.release_in_place()` идемпотентно очищает публикацию (используется в методах `Drop` обёрток вроде `ThinRefGuard<T>`).

Владеющий поток удаляет аллокацию из разделяемой публикации перед однократным вызовом `unsafe { retire_hazard(ptr, size); }`. Передайте блок, полученный от `core.mem.allocator.cbgr_alloc` или низкоуровневого интринсика `core.intrinsics.runtime.cbgr.cbgr_allocate`, и его исходный положительный размер. Сканирование освобождает базовое хранилище CBGR после того, как будет удалён последний страж, защищающий данный адрес. `force_reclaim_all()` сканирует ожидающие освобождения во всех потоках. `cleanup_thread_hazards()` освобождает регистрацию вызывающего потока. Стражи, остающиеся живыми, продолжают защищать свои аллокации.

Проверяемое разыменование через `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` или `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` возвращает ограниченный областью видимости аффинный страж `ThinRefGuard<T>` (реализующий `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` и `Drop`). После отклонения нулевых указателей и отсутствующего права чтения `try_deref` публикует указатель опасности с упорядочением `SeqCst` до выполнения полной валидации поколения и эпохи на всех уровнях исполнения, включая AOT (без обхода одной лишь проверкой на null), и удерживает опубликованный слот опасности внутри `ThinRefGuard<T>` на протяжении всех чтений до удаления стража. Заимствования, полученные через `*guard` или `guard.as_ref()`, статически привязаны к области видимости стража (`E312` отклоняет убегающие заимствования). `Heap<T>.drop` и `cbgr_dealloc` координируют вывод из эксплуатации через `core.mem.hazard`: поколение отзывается немедленно, тогда как разрушение полезной нагрузки и физическое освобождение откладываются до освобождения всех активных стражей опасности и детерминированно завершаются при удалении последнего защищающего стража.

### Домен опасности, страж и API вывода из эксплуатации CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` и `force_reclaim_all` реэкспортируются в `core.mem`. Типы и функции `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` и константы настройки импортируйте напрямую из `core.mem.hazard`.

```verum
// Общепроцессный дескриптор домена опасности (монтируется из core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; возвращает предыдущую эпоху
    public fn current_epoch(&self) -> Int;   // загрузка Acquire
}

// Проверка быстрого пути: true, если хотя бы один поток опубликовал указатель опасности
public fn hazard_domain_active() -> Bool;

// Аффинный однослотовый страж публикации
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // идемпотентен; запускает очистку при ожидающих выводах из эксплуатации
}

// Захват, вывод из эксплуатации, очистка и завершение работы потока
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Функция | Поведение |
|---|---|
| `retire_hazard(ptr, size)` | Инвалидирует поколение CBGR и ставит `ptr` (из `cbgr_alloc` или `core.intrinsics.runtime.cbgr.cbgr_allocate`) в очередь на отложенное `cbgr_deallocate`; запускает `force_reclaim_all()` при достижении `RETIRED_THRESHOLD`. Паникует, если `ptr` нулевой или `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Используется в `cbgr_dealloc`. Напрямую вызывает `cbgr_deallocate` по быстрому пути, если домен опасности неактивен; иначе отзывает поколение (`SeqCst`) и освобождает немедленно при отсутствии защиты либо ставит в очередь, если `ptr` удерживается живым `HazardGuard`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Используется в `Heap<T>.drop`. Сначала отзывает поколение (`SeqCst`), затем выполняет `drop_fn(ptr)` и `cbgr_deallocate` немедленно при отсутствии защиты либо откладывает и разрушение полезной нагрузки, и освобождение памяти до удаления последнего защищающего стража. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Атомарно продвигает или считывает счётчик эпох домена опасности (`AcqRel` / `Acquire`). |

### Наблюдаемость — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // различные ненулевые защищённые адреса по всем потокам
    retired_count:   Int,    // ожидающие освобождения по всем потокам
    thread_count:    Int,    // зарегистрированные потоки
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Константы {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // число слотов на поток
const RETIRED_THRESHOLD:          Int = 64;     // амортизирует стоимость сканирования
const MAX_THREADS:                Int = 256;    // глобальный предел
```

---

## Менеджер эпох {#epoch-manager}

Один глобальный менеджер, доступный через статическую переменную `GLOBAL_EPOCH`, а не через конструктор `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Обёртки уровня модуля над той же статической переменной — предпочитайте их.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Глобальная эпоха и счётчики переполнений читаются из того же менеджера, который фиксирует изменения поколений. Продвижение обновляет счётчики до вызова зарегистрированных обратных вызовов. Менеджер снимает копию списка обратных вызовов под блокировкой и освобождает блокировку до их вызова. Удаление обратного вызова предотвращает его попадание в последующие снимки.

`MemHeaderView.from_header(&header)` захватывает флаги аллокации в момент создания снимка. Вызов `flags()` на этом снимке возвращает захваченное значение и после последующих изменений заголовка.

Сопоставление эпох — это отдельная часть валидации снимка. Мостовой аллокатор интерпретатора и нативный CBGR-аллокатор используют ограниченный генератор поколений: при исчерпании аллокация отклоняется вместо циклического переполнения, а вывод аллокации из эксплуатации обнуляет её поколение. Явный запрос поколения использует тот же генератор и вызывает ошибку времени выполнения при исчерпании; он не отзывает существующие аллокации. Эти правила не делают освобождённые метаданные безопасными для доступа.

Для менеджера эпох стандартной библиотеки:

* счётчик имеет тип **`UInt64`**, но в ссылку попадают только его младшие 16 бит — это половина `EPOCH_MAX: UInt16 = 0xFFFF` поля `epoch_and_caps`;
* он продвигается, когда что-то вызывает `increment_epoch()`, а не по таймеру. `DEFAULT_SYNC_INTERVAL = 1000` — это количество **проверок** между перезагрузками в попоточном `EpochCache`, а не миллисекунды.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Детерминированные средства управления эпохой только для тестов
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Возможности {#capabilities}

`core.mem.capability` (реэкспортируется полностью в `core.mem`) определяет монотонную решётку возможностей, хранимую в младших 16 битах каждой ссылки `ThinRef` и `FatRef`. Возможности можно только ослаблять (сужать) — однажды снятое право нельзя восстановить без создания новой ссылки от владельца с более высокими полномочиями.

```verum
// Сырые битовые флаги, по одному на каждую возможность.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // биты 8..15 не назначены

// Именованные комбинации, определённые через биты выше.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Типобезопасная обёртка над восемью битами возможностей памяти.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Вспомогательные функции возможностей (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Все приведённые ниже вспомогательные функции реэкспортируются из `core.mem`:

| Категория | Функция | Семантика |
|---|---|---|
| **Включение** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true`, если `(flags & cap) != 0`. |
| **Включение** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true`, если каждый бит из `required` присутствует в `flags`. |
| **Ослабление** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Оставляет только биты из `flags & mask` (монотонное сужение). |
| **Ослабление** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Сбрасывает указанные биты (`flags & !to_remove`). |
| **Предикаты** | `can_delegate(flags: UInt16) -> Bool` | Проверяет `CAP_DELEGATE`. |
| **Предикаты** | `can_revoke(flags: UInt16) -> Bool` | Проверяет `CAP_REVOKE`. |
| **Предикаты** | `is_borrowed(flags: UInt16) -> Bool` | Проверяет `CAP_BORROWED`. |
| **Предикаты** | `can_mutate(flags: UInt16) -> Bool` | Требует **одновременно** `CAP_MUTABLE` и `CAP_WRITE`. |
| **Предикаты** | `can_execute(flags: UInt16) -> Bool` | Проверяет `CAP_EXECUTE`. |
| **Делегирование** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Возвращает `Maybe.Some(requested)` тогда и только тогда, когда `can_delegate(parent_caps)` и `has_all_capabilities(parent_caps, requested)`; иначе `Maybe.None`. |
| **Отзыв** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Возвращает `Maybe.Some(caps & !to_revoke)` тогда и только тогда, когда `can_revoke(caps)`; иначе `Maybe.None`. |
| **Пресеты** | `owned_capabilities() -> UInt16` | Возвращает `CAP_OWNED`. |
| **Пресеты** | `shared_borrow_capabilities() -> UInt16` | Возвращает `CAP_BORROW_SHARED`. |
| **Пресеты** | `mutable_borrow_capabilities() -> UInt16` | Возвращает `CAP_BORROW_MUT`. |
| **Валидация** | `validate_read(flags: UInt16) -> Bool` | Требует `CAP_READ`. |
| **Валидация** | `validate_write(flags: UInt16) -> Bool` | Требует одновременно `CAP_WRITE` и `CAP_MUTABLE`. |
| **Валидация** | `validate_execute(flags: UInt16) -> Bool` | Требует `CAP_EXECUTE`. |
| **Упаковка** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Упаковывает эпоху в биты 16..31 и возможности в биты 0..15. |
| **Упаковка** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Извлекает старшую 16-битную эпоху из слова ссылки. |
| **Упаковка** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Извлекает младшие 16-битные возможности из слова ссылки. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // нет CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Встраиваются в **младшие** 16 бит поля `epoch_and_caps` ссылок — `unpack_caps` вычисляется как `(epoch_and_caps & 0xFFFF) as UInt16`. `Database with [Read]` компилируется в ссылку, в которой установлен только бит `CAP_READ`; попытки вызвать метод записи сталкиваются с проверкой на этапе компиляции по набору возможностей, требуемому методом.

---

## `GenerationalArena` {#generationalarena}

**Бамп-арена поверх байтов**, а не slotmap: она не обобщённая, возвращает сырые адреса (`Int`), а не типизированные дескрипторы, и в ней нет `ArenaHandle`, `insert`, `get` или `remove`. Ничего не освобождается по отдельности — `reset()` освобождает выведенные из оборота блоки, повторно использует активный буфер и увеличивает один общий счётчик поколений, чтобы разом инвалидировать все выданные ссылки на арену.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // адрес; 0 при ошибке
a.alloc_aligned(size: Int, alignment: Int) -> Int // без автоматического роста на этом пути
a.reset()                     // освобождает старые блоки, переиспользует активный буфер, увеличивает поколение
a.destroy()                   // освобождает все блоки и помечает арену уничтоженной

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Сохранение и откат позиции бамп-указателя через границы блоков в пределах одного поколения.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false, если снимок устарел или был вызван reset()
```

### Поблочный рост с фиксацией блоков {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` создаёт арену фиксированного размера через `ArenaConfig.fixed(capacity)`. При создании с расширяемой конфигурацией `ArenaConfig` (например, `ArenaConfig.default()` или `ArenaConfig.custom(initial, max, growth)`) метод `alloc(size)` использует **поблочный рост с фиксацией блоков** (chunked pinning growth): когда активный блок не может удовлетворить запрос, арена выделяет новый обнулённый блок и фиксирует предыдущий блок на месте вместо перемещения или освобождения ранее выделенной памяти. Поэтому существующие сырые указатели и внутренние дескрипторы `ArenaRegion` остаются действительными по своим точным адресам при росте арены — вплоть до отката через `restore()`, инвалидации через `reset()` или освобождения через `destroy()`.

- `alloc(size)` растёт до `config.max_capacity` суммарно по всем живым блокам; задание `max_capacity == 0` в `ArenaConfig.custom` включает **неограниченный рост** (ограниченный лишь выделением памяти ОС и пределами целых чисел).
- `alloc_aligned(size, alignment)` **не** запускает автоматический рост — метод возвращает `0`, если выровненная аллокация превышает ёмкость активного блока (или если `alignment` неположительно либо не является степенью двойки). Заранее задавайте достаточную начальную ёмкость, если аллокациям требуется выравнивание выше `ARENA_ALIGNMENT`.
- `used()` и `capacity()` возвращают суммарные значения по **всем живым блокам** (активному и зафиксированным выведенным из оборота блокам).
- `remaining()` возвращает оставшееся место в **активном блоке** до следующего роста (`active_capacity - active_used`).
- `contains_ptr(ptr)` проверяет принадлежность адреса как активному блоку, так и всем зафиксированным старым блокам (проверяется только адрес; поколение не валидируется).

### Снимки, сброс и уничтожение {#snapshots-reset-and-teardown}

`snapshot()` фиксирует позицию арены с учётом блоков (суммарное число занятых байтов, индекс активного блока, смещение в активном блоке, счётчик аллокаций, поколение и ревизию отката). `restore(snap)` выполняет откат через границы блоков, если арена выросла после снятия снимка: освобождает активный блок и все более новые выведенные из оборота блоки, делает блок снимка снова активным и откатывает его бамп-указатель и `alloc_count`. `restore` возвращает `false`, если снимок устарел (другая арена, промежуточный вызов `reset()` или `destroy()`, либо снимок из отброшенной ветви отката).

`restore` откатывает состояние **без** увеличения поколения, поэтому сырые ссылки на откаченный участок становятся недействительными по адресу (а освобождённые блоки снимаются с отображения) без срабатывания проверки поколения CBGR; внутренние дескрипторы `ArenaRegion` также фиксируют ревизии отката, чтобы отброшенные аллокации никогда не оживали. Именно `reset()` увеличивает поколение, позволяя CBGR обнаруживать устаревшие ссылки: метод освобождает все старые блоки, обнуляет их учёт, сбрасывает бамп-указатель и `alloc_count` активного буфера в `0`, оставляя сам активный буфер отображённым для повторного использования, и увеличивает `generation` и `reset_count`.

У `GenerationalArena` нет реализации `Drop`: вызывайте `destroy()` явно, чтобы освободить как старые блоки, так и активный буфер и пометить арену уничтоженной (`is_destroyed() == true`).

`GenerationalArena` **не** реализует `Allocator` — чтобы установить бамп-аллокатор для области видимости, используйте `MemStackAllocator` (см. [контекстный аллокатор](#context-scoped-allocator)).

Арены — идиоматичный выбор для:
- деревьев AST (времена жизни парсера)
- объектов игрового движка (привязанных к кадру)
- данных уровня запроса (задачи веб-сервера)

### Конфигурация — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // байты
    max_capacity:     Int,    // байты; 0 = неограниченный рост
    growth_factor:    Int,    // проценты; 200 = удвоение при росте
};
```

| Конструктор | Начальная / макс. / рост |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (без роста) |
| `ArenaConfig.custom(initial, max, growth)` | явные байты; `max == 0` разрешает неограниченный рост |

### Ошибки — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // человекочитаемое форматирование
```

Реализует `Display` (перенаправляет через `.message()`), `Debug` (выводит вариант и фигурные скобки полезной нагрузки), `PartialEq` и `Eq`.

### Константы {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = удвоение
const ARENA_ALIGNMENT:        Int = 8;            // 64-битное слово
const ARENA_GEN_INITIAL:      Int = 1;            // соответствует GEN_INITIAL в CBGR
```

---

## Сегментный аллокатор (внутренний) {#segment-allocator-internal}

```verum
// Константы разбиения
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Байты состояния среза
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Виды сегментов
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // псевдоним
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // наряду с по-слайсовым SliceInfo
```

Аллокации сгруппированы в `BIN_COUNT` (73) класса размеров с интервалами ~12,5%
(`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`, `SMALL_SIZE_MAX`,
`MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`, `HUGE_SIZE_THRESHOLD`, `PageKind`,
`SizeClassStats` и вспомогательные функции `size_to_bin`, `bin_to_size`,
`slices_for_bin`, `page_size_for_bin`, `blocks_per_page`, `aligned_size`,
`is_small_size`, `is_medium_size`, `is_large_size`, `is_huge_size`,
`page_kind_for_bin`, `optimal_bin`, `fragmentation_percent` в `size_class.vr`).
Мелкие объекты выделяются из локальных для потока сегментов через
`segment_alloc`; средние / крупные аллокации учитываются отдельно.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Жизненный цикл
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Ключи кодирования указателей списка свободных блоков (реэкспортируются из `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Аллокация (Уровень 0: через `cbgr_alloc` CBGR, а не напрямую)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Наблюдаемость
get_heap_stats() -> HeapStats
```

`heap_alloc` возвращает `(ptr, generation, epoch)`. Для слэб-аллокации поколение равно базовому поколению страницы плюс счётчик её слота. Выделенная огромная аллокация берёт оба значения из заголовка сегмента. Передайте сохранённые поколение и эпоху в `heap_free_validated`. Каждая операция кучи заимствует кучу текущего потока на время вызова. Вызывающая сторона, получившая изменяемую ссылку через `get_heap`, должна освободить её до следующей операции с кучей или завершения работы. Первая аллокация получает идентификатор текущего потока от ОС. Недоступность идентификатора порождает `ThreadIdUnavailable`. Чтение статистики не затрагивает неинициализированную кучу.

`init_encoding_keys()` инициализирует ключ кодирования указателей кучи процесса (`ENCODE_KEY`) из источника энтропии ОС через `core.sys.common.random_bytes`, выполняя ограниченную 2 попытками проверку на ненулевое значение и устанавливая ключ атомарным сравнением с обменом (`AcqRel`/`Acquire`). Вызов идемпотентен, и каждая инициализированная слэб-страница владеет выбранным ею ключом, поэтому повторное обращение к источнику энтропии не нарушает существующие связи списка свободных блоков. `encoding_keys_are_seeded() -> Bool` — 1-битный предикат состояния, сообщающий, был ли ключ кодирования указателей кучи процесса инициализирован, не раскрывая ни одного бита ключа. Обе функции реэкспортируются из `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // все поля нулевые — начальный инициализатор
```

### Ошибки — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | человекочитаемое сообщение |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | реализация `From` |

Реализует `Display` (перенаправляет через `.message()`), `Debug` и `Eq` (по вариантам; варианты с полезной нагрузкой сравнивают её содержимое).

### Константы {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (неблокирующий быстрый путь)
const PAGE_HEADER_SIZE:          Int    = 128;   // объявлено в size_class.vr,
                                                 // где её использует blocks_per_page

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Каждый поток владеет своей кучей. Освобождение из другого потока добавляет возвращаемый блок в атомарный список его владеющей страницы.

Каждая слэб-страница резервирует 128 байт (`PAGE_HEADER_SIZE`) под свой
заголовок `HeapPageHeader`. За непрерывным хранилищем блоков следует по одному
байту поколения на блок. `blocks_per_page(bin)` учитывает обе области.
Страница размером 64 KiB вмещает 7 267 восьмибайтовых блоков.

`PageQueue.peek()` возвращает отображённый адрес первой страницы. Небезопасные методы `push_front`, `push_back` и `remove` требуют эксклюзивно владеемой очереди. Связанная страница должна оставаться отображённой по тому же адресу до удаления. Удаление страницы, принадлежащей другой очереди, возвращает `false` и сохраняет обе очереди.

---

## Типы ошибок CBGR {#cbgr-error-types}

Поверхность валидации ссылок возвращает два типа ошибок: запись `UseAfterFreeError` и 4-вариантную сумму `RevocationError`.

### `UseAfterFreeError` — тип-запись {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` возвращает поколение и эпоху, сохранённые в ссылке. `actual_snapshot()` возвращает `Maybe.Some((generation, epoch))`, когда проверка наблюдала оба значения. Нулевая ссылка, отказ по возможностям, несовпадение владельца или проверка аллокации, вернувшая только булево значение, несут `Maybe.None`. `type_name()` идентифицирует тип значения. `message()` описывает причину отказа. Реализует `Display`, `Debug`, `PartialEq` и `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Используйте `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`, когда доступны оба наблюдаемых значения. `null_pointer(type_name)` и `capability_violation(capability, type_name)` конструируют соответствующие диагностические сообщения. `Display` и `Debug` включают текст сообщения.

### `RevocationError` — сумма из 4 вариантов {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Реализует `Display`, `Debug`, `PartialEq` и `Eq`.

---

## Кольцо аудита возможностей {#capability-audit-ring}

Система CBGR фиксирует каждый переход состояния возможностей как `CapEvent` и записывает его в неблокирующее кольцо с одним производителем и несколькими потребителями (`cap_audit_ring.vr`). Наблюдатели — обработчики паники post-mortem, мониторы времени выполнения и UI отладчиков — читают недавние события через `recent(n)`.

### `CapEventKind` — тег из 6 вариантов {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // возможность отозвана (например, write→read)
    | Attenuate      // возможность сужена (сохранено подмножество)
    | RefIncr        // увеличение счётчика ссылок
    | RefDecr        // уменьшение счётчика ссылок
    | GenBump        // поле поколения увеличено (путь освобождения)
    | EpochAdvance   // увеличение эпохи для защиты от переполнения
    ;
```

### `CapEvent` — запись из 8 полей {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // присваивается кольцом при фиксации; 0 = не зафиксировано
    ptr_id:              UInt64,    // пользовательский адрес указателя CBGR как стабильный идентификатор
    generation_before:   UInt32,
    generation_after:    UInt32,    // равно generation_before, если событие не меняет поколение
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // равно capabilities_before, если событие не затрагивает возможности
    timestamp_ns:        UInt64,    // монотонные часы; 0, если не поддерживаются
};
```

Последнее поле — это **временная метка**, а не эпоха: кольцо фиксирует, когда произошёл переход, а эпоха в событие не входит.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | возвращает seq=0 |
| `event.bumped_generation() -> Bool` | true для Revoke + GenBump |


`bumped_generation()` **управляется видом события**, а не разницей значений: он возвращает `true` тогда и только тогда, когда `kind` равен `Revoke` или `GenBump`, независимо от того, различаются ли фактически значения поколения до и после. Такая семантика, основанная на намерении, соответствует контракту в doc-комментариях и зафиксирована в наборе аудита.

### API кольца {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // степень двойки для быстрого взятия по модулю

is_enabled() -> Bool
enable()                                         // идемпотентна
disable()
count() -> UInt64                                // последний зарезервированный порядковый номер с момента сброса
recent(n: Int) -> List<CapEvent>                 // ограничено min(n, заполненность кольца)

// Каждый писатель принимает только те поля, которые может изменить его вид события,
// и возвращает порядковый номер фиксации (0, если кольцо отключено).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // глобальное; ptr_id = 0

commit(event: CapEvent) -> UInt64                // общий хвост для писателей
```

`count()` возвращает последний зарезервированный порядковый номер. Писатель может всё ещё публиковать это событие в момент чтения счётчика. Отключение записи сохраняет счётчик и существующие записи.

`recent(n)` просматривает не более 256 слотов и возвращает события в порядке возрастания порядкового номера. Неположительный запрос возвращает пустой список. Читатель захватывает слот на время копирования его полезной нагрузки и пропускает занятый или перезаписанный слот. Каждое возвращённое событие представляет собой независимый снимок, поэтому последующие фиксации и тестовый сброс не затрагивают уже возвращённое содержимое.

В корне зонтичного модуля `core.mem` вспомогательные функции кольца без
префикса реэкспортируются как `commit_cap_event`, `recent_cap_events`,
`cap_event_count`, `enable_cap_audit`, `disable_cap_audit` и
`cap_audit_is_enabled`.

---

## Диагностика только для чтения {#read-only-diagnostics}

`core.mem.diagnostics` — поверхность интроспекции без мутирующих операций. Используется обработчиками паники post-mortem, мониторами времени выполнения и интеграциями отладчика.

### `MemHeaderView` — снимок заголовка аллокации {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // младшие 16 бит поля epoch_and_caps заголовка
    capabilities: UInt16,   // старшие 16 бит того же слова
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — запись трассировки стека {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // пусто, если символизация не удалась
    file:                Text,   // пусто, если карта исходников не найдена
    line:                Int,    // индексация с 1; 0 = неизвестно
    column:              Int,    // индексация с 1; 0 = неизвестно
    instruction_pointer: UInt64, // 0 — маркер «нет кадра»
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // несимволизированный кадр
}
```

### Функции {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Связывание на стороне производителя (запись снимков `MemHeaderView` из аллокатора при каждом `cbgr_alloc`, заполнение стека вызовов из отладочной информации VBC) принадлежит аллокатору CBGR и отладчику интерпретатора — они тестируются отдельно.

---

## Низкоуровневые операции с памятью {#raw-memory-operations}

Существуют два семейства, и они не взаимозаменяемы.

`core.intrinsics.memory` — принимает ссылки и понижается до одноимённого интринсика LLVM:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // безопасно при перекрытии
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — принимает **адреса**, имеет резервную реализацию для интерпретатора, написанную на Verum, и предназначено для кода, оперирующего сырым адресом, а не ссылкой:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // безопасно при перекрытии
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // с завершающим NUL
fn strcmp(a: Int, b: Int) -> Int
```

Оба семейства обходят CBGR. Используйте их только в реализациях аллокаторов, на границах FFI или там, где безопасность можно доказать иными средствами.

Когда 8-байтовые сырые операции со словами (`ptr_read`, `ptr_write`) обращаются к указателю, экспортированному из `List<Int>.as_ptr()` / `as_mut_ptr()` или буфера ячеек значений `Deque<Int>`, среда выполнения отслеживает экспортированный диапазон на Уровне 0 и Уровне 1 (сохраняя кодирование/декодирование ячеек значений Verum и отзывая проекции до освобождения буфера), не меняя обычную семантику машинных слов для сырой памяти `cbgr_alloc`, упакованных `List<Byte>` или внешних буферов.

`core.base.memory.zero(&mut first, count)` требует области `unsafe`. Вызывающая сторона предоставляет аллокацию с эксклюзивным правом записи, покрывающую `count` последовательных значений, и гарантирует, что нулевые байты образуют корректное представление каждого значения. Значение `count` должно быть неотрицательным, а суммарное количество байтов должно помещаться в `Int`. Операция перезаписывает предыдущие значения без запуска их деструкторов.

---

## Константы {#constants-3}

```verum
// Компоновка и флаги AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Битовые константы AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // период ресинхронизации кэша эпох

const SSO_CAPACITY:    Int = 23;              // core.text — встроенная ёмкость
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // т.е. 16 страниц ОС по 4 KiB
```

`PAGE_SIZE` здесь — это страница **аллокатора**, а не страница ОС; 4096-байтовая страница — это `core.sys.common.PAGE_SIZE` (типа `USize`).

---

## Ошибки {#errors}

Три типа ошибок объявлены по одному разу выше: `UseAfterFreeError` и `RevocationError` в разделе [Типы ошибок CBGR](#cbgr-error-types), `AllocError` в разделе [Протокол Allocator](#allocerror).

При нарушении CBGR среда выполнения:
1. Конструирует `UseAfterFreeError` с полным диагностическим контекстом.
2. Вызывает установленный обработчик паники (по умолчанию: аварийное завершение с трассировкой стека).

---

## Уровни исполнения CBGR {#cbgr-execution-tiers}

Собственный селектор `core.mem` — это `CbgrTier` с четырьмя вариантами, а не двумя, и типов или функций `ExecutionMode` или `current_mode()` не существует:

```verum
type CbgrTier is
    | Interpreter    // полная валидация
    | BaselineJit
    | OptimizingJit
    | Aot            // минимальная валидация
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Зонды времени выполнения находятся в `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true только в интерпретаторе VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = базовый JIT,
                               // 2 = оптимизирующий JIT, 3 = AOT
```

В режиме AOT оба являются константами времени компиляции. Уровень влияет на то, как порождается проверка CBGR, а не на то, выполняется ли она:

- **Интерпретатор**: программная проверка при каждом разыменовании через опкоды VBC `Deref` / `DerefMut` — безопасный по умолчанию путь, поскольку интерпретатор валидирует каждую ссылку независимо от её статического уровня CBGR.
- **AOT**: каждый уровень CBGR понижается в отдельную последовательность кода в LLVM IR. Ссылки Уровня 0 порождают шаблон load-compare-branch; ссылки Уровня 1, безопасность которых доказана анализом ускользания, устраняются до прямого чтения (0 нс); ссылки Уровня 2 `&unsafe T` компилируются в прямое чтение без проверки.

Промежуточного уровня JIT не существует; программа на Verum исполняется либо в интерпретаторе, либо как скомпилированный AOT нативный код. `CbgrTier.BaselineJit`, `CbgrTier.OptimizingJit`, а также значения `1` / `2` из `get_tier` являются зарезервированными именами, которые не выбираются и не возвращаются — трактуйте ненулевой уровень как «скомпилированный», а не как «JIT-скомпилированный».

---

## См. также {#cross-references}

- **[Язык → модель памяти](/ru/docs/language/memory-model)** — обзор на уровне пользователя.
- **[Язык → ссылки](/ru/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Язык → CBGR](/ru/docs/language/cbgr)** — концептуальная модель.
- **[Архитектура → внутреннее устройство CBGR](/ru/docs/architecture/cbgr-internals)** — структуры данных и алгоритмы.
- **[intrinsics](/ru/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/ru/docs/stdlib/sys)** — системные `os_alloc` / `os_free` уровня ОС под сегментным аллокатором.
