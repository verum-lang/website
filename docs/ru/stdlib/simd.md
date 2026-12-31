---
sidebar_position: 2
title: simd
description: "Портативный SIMD — Vec<T,N>, Mask<N>, арифметика, редукции, перестановки (shuffle), gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes имеет статус stable в интерпретаторе, а core-tests/simd/gpu имеет частичное покрытие в интерпретаторе для типов метаданных; аппаратное векторное понижение и доказательства нативного хранения возвращаемых массивов продолжают отслеживаться."
locale: "ru"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/ru/docs/stdlib/simd"
---

# `core.simd` — портативный SIMD {#core-simd-portable-simd}

Векторизованные типы данных с платформенной диспетчеризацией, метаданными и
интринсиками ядер GPU, а также портативными примитивами сканирования байтов.

### Выбор поверхности SIMD {#choosing-a-simd-surface}

| Задача | Модуль | Почему |
|---|---|---|
| Поиск байтов, проверки UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Переносимые побайтовые процедуры со стабильным покрытием в интерпретаторе |
| Переносимые векторные дорожки фиксированной ширины и маски | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Подорожечная арифметика, перестановки, сравнения и редукции |
| Метаданные и интринсики устройства/сетки/буферов GPU | `core.simd.gpu` | Геометрия запуска ядер (`Grid`, `GpuBlock`) и дескрипторы буферов |
| Высокоуровневая линейная алгебра или тензоры | [`core.math`](./math.md) (`linalg`, `tensor`) | Матричные разложения, шаговые представления и автоматическое дифференцирование |

## Быстрый старт {#quick-start}

Начните с `core.simd.bytes` для переносимых контрольных сумм и кодеков буферов:

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### Многокольцевая структура {#ring-layering}

| Модуль | Кольцо | Зависимости | Содержимое |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Кольцо 1 (`platform`, связное)** | Только базовые типы и интринсики | `SimdElement`, `Vec<T, N>`, `Mask<N>`, константы возможностей ЦП, а также типы ядер и интринсики устройства в `core.simd.gpu`. |
| `core.simd.bytes` | **Кольцо 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Высокоуровневое сканирование байтов (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C и вспомогательные функции буферов Base64/Hex. |

:::caution{title="Поддержка исполнения"}
Интерпретатор конструирует и считывает все дорожки `Vec<T, N>` через его
фиксированный массив. Арифметические и редукционные интринсики
используют скалярные регистры. Нативная компиляция также может остановиться при
доказательстве хранения возвращаемого массива. См. разделы конструирования и
редукции ниже.
:::

| Файл | Кольцо | Содержимое |
|---|---|---|
| `mod.vr` | Кольцо 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, арифметика, редукции, сравнения, перестановки, gather/scatter, константы возможностей CPU |
| `gpu.vr` | Кольцо 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, интринсики устройства и разделяемой памяти |
| `bytes.vr` | Кольцо 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, вспомогательные функции Base64/Hex |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Псевдонимы (наиболее часто используемые разрядности) {#aliases-most-commonly-used-widths}

```verum
// 128 бит
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 бит — те же типы элементов, вдвое больше дорожек
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 бит
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Конструирование {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // размножить скаляр
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Массив дорожек приватен. `from_array` принимает ровно `N` элементов типа `T`,
а `to_array` потребляет вектор. `splat` вычисляет свой аргумент один раз и
размножает его на все `N` позиций. Например, интерпретатор сохраняет знаковый
бит отрицательного нуля binary32 в каждой из четырёх дорожек.

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### Арифметика {#arithmetic}

Требует `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, одно округление
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Редукция {#reduction}

Требует `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Многодорожечная арифметика и редукции"}
Скалярная редукция четырёхдорожечного вектора, содержащего `10.0f32`,
`20.0f32`, `30.0f32` и `40.0f32`, не даёт требуемого `100.0f32`. Сложение
четырёхдорожечных векторов, размноженных из `3.0f32` и `4.0f32`, может не
пройти проверку типизированного хранения при чтении результата. Для кода
интерпретатора, которому нужна сумма, извлеките входные данные через
`to_array()` и сложите элементы явно.

На macOS нативный бэкенд может понизить операцию размножения фиксированного
массива. Программа, которая затем читает возвращённый массив через публичный
векторный API, может остановиться при нативном понижении с ошибкой
`UnprovenArrayStorage`.
:::

### Сравнение → `Mask<N>` {#comparison-maskn}

Требует `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Условные операции через маски {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Перестановка (shuffle / permute) {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Выборка / рассеивание (gather / scatter) {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Псевдонимы
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Операция с маской | Поведение |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Все `N` дорожек активны (`true`) |
| `Mask<N>.none() -> Mask<N>` | Ни одна дорожка не активна (`false`) |
| `m.count() -> USize` | Число активных дорожек |
| `m.any() -> Bool` | `true`, если активна хотя бы одна дорожка |
| `m.all_active() -> Bool` | `true`, если активны все дорожки |
| `m.and(other: Mask<N>) -> Mask<N>` | Подорожечное логическое И |
| `m.or(other: Mask<N>) -> Mask<N>` | Подорожечное логическое ИЛИ |
| `m.not() -> Mask<N>` | Подорожечное логическое НЕ |

---

## Флаги возможностей CPU (константы времени компиляции) {#cpu-feature-flags-compile-time-constants}

| Константа | Тип | Условие цели |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Ограничивайте архитектурно-зависимые пути через `@cfg(target_feature = "...")`
(или проверяйте булевы константы во время выполнения или компиляции) и
используйте `load_unaligned` для произвольных срезов (применяйте `load_aligned`
только тогда, когда указатель удовлетворяет `ptr.is_aligned_to(N * T.size)`):

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
    }
    acc.reduce_add()
}
```

Атрибут `@multiversion` разбирается и сохраняется на объявлениях без порождения
мультиверсионных тел или диспетчеризации CPUID во время выполнения, поэтому
функция компилируется в своё единственное написанное тело. Для сборки,
фиксированной на одном наборе инструкций, используйте `@target_feature` — см.
[intrinsics → platform](/ru/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Метаданные SIMT-компиляции, дескрипторы геометрии запуска и интринсики стороны
устройства в `core.simd.gpu` (Кольцо 1).

`GpuBackend` перечисляет **цели компиляции** (`Cuda | Rocm | Metal | Vulkan`),
что намеренно отличается от `core.math.gpu.GPUBackend` (доступность устройства,
включающая `SYCL` и `None`). `GpuDevice` и `GpuBuffer<T>` — это обычные
записи-дескрипторы: `GpuDevice` **не** является объявлением `context`, а
`GpuBuffer<T>` несёт сырые метаданные указателя устройства без методов
выделения или передачи памяти со стороны хоста в `core.simd.gpu`.

### Типы {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` и `GpuBlock` предоставляют публичные (`public`) поля координат;
`GpuDevice`, `GpuConfig` и `GpuBuffer<T>` сохраняют свои поля приватными
(конструируйте `GpuConfig` через приведённые ниже фабричные методы).

### Вспомогательные функции `Grid` и `GpuBlock` {#grid-gpublock-helpers}

| Конструктор / Метод | Сигнатура | Описание |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Одномерная сетка `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Двумерная сетка `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Трёхмерная сетка `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Одномерный блок потоков `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Двумерный блок потоков `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Трёхмерный блок потоков `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Возвращает `self.x * self.y * self.z` |

### Фабрики конфигураций {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 КиБ разделяемой памяти, блок 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (тензорные ядра >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 КиБ разделяемой памяти, блок 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 КиБ разделяемой памяти, блок 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Интринсики потоков (внутри области `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### Интринсики разделяемой памяти {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Пример — определение ядра и конфигурация запуска {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="Память устройства на стороне хоста и запуск ядер"}
`core.simd.gpu` определяет только цели компиляции, геометрию запуска и
интринсики потоков и разделяемой памяти на стороне устройства — он не
предоставляет выделение буферов на стороне хоста (`GpuBuffer` не имеет методов
конструирования и передачи) или синтаксис запуска с тройными угловыми скобками
(`<<<...>>>`, не входящий в `grammar/verum.ebnf`). Низкоуровневые хост-интринсики
памяти GPU, потоков (streams) и графов см. в [`core.intrinsics.gpu`](/ru/docs/stdlib/intrinsics#gpu).
:::

---

## Примитивы сканирования байтов — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Сканирование байтов использует скалярные циклы. Вспомогательные функции
контрольных сумм и кодирования разделяют переносимые реализации из модулей
контрольных сумм и кодирования.

Начинайте `crc32c_update` с нуля и передавайте предыдущий результат при каждом
новом вызове. Кодировщики дописывают данные в `out` и возвращают число
добавленных байтов. Декодирование возвращает это число при успехе.
Некорректный вход оставляет `out` без изменений и возвращает позицию ошибки в
байтах. Используйте стандартный Base64 с выравниванием (`=`) и любой регистр
для шестнадцатеричного ввода.

```verum
// Поиск одного байта
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Поиск любого из набора байтов
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (индекс, индекс-искомого-байта)

// Разделитель HTTP-заголовков (\r\n\r\n или \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Поиск подстроки — скалярный поиск поверх find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Проверка корректности UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Пропуск пробельных / структурных символов JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Кодирование / декодирование Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Кодирование / декодирование Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Сценарии использования:

| Примитив | Применение во фреймворках |
|---|---|
| `find_byte` | Парсер заголовков HTTP/1.1 — поиск `\r\n`, `:`, `;` |
| `find_any_of` | JSON — поиск любого структурного символа (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Определение конца HTTP-заголовков (один вызов) |
| `find_subslice` | Сопоставление префикса маршрутизатора, поиск пути в буфере |
| `is_valid_utf8` | Декодирование текста на сетевой границе |
| `skip_whitespace` | Предварительный проход JSON-парсера |
| `crc32c` | Целостность заголовков QUIC, контрольные суммы блоков БД |
| `base64_encode/decode` | HTTP Basic auth, JWT, двоичный транспорт |
| `hex_encode/decode` | Вывод дайджестов хешей, сетевой формат `bytea` |

## Статус реализации {#implementation-status}

| Уровень | Статус / Состояние | Набор тестов |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — объявлен с публичными операциями над векторами и масками; бэкенд LLVM в настоящее время понижает `SimdExtended` через однодорожечный скалярный откат | — |
| `core.simd.gpu` | `partial` — чистые АТД данных, фабрики конфигураций и объявления интринсиков устройства | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Кольцо 2) | `stable` — переносимое скалярное сканирование байтов, валидация UTF-8, CRC-32C, вспомогательные функции Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` диспетчеризация возможностей CPU во время выполнения | Не реализована — разбирается и сохраняется на объявлениях; компилируется единственное написанное тело | — |

## Перекрёстные ссылки {#cross-references}

- **[math → tensor](/ru/docs/stdlib/math)** — тензорные операции поверх SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/ru/docs/stdlib/intrinsics)** — низкоуровневые функции-интринсики.
- **[Язык → атрибуты](/ru/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
