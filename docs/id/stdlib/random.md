---
sidebar_position: 9
title: "random — aman vs deterministik"
description: "Entropi OS aman secara kriptografis (core.random.secure) yang dipisahkan berdasarkan jalur mount dari PRNG fungsional dan berstatus yang dapat direproduksi serta distribusi probabilitas (core.random.deterministic)."
status: partial
status_detail: "Pembantu CSPRNG OS (core.random.secure) serta PRNG deterministik, distribusi, permutasi, dan pengacakan (core.random.deterministic) tercakup di bawah interpreter di core-tests/random/{secure,deterministic} dan core-tests/math/random; paritas lintas platform AOT natif masih dalam pelacakan."
locale: "id"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/id/docs/stdlib/random"
---

# `core.random` — Keacakan kriptografis dan deterministik {#core-random-cryptographic-and-deterministic-randomness}

`core.random` berada di **Ring 1.5 (byte-primitive)** dan secara sengaja memisahkan keacakan menjadi dua submodul **tanpa ekspor ulang akar**, memaksa setiap pemanggil mendeklarasikan jaminan keamanannya pada baris `mount`:

## Memilih modul keacakan {#choosing-a-randomness-module}

| Modul | Jaminan | Dapat diberi seed / direproduksi | Mode kegagalan | Gunakan untuk |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Tidak dapat diprediksi oleh penyerang yang mengamati keluaran sebelumnya dalam jumlah sembarang (CSPRNG OS). | Tidak | Fail-closed: proses dihentikan jika entropi OS gagal (tidak pernah jatuh kembali ke PRNG). | Kunci, nonce, IV, salt, token sesi, pembutaan pertukaran kunci (*key-share blinding*), token reset kata sandi. |
| `core.random.deterministic` | Reproduksi aliran persis dari seed `UInt64` eksplisit; kunci fungsional yang dapat dipecah untuk tugas paralel. | Ya | Komputasi murni (asersi pada parameter distribusi yang tidak valid). | Simulasi Monte Carlo, pengujian properti, permainan, pengacakan (*shuffle*), pencuplikan numerik yang dapat direproduksi. |

:::warning{title="Aturan pemilihan"}
Jika penyerang tidak boleh memprediksi keluarannya, gunakan `core.random.secure`. Jika suatu eksekusi harus dapat direproduksi dari seed, gunakan `core.random.deterministic`. Mengamati hanya segelintir keluaran dari `XorShift128` atau `PCG` sudah mengekspos status internalnya — jangan pernah gunakan `core.random.deterministic` untuk kunci, nonce, salt, atau token.
:::

## Mulai cepat {#quick-start}

Ambil bilangan bulat yang tidak dapat diprediksi dari CSPRNG OS melalui `core.random.secure`, dan bangun aliran ber-seed yang dapat direproduksi atau sub-aliran PCG independen melalui `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG sistem operasi {#core-random-secure-operating-system-csprng}

`core.random.secure` mengisi penyangga bita langsung dari CSPRNG platform melalui `@intrinsic("random_u64")` (serta operasi VBC runtime `RandomU64` / `RandomFloat`):

- **Linux:** syscall `getrandom(2)` langsung yang mencoba ulang `EINTR` (tanpa libc).
- **macOS:** `getentropy(3)` melalui `libSystem`.
- **Windows:** `BCryptGenRandom` (interpreter) / `ProcessPrng` (AOT natif).
- **Target tidak didukung:** penghentian proses seketika (tanpa fallback berbasis jam atau userland).

Kode runtime tingkat rendah yang membutuhkan pengambilan irisan-bita (*byte-slice*) yang dapat gagal menggunakan `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Referensi API aman {#secure-api-reference}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Menimpa seluruh `buf.len()` bita di tempat dengan bita CSPRNG OS segar. Daftar berpanjang nol adalah no-op (gunakan `List.from_elem(0_u8, n)`, bukan `List.with_capacity(n)` saja). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Menimpa larik bita berukuran tetap yang dialokasikan di stack dengan `buf.len()` bita CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Menimpa irisan bita (atau sub-irisan) mutable apa pun di tempat dengan bita CSPRNG OS segar. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Mengalokasikan dan mengembalikan `List<Byte>` baru sepanjang `n` bita CSPRNG (mengembalikan `List` kosong bila `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Mengambil satu bilangan bulat tak bertanda yang aman secara kriptografis dari CSPRNG OS. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Mengambil bilangan bulat yang aman secara kriptografis dan tanpa bias secara seragam dalam `[0, bound)` melalui pencuplikan penolakan (mengembalikan `0_u64` jika `bound <= 1_u64`). |

API kriptografi tingkat tinggi (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) mengambil dari CSPRNG secara internal; panggil `core.random.secure` secara langsung saat mengonstruksi nonce, salt, atau token kustom:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Jaminan runtime, entropi perangkat keras, dan penyandian wire {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNG OS berdukungan perangkat keras:** CSPRNG platform melakukan reseeding dari sumber entropi perangkat keras (`RDRAND` pada x86, instruksi entropi ARM, dan pool interupsi OS) serta memenuhi persyaratan NIST SP 800-90B.
- **Pengambilan float seragam IEEE 754:** Pengambilan `RandomFloat` runtime menghitung `(bits >> 11) * 2^-53` dari 53 bit kriptografis sehingga setiap nilai diadik yang dapat direpresentasikan dalam `[0.0, 1.0)` bersifat seragam dan pembulatan tidak pernah menghasilkan `1.0`. Pengambilan berskala-rentang memvalidasi batas numerik di seluruh interpreter dan penurunan AOT natif.
- **Kontrak fail-closed:** Jika entropi OS tidak dapat diperoleh, runtime berhenti alih-alih mengembalikan bita parsial atau lemah.
- **Amplop wire VBC ber-escape `0xFF`:** `RandomU64` dan `RandomFloat` disandikan di dalam amplop opcode-diperluas berawalan-panjang dengan escape `0xFF`, menolak bita operan susulan dan opcode lama tanpa escape sebelum eksekusi.

## `core.random.deterministic` — PRNG dan distribusi yang dapat direproduksi {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` adalah Verum murni dan mendukung dua gaya:

1. **Kunci fungsional yang dapat dipecah (`RandomKey`)** — kunci 128-bit bergaya JAX yang terpecah menjadi subkunci independen untuk pencuplikan paralel deterministik tanpa status mutable bersama.
2. **Generator berstatus imperatif (`XorShift128`, `PCG`, `Rng`)** — generator mutable untuk loop sekuensial.

*(Secara internal, `RandomKey` dan `XorShift128` menggunakan fungsi pencampuran SplitMix64 privat untuk ekspansi seed dan pemecahan kunci; SplitMix64 adalah pembantu internal dan bukan tipe publik.)*

### Generator dan kunci {#generators-and-keys}

#### `RandomKey` (kunci fungsional 128-bit) {#randomkey-functional-128-bit-key}

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Memperluas seed 64-bit menjadi `RandomKey` 128-bit. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Memecah menjadi dua subkunci independen. Selalu pecah sebelum mencuplik; jangan pernah meneruskan kunci yang sama ke dua pengambilan. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Menghasilkan `n` subkunci independen (untuk worker paralel atau sampel tervektorisasi). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Mencampurkan indeks langkah atau ID worker secara deterministik ke dalam subkunci baru. |

#### `XorShift128` (XorShift128+ berstatus, periode $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Menginisialisasi status dari seed 64-bit. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Kata tak bertanda 64-bit berikutnya. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` seragam dalam `[0.0, 1.0)` (53 bit). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` seragam dalam `[0.0, 1.0)` (24 bit). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Bilangan bulat tanpa bias dengan pencuplikan penolakan dalam `[0, bound)` (mengembalikan `0` jika `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` seragam dari bit teratas. |

#### `PCG` (PCG-XSH-RR 32/64 dengan aliran independen) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Metode | Tanda tangan | Deskripsi |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Menginisialisasi aliran PCG (`inc = (stream << 1) \| 1`). ID `stream` yang berbeda menghasilkan urutan yang independen secara statistik bahkan untuk `seed` yang sama. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Keluaran terpermutasi 32-bit berikutnya. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Kata 64-bit yang dirakit dari dua pengambilan `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` seragam dalam `[0.0, 1.0)`. |

#### `Rng` (pembungkus imperatif di atas `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` membungkus `RandomKey` dan memecahnya secara otomatis pada setiap pengambilan:

- Konstruktor: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Metode pencuplikan: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Distribusi probabilitas {#probability-distributions}

Seluruh 17 pencuplik distribusi fungsional mengonsumsi `RandomKey`:

| Fungsi | Tanda tangan | Distribusi & catatan |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Seragam kontinu pada `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Seragam kontinu pada `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Seragam diskret pada `[0, bound)` melalui pencuplikan penolakan. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Seragam diskret pada `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Normal standar $\mathcal{N}(0, 1)$ melalui transformasi Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normal $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normal dengan pencuplikan penolakan pada `[low, high]`; membatasi pengambilan terakhir setelah `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Eksponensial dengan laju $\lambda$ (rata-rata $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Percobaan tunggal yang mengembalikan `true` dengan probabilitas `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` percobaan Bernoulli independen. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Kegagalan sebelum keberhasilan pertama; menegaskan `0.0 < p && p <= 1.0` (mengembalikan `0` saat `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); algoritme Knuth untuk $\lambda < 30$, penolakan normal untuk $\lambda \ge 30$; menegaskan `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) melalui Ahrens-Dieter ($\alpha < 1$) dan Marsaglia-Tsang ($\alpha \ge 1$); menegaskan `shape > 0.0 && rate > 0.0`. Dinamai `gamma_sample` untuk menghindari tabrakan dengan `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) pada `[0, 1]` dari dua sampel gamma independen. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ melalui `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | Student-$t$ dengan $\nu$ derajat kebebasan. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) melalui CDF invers. |

### Pengacakan, permutasi, dan pencuplikan {#shuffling-permutations-and-sampling}

| Fungsi | Tanda tangan | Perilaku |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Permutasi Fisher-Yates seragam dari `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Pengacakan Fisher-Yates di tempat. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Elemen seragam tunggal dari `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` sampel independen dengan pengembalian. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` sampel berbeda melalui `permutation`; menegaskan `n <= v.len()`. |

### Contoh Monte Carlo yang dapat direproduksi {#reproducible-monte-carlo-example}

Menggunakan `RandomKey.fold_in` memberi setiap percobaan subkunci independen terlepas dari urutan eksekusi atau paralelisme:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // identik per-bit di seluruh eksekusi

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Jangan pernah menggunakan ulang RandomKey"}
Nilai `RandomKey` adalah seed deterministik, bukan kursor mutable. Meneruskan kunci yang sama ke dua pengambilan (`uniform_01(key)` dan `uniform_01(key)`) menghasilkan angka yang identik; selalu turunkan subkunci baru dengan `split()`, `split_n(n)`, atau `fold_in(tag)`.
:::

### Pengacakan `PCG` multi-aliran imperatif dan `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Saat menulis loop sekuensial atau aliran worker independen, gunakan `PCG` dengan ID `stream` yang berbeda atau `Rng` untuk mengelola pemecahan kunci secara otomatis:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Dua aliran PCG independen dari seed yang sama.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng berstatus secara otomatis memecah RandomKey internalnya pada setiap pengambilan.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Status {#status}

| Berkas | Status | Catatan |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — mencakup `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32`, dan `secure_range` tanpa bias di bawah interpreter. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) dan [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — mencakup `RandomKey`, `XorShift128`, `PCG` multi-aliran, `Rng`, seluruh pencuplik distribusi, permutasi, pengacakan, dan pencuplikan di bawah interpreter. |

## Lihat juga {#see-also}

- [`core.id`](/id/docs/stdlib/id) — generator pengidentifikasi UUID, ULID, NanoID, dan Snowflake.
- [`core.subtle`](/id/docs/stdlib/subtle) — perbandingan constant-time dan penolakan memori (*zeroization*) rahasia.
- [`core.hash`](/id/docs/stdlib/hash) — intisari kriptografis dan non-kriptografis.
- [`core.math`](/id/docs/stdlib/math) — fungsi elementer, konstanta, dan pencuplikan tensor.
