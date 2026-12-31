---
sidebar_position: 2
title: simd
description: "Przenośne SIMD — Vec<T,N>, Mask<N>, arytmetyka, redukcja, tasowanie (shuffle), gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes ma status stable w interpreterze, a core-tests/simd/gpu ma częściowe pokrycie w interpreterze dla typów metadanych; sprzętowe obniżanie wektorów oraz dowody pamięci zwracanych tablic natywnych pozostają śledzone."
locale: "pl"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/pl/docs/stdlib/simd"
---

# `core.simd` — Przenośne SIMD {#core-simd-portable-simd}

Wektoryzowane typy danych z wyborem implementacji dla danej platformy, metadane
i funkcje wewnętrzne jąder GPU oraz przenośne funkcje pomocnicze skanowania bajtów.

### Wybór powierzchni SIMD {#choosing-a-simd-surface}

| Potrzeba | Moduł | Dlaczego |
|---|---|---|
| Wyszukiwanie bajtów, walidacja UTF-8, CRC-32C, Base64/Hex | `core.simd.bytes` | Przenośne procedury na poziomie bajtów ze stabilnym pokryciem w interpreterze |
| Przenośne tory wektorowe o stałej szerokości i maski | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Arytmetyka na torach, tasowanie (shuffle), porównania i redukcje |
| Metadane i funkcje wewnętrzne urządzeń/siatek/buforów GPU | `core.simd.gpu` | Geometria uruchamiania jąder (`Grid`, `GpuBlock`) oraz deskryptory buforów |
| Wysokopoziomowa algebra liniowa lub tensory | [`core.math`](./math.md) (`linalg`, `tensor`) | Rozkłady macierzy, widoki z krokiem (strided) oraz automatyczne różniczkowanie |

## Szybki start {#quick-start}

Zacznij od `core.simd.bytes` dla przenośnych sum kontrolnych i kodeków buforowych:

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

### Warstwy pierścieniowe {#ring-layering}

| Moduł | Pierścień | Zależności | Zawartość |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Pierścień 1 (`platform`, spójny)** | Wyłącznie podstawy i funkcje wewnętrzne | `SimdElement`, `Vec<T, N>`, `Mask<N>`, stałe cech CPU oraz typy jąder i funkcje wewnętrzne urządzeń `core.simd.gpu`. |
| `core.simd.bytes` | **Pierścień 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | Wysokopoziomowe skanowanie bajtów (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C oraz pomocniki buforów Base64/Hex. |

:::caution{title="Wsparcie wykonawcze"}
Interpreter konstruuje i odczytuje wszystkie tory (lanes) typu `Vec<T, N>` za
pośrednictwem jego tablicy o stałym rozmiarze. Operacje wbudowane arytmetyki i
redukcji korzystają z rejestrów skalarnych. Kompilacja natywna może również
zatrzymać się podczas dowodzenia pamięci dla zwracanej tablicy. Zobacz sekcje
poświęcone konstrukcji i redukcji poniżej.
:::

| Plik | Pierścień | Zawartość |
|---|---|---|
| `mod.vr` | Pierścień 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, arytmetyka, redukcja, porównania, tasowanie, gather/scatter, stałe cech CPU |
| `gpu.vr` | Pierścień 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, funkcje wewnętrzne urządzeń i pamięci współdzielonej |
| `bytes.vr` | Pierścień 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, pomocniki Base64/Hex |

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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

Tablica torów jest prywatna. `from_array` przyjmuje dokładnie `N` elementów typu
`T`, a `to_array` konsumuje wektor. `splat` ewaluuje swój argument raz i
rozgłasza go na wszystkie `N` pozycji. Na przykład interpreter zachowuje bit
znaku ujemnego zera binary32 na każdym z czterech torów.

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

Wymaga `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, pojedyncze zaokrąglenie
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Redukcja {#reduction}

Wymaga `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Arytmetyka wielotorowa i redukcje"}
Skalarna redukcja czterotorowego wektora zawierającego `10.0f32`,
`20.0f32`, `30.0f32` i `40.0f32` nie zwraca wymaganego `100.0f32`. Dodawanie
czterotorowych rozgłoszeń wartości `3.0f32` i `4.0f32` może nie przejść
typowanego sprawdzenia pamięci podczas odczytu wyniku. W kodzie interpretera
wymagającym sumy skonsumuj wejście przez `to_array()` i zsumuj elementy jawnie.

Na macOS backend natywny potrafi obniżyć operację rozgłoszenia na tablicy o
stałym rozmiarze. Program, który następnie odczytuje zwróconą tablicę przez
publiczne API wektora, może zatrzymać się podczas natywnego obniżania z
błędem `UnprovenArrayStorage`.
:::

### Porównania → `Mask<N>` {#comparison-maskn}

Wymaga `T: SimdElement + Ord`:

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

### Gather / scatter {#gather-scatter}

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

| Operacja na masce | Zachowanie |
|---|---|
| `Mask<N>.all() -> Mask<N>` | Wszystkie `N` torów aktywnych (`true`) |
| `Mask<N>.none() -> Mask<N>` | Żaden tor nieaktywny (`false`) |
| `m.count() -> USize` | Liczba aktywnych torów |
| `m.any() -> Bool` | `true`, jeśli co najmniej jeden tor jest aktywny |
| `m.all_active() -> Bool` | `true`, jeśli każdy tor jest aktywny |
| `m.and(other: Mask<N>) -> Mask<N>` | Logiczne AND po torach |
| `m.or(other: Mask<N>) -> Mask<N>` | Logiczne OR po torach |
| `m.not() -> Mask<N>` | Logiczne NOT po torach |

---

## Flagi cech CPU (stałe czasu kompilacji) {#cpu-feature-flags-compile-time-constants}

| Stała | Typ | Warunek platformy docelowej |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Bramkuj ścieżki specyficzne dla architektury za pomocą `@cfg(target_feature = "...")`
(lub sprawdzaj stałe logiczne w czasie wykonania/kompilacji) i używaj `load_unaligned`
na dowolnych wycinkach (używaj `load_aligned` wyłącznie wtedy, gdy wskaźnik spełnia
warunek `ptr.is_aligned_to(N * T.size)`):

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

Atrybut `@multiversion` jest parsowany i zachowywany na deklaracjach bez
emitowania wielowersyjnych ciał ani dynamicznej dyspozycji CPUID w czasie
wykonania, więc funkcja kompiluje się do swojego pojedynczego zapisanego ciała.
Dla kompilacji przypiętej do jednego zestawu instrukcji użyj `@target_feature`
— zobacz [intrinsics → platform](/pl/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

Metadane kompilacji SIMT, deskryptory geometrii uruchamiania oraz funkcje
wewnętrzne po stronie urządzenia w `core.simd.gpu` (Pierścień 1).

`GpuBackend` wymienia **cele kompilacji** (`Cuda | Rocm | Metal | Vulkan`),
co celowo odróżnia się od `core.math.gpu.GPUBackend` (dostępności urządzenia,
która obejmuje także `SYCL` i `None`). `GpuDevice` i `GpuBuffer<T>` są zwykłymi
rekordami deskryptorów — `GpuDevice` **nie** jest deklaracją `context`, a
`GpuBuffer<T>` przechowuje surowe metadane wskaźnika urządzenia bez metod
alokacji czy transferu po stronie hosta w `core.simd.gpu`.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` i `GpuBlock` udostępniają pola współrzędnych jako `public`; `GpuDevice`, `GpuConfig` oraz `GpuBuffer<T>` zachowują swoje pola jako prywatne (konstruuj `GpuConfig` poprzez poniższe metody fabryczne).

### Pomocniki `Grid` i `GpuBlock` {#grid-gpublock-helpers}

| Konstruktor / Metoda | Sygnatura | Opis |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | Siatka 1D `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | Siatka 2D `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | Siatka 3D `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | Blok wątków 1D `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | Blok wątków 2D `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | Blok wątków 3D `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Zwraca `self.x * self.y * self.z` |

### Fabryki konfiguracji {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB współdzielonej, blok 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (rdzenie tensorowe >= SM 70, kopia async >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB współdzielonej, blok 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB współdzielonej, blok 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Funkcje wewnętrzne wątków (wewnątrz zakresu `@device(gpu)`) {#thread-intrinsics-inside-device-gpu-scope}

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

### Funkcje wewnętrzne pamięci współdzielonej {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Przykład — definicja jądra i konfiguracja uruchomienia {#example-kernel-definition-and-launch-configuration}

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

:::note{title="Pamięć urządzenia po stronie hosta i wywoływanie jąder"}
`core.simd.gpu` definiuje wyłącznie cele kompilacji, geometrię uruchamiania
oraz funkcje wewnętrzne wątków i pamięci współdzielonej po stronie urządzenia —
nie udostępnia alokacji buforów po stronie hosta (`GpuBuffer` nie ma metod
konstrukcyjnych ani transferu) ani składni uruchamiania potrójnymi nawiasami
kątowymi (`<<<...>>>`, która nie należy do `grammar/verum.ebnf`). Niskopoziomowe
funkcje wewnętrzne pamięci GPU, strumieni i grafów po stronie hosta opisano w
[`core.intrinsics.gpu`](/pl/docs/stdlib/intrinsics#gpu).
:::

---

## Prymitywy skanowania bajtów — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

Funkcje skanowania bajtów korzystają z pętli skalarnych. Pomocniki sum
kontrolnych i kodowania współdzielą przenośne implementacje w modułach sum
kontrolnych oraz kodowania.

Rozpocznij `crc32c_update` od zera i przekazuj jego poprzedni wynik do każdego
kolejnego wywołania. Kodery dopisują dane do `out` i zwracają liczbę dodanych
bajtów. Dekodowanie zwraca tę liczbę przy powodzeniu. Zniekształcone dane
wejściowe pozostawiają `out` bez zmian i zwracają pozycję błędu mierzoną w
bajtach. Używaj dopełnianego standardowego Base64 oraz dowolnej wielkości liter
dla danych szesnastkowych.

```verum
// Wyszukiwanie pojedynczego bajtu
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Dowolny z wielu bajtów
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (indeks, który-bajt)

// Terminator nagłówków HTTP (\r\n\r\n lub \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Podciąg — wyszukiwanie skalarne nad find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// Walidacja UTF-8
is_valid_utf8(bytes: &[Byte]) -> Bool

// Pomijanie białych znaków / znaków strukturalnych JSON
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Kodowanie/dekodowanie Base64
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Kodowanie/dekodowanie szesnastkowe
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Zastosowania:

| Prymityw | Użycie w szkieletach |
|---|---|
| `find_byte` | Parser nagłówków HTTP/1.1 — wyszukiwanie `\r\n`, `:`, `;` |
| `find_any_of` | JSON — wyszukiwanie dowolnego znaku strukturalnego (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | Wykrywanie końca nagłówków HTTP (pojedyncze wywołanie) |
| `find_subslice` | Dopasowanie prefiksu routera, wyszukiwanie ścieżki w buforze |
| `is_valid_utf8` | Dekodowanie tekstu na granicy sieci |
| `skip_whitespace` | Przebieg wstępny parsera JSON |
| `crc32c` | Integralność nagłówków QUIC, sumy kontrolne bloków bazy danych |
| `base64_encode/decode` | HTTP Basic auth, JWT, transport binarny |
| `hex_encode/decode` | Wyświetlanie skrótów kryptograficznych, format sieciowy bytea |

## Status implementacji {#implementation-status}

| Warstwa | Status / Stan | Zestaw testów |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — zadeklarowany z publicznymi operacjami wektorowymi/maskowymi; backend LLVM obniża obecnie `SimdExtended` poprzez jednotorową ścieżkę skalarną | — |
| `core.simd.gpu` | `partial` — czyste ADT danych, fabryki konfiguracji oraz deklaracje funkcji wewnętrznych urządzenia | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Pierścień 2) | `stable` — przenośne skalarne skany bajtów, walidacja UTF-8, CRC-32C, pomocniki Base64/Hex | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| Dyspozycja cech CPU w czasie wykonania `@multiversion` | Niezaimplementowana — parsowana i zachowywana na deklaracjach; kompilowane jest pojedyncze zapisane ciało | — |

## Powiązania {#cross-references}

- **[math → tensor](/pl/docs/stdlib/math)** — operacje tensorowe zbudowane na SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/pl/docs/stdlib/intrinsics)** — niskopoziomowe funkcje wewnętrzne.
- **[Język → atrybuty](/pl/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
