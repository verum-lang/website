---
sidebar_position: 2
title: simd
description: "Портативный SIMD — Vec<T,N>, Mask<N>, арифметика, редукции, перестановки (shuffle), gather/scatter, GPU."
status: regression-only
locale: "ru"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/ru/docs/stdlib/simd"
---

# `core.simd` — портативный SIMD {#core-simd-portable-simd}

Векторизованные типы данных с платформенной диспетчеризацией.

:::caution{title="Поддержка исполнения"}
Интерпретатор конструирует и считывает все дорожки `Vec<T, N>` через его
фиксированный массив. Арифметические и редукционные интринсики
используют скалярные регистры. Нативная компиляция также может остановиться при
доказательстве хранения возвращаемого массива. См. разделы конструирования и
редукции ниже.
:::

| Файл | Содержимое |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, арифметика, редукции, сравнения, перестановки, gather/scatter, флаги CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, интринсики устройства |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, вспомогательные функции Base64/Hex |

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

### Псевдонимы (наиболее часто используемые ширины) {#aliases-most-commonly-used-widths}

```verum
// 128-битные
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-битные — те же типы элементов, вдвое больше дорожек
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-битные
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Конструирование {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // широковещательный скаляр
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // выровненная загрузка
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Массив дорожек является приватным. `from_array` принимает ровно `N` элементов
типа `T`, а `to_array` поглощает вектор. `splat` вычисляет свой аргумент один
раз и рассылает его во все `N` позиций. Например, интерпретатор сохраняет
знаковый бит отрицательного нуля binary32 в каждой из четырёх дорожек.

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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, одно округление
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Редукция {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Многодорожечная арифметика и редукции"}
Скалярная редукция четырёхдорожечного вектора, содержащего `10.0f32`,
`20.0f32`, `30.0f32` и `40.0f32`, не даёт требуемого значения `100.0f32`.
Сложение четырёхдорожечных трансляций `3.0f32` и `4.0f32` может провалить
проверку типизированного хранилища при чтении результата. Для кода под
интерпретатор, которому нужна сумма, извлеките элементы через `to_array()` и
накопите их явно.

В macOS нативный бэкенд может понижать операцию трансляции фиксированного
массива. Программа, которая затем читает возвращённый массив через публичный
векторный API, может остановиться при нативном понижении с ошибкой
`UnprovenArrayStorage`.
:::

### Сравнение → `Mask<N>` {#comparison-mask}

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

### Выборка / распределение (gather / scatter) {#gather-scatter}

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

| операция над маской |
|---|
| `Mask<N>.all()` |
| `Mask<N>.none()` |
| `m.count() -> USize` |
| `m.any() -> Bool` |
| `m.all_active() -> Bool` |
| `m.and(other)` |
| `m.or(other)` |
| `m.not()` |


---

## Флаги возможностей CPU (константы времени компиляции) {#cpu-feature-flags-compile-time-constants}

| константа возможности | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Используются с `@cfg` для условной компиляции:

```verum
@cfg(HAS_AVX2)
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0);
    for chunk in (0..a.len()).step_by(8) {
        let va = Vec8f.load_aligned(&a[chunk]);
        let vb = Vec8f.load_aligned(&b[chunk]);
        acc = va.fma(vb, acc);
    }
    acc.reduce_add()
}
```

Атрибут `@multiversion` разбирается парсером и сохраняется на объявлениях, не
порождая многоверсионных тел и диспетчеризации CPUID во время выполнения,
поэтому функция компилируется в своё единственное написанное тело. Для сборки,
привязанной к одному набору инструкций, используйте `@target_feature` — см.
[интринсики → платформа](/ru/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

SIMT-примитивы для функций `@kernel` и оркестрации устройств.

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Вспомогательные функции `Grid` и `GpuBlock` {#grid-gpublock-helpers}

| геометрия запуска |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Фабрики конфигураций {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // определить и выбрать автоматически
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

### Разделяемая память {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Пример — поэлементное сложение векторов {#example-element-wise-vector-addition}

:::caution{title="Строка запуска ниже не компилируется"}

Всё в этом блоке разбирается парсером, кроме вызова `<<<…>>>`: тела `@kernel`
разбираются и проверяются, тогда как синтаксис запуска с тройными угловыми
скобками на стороне хоста не поддерживается.
:::

```verum
@kernel
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn main() using [GpuDevice] {
    let cfg = GpuConfig.auto();
    let a = GpuBuffer.from_slice(&[1.0, 2.0, 3.0, 4.0]);
    let b = GpuBuffer.from_slice(&[10.0, 20.0, 30.0, 40.0]);
    let mut c = GpuBuffer<Float>.allocate(4);

    // ОШИБКА КОМПИЛЯЦИИ: неподдерживаемый синтаксис. Запуск с тройными угловыми
    // скобками (`<<<grid, block>>>`) не входит в `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Примитивы сканирования байтов — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Сканирование байтов использует скалярные циклы. Вспомогательные функции
контрольных сумм и кодирования разделяют переносимые реализации из модулей
контрольных сумм и кодирования.

Начинайте `crc32c_update` с нуля и передавайте предыдущий результат в каждый
следующий вызов. Кодировщики дописывают данные в `out` и возвращают число
добавленных байтов. Декодирование при успехе возвращает это количество.
Некорректный вход оставляет `out` без изменений и возвращает позицию ошибки,
измеренную в байтах. Используйте стандартный Base64 с дополнением и любой
регистр для шестнадцатеричного ввода.

```verum
// Поиск одного байта
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Любой из нескольких байтов
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (индекс, номер-искомого-байта)

// Завершитель HTTP-заголовков (\r\n\r\n или \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Подстрока — алгоритм Two-Way + блочное SIMD-сканирование
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Валидация UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Пропуск структурных символов / пробельных символов JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Кодирование и декодирование Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Кодирование и декодирование Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Сценарии применения:

| Примитив | Применение во фреймворках |
|---|---|
| `find_byte` | Парсер заголовков HTTP/1.1 — поиск `\r\n`, `:`, `;` |
| `find_any_of` | JSON — поиск любого структурного символа (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Определение конца HTTP-заголовков (за один вызов) |
| `find_subslice` | Сопоставление префикса маршрутизатора, поиск пути в буфере |
| `is_valid_utf8` | Декодирование текста на сетевой границе |
| `skip_whitespace` | Предварительный проход JSON-парсера |
| `crc32c` | Целостность заголовков QUIC, контрольные суммы блоков БД |
| `base64_encode/decode` | HTTP Basic-аутентификация, JWT, бинарный транспорт |
| `hex_encode/decode` | Отображение хэш-дайджестов, формат передачи bytea |

## Статус реализации {#implementation-status}

| Слой | Состояние |
|---|---|
| Типы `Vec<T, N>` / `Mask<N>` | Объявлены с публичными операциями над векторами и масками (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Блоки `implement` `SimdElement` для всех целочисленных и вещественных примитивов | Реализовано |
| Объявления `@intrinsic("simd_*")` | Объявлено, включая `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Понижение в бэкенде LLVM до векторных операций `<N x T>`** | **Однополосный скалярный откат** — `SimdExtended` понижается до скалярных операций `f64`, поскольку сетевой формат VBC не переносит тип элемента `T` и число полос `N`; многополосные векторные записи аварийно завершаются вместо молчаливого отбрасывания |
| Диспетчеризация возможностей CPU времени выполнения `@multiversion` | Не реализовано (только разбор атрибута; компилируется единственное написанное тело) |
| Запасная реализация SWAR для целей без SIMD | Не реализовано (скалярные циклы по байтам в `core.simd.bytes`) |
| Высокоуровневые помощники сканирования байтов (`core.simd.bytes`) | Реализовано на переносимых скалярных циклах |

## Перекрёстные ссылки {#cross-references}

- **[math → тензоры](/ru/docs/stdlib/math)** — тензорные операции, построенные поверх SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/ru/docs/stdlib/intrinsics)** — более низкоуровневые функции-интринсики.
- **[Язык → атрибуты](/ru/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
