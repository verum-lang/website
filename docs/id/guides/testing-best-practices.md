---
sidebar_position: 7
title: Praktik terbaik pengujian
description: "Dokumentasi Verum: Praktik terbaik pengujian."
locale: "id"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/id/docs/guides/testing-best-practices"
---

# Praktik terbaik pengujian {#testing-best-practices}

Panduan komprehensif untuk menulis rangkaian pengujian yang mudah dipelihara,
cepat, dan *tepercaya* di Verum. Setiap rekomendasi di sini sesuai dengan
runner pengujian — semua atribut, asersi, dan flag CLI yang ditampilkan dalam
contoh didukung oleh `verum test` dan `verum bench`.

:::tip{title="Berdasarkan runner pengujian verum"}
Semua pemanggilan asersi, atribut, dan flag CLI yang ditampilkan di bawah ini
berkorespondensi dengan implementasi runner di `test.rs`, `property.rs`, dan
`bench.rs` bersama `core/base/panic.vr`. Mock berbasis konteks menggunakan
ikatan `provide` standar dengan implementasi tiruan (fake) yang didefinisikan
oleh pengguna.
:::

Untuk antarmuka yang berhadapan dengan pengguna (perintah, format keluaran,
basis data regresi), lihat **[Perkakas → Pengujian](/id/docs/tooling/testing)**
dan **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)**.
Halaman ini membahas *cara menggunakannya dengan baik*.

## Mulai cepat {#quick-start}

Jaga pemeriksaan unit tetap deterministik dan berbasis tabel menggunakan fungsi
bawaan Verum `assert_eq` dan `assert_ne`:

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## Ringkasan singkat {#tl-dr}

1. Gunakan `@property` secara bawaan dibandingkan `@test` kapan pun fungsi
   menerima input bertipe — generator berbasis tipe penyempurnaan memberikan
   cakupan secara gratis.
2. Satu asersi per jalur pengujian; biarkan pelaporan per-pengujian dari
   harness memberi tahu Anda jalur mana yang gagal.
3. Tandai pengujian yang lambat dengan `@ignore("…")` alih-alih
   mengomentarinya — `--include-ignored` membuatnya tetap dapat dijalankan.
4. Gunakan `@test_case` untuk pengujian berbasis tabel; hindari perulangan `for`
   di dalam satu pengujian — akhiran `[N]` memberikan alamat kegagalan yang
   presisi.
5. Gunakan `assert_approx_eq` untuk perbandingan float. Selalu.
6. Komit `target/test/pbt-regressions.json` — berkas ini membuat kegagalan
   intermiten menjadi permanen dan CI melindungi Anda dari setiap kasus yang
   sama lagi.
7. Tingkat bawaan adalah AOT karena alasan yang jelas; `--interp` untuk
   iterasi loop dalam yang cepat, `--aot` untuk build yang akan dijalankan
   pengguna.
8. Utamakan `--format junit` di CI; `pretty`/`terse` untuk manusia. JSON
   digunakan ketika Anda menginginkan dasbor khusus.

## Penamaan, tata letak, cakupan {#naming-layout-scope}

### Lokasi penyimpanan berkas {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # kode produksi
├── tests/
│   ├── arith.vr         # satu berkas .vr per area yang kohesif
│   ├── parser.vr
│   └── fixtures/        # berkas acuan (golden files), snapshot, fixture JSON
└── verum.toml
```

`verum test` menelusuri `tests/*.vr` secara rekursif. Setiap berkas diurai
dan dikompilasi secara independen. Nama dasar berkas menjadi label modul dalam
keluaran pengujian: `tests/arith.vr` → `arith::test_name`.

### Menamai pengujian {#naming-tests}

Pilih nama yang terbaca seperti pernyataan *tentang sistem*, bukan perintah
*kepada runner pengujian*:

```verum
// baik — terbaca sebagai klaim
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// hindari — mengulang hal yang sudah jelas
@test fn test_list() { … }
@test fn check_thing() { … }
```

Kelompokkan klaim yang terkait dalam satu berkas. Satu nama pengujian yang
tersembunyi di tengah lautan pengujian yang tidak berkaitan akan sulit
ditemukan nanti.

### Satu fokus per berkas {#one-concern-per-file}

Jika `tests/parser.vr` berkembang melewati ~20 pengujian yang mencakup beberapa
fokus terpisah (mis. lexer + parser + diffing AST), pecahlah berkas tersebut.
Runner mengkompilasi dengan granularitas per berkas; berkas yang lebih kecil
mempercepat iterasi saat penyuntingan.

## Asersi — memilih yang tepat {#assertions-pick-the-right-one}

| Situasi | Asersi |
|---------|--------|
| Predikat boolean | `assert(cond, "msg")` |
| Kesamaan pada tipe `Eq` | `assert_eq(left, right)` |
| Ketidaksamaan | `assert_ne(a, b)` |
| Perbandingan float | `assert_approx_eq(a, b, tol)` |
| Pemeriksaan rentang | `assert_between(v, lo, hi)` |
| Daftar dalam urutan menaik | `assert_is_sorted(&xs)` |
| Keanggotaan | `assert_contains(&xs, &needle)` |
| Mengharapkan panic | `catch_unwind(\|\| risky())` (dari `core.base.panic`) |
| Keberhasilan Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Kegagalan Optional/Result | `assert_none`, `assert_err` |

Literal string ketiga pada `assert_eq` atau `assert_ne` memberikan pesan
kegagalan yang spesifik untuk pengujian tersebut.

### Perbandingan float — satu bug yang tidak boleh ditulis {#float-comparison-the-one-bug-to-never-write}

```verum
// Salah. 0.1 + 0.2 != 0.3 pada IEEE 754. Pengujian ini gagal pada CPU nyata.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Benar.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

Toleransi bawaan adalah `1e-9`; perketat atau longgarkan per pengujian
berdasarkan galat yang diharapkan dari operasi tersebut.

### Pesan kustom — jelaskan apa yang salah, bukan apa yang gagal {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// derau — makro asersi sudah memberi tahu bahwa X != Y
assert_eq(a, b, "values not equal");

// sinyal — sekarang saya tahu mengapa hal itu bisa terjadi
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs `@property` — pohon keputusan {#test-vs-property-a-decision-tree}

```
Apakah fungsi menerima parameter bertipe yang dipetakan ke generator PBT
(Bool, Int, Int dengan penyempurnaan, Float, Text, Maybe, Result, List, Ordering, tupel)?
├── Ya
│   ├── Apakah propertinya "untuk SEMUA input dalam domain X, P berlaku"?  →  @property
│   ├── Hanya beberapa kasus spesifik?                                     →  @test_case (parameterisasi)
│   └── Satu kasus tunggal yang dipilih manual?                            →  @test
└── Tidak (mengubah state, terikat I/O, asinkron, tipe kustom tidak didukung PBT)
    └── @test
```

**Contoh:**

```verum
// klaim tentang semua bilangan bulat — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// kasus sudut yang dipilih manual — @test_case menerima literal skalar (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 membungkus ke Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// mengubah state, tanpa parameter — @test biasa
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Pengujian properti — merancang untuk penyusutan {#property-tests-designing-for-shrinking}

Harness menyusutkan setiap contoh penyangkal hingga ukuran minimum. Untuk
mendapatkan penyusutan yang berguna, tulis properti sedemikian rupa sehingga
**input yang lebih kecil dan gagal tetap valid**:

```verum
// Baik — setiap Int adalah input yang valid, menyusut dengan bebas.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Buruk — properti hanya berjalan untuk list tidak kosong; penyusut tidak dapat
// menyusutkan xs menjadi [] karena return awal, sehingga kegagalan berhenti pada
// panjang apa pun yang kebetulan dihasilkan RNG, bukan kasus gagal minimal.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Baik — bangun list tak kosong dari elemen kepala dan ekor terpisah
// sehingga setiap input yang dihasilkan valid dan `tail` menyusut bebas menjadi [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

Jika ragu, jalankan `verum test --filter your_prop` dua kali dan periksa seed
di dalam basis data regresi. Jika kegagalan berulang menyusut ke nilai minimal
yang sama, properti Anda sudah terstruktur dengan baik.

### Memilih `runs` dan `seed` {#picking-runs-and-seed}

```verum
// Bawaan — menjalankan `[test].proptest_cases` (bawaan 256).
@property fn fast(x: Int) { … }
```

Konfigurasikan jumlah kasus dan seed pemutaran ulang deterministik di `verum.toml`
(`[test].proptest_cases` dan `[test].property_seed = "0x..."`) atau melalui
pengesampingan CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Argumen bernama per pengujian seperti `@property(runs = ...)` atau
`@property(seed = ...)` saat ini tidak diurai oleh penangan argumen atribut
dan diabaikan pada waktu jalan.)

## `@test_case` — pengujian berbasis tabel yang tepat {#testcase-table-driven-tests-done-right}

Setiap pemanggilan `@test_case` menghasilkan satu pengujian `name[N]`. Runner
melaporkan masing-masing secara independen — kegagalan menunjuk tepat ke
baris yang bermasalah.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — hitung karakter, bukan byte
@test_case("a\u{0301}", 2)      // tersusun: a + aksen penggabung
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Keluaran:

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← baris karakter tersusun
```

**Anti-pola: perulangan `for` di dalam satu pengujian:**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Kegagalan pertama menghentikan perulangan; Anda tidak mengetahui hasil baris
berikutnya sampai baris pertama diperbaiki. Dengan `@test_case`, setiap baris
berjalan independen dan Anda melihat seluruh permukaan kegagalan sekaligus.

## Mengabaikan pengujian — tinggalkan jejak keterangan {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Jalankan semua pengujian termasuk yang diabaikan:
```bash
verum test --include-ignored
```

Jalankan *hanya* yang diabaikan (mis. saat memilah tumpukan pengujian yang
tidak stabil):
```bash
verum test --ignored
```

Argumen `reason` bersifat opsional; selalu sediakan alasan agar pengujian yang
dilewati tetap mendokumentasikan dirinya sendiri.

## Pemfilteran, pencocokan persis, dan opsi keluar `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# pencocokan substring — cepat namun kurang spesifik
verum test --filter parser

# pencocokan persis — ketika filter terlalu luas
verum test --filter "parser::handles_empty_input" --exact

# filter negatif — mengecualikan sesuatu yang terlalu sering cocok dengan
# substring. Dapat diulang.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Logika pemfilteran:
1. `--filter` mempertahankan setiap nama yang mengandung string tersebut (atau
   cocok persis dengan `--exact`).
2. `--skip <PAT>` menghapus setiap nama tersisa yang mengandung `PAT`.
3. `--ignored` / `--include-ignored` menyaring lebih lanjut himpunan aktif.

## Pemilihan tingkat — kapan menggunakan yang mana {#tier-choice-when-to-use-which}

`verum test --interp` (Tingkat 0):

| Gunakan untuk | Jangan gunakan untuk |
|---------------|----------------------|
| Iterasi loop dalam selama pengembangan | Pengujian integrasi yang menjalankan subproses |
| Mereproduksi kegagalan `@property` dengan diagnostik lengkap | Instrumentasi cakupan (`--coverage` menargetkan build AOT) |
| Pengujian yang banyak memanggil primitif FFI | Pemeriksaan kewarasan akhir sebelum penggabungan |

`verum test --aot` (Tingkat 1, bawaan):

| Gunakan untuk | Jangan gunakan untuk |
|---------------|----------------------|
| Gerbang CI dan validasi SDK mandiri | Umpan balik lokal cepat (pemanasan LLVM cukup terasa) |
| Validasi native setara rilis | Reproduksi satu pengujian saat debugging |
| Asersi performa dunia nyata | Suntingan loop dalam interaktif |

Ketika AOT dan interpreter tidak sepakat, ketidaksepakatan itu *adalah
bug-nya*. Laporkan masalah tersebut.

## Paralelisme pengujian {#test-parallelism}

Di `verum.toml`:

```toml
[test]
parallel     = true        # bawaan: true (atur false untuk eksekusi serial)
timeout_secs = 60          # bawaan: 60; 0 = tanpa batas waktu per pengujian
```

Pengesampingan CLI untuk jumlah thread saat `parallel = true` (secara bawaan,
`--aot` menggunakan 2 worker untuk membatasi memori LLVM bersamaan sementara
`--interp` menggunakan jumlah CPU host):

```bash
verum test --test-threads 4    # batasi hingga 4 worker
verum test --test-threads 1    # jalankan serial meskipun [test].parallel aktif
```

Eksekusi paralel diaktifkan secara bawaan (`parallel = true`), sehingga
pengujian tidak boleh berbagi state global yang dapat diubah (*mutable*). Jika
sebuah rangkaian pengujian bergantung pada state eksternal bersama, atur
`parallel = false` di `verum.toml` (atau teruskan `--test-threads 1`) dan
dokumentasikan alasannya agar konkurensi dapat langsung disingkirkan saat triase.

### Pengujian asinkron {#async-tests}

Perhatikan bahwa pembungkus harness yang dihasilkan `verum test` memanggil setiap
fungsi `@test` secara sinkron (`public fn {runner}() -> Int { {name}(); 0 }`),
jadi jalankan logika asinkron secara eksplisit melalui pembungkus pengujian sinkron
atau eksekutor runtime lokal alih-alih mengharapkan `@test` melakukan polling pada
`async fn` biasa secara otomatis, serta tegaskan nilai `Result` secara eksplisit
(`@test` yang mengembalikan `()` tidak dapat merambatkan galat dengan `?`):

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Membutuhkan jam tiruan (fake clock) atau konteks khusus pengujian? Lihat
**[Buku Resep → Pola ketahanan](/id/docs/cookbook/resilience)** untuk pola
pengujian jam tiruan.

## Integrasi CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Untuk Code Scanning / SARIF:

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### CI klasik / mendukung TAP (Jenkins, BuildKite, dll.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Dasbor kustom (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Skema JSON stabil dan mengikuti `verum-pbt-regressions/v1` untuk basis data
regresi serta skema hasil tolok ukur yang serupa. Bandingkan antar-eksekusi
di CI untuk menandai regresi sebelum masuk ke cabang utama.

## Cakupan kode {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` menginstrumentasi biner pengujian AOT dengan larik penghitung
entri per-fungsi dan melaporkan berapa banyak fungsi yang diinstrumentasi.
Pengeksporan penghitung tersebut ke format profil eksternal (seperti
`.profraw` / `llvm-cov`) belum diimplementasikan; lihat **[Perkakas → Pengujian
(Cakupan)](/id/docs/tooling/testing#coverage)** untuk cakupan yang tepat.

### Apa yang harus dilacak {#what-to-track}

Saat mengevaluasi ketuntasan pengujian, prioritaskan **cakupan cabang (branch coverage)** di atas cakupan baris mentah: satu lengan `match` dengan satu
pernyataan dapat tercakup oleh satu input sementara masih menyembunyikan
cabang yang belum teruji. Untuk proyek yang sadar verifikasi, gabungkan
pengujian cabang dengan kontrak penyempurnaan dan generator `@property`.

## Tolok ukur — kapan, apa, bagaimana {#benchmarking-when-what-how}

### Kapan menulis `@bench` {#when-to-write-a-bench}

- Fungsi tersebut merupakan titik panas (hot spot) — muncul di flame graph
  `--profile` atau menyumbang persentase terukur dari tolok ukur yang Anda
  pedulikan.
- Fungsi tersebut memiliki alternatif yang diketahui lambat dan ingin Anda
  buktikan keunggulannya (mis. "penggabungan string 5× lebih lambat daripada
  Builder").
- Anda menjaga dari regresi pada jalur panas tertentu dengan pemeriksaan
  garis dasar CI.

### Kapan TIDAK menulis `@bench` {#when-not-to-write-a-bench}

- Fungsi tersebut bukan titik panas. Upaya tolok ukur = derau.
- Variansnya cukup tinggi sehingga ±CI95 utama lebih lebar daripada regresi
  yang ingin Anda deteksi. Kurangi varians terlebih dahulu.
- Fungsi tersebut melakukan I/O atau syscall — hal itu akan menenggelamkan
  apa pun yang kita ukur di badan fungsi. Gunakan tolok ukur mikro untuk
  komputasi murni.

### Konvensi {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // amortisasi overhead per iterasi

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Pilih `ITERS` agar satu pemanggilan `@bench` berjalan dalam ~1-10 md. Terlalu
singkat maka derau pewaktu mendominasi; terlalu lama maka Anda tidak dapat
mengiterasi siklus sunting-ukur dengan cepat.

Untuk tolok ukur mode interpreter (`--interp`), harness menonaktifkan batas
100 juta instruksi VBC — lihat **[Perkakas → Pengujian
properti](/id/docs/tooling/property-testing#gotchas)**.

### Garis dasar {#baselines}

```bash
# Komit garis dasar yang dapat dibandingkan oleh semua orang
verum bench --aot --save-baseline main

# Setelah perubahan Anda, bandingkan dengan garis dasar yang tersimpan (diff yang
# mudah dibaca manusia; perhatikan bahwa `--format json` menekan keluaran perbandingan
# garis dasar dan `BenchResult` tidak menyertakan field `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Uji signifikansi: regresi hanya ditandai ketika (a) median bergeser lebih
dari ambang derau DAN (b) CI 95 % dari hasil saat ini dan garis dasar tidak
saling tumpang tindih. Kedua kondisi harus terpenuhi.

## Alur kerja basis data regresi {#regression-db-workflow}

Komit `target/test/pbt-regressions.json` (berkasnya kecil dan berupa JSON
yang stabil). Eksekusi CI pada klona baru akan menjalankan ulang setiap seed
kegagalan historis **terlebih dahulu** sebelum mengundi seed baru — rangkaian
pengujian Anda *mengingat* bug-bug masa lalu.

Ketika seed pada basis data regresi lulus (karena bug telah diperbaiki),
entri tersebut dipangkas secara otomatis. Perbaikan bug = satu baris lebih
sedikit di basis data, tanpa pemeliharaan manual.

Jika basis data menjadi terlalu besar setelah refaktor:
```bash
rm target/test/pbt-regressions.json   # hapus bersih; buat ulang dari kegagalan berikutnya
```

## Mock dan fake {#mocks-and-fakes}

Sistem konteks Verum menangani injeksi dependensi secara langsung.
Definisikan implementasi tiruan (fake) dari sebuah konteks dan ikatkan selama
durasi pengujian dengan `provide`:

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// produksi
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// pengujian
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Blok `provide Database = fake { ... }` yang bercakupan mengikat konteks
tiruan untuk badannya dan memulihkan penyedia luar saat keluar. Gunakan
pola ini untuk pengujian deterministik yang melatih `using [Logger]`,
`using [Clock]`, `using [Random]`, dan konteks serupa.

## Anti-pola umum {#common-anti-patterns}

### Pengujian = kode produksi yang ditaburi `assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// BURUK — keterikatan: penulisan ulang kode produksi secara paralel ini
// tidak akan menangkap kelas bug yang sama yang dimiliki produksi.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Pengujian harus *independen* dari kode produksi. Uji terhadap sebuah
**model** — referensi yang lambat namun jelas kebenarannya, hasil yang
dihitung manual, atau invarian matematis. Jika Anda mendapati diri sendiri
mengimplementasikan logika produksi di dalam pengujian, Anda tidak sedang
menguji.

### Menggunakan `sleep` dalam pengujian {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

`sleep` adalah kondisi balapan (race condition) tersembunyi yang bergantung
pada apa pun yang sedang dikerjakan mesin Anda. Dorong sistem ke state yang
diketahui (primitif sinkronisasi, loop polling dengan batas waktu, atau jam
tiruan) lalu periksa state tersebut.

### Menonaktifkan pengujian tidak stabil dengan menghapusnya {#disabling-a-flaky-test-by-deletion}

Pengujian tersebut adalah alarm dini. Jangan mematikannya.
`@ignore("requires external platform fixture")` menjaga kegagalan
tetap terlihat di `--list` dan pada eksekusi `--include-ignored` tanpa
merusak CI. Kemudian *perbaiki bug-nya.*

### Menyembunyikan logika di dalam fungsi pembantu pengujian {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 baris penyiapan */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Fungsi pembantu boleh saja; fungsi pembantu yang menyembunyikan logika
percabangan dari badan pengujian tidak boleh. Jika `make_request` memiliki
pohon keputusannya sendiri, pengujian di atas menguji fungsi pembantunya,
bukan sistem Anda.

## Tips performa untuk rangkaian pengujian itu sendiri {#performance-tips-for-the-test-suite-itself}

- **Kompilasi setiap berkas pengujian sekali.** Runner melakukan ini secara
  otomatis; jangan `mount` pohon transitif yang besar hanya untuk memanggil
  satu fungsi pembantu.
- **Asersi khusus `--release`** semestinya berada di `@cfg(debug_assertions)`,
  bukan di dalam pengujian. Jaga agar pengujian tetap cepat saat pengembangan.
- **Data fixture berukuran besar** disimpan di `tests/fixtures/`, dimuat
  dengan `fs.read_to_string`. Jangan menempelkan literal JSON sepanjang 10
  ribu baris ke dalam berkas pengujian — parser harus menanggung biayanya
  setiap kali kompilasi ulang.
- **Kelompokkan pengujian terkait** sehingga berkas memiliki sedikit impor.
  20 pengujian yang berbagi satu modul terpasang dikompilasi lebih cepat
  daripada 20 berkas yang masing-masing memasang salinannya sendiri.
- **Sesuaikan ukuran `[test].proptest_cases`.** Bawaan 256 kasus
  sudah cepat untuk loop pengembangan; tingkatkan untuk CI malam hari melalui
  `-Z test.proptest_cases=10000`.

## Lihat juga {#see-also}

- **[Perkakas → Pengujian](/id/docs/tooling/testing)** — referensi tingkat flag.
- **[Perkakas → Pengujian properti](/id/docs/tooling/property-testing)** — pembahasan mendalam PBT.
- **[Referensi → Perintah CLI](/id/docs/reference/cli-commands#verum-test)** — setiap flag.
- **[Referensi → Registri atribut](/id/docs/reference/attribute-registry#testing)** — setiap atribut.
- **[Referensi → verum.toml](/id/docs/reference/verum-toml)** — skema `[test]`.
- **[Bermigrasi dari Rust → pengujian](/id/docs/migrating/from-rust#testing)** — contekan `cargo test` ↔ `verum test`.
