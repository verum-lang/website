---
sidebar_position: 2
title: simd
description: "Портативний SIMD — Vec<T,N>, Mask<N>, арифметика, редукція, перестановка (shuffle), gather/scatter, GPU."
status: regression-only
locale: "uk"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/uk/docs/stdlib/simd"
---

# `core.simd` — Портативний SIMD {#core-simd-portable-simd}

Векторизовані типи даних із платформенною диспетчеризацією.

:::caution{title="Підтримка виконання"}
Інтерпретатор конструює та зчитує всі доріжки `Vec<T, N>` через
його фіксований масив. Арифметичні інтринсики та інтринсики редукції використовують скалярні
регістри. Нативна компіляція також може зупинятися під час доведення сховища
поверненого масиву. Див. розділи про конструювання та редукцію нижче.
:::

| Файл | Що всередині |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, арифметика, редукція, порівняння, перестановка, gather/scatter, прапорці CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, інтринсики пристрою |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, допоміжні функції Base64/Hex |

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

### Псевдоніми (найчастіше використовувані розрядності) {#aliases-most-commonly-used-widths}

```verum
// 128-бітні
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-бітні — ті самі типи елементів, удвічі більше доріжок
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-бітні
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Конструювання {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // розмножити скаляр
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // вирівняне завантаження
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Масив доріжок є приватним. `from_array` приймає рівно `N` елементів типу
`T`, а `to_array` поглинає вектор. `splat` обчислює свій аргумент
один раз і розмножує його на всі `N` позицій. Наприклад, інтерпретатор
зберігає знаковий біт від'ємного нуля binary32 у кожній із чотирьох доріжок.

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
v.fma(b, c)                             // (self * b) + c, єдине округлення
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Редукція {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Багатодоріжкова арифметика та редукції"}
Скалярна редукція чотиридоріжкового вектора, що містить `10.0f32`,
`20.0f32`, `30.0f32` та `40.0f32`, не дає необхідних
`100.0f32`. Додавання чотиридоріжкових векторів зі значеннями `3.0f32` та `4.0f32` може
провалити типізовану перевірку сховища під час читання результату. У коді для інтерпретатора,
якому потрібна сума, поглиніть вхідні дані через `to_array()` та просумуйте
елементи явно.

На macOS нативний бекенд може знизити операцію розмноження фіксованого масиву.
Програма, що потім читає повернутий масив через публічний векторний API, може
зупинитися під час нативного зниження з помилкою `UnprovenArrayStorage`.
:::

### Порівняння → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Умовні операції через маски {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Перестановка / перемішування {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Збирання / розсіювання (gather / scatter) {#gather-scatter}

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

// Псевдоніми
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| операція маски |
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

## Прапорці можливостей CPU (константи часу компіляції) {#cpu-feature-flags-compile-time-constants}

| константа можливості | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Використовуються з `@cfg` для умовної компіляції:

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

Атрибут `@multiversion` розбирається та зберігається в оголошеннях без
генерації багатоваріантних тіл або диспетчеризації CPUID під час виконання,
тому функція компілюється в єдине написане тіло. Для збірки, фіксованої під
один набір інструкцій, використовуйте `@target_feature` — див.
[інтринсики → platform](/uk/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Примітиви SIMT для функцій `@kernel` та оркестрації пристроїв.

### Типи {#types}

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

### Допоміжні засоби для `Grid` та `GpuBlock` {#grid-gpublock-helpers}

| геометрія запуску |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Фабрики конфігурації {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // визначити й обрати автоматично
```

### Інтринсики потоків (усередині області `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Спільна пам'ять {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Приклад — поелементне додавання векторів {#example-element-wise-vector-addition}

:::caution{title="Рядок запуску нижче не компілюється"}

Усе в цьому блоці розбирається парсером, окрім виклику `<<<…>>>`: тіла
`@kernel` розбираються й перевіряються, тоді як синтаксис запуску з потрійними
кутовими дужками на боці хоста не підтримується.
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

    // ПОМИЛКА КОМПІЛЯЦІЇ: непідтримуваний синтаксис. Запуск із потрійними кутовими дужками (`<<<grid, block>>>`)
    // не входить до `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Примітиви байтового сканування — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Байтові сканери використовують скалярні цикли. Допоміжні функції контрольних сум і кодування поділяють
портативні реалізації з модулями контрольних сум та кодування.

Починайте `crc32c_update` із нуля й передавайте її попередній результат у кожен наступний виклик.
Кодери дописують у кінець `out` і повертають кількість доданих байтів. Декодування
повертає цю кількість у разі успіху. Некоректний вхід залишає `out` без змін і
повертає позицію помилки у байтах. Використовуйте стандартний Base64 із доповненням (`padding`) та
будь-який регістр для шістнадцяткових вхідних даних.

```verum
// Пошук одного байта
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Будь-який із набору байтів
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (індекс, який-байт-знайдено)

// Розділювач HTTP-заголовків (\r\n\r\n або \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Підрядок — двосторонній пошук + блокове SIMD-сканування
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Перевірка коректності UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Пропуск структурних символів / пробілів JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Кодування/декодування Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Шістнадцяткове (Hex) кодування/декодування
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Сценарії використання:

| Примітив | Використання у фреймворках |
|---|---|
| `find_byte` | Парсер заголовків HTTP/1.1 — пошук `\r\n`, `:`, `;` |
| `find_any_of` | JSON — пошук будь-якого структурного символу (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Виявлення кінця HTTP-заголовків (за один виклик) |
| `find_subslice` | Зіставлення префікса маршрутизатора, пошук шляху в буфері |
| `is_valid_utf8` | Декодування тексту на межі мережі |
| `skip_whitespace` | Попередній прохід JSON-парсера |
| `crc32c` | Цілісність заголовків QUIC, контрольні суми блоків БД |
| `base64_encode/decode` | Автентифікація HTTP Basic, JWT, бінарний транспорт |
| `hex_encode/decode` | Відображення дайджестів гешів, дротовий формат bytea |

## Стан реалізації {#implementation-status}

| Шар | Стан |
|---|---|
| Типи `Vec<T, N>` / `Mask<N>` | Оголошено з публічними операціями над векторами та масками (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Блоки `implement SimdElement` для всіх цілих і дійсних примітивів | Реалізовано |
| Оголошення `@intrinsic("simd_*")` | Оголошено, включно з `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Зниження в бекенді LLVM до векторних операцій `<N x T>`** | **Односмуговий скалярний відкат** — `SimdExtended` знижується до скалярних операцій `f64`, оскільки дротовий формат VBC не передає тип елемента `T` та кількість смуг `N`; багатосмугові векторні записи аварійно завершуються замість мовчазного відкидання |
| Диспетчеризація можливостей CPU під час виконання `@multiversion` | Не реалізовано (лише розбір атрибута; компілюється єдине написане тіло) |
| Резервна реалізація SWAR для цільових платформ без SIMD | Не реалізовано (скалярні байтові цикли в `core.simd.bytes`) |
| Високорівневі помічники байтового сканування (`core.simd.bytes`) | Реалізовано за допомогою портативних скалярних циклів |

## Перехресні посилання {#cross-references}

- **[math → tensor](/uk/docs/stdlib/math)** — тензорні операції, побудовані поверх SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/uk/docs/stdlib/intrinsics)** — низькорівневі інтринсик-функції.
- **[Мова → атрибути](/uk/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
