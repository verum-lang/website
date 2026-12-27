---
sidebar_position: 31
title: Destrukturisasi
description: "Destrukturisasi tuple, array, rekaman, dan bersarang pada let, penugasan, dan parameter."
locale: "id"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/id/docs/language/destructuring"
---

# Destrukturisasi {#destructuring}

Verum mengizinkan pola di sisi kiri pengikatan `let`,
penugasan, penugasan majemuk, dan parameter fungsi. Halaman ini
merupakan referensi tata bahasa dan semantik lengkapnya; untuk bentuk-bentuk polanya
sendiri, lihat [Pola](/id/docs/language/patterns).

Sifat bersama: di mana pun nama pengikatan valid, pola struktural
juga valid.

## Mulai cepat {#quick-start}

Destrukturisasi tuple, array berukuran tetap dengan `..`, varian `let ... else`, dan
rekaman bernama dalam satu program mandiri:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Destrukturisasi `let` {#destructuring-let}

### Tuple {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Abaikan komponen:
let (first, _, _, fourth) = four_tuple();

// Tuple berelemen tunggal memerlukan koma di akhir:
let (a,) = (5,);
```

Mendestrukturisasi tuple affine atau linear bernama yang dimiliki (termasuk parameter
fungsi, pola parsial seperti `let (key, _) = entry;`, dan alias tipe
transparan) memindahkan kepemilikan setiap komponen terikat secara langsung tanpa
kloning sambil memberhentikan (retire) komponen yang dilewati saat keluar cakupan di Tingkat 0
maupun Tingkat 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // memindahkan `first`; memberhentikan elemen kedua yang dilewati
    first
}
```

Tuple tak terbatas tetap disalin seperti biasa; mencoba memindahkan elemen affine atau
linear keluar melalui pinjaman yang didereferensikan akan ditolak.

### Array dan irisan (slice) {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // buang sisanya
let [.., last] = list;                      // ambil hanya yang terakhir
let [a, b, .., y, z] = list;                // awalan dan akhiran

// Ukuran pasti — anotasi menyatakan panjangnya:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Pemeriksaan panjang dan inisialisasi"}
**Panjangnya diperiksa.** Pola yang panjangnya tidak sesuai dengan
`[T; N]` menghasilkan `error<E400>: this pattern binds 2 element(s), but the
type is [_; 3]`.

Anotasi array berukuran tetap mempertahankan penginisialisasi, termasuk nilai
yang dikembalikan oleh pemanggilan fungsi.

Pola irisan adalah batas **bawah**, sehingga hanya kelebihan panjang yang menjadi kesalahan:
`[first, ..]`, `[.., last]` dan `[a, .., z]` terhadap `[Int; 3]` semuanya
valid, sedangkan `[a, b, c, d, ..]` menghasilkan `error<E400>: this pattern binds at
least 4 element(s), but the type is [_; 3]`.
:::

`..` dapat muncul **satu kali** per pola. `..tail` mengikat irisan
yang tersisa; `..` polos membuangnya.

### Rekaman {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // mengikat field bernama sama
let Point { x, y, .. } = origin();           // mengambil dua, membuang z
let Point { x: px, y: py, .. } = origin();   // mengganti nama saat mengikat
```

Destrukturisasi rekaman memerlukan jalur menuju tipenya:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Varian {#variants}

Destrukturisasi varian menggabungkan bentuk rekaman dan tuple. Karena
tipe jumlah multi-varian bersifat **refutable**, `let` polos ditolak —
gunakan `let ... else`, `if let`, atau `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // varian tuple refutable

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

`let` polos hanya sah untuk tipe varian-tunggal yang irrefutable.

## Penugasan destrukturisasi {#destructuring-assignment}

Pengikatan yang sudah ada di sebelah kiri dapat **ditugaskan ulang** dengan pola
yang sama:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // pertukaran paralel

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // penugasan posisi-array
```

Penugasan destrukturisasi rekaman menugaskan ulang variabel dapat-diubah
yang sudah ada yang dinamai oleh pola:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // menugaskan ulang `timeout` lokal
cfg.timeout = timeout;
```

### Penugasan majemuk dengan destrukturisasi {#compound-assignment-with-destructuring}

Operator majemuk berlaku per komponen:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Ketika destrukturisasi dapat gagal — pola yang refutable — gunakan `let else`
untuk memaksa cabang cadangan yang divergen:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// Blok `else` harus divergen (return, continue, break, panic, dll.)
```

Setelah `let else`, pengikatan berada dalam cakupan dan bertipe **yang dipersempit**:
`user: User` (bukan `Maybe<User>`).

Nilai sementara (scrutinee) pada `let ... else` dimiliki sepanjang pencocokan dan
di-drop secara bersih jika eksekusi memasuki blok `else` yang divergen
(termasuk saat unwind). Ketika pola `let ... else` mengekstrak field bersarang yang
dimiliki, affine, memiliki drop, atau generik dari nilai sementara yang sedang berakhir
atau scrutinee affine/linear (seperti muatan varian yang disimpan di dalam rekaman affine),
kepemilikan berpindah satu kali ke variabel lokal yang terikat tanpa melakukan double-drop
terhadap field yang diekstrak ataupun memicu kloning ilegal, sementara field saudara
yang tidak cocok atau dilewati di-drop satu kali saat keluar cakupan di Tingkat 0
maupun Tingkat 1 AOT.

## Rantai if-let {#if-let-chains}

Beberapa pola refutable dapat dirangkai dengan `&&` di dalam `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Pengikatan terakumulasi: `a` berada dalam cakupan saat mengevaluasi pola `b`,
dan keduanya berada dalam cakupan di dalam badan. Cabang `else` tidak melihat
**satu pun** dari keduanya.

`while let` bekerja dengan cara yang sama:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Destrukturisasi dalam `for` {#destructuring-in-for}

Variabel perulangan menggunakan tata bahasa pola lengkap:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Destrukturisasi dalam parameter fungsi {#destructuring-in-function-parameters}

Pola sebuah parameter dapat berupa pola **irrefutable** apa pun (tuple,
rekaman, array berukuran tetap):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Ditolak — varian dari tipe jumlah multi-varian bersifat refutable:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Pola pada parameter harus **irrefutable** — pola tersebut harus selalu
cocok. Pola yang refutable (seperti varian dari tipe jumlah multi-varian)
di posisi parameter adalah kesalahan kompilasi. Gunakan `match` di dalam
badan sebagai gantinya ketika Anda memerlukan bentuk yang refutable.

## Sisa dan pengabaian {#rest-and-ignore}

| Konstruksi | Pada tuple/array   | Pada rekaman        |
|------------|--------------------|---------------------|
| `_`        | abaikan satu slot  | abaikan satu field  |
| `..`       | abaikan bagian tengah | abaikan sisanya  |
| `..name`   | ikat sisa sebagai irisan | — (tidak valid pada rekaman) |

```verum
let [_, _, x, ..] = items;             // abaikan dua pertama, ikat yang ketiga
let [a, _, b, _, c] = five_slot();     // lewati slot genap
let Point { x, .. } = pt;              // rekaman menggunakan .. untuk melewati
```

## Pola bersarang {#nested-patterns}

Pola dapat bersarang hingga kedalaman berapa pun:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Destrukturisasi, penugasan, dan `let else` semuanya mendukung bentuk bersarang.

## Atribut pada pola {#attributes-on-patterns}

Pola parameter fungsi dapat membawa atribut yang valid untuk parameter seperti
`@unused`, `@noescape`, atau `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Atribut yang menargetkan fungsi atau tipe seperti `@must_use` dan `@cold`
melekat pada deklarasi fungsi atau tipe alih-alih pada masing-masing
parameter (`W0401`) atau pengikatan `let` (pernyataan `let` tidak menerima
atribut di antara `let` dan polanya).

## Tata bahasa {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* rekaman *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — tata bahasa pola dan cabang match.
- **[Pola Aktif](/id/docs/language/active-patterns)** — pencocok pola
  yang didefinisikan pengguna.
- **[Sintaks](/id/docs/language/syntax)** — ekspresi dan pernyataan.
