---
title: "Menambahkan `@verify(formal)` ke fungsi yang sudah ada"
description: Naikkan sebuah fungsi biasa secara bertahap melalui tangga verifikasi.
locale: "id"
canonicalId: "cookbook/adding-verification"
canonicalSha256: "642fb694b3cd98a3"
slug: "/id/docs/cookbook/adding-verification"
---

# Menambahkan `@verify(formal)` {#adding-verify-formal}

Kode yang sudah ada telah mendapatkan `@verify(static)` — aliran data + CBGR (referensi generasional berbasis kapabilitas) +
tipe penyempurnaan dasar. Berikut cara menaikkan satu fungsi ke tahap SMT.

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

Bangun proyek:

```
[verify] clamp   ✓ (formal, 6 ms)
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

### Menaikkan level ke portofolio {#graduating-to-portfolio}

Untuk 1% kode Anda yang paling kritis:

```verum
@verify(thorough)
fn critical_security_function(...) -> ... { ... }
```

Menjalankan beberapa adaptor solver secara paralel dan memastikan semuanya sepakat. Sekitar 2× biaya kompilasi
pada satu fungsi tersebut. Ketidaksepakatan → kegagalan CI dengan diagnostik
terperinci.

### Saat SMT gagal {#when-smt-fails}

Mode kegagalan umum dan solusinya:

**"Timed out after 5000 ms"**: kuantor tak terbatas, nonlinearitas yang berat,
atau predikat yang tidak dapat diuraikan oleh solver.

- Tambahkan asersi perantara: `assert(helper_lemma());` — memecah
  pembuktian.
- Pindahkan predikat yang kompleks ke dalam fungsi terefleksi bernama yang
  dapat digunakan kembali oleh solver.
- Tingkatkan ke `@verify(thorough)` — memperlombakan adaptor solver yang tersedia
  dan pencarian bukti berbasis taktik secara paralel; adaptor yang berbeda menangani
  aritmetika nonlinear dan string dengan kekuatan yang berbeda, sehingga perlombaan ini
  sering kali membuka jalan bagi tujuan yang sulit.
- Batasi kuantor: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`.

**"Counter-example: …"**: solver menemukan masukan yang melanggar
kontrak.

- Baca contoh penyangkal dengan cermat — terkadang kontraknya yang
  keliru, bukan kodenya.
- Atau kodenya salah untuk kasus yang belum Anda pertimbangkan.

**"Cannot prove termination"**: `decreases` tidak ada atau keliru.

- Setiap ukuran yang berdasar baik (well-founded) dapat dipakai: `n - i`, `xs.len()`, urutan pasangan
  `(xs.len(), ys.len())` secara leksikografis.
- Untuk rekursi yang tidak biasa, berikan `decreases measure_fn(&inputs)`.

### Kiat alur kerja {#workflow-tip}

Mulai dengan ketat, longgarkan jika perlu:

```
@verify(runtime)      →   prototipe; hanya asersi
@verify(static)       →   bawaan; gratis
@verify(formal)       →   anotasi invarian; lapisan SMT membuktikan
@verify(thorough)     →   kritis-keselamatan; beberapa adaptor
@verify(certified)    →   kelas kernel; suku pembuktian diwajibkan
```

Dan terus pindahkan item ke bawah daftar seiring matangnya kode.

### Lihat juga {#see-also}

- **[Verifikasi bertahap](/id/docs/verification/gradual-verification)**
- **[Perutean SMT](/id/docs/verification/smt-routing)** — cara adaptor solver dipilih.
- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)**
  — panduan lengkap dengan invarian perulangan.
