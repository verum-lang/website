---
sidebar_position: 3
title: Operator
description: Tabel operator lengkap — presedensi, asosiativitas, dan protokol overload.
locale: "id"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/id/docs/reference/operators"
---

# Operator {#operators}

Setiap operator dalam Verum, berdasarkan kategori, beserta presedensi, asosiativitas,
dan protokol yang Anda overload untuk mengubah perilakunya.

## Mulai cepat {#quick-start}

Uji presedensi aritmetika, masker bitwise, *null-coalescing* (`??`), dan
rentang inklusif (`..=`) dalam satu contoh yang dapat dijalankan:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Tabel presedensi {#precedence-table}

Dari yang **paling ketat** (dievaluasi terlebih dahulu) hingga yang **paling longgar**.

| Pres | Operator                                                         | Asosiativitas | Protokol overload         |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | kiri          | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefiks | `Neg`, `Not`, `Deref` |
| 3    | `as` (cast)                                                      | kiri          | — (konversi diperiksa kompilator) |
| 4    | `**` (eksponen)                                                  | kanan         | — (numerik bawaan)        |
| 5    | `*`, `/`, `%`                                                    | kiri          | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | kiri          | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | kiri          | `Shl`, `Shr`              |
| 8    | `&` (bitand)                                                     | kiri          | `BitAnd`                  |
| 9    | `^` (bitxor)                                                     | kiri          | `BitXor`                  |
| 10   | `\|` (bitor)                                                     | kiri          | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | kiri          | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (AND logis)                                                 | kiri          | short-circuit             |
| 13   | `\|\|` (OR logis)                                                | kiri          | short-circuit             |
| 14   | `..`, `..=` (rentang)                                            | kiri          | —                         |
| 15   | `??` (null-coalesce), `->` / `implies`, `=>`, `<->` (implikasi / bikondisional) | kanan | —               |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | kanan       | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (pipe)                                                     | kiri          | —                         |

**Angka lebih rendah = pengikatan lebih ketat.** `a + b * c` di-parse sebagai
`a + (b * c)` karena `*` (5) mengikat lebih ketat daripada `+` (6).

**Rentang mengikat lebih ketat daripada `??` dan implikasi, sedangkan `??` dan
operator implikasi berbagi tingkat 15**: `..` / `..=` bersifat asosiatif kiri
pada tingkat 14, sementara `??`, `->` / `implies`, `=>`, dan `<->` semuanya
berbagi tingkat 15 yang asosiatif kanan (`a ?? b implies c` dikelompokkan sebagai
`a ?? (b implies c)`, `a ?? b ?? c` dikelompokkan sebagai `a ?? (b ?? c)`, dan
`P implies Q implies R` dikelompokkan sebagai `P implies (Q implies R)`). Kata
`iff` hanya diterima sebagai relasi langkah di dalam rantai pembuktian
`calc { ... }`, bukan sebagai operator ekspresi umum.

**Ketiga operator bitwise berada di tiga tingkat, bukan satu** — `&`
lebih ketat daripada `^` yang lebih ketat daripada `|`, seperti pada C. Jadi `a | b & c` adalah
`a | (b & c)`, dan `diff | a ^ b` mengakumulasikan `a ^ b` ke dalam `diff`
alih-alih melakukan xor pada `diff | a`.

**Perbandingan merupakan satu tingkat asosiatif kiri**, sehingga `a == b < c`
dikelompokkan sebagai `(a == b) < c`. Perbandingan berantai berhasil di-parse lalu
ditolak oleh pemeriksa tipe (`Bool` dibandingkan dengan angka); tuliskan
`a < b && b < c` sebagai gantinya. `is` dan `in` juga berada pada tingkat ini.

**Penugasan mengambil seluruh sisi kanan**: `x = a ?? b` adalah
`x = (a ?? b)`. Hanya pipeline `|>` (tingkat 17) yang lebih longgar, sehingga
`x = a |> f` dikelompokkan sebagai `(x = a) |> f` — beri tanda kurung jika
Anda bermaksud mengalirkan nilainya: `x = (a |> f)`.

**Operator prefiks mengikat lebih ketat daripada `as`**: `-a as Int` adalah
`(-a) as Int`, dan `-2 ** 2` adalah `(-2) ** 2`.

## Operator yang dapat di-overload {#overloadable-operators}

Implementasikan protokol yang tercantum agar suatu operator berfungsi pada tipe Anda.

| Operator       | Protokol                 | Tanda tangan metode                                   |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (serupa untuk `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

Untuk `T: Neg<Output = Int>`, `-value` mengembalikan `Int` bahkan ketika `value`
adalah rekaman bertipe `T`. Batas `Neg` yang diwariskan menyediakan tipe hasil
yang sama. Protokol terpisah pada `T` dapat mendeklarasikan `Output`-nya sendiri.

Operator biner nominal yang diimpor (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`, dan
`Ord.cmp` — termasuk konstruktor tipe jumlah polos maupun yang diterapkan seperti
`Device.CPU == Device.CPU`, `GPUBackend.Metal`, dan pembungkus varian generik)
diselesaikan melalui pemilik nominal kanonis yang mendeklarasikan operan di
Tingkat 0 maupun Tingkat 1 AOT. Tipe bernama identik di modul lain tidak dapat
membajak implementasi operator milik modul saudara.

## Batas callable {#closure-protocols}

Verum **tidak** mendefinisikan protokol `Fn` / `FnMut` / `FnOnce` ala Rust.
Sebagai gantinya, fungsi tingkat tinggi membatasi callable secara langsung
dengan sintaksis tipe fungsi:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Tipe fungsi juga dapat dikomposisikan dengan `async fn(...) -> ...`, klausa
konteks `using [...]`, dan pengikat polimorfik rank-2 (`fn<R>(...) -> ...`).

## Operator yang tidak dapat di-overload {#non-overloadable-operators}

Operator-operator ini memiliki semantik tetap:

| Operator  | Makna                                                   |
|-----------|---------------------------------------------------------|
| `&&`      | AND logis, short-circuit (sisi kanan dilewati jika kiri salah). |
| `\|\|`    | OR logis, short-circuit.                                |
| `**`      | Eksponen (operasi numerik bawaan; asosiatif kanan).     |
| `=`       | Penugasan.                                              |
| `..`      | Rentang eksklusif.                                      |
| `..=`     | Rentang inklusif.                                       |
| `?`       | Propagasi `Result.Err` / `Maybe.None`.                  |
| `.await`  | Penundaan future.                                       |
| `is`      | Pengujian pola (`value is Pattern`, `x is Type`).       |
| `as`      | Konversi tipe (`x as Int`, `&x as *mut T`).             |
| `\|>`     | Pipe — `a \|> f(args)` di-desugar menjadi `f(a, args)`. |
| `??`      | Null-coalesce — `a ?? b` = `a.unwrap_or(b)`.            |
| `.`       | Akses field / metode.                                   |
| `?.`      | Perantaian opsional — `a?.b` = `a.and_then(\|x\| x.b)`. |
| `..`      | Sisa / pembaruan rekaman (dalam pola dan ekspresi rekaman). |
| `@`       | Pengikatan alias pola; `x @ Pattern` mengikat `x` *sekaligus* menguji. |
| `->`      | Panah tipe fungsi / tipe kembalian.                     |
| `=>`      | Panah lengan match / closure / lambda.                  |

## Operator rentang {#range-operators}

Kedua operator berbatas membentuk `core.base.iterator.Range<T>`. Nilainya
mencatat apakah iterasi menyertakan batas atas. Fungsi yang menerima
`Range<Int>` dapat menerima kedua bentuk penulisan tersebut.

| Ekspresi   | Nilai yang dihasilkan |
|------------|-----------------------|
| `1..4`     | 1, 2, 3               |
| `1..=4`    | 1, 2, 3, 4            |
| `2..2`     | Kosong                |

Dalam indeks irisan (slice), Anda dapat menghilangkan salah satu batas. Misalnya, `&bytes[1..]`
meminjam akhiran yang dimulai dari offset 1 dan `&bytes[0..=1]` meminjam
dua byte pertama. Mengiterasi rentang memerlukan implementasi iterator untuk
tipe elemennya.

## Operator referensi unari {#unary-reference-operators}

```verum
&x              // dikelola Tingkat 0 (target CBGR < 15 ns)
&checked x      // dibuktikan kompiler Tingkat 1 (0 ns)
&unsafe x       // dibuktikan pemrogram Tingkat 2 (0 ns), memerlukan blok `unsafe`
&mut x          // referensi mutabel
&checked mut x
&unsafe mut x
*x              // dereferensi — aman untuk &T/&checked T; tidak aman untuk &unsafe T dan pointer mentah
```

Lihat [language/references](/id/docs/language/references).

## Penugasan majemuk {#compound-assignment}

`a += b` adalah gula sintaksis untuk `a = a + b`, tetapi kompiler memanggil
protokol `AddAssign` bila diimplementasikan, sehingga menghindari penyalinan sementara:

```verum
let mut total = 10;
total += 4;                     // di-desugar menjadi total.add_assign(4)

let mut label = "hello";
label += " world";              // Text mengimplementasikan AddAssign<Text>
```

Setiap operator aritmetika/bitwise biner memiliki padanan `*Assign`.

## Operator `is` {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // pengujian pola, mengikat x
while result is Pending()    { poll(); }             // kondisi loop
if x is not None             { use(x); }             // negasi
```

`is` memiliki presedensi yang sama dengan `==`/`<`/`>` (tingkat 11). Operator ini adalah
**pengujian** pola; pengikatan yang diperkenalkan oleh pola memiliki cakupan di luar
ekspresi pengujian jika dapat diakses.

:::note{title="is tidak menerima guard, dan pengujian tipe merupakan sebuah pola"}

**Guard setelah pola adalah kesalahan parse.** Tidak ada `is P if cond`;
uji pola ber-guard harus ditulis sebagai `match` dengan lengan ber-guard.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**Pengujian tipe adalah POLA, bukan ekspresi.** `let flag = value is Int;`
ditolak — "Pattern 'Int' is not a defined constant" — karena tata bahasa
menempatkan `x is Type` di bawah pola. Pada posisi pola, hal ini bekerja:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

Pengujian tipe membandingkan tipe runtime nilai dengan tipe yang dideklarasikan.
Pengujian ini tidak membandingkan indeks string nama tipe dengan tag varian.

Lihat [language/patterns](/id/docs/language/patterns) dan
[language/active-patterns](/id/docs/language/active-patterns).

:::

## Operator `as` {#the-as-operator}

`as` melakukan **konversi yang diperiksa kompilator** di antara tipe primitif,
numerik, karakter, boolean, pointer, referensi, dan objek-protokol yang
kompatibel:

```verum
let n: Int = 3.7 as Int;        // memotong menuju nol ke 3 (disertai peringatan pemotongan)
let code: Int = 'A' as Int;     // nilai skalar Unicode (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` **tidak** mengirim ke protokol `From` / `Into` dan tidak dapat
mengurai `Text` (menulis `"42" as Int` adalah galat tipe). Untuk penguraian
teks, gunakan `Text.parse_int()` atau `FromStr.from_str` (misalnya
`"42".parse_int()` atau `Int.from_str(&"42")`). Untuk konversi tipe
yang didefinisikan pengguna, panggil `From.from(...)`, `.into()`,
`TryFrom.try_from(...)`, atau `.try_into()`.

## Pipe `|>` dan pipe metode `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// setara dengan:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

Untuk fungsi biasa:

```verum
value |> transform(extra_arg)
// di-desugar menjadi:
transform(value, extra_arg)
```

Bentuk pipe metode (`|> .method(args)`) adalah gula sintaksis tingkat tata bahasa
untuk pipeline yang dapat dirantai; lihat
[language/syntax](/id/docs/language/syntax).

## Perantaian opsional `?.` {#optional-chaining}

*Setara dengan:*

| | |
|---|---|
| `user?.address?.city?.name` | mengembalikan `Maybe.None` jika ada langkah yang bernilai None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Setiap `?.method()` melakukan short-circuit pada `Maybe.None`; tipe hasilnya adalah
`Maybe<Final>`.

## Null coalesce `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred dan default bertipe Maybe<Text>; "anonymous" adalah cadangan akhir
```

`a ?? b` mengembalikan `a.unwrap()` jika `a.is_some()`, selain itu `b`. Dirantai
secara asosiatif kanan (`a ?? b ?? c` dikelompokkan sebagai `a ?? (b ?? c)`).

## Propagasi error `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propagasi IoError → Error
    let cfg  = parse(&text)?;                        // propagasi ParseError → Error
    Result.Ok(cfg)
}
```

`?` bersifat postfiks. Pada `Result.Ok(v)` operator ini mengevaluasi ke `v`; pada
`Result.Err(e)` operator ini langsung kembali dengan `Result.Err(From.from(e))`,
yang mengonversi tipe error bagian dalam melalui `From`.

Juga berfungsi pada `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None dipropagasikan
    Maybe.Some(*head * 2)
}
```

## Contoh presedensi {#precedence-examples}

```verum
a + b * c == b * c + a          // di-parse sebagai: ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // di-parse sebagai: let v = (x ?? y) |> .foo();
a && b || c                     // di-parse sebagai: ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // di-parse sebagai: match (x is Some(v) && v > 0)
-x.y                             // di-parse sebagai: -(x.y)
```

Untuk kode yang tampak ambigu, beri tanda kurung.

## Lihat juga {#see-also}

- **[Sintaks](/id/docs/language/syntax)** — bagaimana operator masuk ke dalam
  tata bahasa.
- **[Protokol](/id/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Pola](/id/docs/language/patterns)** — pengujian pola `is`.
- **[Penanganan Error](/id/docs/language/error-handling)** — `?` dalam
  konteks.
- **[Referensi](/id/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
