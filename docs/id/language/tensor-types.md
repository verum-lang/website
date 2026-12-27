---
sidebar_position: 11
title: Tipe Tensor
description: "Literal tensor CPU, inferensi bentuk, dan diagnostik dini untuk aritmetika per elemen."
locale: "id"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/id/docs/language/tensor-types"
---

# Tipe Tensor {#tensor-types}

Sebuah tensor menyimpan nilai di sepanjang satu atau lebih sumbu. Pada CPU, tulis `tensor<2,3> Float32` sebelum nilai-nilainya untuk menentukan dua baris dan tiga kolom.

## Mengapa tensor bertipe bentuk? {#why-shape-typed-tensors}

Kompilator melacak bentuk melalui pengikatan `let`. Kompilator dapat menandai pasangan sumbu yang tidak cocok tepat pada ekspresi yang menggabungkan nilai-nilai tersebut.

## Tipe {#the-type}

Bentuk `[2,3]` memiliki peringkat 2. Literal mengizinkan hingga 8 sumbu. Pilih `Float32`, `Float64`, atau `Float`, dan gunakan tipe elemen yang sama untuk kedua operan.

## Contoh pertama: hasil kali titik dengan pemeriksaan bentuk {#first-example-shape-checked-dot-product}

Kalikan setiap baris dengan bobot. Baris kedua dimulai pada indeks datar 3. Hasil kalinya berjumlah `4 + 10 + 18 = 32`. Program mengembalikan 0 jika jumlahnya cocok.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Referensi cepat operasi tensor {#tensor-ops-reference}

| Operasi | Aturan bentuk | Contoh | Diagnostik saat tidak cocok |
|---|---|---|---|
| Per elemen `+`, `-`, `*`, `/` | Penyiaran sejajar-kanan; ukuran `1` meluas | `[2,3] * [3] → [2,3]` | `E405` pada bentangan yang tidak kompatibel &gt; 1 |
| Perkalian matriks | Mengontraksikan dimensi dalam | `[2,3] × [3,4] → [2,4]` | Ketidakcocokan bentuk sebelum eksekusi |
| Reduksi sumbu | Menghapus sumbu yang direduksi | `[2,3] → [2]` | Sumbu di luar batas peringkat |
| Pengubahan bentuk (reshape) | Mempertahankan jumlah total elemen | `[2,3] → [6]` | Ketidakcocokan jumlah elemen |
| Literal terisi nol | `{}` kosong menginisialisasi semua elemen ke `0.0` | `tensor<2,3> Float32 {}` | Peringkat &gt; 8 ditolak |

## Aritmetika bentuk {#shape-arithmetic}

Kalikan ukuran bentangan untuk menghitung jumlah elemen. Baik `[2,3]` maupun `[3,2]` menampung enam nilai, tetapi sumbunya berbeda.

## Penyiaran (broadcasting) {#broadcasting}

Untuk `+`, `-`, `*`, dan `/`, sejajarkan sumbu dari kanan. Sumbu depan yang hilang dihitung sebagai ukuran 1. Ukuran yang sama saling cocok dan ukuran 1 meluas ke ukuran lainnya. Dua ukuran berbeda yang lebih besar dari 1 memicu `E405` sebelum eksekusi.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Perkalian matriks {#matrix-multiplication}

Perkalian matriks mengontraksikan suatu sumbu. Operator `*` di atas mengalikan elemen-elemen yang bersesuaian dan mempertahankan kedua sumbu.

```text
[2,3] × [3,4] → [2,4]
```

## Reduksi {#reductions}

Menjumlahkan setiap baris menghasilkan dua nilai. Contoh di atas hanya membaca tiga hasil kali yang diperlukan untuk penjumlahan kedua.

```text
[2,3] → [2]
```

## Pengubahan bentuk (reshape) {#reshape}

Pengubahan bentuk mempertahankan jumlah elemen. Mengubah bentuk tidak mentranspos baris dan kolom.

```text
[2,3] → [6]
```

## Literal tensor {#tensor-literals}

Tulis nilai titik-ambang secara eksplisit, seperti `1.0`. Penginisialisasi kosong mengisi tensor dengan angka nol.

```text
tensor<2,3> Float32 {}
```

## Interaksi dengan tipe dependen {#interaction-with-dependent-types}

Inferensi bentuk di sini dimulai dari bentangan konkret. Inferensi ini tidak membuktikan identitas yang melibatkan dimensi simbolik.

## Interaksi dengan autodiff {#interaction-with-autodiff}

Periksa bentuk gradien secara terpisah. Penjumlahan maju dapat menyembunyikan pilihan sumbu yang keliru.

## Buku resep {#cookbook}

Bentuk-bentuk berikut menunjukkan di mana bias atau mask diterapkan.

### Lapisan terhubung penuh {#a-fully-connected-layer}

Tambahkan satu bias per kolom keluaran di seluruh empat sampel.

```text
[4,3] + [3] → [4,3]
```

### Kepala atensi multikepala {#a-multi-head-attention-head}

Gunakan kembali satu mask persegi di seluruh batch dan head.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Konvolusi (disederhanakan) {#convolution-simplified}

Untuk saluran terlebih dahulu (channels first), gunakan satu bias per saluran dan sumbu spasial singleton.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interaksi dengan fitur lain {#interaction-with-other-features}

Beri nama nilai perantara dengan `let` untuk mengisolasi operasi yang menimbulkan ketidakcocokan.

## Jebakan umum {#common-pitfalls}

### "Kompilator mengatakan `[3, 4]` dan `[A, B]` tidak berunifikasi" {#the-compiler-says-3-4-and-a-b-don-t-unify}

Gunakan ukuran konkret dalam literal dan periksa setiap operan secara terpisah.

### "`reshape` saya gagal meskipun hasil kalinya cocok" {#my-reshape-fails-even-though-the-products-match}

Periksa tata letak yang diminta dan urutan sumbu serta jumlah elemennya.

### "Penyiaran mengatakan 'dimension 2: 7 vs 7' namun tetap gagal" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Bandingkan setiap sumbu. Ukuran belakang memang sepakat di sini, tetapi ukuran depan saling bertentangan.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` berhasil dikompilasi, tetapi `shape[i]` mengeluh" {#shape-0-compiled-but-shape-i-complains}

Periksa indeks dinamis terhadap peringkat sebelum membaca suatu sumbu.

## Konfigurasi pemverifikasi bentuk {#shape-verifier-configuration}

Simpan contoh sebagai `tensor_example.vr` dan jalankan `verum check tensor_example.vr`. Ganti bobot dengan `tensor<2> Float32 { 1.0, 2.0 }` untuk melihat `E405`.

## Status implementasi {#implementation-status}

Pemeriksaan ini mencakup literal CPU dan ekspresi per elemennya. Anotasi tipe dan API tensor dinamis memiliki aturan terpisah.

## Tanya jawab (FAQ) {#faq}

**Bagaimana cara menskalakan baris alih-alih kolom?** Gunakan `[2,1]` untuk satu bobot per baris. Vektor berbentuk `[2]` akan sejajar dengan tiga kolom.

## Lihat juga {#see-also}

- [Tipe](./types.md)
- [Tipe penyempurnaan](./refinement-types.md)
- [Tipe dependen](./dependent-types.md)
- [Tutorial jaringan saraf kecil](../tutorials/small-nn.md)
- [Referensi tata bahasa — Tipe](../reference/grammar-ebnf.md#2-7-types)
