---
sidebar_position: 2
title: simd
description: "Портативний SIMD — Vec<T,N>, Mask<N>, арифметика, редукція, перестановка (shuffle), gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes має статус stable в інтерпретаторі, а core-tests/simd/gpu має часткове покриття в інтерпретаторі для типів метаданих; апаратне зниження векторів і доведення розміщення масивів, що повертаються у нативному виконанні, відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/uk/docs/stdlib/simd"
---

# `core.simd` — Портативний SIMD {#core-simd-portable-simd}

Векторизовані типи даних із платформенною диспетчеризацією, метадані та
інтринсики ядер GPU, а також портативні допоміжні функції сканування байтів.

### Вибір поверхні SIMD {#choosing-a-simd-surface}

| Потреба | Модуль | Чому |
|---|---|---|
| Пошук байтів, перевірки UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Переносні побайтові процедури зі стабільним покриттям в інтерпретаторі |
| Переносні векторні доріжки фіксованої ширини та маски | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Подоріжкова арифметика, перестановки, порівняння та редукції |
| Метадані й інтринсики пристрою/сітки/буферів GPU | `core.simd.gpu` | Геометрія запуску ядер (`Grid`, `GpuBlock`) і дескриптори буферів |
| Високорівнева лінійна алгебра або тензори | [`core.math`](./math.md) (`linalg`, `tensor`) | Матричні розклади, представлення з кроком (strided) та автоматичне диференціювання |

## Швидкий старт {#quick-start}

Почніть із `core.simd.bytes` для переносних контрольних сум і кодеків буферів:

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

### Кільцеве розшарування {#ring-layering}

| Модуль | Кільце | Залежності | Вміст |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Кільце 1 (`platform`, зв'язне)** | Лише базовий шар та інтринсики | `SimdElement`, `Vec<T, N>`, `Mask<N>`, константи можливостей CPU, а також типи ядер та інтринсики пристрою `core.simd.gpu`. |
| `core.simd.bytes` | **Кільце 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Високорівневе сканування байтів (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C та допоміжні функції буферів Base64/Hex. |

:::caution{title="Підтримка виконання"}
Інтерпретатор конструює та зчитує всі доріжки `Vec<T, N>` через
його фіксований масив. Арифметичні інтринсики та інтринсики редукції використовують скалярні
регістри. Нативна компіляція також може зупинятися під час доведення сховища
поверненого масиву. Див. розділи про конструювання та редукцію нижче.
:::

| Файл | Кільце | Що всередині |
|---|---|---|
| `mod.vr` | Кільце 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, арифметика, редукція, порівняння, перестановка, gather/scatter, константи можливостей CPU |
| `gpu.vr` | Кільце 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, інтринсики пристрою та спільної пам'яті |
| `bytes.vr` | Кільце 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, допоміжні функції Base64/Hex |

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

### Псевдоніми (найчастіше вживані ширини) {#aliases-most-commonly-used-widths}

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
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // розмноження скаляра на всі доріжки
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Масив доріжок є приватним. `from_array` приймає рівно `N` елементів типу
`T`, а `to_array` споживає вектор. `splat` обчислює свій аргумент
один раз і розсилає його на всі `N` позицій. Наприклад, інтерпретатор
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

Вимагає `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, одне округлення
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Редукція {#reduction}

Вимагає `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Багатодоріжкова арифметика та редукції"}
Скалярна редукція чотиридоріжкового вектора, що містить `10.0f32`,
`20.0f32`, `30.0f32` та `40.0f32`, не дає очікуваних `100.0f32`. Додавання
чотиридоріжкових трансляцій `3.0f32` та `4.0f32` може провалити типізовану
перевірку сховища під час читання результату. Для коду інтерпретатора,
якому потрібна сума, споживайте вхід через `to_array()` і накопичуйте
елементи явно.

На macOS нативний бекенд може понизити операцію трансляції фіксованого масиву.
Програма, яка потім зчитує повернутий масив через публічний векторний API, може
зупинитися під час нативного пониження з помилкою `UnprovenArrayStorage`.
:::

### Порівняння → `Mask<N>` {#comparison-maskn}

Вимагає `T: SimdElement + Ord`:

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

### Перестановка / пермутація {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Збирання / розкидання (gather / scatter) {#gather-scatter}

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

| Операція маски | Поведінка |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Усі `N` доріжок активні (`true`) |
| `Mask<N>.none() -> Mask<N>` | Жодна доріжка не активна (`false`) |
| `m.count() -> USize` | Кількість активних доріжок |
| `m.any() -> Bool` | `true`, якщо активна принаймні одна доріжка |
| `m.all_active() -> Bool` | `true`, якщо активна кожна доріжка |
| `m.and(other: Mask<N>) -> Mask<N>` | Подоріжкове логічне І |
| `m.or(other: Mask<N>) -> Mask<N>` | Подоріжкове логічне АБО |
| `m.not() -> Mask<N>` | Подоріжкове логічне НІ |

---

## Прапорці можливостей CPU (константи часу компіляції) {#cpu-feature-flags-compile-time-constants}

| Константа | Тип | Цільова умова |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Обмежуйте архітектурно-специфічні шляхи за допомогою `@cfg(target_feature = "...")` (або перевіряйте булеві константи під час виконання/компіляції) і використовуйте `load_unaligned` для довільних зрізів (використовуйте `load_aligned` лише тоді, коли вказівник задовольняє `ptr.is_aligned_to(N * T.size)`):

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

Атрибут `@multiversion` розбирається і зберігається на оголошеннях без
генерації кількаверсійних тіл або диспетчеризації CPUID під час виконання, тож функція
компілюється у своє єдине написане тіло. Для збірки, фіксованої на одному наборі інструкцій,
використовуйте `@target_feature` — див.
[інтринсики → платформа](/uk/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Метадані компіляції SIMT, дескриптори геометрії запуску та інтринсики
боку пристрою в `core.simd.gpu` (Кільце 1).

`GpuBackend` перелічує **цілі компіляції** (`Cuda | Rocm | Metal | Vulkan`),
що навмисно відрізняється від `core.math.gpu.GPUBackend` (доступність
пристроїв, яка включає `SYCL` і `None`). `GpuDevice` та `GpuBuffer<T>`
є звичайними записами-дескрипторами — `GpuDevice` **не** є оголошенням
`context`, а `GpuBuffer<T>` несе метадані сирого вказівника пристрою без
хостових методів виділення чи передавання в `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` і `GpuBlock` відкривають `public`-поля координат; `GpuDevice`, `GpuConfig` і `GpuBuffer<T>` залишають свої поля приватними (конструюйте `GpuConfig` за допомогою його фабричних методів нижче).

### Допоміжні методи `Grid` і `GpuBlock` {#grid-gpublock-helpers}

| Конструктор / Метод | Сигнатура | Опис |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1D-сітка `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2D-сітка `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3D-сітка `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1D-блок потоків `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2D-блок потоків `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3D-блок потоків `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Повертає `self.x * self.y * self.z` |

### Фабрики конфігурацій {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 КіБ спільної, блок 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (тензорні ядра >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 КіБ спільної, блок 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 КіБ спільної, блок 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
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

### Інтринсики спільної пам'яті {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Приклад — визначення ядра та конфігурація запуску {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Пам'ять пристрою на боці хоста та запуск ядер"}
`core.simd.gpu` визначає лише цілі компіляції, геометрію запуску та
інтринсики потоків/спільної пам'яті на боці пристрою — він не надає
хостового виділення буферів (`GpuBuffer` не має конструкторів або методів
передавання) чи синтаксису запуску з потрійними кутовими дужками (`<<<...>>>`,
що не входить до `grammar/verum.ebnf`). Щодо низькорівневих інтринсиків
пам'яті GPU на хості, потоків та графів див.
[`core.intrinsics.gpu`](/uk/docs/stdlib/intrinsics#gpu).
:::

---

## Примітиви сканування байтів — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Сканування байтів використовує скалярні цикли. Допоміжні функції контрольних сум
та кодування поділяють переносні реалізації в модулях контрольних сум і кодування.

Починайте `crc32c_update` із нуля і передавайте його попередній результат у кожен
новий виклик. Кодери дописують у `out` і повертають кількість доданих байтів.
Декодування повертає цю кількість у разі успіху. Некоректне введення залишає `out`
незмінним і повертає позицію помилки, виміряну в байтах. Використовуйте
стандартний Base64 із вирівнюванням (`=`) та будь-який регістр для шістнадцяткового
введення.

```verum
// Пошук одного байта
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Будь-який із багатьох байтів
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (індекс, який саме символ)

// Термінатор заголовків HTTP (\r\n\r\n або \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Підрядок — скалярний пошук поверх find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Валідація UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Пропуск структурних символів / пробілів JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Кодування/декодування Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Шістнадцяткове кодування/декодування
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Сценарії використання:

| Примітив | Використання у фреймворку |
|---|---|
| `find_byte` | Парсер заголовків HTTP/1.1 — пошук `\r\n`, `:`, `;` |
| `find_any_of` | JSON — пошук будь-якого структурного символу (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Виявлення кінця заголовків HTTP (одним викликом) |
| `find_subslice` | Зіставлення префікса маршрутизатора, пошук шляху в буфері |
| `is_valid_utf8` | Декодування тексту на межі мережі |
| `skip_whitespace` | Попередній прохід парсера JSON |
| `crc32c` | Цілісність заголовків QUIC, контрольні суми блоків БД |
| `base64_encode/decode` | HTTP Basic автентифікація, JWT, двійковий транспорт |
| `hex_encode/decode` | Відображення дайджестів хешу, дротовий формат bytea |

## Статус реалізації {#implementation-status}

| Шар | Статус / Стан | Набір тестів |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — оголошено з публічними векторними/масковими операціями; бекенд LLVM наразі понижує `SimdExtended` через однодоріжковий скалярний запасний шлях | — |
| `core.simd.gpu` | `partial` — АТД суто даних, фабрики конфігурацій та оголошення інтринсиків пристрою | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Кільце 2) | `stable` — переносне скалярне сканування байтів, валідація UTF-8, CRC-32C, допоміжні функції Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Диспетчеризація можливостей CPU часу виконання `@multiversion` | Не реалізовано — розбирається і зберігається на оголошеннях; компілюється одне написане тіло | — |

## Перехресні посилання {#cross-references}

- **[math → tensor](/uk/docs/stdlib/math)** — тензорні операції, побудовані поверх SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/uk/docs/stdlib/intrinsics)** — низькорівневі функції-інтринсики.
- **[Мова → атрибути](/uk/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
