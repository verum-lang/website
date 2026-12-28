---
title: "Menambahkan @verify(formal) ke fungsi yang sudah ada"
description: Naikkan sebuah fungsi biasa secara bertahap melalui tangga verifikasi.
locale: "id"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "83a7342bb064095a"
slug: "/id/docs/cookbook/adding-verification"
---

# Menambahkan `@verify(formal)` {#adding-verify-formal}

Kode yang sudah ada telah mendapatkan `@verify(static)` — aliran data + CBGR (referensi generasional berbasis kapabilitas) +
tipe penyempurnaan dasar. Berikut cara menaikkan satu fungsi ke tahap SMT.

## Mulai cepat {#quick-start}

Naikkan fungsi pembantu `clamp` ke `@verify(formal)` dengan penyempurnaan parameter
(`hi: Int { self >= lo }`) dan klausa pascakondisi (`where ensures ...`):

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}

fn main() {
    assert_eq(clamp(0, 100, -5), 0);
    assert_eq(clamp(0, 100, 42), 42);
    assert_eq(clamp(0, 100, 250), 100);
    print(f"verify ok: {clamp(0, 100, 42)}");
}
```

## Tingkat verifikasi dan klausa perulangan {#verification-levels-summary}

| Anotasi / klausa | Yang diperiksa | Biaya tipikal | Kapan menggunakannya |
|---|---|---|---|
| `@verify(runtime)` | Hanya memancarkan asersi runtime (tanpa panggilan SMT) | 0 ms kompilasi | Pembuatan prototipe awal dan batas dinamis |
| `@verify(static)` | Pemeriksaan aliran data, CBGR, dan tipe struktural | &lt; 1 ms | Fungsi sehari-hari (jalur cepat bawaan) |
| `@verify(fast)` | SMT yang dirutekan berdasarkan kapabilitas dengan batas waktu singkat (unknown tidak memblokir) | ~1–10 ms | Penyuntingan iteratif cepat dengan umpan balik |
| `@verify(formal)` | Pembuktian SMT penuh untuk `requires`, `ensures`, dan tipe penyempurnaan | ~5–100 ms | Invarian produksi dan logika bisnis |
| `@verify(thorough)` / `reliable` / `certified` | Lomba portofolio, kesepakatan lintas-pemecah, dan sertifikat yang diperiksa kernel | 50 ms – beberapa detik | Pengurai kritis-keamanan, kriptografi, dan alokator |
| `invariant <pred>` / `decreases <expr>` | Invarian induktif perulangan + ukuran terminasi ketat | Dibuktikan bersama `@verify(formal)`+ | Setiap perulangan di dalam fungsi yang diverifikasi secara formal |

### Titik awal {#starting-point}

```verum
fn clamp(lo: Int, hi: Int, x: Int) -> Int {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Langkah 1 — nyatakan invarian lintas parameter {#step-1-state-the-cross-parameter-invariant}

`hi >= lo` diperlukan agar `clamp` masuk akal. Nyatakan dalam tipe:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { ... }
```

Pemanggil yang tidak dapat membuktikan `hi >= lo` kini akan mendapat galat kompilasi.

### Langkah 2 — tambahkan pascakondisi {#step-2-add-postcondition}

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

### Langkah 3 — aktifkan SMT {#step-3-turn-on-smt}

```verum
@verify(formal)
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int
    where ensures result >= lo,
          ensures result <= hi,
          ensures result == x || result == lo || result == hi
{
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

Bangun dan verifikasi:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ clamp: Proved in 6.000ms

Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

Selesai — perute kapabilitas meneruskannya ke lapisan SMT dan pascakondisi
terbukti pada setiap cabang.

### Menaikkan level perulangan — tambahkan invarian {#graduating-a-loop-add-invariants}

```verum
@verify(formal)
fn sum_to(n: Int { self >= 0 }) -> Int
    where ensures result == n * (n + 1) / 2
{
    let mut sum = 0;
    let mut i = 0;
    while i < n
        invariant 0 <= i && i <= n
        invariant sum == i * (i + 1) / 2
        decreases n - i
    {
        i += 1;
        sum += i;
    }
    sum
}
```

Tiga unsur utama:

- **`invariant`** berlaku saat memasuki perulangan dan setelah setiap iterasi.
- **`decreases`** berkurang secara ketat di setiap iterasi — membuktikan terminasi.
- Invarian + kondisi keluar perulangan `!(i < n)` mengimplikasikan pascakondisi.

### Menaikkan level ke verifikasi menyeluruh dan lintas-pemecah {#graduating-to-thorough-and-cross-solver-verification}

Untuk 1% kode Anda yang paling kritis, naiklah melampaui `@verify(formal)`:

```verum
@verify(thorough)
fn invariant_heavy_function(...) -> ... { ... }

@verify(reliable)
fn critical_security_function(...) -> ... { ... }
```

- **`@verify(thorough)`** memasangkan verifikasi SMT penuh dengan pemeriksaan
  invarian perulangan dan tipe yang lebih mendalam.
- **`@verify(reliable)`** memeriksa kewajiban di beberapa adaptor pemecah
  dan mewajibkan semuanya sepakat; ketidaksepakatan menggagalkan verifikasi
  disertai diagnostik.

### Saat SMT gagal {#when-smt-fails}

Mode kegagalan umum dan solusinya:

**"Timeout after 10000ms (limit 10000ms)"** (batas waktu bawaan adalah `10_000` ms): kuantor tak terbatas, nonlinearitas yang berat,
atau predikat yang tidak dapat diuraikan oleh solver.

- Tambahkan asersi perantara: `assert(helper_lemma());` — memecah
  pembuktian.
- Pindahkan predikat yang kompleks ke dalam fungsi terefleksi bernama yang
  dapat digunakan kembali oleh solver.
- Tingkatkan ke `@verify(thorough)` (verifikasi formal + pemeriksaan invarian
  penuh) atau `@verify(reliable)` (kesepakatan lintas-pemecah), atau berikan
  petunjuk `lemma` eksplisit serta pembuktian taktik melalui `@verify(proof)`.
- Batasi kuantor: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: solver menemukan masukan yang melanggar
kontrak.

- Baca contoh penyangkal dengan cermat — terkadang kontraknya yang
  keliru, bukan kodenya.
- Atau kodenya salah untuk kasus yang belum Anda pertimbangkan.

**"Cannot prove termination"**: `decreases` tidak ada atau keliru.

- Setiap ukuran yang berdasar baik (well-founded) dapat dipakai: `n - i`, `xs.len()`, atau ukuran
  leksikografis yang dipisahkan koma (`decreases xs.len(), ys.len()`).
- Untuk rekursi yang tidak biasa, berikan `decreases measure_fn(&inputs)`.

### Kiat alur kerja {#workflow-tip}

Mulai dengan ketat, longgarkan jika perlu:

```
@verify(runtime)      →   prototipe; asersi runtime saja
@verify(static)       →   bawaan; analisis aliran data konservatif
@verify(fast)         →   SMT terbatas
@verify(formal)       →   portofolio SMT penuh
@verify(proof)        →   pembuktian taktik pengguna
@verify(thorough)     →   formal + invarian penuh
@verify(reliable)     →   kesepakatan lintas-pemecah
@verify(certified)    →   sertifikat pembuktian diperiksa ulang oleh kernel
```

Dan terus pindahkan item ke bawah daftar seiring matangnya kode.

### Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)**
- **[Perutean SMT](/id/docs/verification/smt-routing)** — cara adaptor solver dipilih.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — panduan lengkap dengan invarian perulangan.
