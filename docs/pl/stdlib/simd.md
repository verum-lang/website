---
sidebar_position: 2
title: simd
description: "Przenośne SIMD — Vec<T,N>, Mask<N>, arytmetyka, redukcja, tasowanie (shuffle), gather/scatter, GPU."
status: regression-only
locale: "pl"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/pl/docs/stdlib/simd"
---

# `core.simd` — przenośne SIMD {#core-simd-portable-simd}

Wektoryzowane typy danych z wyborem implementacji dla danej platformy.

:::caution{title="Wsparcie wykonawcze"}
Interpreter konstruuje i odczytuje wszystkie tory (lanes) typu `Vec<T, N>` za pośrednictwem
jego tablicy o stałym rozmiarze. Operacje wbudowane arytmetyki i redukcji korzystają z rejestrów
skalarnych. Kompilacja natywna może również zatrzymać się podczas dowodzenia pamięci dla
zwróconej tablicy. Zobacz sekcje poświęcone konstrukcji i redukcji poniżej.
:::

| Plik | Zawartość |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, arytmetyka, redukcja, porównania, tasowanie, gather/scatter, flagi CPU |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, operacje wbudowane urządzenia |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, pomocniki Base64/Hex |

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

### Aliasy (najczęściej używane szerokości) {#aliases-most-commonly-used-widths}

```verum
// 128-bitowe
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bitowe — te same typy elementów, dwa razy więcej torów
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-bitowe
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### Konstrukcja {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // rozgłoś skalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // wyrównane
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

Tablica torów jest prywatna. `from_array` przyjmuje dokładnie `N` elementów typu
`T`, a `to_array` konsumuje wektor. `splat` oblicza swój argument
raz i rozgłasza go na wszystkie `N` pozycji. Na przykład interpreter
zachowuje bit znaku ujemnego zera binary32 na każdym z czterech torów.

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

### Arytmetyka {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, pojedyncze zaokrąglenie
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Redukcja {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Arytmetyka i redukcje wielotorowe"}
Skalarna redukcja czterotorowego wektora zawierającego `10.0f32`,
`20.0f32`, `30.0f32` i `40.0f32` nie daje wymaganego wyniku
`100.0f32`. Dodawanie czterotorowych rozgłoszeń wartości `3.0f32` i `4.0f32` może
zawieść na typowanym sprawdzeniu pamięci podczas odczytu wyniku. W kodzie interpretera,
który potrzebuje sumy, skonsumuj wejście przez `to_array()` i zsumuj
elementy jawnie.

W systemie macOS backend natywny potrafi obniżyć (lower) operację rozgłaszania tablicy o stałym rozmiarze.
Program, który następnie odczytuje zwróconą tablicę przez publiczne API wektorowe, może
zatrzymać się podczas obniżania natywnego z błędem `UnprovenArrayStorage`.
:::

### Porównanie → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Operacje warunkowe za pomocą masek {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Tasowanie / permutacja {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Zbieranie / rozpraszanie (gather / scatter) {#gather-scatter}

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

// Aliasy
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| operacja na masce |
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

## Flagi funkcji CPU (stałe czasu kompilacji) {#cpu-feature-flags-compile-time-constants}

| stała zdolności | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Używane z `@cfg` do kompilacji warunkowej:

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

Atrybut `@multiversion` jest parsowany i zachowywany na deklaracjach bez
emitowania wielowersyjnych ciał ani wyboru przez CPUID w czasie wykonania, więc funkcja
kompiluje się do swojego pojedynczego zapisanego ciała. Aby zbudować kod dla jednego ustalonego zestawu instrukcji,
użyj `@target_feature` — zobacz
[operacje wbudowane → platforma](/pl/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Prymitywy SIMT dla funkcji `@kernel` i orkiestracji urządzeń.

### Typy {#types}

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

### Pomocniki Grid i GpuBlock {#grid-gpublock-helpers}

| geometria uruchomienia |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Fabryki konfiguracji {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // wykryj i wybierz automatycznie
```

### Operacje wbudowane wątków (wewnątrz zakresu `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Pamięć współdzielona {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Przykład — dodawanie wektorów element po elemencie {#example-element-wise-vector-addition}

:::caution{title="Poniższy wiersz uruchomienia nie kompiluje się"}

Wszystko w tym bloku parsuje się poza wywołaniem `<<<…>>>`: ciała `@kernel`
są parsowane i sprawdzane, natomiast składnia uruchomienia z potrójnym nawiasem kątowym po stronie hosta
nie jest obsługiwana.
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

    // BŁĄD KOMPILACJI: nieobsługiwana składnia. Wywołanie z potrójnym nawiasem (`<<<grid, block>>>`)
    // nie jest częścią `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## Prymitywy skanowania bajtów — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Operacje skanowania bajtów korzystają z pętli skalarnych. Pomocniki sum kontrolnych i kodowania współdzielą
przenośne implementacje w modułach sum kontrolnych oraz kodowania.

Rozpocznij `crc32c_update` od zera i przekazuj poprzedni wynik do każdego kolejnego wywołania.
Kodery dopisują do `out` i zwracają liczbę dodanych bajtów. Dekodowanie
zwraca tę liczbę przy powodzeniu. Zniekształcone dane wejściowe pozostawiają `out` bez zmian i
zwracają pozycję błędu mierzoną w bajtach. Stosuj standardowe kodowanie Base64 z dopełnieniem (padding) oraz
dowolną wielkość liter dla wejścia szesnastkowego.

```verum
// Wyszukiwanie pojedynczego bajtu
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Dowolny z wielu bajtów
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indeks, który-igła)

// Terminator nagłówków HTTP (\r\n\r\n lub \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Podciąg — wyszukiwanie dwukierunkowe + skanowanie blokowe SIMD
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Walidacja UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Pomijanie znaków strukturalnych JSON / białych znaków
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Kodowanie/dekodowanie Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Kodowanie/dekodowanie Hex
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Przypadki użycia:

| Prymityw | Zastosowanie we frameworku |
|---|---|
| `find_byte` | Parser nagłówków HTTP/1.1 — znajdowanie `\r\n`, `:`, `;` |
| `find_any_of` | JSON — znajdowanie dowolnego znaku strukturalnego (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Wykrywanie końca nagłówków HTTP (pojedyncze wywołanie) |
| `find_subslice` | Dopasowywanie prefiksu routera, szukanie ścieżki w buforze |
| `is_valid_utf8` | Dekodowanie tekstu na granicy sieci |
| `skip_whitespace` | Przebieg wstępny parsera JSON |
| `crc32c` | Integralność nagłówków QUIC, sumy kontrolne bloków DB |
| `base64_encode/decode` | Uwierzytelnianie HTTP Basic, JWT, transport binarny |
| `hex_encode/decode` | Wyświetlanie skrótów kryptograficznych, format sieciowy bytea |

## Status implementacji {#implementation-status}

| Warstwa | Stan |
|---|---|
| Typy `Vec<T, N>` / `Mask<N>` | Zadeklarowane z publicznymi operacjami wektorowymi i maskowymi (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| Bloki `implement` protokołu `SimdElement` dla wszystkich prymitywów int/float | Zaimplementowane |
| Deklaracje `@intrinsic("simd_*")` | Zadeklarowane, w tym `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **Obniżanie w backendzie LLVM do operacji wektorowych `<N x T>`** | **Zapasowy tryb skalarny dla pojedynczego toru** — `SimdExtended` obniża się do skalarnych operacji zapasowych `f64`, ponieważ format przesyłu VBC nie przenosi typu elementu `T` ani liczby torów `N`; wielotorowe zapisy wektorowe przerywają wykonanie zamiast po cichu gubić zapisy |
| Wybór funkcji CPU w czasie wykonania przez `@multiversion` | Niezaimplementowane (tylko sparsowany atrybut; kompilowane jest pojedyncze zapisane ciało) |
| Tryb zapasowy SWAR dla celów bez SIMD | Niezaimplementowane (skalarne pętle bajtowe w `core.simd.bytes`) |
| Wysokopoziomowe pomocniki skanowania bajtów (`core.simd.bytes`) | Zaimplementowane za pomocą przenośnych pętli skalarnych |

## Odsyłacze {#cross-references}

- **[matematyka → tensory](/pl/docs/stdlib/math)** — operacje tensorowe zbudowane na SIMD/GPU.
- **[operacje wbudowane → simd / gpu / lowlevel](/pl/docs/stdlib/intrinsics)** — funkcje wbudowane niższego poziomu.
- **[Język → atrybuty](/pl/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
