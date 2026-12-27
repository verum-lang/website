---
sidebar_position: 9
title: Pengujian properti
description: "Dokumentasi Verum: Pengujian properti."
locale: "id"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/id/docs/tooling/property-testing"
---

# Pengujian berbasis properti {#property-based-testing}

Verum hadir dengan pengujian berbasis properti kelas satu. Tandai sebuah
fungsi dengan `@property`, berikan parameter bertipe, dan harness akan
mengumpankannya masukan acak — 256 secara bawaan (`[test].proptest_cases = 256`) — sambil melakukan
penyusutan (*shrinking*) terintegrasi saat terjadi kegagalan. Tanpa
crate eksternal. Tanpa boilerplate `Arbitrary`. Tipe penyempurnaan
berfungsi ganda sebagai spesifikasi generator:
`Int{ it > 0 && it <= 100 }` dihasilkan dalam batas tersebut secara
otomatis.

:::tip{title="Semua cuplikan di halaman ini lolos verum check"}
Contoh di halaman ini menggunakan atribut, generator, dan asersi yang
didukung oleh `verum check` dan `verum test` (`@property`,
`@property(runs = N, seed = 0x…)`, generator bawaan, batas `Int{…}` yang
digerakkan oleh penyempurnaan, serta asersi dari `core.base.panic`).
Salin contoh mana saja ke dalam `tests/*.vr` untuk menjalankannya secara
langsung.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Mulai cepat {#quick-start}

Verifikasi properti involusi (`reverse(reverse(xs)) == xs`) langsung di dalam
`fn main()` sebelum menaikkannya menjadi pengujian `@property` teracak di bawah
`verum test`:

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Contoh yang berjalan {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Menjalankan pengujian ini:

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

Waktu `ok (N.NNms)` adalah total waktu dinding kumulatif di seluruh N
iterasi (bukan per iterasi), sesuai dengan apa yang Anda lihat dari
`@test` biasa.

## Bagaimana sebuah properti dijalankan {#how-a-property-is-run}

Harness merefleksikan tipe AST parameter fungsi, memilih generator per
parameter, dan menggerakkan penerjemah VBC (bytecode Verum) dalam proses:

```
@property discovered   →   read param types from AST
                       →   pick Generator per parameter
                       →   loop N times (default 256):
                             ├─  fresh SplitMix64 seed per iteration
                             ├─  sample each parameter independently
                             ├─  encode → VBC Value, call function
                             └─  catch Panic / AssertionFailed
                       →   on failure:
                             ├─  shrink (greedy, bounds-respecting)
                             ├─  print replay seed + minimal args
                             └─  record seed in target/test/pbt-regressions.json
```

Pengujian properti selalu diarahkan melalui penerjemah Tingkat 0, bahkan
dengan `--aot`. Penyuntikan argumen per iterasi memerlukan konstruksi
`Value` di dalam proses, yang tidak dapat ditawarkan oleh biner natif
tanpa memunculkan ulang seluruh proses pada setiap iterasi — suatu
overhead yang akan menenggelamkan angka secepat tolok ukur yang
dibutuhkan PBT.

## Tipe yang didukung (registri generator) {#supported-types-generator-registry}

| Tipe | Generator | Bias kasus tepi |
|------|-----------|-----------------|
| `Bool` | koin adil | — |
| `Int`, `Int64`, `ISize` | bias ke arah besaran kecil, eksponensial ke luar | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` 15 % dari waktu |
| `Int8`, `Int16`, `Int32` (dan `I8`, `I16`, `I32`) | seragam di seluruh rentang tepat lebar bertanda | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (dan `U8`, `U16`, `U32`) | seragam di seluruh rentang tepat lebar tak bertanda | — |
| `UInt64`, `U64`, `USize`, `Nat` | rentang 64-bit bertanda non-negatif `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (atau `> 0`, `< N`, dll.) | seragam dalam batas | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` 15 % dari waktu |
| `Text` | panjang ∈ `[0..32]`, 80 % ASCII dapat dicetak, 20 % eksotis (NUL, DEL, tanda gabung, CJK, emoji, Supplementary Plane) | string kosong adalah target penyusutan murah |
| `Ordering` | seragam atas `Less`, `Equal`, `Greater` | menyusut ke arah `Equal` |
| `Unit` / `()` | nilai unit `()` | — |
| `Maybe<T>` | `None` atau `Some(gen(T))` | menyusutkan `Some(v)` ke arah `None` serta penyusutan dalam |
| `Result<T, E>` | `Ok(gen(T))` atau `Err(gen(E))` | menyusutkan muatan dalam |
| `List<T>` | panjang ∈ `[0..8]` dengan elemen dari `gen(T)` | membuang elemen, membagi dua panjang, menyusutkan elemen |
| `(T1, T2, …)` | tupel per elemen dari generator masing-masing komponen | menyusutkan setiap posisi secara independen |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | pembungkus transparan atas `gen(T)` | mewarisi perilaku penyusutan dalam |

Tipe di luar registri ini (seperti rekaman buatan pengguna atau tipe jumlah
kustom) mencatat peringatan dan beralih kembali ke nilai unit `()`
alih-alih mensintesis bidang struktural.

## Generator berbasis penyempurnaan {#refinement-driven-generators}

Tipe penyempurnaan Verum mendeskripsikan domain yang valid di tingkat
tipe. Harness PBT membaca predikat tersebut dan menghasilkan nilai secara
eksklusif di dalam batas — tanpa perlu strategi tambahan:

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Setiap pemanggilan menerima 1 ≤ x ≤ 100. Mutlak.
    assert(x * x >= 1);
}
```

Di balik layar, `extract_bounds` menelusuri AST predikat dan mengumpulkan
perbandingan bilangan bulat sederhana apa pun terhadap pengikat implisit
`it`. Bentuk yang dikenali:

| Bentuk | Interpretasi |
|--------|--------------|
| `it == N` | kesamaan persis — generator memancarkan `N` setiap kali |
| `it < N`, `it <= N` | batas atas |
| `it > N`, `it >= N` | batas bawah |
| `N < it`, `N <= it`, `N > it`, `N >= it` | sama, dibalik |
| `P1 && P2 && …` | irisan dari hal-hal di atas |

Apa pun yang lebih eksotis (pengikatan non-`it`, pemanggilan, tipe
sigma) beralih kembali ke generator tak terbatas untuk tipe dasar
tersebut. Hal ini disengaja: permukaan penyempurnaan Verum adalah
superset dari apa yang dapat didiskretisasi secara berguna oleh harness
PBT, dan cadangan ini menjaga perilakunya tetap terprediksi.

## Penyusutan terintegrasi (gaya Hedgehog) {#integrated-shrinking-hedgehog-style}

Ketika sebuah properti gagal, harness melakukan penyusutan tamak
(*greedy shrinking*) untuk menemukan contoh penyangkal minimal. Setiap
nilai yang dihasilkan membawa resep penyusutannya sendiri, **termasuk**
batas tempat nilai itu dihasilkan — sehingga penyusutan tidak pernah
keluar dari domain penyempurnaan:

- `Int { value, lo, hi }` menyusut ke arah 0 melalui pembagian dua +
  nilai sekitar, tetapi melewati kandidat mana pun di luar `[lo, hi]`.
- `Text { value, max_len }` menyusut dengan membuang karakter dan
  membagi dua panjang, tetap menghormati `max_len`.
- `Float(x)` menyusut ke arah 0, lalu `trunc(x)`, lalu `x/2`.
- `Bool(true)` menyusut ke `false`; `false` sudah minimal.
- `Ordering` menyusutkan `Less` dan `Greater` ke `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>`, dan tupel menyusut secara
  struktural (lebih memilih `None` atau daftar lebih pendek) dan secara
  rekursif menyusutkan nilai di dalamnya.

Penyusut menelusuri setiap posisi masukan secara independen, mencoba
setiap kandidat, dan menerima kandidat pertama yang masih gagal. Ketika
suatu posisi tidak dapat disusutkan lagi, penyusut beralih ke posisi
berikutnya, hingga anggaran tetap sebanyak 500 percobaan penyusutan per
properti yang gagal.

Contoh patologis — identitas yang sengaja salah:

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // selalu salah untuk x != ∞
}
```

Pemanggilan pertama menghasilkan:

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Harness mereduksi bilangan bulat acak yang sangat besar menjadi `0` —
nilai minimal yang masih mematahkan properti — dalam satu langkah
penyusutan.

## Pemutaran ulang deterministik & basis data regresi {#deterministic-replay-the-regression-db}

Setiap benih (*seed*) yang gagal masuk ke `target/test/pbt-regressions.json`:

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Pada setiap pemanggilan `verum test` berikutnya, benih-benih ini
**diputar ulang terlebih dahulu** dengan `pinned_seed = true, runs = 1`.
Tiga konsekuensi:

1. **Kegagalan satu-dalam-sejuta menjadi permanen.** Pertama kali runner
   menemukan benih buruk, benih itu tertanam selamanya — atau hingga
   Anda memperbaiki bug tersebut.
2. **Perbaikan memangkas otomatis.** Ketika benih yang diputar ulang
   sekarang lolos, bug yang ditangkapnya telah hilang. Entri tersebut
   dihapus dari DB di tempat.
3. **DB aman untuk di-commit.** Berkas ini kecil, mudah dibaca manusia,
   dan stabil lintas rilis (`schema: verum-pbt-regressions/v1`).

Commit DB tersebut. Pada klon baru, CI Anda menjalankan ulang setiap
benih kegagalan historis sebelum mengacak — rangkaian pengujian Anda
*mengetahui* bug masa lalu.

## Atribut `@property` {#the-property-attribute}

Atribut ini menerima argumen bernama:

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Kunci | Tipe | Bawaan | Arti |
|-------|------|--------|------|
| `runs` | `Int` | `256` | Jumlah iterasi positif. Penggantian per properti yang diterapkan pada satu properti tersebut (bawaannya `[test].proptest_cases`). |
| `seed` | `Int` | acak | Kunci eksekusi pada satu benih tunggal. Dengan ini ditetapkan, harness melakukan tepat satu iterasi, menjadikan properti ini efektif seperti `@test` dengan masukan berkode keras. Digunakan untuk penguncian regresi CI. |

Pasang `@ignore` pada sebuah properti untuk melewatinya sama seperti
`@test` biasa:

```verum
@ignore(reason = "lambat di CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Resep {#recipes}

### Bolak-balik penyandi-pendekode {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Komutativitas, asosiatif, identitas {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Terhadap model referensi {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // pustaka standar — tepercaya
    assert_eq(mine, ref_);
}
```

Gaya *"uji kode saya terhadap sebuah model"* menangkap bug yang terlewat
oleh uji unit — model mencakup spesifikasi, generator mencakup ruang
masukan, dan perbedaan adalah bug-nya.

### Data terbatas {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Generator berbasis penyempurnaan menjamin kita hanya menguji rentang
ukuran yang valid — tidak diperlukan pembantu khusus
`gen_len_in_range(0, 8192)`.

## Alasan desain {#design-rationale}

Implementasi PBT Verum mengambil inspirasi dari karya terdahulu selama
puluhan tahun:

| Kerangka kerja | Yang kami adopsi |
|----------------|------------------|
| **QuickCheck** (Haskell, 2000) | Gagasan inti: properti + masukan acak + penyusutan. |
| **Hypothesis** (Python) | Basis data regresi, semantik putar-ulang-dulu, bias kasus tepi, pemangkasan otomatis saat diperbaiki. |
| **Hedgehog** (Haskell/F#) | Penyusutan terintegrasi — penyusutan merupakan bagian dari nilai yang dihasilkan, bukan kelas tipe `Shrink` terpisah. Menghilangkan kelas bug "penyusut menyimpang dari generator". |
| **PropTest** (Rust) | Konvensi DB regresi berbasis berkas, deteksi regresi ambang derau. |
| **FastCheck** (JS) | Pemutaran ulang via string pendek — bendera pemutaran ulang `-Z test.property_seed=0x…` milik kami. |

Setiap baris adalah sesuatu yang diwarisi pengguna Verum *secara gratis*:
subsistem generator, DB regresi, dan ergonomi pemutaran ulang kegagalan
bukanlah pustaka tempelan — semuanya terintegrasi langsung ke dalam
`verum test`.

## Hal yang perlu diperhatikan {#gotchas}

- **Batas 100M-op penerjemah dinonaktifkan di dalam runner PBT.**
  Tolok ukur atau properti yang menjalankan loop dalam yang ketat jika
  tidak akan mengenai batas keamanan Tingkat 0. Runner CLI mencabutnya
  baik untuk `verum bench` maupun eksekusi `@property`.
- **`@property` selalu menggunakan penerjemah.** `--aot` di CLI tidak
  mengubah hal itu: biner natif tidak dapat menerima penyuntikan argumen
  per iterasi tanpa memunculkan ulang proses. Mencampur `@property` dan
  `@test` dalam berkas yang sama tidak masalah — `@test` mematuhi
  `--tier` secara normal.
- **Hanya batas yang terlihat di AST.** `Int{ it > 0 && it <= N }`
  dengan konstanta bernama `N` berfungsi jika konstanta disisipkan
  selama penguraian; jika tidak, harness beralih ke tak terbatas.
  Utamakan literal sebaris untuk penyempurnaan yang digunakan oleh
  `@property`.
- **Penyusutan bersifat tamak, bukan optimal.** Untuk pohon masukan yang
  sangat besar, penelusuran tamak dapat berhenti di minimum lokal yang
  masih berjarak dua langkah penyusutan dari kasus yang benar-benar
  minimal. Anggaran penyusutan tetap pada 500 percobaan per properti
  yang gagal, dan `verum test` tidak menerima bendera CLI untuk
  menggantinya.

## Terkait {#related}

- **[Perkakas → Pengujian](/id/docs/tooling/testing)** — panduan pengujian secara keseluruhan.
- **[Bahasa → Tipe penyempurnaan](/id/docs/language/refinement-types)** — tipe yang dibaca oleh generator.
- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry)** — semantik atribut lengkap termasuk `@property`.
- **[Referensi → Perintah CLI](/id/docs/reference/cli-commands)** — setiap bendera `verum test`.
