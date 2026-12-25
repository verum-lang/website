---
sidebar_position: 3
title: Struktur data terverifikasi
description: "Mengimplementasikan daftar terurut — dan membuktikan invarian pengurutannya dengan SMT."
locale: "id"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "496cb43a04995bb3"
slug: "/id/docs/tutorials/verified-data-structure"
---

# Struktur data terverifikasi {#a-verified-data-structure}

**Waktu: 60 menit. Prasyarat: [Tipe penyempurnaan](/id/docs/language/refinement-types),
[Verifikasi bertahap](/id/docs/verification/gradual-verification).**

Kita akan membangun `SortedList<T>` — daftar yang dijamin terurut oleh sistem tipe. Kompilator membuktikan bahwa setiap mutasi mempertahankan invarian tersebut.

## 1. Tipe {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Daftar terurut bertipe penyempurnaan: setiap operasi mempertahankan
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Predikat bernama — dapat direfleksikan ke SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Pada titik ini `SortedList<T>` adalah penyempurnaan dari `List<T>` — kompilator mensyaratkan setiap nilai bertipe ini memenuhi `is_sorted`.

## 2. Konstruksi {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Benar secara kosong (vacuously true): daftar kosong tidak memiliki pasangan bersebelahan.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Kompilator memeriksa kedua klausa `ensures`. Kuantor kosong langsung terpenuhi — pembuktian pertama memakan waktu solver sekitar ~8 ms.

## 3. Penyisipan {#3-insertion}

Kasus yang sulit. Kita perlu membuktikan bahwa penyisipan pada posisi yang tepat mempertahankan keterurutan.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point mengembalikan indeks pertama i sedemikian sehingga out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Yang perlu dibuktikan oleh solver**:

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Backend SMT memperoleh hal ini dari:

1. `pos` memenuhi `∀ j < pos. xs[j] < x` dan `∀ j ≥ pos. xs[j] ≥ x`
   (definisi terefleksikan dari `partition_point`).
2. `xs` awal sudah terurut (dari tipe masukan).
3. Pembagian kasus pada `i`: satu-satunya kasus yang menarik adalah ketika `i = pos - 1`
   atau `i = pos`, di mana elemen baru bersebelahan.

## 4. Penghapusan {#4-removal}

```verum
@verify(formal)
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

Prakondisi `0 <= index < xs.len()` membuat pengindeksan aman; solver membuktikan bahwa menghapus satu elemen mempertahankan keterurutan (setiap pasangan bersebelahan yang tersisa sudah merupakan pasangan pada masukan).

## 5. Penggabungan {#5-merge}

```verum
@verify(formal)
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Invarian-invarian inilah bagian kerja utamanya. Setiap baris mengodekan:
1. Indeks loop berada dalam batas.
2. Panjang keluaran adalah jumlah indeks yang telah dikonsumsi.
3. Keluaran sejauh ini sudah terurut.
4. Setiap elemen di keluaran ≤ setiap elemen yang belum dikonsumsi dari `a`.
5. Hal yang sama untuk `b`.

Dengan kelima invarian tersebut, solver dapat menuntaskan pascakondisi. Tanpa (4) dan (5), solver tidak bisa — penambahan elemen terakhir akan meninggalkan ketetanggaan yang belum terbukti.

## 6. Pengujian {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    fn insert_preserves_sort() {
        let xs: SortedList<Int> = empty();
        let xs = insert(xs, 3);
        let xs = insert(xs, 1);
        let xs = insert(xs, 2);
        assert(is_sorted(&xs));
        assert_eq(xs, [1, 2, 3]);
    }

    @test
    fn merge_produces_sorted() {
        let a: SortedList<Int> = [1, 3, 5];
        let b: SortedList<Int> = [2, 4, 6];
        let c = merge(a, b);
        assert_eq(c, [1, 2, 3, 4, 5, 6]);
    }

    @property
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Pengujian properti sangat berharga untuk kode bertipe penyempurnaan — pengujian ini memvalidasi bukti solver terhadap masukan acak.

## 7. Menjalankan {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal,   9 ms)
   [verify] SortedList.merge       ✓ (formal, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

## Pemecahan masalah {#troubleshooting}

Jika `merge` membutuhkan waktu > 5 dtk untuk diverifikasi, coba:

- Tingkatkan ke `@verify(thorough)` khusus pada `merge` — ini memperlombakan adaptor solver yang tersedia dan pencarian bukti berbasis taktik; penalaran kuantor adaptor khusus sering kali lebih cepat pada `forall` bersarang.
- Pisahkan invarian 4 dan 5 menjadi predikat pembantu terpisah yang menamai properti ketetanggaan.
- Biarkan tembolok bukti (proof cache) bertahan antar-eksekusi (aktif secara bawaan) sehingga kompilasi lambat pertama tidak akan terulang.

## Yang telah Anda pelajari {#what-you-learned}

- `SortedList<T>` sebagai penyempurnaan dari `List<T>`.
- Predikat terefleksikan — fungsi murni yang menjadi definisi SMT.
- Pascakondisi `where ensures`.
- Invarian loop: **setiap** langkah induktif harus dijabarkan secara eksplisit.
- `decreases` untuk terminasi.
- Solver SMT membuktikan invarian-invarian tersebut; Anda yang menuliskannya.

## Selanjutnya {#next}

- **[Bukti](/id/docs/verification/proofs)** — ketika SMT belum cukup, tulis term bukti.
- **[Perutean SMT](/id/docs/verification/smt-routing)** — cara adaptor solver memutuskan apa yang harus dikirimkan.
- **[Pola penyempurnaan](/id/docs/cookbook/refinements)** — idiom-idiom yang umum digunakan.
