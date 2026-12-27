---
sidebar_position: 26
title: Komprehensi
description: "Komprehensi list, stream, map, set, dan generator dengan sintaks klausa terpadu."
locale: "id"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/id/docs/language/comprehensions"
---

# Komprehensi {#comprehensions}

Verum memiliki lima bentuk komprehensi yang semuanya berbagi tata bahasa
klausa yang sama. Satu-satunya hal yang membedakannya adalah **wadah** —
apa yang dihasilkan oleh ekspresi tersebut.

| Bentuk                            | Sintaks                                | Tipe hasil          |
|-----------------------------------|----------------------------------------|---------------------|
| Komprehensi list                  | `[expr for p in iter …]`               | `List<T>`           |
| Komprehensi stream                | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Komprehensi map                   | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Komprehensi set                   | `set{expr for p in iter …}`            | `Set<T>`            |
| Ekspresi generator                | `gen{expr for p in iter …}`            | `Iterator<T>` eksistensial (`some I: Iterator<Item = T>`) |

Tata bahasa klausanya dipakai bersama:

```text
for pattern in iterable         // mengambil elemen
let pattern [: Type] = expr     // mengikat nilai perantara
if condition                    // menyaring (filter)
```

Klausa dalam jumlah berapa pun dapat dirangkai, dalam urutan apa pun, setelah `for` pertama.

List, array berukuran tetap, map, atau set yang dievaluasi secara eager dapat menyimpan referensi. Setiap referensi mempertahankan masa hidup penyimpanan yang ditunjuknya, termasuk ketika klausa `let` memberinya nama baru. Sebuah fungsi dapat mengembalikan referensi ke irisan (slice) masukan selama pemanggil mempertahankan irisan tersebut tetap hidup. Referensi ke variabel lokal atau ke nilai per iterasi berakhir ketika pemiliknya keluar dari cakupan.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## List — `[expr for ... ]` {#lists-expr-for}

Komprehensi list dievaluasi secara eager. Hasil bakunya adalah `List<T>`. Ketika tipe yang diharapkan adalah array berukuran tetap, satu rentang setengah-terbuka tanpa filter dapat menetapkan panjang pastinya. Sebagai contoh, `let sequence: [Int; 3] = [i for i in 1..4];` menyimpan 1, 2, dan 3. Rentang `0..N` juga cocok dengan `[T; N]` ketika `N` adalah parameter konstanta yang sama. Batas waktu jalan atau filter tidak dapat menetapkan panjang array.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Kompilator menyatukan (unifies) tipe ekspresi untuk menentukan tipe elemen;
beri anotasi pada pengikatan target untuk menghilangkan ambiguitas jika inferensi gagal.

## Stream — `stream[expr for ...]` {#streams-stream-expr-for}

Sintaks komprehensi malas berbasis tarikan (pull-based) (juga menerima `yield` eksplisit, seperti pada `stream[yield n for n in source]`). Ekspresi ini lolos pemeriksaan tipe sebagai `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Batasan saat ini pada komprehensi stream[...]"}
Pada pemeriksa tipe saat ini, komprehensi `stream[...]` menghasilkan tipe generik `Stream<T>`, yang belum mengekspos kombinator `StreamExt` (`take`, `collect`, `next`, …) maupun implementasi `Iterator` secara langsung:

- Memanggil `.collect()`, `.take()`, atau `.next()` pada nilai `stream[...]` ditolak dengan `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Melakukan iterasi pada nilai `stream[...]` dengan `for` ditolak dengan `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Untuk stream asinkron yang dapat dijalankan dengan kombinator (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), bangun stream konkret menggunakan konstruktor `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) serta protokol `Stream` / `StreamExt`.
:::

Komprehensi stream menerima sumber apa pun yang dapat diiterasi atau `Stream<T>`, seperti baris-baris dari teks:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Lihat [`stdlib/async`](/id/docs/stdlib/async) untuk kombinator `Stream` dan `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Map — `{key: val for ... }` {#maps-key-val-for}

Menghasilkan `Map<K, V>`. Dibedakan dari literal map oleh kata kunci `for`
setelah ekspresi nilai.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Tukar kunci/nilai:
let inverse = {v: k for (k, v) in original};
```

Ekspresi kunci dievaluasi terlebih dahulu, kemudian nilainya; kunci duplikat
mengikuti perilaku map yang terdokumentasi (lihat [`stdlib/collections`](/id/docs/stdlib/collections)).

## Set — `set{expr for ... }` {#sets-set-expr-for}

Awalan `set` membedakannya dari blok dan literal map. Menghasilkan
`Set<T>`.

```verum
// `split_once` menjawab `Maybe<(Text, Text)>` — kedua bagian di tiap sisi
// pemisah. Tidak ada `Text.after_at`.
//
// Sebuah klausa adalah `if <expression>`, `let <pattern> = <expression>`, atau
// `for` lain (tata bahasa: `comprehension_clause`). Tidak ada `if let`: penjaga
// dan pengikatan adalah dua klausa, dalam urutan tersebut.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Klausa let harus irrefutable — klausa ini tidak memfilter"}

Klausa `let` komprehensi mengikat satu kali per baris dan harus selalu cocok.
Menulis pola varian berkualifikasi yang refutable seperti
`let Maybe.Some((_, domain)) = email.split_once(&"@")` ditolak pada
waktu kompilasi dengan `error<E429>: a qualified variant pattern cannot bind
in a comprehension's 'let' clause — the clause binds once per row and
must always match`.

Filter dengan klausa `if` terlebih dahulu, lalu ikat dengan `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` memfilter lebih dulu, lalu `let` mengikat nilai yang cocok.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Generator — `gen{expr for ... }` {#generators-gen-expr-for}

Bentuk wadah yang paling malas — tanpa materialisasi, tanpa perpipaan
stream, hanya protokol iterator. Ekspresi `gen{…}` dievaluasi menjadi
`Generator<T>`; sebuah fungsi dapat mengembalikannya dengan nama konkret
tersebut atau menyembunyikannya di balik sintaks tipe kembalian eksistensial
kanonis `some I: Iterator<Item = T>` (tata bahasa juga menerima
`implement Protocol` dan `impl Protocol` untuk tipe protokol statis,
sedangkan `some` adalah bentuk eksistensial yang idiomatis; lihat
[Generik → Tipe eksistensial](/id/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Konsumsi generator melalui protokol iterator (atau sembunyikan di balik
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Batasan saat ini pada ekspresi gen{...}"}
Meskipun `core.async.generator.Generator<T>` mengimplementasikan `Iterator`,
tipe generik `Generator<T>` yang disimpulkan untuk ekspresi `gen{...}` belum
menghubungkan pemanggilan metode `Iterator` di pemeriksa tipe: memanggil
`.collect()` atau `.next()` menghasilkan `error<E400>` dan menjalankannya dengan
`for` menghasilkan `error<E405>`. Untuk iterator malas yang dapat dijalankan, gunakan
konstruktor di `core.async.generator` (`Generator.from_fn`,
`generator_from_fn`, `generator_unfold`, `generator_range`,
`generator_repeat`, `generator_successors`) atau definisikan fungsi generator (`fn*`).
:::

Satu catatan parser: langsung di posisi yang dapat diiterasi (`for v in gen{…}`),
tanda `{` terbaca sebagai badan perulangan — ikat generator ke `let` terlebih dahulu,
atau beri tanda kurung `(gen{…})`. Ini adalah aturan disambiguasi yang sama dengan
literal rekaman di dalam kondisi `if`.

Ekspresi generator adalah cara paling sederhana untuk mengembalikan iterator
tanpa mendefinisikan tipe iterator bernama. Untuk iterator berkeadaan — yang
memiliki titik `yield` — definisikan fungsi generator (`fn*`) sebagai gantinya. Lihat
**[Generator dalam fungsi](/id/docs/language/functions#generator-functions)**.

## Detail klausa {#clauses-in-detail}

### Klausa `for` {#for-clause}

Komprehensi list menggunakan iterator dan tipe item yang sama dengan perulangan `for`. Mengiterasi list yang dipinjam meminjamkan setiap elemen, sehingga ekspresi dapat memeriksa field-nya sementara pemanggil tetap mempertahankan list tersebut.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Beberapa klausa `for` bersarang (yang paling kiri adalah yang terluar):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Produk Kartesian dari xs × ys
```

### Klausa `let` {#let-clause}

Mengikat nilai perantara — menghindari penghitungan ulang suatu nilai di badan dan
klausa berikutnya:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Klausa `if` {#if-clause}

Menyaring. Berjalan setelah seluruh klausa `for`/`let` sebelumnya berada dalam cakupan:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // cakram berjari-jari r
```

## Literal stream {#stream-literals}

Selain komprehensi, stream memiliki sintaks **literal** untuk bentuk-bentuk
umum:

```verum
let fives  = stream[5, 5, 5, ...];       // siklus tak hingga dari 5
let nats   = stream[0, 1, 2, ...];       // pola terdeteksi: 0, 1, 2, 3, ...
let counts = stream[0..];                // rentang menaik tak hingga
let lazy_r = stream[0..100];             // malas [0, 100)
let inc    = stream[0..=100];            // malas [0, 100]
```

Literal stream diterima oleh parser (`stream_literal_expr`) dan
memiliki penurunan (lowering) ke VBC (bytecode Verum), meskipun inferensi tipe mandiri untuk literal stream
saat ini memerlukan konteks tipe tambahan. Untuk stream yang dapat dijalankan,
gunakan konstruktor di `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; lihat [`stdlib/async`](/id/docs/stdlib/async)).

## Pola stream {#stream-patterns}

Pasangan dari literal dan komprehensi stream adalah **pencocokan pola**
pada awalan stream:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` adalah pengenal yang menangkap sisa stream (tetap
malas). `stream[...all]` mengikat seluruh stream tanpa mengonsumsinya.

Pola stream mengonsumsi elemen secara **malas**: `stream[a, b, ...rest]`
menarik tepat dua nilai dan membiarkan `rest` tetap tersedia untuk
iterasi lebih lanjut.

## Desugaring (bagi yang ingin tahu) {#desugaring-for-the-curious}

Sebuah komprehensi setara dengan pemanggilan bersarang pada protokol iterator
yang mendasarinya. Sebagai contoh:

```verum
[f(x) for x in xs if p(x)]
```

mengalami desugaring menjadi:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Kompilator memancarkan bentuk bersarang tersebut secara langsung untuk wadah
non-list: `Stream`, `Map`, `Set`, dan `some I: Iterator` eksistensial. Tidak ada
`List` perantara yang dialokasikan.

## Kapan memilih yang mana {#when-to-choose-which}

| Jika Anda membutuhkan                                   | Gunakan                 |
|----------------------------------------------------------|-------------------------|
| Koleksi di memori sekarang juga                          | **komprehensi list**    |
| Masukan tak hingga atau mahal                            | **komprehensi stream**  |
| Struktur pencarian yang dikunci oleh kunci terhitung     | **komprehensi map**     |
| Deduplikasi                                              | **komprehensi set**     |
| Iterator untuk diteruskan ke kombinator lain             | **ekspresi generator**  |

## Tata bahasa {#grammar}

Dari [referensi tata bahasa](/id/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — destrukturisasi dalam klausa `for`/`let`.
- **[Fungsi → generator](/id/docs/language/functions#generator-functions)** — bentuk `fn*`.
- **[`stdlib/async`](/id/docs/stdlib/async)** — API `Stream`.
- **[`stdlib/collections`](/id/docs/stdlib/collections)** — `List`, `Map`, `Set`.
