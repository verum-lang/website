---
sidebar_position: 32
title: Kuantor
description: "forall dan exists — ekspresi berkuantor universal dan eksistensial."
locale: "id"
canonicalId: "language/quantifiers"
canonicalSha256: "a112f7ea48f5bb48"
slug: "/id/docs/language/quantifiers"
---

# Kuantor {#quantifiers}

Verum memiliki **ekspresi kuantor kelas satu** — `forall` dan `exists` —
yang dapat digunakan di mana saja ekspresi diharapkan: di dalam
penyempurnaan, klausa `ensures` / `requires`, pemeriksaan `@verify`, dan
pernyataan teorema. Keduanya **bukan** primitif runtime; kompiler
menurunkannya menjadi term SMT bagi verifikator.

## Mulai cepat {#quick-start}

Gabungkan teorema bilangan bulat berkuantor universal dengan predikat koleksi terbatas dalam satu modul yang dapat dijalankan:

```verum
/// Bounded universal check over a concrete list paired with a universally quantified theorem.
theorem all_nonneg_squares(n: Int)
    requires n >= -1000 && n <= 1000
    ensures n * n >= 0
{
    proof by auto
}

fn all_positive(xs: &List<Int>) -> Bool {
    for x in xs {
        if *x <= 0 { return false; }
    }
    true
}

fn main() {
    let xs = [2, 5, 9, 12];
    assert(all_positive(&xs));
    print(f"quantifiers check ok: all {xs.len()} elements positive");
}
```

## Tiga bentuk pengikatan {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

Tata bahasa menyatukan tiga gaya:

### Berbasis tipe — *himpunannya adalah tipe* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

Dibaca: "untuk setiap bilangan bulat `x`, `x + 0 == x`", "terdapat bilangan
titik-mengambang `y` dengan `y² = 2`".

### Berbasis koleksi — *himpunannya adalah nilai* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

Dibaca: "setiap elemen `xs` bernilai positif", "ada admin di dalam
`users`".

Ekspresi koleksi harus mengimplementasikan `IntoIterator` dan tipe itemnya
disimpulkan secara otomatis.

### Gabungan — *tipe eksplisit, domain eksplisit* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

Berguna ketika tipe domainnya ambigu (generik, literal, rentang irisan).

## Penjaga — `where Q(x)` {#guards-where-q-x}

Klausa `where` opsional menyaring domain:

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

Secara semantik, `forall x in S where Q(x). P(x)` adalah `∀ x∈S. Q(x) ⇒ P(x)`;
`exists x in S where Q(x). P(x)` adalah `∃ x∈S. Q(x) ∧ P(x)`.

## Pengikat majemuk {#multiple-binders}

Kuantor menerima daftar pengikatan yang dipisahkan koma:

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // list has a duplicate
```

Pengikat berikutnya dapat merujuk pada pengikat sebelumnya — keduanya
bersarang dari kiri ke kanan:

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sorted array
```

Setara dengan persarangan eksplisit `forall i. forall j. ...`.

## Tempat penggunaannya yang diizinkan {#where-they-are-allowed}

### Dalam penyempurnaan {#in-refinements}

Kuantor dalam penyempurnaan `where` pada sebuah tipe membatasi setiap nilai dari tipe tersebut secara langsung, termasuk pengindeksan `self[i]` dan daftar pengikat multi-baris:

```verum
type SortedList is List<Int>
    where forall i in 0..self.len() - 1. self[i] <= self[i + 1];

type UniqueIds is List<Int>
    where forall i in 0..self.len(),
                 j in 0..self.len()
                 where i != j. self[i] != self[j];
```

### Dalam `requires` / `ensures` {#in-requires-ensures}

Prakondisi dan pascakondisi fungsi:

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### Dalam `@verify` {#in-verify}

Pemeriksaan spesifikasi berbasis SMT:

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### Dalam teorema dan lema {#in-theorems-and-lemmas}

DSL pembuktian menggunakannya secara rutin — lihat
[proof-dsl](/id/docs/language/proof-dsl):

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## Pola sebagai pengikat {#patterns-as-binders}

Pengikat adalah sebuah **pola**, bukan sekadar pengidentifikasi, sehingga
Anda dapat melakukan destrukturisasi:

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

Ini bekerja karena klausa pengikatan kuantor menggunakan produksi `pattern`
dalam tata bahasa.

## Pemisah `.` {#the-separator}

Badan kuantor diawali dengan `.` (titik harfiah). Ini selalu wajib —
pemisah ini menjaga penguraian tetap tidak ambigu antara daftar pengikat
dan badannya:

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // parse error — need `.`
```

## Semantik dan terminasi {#semantics-and-termination}

Kuantor adalah **logika murni**: keduanya tidak memiliki model eksekusi
runtime. Verum tidak mencoba mengevaluasinya — ia memeriksanya.

- Atas koleksi **hingga** (bentuk `in`), solver SMT biasanya akan
  menguraikan kuantor menjadi konjungsi atau disjungsi.
- Atas tipe **tak hingga** (mis. `Int`), verifikator bergantung pada
  teori SMT (`QF_LIA`, `QF_NIA`, `QF_LRA`, larik, dll.) untuk
  menyelesaikan tujuan tersebut.

Jika router SMT menyerah, pertimbangkan beralih ke `@verify(thorough)`
(portofolio paralel) atau menulis pembuktian eksplisit melalui
[proof-dsl](/id/docs/language/proof-dsl).

## Menulis kuantor yang dapat diselesaikan oleh solver SMT {#writing-quantifiers-that-the-smt-solver-can-solve}

Beberapa aturan praktis:

1. **Utamakan domain terbatas.** `forall i in 0..n. ...` hampir selalu
   lebih mudah daripada `forall i: Int. (0 <= i && i < n) => ...`.
2. **Uraikan kuantor bersarang.** `forall i. exists j. P` lebih sulit
   daripada `exists j. forall i. P` ketika pilihannya tidak bergantung
   pada `i`. Ubah urutannya jika matematika memungkinkan.
3. **Gunakan tipe penyempurnaan untuk menghilangkan kuantor.** Tipe
   seperti `List<Int> { forall x in self. x > 0 }` mendorong kuantor ke
   batas tipe, sehingga setiap titik pemanggilan dapat menghilangkan
   prakondisinya.
4. **Hindari `exists` dalam pascakondisi.** Sebuah `ensures` dengan
   `exists` adalah **skolemisasi** — solver harus menghasilkan saksi.
   Sediakan saksi jika memungkinkan.

## Ringkasan notasi {#notation-cheatsheet}

| Bentuk ∀ / ∃                   | Sintaks Verum                            |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## Lihat juga {#see-also}

- **[Tipe Penyempurnaan](/id/docs/language/refinement-types)**.
- **[DSL Pembuktian](/id/docs/language/proof-dsl)** — teorema, taktik.
- **[Tipe Dependen](/id/docs/language/dependent-types)** — Π/Σ.
- **[verification/smt-routing](/id/docs/verification/smt-routing)**.
