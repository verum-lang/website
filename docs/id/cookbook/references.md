---
title: "Kapan menggunakan &checked T vs &T vs &unsafe T"
description: Tiga tingkat referensi, satu keputusan.
locale: "id"
canonicalId: "cookbook/references"
canonicalSha256: "2f0e16130080d67c"
slug: "/id/docs/cookbook/references"
---

# Tingkat referensi — diagram alur keputusan {#reference-tiers-a-decision-flowchart}

**Secara berurutan, tanyakan pada diri Anda:**

### 1. Apakah saya peduli dengan 1,2–1,7 ns per deref? {#1-do-i-care-about-the-1-2-1-7-ns-per-deref}

- **Tidak** → gunakan `&T`. Bawaan untuk 90%+ kode.
- **Ya** → lanjutkan.

### 2. Dapatkah kompilator membuktikan bahwa referensi tidak pernah hidup lebih lama dari targetnya? {#2-can-the-compiler-prove-the-reference-never-outlives-its-target}

- **Ya, secara otomatis** — analisis pelolosan (escape analysis) mempromosikan
  `&T` menjadi `&checked T`. Biaya: 0 ns. Anda tidak perlu melakukan apa pun.
- **Ya, tetapi saya ingin menjaminnya** — minta `&checked T` secara eksplisit.
  Jika analisis pelolosan tidak dapat membuktikan ketiadaan pelolosan,
  kompilator menolak promosi alih-alih diam-diam jatuh kembali ke pemeriksaan
  runtime.
- **Tidak, dan saya bersedia membuktikannya sendiri** → `&unsafe T`.

### 3. Jika tidak {#3-otherwise}

`&T`. Pada **1,2–1,7 ns** (jauh di bawah target 15 ns), pemeriksaan tersebut
tak terasa di hampir seluruh kode.

## Mulai cepat {#quick-start}

Gunakan referensi bawaan `&T` untuk API biasa dan `&checked T` eksplisit saat
Anda menginginkan verifikasi pelolosan waktu kompilasi tanpa overhead:

```verum
type Rect2D is { width: Float, height: Float };

fn area(r: &Rect2D) -> Float {
    r.width * r.height
}

fn dot3(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn main() {
    let rect = Rect2D { width: 4.0, height: 5.0 };
    assert_eq(area(&rect), 20.0);

    let u = [1.0, 2.0, 3.0];
    let v = [4.0, 5.0, 6.0];
    assert_eq(dot3(&checked u, &checked v), 32.0);
    print(f"references ok: area={area(&rect)}");
}
```

## Perbandingan tiga tingkat {#three-tier-comparison}

| Tingkat | Sintaks | Biaya per deref | Otoritas keselamatan | Pemicu / kasus penggunaan umum |
|---|---|---|---|---|
| **Tingkat 0** | `&T` / `&mut T` | ~1,2–1,7 ns (target &lt; 15 ns) | Pemeriksaan generasi + epoch CBGR runtime | Bawaan untuk 90%+ kode; referensi yang disimpan di koleksi, dikembalikan, atau melintasi batas buram |
| **Tingkat 1** | `&checked T` / `&checked mut T` | 0 ns | Analisis pelolosan waktu kompilasi | Perulangan dalam yang panas dan kernel numerik saat Anda menginginkan galat kompilasi jika peminjaman lolos secara tidak sengaja |
| **Tingkat 2** | `&unsafe T` / `&unsafe mut T` | 0 ns | Bukti `// SAFETY:` yang didokumentasikan pemanggil | Batas FFI, alokator kustom di `core.mem`, dan struktur data bebas-kunci yang terverifikasi |

---

## Kasus bawaan {#default-case}

```verum
fn area(r: &Rectangle) -> Float {
    r.width * r.height                // deref yang diperiksa CBGR
}
```

95% dari waktu, inilah yang Anda inginkan. Analisis pelolosan biasanya
menghilangkan pemeriksaan tersebut selama kompilasi AOT.

---

## `&checked T` eksplisit {#explicit-checked-t}

```verum
fn dot_product(a: &checked [Float; 3], b: &checked [Float; 3]) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
```

Gunakan `&checked T` ketika:

- Fungsi berada pada jalur kritis performa (profil mengonfirmasinya).
- Anda ingin kompilator menolak kode yang memerlukan pemeriksaan runtime.
- Pemanggil secara alami memegang referensi selama pemanggilan berlangsung
  (lokal di stack, tanpa penyimpanan di antara pemanggilan).

Ketika analisis pelolosan tidak dapat memastikan bahwa referensi `&checked T`
tetap berada di dalam masa hidup targetnya — misalnya, jika disimpan ke bidang
mutabel, lolos dari cakupan, atau melintasi batas buram — kompilator menolak
promosi. Pertahankan `&T` untuk lokasi tersebut, restrukturisasi kode agar
peminjaman tidak lolos, atau gunakan `&unsafe T` dengan argumen keselamatan
eksplisit. Lihat [perkakas → LSP](/id/docs/tooling/lsp#diagnostics) untuk
bagaimana diagnostik kompilator disajikan.

---

## `&unsafe T` {#unsafe-t}

```verum
unsafe fn memcpy_like(dst: &unsafe mut [Byte], src: &unsafe [Byte]) {
    // SAFETY: pemanggil menjamin dst.len() >= src.len() dan kedua
    // wilayah memori tidak tumpang tindih.
    for i in 0..src.len() {
        unsafe { dst[i] = src[i]; }
    }
}
```

Gunakan `&unsafe T` ketika:

- Menulis pembungkus FFI — pointer berasal dari kode C.
- Mengimplementasikan primitif di `core.mem`.
- Anda membutuhkan biaya nol DAN kompilator tidak dapat membuktikan
  keselamatan DAN Anda dapat mengartikulasikan alasannya aman dalam komentar.

Setiap penggunaan `&unsafe T` harus dibenarkan. Konvensi:

```verum
// SAFETY: <invarian yang Anda andalkan, dan bagaimana hal itu dijamin>.
let out: &unsafe T = ...;
```

---

## Inspeksi promosi {#promotion-inspection}

```bash
verum analyze --escape
```

```text
  -> Promotion Opportunities:

  -> process (main.vr)
    39 of 42 refs promoted to &checked T (0ns)
    Promotion rate: 92.9%

  ! References Kept at Tier 0 (~1.5ns CBGR):

  ! vec_sum (main.vr)
    44 ref(s) at Tier 0
      - Escapes scope: 12
      - Stored to mutable field: 32

  Summary:
    Functions analyzed: 3
    Total references:   114
    Tier 1 (0ns):       65 (57.0%)
    Tier 0 (~1.5ns):    47
    Tier 2 (unsafe):    2
```

- **Tingkat 0** = `&T` dengan pemeriksaan CBGR (referensi generasional berbasis
  kapabilitas) saat runtime.
- **Tingkat 1** = `&checked T` (eksplisit atau dipromosikan secara otomatis).
- **Tingkat 2** = `&unsafe T`.

Tingkat promosi yang rendah pada fungsi panas berarti kompilator harus
mempertahankan pemeriksaan tersebut. Selidiki — alasan umum yang dilaporkan
oleh `--escape` meliputi:

- Referensi lolos dari cakupan atau disimpan ke bidang mutabel.
- Referensi melintasi batas async/await atau penanganan pengecualian.
- Referensi diteruskan ke fungsi eksternal atau batas buram (closure, objek
  protokol).
- Alokasi tidak mendominasi semua penggunaan atau keyakinan berada di bawah
  ambang batas promosi.

---

## Idiom {#idioms}

### Peminjaman berumur pendek dalam perulangan {#short-lived-borrow-in-a-loop}

```verum
for item in &items {       // &item adalah &Item, dipromosikan
    process(item);
}
```

Hampir selalu menjadi `&checked` berbiaya nol.

### Referensi tersimpan → miliki saja {#stored-reference-own-it-instead}

```verum
// Terurai, tetapi `'a` dibuang — ia tidak menjanjikan apa pun
type Cache<'a> is { data: &'a Map<Key, Value> };

// Nyatakan maksud Anda: rekaman memiliki handle yang dihitung referensinya
type Cache is { data: Shared<Map<Key, Value>> };
```

`Shared<T>` menyimpan handle heap yang dihitung referensinya; `&T` membawa
`ThinRef` 16-byte (pointer + generasi + epoch/kapabilitas) atau `FatRef`
32-byte. Untuk rekaman berumur panjang, memiliki `Shared<T>` menyatakan
batas kepemilikan secara bersih dan menghindari menahan referensi di Tingkat 0.

### Metode berantai {#chained-methods}

```verum
user.address.city.name       // setiap deref `.` bernilai 1,2–1,7 ns kecuali dipromosikan
```

Pengoptimal biasanya menggabungkan pemeriksaan CBGR yang berdekatan menjadi
satu validasi di kepala rantai.

---

## Lihat juga {#see-also}

- **[Bahasa → CBGR](/id/docs/language/cbgr)** — cara kerja pemeriksaan.
- **[Arsitektur → Internal CBGR](/id/docs/architecture/cbgr-internals)** —
  struktur data, analisis pelolosan, algoritma promosi.
- **[Performa](/id/docs/guides/performance)** — kapan 1,2–1,7 ns pun
  menjadi penting.
