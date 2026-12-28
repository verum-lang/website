---
sidebar_position: 3
title: Struktur data terverifikasi
description: "Mengimplementasikan daftar terurut — dan membuktikan invarian pengurutannya dengan SMT."
locale: "id"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/id/docs/tutorials/verified-data-structure"
---

# Struktur data terverifikasi {#a-verified-data-structure}

**Waktu: 60 menit. Prasyarat: [Tipe penyempurnaan](/id/docs/language/refinement-types),
[Verifikasi bertahap](/id/docs/verification/gradual-verification).**

Kita akan membangun `SortedList<T>` — daftar yang dijamin terurut oleh sistem tipe. Kompilator membuktikan bahwa setiap mutasi mempertahankan invarian tersebut.

## Mulai cepat {#quick-start}

Jalankan invarian penyisipan terurut inti secara langsung di dalam `fn main()`
sebelum menambahkan bukti SMT formal:

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Penyiapan proyek {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Buat `src/sorted_list.vr` seperti yang ditunjukkan di bawah ini, lalu jalankan `verum verify` untuk menuntaskan kewajiban `@verify(formal)` (Catatan: `List<T>` juga menyediakan metode bawaan `is_sorted(&self)` untuk pemeriksaan saat runtime; di sini kita mendefinisikan predikat bebas yang murni agar pemecah SMT dapat merefleksikannya secara langsung).

## 1. Tipe {#1-the-type}

`src/sorted_list.vr`:

```verum
mount core.collections.List;

/// Daftar terurut bertipe penyempurnaan: setiap operasi mempertahankan
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Predikat bernama — dapat direfleksikan ke SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

Pada titik ini `SortedList<T>` adalah penyempurnaan dari `List<T>` — kompilator mensyaratkan setiap nilai bertipe ini memenuhi `is_sorted`.

## 2. Konstruksi {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Benar secara kosong (vacuously true): daftar kosong tidak memiliki pasangan bersebelahan.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Kompilator memeriksa kedua klausa `ensures`. Kuantor kosong langsung terpenuhi.

## 3. Penyisipan {#3-insertion}

Kasus yang sulit. Kita perlu membuktikan bahwa penyisipan pada posisi yang tepat mempertahankan keterurutan.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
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
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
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
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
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
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Invarian-invarian inilah bagian kerja utamanya. Setiap loop membawa fakta induktif
yang diperlukan untuk menjaga baik `is_sorted(&out)` maupun `out.len() == i + j`:
1. Indeks loop tetap berada dalam batas (`0 <= i <= a.len()`, `0 <= j <= b.len()`),
   dan begitu loop utama berakhir, setidaknya satu masukan telah habis (`i == a.len() || j == b.len()`).
2. Panjang keluaran sama dengan jumlah indeks yang telah dikonsumsi (`out.len() == i + j`).
3. Keluaran sejauh ini sudah terurut.
4. Setiap elemen di keluaran ≤ setiap elemen yang belum dikonsumsi dari `a`
   (dan dari `b` selama `b` mungkin masih memiliki elemen tersisa).

Kedua loop ekor juga harus mempertahankan invarian panjang dan batas atasnya —
tanpa invarian tersebut, solver tidak dapat menuntaskan `result.len() == a.len() + b.len()`
atau membuktikan bahwa setiap elemen ekor yang ditambahkan tetap ≥ nilai maksimum `out` sebelumnya.

## 6. Pengujian {#6-tests}

`verum test` menemukan fungsi tingkat atas `@test` dan `@property` dalam berkas `.vr`
di bawah `tests/`. Buat `tests/sorted_list_test.vr`:

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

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
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Perhatikan bahwa `insert_preserves_sort_forall` menghasilkan `List<Int>` biasa
dan mengurutkannya sebelum memanggil `insert`. Pelari `@property` menurunkan
generator terbatas secara otomatis untuk penyempurnaan `Int` numerik (seperti
`Int{ it >= 0 && it <= 100 }`), sedangkan predikat koleksi struktural seperti
`is_sorted(self)` jatuh kembali ke pembangkitan tak terkekang jika diletakkan
langsung pada parameter — mengonstruksi `SortedList<Int>` yang valid dari
`List<Int>` yang dihasilkan memastikan setiap kasus sampel memenuhi prakondisi
dan menyusut (*shrink*) secara bersih.

## 7. Menjalankan {#7-run}

Jalankan verifikasi formal dengan `verum verify`, dan eksekusi uji unit serta
uji properti dengan `verum test`:

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Secara bawaan, `@property` menjalankan 256 kasus yang dihasilkan (dapat dikonfigurasi melalui
`[test].proptest_cases` di `verum.toml` atau `@property(runs = ...)`).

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
