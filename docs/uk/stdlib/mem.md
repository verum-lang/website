---
sidebar_position: 4
title: mem
description: "CBGR (посилання з поколіннями та повноваженнями) — Heap, Shared, алокатор, низькорівневі операції."
status: partial
status_detail: "Компонування CBGR ThinRef/FatRef, маски повноважень, арени з поколіннями, вказівники небезпеки, вивільнення пам'яті за епохами та класи розмірів алокатора мають часткове (partial) покриття в інтерпретаторі та нативному виконанні в межах core-tests/mem/*."
locale: "uk"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/uk/docs/stdlib/mem"
---

# `core.mem` — Керування пам’яттю {#core-mem-memory-management}

`core.mem` — це шар керування пам’яттю **Кільця 1 (`platform`)**, який реалізує CBGR (посилання з поколіннями та повноваженнями — Capability-Based Generational References), трирівневе подання посилань (`ThinRef`, `FatRef`), ослаблення повноважень, вивільнення пам’яті за епохами та вказівниками небезпеки, арени з поколіннями та стек алокатора у стилі Mimalloc (`Segment`, 73 класи розмірів, локальний для потоку `LocalHeap`).

- **Шлях монтування:** `mount core.mem.{...};` (для кореневих реекспортів) або явні підмодулі, як-от `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` і `core.mem.arena`.
- **Коли використовувати `core.mem` замість `core.base`:** Прикладний код зазвичай виділяє пам’ять через `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` і типізовані посилання з [`core.base`](/uk/docs/stdlib/base) (у `core.prelude`). Звертайтеся до `core.mem` під час написання власних алокаторів, арен із обмеженою областю видимості, безблокувальних читачів із захистом небезпеки, логіки ослаблення повноважень або діагностики часу виконання.

## Вибір стратегії алокації {#choosing-an-allocation-strategy}

| Потреба | Тип / Модуль | Область дії та накладні витрати |
|---|---|---|
| Одиничне значення в купі | `Heap<T>` (`core.base` / прелюдія) | Єдиний власник, детерміноване знищення, відстеження CBGR |
| Спільне володіння між задачами | `Shared<T>` / `Weak<T>` (`core.base` / прелюдія) | Атомарний лічильник посилань + слабкі посилання для розриву циклів |
| Масові алокації запиту/кадру зі спільним звільненням | `GenerationalArena` (`core.mem.arena`) | Швидка буферна алокація + повне скидання арени через `reset()` |
| Безблокувальні паралельні читання з відкладеним звільненням | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Безпечне безблокувальне повернення пам’яті без глобальних блокувань |
| Послаблення прав читання/запису/делегування сирих вказівників | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Явні перевірки бітових масок повноважень |
| Власна slab-алокація / класи розмірів | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 класи розмірів у стилі Mimalloc для внутрішніх потреб середовища виконання |

## Швидкий старт {#quick-start}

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

## Статус модулів {#module-status}

Кожен вихідний модуль `core.mem` містить оголошення `@arch_module(..., lifecycle: Lifecycle.Definition)` поруч із покриттям тестами відповідності у `core-tests/mem/`. У таблиці нижче наведено оголошений життєвий цикл кожного підмодуля та поточне покриття відповідності під час виконання на Рівні 0 (`--interp`) і Рівні 1 (`--aot`).

| Вісь | Символи | Значення |
|---|---|---|
| **Рівень** | `--interp` ✓ / `--aot` ✓ | Обидва рівні перевіряють публічну поверхню модуля; `--interp` є обов’язковим, `--aot` відстежує нативний паритет. |
| **Покриття тестами** | повне / часткове / відсутнє | «Повне» вимагає наявності наборів unit-, property-, integration- і regression-тестів у `core-tests/<x>/<y>/`. |

### Помодульний статус `core.mem` {#core-mem-per-module-status}

Таблиця відображає життєвий цикл `@arch_module`, оголошений у кожному вихідному файлі, плюс стан тестового покриття в `core-tests/mem/`.

| Файл | Життєвий цикл | Рівень | Тести | Примітки |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/capability/` — біти повноважень, маски та закони ослаблення |
| `header.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/header/` — 32-байтове розміщення `AllocationHeader` і методи доступу до покоління та епохи |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/size_class/` — пошук класу розміру, вирівнювання та розмір заголовка сторінки |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/thin_ref/` — зворотні перетворення полів конструктора, `.message()` і `.eq()` покриті під інтерпретатором |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/fat_ref/` — 32-байтове розміщення широкого посилання та методи доступу до метаданих |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/hazard/` — реальні виклики `hazard_stats()`, `force_reclaim_all()` та `cleanup_thread_hazards()` проходять під інтерпретатором |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/epoch/` — поверхня читання й запису покрита; просування епохи використовує ту саму скалярну комірку й атомарні операції, що `current_epoch` і допоміжна функція скидання |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/allocator/` — статичні форми та реальний цикл `cbgr_alloc` через `Heap<T>` / `Shared<T>`; міжмежевий `realloc`, контекстний алокатор і повні AOT-перевірки залишаються частковими |
| `arena.vr` | Definition | частково | повне | `core-tests/mem/arena/` — константи, конструктори `ArenaConfig` (`default`, `fixed`, `custom`), корисне навантаження варіантів `ArenaError`, а також реальний життєвий цикл чанкового зростання, знімків/відновлення (`snapshot`/`restore`) і скидання (`reset`) |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/segment/` — чанки по 32 MiB у стилі Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/heap/` — локальний для потоку швидкий шлях, реальний `Heap.new`, варіанти `HeapError`, поля `HeapStats`, перетворення `From<SegmentError>` і ключі кодування вказівників на основі ентропії ОС (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/diagnostics/` — поверхня спостерігача лише для читання |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/cap_audit/` — події переходів повноважень |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/cap_audit_ring/` — неблокуюче кільце SPMC |
| `mem_raw.vr` (у `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | повне | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` і сирі примітиви читання/запису — див. `core-tests/intrinsics/` |
| `mod.vr` (корінь модуля) | Definition | `--interp` ✓ · `--aot` очікується | повне | `core-tests/mem/mod/` — типи кореня модуля (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), аксесори рівня виконання та парасолькові реекспорти (включно з `init_encoding_keys` і `encoding_keys_are_seeded`) через `mount core.mem.{Name}` |

Модулі переходять до `--interp` ✓ · `--aot` ✓, щойно набори unit-, property-, integration- і regression-тестів проходять на обох рівнях.

### Межі покриття {#coverage-boundaries}

Сфокусована контрольна перевірка ітератора дає узгоджені результати в інтерпретаторі та нативному коді:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Це не доводить працездатність кожного адаптера ітератора чи шляху конструктора.
Рівні посилань, `Heap<T>`, арени та поверхні епох мають набори тестів відповідності
для інтерпретатора; нативне покриття має бути встановлено для конкретного API,
що використовується. Точний обсяг див. у наборі тестів відповідності кожного модуля в `core-tests/mem/`.

## Поверхня API за файлами {#file-by-file-api-surface}

| Файл | Що в ньому |
|---|---|
| `allocator.vr` | протокол `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32-байтові метадані CBGR), псевдонім `MemValidationError` / `ValidationError`, біти `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 байтів), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 байти) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — відстеження епох і зворотні виклики інвалідації |
| `capability.vr` | `MemCapability` + біти `CAP_*`, допоміжні функції перевірки належності / ослаблення / делегування / відкликання / валідації, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — байтова арена зі зміщенням покажчика, чанковим зростанням із закріпленням і масовою інвалідацією покоління за O(1) |
| `segment.vr` | `Segment` — віртуальні регіони по 32 MiB у стилі mimalloc |
| `size_class.vr` | таблиця 73 класів розмірів (у стилі Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — локальна для потоку алокація; `init_encoding_keys` / `encoding_keys_are_seeded` для ключів кодування вказівників списку вільних блоків |
| `diagnostics.vr` | поверхня спостерігача `MemHeaderView` лише для читання; `live_allocations` |
| `cap_audit.vr` | тип події переходу повноважень `CapEvent` |
| `cap_audit_ring.vr` | неблокуючий кільцевий буфер SPMC для `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (у `core.intrinsics.runtime`, не `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — усі приймають адреси |

---

## Посилання — три рівні {#references-three-tiers}

### `ThinRef<T>` — 16 байтів {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // біти 0-15: прапорці повноважень; біти 16-31: епоха
};
```

Використовується для `&T`, коли `T: Sized`. Поля `generation` та `epoch_and_caps`
фіксуються під час створення посилання; перевірка CBGR звіряє їх із
`AllocationHeader` алокації під час валідації. Нативна валідація перевіряє
належність до живих алокацій під блокуванням кошика реєстру алокацій до читання
ненульового покоління, епохи та перетину знімка повноважень із поточними
повноваженнями, що запобігає збоям навіть після повернення сторінки ОС
алокатором. Перевірене розіменування через `ThinRef<T>.try_deref(&self)` або
`deref_thin` повертає обмежений областю видимості афінний захисник
`ThinRefGuard<T>`, який утримує опублікований слот небезпеки протягом усіх
читань до моменту звільнення.

Посилання пакує **повноваження в молодші біти, епоху в старші**: `pack_epoch_caps`
(`capability.vr`) обчислюється як `((epoch as UInt32) << 16) | (caps as UInt32)`. Зчитуйте
їх через `unpack_epoch` / `unpack_caps` або через аксесори `.epoch()` /
`.capabilities()` на посиланні, а не ручним зсувом.

### `FatRef<T>` — 32 байти {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // стерто до Byte; тип елемента залишається в `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // біти 0-15: повноваження; біти 16-31: епоха
    metadata: Int,            // довжина зрізу, вказівник на vtable dyn-протоколу тощо
    offset_from_base: UInt32, // ненульове для внутрішніх посилань
    reserved: UInt32,         // формат зберігання зрізу
};
```

Знімок зрізу зберігає кількість елементів і байтове зміщення від початкової алокації. Його формат зберігання фіксує, на якій відстані в пам’яті розташовані елементи. Нуль позначає восьмибайтові слоти значень, 1, 2, 4 та 8 позначають упаковані цілі числа, а `0x84` і `0x88` позначають упаковані числа з рухомою комою. Метадані об’єкта протоколу містять вказівник на його vtable. Операції зі зрізами приймають `FatRef<[T]>`.

Для живої CBGR-алокації небезпечний конструктор `fat_ref_from_heap` зчитує покоління, епоху та поточні права із заголовка алокації. Передайте кількість ініціалізованих елементів, запитувані права та фактичний формат зберігання. `slice_view` і `split_at` зберігають цю ідентичність і обчислюють зміщення в байтах, зокрема для вкладених зрізів.

Під час доступу до елемента передавайте вихідне типізоване сховище. `read_element` копіює значення, тип якого реалізує `Copy`. Два відвідувачі отримують одноелементний зріз: розділений для `with_element` і ексклюзивний для `with_element_mut`. У цьому прикладі запис досягає індексу 3 вихідного сховища.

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

Відкликання також позичає вихідне сховище. За наявності права відкликання `snapshot.revoke(backing)` інвалідує кожну копію та підзріз цього покоління. Повторне відкликання повертає помилку.

Фізичний носій має показане вище розміщення в пам’яті. Запит байткоду на кшталт `FatRef<[Int]>.size` потребує свідчень цільового розміщення для цього C-подання. Образ без таких свідчень повідомляє `unresolved declared type layout`.

### `AllocationHeader` — 32 байти, вирівняні по кеш-лінії {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // зміщення  0 — байти корисного навантаження без заголовка
    alignment:      UInt16,   // зміщення  4 — запитане вирівнювання (перевірено <= 4096)
    base_offset:    UInt16,   // зміщення  6 — адреса заголовка - база malloc
    generation:     UInt32,   // зміщення  8 — атомарне; збільшується при звільненні (HOT)
    epoch_and_caps: UInt32,   // зміщення 12 — атомарне; епоха в молодших бітах, повноваження в старших
    type_id:        UInt32,   // зміщення 16
    flags:          UInt32,   // зміщення 20
    ref_count:      UInt32,   // зміщення 24 — атомарне; алокація починається з 1
    total:          UInt32,   // зміщення 28 — початковий відступ + заголовок + корисне навантаження
};
```

Рівно 32 байти, вирівнювання 32 байти, а порядок полів І Є порядком байтів —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) та `_CAPABILITIES_OFFSET` (14) індексують
безпосередньо в `epoch_and_caps` заголовка на цільовій платформі little-endian.
Це подання заголовка алокації відрізняється від знімка посилання.
Зчитуйте поля заголовка через `load_epoch()` і `load_capabilities()`;
допоміжні функції пакування/розпакування посилань стосуються лише знімків `ThinRef` і `FatRef`.

Розміщується перед кожною алокацією, що відстежується CBGR. Заголовок міститься в
тій самій кеш-лінії, що й об’єкт (або поруч із ним), тому перевірка CBGR
зазвичай є гарячим влучанням у кеш L1.

### Валідація посилань {#reference-validation}

Безпечний доступ вимагає, щоб метадані алокації залишалися живими протягом усієї валідації
та подальшого звернення до пам’яті. Для живої алокації перевірка порівнює
ненульове покоління та епоху посилання із заголовком алокації, а потім
обчислює перетин повноважень посилання з поточними повноваженнями власника.
Читання вимагає права `Read`; зміна також вимагає права `Write`. Відкликане повноваження
не можна відновити створенням посилання на поле зі старішого знімка.

У нативному AOT рівня 1 валідація CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) та
відкликання (`verum_cbgr_invalidate`) перевіряють належність до живих
алокацій під блокуванням кошика реєстру алокацій до читання полів покоління,
епохи або повноважень. Перевірка належності під блокуванням запобігає збоям на
невідображених або звільнених алокаціях (включно з великими сторінками,
повернутими ОС) та усуває гонитви TOCTOU при паралельному виведенні з обігу
без маскування сигналів і без неперевірених читань заголовка після валідації.
Інтерпретатор так само перевіряє свій реєстр алокацій перед читанням
заголовків міст-алокацій.

Проєкт середовища виконання націлений на перевірку CBGR швидше за 15 нс. Це бюджет
продуктивності, а не гарантія для кожного бекенду чи доведення безпеки пам’яті.

---

## `Heap<T>` — унікальне володіння алокацією {#heap-unique-owned-allocation}

`Heap<T>` і `Shared<T>` оголошено в `core.base.memory`, а не в
`core.mem` — підключайте їх із `core.base` (`mount core.base.{Heap, Shared};`).
Вони задокументовані тут, оскільки їхнє розміщення в пам’яті є трійкою CBGR
(`ptr`, `generation`, `epoch`), і кожна операція над ними проходить через
алокатор `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // панікує при нестачі пам’яті (OOM)
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Володіння {#ownership}

`Heap<T>` має афінного власника. Передавання аргументу за значенням переносить цього власника.
Позичення через `&Heap<T>` або `&mut Heap<T>` залишає володіння за стороною виклику.
Виведене зв’язування, наприклад `let item = Heap.new(value)`, несе той самий
контракт володіння, що й явно типізоване зв’язування.

`into_raw` передає алокацію стороні виклику. Щоб повернути її під керування, передайте той
самий вказівник рівно один раз до `Heap.from_raw` з його початковим типом елемента.

`Heap` може володіти функцією або замиканням. Збережена сигнатура містить
типи параметрів і повернення, необхідні контексти та ознаку того, чи може функція
призупинятися. Операція, яка очікує іншу сигнатуру, зазнає невдачі ще до того, як
збережений зворотний виклик буде звільнено. Замикання утримує захоплені значення живими, доки
їх не звільнить останній власник.

`List<Heap<T>>` володіє кожною вставленою до нього алокацією. Передавання іменованого
значення в купі до `push` переносить відповідальність за звільнення цієї алокації,
зокрема коли функція, що додає елемент, завершується до прочитання списку.

### Інтроспекція {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // протікає; повертає змінне посилання зі статичним часом життя
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // епоха заголовка, а не посилання
```

### Реалізації протоколів {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (якщо `T: Clone`),
`Debug`, `Display` (обидва, якщо `T` їх має), `Eq`, `Ord`, `Hash`,
`Default` (якщо `T: Default`).

Оголошена реалізація `Heap<T>.clone()` виділяє нову алокацію `Heap`,
що містить результат `T.clone()`. Нова алокація не робить
цей результат рекурсивно незалежним: вкладені посилання та дескриптори `Shared`
зберігають спільне використання, визначене їхніми власними контрактами клонування.
Див. [глибина копіювання](/uk/docs/language/memory-model#copy-depth); самої лише межі `T: Clone`
недостатньо для гарантії глибоко ізольованого знімка або підтримки на кожному бекенді.

Інтерпретатор відхиляє явний виклик `Heap.clone()` на своїй нативній
CBGR-алокації з діагностикою розміщення носія; нативні CBGR-алокації
не підтримують `Heap.clone()` в інтерпретаторі.
[Перевірки носія в інтерпретаторі](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — з атомарним підрахунком посилань {#shared-atomically-ref-counted}

Кожен успішний виклик `Shared.new(value)` створює окрему алокацію.
Клонування дескриптора додає сильного власника тієї самої алокації. Якщо `s` спочатку є
єдиним власником, `s.ptr_eq(&copy)` повертає `true` для `let copy = s.clone();`.
Лічильник сильних посилань зростає з одиниці до двох і повертається до одиниці, коли `copy` виходить з області видимості.

Модуль, який оголошує власний `Shared<T>`, може імпортувати стандартний тип за допомогою
`mount core.base.memory.Shared as SharedAllocation;`. У такому модулі
`SharedAllocation.new(37)` викликає стандартний конструктор, а `Shared.new(36)`
викликає локально оголошений конструктор.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // збільшує лічильник посилань
s.downgrade() -> Weak<T>            // не збільшує лічильник сильних посилань
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; НІЧОГО не каже про weak
s.get_mut() -> Maybe<&mut T>        // Some, коли strong == 1 І weak == 0
s.make_unique() -> &mut T           // копіювання при записі; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok, коли унікальний
s.ptr_eq(&other) -> Bool            // та сама алокація, не те саме значення
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Ці дві умови відрізняються: після одного виклику `downgrade()`
`is_unique()` залишається `true` (лічильник сильних посилань усе ще дорівнює 1),
тоді як `get_mut()` повертає `Maybe.None`, оскільки існує слабкий спостерігач.

`Weak<T>` несе ту саму трійку та не утримує значення живим:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some, доки ціль жива
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Копіювання слабкого дескриптора збільшує `weak_count()` на одиницю. Звільнення цієї копії
прибирає одного спостерігача. Алокація залишається доступною для інших спостерігачів
після знищення останнього сильного власника, і тоді `upgrade()` повертає `Maybe.None`.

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

У цій сигнатурі принциповими є дві речі:

* протокол приймає **`size` і `align` окремо**, а не `Layout` —
  `Layout` є допоміжним типом для коду контейнерів, а не частиною цього
  протоколу;
* `alloc` повертає **трійку** `(ptr, generation, epoch)`, а не
  голий вказівник. Це компоненти вказівника, покоління та епохи,
  потрібні для побудови валідованого `ThinRef` безпосередньо з відповіді
  алокатора замість того, щоб повторно зчитувати заголовок.

`GlobalAllocator` є реалізацією за замовчуванням; він переадресовує виклики до
`cbgr_alloc` і споріднених функцій нижче.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // байти
    public align_: Int,   // байти (степінь двійки)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // панікує при некоректному вході
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // може завершитися помилкою
    fn from_size(size: Int) -> Layout                       // природне вирівнювання
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // розміщення [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // послідовне розміщення
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` панікує при некоректному вирівнюванні (недодатне або
не є степенем двійки) чи від’ємному розмірі — використовуйте `try_from_size_align` на будь-якій
межі довіри (FFI, десеріалізований ввід).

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

e.message() -> Text          // людиночитне повідомлення
```

Реалізує `Display` (маршрутизується через `.message()`), `Debug` та `Eq`
(поваріантно; варіанти з корисним навантаженням порівнюють корисне навантаження).

### Алокатор за замовчуванням — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Низькорівневе звільнення та зміна розміру вимагають області `unsafe`. Сторона виклику
ексклюзивно володіє живим блоком, передає його початковий розмір при зміні розміру та припиняє всі
використання старої адреси в разі успіху. Невдала зміна розміру залишає початкову
алокацію доступною. `cbgr_dealloc` зчитує розмір із заголовка алокації.

### Алокатор у межах контексту {#context-scoped-allocator}

Функція оголошує `using [AllocationContext]`, щоб використовувати алокатор сторони виклику. Прив’яжіть екземпляр через `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Вкладена область видимості може надати власний екземпляр. Вихід із цієї області відновлює зовнішнього постачальника.

`alloc`, `alloc_zeroed` і `realloc` повертають доступний для запису сирий вказівник, покоління алокації та епоху. Повертайте вказівник тому самому алокатору. Для `MemStackAllocator` виклик `reset()` робить зарезервовані байти придатними для повторного використання, а `shutdown()` звільняє базовий блок пам’яті. Спершу завершіть використання всіх активних вказівників. Арена має одного власника. Її знищення звільняє базовий блок пам’яті.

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

Сирі записи фіксованої ширини (`store_byte`, `store_i32`, `store_i64` і сире `*ptr = value`) нативно відстежують локальні дозволи запису слота як у Рівні 1 AOT, так і в Рівні 0, відхиляючи запис через вказівники, отримані із запозичень лише для читання, та зберігаючи дозволи запису утримуваних алокацій через `retain_copy`.

### Статистика слябової купи {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` створює явну купу (поряд із
`TieredAllocator`, `SimpleAllocator` та `MemStackAllocator`). Її знімок
`stats() -> AllocStats` підраховує успішні алокації, деалокації, прямі великі відображення, сукупно запитані байти та поточно відображені сляб-сторінки. Загальнопроцесна функція `mapped_slab_pages()` підраховує відображення слябів у всіх цих купах. Порожня сторінка може залишатися відображеною для повторного використання. Викличте `release_empty_pages()` на власнику, щоб зібрати повернені слоти та зняти відображення порожніх сторінок. Успішний результат повертає кількість звільнених сторінок.

Для живого блоку, отриманого безпосередньо з `cbgr_alloc` або `cbgr_realloc`, небезпечна функція `get_header_from_ptr` зчитує його вбудований заголовок CBGR.

---

## Вирівнювання {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Функції `is_aligned(value, align)` немає — перевіряйте це як
`align_down(value, align) == value`. Предикати на рівні вказівників містяться в
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Вказівники небезпеки (Hazard pointers) {#hazard-pointers}

Читач викликає `acquire_hazard(ptr)`, повторно перевіряє спільне джерело, що надало вказівник, і утримує повернутий `HazardGuard` живим протягом усього доступу. Кожен потік може утримувати до восьми захисників (`HazardGuard`). Знищення захисника звільняє його слот для негайного повторного використання в будь-якому порядку. Поглинаючий метод `guard.release()` явно припиняє захист, а `guard.release_in_place()` ідемпотентно очищає публікацію (використовується деструкторами обгорток на кшталт `ThinRefGuard<T>`).

Потік-власник прибирає алокацію зі спільної публікації перед тим, як викликати `unsafe { retire_hazard(ptr, size); }` рівно один раз. Передайте блок, отриманий від `core.mem.allocator.cbgr_alloc` або низькорівневого інтринсика `core.intrinsics.runtime.cbgr.cbgr_allocate`, і його початковий додатний розмір. Сканування звільняє базове сховище CBGR після того, як буде знищено останнього захисника, що оберігає цю адресу. `force_reclaim_all()` сканує очікуючі виведення з обігу з усіх потоків. `cleanup_thread_hazards()` звільняє реєстрацію поточного потоку. Захисники, що залишаються живими, продовжують оберігати свої алокації.

Перевірене розіменування через `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` або `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` повертає обмежений областю видимості афінний захисник `ThinRefGuard<T>` (який реалізує `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` та `Drop`). Після відхилення нульових вказівників і відсутнього права читання `try_deref` публікує вказівник небезпеки з упорядкуванням `SeqCst` перед повною валідацією покоління та епохи на всіх рівнях виконання включно з AOT (без обходу лише перевіркою на null) і зберігає опублікований слот небезпеки всередині `ThinRefGuard<T>` протягом усіх читань до видалення захисника. Запозичення, отримані через `*guard` або `guard.as_ref()`, статично прив’язані до області видимості захисника (`E312` відхиляє запозичення, що виходять за її межі). `Heap<T>.drop` і `cbgr_dealloc` координують виведення з обігу через `core.mem.hazard`: покоління відкликається негайно, тоді як знищення корисного навантаження та фізичне звільнення відкладаються до звільнення всіх активних захисників небезпеки й детерміновано виконуються під час видалення останнього захисника.

### Домен небезпеки, захисник і API виведення з обігу CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` і `force_reclaim_all` реекспортуються на рівні `core.mem`. Імпортуйте `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` і константи налаштування безпосередньо з `core.mem.hazard`.

```verum
// Загальнопроцесний дескриптор домену небезпеки (імпортуйте з core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; повертає попередню епоху
    public fn current_epoch(&self) -> Int;   // читання Acquire
}

// Швидка перевірка: true, щойно будь-який потік опублікував вказівник небезпеки
public fn hazard_domain_active() -> Bool;

// Афінний захисник публікації одного слота
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // ідемпотентно; запускає вивільнення за наявності очікуючих виведень
}

// Захоплення, виведення з обігу, вивільнення та завершення потоку
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Функція | Поведінка |
|---|---|
| `retire_hazard(ptr, size)` | Інвалідує покоління CBGR і додає `ptr` (отриманий від `cbgr_alloc` або `core.intrinsics.runtime.cbgr.cbgr_allocate`) у чергу для відкладеного `cbgr_deallocate`; запускає `force_reclaim_all()`, щойно досягнуто `RETIRED_THRESHOLD`. Панікує, якщо `ptr` нульовий або `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Використовується у `cbgr_dealloc`. Переходить швидким шляхом безпосередньо до `cbgr_deallocate`, коли домен небезпеки не активний; інакше відкликає покоління (`SeqCst`) та звільняє негайно, якщо немає захисту, або ставить у чергу, якщо будь-який живий `HazardGuard` утримує `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Використовується в `Heap<T>.drop`. Спочатку відкликає покоління (`SeqCst`), потім виконує `drop_fn(ptr)` та `cbgr_deallocate` негайно за відсутності захисту, або відкладає і знищення корисного навантаження, і звільнення пам’яті до моменту видалення останнього захисника. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Атомарно просуває або зчитує лічильник епохи домену небезпеки (`AcqRel` / `Acquire`). |

### Спостережуваність — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // різні ненульові захищені адреси в усіх потоках
    retired_count:   Int,    // очікуючі виведення з обігу в усіх потоках
    thread_count:    Int,    // зареєстровані потоки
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

### Константи {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // кількість слотів на потік
const RETIRED_THRESHOLD:          Int = 64;     // амортизує вартість сканування
const MAX_THREADS:                Int = 256;    // глобальне обмеження
```

---

## Менеджер епох {#epoch-manager}

Один глобальний менеджер, доступний через статичну змінну `GLOBAL_EPOCH`, а не
через конструктор `global()`:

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

// Обгортки рівня модуля над тією самою статичною змінною — надавайте перевагу їм.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Глобальні лічильники епохи та переповнення (wraparound) зчитуються з того самого менеджера, який фіксує зміни поколінь. Просування оновлює лічильники перед викликом зареєстрованих зворотних викликів. Менеджер робить знімок списку зворотних викликів під блокуванням і звільняє блокування перед їх викликом. Видалення зворотного виклику запобігає його потраплянню до наступних знімків.

`MemHeaderView.from_header(&header)` фіксує прапорці алокації в момент створення знімка. Виклик `flags()` на цьому знімку повертає зафіксоване значення навіть після пізніших змін заголовка.

Зіставлення епох є окремою частиною валідації знімка. Міст-алокатор
інтерпретатора та нативний алокатор CBGR використовують обмежений емітент поколінь:
алокація відхиляє вичерпання замість переповнення по колу, а виведення алокації з обігу
скидає її покоління в нуль. Явний запит покоління використовує той самий
емітент і спричиняє помилку часу виконання при вичерпанні; він не відкликає наявні
алокації. Ці правила не роблять звільнені метадані безпечними для доступу.

Для менеджера епох стандартної бібліотеки:

* лічильник має тип **`UInt64`**, але лише його молодші 16 бітів потрапляють у
  посилання — це половина `EPOCH_MAX: UInt16 = 0xFFFF` поля
  `epoch_and_caps`;
* він просувається тоді, коли щось викликає `increment_epoch()`, а не за таймером.
  `DEFAULT_SYNC_INTERVAL = 1000` — це кількість **перевірок** між
  перезавантаженнями в локальному для потоку `EpochCache`, а не мілісекунд.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Детерміновані тестові засоби керування епохами
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Повноваження {#capabilities}

`core.mem.capability` (повністю реекспортується на рівні `core.mem`) визначає монотонну решітку повноважень у молодших 16 бітах кожного `ThinRef` і `FatRef`. Повноваження можна лише ослаблювати (звужувати) — після видалення право не можна відновити без створення нового посилання від власника з вищими привілеями.

```verum
// Сирі бітові прапорці, по одному на кожне повноваження.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // біти 8..15 не призначені

// Іменовані комбінації, визначені через наведені вище біти.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Типобезпечна обгортка над вісьмома бітами повноважень пам’яті.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Допоміжні функції повноважень (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Усі наведені нижче допоміжні функції реекспортуються з `core.mem`:

| Категорія | Функція | Семантика |
|---|---|---|
| **Належність** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true`, коли `(flags & cap) != 0`. |
| **Належність** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true`, коли кожен біт із `required` присутній у `flags`. |
| **Ослаблення** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Зберігає лише біти у `flags & mask` (монотонне звуження). |
| **Ослаблення** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Скидає вказані біти (`flags & !to_remove`). |
| **Предикати** | `can_delegate(flags: UInt16) -> Bool` | Перевіряє `CAP_DELEGATE`. |
| **Предикати** | `can_revoke(flags: UInt16) -> Bool` | Перевіряє `CAP_REVOKE`. |
| **Предикати** | `is_borrowed(flags: UInt16) -> Bool` | Перевіряє `CAP_BORROWED`. |
| **Предикати** | `can_mutate(flags: UInt16) -> Bool` | Вимагає **і** `CAP_MUTABLE`, **і** `CAP_WRITE`. |
| **Предикати** | `can_execute(flags: UInt16) -> Bool` | Перевіряє `CAP_EXECUTE`. |
| **Делегування** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Повертає `Maybe.Some(requested)` тоді й лише тоді, коли `can_delegate(parent_caps)` і `has_all_capabilities(parent_caps, requested)`; інакше `Maybe.None`. |
| **Відкликання** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Повертає `Maybe.Some(caps & !to_revoke)` тоді й лише тоді, коли `can_revoke(caps)`; інакше `Maybe.None`. |
| **Пресети** | `owned_capabilities() -> UInt16` | Повертає `CAP_OWNED`. |
| **Пресети** | `shared_borrow_capabilities() -> UInt16` | Повертає `CAP_BORROW_SHARED`. |
| **Пресети** | `mutable_borrow_capabilities() -> UInt16` | Повертає `CAP_BORROW_MUT`. |
| **Валідація** | `validate_read(flags: UInt16) -> Bool` | Вимагає `CAP_READ`. |
| **Валідація** | `validate_write(flags: UInt16) -> Bool` | Вимагає і `CAP_WRITE`, і `CAP_MUTABLE`. |
| **Валідація** | `validate_execute(flags: UInt16) -> Bool` | Вимагає `CAP_EXECUTE`. |
| **Пакування** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Пакує епоху в біти 16..31 та повноваження в біти 0..15. |
| **Пакування** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Витягує старшу 16-бітну епоху зі слова посилання. |
| **Пакування** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Витягує молодші 16-бітні повноваження зі слова посилання. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // немає CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Вбудовано в **молодші** 16 бітів поля `epoch_and_caps`
посилань — `unpack_caps` дорівнює `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` компілюється в посилання лише зі встановленим `CAP_READ`;
спроби викликати метод запису наштовхуються на перевірку часу компіляції проти
необхідного для методу набору повноважень.

---

## `GenerationalArena` {#generationalarena}

**Арена зі зміщенням покажчика (bump arena) над байтами**, а не slotmap: вона не є узагальненою, повертає
сирі адреси (`Int`) замість типізованих дескрипторів, і в ній немає `ArenaHandle`,
`insert`, `get` чи `remove`. Нічого не звільняється окремо — `reset()`
звільняє всі виведені з обігу чанки, повторно використовує активний буфер і збільшує
один спільний лічильник покоління, щоб одночасно інвалідувати всі активні посилання
в арену.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // адреса; 0 у разі невдачі
a.alloc_aligned(size: Int, alignment: Int) -> Int // без автозростання на цьому шляху
a.reset()                     // звільняє старі чанки, повторно використовує активний буфер, збільшує покоління
a.destroy()                   // звільняє всі чанки та позначає арену знищеною

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Збереження та відкат позиції зміщення між чанками в межах одного покоління.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false, якщо знімок застарілий або викликано reset()
```

### Чанкове зростання із закріпленням {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` створює арену фіксованого розміру через
`ArenaConfig.fixed(capacity)`. Якщо арену створено з розширюваною конфігурацією
`ArenaConfig` (наприклад, `ArenaConfig.default()` або
`ArenaConfig.custom(initial, max, growth)`), метод `alloc(size)` застосовує
**чанкове зростання із закріпленням** (chunked pinning growth): коли активний чанк
не може задовольнити запит, арена виділяє новий обнулений чанк і закріплює попередній
чанк на місці замість переміщення або звільнення попередньої пам’яті. Тому наявні сирі
вказівники та внутрішні дескриптори `ArenaRegion` залишаються дійсними за своїми
точними адресами до відкату через `restore()`, інвалідації через `reset()` або
звільнення через `destroy()`.

- `alloc(size)` зростає до `config.max_capacity` сумарно по всіх живих чанках;
  значення `max_capacity == 0` у `ArenaConfig.custom` вмикає **необмежене
  зростання** (обмежене лише виділенням пам’яті ОС та межами цілих чисел).
- `alloc_aligned(size, alignment)` **не** запускає автозростання — метод повертає `0`,
  якщо вирівняна алокація перевищує ємність активного чанка (або коли `alignment`
  недодатне чи не є степенем двійки). Задавайте початкову ємність заздалегідь, якщо
  алокації потребують вирівнювання більшого за `ARENA_ALIGNMENT`.
- `used()` і `capacity()` повідомляють сумарні показники по **всіх живих чанках**
  (активному та всіх виведених з обігу закріплених чанках).
- `remaining()` повідомляє залишок байтів **активного чанка** до зростання
  (`active_capacity - active_used`).
- `contains_ptr(ptr)` перевіряє належність адреси як в активному чанку, так і в
  усіх виведених з обігу закріплених чанках (лише перевірка адреси; покоління не
  валідується).

### Знімки, скидання та знищення {#snapshots-reset-and-teardown}

`snapshot()` фіксує позицію арени між чанками (сумарну кількість використаних байтів,
індекс активного чанка, зміщення в активному чанку, лічильник алокацій, покоління та
ревізію відкату). `restore(snap)` виконує відкат через межі чанків, якщо арена зросла
після створення знімка: метод звільняє активний чанк і всі новіші виведені з обігу
чанки, робить чанк знімка знову активним і повертає його покажчик зміщення та
`alloc_count` назад. `restore` повертає `false`, якщо знімок застарілий (інша арена,
проміжний виклик `reset()` або `destroy()`, або знімок із відкинутої гілки відкату).

`restore` виконує відкат **без** збільшення покоління, тому сирі посилання у відкочений
діапазон стають недійсними за адресою (а звільнені чанки знімаються з відображення),
не викликаючи помилки перевірки покоління CBGR; внутрішні дескриптори `ArenaRegion`
також фіксують ревізії відкату, тому відкинуті алокації ніколи не відновлюються.
Саме `reset()` просуває покоління, щоб CBGR виявляв застарілі посилання: він звільняє
всі виведені з обігу чанки, обнуляє облік старих чанків, скидає покажчик зміщення та
`alloc_count` активного буфера до `0`, залишаючи активний буфер відображеним для
повторного використання, а також збільшує `generation` і `reset_count`.

`GenerationalArena` не має реалізації `Drop`: викликайте `destroy()` явно, щоб
звільнити як виведені з обігу чанки, так і активний буфер та позначити арену як
знищену (`is_destroyed() == true`).

`GenerationalArena` **не** реалізує `Allocator` — щоб встановити
алокатор зі зміщенням покажчика для області видимості, використовуйте `MemStackAllocator` (див.
[алокатор у межах контексту](#context-scoped-allocator)).

Арени є ідіоматичним вибором для:
- дерев AST (час життя парсера)
- об’єктів ігрового рушія (у межах кадру)
- даних у межах запиту (завдання вебсервера)

### Конфігурація — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // байти
    max_capacity:     Int,    // байти; 0 = необмежене зростання
    growth_factor:    Int,    // відсотки; 200 = подвоєння при зростанні
};
```

| Конструктор | Початкова / макс. / зростання |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (без зростання) |
| `ArenaConfig.custom(initial, max, growth)` | явні байти; `max == 0` дозволяє необмежене зростання |

### Помилки — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // людиночитний форматувальник
```

Реалізує `Display` (маршрутизується через `.message()`), `Debug` (відображає
варіант і фігурні дужки з корисним навантаженням), `PartialEq` та `Eq`.

### Константи {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = подвоєння
const ARENA_ALIGNMENT:        Int = 8;            // 64-бітове слово
const ARENA_GEN_INITIAL:      Int = 1;            // відповідає CBGR GEN_INITIAL
```

---

## Сегментний алокатор (внутрішній) {#segment-allocator-internal}

```verum
// Константи розбиття
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Байти стану зрізу (slice)
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Види сегментів
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // псевдонім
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
fn get_segment_stats() -> SegmentStats;   // поряд із по-зрізовим SliceInfo
```

Алокації групуються у `BIN_COUNT` (73) класів розмірів з інтервалами ~12.5%
(`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, а також допоміжні функції
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` у `size_class.vr`). Малі об’єкти надходять із локальних для потоку
сегментів через `segment_alloc`; середні / великі алокації обліковуються
окремо.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Життєвий цикл
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Ключі кодування вказівників списку вільних блоків (реекспортуються з `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Алокація (Рівень 0: через CBGR `cbgr_alloc`, а не напряму)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Спостережуваність
get_heap_stats() -> HeapStats
```

`heap_alloc` повертає `(ptr, generation, epoch)`. Для слябової алокації покоління дорівнює базовому поколінню сторінки плюс лічильник її слота. Окрема величезна (huge) алокація бере обидва значення із заголовка сегмента. Передайте збережені покоління та епоху до `heap_free_validated`. Кожна операція з купою позичає купу поточного потоку на час виклику. Сторона виклику, яка отримує змінне посилання через `get_heap`, повинна звільнити його перед наступною операцією з купою або завершенням роботи. Перша алокація отримує ідентифікатор поточного потоку від ОС. Недоступний ідентифікатор породжує `ThreadIdUnavailable`. Читання статистики залишає неініціалізовану купу недоторканою.

`init_encoding_keys()` засіває ключ кодування вказівників купи процесу (`ENCODE_KEY`) із джерела ентропії ОС через `core.sys.common.random_bytes`, виконуючи обмежену 2 спробами повторну перевірку ненульового ключа й встановлюючи його атомарним порівнянням з обміном (`AcqRel`/`Acquire`). Виклик є ідемпотентним, і кожна ініціалізована слябова сторінка володіє обраним ключем, тому повторне звернення до джерела ентропії не може порушити наявні зв'язки списку вільних блоків. `encoding_keys_are_seeded() -> Bool` — 1-бітний предикат стану, що повідомляє, чи було засіяно ключ кодування вказівників купи процесу, не розкриваючи жодного біта ключа. Обидві функції реекспортуються з `core.mem`.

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

HeapStats.new() -> HeapStats   // кожне поле нуль — початковий ініціалізатор
```

### Помилки — `HeapError` {#errors-heaperror}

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
| `e.message() -> Text` | людиночитне повідомлення |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | реалізація `From` |

Реалізує `Display` (маршрутизується через `.message()`), `Debug` та `Eq`
(поваріантно; варіанти з корисним навантаженням порівнюють корисне навантаження).

### Константи {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (швидкий шлях без блокувань)
const PAGE_HEADER_SIZE:          Int    = 128;   // оголошено в size_class.vr,
                                                 // де його використовує blocks_per_page

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Кожен потік володіє власною купою. Звільнення з іншого потоку додає повернений блок до атомарного списку його сторінки-власника.

Кожна слябова сторінка резервує 128 байтів (`PAGE_HEADER_SIZE`) для свого
`HeapPageHeader`. За її неперервним сховищем блоків іде по одному байту покоління на блок. `blocks_per_page(bin)` враховує обидві області. Сторінка розміром 64 KiB вміщує 7 267 восьмибайтових блоків.

`PageQueue.peek()` повертає відображену адресу передньої сторінки. Небезпечні методи `push_front`, `push_back` і `remove` вимагають ексклюзивно належної черги. Прив’язана сторінка має залишатися відображеною за тією самою адресою до видалення. Видалення сторінки, що належить іншій черзі, повертає `false` та зберігає обидві черги.

---

## Типи помилок CBGR {#cbgr-error-types}

Поверхня валідації посилань повертає два типи помилок: тип-запис `UseAfterFreeError` і суму з 4 варіантів `RevocationError`.

### `UseAfterFreeError` — тип-запис {#useafterfreeerror-record-type}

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

`expected_snapshot()` повертає покоління та епоху, збережені в посиланні.
`actual_snapshot()` повертає `Maybe.Some((generation, epoch))`, коли перевірка
зафіксувала обидва значення. Нульове посилання, відмова в повноваженнях, невідповідність власника
або перевірка алокації, що повернула лише булеве значення, несуть `Maybe.None`.
`type_name()` ідентифікує тип значення. `message()` описує причину відмови.
Реалізує `Display`, `Debug`, `PartialEq` та `Eq`.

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

Використовуйте `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`,
коли доступні обидва спостережені значення. `null_pointer(type_name)` і
`capability_violation(capability, type_name)` конструюють відповідну
діагностику. `Display` і `Debug` включають повідомлення.

### `RevocationError` — сума з 4 варіантів {#revocationerror-4-variant-sum}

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

Реалізує `Display`, `Debug`, `PartialEq` та `Eq`.

---

## Кільце аудиту повноважень {#capability-audit-ring}

Система CBGR записує кожен перехід стану повноважень як
`CapEvent` і фіксує його в неблокуюче кільце з одним виробником / багатьма
споживачами (`cap_audit_ring.vr`). Спостерігачі — посмертні обробники паніки,
монітори часу виконання та інтерфейси зневаджувача — читають останні події
через `recent(n)`.

### `CapEventKind` — тег із 6 варіантів {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // повноваження відкликано (напр., write→read)
    | Attenuate      // повноваження звужено (збережено підмножину)
    | RefIncr        // збільшення лічильника посилань
    | RefDecr        // зменшення лічильника посилань
    | GenBump        // поле покоління збільшено (шлях звільнення)
    | EpochAdvance   // просування епохи для безпеки від переповнення
    ;
```

### `CapEvent` — запис із 8 полів {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // призначається кільцем при фіксації; 0 = не зафіксовано
    ptr_id:              UInt64,    // адреса користувацького вказівника CBGR як стабільний id
    generation_before:   UInt32,
    generation_after:    UInt32,    // рівне попередньому, якщо подія його не змінює
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // рівне попередньому, якщо подія не чіпає повноваження
    timestamp_ns:        UInt64,    // монотонний годинник; 0, якщо не підтримується
};
```

Останнє поле — це **часова мітка**, а не епоха: кільце фіксує, коли стався
перехід, а епоха не є частиною події.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | повертає seq=0 |
| `event.bumped_generation() -> Bool` | true для Revoke + GenBump |


`bumped_generation()` **визначається видом події**, а не різницею значень: воно повертає
`true` тоді й лише тоді, коли видом є `Revoke` або `GenBump`, незалежно від того, чи
різняться значення покоління до й після. Така семантика на основі наміру
відповідає контракту в документаційному коментарі та закріплена в наборі тестів
аудиту.

### API кільця {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // степінь двійки для ефективного mod

is_enabled() -> Bool
enable()                                         // ідемпотентна
disable()
count() -> UInt64                                // останній зарезервований порядковий номер після скидання
recent(n: Int) -> List<CapEvent>                 // обмежено min(n, заповнення кільця)

// Кожен записувач приймає лише ті поля, які може змінювати його вид події,
// і повертає порядковий номер фіксації (0, коли кільце вимкнено).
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
                     timestamp_ns: UInt64) -> UInt64   // глобальна; ptr_id = 0

commit(event: CapEvent) -> UInt64                // спільний хвіст записувачів
```

`count()` повертає останній зарезервований порядковий номер. Записувач може ще публікувати цю подію в момент зчитування лічильника. Вимкнення запису зберігає лічильник і наявні записи.

`recent(n)` переглядає щонайбільше 256 слотів і повертає події в порядку зростання порядкового номера. Недодатний запит повертає порожній список. Читач захоплює слот під час копіювання корисного навантаження та пропускає зайнятий або перезаписаний слот. Кожна повернена подія є незалежним знімком, тому наступні фіксації та тестове скидання не змінюють уже поверненого вмісту.

На корені парасолькового модуля `core.mem` допоміжні функції кільцевого буфера без префіксів
реекспортуються як `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit` та `cap_audit_is_enabled`.

---

## Діагностика лише для читання {#read-only-diagnostics}

`core.mem.diagnostics` — це поверхня інтроспекції без операцій
зміни стану. Використовується посмертними обробниками паніки, моніторами часу виконання
та інтеграціями зі зневаджувачем.

### `MemHeaderView` — знімок заголовка алокації {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // молодші 16 бітів поля epoch_and_caps заголовка
    capabilities: UInt16,   // старші 16 бітів того самого слова
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — запис трасування стека {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // порожнє, якщо символізація не вдалася
    file:                Text,   // порожнє, якщо мапа вихідного коду промахнулася
    line:                Int,    // індексація з 1; 0 = невідомо
    column:              Int,    // індексація з 1; 0 = невідомо
    instruction_pointer: UInt64, // 0 є маркером «немає фрейму»
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // несимволізований фрейм
}
```

### Функції {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Зв’язування з боку виробника (запис знімків `MemHeaderView` з
алокатора при кожному `cbgr_alloc`, заповнення стека викликів із
налагоджувальної інформації VBC) належить алокатору CBGR та зневаджувачу
інтерпретатора — вони тестуються окремо.

---

## Низькорівневі операції з пам’яттю {#raw-memory-operations}

Є дві родини операцій, і вони не є взаємозамінними.

`core.intrinsics.memory` — приймають посилання, знижуються до однойменних
інтринсиків LLVM:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // безпечний при перекритті
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — приймають **адреси**, із резервною
реалізацією для інтерпретатора, написаною на Verum, для коду, що тримає сиру
адресу замість посилання:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // безпечний при перекритті
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // з нульовим термінатором (NUL)
fn strcmp(a: Int, b: Int) -> Int
```

Обидві родини оминають CBGR. Використовуйте їх лише в реалізаціях алокаторів, на межах
FFI або коли можете довести безпеку іншими засобами.

Коли 8-байтові сирі операції зі словами (`ptr_read`, `ptr_write`) звертаються до
вказівника, експортованого з `List<Int>.as_ptr()` / `as_mut_ptr()` або буфера комірок
значень `Deque<Int>`, середовище виконання відстежує експортований діапазон на Рівні 0
і Рівні 1 (зберігаючи кодування/декодування комірок значень Verum і відкликаючи проєкції
перед звільненням буфера), не змінюючи звичайної семантики машинних слів для сирої
пам’яті `cbgr_alloc`, упакованих `List<Byte>` чи зовнішніх буферів.

`core.base.memory.zero(&mut first, count)` вимагає області `unsafe`. Сторона виклику
надає ексклюзивно доступну для запису алокацію, що охоплює `count` послідовних
значень, і гарантує, що нульові байти утворюють коректне подання кожного
значення. Кількість має бути невід’ємною, а загальна кількість байтів повинна вміщуватися в
`Int`. Операція перезаписує попередні значення без запуску їхніх
деструкторів.

---

## Константи {#constants-3}

```verum
// Розмітка AllocationHeader і прапорці (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Бітові константи AllocationFlags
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
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // період ресинхронізації кешу епох

const SSO_CAPACITY:    Int = 23;              // core.text — вбудована місткість
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // тобто 16 сторінок ОС по 4 KiB
```

`PAGE_SIZE` тут — це сторінка **алокатора**, а не сторінка ОС; 4096-байтова
сторінка — це `core.sys.common.PAGE_SIZE` (типу `USize`).

---

## Помилки {#errors}

Три типи помилок оголошено вище по одному разу кожен: `UseAfterFreeError`
і `RevocationError` у розділі [Типи помилок CBGR](#cbgr-error-types),
`AllocError` у розділі [Протокол `Allocator`](#allocerror).

У разі порушення CBGR середовище виконання:
1. Конструює `UseAfterFreeError` із повним діагностичним контекстом.
2. Викликає встановлений обробник паніки (за замовчуванням: аварійне завершення з трасуванням
   стека).

---

## Рівні виконання CBGR {#cbgr-execution-tiers}

Власний селектор `core.mem` — це `CbgrTier`: чотири варіанти, а не два, і
немає ані `ExecutionMode`, ані `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // повна валідація
    | BaselineJit
    | OptimizingJit
    | Aot            // мінімальна валідація
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Зонди часу виконання містяться в `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true лише під інтерпретатором VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = базовий JIT,
                               // 2 = оптимізуючий JIT, 3 = AOT
```

Під AOT обидва є константами часу компіляції. Рівень впливає на те, як
створюється перевірка CBGR, а не на те, чи виконується вона:

- **Інтерпретатор**: програмна перевірка кожного розіменування через опкоди VBC
  `Deref` / `DerefMut` — безпечний за замовчуванням шлях, оскільки
  інтерпретатор валідує кожне посилання незалежно від статичного
  рівня CBGR посилання.
- **AOT**: кожен рівень CBGR знижується до окремої послідовності інструкцій у
  LLVM IR. Посилання Рівня 0 породжують шаблон load-compare-branch;
  перевірки посилань Рівня 1, доведено безпечних за допомогою аналізу втечі (escape analysis), усуваються до
  прямого завантаження (0 нс); посилання Рівня 2 `&unsafe T` компілюються у
  пряме завантаження без перевірки.

Проміжного рівня JIT не існує; програма Verum виконується або в
інтерпретаторі, або як AOT-скомпільований нативний код. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` і значення `1` / `2` у `get_tier` — це зарезервовані
імена, які не обираються й не повертаються: трактуйте ненульовий рівень як
«скомпільований», а не як «JIT-скомпільований».

---

## Див. також {#cross-references}

- **[Мова → модель пам’яті](/uk/docs/language/memory-model)** — опис на рівні користувача.
- **[Мова → посилання](/uk/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Мова → CBGR](/uk/docs/language/cbgr)** — концептуальна модель.
- **[Архітектура → внутрішня будова CBGR](/uk/docs/architecture/cbgr-internals)** — структури даних + алгоритми.
- **[intrinsics](/uk/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/uk/docs/stdlib/sys)** — системні `os_alloc` / `os_free` під сегментним алокатором.
