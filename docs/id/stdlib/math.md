---
sidebar_position: 1
title: math
description: "Tumpukan matematika berlapis — libm, linalg, kalkulus, tensor, autodiff, NN, SSM, agen, matematika murni."
status: partial
status_detail: "Pengujian kesesuaian interpreter lulus untuk core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), sementara subpohon komputasi ilmiah (termasuk advanced, autodiff, checked, complex, internal, tensor), jaringan saraf/SSM/agen, matematika murni dan ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology), dan kerangka kerja fondasi (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) memiliki cakupan interpreter parsial; paritas AOT native dilacak secara terpisah."
locale: "id"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/id/docs/stdlib/math"
---

# `core.math` — Matematika {#core-math-mathematics}

`core.math` adalah pustaka matematika berlapis milik Verum: tumpukan
komputasi ilmiah 10 lapisan bersama cabang matematika murni, ∞-topos, dan
kerangka kerja fondasi. Pustaka ini bebas libm — setiap rutin skalar,
transendental, dan aljabar linear diimplementasikan dalam Verum di atas
intrinsik CPU.

- **Lapisan ring** (`core/rings.toml`):
  - **Ring 2 (`data`)**: tumpukan matematika inti (`core.math` dan
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: submodul penghubung runtime dan vektor
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: katalog aksioma kerangka kerja eksternal dan
    pengenalan-diri (*self-recognition*) (`core.math.frameworks`,
    `core.math.foundations`).
- **Jalur mount:** `core.math` mengekspor ulang item yang umum digunakan dari
  Lapisan 0–7, atau impor submodul individual secara langsung (seperti
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott`, atau `core.math.frameworks`).
- **Kapan memilih `core.math` vs alternatifnya:** gunakan `core.math.simple`
  untuk pembantu tensor/pelatihan yang praktis, `core.math.advanced` untuk
  *tiling* eksplisit, penyangga (*buffer*), dan kernel CPU kustom, `core.simd`
  untuk jalur SIMD portabel mentah, serta `core.random` untuk generator acak
  semu skalar atau acak yang aman secara kriptografis.

## Memilih domain `core.math` {#choosing-a-math-domain}

| Beban kerja | Mulai dengan | Cincin | Titik masuk tipikal |
|---|---|---|---|
| Matematika skalar, aritmetika bilangan bulat, bilangan bulat besar, bitvektor | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Cincin 2 | `f64_decompose`, `BigUint`, pembagian Euclidean/floor/ceil |
| Vektor, matriks, dekomposisi, kalkulus numerik | `linalg`, `calculus`, `complex` | Cincin 2 | Operasi matriks, transpos, integrasi/diferensiasi numerik |
| Tensor, diferensiasi otomatis, jaringan saraf, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Cincin 2 | `DynTensor`, autodiff maju/mundur, lapisan (*layers*) |
| Kolektif terdistribusi & PRNG vektor | `distributed`, `random_vec` | Cincin 3 | Metadata kolektif, RNG vektor yang dapat dipisah |
| Matematika murni, HoTT/kubikal, ∞-topos & aksioma kerangka kerja | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Cincin 2 / Cincin 5 | Lintasan (*paths*), fibrasi, teori epistemik, OWL 2 FS |

## Mulai cepat {#quick-start}

Mount submodul terfokus secara langsung — di sini `core.math.integers` untuk pembagian Euclidean/floor dan operasi teori bilangan:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Status modul {#module-status}

Setiap modul `core.math.*` yang diaudit melacak kesesuaian dalam `core-tests/math/`
berdasarkan [konvensi status bersama](./status-convention.md#status-keywords):

| Modul | Status | Rangkaian kesesuaian |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — varian `DivMode`, pembagian Euclidean/floor/ceil, FPB/KPK (GCD/LCM), dan aritmetika modular |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — konstruksi `RandomKey` dan operasi kunci PRNG yang dapat dipisah |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` dan primitif status agen |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — aritmetika tak bertanda presisi sembarang `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — konstruktor dan operasi bitvektor berlebar-tetap |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — transpos matriks dan permukaan data aljabar linear |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — permukaan `OttType` teori tipe observasional |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — varian dan tag `Stratum` stratifikasi MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — rentang byte, pembawa bilangan bulat, kepemilikan penyimpanan, konversi tipe (cast), tampilan berlangkah (strided view), dan batas pada interpreter serta AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — perbandingan persis-bit untuk `exp`, `exp2`, `expm1`, `ln`, dan `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — himpunan bagian diferensiasi otomatis maju/mundur |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — tipe dan metadata komunikasi kolektif |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — nilai ekstrem bertanda, seri (tie), dan besaran di bawah interpreter serta AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` dan operasi `Int64` terperiksa/jenuh (saturating) |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — kategori hingga, objek, morfisme, dan pencarian komposisi |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — pembawa terdiferensiasi, deskriptor GPU, protokol jaringan saraf `Module`, primitif RAG/pagar pengaman/SSM, dan PRNG vektor |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Rangkaian matematika murni, ∞-topos, dan kategoris di [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) yang mencakup struktur aljabar/topologi/analitik, lintasan HoTT/kubikal, modalitas kohesif, ekstensi Kan, konvolusi Day, matriks densitas logika kuantum, protokol simplisial/kategori model/∞-kategori/∞-topos, aljabar sigma Giry, geometri diferensial sintetik, dan saksi pembawa epistemik/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Rangkaian pembawa aksioma kerangka kerja di [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) yang mencakup klasifikasi katastrofi, tag epistemik, jenis/hitungan OWL 2 FS, keunikan registri kerangka kerja kanonik, dan protokol saksi kategoris/geometris |

## Gambaran umum lapisan {#layer-overview}

Submodul datar di `core/math/` berupa berkas `.vr` tunggal (tanpa `/` di
akhir); hanya `frameworks/`, `foundations/`, `rich_s/`, dan `s_definable/`
yang berupa subdirektori.

```text
Lapisan 9  Agen, pagar pengaman & RAG             agent  guardrails  rag
Lapisan 8  Model ruang keadaan & terdistribusi    ssm  distributed (Ring 3)
Lapisan 7  Jaringan saraf                         nn
Lapisan 6  Diferensiasi otomatis                  differentiable  autodiff
Lapisan 5  GPU / akselerator                      gpu
Lapisan 4  Sistem tensor                          tensor
Lapisan 3  Analisis numerik & acak vektor         calculus  random_vec (Ring 3)  (PRNG skalar: core.random.deterministic)
Lapisan 2  Aljabar linear (gaya BLAS)             linalg
Lapisan 1  Matematika skalar                      constants  elementary  hyperbolic  special
Lapisan 0  Fondasi                                ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Matematika murni:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Fondasi ∞-topos:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Paket fondasi & kerangka kerja:** subdirektori `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, ditambah modul Diakrisis dan
MSFS tingkat atas (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Lainnya:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Lapisan 0 — Fondasi {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Fungsi dekomposisi mengembalikan rekaman dengan tiga bidang publik. `sign`
bernilai `true` untuk bit tanda negatif. `exponent` adalah bidang eksponen
berbias tak bertanda. `mantissa` berisi bit pecahan yang tersimpan. Fungsi
komposisi yang sesuai menerima tipe rekaman yang ditunjukkan di bawah ini.

| Format | Dekomposisi | Rekaman | Komposisi |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` dan `classify_f32` membedakan nilai nol, subnormal, normal,
tak hingga, dan NaN. Modul ini juga menyediakan predikat yang sesuai,
ditambah `signbit` dan `copysign`. Untuk binary64, `next_up` dan
`next_down` mengembalikan nilai terdekat yang dapat direpresentasikan ke
arah yang dipilih. `ulp_distance` menghitung langkah yang dapat
direpresentasikan, memperlakukan kedua nol bertanda sebagai sama, dan
mengembalikan `UInt64.MAX` jika salah satu masukan adalah NaN.

Intrinsik `core.intrinsics.conversion.f64_from_bits` menafsirkan ulang
`UInt64` sebagai binary64. Bitcast native dan konstanta titik mengambang
yang diserialisasi mempertahankan seluruh 64 bit, termasuk payload NaN.

Register interpreter mempertahankan setiap nilai hingga, tak hingga, dan
signalling NaN. Untuk quiet NaN, bit tanda dan 48 bit pecahan terbawah
selalu dipertahankan. Tiga bit payload teratas (bit pecahan 50 hingga 48)
menentukan quiet NaN mana yang muat secara persis. Quiet NaN positif muat
bila bit-bit ini bernilai nol. Quiet NaN negatif muat untuk nilai nol
hingga enam. Untuk kasus lainnya, bitcast eksplisit atau pemuatan
konstanta titik mengambang melaporkan batas register. Hasil aritmetika,
titik mengambang yang diimpor dari skrip atau pemanggilan asing, serta
titik mengambang yang dibaca dari penyimpanan terkemas mungkin sudah
membersihkan ketiga bit ini saat `f64_to_bits` mengamati nilainya.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Modul ini mengekspor `sqrt(x: Float) -> Float` dan
`sqrtf(x: Float32) -> Float32`. Keduanya mempertahankan tanda nol.
Keduanya mengembalikan positif tak hingga untuk positif tak hingga dan NaN
untuk masukan negatif tak nol. Interpreter dan kode native menggunakan akar
kuadrat pada presisi yang dideklarasikan.

`hypot(x, y)` dan `hypotf(x, y)` menghitung panjang vektor dua dimensi.
Jika salah satu komponen tak hingga, hasilnya adalah positif tak hingga
bahkan ketika komponen lainnya adalah NaN. Dua komponen nol menghasilkan
nol positif.

`cbrt(x)` dan `cbrtf(x)` menghitung akar pangkat tiga riil. Keduanya
mempertahankan tanda nol dan tak hingga serta menerima masukan hingga
negatif.

Keempat fungsi ini beroperasi pada signifikand bilangan bulat dan
membulatkan satu kali ke hasil terdekat yang dapat direpresentasikan,
memilih signifikand genap jika terjadi seri. Nama yang berakhiran `f`
menerima dan mengembalikan `Float32`. Dua lainnya menggunakan `Float`
(binary64).

Eksponensial alami `exp(x)` menghitung *e* pangkat *x*. Eksponensial basis
dua `exp2(x)` menghitung dua pangkat *x*. Keduanya menggunakan binary64.
Fungsi binary32 yang sesuai adalah `expf(x)` dan `exp2f(x)`.
Keempatnya mengembalikan satu untuk kedua tanda nol, nol untuk negatif tak
hingga, dan positif tak hingga untuk positif tak hingga. Masukan NaN
menghasilkan NaN.

Gunakan `expm1(x)` untuk *e* pangkat *x* dikurangi satu, atau `expm1f(x)`
untuk binary32. Fungsi ini mengurangi satu sebelum pembulatan. Ini menjaga
hasil kecil di dekat nol, di mana membulatkan eksponensial terlebih dahulu
dapat menghasilkan tepat satu. Keduanya mempertahankan tanda nol. Negatif
tak hingga dipetakan ke −1, positif tak hingga ke positif tak hingga, dan
NaN ke NaN.

Implementasinya membatasi hasil dengan aritmetika bilangan bulat. Untuk
eksponensial alami, ia terlebih dahulu mengapit sisa setelah mengurangi
kelipatan ln(2). Ia meningkatkan presisi hingga kedua titik ujung
membulatkan ke nilai yang sama, termasuk untuk hasil subnormal. Jika
anggaran presisi habis sebelum kedua titik ujung sepakat, operasi mengalami
panik.

Fungsi trigonometri (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`atan2`), hiperbolik (`sinh`, `cosh`, `tanh`), logaritmik (`ln`, `log2`,
`log10`, `ln1p`), dan pangkat (`pow`) yang tersisa — beserta padanan
binary32 `*f`-nya — juga diimplementasikan dalam Verum murni di
`core/math/ieee754_deterministic.vr`, menggunakan pengapitan titik tetap
adaptif yang dibangun semata-mata di atas intrinsik `sqrt_f64`/`sqrt_f32`
dan `f{32,64}_{to,from}_bits` yang terdaftar. Untuk fungsi transendental
tujuan umum yang lebih cepat tanpa pembulatan tepat per bit yang ketat,
lihat `core.math.libm` atau `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory menyediakan mod_pow
```

`gcd`, `gcd_binary`, dan `lcm` mengembalikan bilangan bulat bertanda tak
negatif. Mereka mengalami panik jika hasilnya melebihi `Int.MAX`. Bentuk
terperiksa `try_gcd` dan `try_lcm` mengembalikan `Maybe<Int>`. Misalnya,
`try_gcd(Int.MIN, -12)` mengembalikan `Some(4)`, dan `lcm(0, Int.MIN)`
mengembalikan nol.

`gcd_magnitude(a, b)` mengembalikan pembagi persis sebagai `UInt64`. Fungsi
ini juga tersedia sebagai `core.math.number_theory.gcd`. Untuk
`(Int.MIN, 0)` pembaginya adalah 9223372036854775808. Untuk menghitung
kelipatan persekutuan terkecil dengan hasil `UInt64`, gunakan
`try_lcm_magnitude(a, b)`. Fungsi ini mengembalikan `None` bila hasil kali
melebihi `UInt64.MAX`.

`core.math.number_theory.prime_factors` memfaktorkan magnitudo dan mengulang
setiap bilangan prima sesuai multiplisitasnya. Untuk `Int.MIN` ia
mengembalikan 63 angka dua. `IntFraction.try_new(p, q)` menyederhanakan
kedua komponen sebelum menguji rentang bertandanya. Ia mengembalikan `None`
untuk penyebut nol atau pecahan tersederhanakan yang tidak dapat memiliki
penyebut positif dengan kedua komponen dalam `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Pembungkus aritmetika aman dari luapan (lapisan tipis di atas intrinsik,
tetapi menggunakan tipe penyempurnaan untuk mendokumentasikan invarian).

### `math.big_uint` {#math-biguint}

Bilangan bulat tak bertanda presisi sembarang (`BigUint`) yang disimpan sebagai
limb `List<UInt32>` little-endian ternormalisasi tanpa limb nol di akhir
(`BigUint.zero()` memiliki nol limb). Dirancang untuk verifikasi RSA/DH kunci
publik dan aritmetika modular ketika bilangan bulat 64-bit tetap tidak mencukupi.

| Item | Tanda tangan | Semantik |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Identitas penjumlahan dan perkalian |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Konstruksi dari bilangan bulat tak bertanda 64-bit |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Dekode byte kawat big-endian (membuang byte nol di awal) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Enkode big-endian dengan pengisian nol di kiri hingga `target_len`; mengembalikan `Maybe.None` jika negatif atau terlalu kecil untuk memuat `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` jika dan hanya jika `self` tidak memiliki limb |
| `BigUint.bit_len` | `fn(&self) -> Int` | Posisi bit set tertinggi (`0` untuk nol) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | Perbandingan tiga-arah (`-1`, `0`, `+1`) dan kesetaraan nilai |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Penjumlahan tak bertanda eksak |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Mengembalikan `Maybe.None` saat underflow (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Perkalian limb klasik `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Pembagian panjang basis-`2^32` ternormalisasi (Algoritma D); mengembalikan `BigUint.zero()` jika `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Geser kiri logis sebanyak `n` bit |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Eksponensiasi biner kuadrat-dan-kalikan kanan-ke-kiri dengan reduksi modulo `modulus` di setiap langkah |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Tidak berjalan dalam waktu konstan"}
`core.math.big_uint` melakukan perkalian klasik waktu-variabel dan
eksponensiasi modular yang bergantung pada percabangan. Modul ini tepat untuk
verifikasi kunci publik dan eksponen publik, bukan untuk penandatanganan atau
dekripsi kunci rahasia atas eksponen yang sensitif.
:::

### `math.libm` {#math-libm}

Pustaka matematika skalar Verum murni (`sin`, `cos`, `exp`, `log`, `pow`,
dll.) yang diimplementasikan di atas primitif tingkat bit di atas dengan
nol ketergantungan pustaka C. `core.math.libm.atan` dan `atan2`
menggunakan deret polinomial pendek di dekat `|x| = 1`; utamakan
`core.math.elementary` untuk `atan`/`atan2` tereduksi rentang atau
`core.math.ieee754_deterministic` untuk hasil dengan pembulatan yang benar.

---

## Lapisan 1 — Matematika skalar {#layer-1-scalar-math}

### Perkalian kompleks {#complex-multiplication}

`core.math.complex.Complex<T>` mendukung `left * right` bila komponennya
mengimplementasikan `Copy` dan penjumlahan, pengurangan, serta perkalian
masing-masing mengembalikan `T`. Misalnya,
`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` sama dengan
`Complex<Int>.new(-7, 22)`.

Untuk komponen yang mengimplementasikan `Clone`, `left.product(&right)`
meminjam kedua operan dan mengalikan komponen hasil kloningnya. Jaga agar
operan tetap hidup jika tipe komponen dapat meminjam dari penerima klon.
`left.scale(&factor)` mengalikan kedua komponen dengan skalar pinjaman
bertipe `T`.

:::note{title="Perilaku dan presisi matematika skalar"}

Kontrol `core.math.elementary` yang tercatat menggunakan masukan tak nol
untuk membedakan fungsi yang dipilih dari hasil bernilai bawaan:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Masing-masing menghasilkan angka yang tepat. Penyimpangan yang tersisa
adalah presisi biasa, bukan pemanggilan fungsi yang salah: `exp`, `expm1`,
dan `log` mencapai sekitar sembilan digit signifikan, yang merupakan
implementasi Verum murni tumpukan ini alih-alih libm platform.

`atan` menggunakan reduksi rentang untuk mempertahankan jangkauan `(−π/2, π/2)`
dan menghindari konvergensi lambat dari deret Taylor pendek di dekat
`|x| = 1`. Perbandingan yang tercatat memberikan:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Galat maksimum yang tercatat pada `[−40, 40]` adalah `1.65e-10`; ini adalah
kontrol numerik terbatas, bukan jaminan untuk semua masukan titik
mengambang. `atan2` menggunakan implementasi yang sama.

**Tiga implementasi `atan`.** `core.math.elementary.atan` / `atan2`
menggunakan reduksi rentang dan mencapai akurasi sekitar `1.65e-10`
(`atan(1.0) ≈ 0.7853981636`); `core.math.libm.atan` / `atan2` mengevaluasi
deret Taylor pendek di dekat `|x| = 1` (`atan(1.0) ≈ 0.7543`); dan
`core.math.ieee754_deterministic.atan` / `atan2` menggunakan pengapitan
titik tetap adaptif untuk hasil binary64 dengan pembulatan yang benar
(`atan(1.0) = 0.7853981633974483`). `mount core.math.*` polos diarahkan ke
`core.math.elementary`; sebutkan modul secara eksplisit bila pembulatan
ketat diperlukan.

`core.math.elementary.asin` dan `acos` menerima nilai dalam `[−1, 1]` dan
mengembalikan radian. Pada `0.5`, hasilnya adalah π/6 dan π/3 hingga
presisi titik mengambang. Di dekat `1`, `acos` menghitung sudut kecil secara
langsung. Untuk masukan yang rentangnya tidak diketahui, `asin_safe` dan
`acos_safe` mengembalikan `None` untuk NaN atau nilai di luar interval.
:::

### `math.constants` {#math-constants}

Konstanta binary64/binary32 fundamental dan alias tipe penyempurnaan untuk
domain matematika:

| Simbol | Definisi / Nilai | Domain atau peran |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Konstanta `Float` | Konstanta lingkaran, eksponensial, dan rasio emas (ditambah `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Konstanta IEEE 754 `Float` | Nilai khusus dan batas binary64 (ditambah `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` untuk `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Interval terbuka `(0, 1)` (`Probability` mengalias `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Interval tertutup `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Sudut utama `[-π, π)` dalam radian |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Sudut tak negatif `[0, 2π)` dalam radian |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Koefisien korelasi `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Bilangan bulat tak negatif, bilangan bulat positif, dan dimensi matriks positif |

### `math.elementary` {#math-elementary}

```verum
// Trigonometri
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Eksponensial & logaritma
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Pangkat & akar
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Pembulatan
floor / ceil / round / rint / trunc / fract

// Min/maks/penjepitan
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Operasi terpadu
fma(a, b, c)                            // (a*b + c) dengan satu pembulatan
lerp(a, b, t)                            // interpolasi linear
inverse_lerp(a, b, x) -> Float           // posisi x di dalam [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // petakan ulang x dari [lo1, hi1] ke [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Varian aman — mengembalikan Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Fungsi hiperbolik dan hiperbolik invers Verum murni yang dibangun di atas
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Fungsi khusus Verum murni (aproksimasi Lanczos / Stirling dan ekspansi
deret) yang dibangun di atas `core.math.elementary`.

---

## Lapisan 2 — Aljabar linear {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` menerima daftar berurutan baris
(row-major). Kedua dimensi harus tak negatif, hasil kalinya harus muat
dalam `Int`, dan daftar harus memiliki tepat sebanyak itu elemen. Daftar
kosong dapat merepresentasikan matriks dengan nol baris atau nol kolom.
`get(row, col)` dan `set(row, col, value)` mensyaratkan kedua koordinat
berada di dalam sumbunya masing-masing. Koordinat di luar batas akan
mengalami panik.

`transpose()` menukar jumlah baris dan kolom, termasuk bila salah satunya
nol. `matmul()` pada matriks `m` kali `k` dan matriks `k` kali `n`
mengembalikan matriks `m` kali `n` dalam urutan baris-utama. Ketika `k`
bernilai nol, setiap entri keluaran adalah identitas penjumlahan.
`matvec()` mengikuti aturan yang sama untuk setiap baris keluaran.

`Vector.get(i)` dan `Matrix.get(row, col)` mengembalikan elemen berdasarkan
nilai. Keduanya mengalami panik pada indeks di luar batas. Penerima
`@noescape &self`-nya membatasi peminjaman bersama kontainer pada pemanggilan
tersebut. Referensi apa pun yang tersimpan di dalam elemen yang
dikembalikan mempertahankan masa hidup aslinya.

`Vector.get_ref(i)` dan `Matrix.get_ref(row, col)` mengembalikan referensi
bersama ke elemen yang tersimpan. Keduanya memeriksa setiap indeks,
termasuk batas bawahnya. Gunakan pengakses ini untuk memeriksa elemen
afin melalui pemiliknya. Untuk elemen yang dapat disalin, `Vector.get_or(i,
default)` mengembalikan elemen tersebut bila indeks berada dalam batas dan
nilai yang diberikan jika sebaliknya.

`clone()` pada kedua kontainer mensyaratkan `T: Clone` dan memanggil
implementasi kloning elemennya. `Vector.swap(&mut other)` menukar daftar
pendukung vektor yang panjangnya sama. `Matrix.swap_rows(i, j)` menukar
kedua baris di tempat. Kedua penukaran juga mendukung elemen tanpa
implementasi kloning.

`gemv` menerima `Transpose.NoTrans`, `Transpose.Trans`, dan
`Transpose.ConjTrans`. Untuk matriks dengan `m` baris dan `n` kolom,
perkalian tertransposisi membaca `m` elemen masukan dan memperbarui `n`
elemen keluaran. Ketidakcocokan bentuk mengalami panik.

`gemm` menghitung `C = α op(A) op(B) + β C`. Kedua bendera transposisi
secara independen memilih matriks asli, transposisinya, atau transposisi
konjugat kompleksnya. Dimensi dalam harus cocok, dan `C` harus memiliki
jumlah baris dan kolom hasil. Dengan dimensi dalam kosong, operasi
menskalakan `C` dengan `β`.

`trsm` menimpa `B` dengan solusi dari `op(A) X = α B` di sisi kiri atau
`X op(A) = α B` di sisi kanan. Bendera segitiga menggambarkan matriks
persegi `A` yang tersimpan sebelum transposisi. `DiagonalType.Unit`
memperlakukan diagonalnya sebagai angka satu.

`syrk` memperbarui segitiga terpilih dari keluaran persegi dengan
`α A Aᵀ + β C` atau `α Aᵀ A + β C`. Segitiga yang berlawanan tetap
mempertahankan entri aslinya. Hasil kali simetris ini menggunakan
transposisi biasa bahkan ketika pemanggil memberikan `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` dan `Matrix<T>` memiliki dimensi waktu-jalan.
`StaticVector<T, N>` dan `StaticMatrix<T, M, N>` membawa dimensi
positifnya sebagai parameter `meta USize`. `StaticMatrix.from_rows`
menerima tepat `M` baris berisi `N` elemen. Pemanggilan `into_rows()`
mengkonsumsi matriks dan mengembalikan baris-baris dalam urutan aslinya.
Interpreter VBC (bytecode Verum) mendukung ekstraksi baris tetap ini.
Kompilasi native untuk program yang mengekstrak dan mengindeksnya dapat
berhenti saat membuktikan penyimpanan larik yang dikembalikan melintasi
alur kendali.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Tingkat 1 (operasi vektor)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // indeks dari |elemen| maksimum
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Tingkat 2 (matriks-vektor)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // solusi segitiga
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // rank-1 simetris

// Tingkat 3 (matriks-matriks)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Dekomposisi
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Pemecah
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` memilih pivot berdasarkan magnitudo di setiap kolom. `T`
adalah tipe elemen matriks dan `R` adalah tipe riil yang dikembalikan oleh
normanya. Gunakan `lu_solve` dengan faktor persegi yang sama untuk ruas
kanan berturut-turut. Nilai nol persis pada diagonal faktor atas
menyebabkan `lu_solve` mengalami panik. `solve<T, R>` mengembalikan
`Maybe.None` untuk matriks persegi singular. `inverse<T, R>` memecahkan
setiap kolom invers dengan satu faktorisasi LU dan juga mengembalikan
`Maybe.None` untuk matriks singular.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` memfaktorkan matriks persegi definit positif simetris
menggunakan segitiga bawahnya. Pivot tak positif mengembalikan
`Maybe.None`. Teruskan faktor ke `cholesky_solve` untuk memecahkan sistem
lain dengan matriks yang sama.

Untuk matriks riil dengan baris minimal sebanyak kolomnya, `qr_solve`
menggunakan faktorisasi QR Householder-nya untuk memecahkan kuadrat
terkecil. Untuk peringkat kolom penuh, residunya ortogonal terhadap
kolom masukan. Jika entri diagonal faktor segitiga memiliki magnitudo
paling banyak sebesar epsilon mesin, `qr_solve` menetapkan komponen solusi
tersebut ke nol.

Untuk matriks riil hingga dengan `m` baris dan `n` kolom,
`svd(&a).into_factors()` mengembalikan `(u, values, vt)`. Dengan
`k = min(m, n)`, `u` memiliki `k` kolom ortonormal, `values` berisi `k`
nilai singular tak negatif dalam urutan menurun, dan `vt` adalah faktor
kanan tertransposisi `n` kali `n` penuh. Mengalikan `u`, diagonal dari
`values`, dan `k` baris pertama `vt` merekonstruksi `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` mengembalikan `Maybe.Some` dari rasio nilai singular terbesar
terhadap yang terkecil. Spektrum kosong atau nilai singular terkecil nol
menghasilkan `Maybe.None`. `cond(&a)` mengalami panik pada spektrum kosong.
Untuk matriks singular, ia membagi satu dengan nol dalam tipe skalar.
`Float` dan `Float32` mengembalikan positif tak hingga. `rank(&a, tol)`
menghitung nilai singular yang secara ketat di atas toleransi absolut tak
negatif. Kolom-kolom `null_space(&a, tol)` membentuk basis ortonormal untuk
ruang nol kanan yang sesuai.

Untuk matriks persegi simetris hingga, `eigh(&a).into_eigenpairs()`
mengembalikan nilai eigen dalam urutan menurun dan matriks yang kolomnya
adalah vektor eigen yang sesuai. Masukan asimetris memicu asersi.
`into_eigenvalues()` mengkonsumsi dekomposisi yang sama dan hanya
mengembalikan nilai eigennya sebagai `List<T>`.

Untuk matriks persegi riil hingga, `schur(&a).into_factors()` mengembalikan
`(t, z)`. Kolom ortogonal dari `z` memenuhi `a z = z t`. Diagonal `t`
berisi blok riil satu-kali-satu dan blok dua-kali-dua untuk pasangan
konjugat. `eig(&a).into_parts()` mengembalikan vektor paralel bagian riil
dan imajiner dalam urutan blok. Setiap pasangan konjugat mencantumkan
bagian imajiner positifnya terlebih dahulu. Iterasi Schur mengalami panik
jika mencapai batas iterasinya.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` dimulai dengan vektor bernilai satu
semua yang ternormalisasi. Ia berhenti ketika norma Euklides dari
`a v − λ v` paling banyak `tol` atau anggaran iterasi habis.
`inverse_iteration(&a, sigma, max_iter, tol)` menggunakan ulang faktorisasi
`a − sigma I`. Vektor satuan berturut-turut yang hanya berbeda tanda
merepresentasikan arah yang sama. Pemecahan tergeser yang singular
mengalami panik.

---

## Lapisan 3 — Analisis numerik & acak {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Diferensiasi
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // turunan kedua, O(h²)
diff_central_5pt(f, x, h) -> Float           // stensil 5-titik, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // beda pusat dengan optimal_h
richardson(f, x, h, order: USize) -> Float   // orde dalam 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Integrasi
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // mensyaratkan n genap positif
simpson38(f, a, b, n: USize) -> Float        // mensyaratkan n positif habis dibagi 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2-, 3-, atau 5-titik (bawaan 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Pemecah PDB (ODE) — sistem dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Pencarian akar
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // membawa aproksimasi terakhir

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // turunan eksplisit df
newton(f, x0, tol, max_iter: USize) -> RootResult               // bebas turunan (beda pusat)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Optimasi
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Perhatikan perbedaan antara `newton` dan `newton_raphson`: `newton`
bebas turunan dan mengaproksimasi `f'(x)` melalui beda pusat menggunakan
`optimal_h(x)`, sedangkan `newton_raphson` menerima turunan analitis `df`.
Setiap pencari akar mengembalikan `RootResult` (`Found(x)` atau
`NoConvergence(last)`), dan setiap pengoptimal mengembalikan `OptimResult`
(membawa titik akhir `x`, nilai objektif `f_val`, bendera konvergensi
`converged`, dan `iterations`).

### Pengambilan sampel acak (`core.random.deterministic`) {#mathrandom}

Generator pseudorandom deterministik serta distribusi skalar dan daftar
berada di `core.random.deterministic` (Ring 1.5). Pengambil sampel bernilai
vektor yang mengembalikan atau meminjam `core.math.linalg.Vector<Float>`
berada secara terpisah di `core.math.random_vec` (Ring 3, didokumentasikan
di bawah).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// GENERATOR MENTAH — aliran bit, tidak lebih.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // dua kata: seed dan stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// PENGAMBILAN SAMPEL — `Rng` adalah REKAMAN yang menyimpan kunci, dan memiliki
// metode distribusi berkeadaan. Generator mentah di atas TIDAK memiliki ini.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```
```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Pengambil sampel skalar dan daftar penerima-kunci di core.random.deterministic"}
`Rng` adalah pembungkus berkeadaan atas `RandomKey` (`{ high: UInt64, low: UInt64 }`),
sedangkan generator mentah seperti `XorShift128` dan `PCG` merupakan tipe terpisah.
Fungsi bebas penerima-kunci tak-berkeadaan di `core.random.deterministic`
mencakup `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (mengembalikan `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement`, dan
`choice_without_replacement`.

Pengambil sampel `Vector<Float>` — termasuk `categorical`, `categorical_logits`,
`multinomial`, dan generator vektor `*_vec` — berada di
`core.math.random_vec`, bukan `core.random.deterministic`.
:::

### Pengambil sampel vektor (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` menjembatani `core.random.deterministic.RandomKey`
(Ring 1.5) dan `core.math.linalg.Vector<Float>` (Ring 2), sehingga
ditempatkan di **Ring 3 (`runtime`)** untuk menjaga ketergantungan ring
ke bawah secara ketat. Setiap fungsi membagi `RandomKey` yang diberikan menjadi
subkunci per elemen yang independen melalui `key.split_n(...)`.

| Fungsi | Tanda tangan | Semantik |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Mengambil sampel `n` nilai independen dalam `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Mengambil sampel `n` nilai independen dalam `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Mengambil sampel `n` nilai normal baku `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Mengambil sampel `n` nilai normal `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Mengambil sampel `n` penarikan eksponensial dengan laju `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Mengambil sampel satu indeks kategori dalam `0..probs.len()` dari probabilitas ternormalisasi |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Pengambilan sampel Gumbel-max yang stabil secara numerik dari log-probabilitas tak ternormalisasi |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Menarik `n` sampel kategoris independen dan mengembalikan hitungan per kategori |

---

## Lapisan 4 — Sistem tensor {#layer-4-tensor-system}

`DynTensor<T>` memiliki tipe elemen dan bentuk yang ditentukan saat waktu
jalan. `Tensor<T>` dan `RuntimeShapedTensor<T>` adalah alias untuk tipe
yang sama. `DynTensor<USize>` dapat membawa indeks, dan `DynTensor<Bool>`
dapat membawa predikat yang dihasilkan oleh perbandingan per elemen.
Teruskan masker tersebut ke `where_tensor(&mask, &x, &y)` untuk memilih
elemen dari `x` pada setiap posisi `true` dan dari `y` pada setiap posisi
`false`. Ketiga tensor harus memiliki bentuk dan perangkat yang sama.
Hasilnya mempertahankan bentuk dan tipe elemen `x`. Pada CPU,
`ge(&scores, &zero)` menyertakan skor yang sama dengan nol. Untuk skor
`[-1, 3, 0, -2]`, masker memilih nilai kedua dan ketiga dari `x` serta
nilai pertama dan keempat dari `y`. Setiap operan menggunakan stride-nya
sendiri.

Kueri bentuk menggunakan antarmuka yang sama untuk setiap tipe elemen.
`rank()` dan `ndim()` memberikan jumlah sumbu. `dim(axis)` membaca panjang
satu sumbu dan mensyaratkan `axis < rank()`. Fungsi aritmetika
mendeklarasikan persyaratannya sendiri. Misalnya, `tensor_sqrt`
mensyaratkan elemen `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Kompilator menerima kueri peringkat pada tensor indeks. Menerapkan
`tensor_sqrt` ke tensor tersebut menghasilkan galat batas pada titik
pemanggilan. Pembedaan yang sama berlaku untuk fungsi generik terhadap
tipe elemen.

`core.math.tensor.Device.from_device_id(id)` mengonversi pengidentifikasi
registri menjadi `Maybe<Device>`. Pengidentifikasi CPU menghasilkan
`Maybe.Some(Device.CPU)`. GPU terindeks mempertahankan indeksnya.
Pengidentifikasi TPU menghasilkan `Maybe.None`. `Device.current()` membaca
penempatan ini dari `ComputeDevice` yang disediakan. Dua penempatan CPU
bernilai sama. Dua penempatan GPU bernilai sama bila indeks perangkatnya
cocok. Penempatan CPU dan penempatan GPU bernilai tidak sama.
`core.math.simple.device()` membaca penempatan bawaan registri. Keduanya
melaporkan penempatan yang tidak didukung jika pengidentifikasi terpilih
tidak dapat direpresentasikan.

Konstruktor `core.math.simple` yaitu `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye`, dan `tensor` mensyaratkan `ComputeDevice` pemanggil.
`layer_norm(shape)` menggunakan konteks yang sama untuk membuat tensor
skala dan bias. `rms_norm(width)` menggunakannya untuk membuat tensor skala.
Fungsi pengambilan sampel `rand` dan `randn`, serta konstruktor lapisan
`linear` dan `linear_no_bias`, mensyaratkan `Random` maupun
`ComputeDevice`. Pemanggil dapat mendeklarasikan konteks ini dalam tanda
tangannya atau menyediakannya sebelum pemanggilan. Misalnya, deklarasi
berikut lolos pemeriksaan tipe.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` menerima panjang sumbu bertanda. Satu nilai
`-1` meminta panjang unik yang mempertahankan jumlah elemen masukan. Untuk
24 elemen, `[2, -1, 3]` diselesaikan menjadi `[2, 4, 3]`. Bentuk kosong
mendeskripsikan satu skalar. Untuk tensor kosong, `[3, -1]` diselesaikan
menjadi `[3, 0]`, sedangkan `[0, -1]` membiarkan sumbu yang disimpulkan
menjadi ambigu. Perhitungan bentuk menolak banyak sumbu yang disimpulkan,
panjang negatif lainnya, hasil kali yang melebihi `USize`, dan perubahan
jumlah elemen.

Tensor terisi menggunakan penyimpanan CPU yang dipilih oleh
`ComputeDevice` pemanggil. `full<Float>` menyimpan nilai 64-bit dan
`full<Float32>` menyimpan nilai 32-bit. `zeros_like`, `ones_like`, dan
`full_like` mengalokasikan pada perangkat tensor masukan dengan bentuknya.
Bentuk kosong berisi satu skalar. Sumbu berpanjang nol membuat tensor
kosong dan mempertahankan panjang sumbu lainnya. Penyimpanan CPU mendukung
hingga delapan sumbu. Permintaan untuk mengisi pada GPU gagal sebelum
alokasi.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Dengan penyedia CPU, `make_sheet().get(&[1, 2])` membaca `-3.5` dan lima
koordinat lainnya mempertahankan `7.25`. Pabrik CPU `eye`, `arange`, dan
`linspace` mengekspos bentuk dan tipe elemen penyimpanan terhitungnya.
Misalnya, `eye(2)` memiliki bentuk `[2, 2]`, dengan angka satu pada
diagonalnya.

`core.math.tensor.mm` mengalikan dua tensor berperingkat dua. Misalnya,
`[[1, -2, 3], [4, 0, -1]]` dikali `[[2, 1], [-1, 3], [0, 2]]`
menghasilkan `[[4, 1], [8, 2]]`. `bmm` memasangkan matriks dalam dua
tensor berperingkat tiga dengan ukuran batch yang sama. `matmul` menyiarkan
dimensi batch awal dan mengontraksikan sumbu terakhir operan kiri dengan
sumbu baris matriks operan kanan. Sumbu batch tunggal dapat mengembang
secara independen. Dua vektor menghasilkan hasil kali titik skalar. Vektor
yang dipasangkan dengan matriks menghasilkan vektor. Kontraksi kosong
menghasilkan nol. Dimensi kontraksi atau batch yang tidak kompatibel
memunculkan galat.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)`
menghitung elemen dalam urutan logis `source`. Offset memilih elemen
pertama. Bentuk `[2, 2]`, stride `[3, -1]`, dan offset `2` memilih indeks
`[[2, 1], [5, 4]]`. Tampilan mempertahankan tensor dasar. Panggil
`to_tensor()` untuk mewujudkan nilai-nilai yang dipilih.

`core.math.advanced.tensor_with_buffer` meminjam irisan yang dapat ditulis
tanpa menyalin elemennya. Dengan bentuk `[2, 2]` dan stride `[3, 1]`,
kedua baris menempati posisi `0, 1` dan `3, 4`. Elemen pada posisi `2`
tetap tidak tersentuh. Simpan tampilan yang dikembalikan oleh `write` untuk
akses berikutnya. Untuk urutan baris terbalik, gunakan
`HostTensorView<Float>.at_offset` dengan stride `[-3, 1]` dan asal `3`.
Sumbu yang dapat ditulis harus memiliki rentang yang saling lepas.

`core.math.internal.tensor_debug_info` mengambil cuplikan dari `DynTensor`.
Bidang `id`-nya mengidentifikasi hasil di dalam runtime. `storage_size`
menghitung byte payload yang dialokasikan, yang dapat berbeda dari jumlah
elemen logis dikalikan ukuran tipe elemen.

Untuk dua matriks CPU, atur `PrecisionMode` ke `MatrixFloat32` untuk
elemen `Float32` atau `MatrixFloat64` untuk `Float`. Kedua mode membulatkan
ke terdekat, dengan seri ke genap, dan mempertahankan nilai subnormal.
`core.math.advanced.matmul_precise` menggunakan ubin berukuran 32 di
sepanjang setiap sumbu. `matmul_tiled` menerima tiga ukuran ubin positif
dan mensyaratkan `ComputeDevice` CPU. Keduanya menolak tipe elemen yang
tidak cocok serta mode `Float16`, `BFloat16`, dan `TensorFloat32`.

Di `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)`
mengambil kepemilikan batch nilai `CpuTask`. `record_event(&work, 2)`
menandai titik setelah dua tugas tanpa menjalankannya. Simpan aliran yang
dikembalikan oleh `wait_event(work, &event)`. Pemanggilan tersebut
menjalankan tugas hingga titik itu tanpa mengulang tugas yang telah selesai.
`stream_synchronize` menjalankan sisanya dan mengembalikan aliran.
`with_stream` menjalankan tugas yang tersisa dan meneruskan keadaan akhir
ke callback. Aliran menolak peristiwa dari batch lain dan tidak dapat
mengirimkan pekerjaan ke GPU.

Untuk mendaftarkan kernel CPU di `core.math.advanced`, simpan
`KernelRegistry<T>` baru yang dikembalikan `register_kernel` saat berhasil.
Registri asli tetap tidak berubah.
`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)`
mencari nama yang tepat dan meminjam tensor masukan. Ia menerima tensor
CPU bertipe `Float` atau `Float32` serta memeriksa dukungan SIMD target
dan jumlah masukan sebelum menjalankan salah satu callback. Callback bentuk
dijalankan terlebih dahulu. Jika kernel mengembalikan peringkat atau panjang
sumbu yang berbeda, pemanggilan mengembalikan `KernelError.ShapeMismatch`.

Untuk tensor indeks `indices: DynTensor<USize>`, `indices.cast<Float32>()`
mempertahankan bentuk dan membulatkan setiap bilangan bulat secara langsung
ke binary32. Misalnya, `16777217` menjadi `16777216`. Simpan tensor indeks
asli untuk pencarian persis.

### Reduksi dan klasifikasi {#reductions-and-classification}

Di VBC, `core.math.simple.sum`, `mean`, `min`, dan `max` mereduksi seluruh
tensor menjadi skalar. `sum_dim` dan `mean_dim` menghapus sumbu terpilih
dan mempertahankan sumbu tersisa secara berurutan. Sumbu negatif dihitung
dari belakang. Untuk tensor yang berisi bilangan bulat dari 0 hingga 23
dalam bentuk `[2, 3, 4]`, jumlah sepanjang sumbu 1 memiliki bentuk `[2, 4]`
dan elemennya pada `[1, 2]` adalah 54. `core.math.tensor.sum_keepdim`
mempertahankan sumbu tersebut dengan panjang satu. Sumbu di luar peringkat
tensor memunculkan galat. Pada backend native macOS, reduksi sumbu pada
bentuk `[2, 3]` dapat menghasilkan tensor satu elemen di tempat yang
memerlukan tiga jumlah kolom.

Di VBC, `core.math.tensor.softmax` dan `log_softmax` menormalisasi setiap
jalur sepanjang sumbu terpilih. Baris bersifat independen bila sumbunya
adalah `-1`. Untuk logit `[[1000, 1001], [1000, 999]]`, baris pertama
memiliki probabilitas `[0.26894142, 0.73105858]`. Sepanjang sumbu `0`,
kolom pertama memiliki probabilitas `[0.5, 0.5]`. Kedua fungsi
mempertahankan bentuk dan tipe elemen tensor. Softmax native
menormalisasi semua elemen secara bersamaan alih-alih per sumbu.

`core.math.tensor.one_hot<Float32>(labels, 3)` mengubah `DynTensor<USize>`
yang berisi `[2, 0, 1]` menjadi tiga baris `[0, 0, 1]`, `[1, 0, 0]`, dan
`[0, 1, 0]` di VBC. `one_hot<Float>` menghasilkan entri presisi ganda.
Label harus membentuk tensor berperingkat satu, jumlah kelas harus positif,
dan setiap label harus lebih kecil dari jumlah tersebut. Vektor label
kosong menghasilkan bentuk `[0, classes]`. Operasi one-hot native
memunculkan galat.

`core.math.tensor.accuracy` menghitung elemen yang sama pada tensor
berbentuk sama. `top_k_accuracy` menerima skor berbentuk `[rows, classes]`
dan satu indeks kelas per baris, yang dapat berasal dari `argmax_axis`.
Ketika skor seri, indeks kelas yang lebih rendah berada di peringkat lebih
tinggi. Indeks kelas harus berada dalam rentang, dan `k` harus berada di
antara satu dan jumlah kelas. Untuk skor dan label bertanda,
`true_positives`, `false_positives`, dan `false_negatives` menggunakan
nilai lebih besar dari nol sebagai kelas positif.

Di VBC dengan penyedia komputasi CPU, `bernoulli<Float>(shape, p)`
mengambil satu penarikan seragam dari penyedia `Random` yang aktif per
elemen. Penarikan di bawah `p` menghasilkan 1.0, dan penarikan yang sama
dengan atau di atas `p` menghasilkan 0.0. Rentang yang diterima untuk `p`
adalah 0 hingga 1 inklusif. Untuk logit berbentuk `[rows, classes]`,
`categorical_sample<Float>(&logits)` menarik satu kali per logit dan
mengembalikan satu indeks kelas bilangan bulat untuk setiap baris.



---

## Lapisan 5 — GPU {#layer-5-gpu}

`get_registry()` menemukan perangkat pada pemanggilan pertamanya dan
mengembalikan cuplikan bersama. CPU menempati indeks nol.
`get_registry().get_device(DeviceId.cpu())` mengembalikan informasi prosesornya, dan
`select_device(DeviceSelector.ByIndex(i))` mengembalikan `None` untuk
indeks di luar registri. Pada interpreter bawaan, alokasi dan penyalinan
pada `DeviceId.cpu()` menggunakan memori host. Enumerasi GPU fisik melalui
registri ini tidak tersedia untuk Metal, CUDA, ROCm, dan Vulkan.

| Operasi | Hasil |
|---|---|
| `get_registry().device_count()` | Jumlah perangkat terdaftar, termasuk CPU |
| `GPUBuffer.allocate(count, device)` | Penyimpanan milik sendiri untuk `count` elemen bertipe buffer yang dideklarasikan |
| `to_device(&values[..], device)` | Buffer milik sendiri berisi elemen dari irisan host |
| `to_host(&buffer)` | `List<T>` baru dalam urutan elemen asli |
| `buffer.free()` | Mengkonsumsi buffer dan melepaskan alokasinya |
| `parallel_devices(&ids[..], &data[..], f)` | Menerapkan `f(device, &element)` sesuai urutan perangkat dan mengembalikan hasilnya dalam daftar |

Transfer menerima bilangan bulat berukuran mesin, bilangan bulat 8-, 16-,
32-, dan 64-bit, `Float32`, serta `Float`. Mereka memeriksa tipe elemen dan
jumlah byte sebelum menyalin. Irisan numerik kosong menghasilkan buffer
kosong dan dibaca kembali sebagai daftar kosong. Pemetaan perangkat
mensyaratkan setidaknya satu elemen masukan per perangkat yang diminta.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` memajukan `DevicePtr<T>` sebanyak `n` elemen.
Pegangan asli mempertahankan alamatnya. Memajukan tiga elemen bergerak
tiga byte untuk `UInt8` dan enam byte untuk `UInt16`. Offset byte harus
muat dalam `ISize`. Hasilnya harus tetap berada dalam alokasi yang sama
atau menunjuk satu posisi melewati akhirnya. Hanya penunjuk dalam batas
yang dapat didereferensikan.

`MemorySpace` mendeskripsikan penempatan, dan `PinnedBuffer<T>`
mengidentifikasi rentang host tersemat (pinned). API kernel mendeklarasikan
`launch(config, kernel, args)` dan `device_synchronize()`. Tipe aliran,
peristiwa, dan grafnya adalah `GpuStream`, `GpuEvent`, dan `CudaGraph`.

Lihat [`simd.gpu`](/id/docs/stdlib/simd#gpu-simd-gpu) dan
[`intrinsics → gpu`](/id/docs/stdlib/intrinsics#gpu) untuk intrinsik
sisi perangkat.

---

## Lapisan 6 — Diferensiasi otomatis {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Memilih ForwardMode bila output_dim > input_dim, selain itu ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradien
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Produk Vektor-Jacobian
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Orde lebih tinggi
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // produk Hessian-vektor
gnvp(f, &x, &v) -> Vector<Float>            // produk Gauss–Newton

// Kontrol
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Memori
core.math.autodiff.checkpoint(f, x)         // menandai pita gradien aktif
recompute(values)
```

`ComputeGraph.new()` membuat graf kosong. Metode `record_op` merekam
ketergantungan dalam urutan operan. Masukan eksternal tidak menyumbang
sisi. Menggunakan nilai terhitung dua kali menambahkan dua sisi. Memakai
ulang ID keluaran atau memakai masukan sebagai keluaran mengembalikan galat
tanpa mengubah graf. Perekaman saja tidak menghitung gradien.

`core.math.autodiff.TensorTape` merekam operasi CPU secara eksplisit.
Panggil `watch(&w)` pada setiap daun. Gunakan `apply` untuk `Add`, `Sub`,
`Mul`, `Div`, `Neg`, dan `Sum` penuh. Untuk operasi kustom, panggil
`register_vjp` dan `apply_custom` pada pita yang sama. `backward(&loss)`
mensyaratkan rugi terekam dengan satu elemen. `get_grad(&w)` mengembalikan
gradien hanya untuk daun yang berkontribusi pada rugi.

Untuk merata-ratakan gradien selama dua langkah, gunakan
`accumulated_backward(&first, 2, false)`, panggil `watch` lagi pada bobot
yang sama, rekam graf kedua, dan panggil
`accumulated_backward(&second, 2, true)`. Hanya langkah terakhir yang
membuat rata-rata lokal tersedia. Untuk `w = 3` dan rugi `w²` serta `4w`,
gradiennya adalah `(6 + 4) / 2 = 5`. Mulai pita baru untuk batch berikutnya.

### Cakupan perekaman {#recording-scopes}

`GradientScope.no_grad()` menangguhkan perekaman pada pita saat ini.
`GradientScope.enable_grad()` dapat melanjutkan perekaman di dalam cakupan
`no_grad`. `GradientScope.inference_mode()` menjaga perekaman tetap
ditangguhkan melalui pemanggilan bersarang ke `enable_grad`. Menjatuhkan
penjaga mengembalikan mode yang melingkupinya. Pengecualian terperiksa
mengembalikan mode yang aktif saat memasuki ekspresi `try` blok pemulihan.

Perekaman mengikuti komputasi aktif dan tidak mensyaratkan penyedia
`AutodiffContext`. `with_no_grad(f)` dan `with_inference(f)` menahan
penjaga yang sesuai selama `f` berjalan. Memulai turunan saat perekaman
ditangguhkan melaporkan galat. Perhitungan skalar yang dilakukan saat
perekaman ditangguhkan tetap menyumbangkan nilainya ke hasil dan
menyumbangkan nol ke turunannya.

### Posisi titik pemeriksaan {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)`
mengembalikan posisi lapisan dalam urutan menaik. Urutan kosong tidak
memiliki posisi. Untuk urutan tak kosong, posisi nol merepresentasikan
masukan awal. Anggaran membatasi berapa banyak posisi tambahan yang
disimpan jadwal. Sembilan lapisan dengan satu slot tambahan memberikan
`[0, 5]`. Dengan delapan slot, penspasian akar kuadrat memberikan
`[0, 3, 6]`.

### Titik pemeriksaan tensor {#tensor-checkpoints}

Pada interpreter bytecode, `core.math.advanced.checkpoint(segment, inputs)`
menjalankan segmen tensor satu kali. `GradientCheckpoint`-nya memiliki
segmen dan tensor masukannya. Panggil `value()` untuk hasil maju dan
`pullback(seed)` untuk daftar gradien masukan dalam urutan masukan. Setiap
pullback menghitung ulang segmen. Implementasikan `CheckpointSegment.forward`
agar pemutaran ulang menghasilkan hasil yang sama dari masukan yang
tersimpan. `pullback`-nya menerima masukan tersebut, keluaran yang dihitung
ulang, dan gradien yang masuk. Sediakan produk vektor–Jacobian untuk
operasi Anda. Benih harus cocok dengan bentuk dan perangkat keluaran, serta
setiap gradien yang dikembalikan harus cocok dengan masukannya.

Untuk kuadrat dari 3, benih −2 menghasilkan gradien −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Untuk urutan segmen uner, `optimal_checkpoint(layers, input)` menyimpan
masukan pada setiap batas blok. Setiap blok berisi hingga
`ceil(sqrt(layers.len()))` lapisan. Lintasan mundur mengunjungi blok dalam
urutan terbalik, menghitung ulang keluaran setiap blok, dan menerapkan
pullback segmen dari terakhir ke pertama. Urutan kosong mengembalikan
masukan dan meneruskan benih. `core.math.autodiff.checkpoint` yang
berkualifikasi terpisah menandai pita gradien aktif dalam interpreter.
Gunakan API tensor di atas bila lintasan mundur perlu memutar ulang segmen
yang diberikan.

### Penskalaan rugi presisi campuran {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` menerima `Float`
positif hingga. `scale_loss` menerapkan skala tersebut sebelum membulatkan
hasil ke presisi penyimpanan tensor. Misalnya, dengan skala 4, gradien
Float32 tersimpan sebesar −10 dibuka skalanya menjadi −2.5.
`unscale_and_check(&mut grads)` memperbarui setiap tensor dalam daftar,
termasuk tampilan ber-stride. Ia mengembalikan `false` bila ada hasil yang
tak hingga atau NaN. Langkah itu membagi dua skala dan mengatur ulang
penghitung pertumbuhan. Setelah 2.000 langkah hingga berturut-turut, skala
digandakan. Pembaruan mempertahankan skala sebelumnya jika nilai baru akan
mengalami underflow menjadi nol atau overflow menjadi tak hingga.

### Hessian dari fungsi skalar {#hessians-of-scalar-functions}

`hessian(f)(&point)` mengevaluasi callback satu kali dan mengembalikan
`Matrix<Float>` persegi dalam urutan baris-utama. Setiap koordinat masukan
memiliki turunannya sendiri, termasuk koordinat dengan nilai yang sama.
Titik kosong menghasilkan matriks nol-kali-nol. Callback menerima
`Vector<Float>` bersama dan mengembalikan `Float` hingga. Gunakan
`point.get_or(i, 0.0)` untuk membaca koordinat.

`hvp(f, &point, &direction)` menghitung Hessian dikali arah dalam satu
lintasan terarah. Ia menerima satu komponen arah hingga per koordinat
masukan. Untuk `f(x, y) = x³ + 2xy + xy²` pada `(-2, 3)`, baris Hessian
adalah `[-12, 8]` dan `[8, -4]`. Arah `(2, -3)` menghasilkan `(-48, 28)`.

Kedua operasi mendiferensiasikan instruksi skalar yang dijangkau oleh
callback. Keduanya menolak koordinat masukan tak hingga dan melaporkan
galat jika callback menyimpan koordinat terdiferensiasi dalam bidang rekaman.

### Turunan mode maju skalar {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` mengembalikan `JVPResult`. Panggil `primal()` untuk
meminjam nilai `f(x)` dan `tangent()` untuk meminjam turunan berarahnya.
Callback berjalan satu kali. Untuk kuadrat dari 3, arah −2 menghasilkan
nilai primal 9 dan tangen −12. Arah nol menghasilkan tangen nol. Untuk
fungsi yang selalu mengembalikan 3, tangennya bernilai nol bahkan ketika
masukannya juga sama dengan 3.

Interpreter dan backend native macOS mendukung polinomial `Float` ini,
termasuk callback yang menangkap koefisien independen. Perekaman gradien
bersarang memunculkan galat diferensiasi orde lebih tinggi. Meneruskan
rekaman dengan implementasi `Differentiable`-nya sendiri memunculkan galat
pembawa tak didukung selama diferensiasi maju skalar.

### Gradien skalar dalam interpreter {#scalar-gradients-in-the-interpreter}

`grad(f)` mengembalikan fungsi turunan. `value_and_grad(f)` mengembalikan
fungsi yang mengevaluasi primal satu kali dan mengembalikan baik nilai
maupun turunannya. Tipe masukan untuk fungsi sinkron ini mengimplementasikan
`Differentiable` dan `Copy`. Saksi `Copy` memastikan bahwa penghentian
masukan tidak dapat menjalankan destruktor pengguna. Antarmuka `vjp` dan
`jvp` umum menerima masukan `Differentiable`. Pita skalarnya mengeksekusi
aritmetika `Float` di dalam interpreter.

Untuk `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` menghasilkan
`(20.0, 33.0)`, dan `value_and_grad(f)(-1.0)` menghasilkan
`(80.0, -107.0)`.

`grad_argnums(f, positions)` menerima callback dengan satu argumen
posisional. Memilih `[0]` mengembalikan daftar yang berisi kotangen argumen
tersebut. Memilih `[]` mengevaluasi callback satu kali dan mengembalikan
daftar kosong. Posisi berulang atau indeks di luar daftar parameter callback
memunculkan galat saat transformasi dibangun.

`jacobian` dan `gnvp` menerima callback bertipe `fn(&Vector<Float>) ->
Vector<Float>`. Masukan dan turunannya adalah vektor. Mengeksekusi produk
ini pada vektor tak kosong mensyaratkan perekaman agregat, yang tidak
didukung oleh pita interpreter skalar.

`vjp(f, x)` mengevaluasi `f` satu kali. Hasilnya menyimpan nilai primal dan
operasi yang terekam. Panggil `primal()` untuk meminjam nilai tersebut dan
`pullback(seed)` untuk mengalikan turunan dengan benih kotangen. Setiap
pullback dimulai dengan benih yang diberikan, sehingga Anda dapat
menggunakan ulang hasil setelah mendiferensiasikan masukan lain.

Untuk `f(x) = x³ − 4x + 1`, primal pada 2 adalah 1 dan turunannya adalah 8.
Benih −0.5 menghasilkan −4. Pada −1, primalnya adalah 4 dan turunannya
adalah −1. Benih 3 kemudian menghasilkan −3. Interpreter mempertahankan
pita skalar terekam setelah hasil keluar dari cakupan, sehingga perekaman
berulang dapat menumbuhkan memori.

Di dalam interpreter, setiap perekaman skalar dapat menampung hingga 65.536
simpul tensor. Masukan, hasil antara, dan setiap operan yang direkam
terpisah dihitung terhadap batas ini. Jika pita tidak dapat menyimpan
operasi lain, interpreter menolak turunan tersebut. Perekaman baru dimulai
dengan kapasitasnya sendiri.

Selama perekaman gradien `Float` skalar, metode sumber numerik terpilih
menyumbangkan aritmetika yang dieksekusi oleh tubuhnya. Penerima dan
argumen eksplisit mempertahankan koneksi gradiennya melintasi pemanggilan,
begitu pula skalar yang dikembalikan. Ini mencakup nilai langsung dan
referensi lokal yang diteruskan ke `self` berdasarkan nilai. Penerima
referensi yang asal pita gradiennya tidak dapat dipulihkan menghasilkan
galat gradien tak didukung. Aturan turunan bawaan untuk nama seperti `sin`
berlaku saat operasi bawaan tersebut dieksekusi. Metode sumber dengan nama
itu mengikuti tubuhnya sendiri.

Perilaku interpreter ini tidak menetapkan diferensiasi tensor atau native,
maupun memvalidasi transformasi kompilator terpisah untuk fungsi
`@differentiable`. Lihat [kompilasi autodiff](/id/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Atensi produk titik terskala {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` menerima kueri
berbentuk `[B,H,Q,D]`, kunci berbentuk `[B,H,K,D]`, dan nilai berbentuk
`[B,H,K,V]`. Keluarannya berbentuk `[B,H,Q,V]`. Ketiga tensor berbagi
perangkat. Setiap batch dan kepala menghitung softmax-nya sendiri atas
kunci dengan skala `1 / sqrt(D)`. Lebar fitur harus positif, dan urutan
kueri tak kosong memerlukan setidaknya satu kunci.

`memory_efficient_attention_pullback(q, k, v, dy)` menerima kotangen
dengan bentuk keluaran dan mengembalikan ketiga gradien masukan dalam
urutan kueri, kunci, dan nilai. Pullback menghitung ulang satu baris bobot
atensi pada satu waktu. Kedua fungsi mendukung tensor `Float` dan
`Float32` CPU di dalam interpreter. Panggil pullback tensor secara langsung
untuk operasi ini.

Untuk satu batch dan satu kepala, kueri `[0, ln(3)]` dan kunci `[0, 1]`
memberikan probabilitas baris `[1/2, 1/2]` dan `[1/4, 3/4]`. Dengan nilai
`[[2, -1], [6, 3]]`, keluarannya adalah `[[4, 1], [5, 2]]`. Kotangen
keluaran `[[2, -1], [-3, 2]]` memberikan gradien kueri `[1, -0.75]`.

### Nilai tangen dan koefisien skalar {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` mendefinisikan `Differentiable` dan
`AutodiffScalar`. Keduanya tersedia melalui `core.math` dan
`core.math.autodiff`. Panggil `primal.zero_tangent()` untuk identitas
penjumlahan. Vektor mempertahankan panjangnya, matriks mempertahankan
jumlah baris dan kolomnya, serta tensor dinamis menggunakan bentuk dan
perangkat tensor primal.

`Float`, `Vector<Float>`, dan `Matrix<Float>` mengimplementasikan
`Differentiable`. Tangennya memiliki tipe yang sama dengan primal.
`scale_tangent` mengalikan setiap elemen dengan koefisien yang diberikan
dan mengembalikan tangen terskala. Tensor dinamis mengimplementasikan
protokol untuk elemen yang memenuhi `AutodiffScalar`, yang memperluas
`RealField` dengan `from_float(value: Float) -> Self`.

Konversi `Float` mempertahankan koefisiennya. Konversi `Float32`
membulatkan ke binary32. Misalnya, 16777217 dikonversi menjadi 16777216
sebagai `Float32` dan tetap 16777217 sebagai `Float`. Konversi ini
memungkinkan aturan tensor mengekspresikan konstanta dalam tipe elemen.
Implementasi skalar mandiri dari `Differentiable` diperuntukkan bagi
`Float`. Rekaman yang didefinisikan pengguna dapat mengimplementasikan
protokol tersebut secara langsung. `@derive(Differentiable)` melaporkan
peringatan `W0507` karena kompilator tidak memiliki generator untuk
protokol tersebut.

---

## Lapisan 7 — Jaringan saraf {#layer-7-neural-networks}

Pilih kontrak maju berdasarkan ketergantungan yang dibutuhkan lapisan.
`Module<In, Out>` memiliki `forward(&self, input: In) -> Out` bebas
konteks. `StochasticModule<In, Out>` mendeklarasikan
`using [Random, ComputeDevice]` pada operasi yang sama. Impor `Random`
dari `core.context.random` dan `ComputeDevice` dari `core.math.gpu`. Kedua
protokol mengekspos `parameters()` dan `parameters_mut()` untuk meminjam
bobot tensor.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d`, dan lapisan normalisasi
mengimplementasikan `Module`. Konstruktornya dapat mensyaratkan perangkat
atau inisialisasi acak bahkan ketika lintasan majunya bebas konteks.
`Dropout`, `MultiHeadAttention`, `FeedForward`, dan `TransformerBlock`
mengimplementasikan `StochasticModule`. Blok atensi dan transformer menerima
`AttentionInput(input, mask)`. Untuk model ruang keadaan yang memuat
atensi, gunakan batas stokastik saat memanggil `Jamba`, `JambaLayer`, atau
`MoETransformerBlock`.

`Dropout.new(p)` menerima `0 ≤ p < 1` dan dimulai dalam mode pelatihan.
`eval()` mengalihkannya ke inferensi. Inferensi dan pelatihan dengan
`p == 0` mengembalikan masukan tanpa perubahan dan melakukan nol penarikan
acak. Dengan `p` positif, operasi maju mengambil sampel masker dan
menskalakan elemen yang dipertahankan sebesar `1 / (1 - p)`. Pemanggilan
ke penyedia `Random` yang disuntikkan dan diimplementasikan dengan metode
rekaman biasa juga dapat gagal saat waktu jalan ketika memilih metode
penyedia.

Gunakan `Parameterized.params()` dan `params_mut()` untuk rekaman
parameter dengan keadaan gradien. `Parameter.from_tensor(data)` menerima
tensor titik mengambang yang sudah ada. `Parameter.new(shape)` membuat
nilai nol dan mensyaratkan `ComputeDevice`. Pengoptimal menerima referensi
parameter yang dapat dimutasi dalam `step` dan `zero_grad`. Baik
`SGD.simple(lr)` maupun `AdamW.new(lr, weight_decay)` mendukung pembacaan
dan pengubahan laju pembelajaran melalui `Optimizer`.

`core.math.simple.train` menerima model yang mengimplementasikan
`Trainable<SimpleTensor, SimpleTensor>` dan `Parameterized`.
Implementasikan `zero_grad` untuk menghapus gradien model dan `backward`
untuk mengakumulasi turunan yang diberikan ke dalam parameternya. Setiap
batch tak kosong menyediakan satu indeks kelas bilangan bulat per baris
logit. Lingkar pelatihan menghapus gradien, menjalankan lintasan maju dan
mundur model, lalu meneruskan `params_mut()` ke `AdamW.step`. Pengoptimal
menyimpan momennya lintas epok dalam pemanggilan `train` yang sama. Epok
kosong membiarkan bobot tidak berubah.

Sebagai contoh, tinjau model dua kelas yang menambahkan satu bias per
kelas ke masukan nol. Mulai kedua bias pada `1.0` dan latih pada kelas
`1`, satu kali per epok. Pada interpreter VBC CPU, dua epok dengan laju
pembelajaran bawaan `0.001` dan peluruhan bobot `0.01` menghasilkan bias
sekitar `0.9979800363` dan `1.0019799639`. Rugi yang dilaporkan turun dari
`0.6931` menjadi `0.6921`.

Dalam mode pelatihan, `BatchNorm.new(channels).forward(input)`
mempertahankan sumbu 1 untuk saluran serta menghitung rata-rata dan varians
populasi setiap saluran di seluruh batch dan seluruh sumbu spasial.
Keluarannya memiliki bentuk yang sama dengan masukan. Dengan skala awal
satu dan offset nol, saluran dengan masukan konstan menghasilkan angka nol.

| Operasi | Masukan |
| --- | --- |
| `Linear.new` | Lebar masukan, lebar keluaran, bendera bias |
| `Embedding.new` | Ukuran kosakata, lebar penyematan (embedding) |
| `Conv2d.new` | Saluran masukan, saluran keluaran, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Irisan bentuk / lebar / jumlah fitur |
| `MultiHeadAttention.new` | Lebar penyematan, jumlah kepala, probabilitas dropout |
| `FeedForward.new` | Lebar, lebar tersembunyi, probabilitas dropout, aktivasi |
| `TransformerBlock.new` | Lebar, jumlah kepala, lebar tersembunyi, probabilitas dropout |
| `RoPE.new` | Lebar genap positif dan basis frekuensi positif |
| `SGD.new` | Laju pembelajaran, momentum, peluruhan bobot |
| `CosineScheduler.new` | Laju awal, laju minimum, langkah pemanasan, total langkah |
| `LinearWarmup` | `target_lr` dan `warmup_steps` |
| `cross_entropy_loss` | Logit float `[batch, classes]` dan indeks kelas bilangan bulat `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Tensor prediksi dan target |
| `clip_grad_norm` | Daftar parameter yang dapat dimutasi dan norma maksimum tak negatif |

Fungsi aktivasi meliputi `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis`,
dan `softplus`.

---

## Lapisan 8 — SSM & terdistribusi {#layer-8-ssm-distributed}

### `math.ssm` — model ruang keadaan {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Pada interpreter bytecode, `DataParallel<M, I, O>.new(model, devices)`
mengonfigurasi `Module<DynTensor<I>, DynTensor<O>>` yang dapat dikloning
untuk memproses batch baris. `I` dan `O` bawaannya adalah `Float`. Teruskan
irisan tak kosong dari entri `Device.CPU`. Pada satu entri CPU, `forward`
memanggil model asli satu kali. Dengan beberapa entri, ia mengunjungi
pecahan (shard) tak kosong secara berurutan, memberi masing-masing klon
model. Ukuran pecahan berbeda paling banyak satu baris, dengan baris ekstra
diberikan ke pecahan pertama. Misalnya, lima baris dan dua entri
menghasilkan batch berisi tiga dan dua. Keluarannya digabungkan sepanjang
sumbu nol dalam urutan masukan. Batch kosong melewati model asli satu kali.

`parameters()` dan `parameters_mut()` mengekspos bobot model asli.
Perubahan yang dibuat di sana terlihat oleh klon yang dibuat oleh
`forward` berikutnya. Entri GPU ditolak saat membangun pembungkus. Pada
macOS, kompilasi native dari `forward` multi-replika dapat berhenti sebelum
eksekusi ketika kompilator tidak dapat menentukan penyimpanan larik
terkemas melintasi cabang.

`ProcessGroup.world()` membaca `WORLD_SIZE` dan `RANK` pekerja yang
diluncurkan, atau `OMPI_COMM_WORLD_SIZE` dan `OMPI_COMM_WORLD_RANK` dari
Open MPI. Setiap pasangan harus disediakan bersama-sama. Jika kedua
pasangan ada, ukuran dan peringkatnya harus cocok. Tanpa salah satu
pasangan, proses memiliki peringkat nol dalam dunia berjumlah satu.
`ProcessGroup.from_ranks(ranks)` menerima daftar berurutan tak kosong dari
peringkat dunia yang berbeda. `rank()`-nya adalah posisi pemanggil dalam
daftar tersebut. Pemanggil di luar grup tidak dapat berpartisipasi.
[Lingkungan pekerja](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Lingkungan Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

Dalam grup tunggal, reduksi mempertahankan nilai yang diberikan.
`all_gather` dan `gather` menambahkan sumbu awal berpanjang satu.
`broadcast` dan `gather` mengidentifikasi sumber atau tujuannya melalui
peringkat dunia. Kolektif yang memerlukan proses kedua melaporkan bahwa
transpor antar-proses tidak tersedia.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
membagi fitur keluaran di seluruh grup. Dengan pengumpulan dinonaktifkan,
setiap peringkat mengembalikan kolom keluarannya sendiri.
`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)`
membagi fitur masukan. Kedua konstruktor mensyaratkan `Random` dan
`ComputeDevice`, dan jumlah fitur yang dipartisi harus habis dibagi oleh
ukuran grup. `with_bias()` menambahkan bias terlatih yang diinisialisasi
nol. `parameters_mut()` mengekspos matriks bobot lokal diikuti oleh bias
opsionalnya.

`RowParallelLinear.local_contribution(input)` menghitung hasil kali lokal
sebelum penjumlahan atau bias. Untuk masukan penuh `[1, 2, 3, 4]` dan
baris bobot lokal `[1, 2]` serta `[3, 4]`, kedua kontribusinya adalah `5`
dan `25`. Dengan `input_is_parallel` diaktifkan, teruskan hanya fitur
masukan milik peringkat ini. `forward` paralel-baris yang lengkap
menjumlahkan kontribusi dan menambahkan bias
satu kali. Operasi ini mensyaratkan kolektif grup, demikian pula `forward`
paralel-kolom yang dikumpulkan.

`DistributedDataParallel` menerima model dan grup proses.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` menerima
daftar terurut dari tahapan `CheckpointSegment<T>` uner beserta peringkat
dunianya. Untuk `OneFOneBSchedule` lokal,
`forward_backward_1f1b(inputs, &objective)` menjalankan setiap microbatch
melalui setiap tahapan, menerapkan objektif skalar, lalu memanggil
`pullback` tiap tahapan dalam urutan terbalik. Penempatan jarak jauh gagal
sebelum tahapan pertama berjalan. Varian jadwal lainnya tidak memiliki
eksekutor.

Objektifnya adalah `CheckpointSegment<T>` uner yang keluarannya memiliki
satu elemen. `pullback`-nya menerima benih sebesar `1 / num_microbatches`.
`PipelineStep<T>` yang dikembalikan mengekspos rata-rata rugi melalui
`mean_loss()` dan satu gradien masukan per microbatch, dalam urutan
masukan, melalui `input_gradients()`. Untuk masukan `2` dan `−1`, tahapan
`x²` dan `3x + 1`, serta objektif kuadrat, rata-rata ruginya adalah `92.5`
dan gradien masukannya adalah `156` dan `−24`.

`FSDP<M, In, Out>` membungkus `Module<In, Out>`. Tipe masukan dan keluaran
bawaannya adalah `DynTensor<Float>`. Dalam grup tunggal, setiap parameter
dan gradiennya mempertahankan bentuk dan nilai aslinya. Pemanggilan
`parameters_mut()` mengubah model yang digunakan oleh `forward`
berikutnya. `NoShard` dan `ShardGradOp` dapat menjalankan `forward`
tereplikasi secara lokal. Dengan beberapa peserta, `FullShard`
mensyaratkan pertukaran parameter dan `reduce_scatter_grads()`
mensyaratkan pertukaran gradien. Meminta salah satu pertukaran atau
mengonfigurasi presisi campuran menghasilkan galat sebelum pemanggilan
model atau pembaruan parameter.

`ActorMesh.spawn(dims, init, capacity)` membuat aktor lokal dan kotak
surat FIFO terbatas. Peluncur mendukung satu host. Ia memanggil
`init(rank)` satu kali per GPU logis dan slot pipeline dalam urutan
peringkat. Misalnya, `MeshDims.new(1, 2, 2)` membuat empat aktor dengan
peringkat 0 hingga 3. Gunakan `mesh.state_at(rank)` untuk membaca keadaan
aktor saat ini.

Panggil `mesh.broadcast(message)` dengan pesan bertipe aktor yang dapat
dikloning. `List<Bool>`-nya mencatat apakah setiap kotak surat menerima
pesan tersebut dalam urutan peringkat. Kotak surat yang penuh atau tertutup
mengembalikan `false`. Pemanggilan `mesh.process_one(rank)` mengirimkan
pesan tertua ke aktor tersebut dan mengembalikan balasan opsionalnya.
Kotak surat kosong melaporkan `TryRecvError.Empty` saat terbuka dan
`TryRecvError.Disconnected` setelah ditutup.

`mesh.slice_mesh(selector)` memilih peringkat di sepanjang sumbu host,
GPU, dan pipeline. Dua pemilihan yang tumpang tindih mengalamatkan aktor
yang sama. Teruskan mesh asli ke metode `broadcast`, `process_one`, atau
`close` milik suatu pemilihan. Untuk mesh dengan dua GPU dan dua slot
pipeline, memilih GPU 1 dan semua slot pipeline menargetkan peringkat 2
dan 3.

`RdmaRef<T>.from_local(value, actor)` memindahkan kepemilikan ke transpor.
Sediakan `RdmaContext` tepercaya dengan ID domain unik dan
implementasikan `RdmaPayload` untuk tipe nilai. Setiap token wilayah
mengidentifikasi satu generasi pendaftaran. `fetch` dan `write` memeriksa
domain dan keaktifan sebelum transfer. Pendaftaran dapat kedaluwarsa
setelah `is_valid()`, sehingga penyedia harus memeriksa ulang pemilik dan
generasi saat membaca atau menulis. Pustaka standar tidak menyediakan
penggerak RDMA perangkat keras.

---

## Lapisan 9 — Agen, RAG, pagar pengaman {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` menerima pesan sistem dan menyediakan JSON
Schema yang dikembalikan oleh `T.json_schema()`. Implementasikan
`JsonSchemaType` dan `TryFrom<JsonValue, Error = AgentParseError>` pada
tipe hasil. Contoh yang diteruskan ke `add_example` menggunakan
`core.encoding.json.JsonValue`. `parse_response` menerima dokumen JSON
lengkap atau jawaban JSON berpagar kode, menolak kunci objek duplikat,
dan merambatkan galat konversi tipe hasil. Galat sintaks membawa offset
byte-nya dalam respons.

`FunctionCall.parse_arguments<T>()` membaca satu dokumen JSON lengkap
dari pemanggilan. Implementasikan `TryFrom<JsonValue, Error =
AgentParseError>` pada `T` untuk memvalidasi argumen yang didekode. Teks
susulan, pagar kode Markdown, dan nilai yang ditolak oleh konversi
mengembalikan galat.

`PromptTemplate<Params>` menggunakan nilai teks yang disediakan oleh
`Params.to_map()`. Untuk templat seperti `é {name}, {name}`, perenderan
dengan nama `Ada` menghasilkan `é Ada, Ada`. Perenderan mempertahankan
placeholder yang tidak dikenal dan kurung kurawal di dalam nilai
pengganti. Gunakan `validate(&params)` untuk memeriksa apakah setiap
placeholder memiliki nilai yang disediakan.

`Agent.think(&mut self, observation: Text)` mengembalikan respons `Text`.
`Agent.act(&mut self, action: Text)` mengembalikan
`Result<JsonValue, Error>`. Nilai berhasilnya menggunakan
`core.encoding.json.JsonValue`. Kedua metode menerima permintaan milik
sendiri, yang dapat disimpan oleh agen berkeadaan setelah pemanggilan
kembali.

Daftarkan `Tool` dengan `LLMAgent.with_tool(tool)` atau
`ReActAgent.with_tool(tool)` dan gunakan agen yang dikembalikan.
`Tool.execute` menerima `Map<Text, JsonValue>` bersama dan mengembalikan
`Result<JsonValue, Error>`. Alat yang menambahkan jumlah karakter label ke
sebuah angka menerima teks `é,к` dan bilangan bulat `7` dari
`score(label="é,к", count=7)`, dan dapat mengembalikan
`JsonValue.JsonInt(10)`. Bentuk JSON
`{"name":"score","arguments":{"label":"x","count":3}}` meneruskan tipe
argumen yang sama. Alat yang tidak dikenal atau argumen bernama yang
cacat mengembalikan galat.

Pemanggilan alat yang berhasil menambahkan hasil JSON-nya ke percakapan.
Eksekusi ReAct menyajikan hasil tersebut ke model sebagai observasi
berikutnya, atau menyajikan galat ketika alat gagal. Jawaban akhir
mengakhiri lingkar. Kehabisan `with_max_iterations(n)` mengembalikan
galat. Mengganti alat dengan nama yang sama mempertahankan alat tersebut
di agen lain mana pun yang masih memilikinya. Pemanggilan `act` langsung
secara berturut-turut pada `LLMAgent` terdaftar yang sama dapat melaporkan
diagnostik referensi-tersimpan selama pemeriksaan tipe.

`LLMAgent` menyertakan prompt sistem dan giliran sebelumnya saat
menghasilkan respons. `generate(&prompt)` membaca riwayat percakapan.
`think(observation)` juga menyimpan pesan pengguna dan respons asisten
sebagai satu giliran. Pemanggilan `reset()` menghapus giliran dan
mempertahankan prompt sistem.

`with_max_tokens(n)` membatasi setiap respons hingga `n` token yang
dihasilkan. Anggaran nol melewati pemanggilan model. Dengan anggaran
positif, tokenizer harus menyediakan prefiks tak kosong. Model menerima
prefiks lengkap pada setiap langkah dan menyediakan logit berbentuk
`[1, prefix length, vocabulary]`. Pembuatan berhenti sebelum menambahkan
EOS (ID token 2) ke respons.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` menerima
implementasi terpisah dari `Guardrail`. Misalnya, masukan
`LengthGuardrail.max_only(3).with_truncation()` meneruskan `"écl"` ke
agen untuk observasi `"éclair"`. Aturan keluaran memeriksa respons dari
`think`. Tindakan yang diblokir mengembalikan galat sebelum `act` mencapai
agen yang mendasarinya.

`GuardedAgent<A>` menggunakan `GuardrailChain` sebagai bawaan kedua tipe
kebijakan. Rantai yang memiliki aturan heterogen memunculkan galat waktu
jalan ketika melepaskan aturan yang tipe aslinya dihapus. Pemanggilan
berulang yang dapat dimutasi pada agen dengan rantai ini juga dapat
menghasilkan diagnostik referensi-tersimpan selama pemeriksaan tipe. Tipe
aturan konkret mempertahankan informasi kepemilikannya.

`LlmTokenizer.encode(&text)` mengembalikan `List<U32>`, dan
`decode(tokens)` menerima `&[U32]`. Untuk memasukkan ID token ke model,
bangun tensor CPU dengan `DynTensor.from_indices(values, shape)`. Nilai
masukan adalah `&[USize]` berurutan baris dan jumlahnya harus sama dengan
hasil kali dimensi. `to_indices()` mengembalikan nilai bilangan bulat
persis dalam urutan baris-utama.

`SpeculativeDecoder.new(draft, target, k)` menerima dua model kausal yang
mengimplementasikan `Module<DynTensor<USize>, DynTensor<Float>>`. Teruskan
tensor token CPU tak kosong berbentuk `[1, length]` ke
`generate_step(&ids)`. Setiap model menerima prefiks lengkap dan
mengembalikan logit berbentuk `[1, prefix length, vocabulary]`. Model draf
mengusulkan `k` token greedy. Satu pemanggilan target memeriksa usulan
tersebut terhadap prediksi dari posisi masukan sebelumnya.

Hasilnya adalah pasangan berisi `List<U32>` yang dipancarkan dan
panjangnya. Pada ketidakcocokan pertama, daftar diakhiri dengan koreksi
target. Jika semua usulan cocok, daftar menyertakan satu token target
tambahan. Anggaran nol memanggil target satu kali dan mengembalikan satu
token.

`ContinuousBatcher.new(model, max_batch_size)` menerima ukuran batch
positif. Kirimkan ID token dan anggaran generasi dengan `add_request` dan
simpan ID permintaan yang dikembalikan. Setiap `step()` menerima
permintaan antrean dalam urutan kedatangan, melakukan satu pemanggilan
model untuk permintaan aktif yang membutuhkan token, dan mengembalikan
pasangan `(id, tokens)` yang selesai. Permintaan selesai pada anggaran
tokennya atau pada EOS (ID token 2). Permintaan beranggaran nol
mengembalikan daftar kosong. Anggaran positif mensyaratkan prefiks tak
kosong.

Model menerima tensor CPU ber-padding kanan berbentuk `[batch, time]` dan
mengembalikan logit berbentuk `[batch, time, vocabulary]`. Penjadwal
mengambil setiap prediksi pada token terakhir permintaan tersebut. Langkah
yang hanya berisi permintaan beranggaran nol melewati pemanggilan model.

Di dalam interpreter, `sample_top_p(logits, p)` memperlakukan elemen dari
`DynTensor<Float>` tak kosong sebagai satu distribusi. Ia mengurutkan
probabilitas token dari tertinggi ke terendah, mempertahankan prefiks
terpendek yang jumlah probabilitasnya minimal `p`, dan mengambil sampel di
dalam prefiks tersebut. `U32` yang dikembalikan adalah indeks dalam urutan
baris-utama logis. Pada massa probabilitas nol, pengambil sampel memilih
token yang paling mungkin. Tensor kosong atau `p` di luar `[0, 1]`
memunculkan galat. Backend native menurunkan operasi ini ke argmax untuk
setiap `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` membangun lapisan inferensi
dari `Linear` dan mempertahankan bias opsionalnya. Setiap baris keluaran
matriks bobot mendapatkan skala dan titik nolnya sendiri. Kedua lebar
kode yang didukung, 4 dan 8 bit, menggunakan penyimpanan byte bertanda.
Pada interpreter, `forward` menerima vektor masukan atau batch vektor
yang dimensi terakhirnya adalah lebar masukan.

`CallableTool<Params, Output>` mengurai satu dokumen JSON dan memanggil
fungsi yang diberikan bila `Params.try_from` menerima nilainya.
Implementasikan `JsonSchemaType` dan `TryFrom<JsonValue, Error =
AgentParseError>` pada tipe parameter, serta `Into<JsonValue>` pada tipe
keluaran. Misalnya, alat yang menggandakan bilangan bulat tak negatif
mengembalikan `JsonValue.JsonInt(14)` untuk teks argumen `7`. JSON yang
cacat dan nilai yang ditolak oleh tipe parameter menghasilkan galat.

`FunctionCallingAgent.with_tool(tool)` mendaftarkan `ExecutableTool`.
Skemanya menyediakan nama, deskripsi, dan skema parameter yang dikirim ke
model. `generate_with_tools(messages)` menerima respons model dengan larik
`tool_calls`. Setiap entri menyediakan ID, nama, dan nilai argumen JSON.
Misalnya, respons ini memanggil dua alat aritmetika secara berurutan.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Ketika `offset` menambahkan tiga dan `scale` mengalikan dengan tiga,
masukan model berikutnya berisi `5` di bawah `first` dan `12` di bawah
`second`. Galat alat juga membawa ID pemanggilannya. Model kemudian dapat
mengembalikan teks akhirnya. Batch yang melebihi sisa anggaran menjalankan
nol pemanggilan. Argumen yang hilang atau batch kosong mengembalikan
galat. `ToolChoice.Required` mensyaratkan pemanggilan awal,
`Specific(name)` memeriksa seluruh batch terhadap nama tersebut, dan
`None` melewati pengiriman alat.

`FunctionCallResult.success(id, value).to_message_content()` mengembalikan
`MessageContent.FunctionResultContent`. Bidang publik `name`-nya berisi
ID pemanggilan dan bidang publik `content`-nya berisi teks JSON hasilnya.

`MemoryStore.new(model, dimension)` menerima model penyematan yang
mengembalikan satu vektor hingga tak nol berdimensi sesuai spesifikasi
untuk setiap teks. `add(content, metadata)` menyimpan satu entri.
`add_batch(contents, metadata_list)` memasangkan setiap teks dengan peta
metadata pada posisi yang sama dan mensyaratkan daftar yang sama panjang.

`retrieve(&query, k)` mengembalikan hingga `k` pasangan teks dan
kesamaan kosinus, diurutkan berdasarkan skor dengan entri lebih awal di
urutan depan jika seri. Penyimpanan kosong atau batas nol mengembalikan
daftar kosong tanpa memanggil model. `remove(predicate)` menghapus setiap
entri yang metadatanya memenuhi predikat.

### `math.guardrails` {#math-guardrails}

Gunakan `ClassificationResult.new()` untuk membuat hasil kosong. Panggil
`set_score(label, score)` untuk mencatat atau mengganti keyakinan antara
0 dan 1 inklusif. `get(&label)` mengembalikan `Maybe<Float>`. Label yang
hilang mengembalikan `Maybe.None`. Skor nol mengembalikan
`Maybe.Some(0.0)`. `exceeds_threshold(&label, threshold)` menerima
kesamaan dan mengembalikan `false` untuk label yang hilang.

| API | Tujuan |
|---|---|
| `ContentClassifier.new(model)` | Membungkus model dengan ambang kategori bawaan. |
| `Guardrail` | Protokol untuk memeriksa teks masukan dan keluaran. |
| `PIIFilter.with_patterns(patterns, replacement)` | Menggunakan pola redaksi dan teks pengganti yang disediakan pemanggil. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Memeriksa skor topik terhadap daftar yang dikonfigurasi. |
| `GuardrailChain.new(mode)` | Merakit pemeriksaan masukan dan keluaran di bawah `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Melampirkan pemeriksaan terpisah pada masukan dan keluaran agen. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight bawaan 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` menerima irisan dokumen pinjaman. Pemanggil dapat
membangun `List<Document>` lokal dan meneruskan irisannya ke penyimpanan
generik. Penyimpanan yang menyimpan dokumen melampaui pemanggilan harus
memiliki data yang dipertahankannya. Implementasi HNSW mengkloning
dokumen yang memiliki penyematan.

`TextChunker.chunk` mengukur ukuran dan tumpang tindih dalam nilai skalar
Unicode. Pemisah dihitung ke dalam ukuran target. Dengan target empat,
tumpang tindih satu, dan `|` sebagai pemisah, `A𝄞|λ|界` menghasilkan
`A𝄞|λ` dan `λ|界`. Paragraf tetap utuh, sehingga satu potongan dapat
melebihi target.

`TextChunker.chunk_with_metadata(&text, &metadata)` mengembalikan daftar
dokumen. Setiap dokumen memiliki peta metadata dengan entri yang diberikan,
`chunk_index` berbasis nol, dan hitungan `total_chunks`. Teks `source`
menyediakan prefiks ID dokumen. Misalnya, sumber `manual` menghasilkan
`manual_0` dan `manual_1`. Sumber yang hilang atau sumber bertipe lain
menghasilkan prefiks `doc`. Peta masukan mempertahankan isi aslinya.

`Document.clone()` memberi salinan peta metadatanya sendiri. Anda dapat
mengganti atau menambahkan entri metadata pada salinan sementara dokumen
asli mempertahankan entrinya.

`HNSWIndex.search(&query, k)` memberi peringkat tetangga berdasarkan jarak
Euklides dan mengembalikan hingga `k` pasangan ID dokumen dan skor
kesamaan. Skornya adalah `1 / (1 + distance)`, sehingga tetangga terdekat
muncul terlebih dahulu. Pencarian dengan `k = 0` mengembalikan daftar
kosong.

---

## Matematika murni {#pure-mathematics}

Antarmuka, model dapat dieksekusi, dan asumsi matematika eksplisit yang
digunakan oleh sistem verifikasi dan `theory_interop`. Dukungan bervariasi
menurut cabang: protokol terdeklarasi, pemeriksaan hukum Boolean, dan
bukti yang diperiksa kernel memberikan jaminan yang berbeda.

- **`algebra`** — grup, gelanggang, medan, kisi, modul.
- **`graph`** — struktur graf kategorikal/simplisial/spektral.
  `graph.dijkstra` menghitung bobot minimum dari satu simpul dalam graf
  berarah dengan bobot sisi tak negatif. `Map` yang dikembalikan
  menetapkan nol pada simpul awal, meskipun tidak ada dalam graf, dan
  mengabaikan simpul tak terjangkau lainnya. Sisi paralel dan sisi berbobot
  nol berpartisipasi dalam perhitungan jalur yang sama. Interpreter
  menjalankan algoritma pada `AdjacencyList`. Pada macOS, kompilasi native
  berhenti saat menyelesaikan iterator rentang bilangan bulat dalam
  pemindaian jarak minimum.
- **`category`** — kategori, funktor, transformasi alami, adjungsi,
  monad, limit, kolimit.
- **`topology`** — topologi himpunan-titik, manifold, homologi.
- **`analysis`** (dan `analysis_axioms`) — teori riil, fungsional, ukuran.
- **`logic`** — proposisi-sebagai-tipe, suku bukti, keterputusan
  (decidability).
- **`hott`** — HoTT kubikal: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, ditambah pembawa `PathInt` konkret (`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). Penyedia kuosien `Q` menggunakan relasi `R` yang
  mengimplementasikan `QuotientRelation<A>`. Untuk pasangan terurut
  `(a, b)`, `R.at(a, b)` memberikan tipe buktinya. Diberikan saksi bertipe
  tersebut, `Q.relate(a, b, witness)` mengembalikan lintasan dari
  `Q.class(a)` ke `Q.class(b)`.
- **`hott_theorems`** — teorema transport HoTT, grupoid-lintasan, `ap`, dan
  `PathInt` konkret yang telah dibuktikan (lihat di bawah).
- **`cubical`** — operasi interval, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — operad, operad `E_n`, ∞-operad.
- **`number_theory`** (dan `number_theory_axioms`) — bilangan asli Peano,
  bilangan prima, keterbagian, aritmetika modular.
- **`coding`** — kode Hamming biner `[7, 4, 3]` dan bidang Fano `PG(2, 2)`
  (lihat di bawah).

### Teorema Teori Tipe Homotopi (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` membuktikan sifat transport, grupoid-lintasan,
funktorialitas, dan lintasan bilangan bulat di atas primitif dalam
`core.math.hott` dengan nol deklarasi `axiom`:

| Kelompok | Taktik pemenuhan | Teorema terbukti |
| --- | --- | --- |
| Lema transport (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Struktur grupoid dari tipe (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Funktorialitas `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| Hukum `PathInt` konkret & kesamaan | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Pengodean aljabar (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` mengimplementasikan kode Hamming biner sempurna `[7, 4, 3]`
di atas `F_2` dengan aritmetika bit murni, bersama dengan stratum bobot-3-nya
— bidang Fano tujuh-garis `PG(2, 2)`. Kata (*word*) berupa bitmask `Int` di
mana koordinat `j ∈ 1..=7` bersesuaian dengan bit `j - 1` dan kolom `j` dari
matriks pemeriksa-paritas `H` adalah `binary(j)`, sehingga sindrom dari galat
bit-tunggal pada koordinat `j` bernilai sama dengan `j`.

| Item | Tanda tangan / Nilai | Semantik |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Masker baris pemeriksa-paritas dari kode Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Penghitung populasi SWAR bebas-loop (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Bobot modulo 2 (`0` atau `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` pada kata sandi, atau koordinat `1..=7` dari galat bit-tunggal terdekat yang unik |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` jika dan hanya jika `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Mengoreksi setiap galat bit-tunggal (identitas pada kata sandi) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Penyandi sistematis yang menempatkan `d0..d3` di koordinat `3, 5, 6, 7` dan bit paritas di `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Mengekstrak *nibble* data 4-bit (`0..15`) dari sebuah kata sandi |
| `hamming_codewords` | `fn() -> List<Int>` | Seluruh 16 kata sandi dalam urutan menaik |
| `fano_lines` | `fn() -> List<Int>` | Tujuh garis Fano dari `PG(2, 2)` sebagai masker kata sandi 7-bit berbobot-3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Tujuh garis Fano sebagai subhimpunan 3-titik `{p, (p + 1) % 7, (p + 3) % 7}` dari `{0..6}` |

Teorema terbukti (`proof by auto`) di `core.math.coding`:
`hamming7_perfect_tiling` (bola beradius-1 di sekitar 16 kata sandi
mengubin seluruh 128 kata 7-bit secara unik) dan `hamming7_weight_census`
(distribusi bobot eksak `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // rusak koordinat 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Model kategorikal dan bukti hukum {#categorical-models-and-law-evidence}

`InfinityCategory` mendeklarasikan tipe objeknya `Object`, tipe panahnya
`Arrow`, serta operasi titik ujung murni `source` dan `target`. Untuk
`p: &F` dengan `F: InfPresheaf<C>`, `p.sections(c)` adalah tipe irisan
(section) praberkas tersebut pada objek `c`. Pembatasan sepanjang
`f: C.Arrow` menerima irisan bertipe `p.sections(C.target(f))` dan
mengembalikan irisan bertipe `p.sections(C.source(f))`. Irisan dari
praberkas lain atau titik ujung lain memerlukan bukti bahwa kedua tipe
tersebut cocok.

Sebuah situs memasangkan kategori dengan topologi pada kategori tersebut.
Diberikan `category: C` dan `topology: J`, dengan
`J: GrothendieckTopology<C>`, `Site.new(category, topology)` membangun
`Site<C, J>`. Metode `category()` dan `topology()`-nya meminjam nilai
yang diberikan. Misalnya, pada kategori dengan satu objek dan panah
identitasnya, topologi terkasar mensyaratkan tapisan (sieve) memuat
identitas. Topologi di mana setiap tapisan meliputi (covers) juga menerima
tapisan kosong.

Model terminal `point_simplicial_set()` mengimplementasikan `InfinityTopos`
dengan satu objek dan satu panah, keduanya bertipe `()`. Presentasi
praberkasnya menggunakan kategori kosong. Di setiap derajat, satu-satunya
keluarga komponen kosong berkorespondensi dengan simpleks konstan pada
simpul nol. Mengambil muka (face) atau degenerasi menolak simpleks pada
simpul yang berbeda. Pada model ini, `is_presentable()` mengembalikan
`true`, dan `is_cocartesian_closed()` memeriksa dua komposit evaluasi dan
transposisi pada panah tunggal tersebut. Kedua metode mengembalikan `Bool`.
[Model titik terminal](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Model `SheafInfinityTopos<C>` mendeklarasikan `Topology`-nya, tipe
berkasifikasi (sheafification) untuk setiap praberkas, dan tipe berkas
terpresentasikan untuk penyematan Yoneda-nya. Untuk
`site: Site<C, X.Topology>`, `construct_sheaf_topos<C, X>(site)` memanggil
`X.from_site(site)` dan mengembalikan model `X` pilihan pemanggil.
[Deklarasi berkas dan situs](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Untuk morfisme geometris `f: X → Y` dan `g: Y → Z`,
`compose_geometric(f, g)` mengembalikan morfisme dari `X` ke `Z`.
Pemanggilan `apply_direct_image(&simplex)` menerapkan aksi langsung `f`
lalu `g`. Pemanggilan `apply_inverse_image(&simplex)` menerapkan aksi
invers `g` lalu `f`. Kedua kategori tengah harus cocok. `id_geometric<X>()`
menyediakan aksi identitas yang mempertahankan simpleks masukan. Pustaka
menyimpan deklarasi adjungsi dan ketepatan-kiri (left-exactness) sebagai
boolean. Mengevaluasi peta simpleks memeriksa aksinya pada masukan
tersebut.
[Deklarasi morfisme geometris](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
mengekspos `Category<Obj, Mor>` dengan pembawa objek dan morfisme
eksplisit. `Mor` adalah tipe datar: `source` dan `target` adalah operasi,
bukan indeks yang membatasi objek mana yang dihubungkan suatu morfisme.
`compose(f, g)` berarti **g setelah f**. Tanda tangannya tidak menegakkan
`target(f) == source(g)`; model umum harus menangani kondisi domain
tersebut secara eksplisit.

Metode `left_identity`, `right_identity`, dan `associativity`
mengembalikan `Bool`. Ketiganya adalah kueri diagnostik. Kesesuaian
protokol dan nilai kembali `true` tidak menetapkan hukum kategori universal
maupun menyediakan nilai bukti kernel.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
menyediakan `TerminalCategory`, yang mengimplementasikan `Category<(), ()>`.
Ia memiliki satu objek dan satu panah, sehingga setiap pasangan panah dapat
dikomposisikan. Operasi identitas, komposisi, sumber, dan targetnya dapat
dieksekusi; kueri hukumnya membandingkan ekspresi yang dibangun dari
operasi tersebut. Pemeriksaan sumber, konsumen kategori generik, dan
serialisasi/eksekusi VBC menguji model konkret ini. Ini bukan implementasi
Set, Cat, atau Top, dan modul ini tidak menyediakan saksi aksesibilitas
universal maupun konstruksi-Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
mempertahankan pembawa dalam `AccessibleCategory<Obj, Mor, kappa>` dan
`LambdaPresentable<Obj, Mor, C, lambda>`, di mana `C` harus
mengimplementasikan `Category<Obj, Mor>`. `underlying_object` milik objek
terpresentasikan mengembalikan `Obj`. Antarmuka ini menyatakan persyaratan
model; kueri Boolean-nya bukan bukti keteraturan, keterpresentasian, atau
aksesibilitas. Deklarasi yang ditulis sebagai `axiom` tetap merupakan
asumsi eksplisit.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
menyimpan presentasi hingga. Membangun `FiniteCategory` atau menambahkan
entri tabel tidak mensertifikasi hukumnya. API pencarian identitas dan
komposisinya mengembalikan `Text` kosong untuk entri yang hilang, sehingga
pemanggil tidak boleh menafsirkan entri yang hilang sebagai identitas atau
komposit yang ditetapkan.

[Pemeriksa kategori-hingga native](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
yang terpisah memvalidasi cuplikan presentasi hingga. Ia mensyaratkan
identitas untuk setiap objek dan komposit untuk setiap pasangan yang dapat
dikomposisikan, memeriksa titik ujung, serta memeriksa persamaan identitas
dan asosiatifitas. Ia juga memeriksa ulang entri tabel tersimpan, termasuk
entri yang terdampak oleh penggantian morfisme. Pemeriksa ini tidak
dipanggil secara otomatis oleh API presentasi Verum, dan keberhasilan untuk
model hingga terenumerasi tidak membuktikan klaim tentang kategori tak
hingga.

### Fondasi ∞-topos {#topos-foundations}

Modul tingkat atas `core.math` mengekspor ulang `OrthomodularLattice` dari
`core.math.algebra`, `MeasurableSpace` dari `core.math.analysis`, dan
`SymmetricMonoidalCategory` dari `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, ukuran, komutator.
- **`giry`** — `ProbabilityMeasure`, monad Giry, `LlmOracle`.
  Gunakan `FunctorProposal.new(name, log_prob)` untuk menyediakan skor dalam
  urutan kosakata. `softmax_probs(&proposals)` milik oracle mengembalikan
  satu probabilitas per usulan dalam urutan yang sama. Pada suhu 2, skor
  `2 * ln(3)`, nol, dan negatif tak hingga menghasilkan probabilitas 0.75,
  0.25, dan nol. Negatif tak hingga memaskerkan usulan. Daftar kosong
  menghasilkan daftar kosong. Daftar tak kosong harus berisi skor hingga.
  Metode ini menolak NaN dan positif tak hingga, serta oracle mensyaratkan
  suhu hingga positif.
- **`epistemic`** — graf klaim hingga dan cakupan status.
  `Theory.is_covered_by(&witnesses)` menerima daftar peta dari ID klaim ke
  `EpistemicStatus`. Setiap klaim target harus muncul setidaknya dalam satu
  peta pada atau di atas statusnya. Peta yang berbeda dapat menyaksikan
  klaim yang berbeda. Target kosong dicakup oleh keluarga kosong. Klaim
  target yang ditarik kembali tetap memerlukan saksi di bawah ID-nya
  sendiri.
  [Deklarasi teori dan status](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — struktur kohesif: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — konvolusi Day hingga, satuan Yoneda, dan
  `CognitiveExtension`.
- **`sdg`** — geometri diferensial sintetis: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), dan pembungkus
  modal `ImModality` / `RhModality`.

#### Ekspektasi dan entropi relatif {#expectations-and-relative-entropy}

`MeasuredSpace` menyediakan `integrate_reference`, yang mengintegralkan
observabel skalar terhadap ukuran referensinya. Gunakan
`Shared.new(space)` satu kali dan teruskan klon pegangan tersebut ke
densitas pada ukuran referensi yang sama.
`ProbabilityMeasure.new(density, reference)` mensyaratkan densitas bertipe
`fn(Float) -> NonNegative`, dengan `NonNegative` berasal dari
`core.math.constants`. Konstruktor memeriksa bahwa massa terintegrasi
berbeda dari satu paling banyak sebesar `1e-12`.
`measure.expect(&observable)` membobotkan observabel dengan densitas.
Titik berdensitas nol menyumbangkan nol, bahkan ketika observabel bernilai
tak hingga di sana.

Sebagai contoh, berikan titik 0 dan 1 bobot referensi 2 dan 1. Densitas
`p = (1/8, 3/4)` dan `q = (1/4, 1/2)` lalu menghasilkan probabilitas
`(1/4, 3/4)` dan `(1/2, 1/2)`. Rata-rata `p` adalah 0.75. Dengan logaritma
alami, `kl_divergence(&p, &q)` sekitar 0.130812 dan kebalikannya sekitar
0.143841. Himpunan bermassa `p` positif di tempat `q` lenyap menghasilkan
positif tak hingga. `RadonNikodym.new(q, p)` memberikan densitas `p` relatif
terhadap `q`, di sini 0.5 pada titik 0 dan 1.5 pada titik 1. Konstruktor
menolak massa `p` positif pada himpunan nol-`q`. Turunannya bernilai nol
pada titik nol bersama.

Ukuran Dirac mengevaluasi observabel pada titiknya. Bangun satu ukuran
Dirac dengan `giry_unit(reference, point)`, atau gunakan
`measure.into_giry()` untuk suatu densitas. `giry_map(mu, f, target)`
menghitung ekspektasi dengan mengomposisikan observabel bersama `f`.
`giry_bind(mu, kernel)` mengintegralkan ekspektasi bersyarat kernel
terhadap `mu`. Bangun kernel dengan
`MarkovKernel.new(source, target, conditional)`, menggunakan sumber bersama
yang sama dengan `mu`. Untuk mengomposisikan dua kernel, bagikan target
pertama dengan sumber kedua.

`core.math.quantum_logic.axiom_antitone(a, b)` dan
`axiom_orthomodular_law(a, b)` menerima `OrthomodularLattice` dengan
`PartialEq`. Keduanya menurunkan urutan dari `a.meet(b).eq(a)`. Ketika
`a ≤ b`, yang pertama memeriksa `b⊥ ≤ a⊥` dan yang kedua memeriksa
`a ∨ (a⊥ ∧ b) = b`. Kedua implikasi berlaku saat `a ≤ b` salah. `Bool2`
dan `Pow2` di `core.math.examples` menyediakan kesetaraan ini.

Di `core.math.day_convolution`, `Presheaf<C>` membawa pegangan himpunan
irisan, pembatasan, dan fungsi funktorialitas untuk kategori dasar
`C: Category<Int, Int>`. Panggil `day_conv(base, f, g)` untuk memasangkan
dua praberkas pada kategori tersebut. Kelima argumen `convolve` adalah
konvolusi pinjaman, saksi pinjaman yang mengimplementasikan `SmcFull<C>`,
objek target, dan dua fungsi yang mencacah irisan `f` dan `g` pada suatu
objek. Untuk setiap panah dari `a ⊗ b` ke target, hasilnya memuat satu
`FactorizationTriple` per pasangan irisan. Bidang publiknya adalah `obj_a`,
`obj_b`, `mor`, `fa`, dan `gb`. Daftar ini merupakan presentasi bebas
dari coend. Menghitung coend itu sendiri mensyaratkan pengkuosienan oleh
pengindeksan ulang sepanjang morfisme.
[Deklarasi konvolusi Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` menerima model yang mengimplementasikan
`CohesiveStructure<H>` dan mengumpulkan topos dasarnya, empat funktor,
tiga modalitas terkomposisi, dan tiga saksi adjungsi ke dalam rekaman
`CohesiveToposData<H>`. `differentially_cohesive_data<H, M>` menerima
model `DifferentiallyCohesive<H>` dan menyertakan tiga modalitas
infinitesimal serta dua adjungsi lanjutannya ke dalam
`DifferentiallyCohesiveData<H>`. Keduanya mensyaratkan
`H: InfinityTopos`. Model menyediakan fungsi sinkron pada pegangan objek
bilangan bulat.

`composed_apply<H>(&modality, &handle)` menerapkan fungsi dalam satu kali
dan meneruskan hasilnya ke fungsi luar. Modalitas mempertahankan topos
ambien `H` yang dideklarasikan. Ketika fungsi dalam menambahkan empat dan
fungsi luar mengalikan hasilnya dengan tiga, modalitas bentuk terkomposisi
memetakan pegangan `5` ke `27`.
[Deklarasi kohesif](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Membangun objek tertransformasi dan membuktikan hukum kohesi untuk suatu
payload mensyaratkan model ambien konkret dan peta perbandingan terverifikasi.
Pembungkus modal dalam `sdg` mengekspos nilai dasarnya.
[Deklarasi SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Selimut Čech hingga {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
mengembalikan `Result<CechNerve, CechNerveError>`. Pada tingkat `k`, sebuah
komponen terdiri atas `k + 1` posisi terurut dalam selimut. Indeks
merepresentasikan tingkat 0 hingga 5 dan menerima paling banyak
`MAX_CECH_COMPONENTS` (1.000.000) komponen di seluruh tingkat yang diminta.
Ia memeriksa jumlah tersebut sebelum mengalokasikan salinan selimutnya. Ia
menghitung tupel individual sesuai permintaan.

`component_count(level)` memberikan jumlah tupel. `component(level,
ordinal)` mengembalikan pegangan anggotanya dalam urutan posisi
leksikografis. `face(level, ordinal, position)` menghapus satu posisi, dan
`degeneracy(level, ordinal, position)` mengulanginya. Operasi ini
mengembalikan `Maybe`. Pegangan yang sama pada posisi berbeda
mempertahankan ordinal terpisah. Untuk selimut `[1001, -12]`, ordinal 2
pada tingkat 1 menandai `[-12, 1001]`. Mukanya memiliki ordinal 0 dan 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)`
memeriksa usulan irisan bilangan bulat global dari suatu praberkas bernilai
himpunan hingga. Sediakan implementasi `CechRestrictions` yang
`to_member`-nya membatasi kandidat ke anggota selimut. `from_first` dan
`from_second`-nya membatasi kedua irisan lokal ke tumpang tindih terurut
yang sama. Selimut tak kosong mensyaratkan tingkat 1. Pemeriksaan
membandingkan semua irisan lokal dan setiap tumpang tindih terurut secara
persis. Kegagalan mengidentifikasi data yang hilang atau ketidakcocokan
pertama. Keberhasilan memverifikasi kandidat ini. Keberadaan irisan untuk
setiap keluarga yang cocok, ketunggalan, dan penurunan (descent) lebih
tinggi mensyaratkan bukti matematika tambahan.

Pemanggil menyediakan peta pembatasan terlebih dahulu dan menangani `Result`
yang dikembalikan oleh `compute_cech_nerve` sebelum memeriksa kandidat.
[Deklarasi Čech hingga](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Lain-lain {#miscellaneous}

- **`complex`** — bilangan kompleks (`Complex<T>`).
- **`category_finite`** — presentasi kategori hingga: objek, morfisme,
  tabel identitas dan komposisi.
- **`bitvec`** — vektor-bit berlebar tetap untuk perangkat keras terverifikasi
  dan kriptografi.
- **`observational`** — teori tipe observasional (`OttType`, `OttValue`,
  `OttEqResult`).
- **`examples`** — implementasi referensi kerja yang mencakup lapisan aljabar,
  kategori, simplisial, dan topologi.
- **`internal`** — `core.math.bytecode.FunctionBody` mengekspor VBC garis
  lurus untuk aritmetika skalar, hitungan bit, dan metadata tensor.
  `core.math.mlir.MLIRBuilder` mengekspor MLIR skalar. `emit` menyimpulkan
  tipe hasil dan `emit_typed` memeriksa tipe yang diminta. Kedua pembangun
  memeriksa tipe operan dan kepemilikan sebelum menambahkan instruksi.
  Gunakan `finish` untuk mengekspor byte atau teks modul tanpa mengeksekusi
  kode yang dihasilkan.

  Di `core.math.internal`, `ffi_symbol` mencari pasangan pustaka dan
  simbol yang persis di dalam entri `FFIExport` yang Anda sediakan.
  Kecocokan yang hilang atau duplikat mengembalikan galat. `ffi_call_raw`
  memeriksa aritas sebelum memanggil adaptor terdaftar. Adaptor menerima
  nol hingga tiga argumen `USize` dan mengembalikan satu `USize`. Pencarian
  tidak pernah memuat pustaka atau memperlakukan bilangan bulat sebagai
  alamat fungsi.

  `copy_bytes` dan `fill_bytes` memvalidasi seluruh rentang sebelum
  menulis. Untuk rentang yang tumpang tindih dalam satu irisan byte yang
  dapat dimutasi, gunakan `copy_bytes_within`. Fungsi `compare_bytes`
  membandingkan byte tak bertanda, termasuk angka nol. Rentang tak valid
  mengembalikan `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` mengembalikan `IntegerValue`. Bilangan bulat 48-bit
  bertanda muat dalam satu kata VBC. Di luar rentang ini nilai tersebut
  memiliki payload `I64`. Panggil `to_int()` untuk memulihkan angka aslinya.
  Indeks tabel VM tidak valid sebagai kata sebaris (inline).

- **`simple` / `advanced`** — API praktis / API berbutir halus.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`
  meminjam rentang dari `List<Byte>` yang ada. Ia mengembalikan
  `Maybe.Some(workspace)` bila rentang tersebut muat dalam daftar
  terinisialisasi dan byte-nya menempati alamat yang berurutan. Rentang
  kosong adalah valid. Posisi di luar batas dan rentang tak kosong dari
  slot byte berukuran kata mengembalikan `Maybe.None`. Ruang kerja
  menggunakan penyimpanan beralamat host yang disediakan.

  `workspace.alloc(size, alignment)` mengembalikan irisan dapat dimutasi
  berukuran tepat `size` byte. Penjajaran adalah pangkat dua positif yang
  diukur pada alamat penyimpanan sebenarnya, termasuk posisi awal sub-irisan.
  Ruang tidak mencukupi dan penjajaran tak valid mengembalikan `Maybe.None`
  dan mempertahankan kursor. Permintaan nol-byte dapat mengkonsumsi bantalan
  penjajaran. Penyimpanan kosong tanpa alamat byte mendukung penjajaran
  satu. `capacity()` melaporkan panjang awal, `used()` menyertakan bantalan,
  dan `remaining()` melaporkan ruang yang masih tersedia. Setelah penggunaan
  terakhir irisan yang dikembalikan, `reset()` membuat seluruh buffer
  tersedia kembali dan mempertahankan isinya.

  Untuk membuat reservasi berturut-turut, teruskan ruang kerja ke fungsi
  yang menerima `&mut Workspace`. Pemanggilan `alloc` langsung kedua pada
  ruang kerja lokal yang diekstrak dari `Maybe.Some` dapat melaporkan
  `E312` bahkan setelah penggunaan terakhir irisan pertama.
- **`tactics`** — pustaka taktik untuk otomasi pembuktian.

---

## Paket fondasi dan kerangka kerja {#foundational-and-framework-packages}

Bersama lapisan komputasi ilmiah dan matematika murni, `core.math` menampung
empat subdirektori dan serangkaian modul MSFS serta Diakrisis tingkat atas
yang mendukung metaklasifikasi formal, pengauditan batas-bukti (*proof-boundary
auditing*), dan interoperabilitas lintas-kerangka kerja.

:::info{title="Membedakan teorema terbukti dari aksioma @framework"}
Modul di cabang ini menggabungkan dua jenis deklarasi yang berbeda:

- **Deklarasi `theorem` terbukti** dipenuhi oleh tumpukan verifikasi Verum
  (`proof by auto`, `proof by cubical`, dll.) dan tidak memperkenalkan asumsi
  eksternal baru di luar simbol yang dirujuknya.
- **Deklarasi `axiom` `@framework(<corpus>, "<citation>")`** adalah postulat
  batas-terpercaya eksplisit yang mengutip hasil dari literatur matematika
  eksternal. Setiap ketergantungan transitif pada aksioma `@framework` dicatat
  dalam sertifikat bukti dan didata oleh `verum audit --framework-axioms`.
:::

### Subdirektori di bawah `core/math/` {#subdirectories-under-core-math}

| Subdirektori | Ring | Isi | Teorema terbukti vs aksioma `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` di Ring 2) | Paket sitasi eksternal: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (pengklasifikasi meta), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; subdirektori bersarang `owl2_fs/` (Semantik Langsung OWL 2 W3C di `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); dan katalog runtime `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Hampir seluruhnya aksioma `@framework` dipasangkan dengan pembantu registri runtime murni (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — cermin berparameter saksi dari aturan kernel Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Hanya aksioma `@framework(diakrisis, ...)` (tanpa deklarasi `theorem` terbukti). |
| `rich_s/` | Ring 2 | Pembawa Metateori Kaya Wajar `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), anggota kanonis (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, ∞-topos Lurie, kohesif, NCG, motivik), dan saksi-tandingan independensi (`non_examples`). | Hanya aksioma `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Kelas `S_S` dari struktur S-definable (`class_s_s`: `SSMembership`, `RefinedSSMembership`), aksioma dan pembawa Lema 3.4 (`axioms`, `lemma_3_4`: `FormallySDefinable`), serta `theorems`. | Campuran: `class_s_s` dan `axioms` mendeklarasikan aksioma `@framework(msfs, ...)`; `lemma_3_4.vr` mengekspor ulang aksioma tersebut dan membuktikan `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` membuktikan `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global`, dan `msfs_refined_ss_depth_nonneg`. |

### Modul Diakrisis dan MSFS tingkat atas {#top-level-diakrisis-and-msfs-modules}

| Modul | Ring | Tipe kunci & pembawa yang dapat dieksekusi | Batas `theorem` terbukti vs `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, saksi konstruktif (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Hanya aksioma `@framework(msfs, ...)` (Proposisi 2.2 / 2.3 dan bantahan `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Hanya aksioma `@framework(diakrisis, ...)` (kenaikan semesta `κ_1 → κ_2`, refleksi Drake, non-keterpresentasian, batas ketat 2-inaccessible) |
| `core.math.meta_cls` dan `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Terpisah: `meta_cls.vr` mendeklarasikan aksioma langkah `@framework(msfs, ...)`; `meta_cls_theorems.vr` membuktikan `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full`, dan `msfs_theorem_9_6_meta_classification_stabilization_full` sebagai `theorem` di atas saksi-saksi tersebut |
| `core.math.syn_mod_axioms` dan `core.math.syn_mod` | Ring 2 | Pembawa kategorikal `Syn(F)` / `Mod(F)` dan jembatan aksesibilitas | Terpisah: `syn_mod_axioms.vr` mendeklarasikan aksioma `@framework(msfs, ...)`; `syn_mod.vr` membuktikan `msfs_definition_3_3_o2_via_accessibility` dan `syn_mod_lemma_3_4_steps_2_3` sebagai `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Hanya aksioma `@framework(msfs, ...)` (jembatan langkah Definisi 4.4 dan AFN-T) |
| `core.math.dual_absolute_layer` dan `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness`, dan protokol langkah saksi | Terpisah: `dual_absolute_layer.vr` mendeklarasikan aksioma `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` membuktikan `msfs_theorem_10_4_ac_oc_morita_duality_full` sebagai `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` terbukti (`diakrisis_refined_t_alpha_rank_nonneg`); nol deklarasi `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` terbukti (`open_question_status_dichotomy`); nol deklarasi `axiom` |

---

## Lihat juga {#see-also}

- **[simd](/id/docs/stdlib/simd)** — vektor SIMD yang digunakan di balik layar oleh `math.tensor`.
- **[intrinsics](/id/docs/stdlib/intrinsics)** — primitif CPU/GPU mentah.
- **[theory_interop](/id/docs/stdlib/theory-interop)** — registri teori, translasi, audit koherensi, dan koordinat MSFS yang mengonsumsi `math.infinity_topos`, `math.kan_extension`, dan `math.giry`.
- **[action](/id/docs/stdlib/action)** — pengesahan sisi-DC dan katalog monad Kleisli yang berpasangan dengan `core.math`.
- **[architecture](/id/docs/stdlib/architecture)** — fondasi `@arch_module` dan anotasi stratum MSFS.
- **[proof](/id/docs/stdlib/proof)** — sertifikat bukti yang memverifikasi kewajiban modul matematika.
- **[Verifikasi → kubikal & HoTT](/id/docs/verification/cubical-hott)** — tipe lintasan kubikal yang dimodelkan oleh `math.hott` dan `math.hott_theorems`.
- **[Verifikasi → aksioma kerangka kerja](/id/docs/verification/framework-axioms)** — pengauditan postulat `@framework` dalam `core.math.frameworks`.
