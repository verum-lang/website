---
sidebar_position: 5
title: intrinsics
description: "Интринсики компилятора — арифметика, побитовые операции, числа с плавающей точкой, память, атомарные операции, тензоры, GPU, рантайм и низкоуровневые аппаратные операции."
status: partial
status_detail: "Покрытие тестами соответствия в интерпретаторе и нативном бэкенде охватывает интринсики arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor и gpu, при этом задокументированные пробелы Tier-1 AOT по каждому подмодулю отслеживаются в INVENTORY.md."
locale: "ru"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/ru/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Интринсики компилятора {#core-intrinsics-compiler-intrinsics}

Предоставляемый компилятором мост между кодом на Verum и операциями
процессора или рантайма. Модули стандартной библиотеки более высокого уровня
оборачивают их в безопасные API; на этой странице перечислен низкоуровневый
интерфейс для разработчиков рантайма, авторов драйверов и специалистов по
микрооптимизации.

## Предпочитайте высокоуровневые API стандартной библиотеки {#prefer-high-level-apis}

Большинству прикладного кода следует импортировать безопасные высокоуровневые обёртки, а не вызывать `core.intrinsics.*` напрямую:

| Область интринсиков | Используйте этот высокоуровневый модуль |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Собственные методы `Int`, `Float`, `UInt*`, `Int*` в [`core.base`](./base) |
| `float` (элементарная тригонометрия, exp, sqrt, округление) | [`core.math`](./math) |
| `atomic` (загрузки, записи, CAS, барьеры) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` в [`core.sync`](./sync) |
| `memory` (аллокация, копирование, неинициализированная память) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` в [`core.base`](./base) и [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` и [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) и [`core.runtime`](./runtime) |

## Выбор группы интринсиков {#choosing-an-intrinsic-group}

Используйте эту таблицу выбора при реализации низкоуровневых примитивов рантайма, аллокатора или ядра, которые невозможно выразить через высокоуровневые обёртки стандартной библиотеки:

| Задача | Подмодуль интринсиков | Кольцо | Примечания |
| --- | --- | --- | --- |
| Целочисленная арифметика с проверкой, циклическим переносом, насыщением или расширением | `core.intrinsics.arithmetic` | Ring 0 | Точные по разрядности примитивы, лежащие в основе собственных операций `Int`/`UInt*` |
| Сдвиги, повороты, воронкообразные сдвиги, `clz`/`ctz`/`popcnt`, перестановка байтов | `core.intrinsics.bitwise` | Ring 0 | Детерминированы на уровнях Tier 0 и Tier 1 |
| Округление IEEE 754, FMA/FMS, классификация, побитовая реинтерпретация | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Для переносимой скалярной математики предпочитайте `core.math` |
| Lock-free загрузки, записи, CAS, операции RMW, барьеры памяти и компилятора | `core.intrinsics.atomic` | Ring 0 | Предпочитайте `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Копирование по сырым указателям, `uninit`/`zeroed`, volatile-блоки, сырые операции со срезами | `core.intrinsics.memory` | Ring 0 | Сохраняют свидетельства раскладки; предпочитайте безопасные обёртки `core.mem` |
| Раскладка типов времени компиляции (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Свойства раскладки, заданные объявлением |
| Подсказки ветвлений, ловушки, `catch_unwind`, метаданные цели, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | ГСЧ ОС и границы раскрутки стека |
| Векторные дорожки, непрозрачные тензорные операции и ядра устройств/потоков GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Предпочитайте `core.simd` и `core.math.tensor` |
| Прямые хуки ABI рантайма (async, CBGR, сырая память, sync, TLS, скриптинг) | `core.intrinsics.runtime.*` | Ring 0 | Внутренняя граница рантайма; используйте `core.async`/`core.runtime`/`core.sys` |
| Архитектурно-зависимые регистры, возможности ЦП, операции ядра и MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64` и `kernel` являются `@llvm_only`; `mmio` работает на обоих уровнях |

## Быстрый старт {#quick-start}

Вызывайте арифметику с проверкой, точный по разрядности подсчёт битов и заданные объявлением свойства раскладки типов напрямую:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### Расслоение по кольцам: Ring 0 и Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Поддерево | Кольцо | Причина |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cohesive)** | Базовые распознаваемые компилятором примитивы со взаимной зависимостью от `core.base` (`Maybe`, `Result`) и `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cohesive)** | Зондирование аппаратных возможностей (`lowlevel.aarch64`) читает `core.sys.linux.auxv`, а `core.sys` строится непосредственно поверх этих интринсиков. |

| Категория | Модуль / файлы | Роль |
|---|---|---|
| [Арифметика](#arithmetic) | `arithmetic.vr` | Целочисленная и числовая арифметика с проверкой (`checked`), циклическим переносом (`wrapping`), насыщением (`saturating`), отчётом о переполнении и расширением |
| [Побитовые операции](#bitwise) | `bitwise.vr` | Побитовые манипуляции, сдвиги, повороты, воронкообразные сдвиги, подсчёт битов и нулей, перестановка байтов/битов |
| [Числа с плавающей точкой](#float) | `float.vr` | Элементарная математика, округление, FMA/FMS, классификация IEEE 754 и побитовая реинтерпретация |
| [Атомарные операции](#atomic) | `atomic.vr` | Обобщённые и разрядные атомарные загрузки, записи, CAS, операции RMW, барьеры памяти и компилятора |
| [Память](#memory) | `memory.vr` | Пакетное и типизированное копирование, сырые указатели, срезы, `uninit`/`zeroed`, `list_storage_move`, volatile-блоки |
| [Информация о типе](#type-info) | `type_info.vr` | Свойства раскладки времени компиляции (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Преобразования](#conversion) | `conversion.vr` | Числовые приведения, `bitcast`, преобразования порядка байтов, битовые кодеки IEEE 754 |
| [Управление выполнением](#control) | `control.vr` | Подсказки ветвлений (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, ГСЧ ОС |
| [Платформа](#platform) | `platform.vr` | Запросы цели (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Дорожечные векторные операции: splat, извлечение/вставка, перестановка, арифметика, редукции, маски |
| [Тензоры](#tensor) | `tensor.vr` | Создание тензоров на непрозрачных дескрипторах, форма, линейная алгебра, редукции, свёртки, нормализация |
| [GPU](#gpu) | `gpu.vr` | Управление устройствами, выделение памяти, передачи, потоки, события, захват графов, запуск ядер |
| [Рантайм](#runtime) | `runtime/*.vr` | ABI рантайма для асинхронных операций, CBGR, движка ввода-вывода, сырой памяти, системных вызовов ОС, скриптинга, синхронизации, текста, уровней, времени и TLS |
| [Низкоуровневые операции](#low-level) | `lowlevel/*.vr` | Архитектурно-зависимые аппаратные интринсики Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Аннотации, которые встречаются в объявлениях интринсиков:
- `@intrinsic("…")` — связывает объявление с зарегистрированным ключом интринсика VBC.
- `@llvm_only` — доступно только при понижении в LLVM (отсутствует в
  интерпретаторе VBC).
- `@inline(always)` — компилятор всегда встраивает вызов.
- `@target_feature(enable = "…")` — требует определённой возможности целевого процессора.

---

## Незарегистрированные ключи интринсиков {#unimplemented-intrinsic-keys}

Функция, объявленная с незарегистрированным ключом `@intrinsic`, завершается
безопасным отказом (fail-closed): при компиляции пользовательского кода
выдаётся предупреждение о неизвестном ключе, а вызов функции приводит к
ловушке (trap) времени выполнения с указанием отсутствующего ключа вместо
возврата значения-заглушки.

Все ключи интринсиков в пространстве имён `verum.*`, объявленные в `core/`
(`verum.io.write_stderr`, `verum.process.exit` и `verum.x25519.scalar_mult`),
зарегистрированы в реестре VBC — в стандартной библиотеке не осталось ни
одного нереализованного ключа `verum.*`. Криптографические примитивы (SHA-2,
SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 и постквантовые схемы), TLS 1.3,
QUIC, HTTP/3, детерминированные операции с плавающей точкой IEEE 754
(`core.math.ieee754_deterministic`), идентификация SPIFFE, клиент Kubernetes и
клиенты хранилищ секретов (`core.security.secrets`) реализованы на чистом
Verum поверх зарегистрированных примитивов VBC, а не через нереализованные
хостовые интринсики.

Примитивы языка и стандартной библиотеки реализованы напрямую как
зарегистрированные интринсики VBC, понижаемые интерпретатором и нативным
бэкендом LLVM без единой рукописной C/C++-прослойки проекта. Действуют выбор
целевой платформы и ограничения уровней выполнения (например, аппаратные
интринсики `@llvm_only` недоступны в интерпретаторе VBC).
[Инструменты CLI](/ru/docs/tooling/cli) выводят диагностику интринсиков для
выбранной целевой платформы.

## Статус соответствия по подмодулям {#conformance-status-by-submodule}

Статусы соответствуют [соглашению о статусах](./status-convention.md), а
наборы тестов соответствия находятся в `core-tests/intrinsics/<module>/`.

| Подмодуль | Статус | Набор тестов соответствия и примечания |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — обобщённые операции с проверкой (`checked`) и насыщением (`saturating`) для целых чисел соблюдают объявленную разрядность операндов; остальным семействам операций требуется отдельная валидация. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — базовые сдвиги, повороты, подсчёты битов и перестановки покрыты тестами; подмножество регрессий остаётся на отслеживании. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — элементарные функции, округление (`roundeven`/`rint`/`nearbyint` через `RoundEvenF64`), экстремумы (`minimum`/`maximum`) и вспомогательные предикаты классификации покрыты на обоих уровнях; полиморфное отрицание чисел с плавающей точкой (`fneg`/`fms`) остаётся ограниченным при AOT-понижении. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — операции уровня значений и мост к сырым указателям; `uninit<T>()` и `zeroed<T>()` сохраняют объявленные метаданные раскладки хранения (`InitMemory`) при обобщённом инстанцировании на обоих уровнях. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — набор тестов интерпретатора проверяет load/store/RMW/CAS/барьеры; обработка кортежа `(observed, succeeded)` для compare-and-swap в AOT и атомарное хранилище поверх сырых указателей `List` остаются частичными. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — свойства типов сохраняют свидетельства объявлений на обоих уровнях; `needs_drop<T>()` читает объявленный план разрушения и отклоняет неполные свидетельства. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — см. [ограничения байтовых преобразований](#byte-conversion-limitations); побитовая реинтерпретация Float32 также имеет ограничение в AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — подсказки ветвлений, пустые операции и системные генераторы случайных чисел проходят в интерпретаторе; восстановление полезной нагрузки паники `catch_unwind` и распаковка обобщённой `expect<T>` в арифметике остаются ограниченными. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — метаданные цели, атомарные возможности, запросы возможностей процессора, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — интерпретатор выполняет полные CPU-ядра; AOT понижает базовую группу и генерирует явную ловушку на неподдерживаемых операциях. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` пока понижается к однополосному скалярному запасному варианту; у `gpu` отсутствует полное соответствие бэкенда. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` работает на обоих уровнях; `x86_64`, `aarch64` и `kernel` являются привилегированными/`@llvm_only` и недоступны в интерпретаторе. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — наборы моста рантайма, покрывающие запросы уровней, часы, сырую память, CBGR, фьютекс/спинлок/барьеры/waitgroup и слоты TLS, проходят в интерпретаторе. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — низкоуровневый мост рантайма для UTF-8 и кодирования текста проходит модульные и property-тесты в интерпретаторе; отдельные пути интеграции остаются частичными. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — низкоуровневые мосты интринсиков движка ввода-вывода и системных вызовов ОС остаются непроверенными. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — интерпретатор покрывает классификацию исходов, `last_error_kind`, глобальные переменные, лимит «топлива» песочницы и маршалинг `List`; AOT без хука компилятора возвращает код ошибки `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — сырые объявления ABI; предпочитайте типизированные обёртки в `core.async` и `core.sys`. |
| `mod` зонтичные модули | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — предпочитайте явные списки реэкспорта групповым `mount` через фигурные скобки с шаблоном `*`. |

Открытые сквозные ограничения: разыменование сырых указателей при проверках
уровня Tier-0, недетерминированное разрешение групповых реэкспортов через
фигурные скобки в зонтичных модулях, отдельные предкомпилированные обобщённые
тела интринсиков за пределами арифметического набора, приведение
неаннотированных литералов `Int` к параметрам `USize`/`ISize` в
предкомпилированных свободных функциях, выбор резервной ветви `@cfg` на
элементах `const` и изоляция состояния между тестами при высокопараллельных
прогонах интерпретатора.

---

## Арифметика {#arithmetic}

Обобщённая арифметика над неограниченным `<T>` или `<T: Integer>`. Несколько вариантов покрывают
семантику с проверкой переполнения (`checked`), циклическим переносом (`wrapping`),
насыщением (`saturating`) и отчётом о переполнении (`overflowing`).

Для целочисленных аргументов одного типа `checked_add`, `checked_sub`
и `checked_mul` возвращают `None`, если точный результат выходит за пределы
диапазона этого типа. Соответствующие `saturating_add`, `saturating_sub` и
`saturating_mul` ограничивают результат ближайшей границей. Например,
сложение 250 и 10 как `UInt8` даёт `None` при сложении с проверкой и
255 при сложении с насыщением. Для операндов `Int64` те же вызовы
возвращают `Some(260)` и 260.

```verum
// Базовые
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// С проверкой — возвращают Maybe<T>; None при переполнении
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// С отчётом о переполнении — возвращают (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// С циклическим переносом — модульная арифметика, без переполнения
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// С насыщением — ограничение границами T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Сравнение
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Расширенная арифметика
widening_mul<T: Integer>(a, b) -> (T, T)          // младшая, старшая части
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Вспомогательные
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` возвращает младшую и старшую половины беззнакового произведения
при объявленной разрядности целого типа. `widening_mul_signed` интерпретирует
оба операнда как знаковые значения в дополнительном коде той же разрядности.
`carrying_add` и `borrowing_sub` возвращают беззнаковый перенос или заём той же
разрядности, включая случаи, когда аргументы имеют знаковый тип. Например,
умножение двух значений `255_u8` даёт `(1_u8, 254_u8)`. Машинно-словные операции
принимают примитивные целые числа и их прозрачные псевдонимы через
`core.base.protocols.Integer`. Преобразование значения `UInt128` через `as T`
использует разрядность и знаковость целевого типа при `T: Integer`. Например,
`254_u128` становится `-2_i8` для `Int8` и `254_u8` для `UInt8`.
Пользовательские записи могут определять арифметику с помощью операторных
протоколов, таких как `Mul`.

Для исключения обобщённого инстанцирования на горячих путях предоставляются
варианты с фиксированной разрядностью (например, `wrapping_add_u32`, `saturating_mul_u8`).

### Условия паники для форм с ловушками {#panic-conditions-on-the-trapping-forms}

Операции без префиксов `checked_`, `wrapping_` или `saturating_`
вызывают панику на перечисленных ниже входных данных. Для восстановления без
паники используйте семейство `checked_*`.

| Операция | Паника для (знаковое целое T) | Поведение для чисел с плавающей точкой |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | переполнение сверху / снизу | IEEE 754 — насыщается до `±inf` |
| `div` | `b == 0`; **также** `T.MIN / -1` (математический результат непредставим) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (математический результат `\|T.MIN\|` непредставим) | меняет знак / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (пара `T.MIN / -1` переносится циклически без паники) | неприменимо |

`signum` является тотальной функцией: для целых чисел возвращает `-1` / `0` / `1`;
для float NaN возвращает NaN. `add` / `sub` / `mul` над беззнаковым `T`
являются обычными модульными операциями по разрядности и никогда не паникуют
при переполнении.

### Статус соответствия — арифметика (частично) {#conformance-status-arithmetic-partial}

Набор тестов: `core-tests/intrinsics/arithmetic/`.

**Покрыто под `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(плюс `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow` и
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) и разрядные `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` и `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
обёртки сравнения (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); и целочисленные утилиты
(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Операции без
выделенных опкодов VBC (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
реализованы напрямую в виде чисто-Verum тел в `core/intrinsics/arithmetic.vr`.
Явные объявления `mount X.{name}` связывают смонтированное имя интринсика
напрямую без конфликта с несмонтированными перегрузками. Обобщённые свободные
функции `min`, `max` и `clamp` понижаются через обобщённые интринсики сравнения
(`le` / `ge`) для точного упорядочения как целочисленных типов, так и типов с
плавающей точкой (в соответствии с `x.min(y)`, `x.max(y)` и `x.clamp(lo, hi)`).

**Известное ограничение:**

- **Диспетчеризация вложенных вызовов:** вложенные вызовы обобщённых
  интринсиков вида `mul(a, add(b, c))` могут неверно диспетчеризовать внешний
  вызов. Во вложенных обобщённых выражениях предпочитайте операторные формы
  (`==`, `<`, `+`, `*`, …) и разрядные интринсики (`saturating_add_u32`, …).

---

## Побитовые операции {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (арифм.)  lshr (логич.)  ashr (арифм.)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // воронкообразный сдвиг

clz<T>(a) -> Int            // число ведущих нулей
ctz<T>(a) -> Int            // число завершающих нулей
popcnt<T>(a) -> Int         // количество установленных битов
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Разрядные варианты: `clz_u32`, `ctz_u64`, `popcnt_u64` и т. д.

Все обобщённые формы работают на **64-битной ширине** (целочисленные `Value` в VBC
представлены как `i64` во время выполнения — та же модель, что и в [арифметике](#arithmetic)).
Варианты подсчёта `_u32` корректны по разрядности: `clz_u32` вычитает запас 32-битного
носителя (`clz64(x) - 32`), а `ctz_u32` устанавливает сторожевой бит (`ctz64(x | 1<<32)`),
так что нулевое слово даёт `32`, а не `64`.

`byte_swap_bits` обращает порядок битов *внутри* каждого байта (позиции байтов
не меняются) — тождество `byte_swap_bits = bswap ∘ bitreverse`. `ashr`
расширяет знак; `lshr` заполняет нулями; обычный `shr` является арифметическим.

### Статус соответствия — побитовые операции (частично) {#conformance-status-bitwise-complete}

Набор тестов: `core-tests/intrinsics/bitwise/`. Оба режима `verum test --interp`
и `verum test --aot` проверяют публичный интерфейс побитовых операций, включая
законы булевой алгебры (коммутативность, ассоциативность, законы де Моргана,
дистрибутивность, идемпотентность), инварианты битовых манипуляций (инволюции,
сохранение `popcnt`, обратность поворота), точные по разрядности
`clz_u32`/`ctz_u32`, логический и арифметический сдвиги вправо (`lshr`/`ashr`)
и `byte_swap_bits`. Отдельные регрессии остаются на отслеживании в инвентаре
соответствия.

В обычном режиме сборки AOT пакет стандартной библиотеки `core` обслуживается
из встроенного предкомпилированного архива, поэтому нативная кодогенерация
компилирует только достижимые функции.

---

## Числа с плавающей точкой {#float}

```verum
// Элементарные
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Округление
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Совмещённые
fma<T>(a, b, c) -> T       // a*b+c с одним округлением
fms<T>(a, b, c) -> T       // a*b-c

// Знак / величина
copysign<T>(mag, sign) -> T
minnum / maxnum            // обработка NaN по IEEE 754
minimum / maximum          // с учётом знакового нуля
fmod / remquo              fabs / fneg

// Тригонометрия
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Гиперболические
sinh / cosh / tanh / asinh / acosh / atanh

// Классификация
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Для `Float32` и `Float64` функция `exp10(x)` вычисляет десять в степени `x`. Оба
знаковых нуля дают единицу. Отрицательная бесконечность даёт положительный ноль, а
положительная бесконечность даёт положительную бесконечность.

`remquo(x, y)` возвращает остаток по стандарту IEEE и значение `Int`. Она округляет
частное до ближайшего целого, выбирая чётное целое при равенстве расстояний.
Целочисленный результат сохраняет младшие семь битов модуля частного
со знаком частного. Нулевой остаток сохраняет знак `x`.
Входное `NaN`, бесконечное делимое или нулевой делитель дают `(NaN, 0)`. Для
конечного делимого и бесконечного делителя результат равен `(x, 0)`.

### Битовые операции IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Модель времени выполнения: числа с плавающей точкой в VBC — это **f64** по IEEE
(`Float32` расширяется до `f64` во время выполнения); обобщённые формы
естественно работают в `f64`, а `_f32`/`_f64` сохраняют свою ширину. Большинство
функций диспетчеризуются через опкод `MathExtended` (~2 нс).

### Статус соответствия — числа с плавающей точкой (частично) {#conformance-status-float-partial}

Набор тестов: `core-tests/intrinsics/float/`. Оба уровня регистрируют и
понижают элементарную математику, округление половины к чётному (`roundeven`,
`rint`, `nearbyint` через `MathSubOpcode::RoundEvenF64`), `trunc` (через
`trunc_f64`), экстремумы (`minimum`, `maximum`), предикаты классификации
(`is_subnormal`, `is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`,
`hypot`, `cbrt`, `powi` и константы IEEE-754 (`epsilon`, `min_positive`,
`max_float`).

**Известное ограничение — только AOT (интерпретатор проходит):** полиморфное
отрицание чисел с плавающей точкой (`fneg`/`fms`) не меняет знак чисел с
плавающей точкой при понижении AOT.

---

## Атомарные операции {#atomic}

`MemoryOrder` имеет пять вариантов: `Relaxed`, `Acquire`, `Release`, `AcqRel`
и `SeqCst`. Каждая операция принимает явный порядок памяти.

| Операция | Ограничение типа | Хранилище и результат |
|---|---|---|
| `atomic_load` | `T: Atomic` | Читает `&T`, возвращает `T` |
| `atomic_store` | `T: Atomic` | Записывает значение в `&mut T` |
| `atomic_xchg` | `T: Atomic` | Обменивает через `&mut T`, возвращает старое значение |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Сравнивает и обменивает через `&mut T`, возвращает `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Обновляет через `&mut T`, возвращает старое значение |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Использует знаковое сравнение и возвращает старое значение |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Использует беззнаковое сравнение и возвращает старое значение |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Выполняет побитовое обновление и возвращает старое значение |

Сравнение с обменом принимает отдельные порядки памяти для успеха и неудачи.
Слабый (`weak`) вариант может давать ложный сбой. `atomic_fence(order)` и
`compiler_fence(order)` предоставляют барьеры без операнда хранилища.

`Atomic` и `Integer` — независимые возможности: целочисленная арифметика включает
128-битные значения, тогда как стандартные атомарные реализации покрывают скалярные
ширины до 64 бит. `target_has_atomic<T>()` проверяет поддержку для выбранной цели;
сама по себе реализация протокола не устанавливает поддержку целевой платформой или
отсутствие блокировок (lock freedom).

11 обобщённых RMW-операций (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) имеют прямые записи реестра с
сохранением ширины (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg` и `atomic_cmpxchg_weak` по-прежнему ссылаются на 64-битные
операции VBC, поэтому для более узкого хранилища используйте явные разрядные
примитивы. Обобщённые перенаправляющие функции также могут отклоняться с
ошибкой `E312`, пока проверяющий устанавливает происхождение сохранённой ссылки.
Эти ограничения находятся на пути обобщённых обёрток, независимо от запроса
возможностей цели. См.
[реализацию диспетчеризации интринсиков](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Прямые разрядные примитивы VBC {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Размером с Int (ширина указателя платформы) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Каждый интринсик `atomic_cas_*` возвращает `(T, Bool)` — `(observed_value, succeeded)`:
при успехе `observed == expected` и записывается `desired` (`succeeded == true`);
при неудаче `observed` содержит текущее значение ячейки, а сама ячейка остаётся
нетронутой (`succeeded == false`). Константы `ORDERING_*` образуют шкалу
строгости `UInt8` (`Relaxed` = `0` … `SeqCst` = `4`), которую принимают
типизированные по ширине интринсики; алгебраический тип `MemoryOrder` является
типизированным интерфейсом над ними.

### Статус соответствия — атомарные операции (частично) {#conformance-status-atomic-partial}

Набор тестов: `core-tests/intrinsics/atomic/`. Однопоточные тесты соответствия
проверяют семантику значений (результат чтение-модификация-запись и возвращённое
предыдущее значение) для `load`/`store`, `fetch_add`/`sub`/`and`/`or`/`xor`,
`exchange`, compare-and-swap и барьеров в интерпретаторе. Атомарные операции
загрузки, записи, сравнения с обменом и RMW также единообразно работают через
границы вызовов как на экспонируемых локальных скалярных регистрах, так и на
полях записей на уровнях 0 и 1, корректно отклоняя несовместимые носители
(заголовки управляемых объектов кучи, несовпадение ширины скаляра, выведенные из
эксплуатации адреса экспонированных регистров, нецелочисленные операнды и записи
через заимствования только для чтения) до обращения к памяти.

**Известные ограничения — только AOT:** операционные тесты, выполняющие атомарные операции
через сырой указатель из `List.as_mut_ptr()`, не проходят в AOT (включая
обычные `store` и `load`) из-за пути хранения сырых указателей на буфер `List`
в AOT, а не из-за самих атомарных инструкций. Тип `MemoryOrder`, константы
`ORDERING_*` и барьеры проходят на обоих уровнях. Семантика межпоточного
упорядочения относится к набору тестов многопоточности (вне рамок данного
раздела).

---

## Память {#memory}

```verum
// Пакетные операции
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Типизированные
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB при перекрытии
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // утечка, без drop
transmute<S, D>(value: S) -> D                    // реинтерпретация битов

// Указатели
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// Срезы (unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// Сырая инициализация
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Однорегистровые операции из core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Небезопасные блочные операции и операции с хранилищем списка из core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Сопутствующие вспомогательные функции: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Преобразование в ссылки
ptr_to_ref<T>(p: *const T) -> &T                   // UB при null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Сырой срез над `*const Byte` читает смежные байты, начиная с переданного адреса.
Для записи байтов на месте передайте `*mut Byte` в `slice_from_raw_parts_mut`.
Длина задаётся в элементах. Когда владельцем выступает `List<Byte>`, используйте
его методы `as_slice()` или `as_mut_slice()`, чтобы представление сохраняло
раскладку хранилища списка.

`list_storage_move` перемещает `count` слотов элементов внутри одного
исключительно заимствованного списка и возвращает `()`. Оба диапазона должны
помещаться в ёмкость списка и могут перекрываться. Операция оставляет длину
неизменной и не выполняет клонирования или разрушения элементов. Вызывающий код
должен отслеживать, какие слоты остаются инициализированными, и гарантировать,
что каждое живое значение будет разрушено ровно один раз. Перемещение ссылки
между слотами сохраняет её исходное время жизни.

Прямые вызовы `@intrinsic("replace", slot, replacement)` следуют тому же
контракту проверенной записи в слот, что и `core.base.memory.replace`:
проверщик типов проверяет арность, требует исключительную изменяемую ссылку на
слот, проверяет типизацию замены, применяет правила заимствований вызова и
аффинного потребления, отклоняет утечки проверенных ссылок, сохраняет
отслеживание происхождения старой полезной нагрузки для возвращаемого значения
и сохраняет происхождение записи для сохранённых заимствований в целевом слоте.

### Отслеживание инициализации {#tracking-initialization}

Используйте `Maybe<T>`, когда необходимо проверять, содержит ли слот значение.
`is_some()` проверяет вариант без чтения сырого хранилища. `replace(value)`
сохраняет `Some(value)` и возвращает предыдущую опцию. `take()` возвращает
текущую опцию и оставляет `None`. Ноль является допустимой полезной нагрузкой.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

В `core.intrinsics.memory` небезопасные функции `uninit<T>()` и `zeroed<T>()`
возвращают `T` напрямую и сохраняют объявленную раскладку хранения `T`
(`InitMemory`) при обобщённом инстанцировании на обоих уровнях выполнения.
Инициализируйте хранилище, полученное от `uninit<T>()`, до его чтения или
разрушения. Используйте результат `zeroed<T>()` как значение только тогда,
когда полностью нулевой битовый шаблон допустим для `T`.

Для ручной инициализации `core.base.memory.MaybeUninit<T>` оборачивает
одиночный `T` без тега инициализации. Отслеживайте успешные записи
самостоятельно, включая записи через `as_mut_ptr()`. Вызывайте `assume_init()`,
`assume_init_ref()` или `assume_init_mut()` только после того, как установите,
что слот содержит корректный `T`. Сырая ссылка не может установить этот факт.

Метод обёртки `write(value)` перезаписывает слот без вызова деструктора для
прежнего содержимого. Разрушение обёртки также пропускает деструктор полезной
нагрузки. Перед повторным использованием или освобождением хранилища извлеките
или разрушьте любое живое значение ровно один раз.

### Сырая память и выравнивание {#raw-memory-and-alignment}

Используйте `ptr_is_aligned<T>` для проверки адреса на соответствие
`T.alignment`. Эта проверка не читает значение и не устанавливает, что адрес
является живым. Используйте `ptr_read_unaligned<T>` или `ptr_write_unaligned<T>`
для значения по адресу, который может не иметь естественного выравнивания `T`.
Вызывающему коду требуется живая, доступная для чтения или записи
область, покрывающая всё значение. Значение, прочитанное из хранилища, должно
иметь допустимое представление для своего объявленного типа.
Вызывайте `volatile_copy` и `volatile_set` внутри блока `unsafe`. Количество
задаётся в элементах. Передавайте конкретное целое шириной 8, 16, 32 или 64
бита, `Float32`, `Float64`, `Bool` или `Char`. Открытый параметр типа или запись
того же размера не могут задавать тип элемента.

При ненулевом количестве передавайте выровненные указатели и достаточное
количество доступного для записи пространства в месте назначения. Для копирования
также требуются инициализированные, доступные для чтения исходные элементы.
Перекрывающиеся диапазоны допускаются. Копирование в себя выполняет
каждое volatile-чтение и volatile-запись. Нулевое количество допускает нулевые
указатели. Volatile-доступ не обеспечивает атомарности или синхронизации.

Сырая запись передаёт владение своим аргументом и пропускает деструктор
предыдущего содержимого. Сначала освободите предыдущего владельца. После
обратного чтения аффинного значения потребите этого владельца один раз и
считайте прежние байты неинициализированными. Запись с несколькими полями
занимает полные слоты значений Verum. Для внешнего бинарного формата читайте
отдельные скалярные поля и учитывайте порядок байтов явно.

---

## Информация о типе {#type-info}

Используйте свойства типов для определения раскладки хранения и идентичности.
Они сохраняют точные аргументы типа через обобщённые вызовы и сохранённый
байткод.

| Свойство | Результат | Значение |
|----------|--------|---------|
| `T.size` | `Int` | Объявленный размер хранилища в байтах |
| `T.alignment` | `Int` | Требуемое выравнивание хранилища |
| `T.stride` | `Int` | Выровненный шаг элементов массива |
| `T.bits` | `Int` | Объявленный размер хранилища в битах |
| `T.id` | `UInt64` | Проверяемый идентификатор в пределах одной скомпонованной программы |
| `T.name` | `Text` | Диагностическое имя полного типа |

Размеры берутся из разрешённого объявления, включая псевдонимы и обобщённые
аргументы. Написание типа не определяет его раскладку. Отсутствие метаданных
раскладки является ошибкой; размер машинного слова по умолчанию не
подставляется.

`T.id` идентифицирует полный разрешённый тип в пределах одной скомпонованной
программы. Псевдонимы разделяют идентичность со своими целевыми типами;
номинальные объявления и обобщённые аргументы остаются различными. Реализация
проверяет полный ключ перед принятием компактного идентификатора. Отсутствующие
свидетельства или коллизия приводят к ошибке. Эти числа не являются постоянными
идентификаторами схемы или кросс-сборочными идентификаторами.
См. [свойства типов](/ru/docs/language/type-properties#names-and-identifiers).

`T.name` разрешает псевдонимы и включает номинальных владельцев и обобщённые
аргументы. Это диагностический текст, а не уникальный ключ или разрешение на
приведение значения. Вызываемые типы, чей полный вычислительный контракт
недоступен VBC, а также неразрешённые проекции отклоняются, а не получают
стёртое имя.

`core.intrinsics.type_info` экспортирует два дополнительных запроса:

- `needs_drop<T>() -> Bool` сообщает, выполняет ли фактический план разрушения,
  принадлежащий объявлению, очистку. Отсутствие свидетельств полей или
  деструктора является ошибкой. Владеемая запись требует очистки, даже если её
  поля являются скалярами.
- `min_align() -> USize` получает минимальное выравнивание примитивов из
  объявленной байтовой раскладки.


---

## Преобразования {#conversion}

```verum
// Целое ↔ число с плавающей точкой
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Точность
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Побитовая реинтерпретация
unsafe fn bitcast<S, D>(x: S) -> D   // числовые скаляры равной ширины

// Байтовые представления
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// С фиксированной шириной: вход/выход Int, массивы из 2, 4 или 8 байт
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Порядок байтов
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Удобные функции
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Используйте `bitcast` внутри блока `unsafe` для реинтерпретации битов целого
числа или числа с плавающей точкой IEEE. Оба аргумента типа должны разрешаться
в числовые скаляры равной битовой ширины. Ссылка, запись или дескриптор не могут
служить числовым скаляром только потому, что их хранилище имеет тот же размер.

Для фиксированных пар IEEE используйте `f32_to_bits`, `f32_from_bits`, `f64_to_bits`
и `f64_from_bits`. Интерпретатор отклоняет шаблоны NaN формата binary64, которые
конфликтовали бы с его тегами значений. На платформах с порядком байтов
little-endian функции `to_le` и `from_le` сохраняют порядок байтов, а `to_be` и
`from_be` обращают его.

### Статус соответствия — преобразования (частично) {#conformance-status-conversion-partial}

Набор тестов: `core-tests/intrinsics/conversion/`.

Поддержка байтовых преобразований зависит от выбранного числового объявления и
бэкенда выполнения. Объявления в
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
задают форму результатов; выбранный производитель также определяет их хранилище.

### Ограничения байтовых преобразований {#byte-conversion-limitations}

Обычные проверки интерпретатора на macOS arm64 верифицируют каждый выходной байт
для следующих форм:

| Вызов и связывание результата | Интерпретатор |
|---|---|
| `UInt64.to_be_bytes()`, выведенный тип результата | Ожидаемые байты проходят, включая индексированное чтение в цикле. |
| `UInt64.to_be_bytes()` или `UInt64.to_le_bytes()`, явный результат `[Byte; 8]` | Ожидаемые байты проходят. |
| Типизированный литерал `[Byte; 8]` | Ожидаемые байты проходят. |
| `UInt16.to_be_bytes()` с `[Byte; 2]` или `UInt32.to_be_bytes()` с `[Byte; 4]` | Ожидаемые байты проходят. |

Валидация AOT остаётся отдельной задачей. Точечные проверки LLVM/JIT покрывают
выбранные числовые тела и хранение результатов вызовов с массивами, но не
подтверждают полноценные программы AOT, обратные преобразования или произвольное
использование на границах функций. Нативные потребители с недоказанным хранилищем
сохраняют [документированные отказы компиляции](/ru/docs/architecture/codegen#storage-of-array-call-results).

Массивы байтов фиксированного размера не имеют единой универсальной раскладки
хранилища. Выбранные функции с идентичными сигнатурами массивов могут возвращать
упакованные значения или значения на базе списка. Привязка результата к `[Byte; N]`
сама по себе не копирует его в смежный буфер байтов. Ни объявленный тип возврата,
ни проходящая поэлементная проверка не устанавливают безопасный сырой указатель
на байты для FFI. Следуйте [контракту байтовых буферов](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
для фактического производителя и потребителя на целевом бэкенде.

[`Sha256.digest`](/ru/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
также возвращает ожидаемый дайджест для входа с известным ответом в обычном
интерпретаторе, включая внутреннее преобразование длины в big-endian. Другие
хэш-функции и нативное вычисление дайджестов требуют собственной валидации.

Побитовая реинтерпретация Float32 имеет отдельное ограничение в AOT:
`f32_to_bits` и `f32_from_bits` могут возвращать `0` вместо ожидаемого битового
шаблона.

---

## Управление выполнением {#control}

```verum
trap() -> !                         // аварийная остановка — «не должно выполняться»
unsafe fn unreachable() -> !         // подсказка о UB
debugtrap()                          // точка останова
nop()                                 // пустая операция-заглушка
unsafe fn assume(cond: Bool)          // подсказка оптимизатору
likely(cond: Bool) -> Bool            // подсказка предсказания ветвлений
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // немедленно; без раскрутки стека
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // ГСЧ ОС
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` запускает синхронный обратный вызов и
возвращает его значение в `Result.Ok`. Если он перехватывает панику, ошибкой
является `IntrinsicPanicInfo`. Вызовите `message()`, чтобы заимствовать её текст,
и `location()`, чтобы получить опциональный заимствованный `IntrinsicSourceLocation`.
Позицию можно прочитать методами `file()`, `line()`, `column()` и `offset()`.
Точка входа `panic_impl` передаёт файл, строку и столбец и записывает нулевое
смещение. [Тесты полезной нагрузки паники](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Статус соответствия — управление выполнением (не проверено) {#conformance-status-control-value-surface-both-tiers}

Набор тестов: `core-tests/intrinsics/control/` (`verum test --interp` и `--aot`).

Интринсики **подсказок ветвления** семантически прозрачны — они направляют
оптимизатор, возвращая свой основной операнд без изменений:
`likely(c)` / `unlikely(c)` возвращают `c`, а `expect<T>(v, hint)` возвращает `v`
(подсказка носит исключительно рекомендательный характер).

`likely`, `unlikely` и `expect` понижаются через зарегистрированный интринсик
`expect`, который возвращает свой первый аргумент без изменений и трактует
операнд подсказки как рекомендательный на обоих уровнях выполнения.

Покрытые операции включают тождественность подсказок ветвления (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`,
`random_u64()` и подсказки в потоке управления.

**Известное ограничение:** обобщённая `expect<T>` может возвращать упакованное
представление значения, арифметическое использование которого
(`acc + expect(i * i, 0)`) даёт неверный результат; необобщённые подсказки
`likely` и `unlikely` не затронуты.

Тесты полезной нагрузки паники покрывают нормальное завершение обратного вызова и
восстановление локализованной паники в интерпретаторе, включая выполнение из
сериализованного байткода. Покрытие расходящихся операций и операций предвыборки
остаётся частичным.

---

## Платформа {#platform}

Константы целевой платформы и режима сборки используют выбранную конфигурацию
компиляции. `is_debug()` следует её флагу отладочных утверждений; `is_release()`
является его дополнением. Эти запросы описывают целевую платформу, а не машину,
на которой запущен компилятор.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // компактная кодировка, см. platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // инструкция pause / yield
```

На x86_64 `rdtscp()` считывает счётчик тактов времени и `IA32_TSC_AUX`
совместно. Операционная система выбирает вспомогательное значение. Оно может
иметь иной смысл, чем идентификатор процессора. Выполнение требует разрешения
на использование CPUID и чтение счётчика и завершается сбоем на процессоре без
RDTSCP. Эта операция не обеспечивает полного барьера памяти или синхронизации
между ядрами.

`target_has_atomic<T>()` сообщает о поддержке атомарного хранилища для
объявленного целочисленного, булева или указательного типа, включая псевдонимы.
Она объединяет ограничение ширины атомарных операций выбранного бэкенда с
ширинами, реализованными в VBC. Равный размер не делает запись атомарной;
неразрешённые аргументы типа отклоняются. Обобщённый байткод сохраняет
свидетельство типа и вычисляет его относительно целевой среды выполнения.

`target_has_feature(feature: Text)` проверяет каталог возможностей процессора
выбранной цели по точному имени. Отключённые и неизвестные имена возвращают
`false`; недоступность метаданных цели является ошибкой. Параметры CPU и
возможностей управляют как запросами, так и нативной кодогенерацией. Неверные
имена CPU и переключатели возможностей отклоняются.

Поддержка атомарного хранилища следует модели выполнения целевой платформы; она
не обещает многопоточности с общей памятью. Например, WebAssembly может
поддерживать атомарные операции над хранилищем в своей однопоточной модели без
возможности процессора `atomics`. Используйте запрос возможностей, когда это
различие важно. Эти функции не расширяют поддерживаемые предикаты `@cfg`.
Автономные встраиватели VBC должны передавать возможности цели явно;
отсутствующие возможности никогда не подменяются угаданным ответом.

---

## SIMD {#simd}

Примитивы уровня дорожек (`core/intrinsics/simd.vr`). Высокоуровневый API находится в [`simd`](/ru/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Горизонтальные редукции
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Поэлементная арифметика
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Сравнения и выбор по маске
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Побитовые операции и сдвиги
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Тензоры {#tensor}

Тензорные вычисления времени выполнения над **непрозрачными дескрипторами**
(`Int` на уровне интерфейса). Лежит в основе `math.tensor` и стека
автоматического дифференцирования. Интерпретатор выполняет CPU-ядра
(`crates/verum_vbc/src/interpreter/tensor.rs`; включая
SVD/QR/eig/einsum/conv2d); Уровень 1 понижается напрямую в LLVM IR без
C/C++-прослоек.

**Протокол обмена и кодирование субопкодов.** Каждый тензорный интринсик
генерирует `Opcode::TensorExtended` (`0xFC`) с операндами
`[dst][mode?][arg-registers…]` — все значения поступают в регистрах, никогда
как встроенные непосредственные операнды, и огибающая байтов операндов (а не
чтения в ветви) продвигает поток инструкций. Это единый источник истины,
общий для генератора, ветвей интерпретатора и понижения AOT. Внутри
`TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` назначен субопкод **`0xB9`**.
- Байт субопкода **`0xFF`** навсегда зарезервирован как
  `TENSOR_EXT_ESCAPE_SUB_OP` для расширенных escape-огибающих
  `TensorExtSubOpcode` (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` всегда возвращает `None`, гарантируя, что
  операнды `BatchNorm` не могут столкнуться с escape-огибающими.

### Типы элементов (константы `DTYPE_*`) {#element-dtypes-dtype-constants}

Передавайте их в `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — они отражают байтовую кодировку `DType` времени выполнения:

| Константа | Id | | Константа | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Чтения (`tensor_get_scalar → Float`) и записи (`tensor_set_scalar`,
заполнения, копии `from_slice`) выполняют **преобразование типов** в обоих
направлениях, включая тензоры F32 и целочисленные тензоры. Нативное выделение
тензоров, инициализация из среза и освобождение (`verum_tensor_free`) вычисляют
размер опорного буфера в байтах по сохранённому байту `u8` `dtype` в заголовке
тензора (`16` байт на элемент для `DTYPE_COMPLEX128`, `8` байт на элемент для
скалярных типов), поэтому размеры при выделении и освобождении всегда совпадают.

### Таблицы кодов операций {#op-code-tables}

| Операция `tensor_unop` | | операция | | операция |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (тензор Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 редуцирует по всем осям).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Байтовые значения определяются перечислениями `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp` и `CompareOp` в определениях инструкций VBC.

### Интерфейс по группам {#surface-by-group}

```verum
// Создание                         // Фабрики
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Форма                            // Индексирование
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List дескрипторов
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List дескрипторов
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Поэлементные                     // Линейная алгебра
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Редукции                         // Нормализация
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // по дорожке
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // устойчивый LSE
tensor_argmax(t, axis)  // → индексный ТЕНЗОР I64 (axis<0 ⇒ плоский глобальный)
tensor_topk(t, k, axis) // → тензор ЗНАЧЕНИЙ, отсортированный по убыванию
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Свёртки (заполнение valid, шаг stride 1)
tensor_conv(input, kernel)     // 1-D операнды автоматически оборачиваются в NCHW
tensor_conv2d(input, kernel)   // вход NCHW, ядро OIHW

// Продвинутые
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Контракты с одним выходом {#single-output-contracts}

Интерфейс `.vr` возвращает ОДИН дескриптор, поэтому каждое разложение возвращает
свой документированный **основной множитель**: `tensor_qr → Q`,
`tensor_svd → сингулярные значения`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → собственные значения`, `tensor_topk → значения`,
`tensor_split → дескриптор` (возвращает дескриптор списка частей). Многофакторные кортежи возврата
через этот низкоуровневый интерфейс дескрипторов не предоставляются; когда
нужны все множители, используйте разложения из `core.math.linalg`.

### Контракт уровней выполнения {#tier-contract}

* **Интерпретатор (Уровень 0)** — полный интерфейс, CPU-ядра;
  соответствие: `core-tests/intrinsics/tensor`.
* **AOT (Уровень 1)** — базовая группа (`new`/`fill`/`from_slice`/
  доступ к элементам/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) понижается в нативные тела IR; любая другая
  операция понижается в ловушку времени выполнения с именем неподдерживаемой
  операции вместо неопределённого `extern`, поэтому неподдерживаемая операция
  завершается сбоем в месте вызова, а не на этапе компоновки. Редукция и
  softmax с учётом `axis` относятся к операциям без понижения на Уровне 1.

### Известные ограничения {#open-defects}

| Ограничение | Что это значит для вас |
|---|---|
| Трансляция (broadcasting) ничего не возвращает для строки-тайла против матрицы | Расширяйте операнд явно перед операцией. |
| `det` и `trace` отвечают через неверный канал значений | Их результаты непригодны к использованию; вычисляйте через факторизацию. |
| Редукция и softmax игнорируют `axis` при компиляции AOT | Они редуцируют по всем элементам. В интерпретаторе `axis` учитывается. |
| Тензоры не имеют автоматического освобождения и форматирования `Display` | Нативные тензоры хранят внутренние метаданные заголовка `dtype`/формы для выделения памяти и `verum_tensor_free`, но тензоры не освобождаются автоматически в длительных циклах и отображаются внутри f-строк как сырые дескрипторы. |
| Доступ к элементам игнорирует шаги (strides) представления | Читайте через базовый тензор, а не через представление. |

---

## GPU {#gpu}

Низкоуровневые интринсики оркестрации (`core/intrinsics/gpu.vr`), используемые модулем `math.gpu` и `@kernel`. Каждая функция на этом сыром уровне не является обобщённой и обменивается непрозрачными дескрипторами/кодами состояния `Int`:

```verum
// Управление устройством
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Выделение памяти
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Передачи данных
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Потоки и события
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Запуск ядер (6 аргументов: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API графов (захват + воспроизведение)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Перечисление устройств
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Профилирование
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Рантайм {#runtime}

Интринсики уровня рантайма в `core/intrinsics/runtime/`, обеспечивающие работу активных возможностей рантайма. Настраиваемые варианты описаны
в разделе [`runtime`](/ru/docs/stdlib/runtime).

### Асинхронность (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Этот модуль объявляет сырой ABI рантайма. Его непрозрачные дескрипторы не
реализуют `Future`, и само по себе объявление не гарантирует поддержку со
стороны бэкенда.

Типизированной функцией однократного опроса является
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Она однократно вызывает выбранную реализацию `Future.poll` с переданным
вызывающим кодом `&mut Context`, возвращая `Some(value)` для
`Poll.Ready(value)` и `None` для `Poll.Pending`. Ожидающий фьючерс может
клонировать переданный waker для последующего уведомления, а готовое значение
сохраняет любое время жизни ссылки, предоставленное фьючерсом или контекстом.
Она не управляет исполнителем.

Сырые операции `@intrinsic("future_poll_sync")` и
`@intrinsic("exec_with_recovery")` не имеют реализации. Вызовы этих объявлений
отклоняются виртуальной машиной; понижение AOT отклоняет достижимые
неподдерживаемые объявления. Из этих сырых операций нельзя вывести ни состояние
ожидания, ни успешное восстановление. Используйте для опроса типизированный
интерфейс `Future`; API восстановления требуют собственной реализации и
валидации.

Другие сырые объявления, реэкспортируемые из `core.intrinsics`, включают
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation` и `supervisor_set_parent`,
а также `RecoveryError` (реэкспортируемый из `RawRecoveryError`) и
непрозрачные обёртки дескрипторов `RawJoinHandleOpaque`, `RawExecutorHandle`,
`RawFutureHandle`, `RawSupervisorHandleOpaque`, `RawChildSpecOpaque`,
`RawExecutionEnvOpaque`, `RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`,
`RawIODriverHandle`, `RawMiddlewareChainOpaque` и
`RawSingleThreadExecutorOpaque`. Типизированные API и их ограничения см. в
разделах [async](/ru/docs/stdlib/async) и [runtime](/ru/docs/stdlib/runtime).

### TLS (`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### Системные вызовы (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Время (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` запрашивает количество процессоров у узла выполнения во время
работы. Понижение AOT предоставляет реализацию для Linux и macOS; неподдерживаемые
целевые платформы отклоняются. Сбой запроса к операционной системе сообщается как
ошибка, а не заменяется вымышленным числом процессоров.

### Сырая память (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Операции с памятью по сырым адресам (`Int`-указателям) — побайтовый слой под
типизированными указателями `core/intrinsics/memory.vr`. Адреса являются
обычными целыми числами (получайте их от `cbgr_allocate` или FFI); все смещения
задаются в байтах.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // без перекрытия (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // безопасно при перекрытии (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // заполняет value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // обёртка над memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // до первого NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Суффикс `_addr` в `memcpy_addr`, `memmove_addr`, `memset_addr` и `memcmp_addr`
отличает эти функции для `Int`-адресов от объявлений `memcpy`, `memmove`,
`memset` и `memcmp` с типизированными указателями в `core.intrinsics.memory`.

### Системные вызовы ОС (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Централизованные интринсики границы ядра, лежащие в основе `core.sys`,
`core.io`, `core.net` и `core.base.panic`. Объявления сохраняют соглашение об
именовании `__*_raw`; Уровень 0 диспетчеризует их через обработчики рантайма VBC,
тогда как Уровень 1 генерирует LLVM IR под целевой трипл (`syscall`/`svc #0`
на Linux, `libSystem` на macOS, `kernel32`/`ntdll` на Windows).

| Группа | Функции |
|---|---|
| **Файловый ввод-вывод** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **Ввод-вывод реактора с таймаутами** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (статус: `>0` прогресс, `0` пусто/нет, `-1` EOF, `-2` таймаут, `-3` ошибка реактора, `-4` ошибка ввода-вывода) |
| **Время и сырое выделение памяти** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Процессы и окружение** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Контекст, defer и синхронизация** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr и выход** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Движок ввода-вывода и сокеты (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Низкоуровневый мультиплексор готовности и интринсики параметров сокета,
обеспечивающие работу `core.io.engine` (`epoll` в Linux, `kqueue` в macOS,
IOCP + WinSock в Windows):

```verum
// Мультиплексор готовности
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Параметры сокета
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// Асинхронный сокетный ввод-вывод через движок
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Встраиваемый скриптинг (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Привязки интерпретатора VBC для взаимодействия хоста со скриптом под
эргономичным API [`core.script`](/ru/docs/stdlib/script). Прикладному коду
следует предпочитать `core.script`; используйте эти интринсики только при
построении собственных хостовых привязок. Компиляция исходного кода требует
установленного хука компилятора (доступного в CLI и REPL); урезанные
AOT-бинарники без хука компилятора возвращают код ошибки `4`
(`compiler-unavailable`).

| Группа | Типы / функции |
|---|---|
| **Непрозрачные дескрипторы** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Движок и песочница** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Вычисление и слинкованные сессии** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` нет, `1` компиляция, `2` рантайм, `3` точка входа не найдена, `4` компилятор недоступен, `5` внутренняя) |
| **Инспекция исхода** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` непрозрачный), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Маршалинг коллекций** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Глобальные переменные и обратные вызовы** | На стороне хоста: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. На стороне скрипта: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Разделяемые миры** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Синхронизация (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Сырые примитивы WaitGroup:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Проверка — без ловушки (возвращает вердикт; ловушки в стиле ChkRef —
// это проверки на месте разыменования, а не данный API)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Публичный мост аллокации — API пользовательских указателей над 32-байтовой
// моделью AllocationHeader (size@0, align@4, generation@8, epoch@12,
// flags@20). Оба уровня разделяют раскладку: AOT через рантайм verum_cbgr_*,
// интерпретатор через побитово идентичную реализацию.
// Выравнивание соблюдается вплоть до 32 (степень двойки); 0 = сбой.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // пустая операция для 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // сохраняет min(old,new)

// Дополнительные примитивы жизненного цикла и проверок рантайма:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Текст (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Копия владеет своими байтами UTF-8 и сохраняет встроенные байты NUL. Длина
измеряется в байтах. Обе операции принимают заимствованный текст, включая
значения, созданные во время выполнения.

| Операция | Результат |
| --- | --- |
| `text_capacity(&Text)` | Доступная для использования ёмкость хранилища в байтах |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Сырое представление байтов и вспомогательные функции жизненного цикла владеемого хранилища |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` и `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | Владеемый `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` и `(Char, Int)` для байтового среза |
| `char_encode_utf8(ch, buf)` | Количество байтов UTF-8, записанных в изменяемый байтовый срез |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Предикаты классификации символов Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Преобразование регистра, отладочное экранирование и поиск общей категории Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Перехватчики паники и отладочного утверждения с текстовым сообщением во время выполнения |


### Уровень выполнения (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true в интерпретаторе VBC (Уровень 0); false в AOT
get_tier() -> UInt8             // 0 = интерпретатор VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // подсказка повышения уровня
```

`get_tier()` сообщает уровень выполнения VBC/AOT (`0` для интерпретатора VBC,
`3` для LLVM AOT); Verum компилируется в интерпретатор VBC или нативный AOT
без JIT. Уровни безопасности ссылок CBGR (`ExecutionTier`) представляют собой
отдельный тип, определённый в `core.runtime.env`.

---

## Низкоуровневые операции (Ring 1, `@llvm_only`) {#low-level}

Модуль `core.intrinsics.lowlevel` находится в **Ring 1 (`platform`)**, а не
в Ring 0, поскольку обнаружение аппаратных возможностей взаимодействует с
`core.sys` (например, `lowlevel.aarch64` проверяет `core.sys.linux.auxv`).
Архитектурно-зависимые интринсики в `x86_64`, `aarch64` и `kernel` помечены
`@llvm_only` и недоступны в интерпретаторе VBC; примитивы volatile-регистров в
`lowlevel.mmio` поддерживаются на обоих уровнях.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Элемент | Сигнатура / тип | Описание |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Переносимый снимок возможностей целевого CPU. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Максимальная ширина SIMD-регистра цели в битах. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Предпочтительная ширина SIMD-регистра цели в битах. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Volatile-обращения к регистрам ввода-вывода с отображением в память и барьеры
памяти, используемые совместно драйверами без ОС (`core.sys.mmio`) и
низкоуровневой синхронизацией. Как интерпретатор, так и нативный AOT генерируют
volatile-обращения ширины регистра (указатели должны адресовать живое,
естественно выровненное хранилище).

```verum
// Volatile-загрузки и записи регистров
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Барьеры памяти (BarrierKind реэкспортируется в core.sys.mmio)
public type BarrierKind is
    | Compiler    // Предотвращает только переупорядочивание компилятором
    | Acquire     // Барьер загрузки
    | Release     // Барьер записи
    | AcqRel      // Acquire + release
    | SeqCst;     // Полная последовательная согласованность

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Барьер синхронизации данных

@intrinsic("isb")
public fn isb();   // Барьер синхронизации инструкций
```

На хостовых целях (интерпретатор и AOT) `barrier(kind)` в настоящее время
является пустой обёрткой, тогда как `volatile_load_acquire` /
`volatile_store_release` и атомарные интринсики несут явную семантику
упорядочения; сборки ядра и встраиваемых систем сочетают `volatile_*` с
`dsb()` и `isb()`.


### `lowlevel/x86_64.vr` (только x86_64) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// Битовые манипуляции
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Криптография
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Привилегированные операции и управление ядром
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Тайминг / сериализация
rdtsc / rdtscp / mfence / lfence / sfence / pause

// Портовый ввод-вывод
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (только aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Каждое поле возможностей имеет префикс `has_`, включая те, которые
// ранее сокращались здесь; `sve_width` — единственный UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // переносимый псевдоним
cpu_features() -> Aarch64CpuFeatures

// NEON с плавающей точкой
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// Целочисленный NEON
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Скалярное произведение (с накоплением: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Криптография
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Атомарные операции LSE
ldadd_i64 / swp_i64 / cas_i64

// Системные регистры и исключения
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Барьеры памяти
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Кэш и TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Подсказки
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Точки входа запуска
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Прологи/эпилоги и управление прерываниями
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Перекрёстные ссылки {#cross-references}

- **[simd](/ru/docs/stdlib/simd)** — высокоуровневые обёртки вокруг SIMD-интринсиков.
- **[math](/ru/docs/stdlib/math)** — слои libm, тензоров и GPU, построенные поверх этих интринсиков.
- **[mem](/ru/docs/stdlib/mem)** — CBGR использует атомарные интринсики и интринсики памяти.
- **[sys](/ru/docs/stdlib/sys)** — интринсики системных вызовов управляют операциями платформы.
- **[Язык → атрибуты](/ru/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
