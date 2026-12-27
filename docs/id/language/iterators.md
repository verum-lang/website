---
sidebar_position: 24
title: Iterator
description: "Protokol Iterator, adaptor malas (lazy), terminator, dan aturan referensi yang menentukan berapa banyak tanda bintang yang dibutuhkan parameter closure."
locale: "id"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/id/docs/language/iterators"
---

# Iterator {#iterators}

Iterator adalah tipe apa pun yang menjawab `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Segala hal lain di halaman ini — adaptor, terminator, perulangan `for`, komprehensi — dibangun di atas satu metode tersebut. Tipe yang mengimplementasikannya memperoleh seluruh antarmukanya secara gratis melalui metode bawaan protokol.

## Mulai cepat {#quick-start}

Jalankan *stepper* berstatus yang menghasilkan `Maybe` dengan `while let` bersama perulangan
`for` yang meminjam atas `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Mendapatkan iterator {#getting-one}

`iter()` pada suatu koleksi menghasilkan iterator yang **meminjam** (*borrows*):

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // menghasilkan &Int — xs tidak tersentuh
```

Hal ini lebih penting daripada yang terlihat pada awalnya, dan bagian tentang
[referensi](#references-and-how-many-stars) di bawah adalah bagian yang perlu dibaca apabila sebuah
closure pernah gagal lolos pemeriksaan tipe.

## Adaptor malas vs metode bersemangat {#lazy-adapters-vs-eager-methods}

Verum menyediakan keduanya, dan perbedaannya terlihat langsung pada tipenya:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — belum ada yang dihitung
let b = xs.map(|x| x + 1);          // List<Int>   — dihitung, dialokasikan
```

`xs.iter().map(f)` membangun rekaman kecil yang menyimpan iterator sumber dan
closure-nya. Tidak ada elemen yang disentuh. `xs.map(f)` menelusuri daftar sekarang juga
dan mengembalikan daftar baru.

Gunakan bentuk malas (*lazy*) saat Anda akan merangkainya — bentuk ini melebur seluruh
rangkaian menjadi satu lintasan (*pass*) dan tidak mengalokasikan apa pun di antaranya:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // satu lintasan, tanpa List perantara
```

Gunakan bentuk bersemangat (*eager*) saat Anda menginginkan kontainernya sendiri dan tidak ada
rangkaian yang perlu dilebur. `xs.map(f)` menyatakannya dengan jelas dan melewati adaptor.

Sebuah rangkaian tidak melakukan apa pun hingga suatu **terminator** meminta nilai. `count`,
`sum`, `fold`, `collect`, `any`, `for` — semua itu yang menggerakkannya. Tanpa terminator,
rangkaian tersebut hanyalah nilai yang diam di dalam variabel.

## Referensi, dan berapa banyak bintang {#references-and-how-many-stars}

`iter()` menghasilkan `&T`, sehingga `Self.Item` adalah `&Int` untuk `List<Int>`. Dua
aturan menyusul, dan bersama-sama keduanya menjelaskan setiap `*` yang akan Anda tulis:

**Aritmetika menembus referensi.** Closure yang menerima `Self.Item`
memperoleh `&Int`, dan aritmetika membaca nilainya:

```verum
xs.iter().map(|x| x + 1)      // x adalah &Int; x + 1 bernilai 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Predikat menerima referensi ke item tersebut**, satu tingkat lebih dalam. `filter`,
`any`, `all`, `find`, dan `position` dideklarasikan sebagai
`fn(&Self.Item) -> Bool`. Saat dipanggil langsung pada `xs.iter()`, `Self.Item`
adalah `&Int`, sehingga parameternya adalah `&&Int` dan perbandingan membutuhkan dua bintang
(sedangkan setelah `.map(|x| x + 1)`, `Self.Item` adalah `Int` yang dimiliki langsung, sehingga `.filter(|x| *x > 12)`
hanya membutuhkan satu bintang):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | bukan `*n`, bukan `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Aturan yang perlu diingat: **closure transformasi menerima itemnya, closure predikat
menerima referensi ke item tersebut.** Jika sebuah perbandingan mengeluh, tambahkan satu bintang; jika
masih mengeluh, Anda berada di sisi transformasi dan harus mengurangi satu bintang.

`*` eksplisit selalu diperbolehkan di tempat nilai diinginkan, dan layak
ditulis ketika ekspresinya padat:

```verum
xs.iter().map(|x| *x * *x)    // sama dengan |x| x * x, lebih mudah dibaca
```

**Pencetakan juga menembus referensi.** Mengeluarkan item dari
`match` mengikat `&Int`, dan baik f-string maupun `*` eksplisit membaca
nilainya alih-alih alamat di baliknya:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Hal yang sama berlaku untuk item bertipe rekaman: `p.x` pada `&Point` yang terikat membaca
medannya, tanpa perlu bintang.

## Adaptor {#adapters}

Masing-masing mengembalikan iterator malas baru. Semuanya dapat dikomposisikan satu sama lain
dan dengan terminator mana pun.

| Adaptor | Menghasilkan |
|---|---|
| `map(f)` | `f` diterapkan pada setiap item |
| `filter(p)` | item yang memenuhi `p` — `p` menerima `&Item` |
| `filter_map(f)` | item di mana `f` mengembalikan `Maybe.Some` |
| `flat_map(f)` / `flatten()` | setiap item dipetakan ke iterator lalu diratakan |
| `take(n)` | `n` item pertama |
| `skip(n)` | segala sesuatu setelah `n` item pertama |
| `take_while(p)` | item hingga `p` pertama kali gagal |
| `skip_while(p)` | item sejak kegagalan `p` pertama dan seterusnya |
| `step_by(n)` | setiap item ke-`n` |
| `enumerate()` | pasangan `(index, item)` |
| `zip(other)` | pasangan, berhenti pada sisi yang lebih pendek |
| `chain(other)` | iterator ini, kemudian yang lainnya |
| `rev()` | dari belakang ke depan — membutuhkan `DoubleEndedIterator` |
| `peekable()` | menambahkan `peek()` / `peek_mut()`, mengintip tanpa mengonsumsi |
| `inspect(f)` | item tanpa perubahan, memanggil `f` pada setiap item |
| `dedup()` | item dengan duplikat berurutan diringkas |
| `copied()` / `cloned()` | nilai milik (*owned*) dari iterator `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min dari kedua panjang
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminator {#terminators}

Masing-masing mengonsumsi iterator dan menghasilkan suatu nilai.

| Terminator | Mengembalikan |
|---|---|
| `count()` | banyaknya item (`Int`) |
| `sum()` / `product()` | totalnya (`Self.Item`, tanpa argumen tipe; juga `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` dilipat dari kiri atas semua item |
| `reduce(f)` | seperti `fold`, dimulai dengan item pertama — `Maybe<Self.Item>` |
| `collect()` | kontainer yang mengimplementasikan `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, dengan *short-circuit* |
| `find(p)` / `position(p)` | kecocokan pertama / indeksnya — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | dua kontainer — item yang memenuhi `p`, lalu sisanya |
| `for_each(f)` | tidak ada; memanggil `f` pada setiap item |

`collect` perlu mengetahui apa yang harus dibangun. Berikan anotasi pada pengikatan (`let doubled: List<Int> = ...collect();`) — atau tentukan tipe kontainer pada pemanggilan dalam konteks ekspresi seperti `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` mengikuti aturan yang sama — kedua kontainer hasilnya dinamai
melalui anotasi pengikatan:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Perulangan `for` {#for-loops}

Perulangan `for` mengikat setiap elemen dengan tipe `Item` yang dideklarasikan. Untuk suatu
koleksi, `IntoIterator.IntoIter` menamai iterator yang menghasilkan elemen-elemen
tersebut. Dalam kode generik, pemanggil harus memastikan batasan (*bounds*) pada
implementasi yang dipilih. Sebagai contoh, mengiterasi `BTreeMapIter<K, V>`
membutuhkan `K: Ord` dan menghasilkan `(&K, &V)`.

Perulangan atas irisan bersama `&[T]` menghasilkan `&T` yang menunjuk ke penyimpanan aslinya. Perulangan atas `&mut [T]` memberikan akses tulis ke setiap slot melalui `&mut T`. Meninggalkan perulangan lebih awal mempertahankan setiap elemen di pemiliknya. Jika sebuah slot sendiri menyimpan referensi, perulangan bersama meminjam slot tersebut sebagai `&&T`.

Untuk daftar bilangan bulat, iterator mendukung aritmetika pada elemen-elemennya.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Menulis iterator sendiri {#writing-your-own}

Implementasikan `next` dan seluruh antarmuka lainnya akan mengikuti:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Tipe yang juga dapat ditelusuri dari belakang mengimplementasikan
`DoubleEndedIterator`, yang memperluas (`extends Iterator`) dan menambahkan `next_back`.
Itulah yang dibutuhkan oleh `rev()`.

## Keterbatasan saat ini {#current-limitation}

`rev()` yang diterapkan **setelah** adaptor saat ini tidak membawa serta
transformasi adaptor tersebut:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map hilang
```

`rev()` pada iterator yang belum diadaptasi (atau diterapkan **sebelum** `map`) bekerja sesuai harapan:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Bentuk yang sama memengaruhi setiap `DoubleEndedIterator` yang ditulis pengguna yang
`next_back`-nya merangkai metode pada `next_back()` milik iterator di dalamnya.
Mengikat hasil perantara ke variabel lokal beranotasi adalah cara kerja
(*workaround*) yang dapat diandalkan:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Lihat juga {#see-also}

- **[Komprehensi](/id/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}`, dan `gen{...}`.
- **[Fungsi generator](/id/docs/language/functions#generator-functions)** — `fn*` dan `async fn*` dengan `yield`.
- **[`core.collections`](/id/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set`, dan metode iterator koleksi.
