---
sidebar_position: 12
title: Panduan praktis pengujian
description: "Dokumentasi Verum: Panduan praktis pengujian."
locale: "id"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/id/docs/tutorials/testing-walkthrough"
---

# Panduan praktis pengujian — dari nol hingga rangkaian pengujian matang {#testing-walkthrough-from-zero-to-a-mature-suite}

Tutorial langsung: kita akan membangun sebuah `cog` utilitas teks kecil dan mengembangkan rangkaian pengujiannya mulai dari satu asersi sederhana hingga pengujian berbasis properti, kasus berparameter, penguncian regresi, tolok ukur, dan keluaran CI. Setiap cuplikan dikompilasi menggunakan biner `verum` yang tersedia — tanpa sintaks hipotetis.

Jika Anda menginginkan referensi alih-alih panduan langkah demi langkah, langsung menuju **[Perkakas → Pengujian](/id/docs/tooling/testing)**.

## Mulai cepat {#quick-start}

Jalankan pemeriksaan utilitas teks mandiri yang mendemonstrasikan asersi konkret
sekaligus properti idempotensi sebelum membuat kerangka proyek `verum test` penuh:

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Persiapan {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Kita akan membangun pustaka manipulasi teks mungil: `reverse`, `is_palindrome`, `title_case`. Ganti `src/lib.vr` dengan:

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Perhatikan bug halus yang tersembunyi di dalam `title_case`: kita mencoba melewati pengubahan ke huruf besar untuk karakter yang sudah huruf besar, yang justru mengirimnya ke cabang `else` dan mengubahnya menjadi huruf kecil. Langkah 4 akan membiarkan pengujian berbasis properti menemukan dan menyusutkannya secara otomatis.

Hapus `tests/lib_test.vr` hasil perancah sebelum menambahkan berkas pengujian kita.

## Langkah 1 — `@test` pertama {#step-1-the-first-test}

Buat `tests/reverse.vr`:

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Jalankan:

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Dua hal yang perlu diketahui:

- Runner menemukan `reverse_hello` karena atribut `@test`, menamainya `reverse::reverse_hello` (`file::fn`).
- Tingkat AOT bawaan mengompilasi biner natif per berkas pengujian. Untuk iterasi pengembangan yang cepat, gunakan `--interp`:

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Langkah 2 — banyak kasus dengan `@test_case` {#step-2-many-cases-with-testcase}

Kita bisa saja menulis `reverse_world`, `reverse_empty`, … sebagai fungsi terpisah. Lebih baik: tumpuk `@test_case` pada satu fungsi dan biarkan runner mengembangkannya.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Setiap kasus menjadi nama pengujiannya sendiri:

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Jika baris 3 gagal, Anda melihat `reverse::reverse_table[3] ... FAILED` — Anda tidak perlu membaca detail kegagalan untuk mengetahui baris mana yang bermasalah. Bandingkan dengan antipola berupa satu loop `for` besar: kegagalan pertama menghentikan loop dan menyembunyikan setiap baris berikutnya.

Penyaringan satu baris bekerja dengan kesamaan string persis:

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Langkah 3 — pengujian properti pertama {#step-3-the-first-property-test}

Kita mengamati bahwa `reverse(reverse(x)) == x` *untuk setiap Text*. Itu adalah sebuah properti — biarkan harness menghasilkan masukan acak (256 secara bawaan, dikonfigurasi melalui `[test].proptest_cases` di `verum.toml`):

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

Harness menghasilkan string acak dari generator `Text` (karakter ASCII yang dapat dicetak serta titik kode Unicode multi-byte).

Jika Anda menginginkan eksplorasi yang lebih menyeluruh:

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Langkah 4 — menemukan bug dengan PBT {#step-4-find-a-bug-with-pbt}

Sekarang uji `is_palindrome` dan `title_case`. Buat `tests/props.vr`:

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Jalankan:

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Harness melakukan hal berikut:

1. Mengambil string acak sampai salah satunya melanggar properti (iterasi ke-4).
2. Menyusutkan masukan 16 karakter yang gagal menjadi satu karakter `("c")`.
3. Menyimpan seed di `target/test/pbt-regressions.json`.
4. Mencetak perintah pemutaran ulang satu baris.

Periksa seed yang disimpan:

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Komit berkas ini. Mulai sekarang, setiap eksekusi CI **memutar ulang seed ini terlebih dahulu**; jika bug tersebut pernah muncul kembali, rangkaian pengujian Anda langsung menangkapnya.

## Langkah 5 — memperbaiki bug, mengamati basis data dipangkas {#step-5-fix-the-bug-watch-the-db-prune}

Masukan hasil penyusutan `("c")` langsung mengungkap kesalahannya: lintasan pertama mengubah `"c"` menjadi `"C"`, dan pada lintasan kedua `start_of_word && !c.is_uppercase()` bernilai `false`, sehingga cabang `else` mengubah `"C"` kembali menjadi `"c"`. Perbaiki `title_case` di `src/lib.vr`:

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Jalankan ulang:

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

Seed pada basis data regresi diputar ulang terlebih dahulu (masih terikat ke seed yang tadinya gagal), perbaikan meloloskannya, dan entri tersebut **dipangkas otomatis**:

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

Basis data hanya menyimpan seed yang *saat ini gagal*. Perbaikan bug tidak memerlukan pemeliharaan manual apa pun.

## Langkah 6 — generator berbasis tipe penyempurnaan terbatas {#step-6-bounded-refinement-driven-generators}

Tambahkan pengujian dengan panjang terbatas:

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

Itu sudah ringkas. Namun misalkan Anda ingin menguji fungsi yang *mensyaratkan* masukan kecil. Tipe penyempurnaan memasok batasan langsung ke generator:

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Dioptimalkan manual untuk n kecil; batas diperiksa oleh tipe.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Generator membaca `Int{ it >= 1 && it <= 64 }` dan menghasilkan nilai dalam batas tersebut; penyusut (shrinker) tetap berada dalam batas itu pula. Tanpa boilerplate sama sekali.

## Langkah 7 — mengunci regresi dengan `seed` {#step-7-locking-down-a-regression-with-seed}

Misalkan bug title-case muncul kembali saat refaktor. Setelah memperbaikinya, Anda ingin *seed* historis tersebut ditanamkan secara permanen ke dalam rangkaian pengujian selamanya:

```verum
// Pengujian regresi — kapitalisasi karakter awal kata pada title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Dengan `seed` yang ditetapkan, harness menjalankan *tepat satu iterasi* pada seed tersebut. Ini pada dasarnya sama seperti `@test` dengan masukan historis yang terdokumentasi.

## Langkah 8 — memilih tingkat secara terencana {#step-8-pick-a-tier-on-purpose}

Tingkat bawaan adalah AOT. Gunakan `--interp` untuk umpan balik cepat selama pengembangan, `--aot` untuk build yang dijalankan CI:

```bash
verum test --interp                       # siklus pengembangan
verum test --interp --filter title_case   # fokus pada satu area
verum test --aot                          # pemeriksaan prapenggabungan
verum test --aot --coverage               # instrumentasikan penghitung entri per fungsi
```

`--coverage` menginstrumentasikan biner pengujian AOT dengan penghitung entri
per fungsi dan melaporkan berapa banyak fungsi yang diinstrumentasikan (ekspor
ke format eksternal seperti `.profraw` / `llvm-cov` belum diimplementasikan).
Pengujian properti **selalu** berjalan melalui interpreter terlepas dari `--tier`
— lihat **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing#how-a-property-is-run)**.

## Langkah 9 — mengintegrasikannya ke CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Untuk Code Scanning (kegagalan muncul sebaris pada diff PR):

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Untuk infrastruktur yang mendukung TAP:

```bash
verum test --aot --format tap | prove -e cat -
```

Jangan lupa untuk mengkomit `target/test/pbt-regressions.json` — ini adalah berkas JSON kecil yang mengunci setiap kegagalan PBT historis ke dalam rangkaian pengujian selamanya.

## Langkah 10 — menulis tolok ukur {#step-10-write-a-benchmark}

Untuk mengukur biaya `reverse`, jalankan berulang kali pada masukan yang sama dan bandingkan hasilnya lintas perubahan. `verum bench` memanggil setiap fungsi `@bench` tanpa argumen berulang kali di seluruh fase pemanasan dan pengukuran:

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Simpan garis dasar (baseline) sebelum optimasi:

```bash
verum bench --aot --save-baseline pre-opt
```

Setelah perubahan, bandingkan terhadapnya:

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Harness hanya menandai regresi apabila perubahan melebihi 5 % DAN interval kepercayaan 95 % dari hasil saat ini dan garis dasar tidak saling tumpang tindih — kedua kondisi harus terpenuhi, sehingga satu kali eksekusi yang bising tidak memicu alarm palsu.

## Langkah 11 — mendebug kegagalan tertentu {#step-11-debugging-a-specific-failure}

Seed yang dicetak pada setiap kegagalan membuat debugging menjadi perintah satu baris:

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Melangkah lebih jauh dengan interpreter interaktif — cetak nilai antara, persempit masalahnya:

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // iterasi tunggal -> aman untuk dicetak
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` memungkinkan keluaran `print` tampil di terminal Anda.

## Langkah 12 — ringkasan perintah harian {#step-12-summary-of-muscle-memory}

| Tugas | Perintah |
|-------|----------|
| Umpan balik lokal cepat | `verum test --interp` |
| Hanya satu pengujian | `verum test --interp --filter foo` |
| Putar ulang satu kegagalan properti | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Prapenggabungan | `verum test --aot` |
| Daftar pengujian yang ditemukan | `verum test --list` |
| Jalankan hanya yang diabaikan | `verum test --ignored` |
| Semua termasuk yang diabaikan | `verum test --include-ignored` |
| CI: JUnit | `verum test --aot --format junit > results.xml` |
| CI: SARIF | `verum test --aot --format sarif > results.sarif` |
| Cakupan (coverage) | `verum test --aot --coverage` |
| Simpan garis dasar tolok ukur | `verum bench --aot --save-baseline main` |
| Bandingkan vs garis dasar | `verum bench --aot --baseline main` |

## Langkah selanjutnya {#what-next}

- **[Perkakas → Pengujian](/id/docs/tooling/testing)** — referensi lengkap.
- **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)** — pembahasan mendalam generator/shrinker.
- **[Panduan → Praktik terbaik pengujian](/id/docs/guides/testing-best-practices)** — konvensi desain, antipola.
- **[Referensi → Perintah CLI](/id/docs/reference/cli-commands#verum-test)** — setiap flag.
- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry#testing)** — setiap atribut.
