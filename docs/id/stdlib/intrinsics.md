---
sidebar_position: 5
title: Intrinsik
description: "Intrinsik kompilator — aritmetika, bitwise, float, memori, atomik, tensor, GPU, runtime, dan operasi perangkat keras tingkat rendah."
status: partial
status_detail: "Cakupan kesesuaian interpreter dan natif meliputi intrinsik arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor, dan gpu, dengan kesenjangan AOT Tingkat-1 per submodul yang terdokumentasi serta dilacak dalam INVENTORY.md."
locale: "id"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/id/docs/stdlib/intrinsics"
---

# `core.intrinsics` — Intrinsik kompilator {#core-intrinsics-compiler-intrinsics}

Jembatan yang disediakan kompilator antara kode Verum dan operasi CPU/runtime.
Modul pustaka standar tingkat lebih tinggi membungkusnya dengan API yang aman;
halaman ini merinci antarmuka mentah bagi penulis runtime, penulis driver,
dan spesialis mikro-optimisasi.

## Pilih API stdlib tingkat tinggi {#prefer-high-level-apis}

Sebagian besar kode aplikasi sebaiknya me-mount pembungkus tingkat tinggi yang aman daripada memanggil `core.intrinsics.*` secara langsung:

| Area intrinsik | Gunakan modul tingkat tinggi ini sebagai gantinya |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | Metode melekat pada `Int`, `Float`, `UInt*`, `Int*` di [`core.base`](./base) |
| `float` (trigonometri elementer, exp, sqrt, pembulatan) | [`core.math`](./math) |
| `atomic` (load, store, CAS, fence) | `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` di [`core.sync`](./sync) |
| `memory` (alokasi, penyalinan, uninit) | `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` di [`core.base`](./base) dan [`core.mem`](./mem) |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor`, dan [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) dan [`core.runtime`](./runtime) |

## Memilih grup intrinsik {#choosing-an-intrinsic-group}

Gunakan tabel keputusan ini saat mengimplementasikan primitif runtime, alokator, atau kernel tingkat rendah yang tidak dapat dinyatakan melalui pembungkus pustaka standar tingkat lebih tinggi:

| Tugas | Submodul intrinsik | Ring | Catatan |
| --- | --- | --- | --- |
| Aritmetika bilangan bulat checked, wrapping, saturating, atau widening | `core.intrinsics.arithmetic` | Ring 0 | Primitif akurat-lebar yang mendasari operasi melekat `Int`/`UInt*` |
| Geser (*shift*), rotasi (*rotate*), *funnel shift*, `clz`/`ctz`/`popcnt`, tukar byte | `core.intrinsics.bitwise` | Ring 0 | Deterministik di seluruh Tingkat 0 dan Tingkat 1 |
| Pembulatan IEEE 754, FMA/FMS, klasifikasi, reinterpretasi bit | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | Utamakan `core.math` untuk matematika skalar portabel |
| Pemuatan, penyimpanan, CAS, operasi RMW bebas-kunci, pagar memori/kompilator | `core.intrinsics.atomic` | Ring 0 | Utamakan `core.sync` (`AtomicInt`, `AtomicBool`, `AtomicPtr`) |
| Penyalinan pointer mentah, `uninit`/`zeroed`, blok volatile, operasi mentah slice | `core.intrinsics.memory` | Ring 0 | Pertahankan saksi tata letak; utamakan pembungkus aman `core.mem` |
| Tata letak tipe waktu-kompilasi (`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | Properti tata letak milik deklarasi |
| Petunjuk cabang, trap, `catch_unwind`, metadata target, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | RNG OS dan batas unwind |
| Jalur vektor, operasi tensor opak, dan kernel perangkat/stream GPU | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | Utamakan `core.simd` dan `core.math.tensor` |
| Hook ABI runtime langsung (asinkron, CBGR, memori mentah, sinkronisasi, TLS, skrip) | `core.intrinsics.runtime.*` | Ring 0 | Batas runtime internal; gunakan `core.async`/`core.runtime`/`core.sys` |
| Register khusus arsitektur, fitur CPU, operasi kernel dan MMIO | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64`, dan `kernel` bersifat `@llvm_only`; `mmio` berjalan pada kedua tingkat |

## Mulai cepat {#quick-start}

Panggil aritmetika checked, penghitungan bit yang akurat lebarnya, dan properti tata letak tipe milik deklarasi secara langsung:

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

### Pelapisan ring: Ring 0 vs Ring 1 {#ring-layering-ring-0-vs-ring-1}

| Subpohon | Ring | Alasan |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, kohesif)** | Primitif inti yang dikenali kompilator dan saling bergantung dengan `core.base` (`Maybe`, `Result`) serta `core.types`. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, kohesif)** | Pemeriksaan fitur perangkat keras (`lowlevel.aarch64`) membaca `core.sys.linux.auxv`, dan `core.sys` dibangun langsung di atas intrinsik ini. |

| Kategori | Modul / Berkas | Peran |
|---|---|---|
| [Aritmetika](#arithmetic) | `arithmetic.vr` | Aritmetika bilangan bulat/numerik checked, wrapping, saturating, overflowing, dan widening |
| [Bitwise](#bitwise) | `bitwise.vr` | Manipulasi bit, geser (*shift*), rotasi (*rotate*), *funnel shift*, hitungan populasi/nol, tukar byte/bit |
| [Float](#float) | `float.vr` | Matematika elementer, pembulatan, FMA/FMS, klasifikasi IEEE 754, dan reinterpretasi bit |
| [Atomik](#atomic) | `atomic.vr` | Pemuatan, penyimpanan, CAS, operasi RMW generik dan bertipe-lebar, serta pagar memori/kompilator |
| [Memori](#memory) | `memory.vr` | Penyalinan massal/bertipe, pointer mentah, slice, `uninit`/`zeroed`, `list_storage_move`, blok volatile |
| [Info tipe](#type-info) | `type_info.vr` | Properti tata letak waktu-kompilasi (`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [Konversi](#conversion) | `conversion.vr` | Cast numerik, `bitcast`, konversi byte endian, kodek bit IEEE 754 |
| [Kontrol](#control) | `control.vr` | Petunjuk cabang (`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, RNG OS |
| [Platform](#platform) | `platform.vr` | Kueri target (`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | Splat vektor tingkat-jalur, ekstrak/sisipkan, acak (*shuffle*), aritmetika, reduksi, masker |
| [Tensor](#tensor) | `tensor.vr` | Pembuatan tensor handle-opak, bentuk, aljabar linear, reduksi, konvolusi, normalisasi |
| [GPU](#gpu) | `gpu.vr` | Manajemen perangkat, alokasi, transfer, stream, event, penangkapan graf, peluncuran kernel |
| [Runtime](#runtime) | `runtime/*.vr` | ABI runtime untuk operasi asinkron, CBGR, mesin I/O, memori mentah, syscall OS, skrip, sinkronisasi, teks, tingkat eksekusi, waktu, TLS |
| [Tingkat rendah](#low-level) | `lowlevel/*.vr` | Intrinsik perangkat keras khusus arsitektur Ring 1 (`x86_64`, `aarch64`, `kernel`, `mmio`) |

Anotasi yang akan Anda jumpai pada deklarasi intrinsik:
- `@intrinsic("…")` — mengikat suatu deklarasi ke kunci intrinsik VBC yang terdaftar.
- `@llvm_only` — hanya tersedia saat diturunkan ke LLVM (tidak ada di
  interpreter VBC).
- `@inline(always)` — kompilator akan selalu melakukan inline.
- `@target_feature(enable = "…")` — memerlukan fitur CPU target tertentu.

---

## Kunci intrinsik yang tidak terdaftar {#unimplemented-intrinsic-keys}

Fungsi yang dideklarasikan dengan kunci `@intrinsic` yang tidak terdaftar akan
gagal secara tertutup (fail-closed): mengompilasi kode pengguna memunculkan
peringatan atas kunci yang tidak dikenal, dan memanggil fungsi tersebut memicu
trap runtime yang menyebutkan kunci yang hilang alih-alih mengembalikan nilai
placeholder.

Semua kunci intrinsik ber-namespace `verum.*` yang dideklarasikan di `core/`
(`verum.io.write_stderr`, `verum.process.exit`, dan
`verum.x25519.scalar_mult`) telah terdaftar di registri VBC, sehingga tidak
ada kunci `verum.*` yang belum diimplementasikan di pustaka standar. Primitif
kriptografi (SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256, dan skema
pasca-kuantum), TLS 1.3, QUIC, HTTP/3, operasi floating-point IEEE 754
deterministik (`core.math.ieee754_deterministic`), identitas SPIFFE, Kubernetes,
dan klien secret-store (`core.security.secrets`) diimplementasikan dalam Verum
murni di atas primitif VBC terdaftar, alih-alih intrinsik host yang belum
diimplementasikan.

Primitif bahasa dan pustaka standar diimplementasikan secara langsung sebagai
intrinsik VBC terdaftar yang diturunkan oleh interpreter dan backend LLVM
native, tanpa shim C/C++ buatan proyek. Pemilihan target dan pembatasan
tingkat tetap berlaku (misalnya, intrinsik perangkat keras `@llvm_only` tidak
tersedia di interpreter VBC). [Perkakas CLI](/id/docs/tooling/cli) melaporkan
diagnostik intrinsik khusus build untuk target yang dipilih.

## Status kesesuaian per submodul {#conformance-status-by-submodule}

Status mengikuti [konvensi status](./status-convention.md), dengan suite
kesesuaian berada di bawah `core-tests/intrinsics/<module>/`.

| Submodul | Status | Suite kesesuaian & catatan |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — operasi bilangan bulat checked dan saturating generik menghormati lebar operan terdeklarasi; kelompok operasi lain memerlukan validasi terpisah. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — geser inti, rotasi, hitungan bit, dan tukar byte tercakup; regresi subkumpulan masih dilacak. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — pembantu elementer, pembulatan (`roundeven`/`rint`/`nearbyint` melalui `RoundEvenF64`), ekstremum (`minimum`/`maximum`), dan klasifikasi tercakup pada kedua tingkat; negasi float polimorfik (`fneg`/`fms`) masih terbatas pada penurunan AOT. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — operasi tingkat nilai dan jembatan pointer mentah; `uninit<T>()` dan `zeroed<T>()` mempertahankan metadata tata letak penyimpanan terdeklarasi (`InitMemory`) lintas instansiasi generik pada kedua tingkat. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — suite interpreter menguji load/store/RMW/CAS/fence; penanganan tuple `(observed, succeeded)` pada compare-and-swap AOT serta penyimpanan atomik berbasis `List` ber-pointer mentah masih bersifat parsial. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — properti tipe mempertahankan saksi deklarasi pada kedua tingkat; `needs_drop<T>()` membaca rencana destruksi terdeklarasi dan menolak saksi yang tidak lengkap. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — lihat [keterbatasan konversi byte](#byte-conversion-limitations); reinterpretasi bit Float32 juga memiliki keterbatasan di AOT. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — petunjuk cabang (*branch hint*), no-op, dan pembantu acak OS lulus di bawah interpreter; pemulihan payload panik `catch_unwind` serta unboxing `expect<T>` generik dalam aritmetika masih terbatas. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — metadata target, kapabilitas atomik, kueri fitur CPU, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — interpreter menjalankan kernel CPU penuh; AOT menurunkan grup inti dan memicu trap eksplisit pada operasi yang tidak didukung. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` saat ini diturunkan ke fallback skalar jalur-tunggal; `gpu` belum memiliki kesesuaian backend lengkap. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` bekerja pada kedua tingkat; `x86_64`, `aarch64`, dan `kernel` bersifat istimewa/`@llvm_only` serta tidak tersedia di interpreter. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — suite jembatan runtime yang mencakup kueri tingkat, jam, memori mentah, CBGR, futex/spinlock/fence/waitgroup, dan slot TLS lulus di bawah interpreter. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — jembatan runtime UTF-8 dan pengodean teks tingkat rendah lulus suite unit/properti di bawah interpreter; jalur integrasi terpilih masih bersifat parsial. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — jembatan intrinsik tingkat rendah untuk mesin I/O dan syscall OS masih belum terverifikasi. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — interpreter mencakup klasifikasi hasil, `last_error_kind`, variabel global, bahan bakar sandbox, dan marshaling `List`; AOT tanpa hook kompilator melaporkan jenis galat `4`. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — deklarasi ABI mentah; utamakan pembungkus bertipe di `core.async` dan `core.sys`. |
| payung `mod` | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — utamakan daftar ekspor ulang eksplisit dibandingkan brace-mount wildcard. |

Keterbatasan lintas-bagian yang terbuka: dereferensi pointer mentah di bawah
pemeriksaan Tingkat 0, resolusi non-deterministik pada brace-mount payung
wildcard, tubuh intrinsik generik terprakompilasi terpilih di luar suite
aritmetika, koersi literal `Int` polos ke parameter `USize`/`ISize` pada
fungsi bebas terprakompilasi, pemilihan fallback `@cfg` pada item `const`,
serta isolasi state antar-uji saat eksekusi uji interpreter berkonkurensi
tinggi.

---

## Aritmetika {#arithmetic}

Aritmetika generik atas `<T>` tak dibatasi atau `<T: Integer>`. Berbagai ragam mencakup semantik
checked / wrapping / saturating / overflowing.

Untuk argumen bilangan bulat bertipe sama, `checked_add`, `checked_sub`,
dan `checked_mul` mengembalikan `None` jika hasil tepatnya berada di luar
rentang tipe tersebut. Padanannya, `saturating_add`, `saturating_sub`, dan
`saturating_mul`, menjepit hasil ke batas terdekat. Sebagai contoh,
menjumlahkan 250 dan 10 sebagai `UInt8` menghasilkan `None` untuk penjumlahan
checked dan 255 untuk penjumlahan saturating. Dengan operan `Int64`,
pemanggilan yang sama mengembalikan `Some(260)` dan 260.

```verum
// Dasar
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// Checked — mengembalikan Maybe<T>; None saat overflow
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// Pelaporan overflow — mengembalikan (hasil, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// Wrapping — aritmetika modular, tanpa overflow
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// Saturating — menjepit pada T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// Perbandingan
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// Aritmetika lebar
widening_mul<T: Integer>(a, b) -> (T, T)          // rendah, tinggi
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// Utilitas
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` mengembalikan separuh rendah dan tinggi dari hasil kali tak
bertanda pada lebar bilangan bulat yang dideklarasikan. `widening_mul_signed`
menafsirkan kedua operan sebagai nilai komplemen-dua bertanda pada lebar
tersebut. `carrying_add` dan `borrowing_sub` mengembalikan carry atau borrow
tak bertanda pada lebar yang sama, termasuk ketika argumennya bertipe
bertanda. Misalnya, mengalikan dua nilai `255_u8` menghasilkan `(1_u8, 254_u8)`.
Operasi kata (word) menerima bilangan bulat primitif beserta alias
transparannya melalui `core.base.protocols.Integer`. Mengonversi nilai
`UInt128` dengan `as T` menggunakan lebar dan kebertandaan tujuan bila
`T: Integer`. Misalnya, `254_u128` menjadi `-2_i8` untuk `Int8` dan `254_u8`
untuk `UInt8`. Rekaman yang didefinisikan pengguna dapat menyediakan
aritmetika melalui protokol operator seperti `Mul`.

Varian khusus-lebar (mis. `wrapping_add_u32`, `saturating_mul_u8`)
disediakan untuk menghindari instansiasi generik pada jalur panas.

### Kondisi panik pada bentuk trapping {#panic-conditions-on-the-trapping-forms}

Operasi non-`checked` / non-`wrapping` / non-`saturating` mengalami panik pada
masukan di bawah ini. Gunakan keluarga `checked_*` untuk memulihkan diri
tanpa panik.

| Op | Panik pada (bilangan bulat bertanda T) | Perilaku float |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | overflow / underflow | IEEE 754 — menjenuhkan ke `±inf` |
| `div` | `b == 0`; **juga** `T.MIN / -1` (hasil matematis tak dapat direpresentasikan) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN` (hasil matematis `\|T.MIN\|` tidak dapat direpresentasikan) | membalik tanda / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0` (pasangan `T.MIN / -1` membungkus alih-alih panik) | t/a |

`signum` bersifat total: mengembalikan `-1` / `0` / `1` untuk int; untuk
float NaN ia mengembalikan NaN. `add` / `sub` / `mul` pada T tak bertanda
merupakan operasi modular biasa pada lebar bit dan tidak pernah panik akibat
overflow.

### Status kesesuaian — aritmetika (parsial) {#conformance-status-arithmetic-partial}

Suite: `core-tests/intrinsics/arithmetic/`.

**Tercakup di bawah `--interp`:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`,
`abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(ditambah `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow`, serta
`overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`
(`Int`) dan khusus-lebar `wrapping_*_u8`/`_i8`/`_u32`;
`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` serta `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`;
`widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`;
pembungkus perbandingan (`eq`/`ne`/`lt`/`le`/`gt`/`ge`); serta utilitas
bilangan bulat (`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`,
`checked_next_power_of_two`, `wrapping_next_power_of_two`). Operasi tanpa
opcode VBC khusus (`checked_rem`, `checked_shl`/`shr`,
`overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`,
`carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`,
`is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)
diimplementasikan langsung sebagai tubuh Verum murni di
`core/intrinsics/arithmetic.vr`. Deklarasi eksplisit `mount X.{name}` mengikat
nama intrinsik yang dipasang secara langsung tanpa bertabrakan dengan overload
yang tidak dipasang. Fungsi bebas generik `min`, `max`, dan `clamp`
diturunkan melalui intrinsik perbandingan generik (`le` / `ge`) untuk
pengurutan yang presisi di seluruh tipe bilangan bulat maupun floating-point
(setara dengan `x.min(y)`, `x.max(y)`, dan `x.clamp(lo, hi)`).

**Keterbatasan yang diketahui:**

- **Pengiriman panggilan bersarang:** pemanggilan intrinsik generik bersarang
  seperti `mul(a, add(b, c))` dapat salah mengirim pemanggilan luar. Utamakan
  bentuk operator (`==`, `<`, `+`, `*`, …) dan intrinsik khusus-lebar
  (`saturating_add_u32`, …) di dalam ekspresi generik bersarang.

---

## Bitwise {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // funnel shift

clz<T>(a) -> Int            // hitung nol di depan
ctz<T>(a) -> Int            // hitung nol di belakang
popcnt<T>(a) -> Int         // jumlah bit 1 (population count)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

Varian berukuran: `clz_u32`, `ctz_u64`, `popcnt_u64`, dll.

Semua bentuk generik beroperasi pada **lebar 64-bit** (Nilai bilangan bulat VBC
berupa i64 saat runtime — model yang sama seperti [aritmetika](#arithmetic)).
Varian hitungan `_u32` akurat menurut lebarnya: `clz_u32` mengurangi kelonggaran
pembawa 32-bit (`clz64(x) - 32`) dan `ctz_u32` memasang bit penjaga
(`ctz64(x | 1<<32)`) sehingga kata yang semuanya nol menghasilkan `32`, bukan
`64`.

`byte_swap_bits` membalik urutan bit *di dalam* setiap byte (posisi byte tidak
berubah) — identitas `byte_swap_bits = bswap ∘ bitreverse`. `ashr` melakukan
perluasan tanda; `lshr` mengisi dengan nol; `shr` polos bersifat aritmetika.

### Status kesesuaian — bitwise (parsial) {#conformance-status-bitwise-complete}

Suite: `core-tests/intrinsics/bitwise/`. Baik `verum test --interp` maupun
`verum test --aot` menguji permukaan bitwise publik, termasuk hukum aljabar
Boolean (komutativitas, asosiatif, De Morgan, distributivitas, idempotensi),
invarian manipulasi bit (involusi, pelestarian popcnt, invers rotasi),
`clz_u32`/`ctz_u32` yang akurat lebarnya, geser kanan logis dan aritmetika
(`lshr`/`ashr`), serta `byte_swap_bits`. Regresi terpilih masih dilacak dalam
inventaris kesesuaian.

Dalam mode build AOT normal, cog pustaka standar `core` disajikan dari arsip
terprakompilasi tertanam sehingga codegen native hanya mengompilasi fungsi
yang terjangkau.

---

## Float {#float}

```verum
// Elementer
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// Pembulatan
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// Fused
fma<T>(a, b, c) -> T       // a*b+c pembulatan tunggal
fms<T>(a, b, c) -> T       // a*b-c

// Tanda / magnitudo
copysign<T>(mag, sign) -> T
minnum / maxnum            // penanganan NaN IEEE 754
minimum / maximum          // peka nol bertanda
fmod / remquo              fabs / fneg

// Trigonometri
sin / cos / tan / asin / acos / atan / atan2 / sincos

// Hiperbolik
sinh / cosh / tanh / asinh / acosh / atanh

// Klasifikasi
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

Untuk `Float32` dan `Float64`, `exp10(x)` menghitung sepuluh pangkat `x`. Kedua
nol bertanda menghasilkan satu. Tak hingga negatif menghasilkan nol positif dan
tak hingga positif menghasilkan tak hingga positif.

`remquo(x, y)` mengembalikan sisa IEEE dan sebuah `Int`. Ia membulatkan hasil
bagi ke bilangan bulat terdekat, dengan seri dibulatkan ke bilangan bulat genap.
Hasil bilangan bulatnya menyimpan tujuh bit rendah dari magnitudo hasil bagi
beserta tanda hasil baginya. Sisa nol mempertahankan tanda `x`. Masukan NaN,
dividen tak hingga, atau pembagi nol menghasilkan `(NaN, 0)`. Untuk dividen
berhingga dan pembagi tak hingga, hasilnya adalah `(x, 0)`.

### Operasi bit IEEE 754 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

Model runtime: float VBC adalah IEEE **f64** (`Float32` diperlebar menjadi f64
saat runtime); bentuk generik secara alami bertipe f64 dan `_f32`/`_f64`
membawa lebarnya masing-masing. Sebagian besar fungsi dikirim melalui opcode
`MathExtended` (~2 ns).

### Status kesesuaian — float (parsial) {#conformance-status-float-partial}

Suite: `core-tests/intrinsics/float/`. Kedua tingkat mendaftarkan dan menurunkan
matematika elementer, pembulatan ties-to-even (`roundeven`, `rint`, `nearbyint`
melalui `MathSubOpcode::RoundEvenF64`), `trunc` (melalui `trunc_f64`),
ekstremum (`minimum`, `maximum`), predikat klasifikasi (`is_subnormal`,
`is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`,
`powi`, serta konstanta IEEE-754 (`epsilon`, `min_positive`, `max_float`).

**Keterbatasan yang diketahui — khusus AOT (interpreter lulus):** negasi float
polimorfik (`fneg`/`fms`) tidak menegasi float dalam penurunan AOT.

---

## Atomik {#atomic}

`MemoryOrder` memiliki lima varian: `Relaxed`, `Acquire`, `Release`, `AcqRel`,
dan `SeqCst`. Setiap operasi menerima pengurutan eksplisit.

| Operasi | Batasan generik | Penyimpanan dan hasil |
|---|---|---|
| `atomic_load` | `T: Atomic` | Membaca `&T`, mengembalikan `T` |
| `atomic_store` | `T: Atomic` | Menulis nilai ke `&mut T` |
| `atomic_xchg` | `T: Atomic` | Menukar melalui `&mut T`, mengembalikan nilai lama |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | Membandingkan dan menukar melalui `&mut T`, mengembalikan `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | Memperbarui melalui `&mut T`, mengembalikan nilai lama |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | Menggunakan perbandingan bertanda dan mengembalikan nilai lama |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | Menggunakan perbandingan tak bertanda dan mengembalikan nilai lama |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | Melakukan pembaruan bitwise dan mengembalikan nilai lama |

Compare-and-exchange menerima pengurutan sukses dan gagal secara terpisah.
Varian weak dapat gagal secara spurious. `atomic_fence(order)` dan
`compiler_fence(order)` menyediakan pagar memori (fence) tanpa operan penyimpanan.

`Atomic` dan `Integer` merupakan kapabilitas yang independen: aritmetika
bilangan bulat mencakup nilai 128-bit, sedangkan implementasi atomik standar
mencakup lebar skalar hingga 64 bit. `target_has_atomic<T>()` memeriksa
dukungan untuk target yang dipilih; implementasi protokol saja tidak
membuktikan dukungan target maupun sifat bebas-kunci (lock freedom).

Sebelas operasi RMW generik (`atomic_xchg`, `atomic_add`, `atomic_sub`,
`atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`,
`atomic_min`, `atomic_umax`, `atomic_umin`) memiliki entri registri langsung
yang mempertahankan lebar (`DeclaredAtomicRmw`); `atomic_load`, `atomic_store`,
`atomic_cmpxchg`, dan `atomic_cmpxchg_weak` masih beralias ke operasi VBC
64-bit, jadi gunakan primitif khusus-lebar eksplisit untuk penyimpanan yang
lebih sempit. Fungsi penerus generik juga dapat ditolak dengan `E312` saat
pemeriksa menetapkan provenans referensi tersimpan. Keterbatasan ini berada
pada jalur pembungkus generik, terlepas dari kueri kapabilitas target. Lihat
[implementasi pengiriman intrinsik](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs).

### Primitif spesifik lebar langsung VBC {#vbc-direct-width-specific-primitives}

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

### Berukuran Int (lebar pointer platform) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

Setiap intrinsik `atomic_cas_*` mengembalikan `(T, Bool)` —
`(observed_value, succeeded)`: jika berhasil `observed == expected` dan
`desired` terpasang (`succeeded == true`); jika gagal `observed` adalah nilai
sel saat ini dan sel tetap tidak tersentuh (`succeeded == false`). Konstanta
`ORDERING_*` adalah tangga kekuatan `UInt8` (`Relaxed` = `0` … `SeqCst` = `4`)
yang dikonsumsi oleh intrinsik bertipe-lebar; ADT `MemoryOrder` adalah
permukaan bertipe di atasnya.

### Status kesesuaian — atomik (parsial) {#conformance-status-atomic-partial}

Suite: `core-tests/intrinsics/atomic/`. Uji kesesuaian berutas-tunggal
memverifikasi semantik nilai (hasil baca-ubah-tulis dan nilai sebelumnya yang
dikembalikan) untuk load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`,
compare-and-swap, serta fence di bawah interpreter. Operasi atomic load,
store, compare-exchange, dan RMW juga beroperasi secara seragam lintas batas
pemanggilan baik pada register skalar lokal yang terekspos maupun field rekaman
di seluruh Tingkat 0 dan Tingkat 1, sembari menolak dengan bersih pembawa yang
tidak kompatibel (header objek heap terkelola, lebar skalar yang tidak cocok,
alamat register terekspos yang telah dipensiunkan, operan non-bilangan bulat,
dan penulisan melalui peminjaman baca-saja) sebelum akses memori dilakukan.

**Keterbatasan yang diketahui — khusus AOT:** uji operasional yang menggerakkan
operasi atomik melalui pointer mentah yang diperoleh dari `List.as_mut_ptr()`
gagal di bawah AOT (termasuk `store` dan `load` polos) akibat jalur penyimpanan
pointer mentah berbasis `List` pada AOT, bukan instruksi atomiknya sendiri.
Tipe `MemoryOrder`, konstanta `ORDERING_*`, dan fence lulus pada kedua tingkat.
Semantik pengurutan antar-thread termasuk dalam suite konkurensi (di luar
cakupan bagian ini).

---

## Memori {#memory}

```verum
// Massal
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// Bertipe
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // UB jika tumpang tindih
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // bocorkan, tanpa drop
transmute<S, D>(value: S) -> D                    // reinterpretasi bit

// Pointer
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

// Slice (unsafe)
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

// Inisialisasi mentah
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// Operasi register tunggal dari core.intrinsics.lowlevel.mmio
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// Operasi blok unsafe & penyimpanan daftar dari core.intrinsics.memory
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// Pembantu saudara: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// Konversi referensi
ptr_to_ref<T>(p: *const T) -> &T                   // UB jika null
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

Slice mentah atas `*const Byte` membaca byte yang berdampingan dimulai dari
alamat yang diberikan. Untuk menulis byte secara langsung di tempat, berikan
`*mut Byte` ke `slice_from_raw_parts_mut`. Panjang menghitung elemen. Bila
pemiliknya adalah `List<Byte>`, gunakan metode `as_slice()` atau
`as_mut_slice()` miliknya agar tampilan tersebut tetap mempertahankan tata letak
penyimpanan daftarnya.

`list_storage_move` memindahkan `count` slot elemen di dalam satu daftar yang
dipinjam secara eksklusif dan mengembalikan `()`. Kedua rentang harus muat di
dalam kapasitas daftar dan boleh saling tumpang tindih. Operasi ini membiarkan
panjang tidak berubah dan tidak menjalankan klon maupun drop elemen. Pemanggil
harus melacak slot mana yang tetap terinisialisasi dan memastikan setiap nilai
hidup di-drop tepat satu kali. Memindahkan referensi antarslot mempertahankan
masa hidup (lifetime) aslinya.

Pemanggilan `@intrinsic("replace", slot, replacement)` secara langsung
mengikuti kontrak penulisan slot terperiksa yang sama dengan
`core.base.memory.replace`: pemeriksa tipe memverifikasi aritas, mensyaratkan
referensi slot mutable eksklusif, memeriksa pengetipan pengganti, menegakkan
aturan peminjaman panggilan dan konsumsi afinitas, menolak pelolosan
referensi terperiksa, mempertahankan pelacakan asal payload lama pada nilai
kembalian, dan mempertahankan provenans penulisan pinjaman tersimpan pada slot
tujuan.

### Melacak inisialisasi {#tracking-initialization}

Gunakan `Maybe<T>` bila Anda perlu memeriksa apakah suatu slot menyimpan nilai.
`is_some()` memeriksa varian tanpa membaca penyimpanan mentah.
`replace(value)` menyimpan `Some(value)` dan mengembalikan opsi sebelumnya.
`take()` mengembalikan opsi saat ini dan menyisakan `None`. Nol adalah payload
yang sah.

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

Di `core.intrinsics.memory`, fungsi unsafe `uninit<T>()` dan `zeroed<T>()`
mengembalikan `T` secara langsung dan mempertahankan metadata tata letak
penyimpanan terdeklarasi milik `T` (`InitMemory`) lintas instansiasi generik
pada kedua tingkat eksekusi. Inisialisasikan penyimpanan dari `uninit<T>()`
sebelum membaca atau men-drop-nya. Gunakan hasil dari `zeroed<T>()` sebagai
nilai hanya ketika pola bit serba-nol sah untuk `T`.

Untuk inisialisasi manual, `core.base.memory.MaybeUninit<T>` membungkus satu
`T` tanpa tag inisialisasi. Lacak sendiri penulisan yang berhasil, termasuk
penulisan melalui `as_mut_ptr()`. Panggil `assume_init()`,
`assume_init_ref()`, atau `assume_init_mut()` hanya setelah memastikan bahwa
slot berisi `T` yang sah. Referensi mentah tidak dapat membuktikan fakta
tersebut.

Metode `write(value)` pada pembungkus menimpa slot tanpa men-drop payload
lama. Men-drop pembungkus juga melewati destruktor payload. Sebelum
menggunakan ulang atau melepaskan penyimpanan, pindahkan keluar atau drop nilai
hidup apa pun tepat satu kali.

### Memori mentah dan perataan {#raw-memory-and-alignment}

Gunakan `ptr_is_aligned<T>` untuk memeriksa alamat terhadap `T.alignment`.
Pemeriksaan ini tidak membaca nilai maupun membuktikan bahwa alamat tersebut
hidup. Gunakan `ptr_read_unaligned<T>` atau `ptr_write_unaligned<T>` untuk
nilai pada alamat yang mungkin tidak memiliki perataan alami milik `T`.
Pemanggil memerlukan wilayah hidup yang dapat dibaca atau ditulis yang
mencakup seluruh nilai. Nilai yang dibaca dari penyimpanan harus memiliki
representasi yang sah untuk tipe terdeklarasinya. Panggil `volatile_copy` dan
`volatile_set` di dalam blok `unsafe`. Jumlahnya dinyatakan dalam satuan
elemen. Berikan bilangan bulat konkret berlebar 8, 16, 32, atau 64 bit,
`Float32`, `Float64`, `Bool`, atau `Char`. Parameter tipe terbuka atau rekaman
dengan ukuran yang sama tidak dapat menetapkan tipe elemen.

Untuk jumlah tak nol, sediakan pointer yang rata dan ruang dapat-tulis yang
cukup di tujuan. Penyalinan juga memerlukan elemen sumber yang terinisialisasi
dan dapat dibaca. Rentang yang tumpang tindih diperbolehkan. Penyalinan ke diri
sendiri melakukan setiap pembacaan dan penulisan volatile. Jumlah nol
memperbolehkan pointer null. Akses volatile tidak menyediakan atomisitas
maupun sinkronisasi.

Penulisan mentah memindahkan kepemilikan argumennya dan melewati destruktor
isi sebelumnya. Lepaskan pemilik sebelumnya terlebih dahulu. Setelah membaca
kembali nilai afinitas, konsumsi pemilik tersebut sekali dan perlakukan byte
lama sebagai belum terinisialisasi. Rekaman dengan beberapa field menempati
slot nilai Verum secara utuh. Untuk format kawat eksternal, baca field skalar
satu per satu dan perhitungkan urutan byte secara eksplisit.

---

## Info tipe {#type-info}

Gunakan properti tipe untuk tata letak penyimpanan dan identitas. Mereka
mempertahankan argumen tipe persis melalui pemanggilan generik dan bytecode
tersimpan.

| Properti | Hasil | Makna |
|----------|--------|---------|
| `T.size` | `Int` | Ukuran penyimpanan terdeklarasi dalam byte |
| `T.alignment` | `Int` | Perataan penyimpanan yang diperlukan |
| `T.stride` | `Int` | Langkah elemen array yang diratakan |
| `T.bits` | `Int` | Ukuran penyimpanan terdeklarasi dalam bit |
| `T.id` | `UInt64` | Identitas terperiksa dalam satu program tertaut |
| `T.name` | `Text` | Nama diagnostik dari tipe lengkap |

Ukuran berasal dari deklarasi teresolusi, termasuk alias dan argumen generik.
Ejaan suatu tipe tidak menentukan tata letaknya. Metadata tata letak yang
hilang merupakan galat; hal ini tidak menghasilkan ukuran kata-mesin bawaan.

`T.id` mengidentifikasi tipe lengkap teresolusi dalam satu program tertaut.
Alias berbagi identitas dengan targetnya; deklarasi nominal dan argumen
generik tetap berbeda. Implementasi memeriksa kunci lengkap sebelum menerima
pengidentifikasi ringkas. Saksi yang hilang atau tabrakan menghasilkan galat.
Angka-angka ini bukan skema persisten ataupun pengidentifikasi lintas-build.
Lihat [properti tipe](/id/docs/language/type-properties#names-and-identifiers).

`T.name` meresolusi alias dan menyertakan pemilik nominal serta argumen
generik. Ini adalah teks diagnostik, bukan kunci unik atau otorisasi untuk
melakukan cast nilai. Tipe callable yang kontrak komputasional lengkapnya tidak
tersedia bagi VBC serta proyeksi yang belum teresolusi ditolak alih-alih diberi
nama yang terhapus.

`core.intrinsics.type_info` mengekspor dua kueri tambahan:

- `needs_drop<T>() -> Bool` melaporkan apakah rencana destruksi milik
  deklarasi sebenarnya melakukan pembersihan. Bukti field atau destruktor
  yang hilang merupakan galat. Rekaman yang dimiliki memerlukan pembersihan
  meskipun field-fieldnya berupa skalar.
- `min_align() -> USize` memperoleh perataan primitif minimum dari tata letak
  byte terdeklarasi.


---

## Konversi {#conversion}

```verum
// Bilangan bulat ↔ float
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// Presisi
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// Reinterpretasi tingkat-bit
unsafe fn bitcast<S, D>(x: S) -> D   // skalar numerik berlebar sama

// Tata letak byte
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// Khusus-lebar: masukan/keluaran Int, dengan array 2, 4, atau 8 byte
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// Endianness
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// Kemudahan
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

Gunakan `bitcast` di dalam blok `unsafe` untuk menafsirkan ulang bit dari
nilai bilangan bulat atau floating-point IEEE. Kedua argumen tipe harus
beresolusi menjadi skalar numerik berlebar bit sama. Referensi, rekaman,
atau handle tidak dapat berfungsi sebagai skalar numerik hanya karena
penyimpanannya berukuran sama.

Untuk pasangan IEEE tetap, gunakan `f32_to_bits`, `f32_from_bits`,
`f64_to_bits`, dan `f64_from_bits`. Interpreter menolak pola NaN binary64 yang
akan bertabrakan dengan tag nilainya. Pada target little-endian, `to_le` dan
`from_le` mempertahankan urutan byte sedangkan `to_be` dan `from_be` membaliknya.

### Status kesesuaian — konversi (parsial) {#conformance-status-conversion-partial}

Suite: `core-tests/intrinsics/conversion/`.

Dukungan konversi byte bergantung pada deklarasi numerik dan backend eksekusi
yang dipilih. Deklarasi dalam
[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)
menentukan bentuk hasil; produsen yang dipilih juga menentukan
penyimpanannya.

### Keterbatasan konversi byte {#byte-conversion-limitations}

Pemeriksaan interpreter biasa pada macOS arm64 memverifikasi setiap byte
keluaran untuk bentuk-bentuk berikut:

| Pemanggilan dan pengikatan hasil | Interpreter |
|---|---|
| `UInt64.to_be_bytes()`, tipe hasil terinferensi | Byte yang diharapkan lulus, termasuk pembacaan terindeks dalam loop. |
| `UInt64.to_be_bytes()` atau `UInt64.to_le_bytes()`, hasil `[Byte; 8]` eksplisit | Byte yang diharapkan lulus. |
| Literal `[Byte; 8]` bertipe | Byte yang diharapkan lulus. |
| `UInt16.to_be_bytes()` dengan `[Byte; 2]`, atau `UInt32.to_be_bytes()` dengan `[Byte; 4]` | Byte yang diharapkan lulus. |

Validasi AOT tetap terpisah. Kontrol LLVM/JIT terfokus mencakup tubuh numerik
terpilih dan penyimpanan hasil panggilan array, tetapi tidak membuktikan
program AOT lengkap, konversi balik, atau penggunaan batas-fungsi arbitrer.
Konsumen native dengan penyimpanan yang belum terbukti tetap mempertahankan
[penolakan kompilasi yang terdokumentasi](/id/docs/architecture/codegen#storage-of-array-call-results).

Array byte berukuran tetap tidak memiliki satu tata letak penyimpanan
universal. Fungsi terpilih dengan tanda tangan array yang identik dapat
mengembalikan nilai terkemas (packed) atau yang didukung list. Mengikat hasil
ke `[Byte; N]` tidak dengan sendirinya menyalinnya ke dalam buffer byte yang
berdampingan. Baik tipe kembalian terdeklarasi maupun pemeriksaan elemen yang
lulus tidak membuktikan pointer byte mentah yang aman untuk FFI. Ikuti
[kontrak byte-buffer](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)
untuk produsen dan konsumen aktual pada backend target.

[`Sha256.digest`](/id/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)
juga mengembalikan digest yang diharapkan untuk masukan known-answer melalui
interpreter biasa, termasuk konversi panjang big-endian internalnya. Hash lain
dan eksekusi digest native memerlukan validasi tersendiri.

Reinterpretasi bit Float32 memiliki keterbatasan AOT terpisah: `f32_to_bits`
dan `f32_from_bits` dapat mengembalikan `0` alih-alih pola bit yang diharapkan.

---

## Kontrol {#control}

```verum
trap() -> !                         // hentikan paksa — "seharusnya tidak dieksekusi"
unsafe fn unreachable() -> !         // petunjuk UB
debugtrap()                          // breakpoint
nop()                                 // placeholder no-op
unsafe fn assume(cond: Bool)          // petunjuk pengoptimal
likely(cond: Bool) -> Bool            // petunjuk prediksi cabang
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // segera; tanpa unwinding
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // RNG OS
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` menjalankan callback sinkron dan
mengembalikan nilainya dalam `Result.Ok`. Jika ia menangkap panik, galatnya
berupa `IntrinsicPanicInfo`. Panggil `message()` untuk meminjam teksnya dan
`location()` untuk memperoleh `IntrinsicSourceLocation` terpinjam opsional.
Baca lokasi dengan `file()`, `line()`, `column()`, dan `offset()`. Entri
`panic_impl` memasok berkas, baris, dan kolom serta mencatat offset nol.
[Uji payload panik](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### Status kesesuaian — kontrol (unverified) {#conformance-status-control-value-surface-both-tiers}

Suite: `core-tests/intrinsics/control/` (`verum test --interp` dan `--aot`).

Intrinsik **branch-hint** bersifat transparan secara semantik — mereka
mengarahkan pengoptimal sembari mengembalikan operan utamanya tanpa perubahan:
`likely(c)` / `unlikely(c)` mengembalikan `c`, dan `expect<T>(v, hint)`
mengembalikan `v` (petunjuk bersifat anjuran saja).

`likely`, `unlikely`, dan `expect` diturunkan melalui intrinsik `expect`
terdaftar, yang mengembalikan argumen pertamanya tanpa perubahan dan
memperlakukan operan petunjuk sebagai anjuran pada kedua tingkat eksekusi.

Operasi yang tercakup meliputi identitas branch-hint (`Int` / `Bool` / `Text`),
`nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈
`[0.0, 1.0)`, `random_u64()`, dan petunjuk yang disematkan dalam alur kontrol.

**Keterbatasan yang diketahui:** `expect<T>` generik dapat mengembalikan
representasi nilai terbungkus (boxed) yang penggunaan aritmetikanya
(`acc + expect(i * i, 0)`) menghasilkan keluaran yang keliru; petunjuk
non-generik `likely` dan `unlikely` tidak terpengaruh.

Uji payload panik mencakup penyelesaian callback normal dan pemulihan panik
berlokasi di interpreter, termasuk eksekusi dari bytecode terserialisasi.
Cakupan untuk operasi diverging dan prefetch masih bersifat parsial.

---

## Platform {#platform}

Konstanta target dan mode build menggunakan konfigurasi kompilasi yang
dipilih. `is_debug()` mengikuti flag asersi debug-nya; `is_release()` adalah
komplemennya. Kueri ini menggambarkan target, bukan mesin yang menjalankan
kompilator.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // pengodean ringkas, lihat platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // instruksi pause / yield
```

Pada x86_64, `rdtscp()` membaca penghitung cap-waktu (time-stamp counter) dan
`IA32_TSC_AUX` secara bersamaan. Sistem operasi memilih nilai bantu tersebut.
Nilainya dapat memiliki makna yang berbeda dari ID prosesor. Eksekusi
memerlukan izin untuk menggunakan CPUID dan membaca penghitung, serta gagal pada
CPU tanpa RDTSCP. Operasi ini tidak menyediakan pagar memori penuh maupun
sinkronisasi lintas core.

`target_has_atomic<T>()` melaporkan dukungan penyimpanan atomik untuk tipe
bilangan bulat, boolean, atau pointer terdeklarasi, termasuk alias. Ia
menggabungkan batas lebar-atomik backend terpilih dengan lebar yang
diimplementasikan oleh VBC. Ukuran yang sama tidak menjadikan rekaman bersifat
atomik; argumen tipe yang belum teresolusi ditolak. Bytecode generik menyimpan
saksi tipe dan mengevaluasinya terhadap target eksekusi.

`target_has_feature(feature: Text)` memeriksa katalog fitur CPU terpilih
berdasarkan nama persis. Nama yang dinonaktifkan dan tidak dikenal
mengembalikan `false`; metadata target yang tidak tersedia merupakan galat.
Opsi CPU dan fitur mengatur baik kueri maupun pembangkitan kode native. Nama
CPU dan sakelar fitur yang tidak valid ditolak.

Dukungan penyimpanan atomik mengikuti model eksekusi target; hal ini tidak
menjanjikan threading memori-bersama. Misalnya, WebAssembly dapat mendukung
operasi penyimpanan atomik dalam model berutas-tunggalnya tanpa fitur CPU
`atomics`. Gunakan kueri fitur bila pembedaan itu penting. Fungsi-fungsi ini
tidak memperluas predikat `@cfg` yang didukung. Penyemat VBC mandiri harus
memasok kapabilitas target secara eksplisit; kapabilitas yang hilang tidak
pernah menjadi jawaban tebakan.

---

## SIMD {#simd}

Primitif tingkat-jalur (`core/intrinsics/simd.vr`). API tingkat lebih tinggi
berada di [`simd`](/id/docs/stdlib/simd).

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// Reduksi horizontal
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// Aritmetika per-elemen
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// Perbandingan dan pilih bertopeng
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// Operasi bitwise dan geser
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## Tensor {#tensor}

Komputasi tensor runtime atas **handle opak** (`Int` di permukaan). Mendukung
`math.tensor` dan tumpukan autodiff. Interpreter mengeksekusi kernel CPU
(`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d
disertakan); Tingkat 1 diturunkan langsung ke LLVM IR tanpa shim C/C++.

**Kontrak kawat dan pengodean sub-opcode.** Setiap intrinsik tensor
memancarkan `Opcode::TensorExtended` (`0xFC`) dengan operan
`[dst][mode?][arg-registers…]` — semua nilai tiba di register, tidak pernah
sebagai immediate sebaris, dan amplop byte-operan (bukan pembacaan cabang)
memajukan aliran instruksi. Ini adalah satu-satunya otoritas yang dimiliki
bersama oleh emitter, cabang interpreter, dan penurunan AOT. Di dalam
`TensorSubOpcode`:

- `TensorSubOpcode::BatchNorm` diberi sub-opcode **`0xB9`**.
- Byte sub-opcode **`0xFF`** dicadangkan secara permanen sebagai
  `TENSOR_EXT_ESCAPE_SUB_OP` untuk amplop pelarian `TensorExtSubOpcode` yang
  diperluas (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`).
  `TensorSubOpcode::from_byte(0xFF)` selalu bernilai `None` secara permanen,
  memastikan operan `BatchNorm` tidak dapat bertabrakan dengan amplop pelarian.

### Dtype elemen (konstanta `DTYPE_*`) {#element-dtypes-dtype-constants}

Teruskan konstanta ini ke `tensor_new` / `tensor_fill` / `tensor_from_slice` /
`tensor_cast` — semuanya mencerminkan pengodean byte `DType` runtime:

| Konstanta | Id | | Konstanta | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

Pembacaan (`tensor_get_scalar → Float`) dan penulisan (`tensor_set_scalar`,
pengisian, penyalinan `from_slice`) bersifat **mengonversi dtype** di kedua
arah, termasuk tensor F32 dan bilangan bulat. Alokasi tensor native,
inisialisasi slice, dan dealokasi (`verum_tensor_free`) menghitung ukuran byte
buffer pendukung dari `u8` `dtype` yang tersimpan dalam header tensor (`16`
byte per elemen untuk `DTYPE_COMPLEX128`, `8` byte per elemen untuk dtype
skalar) sehingga lebar alokasi dan dealokasi selalu cocok.

### Tabel op-code {#op-code-tables}

| op `tensor_unop` | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod ·
6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (tensor Bool).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** ·
5 var (axis &lt; 0 mereduksi semua).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

Nilai byte didefinisikan oleh `TensorUnaryOp`, `TensorBinaryOp`,
`TensorReduceOp`, dan `CompareOp` dalam definisi instruksi VBC.

### Permukaan berdasarkan grup {#surface-by-group}

```verum
// Pembuatan                       // Pabrik
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// Bentuk                          // Pengindeksan
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // List berisi handle
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // List berisi handle
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// Per-elemen                      // Aljabar linier
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// Reduksi                         // Normalisasi
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // per-jalur
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // LSE stabil
tensor_argmax(t, axis)  // → TENSOR indeks I64 (axis<0 ⇒ datar global)
tensor_topk(t, k, axis) // → tensor NILAI, terurut menurun
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// Konvolusi (padding valid, stride 1)
tensor_conv(input, kernel)     // operan 1-D otomatis dibungkus ke NCHW
tensor_conv2d(input, kernel)   // masukan NCHW, kernel OIHW

// Lanjutan
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### Kontrak keluaran tunggal {#single-output-contracts}

Permukaan `.vr` mengembalikan SATU handle, sehingga setiap dekomposisi
mengembalikan **faktor utamanya** yang terdokumentasi: `tensor_qr → Q`,
`tensor_svd → singular values`, `tensor_lu → U`,
`tensor_eig`/`tensor_eigh → eigenvalues`, `tensor_topk → values`,
`tensor_split → handle` (mengembalikan handle ke daftar pecahan). Tuple kembalian multi-faktor tidak
diekspos melalui permukaan handle mentah ini; gunakan dekomposisi
`core.math.linalg` bila semua faktor diperlukan.

### Kontrak tingkat {#tier-contract}

* **Interpreter (Tingkat 0)** — permukaan penuh, kernel CPU;
  kesesuaian: `core-tests/intrinsics/tensor`.
* **AOT (Tingkat 1)** — grup inti (`new`/`fill`/`from_slice`/
  akses elemen/`binop`/`unop`/`matmul`/`reduce`/`reshape`/
  `transpose`/`softmax`/`clone`) diturunkan ke tubuh IR native; setiap operasi
  lainnya diturunkan ke trap runtime yang menyebutkan operasi yang tidak
  didukung alih-alih ke extern yang tidak terdefinisi, sehingga operasi yang
  tidak didukung gagal di titik pemanggilan, bukan saat penautan. Reduce dan
  softmax yang menghormati `axis` termasuk operasi tanpa penurunan Tingkat 1.

### Keterbatasan yang diketahui {#open-defects}

| Keterbatasan | Artinya bagi Anda |
|---|---|
| Broadcasting tidak mengembalikan apa pun untuk row-tile terhadap matriks | Perluas operan secara eksplisit sebelum operasi. |
| `det` dan `trace` menjawab melalui saluran nilai yang salah | Hasilnya tidak dapat digunakan; hitung dari faktorisasi sebagai gantinya. |
| Reduksi dan softmax mengabaikan `axis` saat dikompilasi ahead of time | Keduanya mereduksi keseluruhan elemen. Di bawah interpreter `axis` dihormati. |
| Tensor tidak memiliki reklamasi otomatis dan pemformatan `Display` | Tensor native menyimpan metadata header `dtype`/bentuk internal untuk alokasi dan `verum_tensor_free`, tetapi tensor tidak direklamasi secara otomatis lintas loop panjang dan dirender sebagai handle mentah di dalam f-string. |
| Akses elemen mengabaikan stride suatu tampilan (view) | Baca melalui tensor dasar alih-alih melalui tampilan. |

---

## GPU {#gpu}

Intrinsik orkestrasi tingkat rendah (`core/intrinsics/gpu.vr`) yang digunakan oleh `math.gpu` dan `@kernel`. Setiap fungsi pada lapisan mentah ini bersifat non-generik dan mempertukarkan handle/kode status `Int` opak:

```verum
// Manajemen perangkat
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// Alokasi
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// Transfer
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// Stream & event
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// Peluncuran kernel (6 argumen: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// API Graph (tangkap + putar ulang)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// Enumerasi
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// Profiling
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## Runtime {#runtime}

Intrinsik lapisan-runtime di bawah `core/intrinsics/runtime/` yang menopang fitur runtime aktif. Lihat [`runtime`](/id/docs/stdlib/runtime)
untuk ragam yang terkonfigurasi.

### Asinkron (`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

Modul ini mendeklarasikan ABI runtime mentah. Handle opaknya tidak
mengimplementasikan `Future`, dan deklarasi saja tidak membuktikan dukungan
backend.

Fungsi polling sekali-tembak bertipe adalah
`core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`.
Ia memanggil implementasi `Future.poll` yang dipilih satu kali dengan
`&mut Context` milik pemanggil, mengembalikan `Some(value)` untuk
`Poll.Ready(value)` dan `None` untuk `Poll.Pending`. Future yang tertunda
dapat mengklon waker yang diberikan untuk notifikasi nanti, dan nilai yang
siap mempertahankan masa hidup referensi apa pun yang diberikan oleh future
atau konteks. Fungsi ini tidak menggerakkan sebuah eksekutor.

Operasi mentah `@intrinsic("future_poll_sync")` dan
`@intrinsic("exec_with_recovery")` tidak memiliki implementasi. Pemanggilan
ke deklarasi-deklarasi ini ditolak oleh VM; penurunan AOT menolak deklarasi
terjangkau yang tidak didukung. Baik hasil tertunda maupun pemulihan yang
berhasil tidak boleh disimpulkan dari operasi mentah ini. Gunakan antarmuka
Future bertipe untuk polling; API pemulihan memerlukan implementasi dan
validasinya sendiri.

Deklarasi mentah lainnya yang diekspor ulang dari `core.intrinsics` mencakup
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation`, dan `supervisor_set_parent`,
bersama `RecoveryError` (diekspor ulang dari `RawRecoveryError`) serta pembungkus
handle buram `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque`, dan `RawSingleThreadExecutorOpaque`. Lihat
[async](/id/docs/stdlib/async) dan [runtime](/id/docs/stdlib/runtime) untuk API
bertipe beserta keterbatasannya.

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

### Syscall (`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### Waktu (`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` menanyakan host eksekusi saat runtime. Penurunan AOT menyediakan
implementasi untuk Linux dan macOS; target yang tidak didukung ditolak.
Kegagalan kueri sistem operasi dilaporkan sebagai galat alih-alih jumlah
prosesor rekaan.

### Memori mentah (`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

Operasi memori ber-alamat mentah (pointer `Int`) — lapisan berbutir-byte di
bawah pointer bertipe milik `core/intrinsics/memory.vr`. Alamat berupa bilangan
bulat polos (peroleh satu dari `cbgr_allocate` atau FFI); semua offset
dinyatakan dalam byte.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // tidak tumpang tindih (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // aman tumpang tindih (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // mengisi value % 256 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // pembungkus atas memset_addr(dst, 0, n)
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // hingga NUL pertama
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

Akhiran `_addr` pada `memcpy_addr`, `memmove_addr`, `memset_addr`, dan
`memcmp_addr` membedakan fungsi ber-alamat `Int` ini dari deklarasi pointer
bertipe `memcpy`, `memmove`, `memset`, dan `memcmp` di
`core.intrinsics.memory`.

### Syscall OS (`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

Intrinsik batas-kernel terpusat yang menopang `core.sys`, `core.io`,
`core.net`, dan `core.base.panic`. Deklarasi mempertahankan konvensi
penamaan `__*_raw`; Tingkat 0 mengirimkan melalui penangan runtime VBC
sementara Tingkat 1 memancarkan LLVM IR khusus triple target (`syscall`/`svc #0`
di Linux, `libSystem` di macOS, `kernel32`/`ntdll` di Windows).

| Kelompok | Fungsi |
|---|---|
| **I/O berkas** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **I/O batas-waktu reaktor** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (status: `>0` progres, `0` kosong/nihil, `-1` EOF, `-2` batas waktu habis, `-3` galat reaktor, `-4` galat I/O) |
| **Waktu & alokasi mentah** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **Proses & lingkungan** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **Konteks, defer & sinkronisasi** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **Stderr & keluar** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### Mesin I/O dan soket (`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

Multiplekser kesiapan tingkat rendah dan intrinsik opsi soket yang menopang
`core.io.engine` (`epoll` di Linux, `kqueue` di macOS, IOCP + WinSock di
Windows):

```verum
// Multiplekser kesiapan
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Opsi soket
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// I/O soket asinkron dimediasi mesin
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### Skrip tertanam (`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

Pengikatan interpreter VBC host-ke-skrip di bawah API ergonomis
[`core.script`](/id/docs/stdlib/script). Kode aplikasi sebaiknya mengutamakan
`core.script`; gunakan intrinsik ini hanya saat membangun pengikatan host
kustom. Kompilasi sumber mensyaratkan hook kompilator terpasang (tersedia di
CLI dan REPL); biner AOT terkelupas tanpa hook kompilator melaporkan jenis
galat `4` (`compiler-unavailable`).

| Kelompok | Tipe / Fungsi |
|---|---|
| **Handle opak** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **Mesin & sandbox** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **Evaluasi & sesi tertaut** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` nihil, `1` kompilasi, `2` runtime, `3` entri-tidak-ditemukan, `4` kompilator-tidak-tersedia, `5` internal) |
| **Inspeksi hasil** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` opak), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **Marshaling koleksi** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **Global & callback** | Sisi-host: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. Sisi-skrip: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **Dunia bersama** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### Sinkronisasi (`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// Primitif WaitGroup mentah:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR (`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// Validasi — non-trapping (mengembalikan putusan; trap bergaya ChkRef
// adalah pemeriksaan di titik dereferensi, bukan API ini)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// Jembatan alokasi publik — API pointer-pengguna di atas model
// AllocationHeader 32-byte (size@0, align@4, generation@8, epoch@12,
// flags@20). Kedua tingkat berbagi tata letak: AOT melalui runtime
// verum_cbgr_*, interpreter melalui implementasi identik-bit.
// Perataan dihormati hingga 32 (pangkat dua); 0 = gagal.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // no-op pada 0
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // mempertahankan min(old,new)

// Primitif siklus hidup & pemeriksaan runtime tambahan:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### Teks (`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

Salinannya memiliki byte UTF-8-nya sendiri dan mempertahankan NUL yang
tersemat. Panjangnya menghitung byte. Kedua operasi menerima teks terpinjam,
termasuk nilai yang dibuat saat runtime.

| Operasi | Hasil |
| --- | --- |
| `text_capacity(&Text)` | Kapasitas penyimpanan yang dapat digunakan dalam byte |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | Tampilan byte mentah dan pembantu siklus hidup penyimpanan yang dimiliki |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` dan `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | `Text` yang dimiliki |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | `Char` dan `(Char, Int)` untuk sebuah slice byte |
| `char_encode_utf8(ch, buf)` | Jumlah byte UTF-8 yang ditulis ke slice byte mutable |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Predikat klasifikasi karakter Unicode (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | Pemetaan huruf kapital/kecil, escape debug, dan pencarian kategori umum Unicode |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | Hook panik runtime dan asersi debug berbasis pesan teks |


### Tingkat eksekusi (`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // true di interpreter VBC (Tingkat 0); false di AOT
get_tier() -> UInt8             // 0 = interpreter VBC, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // petunjuk promosi tingkat
```

`get_tier()` melaporkan tingkat eksekusi VBC/AOT (`0` untuk interpreter VBC,
`3` untuk LLVM AOT); Verum dikompilasi ke interpreter VBC atau AOT native
tanpa JIT. Tingkat keamanan referensi CBGR (`ExecutionTier`) merupakan tipe
terpisah yang didefinisikan di `core.runtime.env`.

---

## Tingkat rendah (Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel` berada di **Ring 1 (`platform`)** alih-alih Ring 0
karena deteksi perangkat keras berinteraksi dengan `core.sys` (misalnya,
`lowlevel.aarch64` memeriksa `core.sys.linux.auxv`). Intrinsik khusus
arsitektur di `x86_64`, `aarch64`, dan `kernel` bersifat `@llvm_only` dan
tidak tersedia di interpreter VBC; primitif register volatile di `lowlevel.mmio`
didukung pada kedua tingkat.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| Item | Tanda tangan / Tipe | Deskripsi |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | Cuplikan kapabilitas CPU target yang portabel. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | Lebar register SIMD target maksimum dalam bit. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | Lebar register SIMD target yang dianjurkan dalam bit. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

Akses register I/O terpeta-memori volatile dan pagar memori (*memory barriers*),
dibagi antara driver bare-metal (`core.sys.mmio`) dan sinkronisasi tingkat
rendah. Baik interpreter maupun AOT native memancarkan akses volatile sesuai
lebar register (pointer harus menunjuk ke penyimpanan hidup yang rata secara
alami).

```verum
// Pemuatan dan penyimpanan register volatile
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// Pagar memori (BarrierKind diekspor ulang oleh core.sys.mmio)
public type BarrierKind is
    | Compiler    // Mencegah pengurutan ulang kompilator saja
    | Acquire     // Pagar pemuatan
    | Release     // Pagar penyimpanan
    | AcqRel      // Acquire + release
    | SeqCst;     // Konsistensi sekuensial penuh

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // Data synchronization barrier

@intrinsic("isb")
public fn isb();   // Instruction synchronization barrier
```

Pada target ber-host (interpreter dan AOT), `barrier(kind)` saat ini
merupakan pembungkus no-op sementara `volatile_load_acquire` /
`volatile_store_release` dan intrinsik atomik membawa semantik pengurutan
eksplisit; build kernel dan terbenam memasangkan `volatile_*` dengan `dsb()`
dan `isb()`.


### `lowlevel/x86_64.vr` (khusus x86_64) {#lowlevel-x8664-vr-x8664-only}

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

// Manipulasi bit
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// Kriptografi
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// Istimewa & kendali kernel
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// Pewaktuan / serialisasi
rdtsc / rdtscp / mfence / lfence / sfence / pause

// I/O port
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (khusus aarch64) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// Setiap field kapabilitas memakai awalan `has_`, termasuk yang sebelumnya
// disingkat di sini; `sve_width` adalah satu-satunya UInt32.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // alias portabel
cpu_features() -> Aarch64CpuFeatures

// Float NEON
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// Integer NEON
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// Produk titik (akumulasi: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// Kriptografi
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// Atomik LSE
ldadd_i64 / swp_i64 / cas_i64

// Register sistem & eksepsi
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// Penghalang memori
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// Cache & TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// Petunjuk
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// Titik masuk awal
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// Prolog / epilog interupsi & kendali interupsi
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## Referensi silang {#cross-references}

- **[simd](/id/docs/stdlib/simd)** — pembungkus tingkat tinggi di atas intrinsik SIMD.
- **[math](/id/docs/stdlib/math)** — lapisan libm, tensor, dan GPU yang dibangun di atas intrinsik ini.
- **[mem](/id/docs/stdlib/mem)** — CBGR menggunakan intrinsik atomik + memori.
- **[sys](/id/docs/stdlib/sys)** — intrinsik syscall menggerakkan operasi platform.
- **[Bahasa → atribut](/id/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
