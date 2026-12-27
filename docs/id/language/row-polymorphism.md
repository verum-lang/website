---
sidebar_position: 10
title: Polimorfisme Baris
description: "Sintaks tipe rekaman terbuka, pembaruan rekaman fungsional, dan keterbatasan pemeriksaan tipe saat ini."
locale: "id"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/id/docs/language/row-polymorphism"
---

# Polimorfisme Baris {#row-polymorphism}

> **Ringkasan.** **Tipe** rekaman terbuka `{ x: Int | r }` — "sebuah rekaman dengan
> setidaknya `x: Int`, di mana `r` mewakili sisanya" — merupakan bagian dari
> tata bahasa dan dapat diurai pada posisi tipe. Pemeriksa tipe **belum**
> menegakkan batasan baris: sebuah rekaman tanpa `x` tetap diterima di tempat yang
> mensyaratkannya. Paruh tingkat ekspresi (literal rekaman anonim,
> pembaruan pipe-splat, dan predikat lacks) belum diimplementasikan.

:::warning{title="Keterbatasan pemeriksaan tipe saat ini"}
Setiap keterbatasan dalam tabel di bawah ini dapat direproduksi secara langsung dengan menjalankan
`verum check` pada cuplikan terkait di halaman ini. Baca tabel status
sebelum mengandalkan tipe rekaman terbuka untuk keamanan struktural.
:::

## Mulai cepat {#quick-start}

Gunakan proyeksi protokol sempit saat ini untuk menerima rekaman apa pun yang memaparkan bidang bersama sementara rekaman terbuka polimorfik baris terus dimatangkan:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

## Gagasan dasar {#the-idea}

Sebuah tipe rekaman tertutup `{ x: Int, y: Int }` menamai tepat dua bidang. Sebuah
rekaman **terbuka**, `{ x: Int | r }`, dimaksudkan untuk menyatakan "setidaknya `x: Int`; `r`
menangkap apa pun selain itu yang ada di sana", sehingga satu fungsi melayani setiap rekaman
yang membawa bidang-bidang yang benar-benar dibacanya:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Itulah rancangannya. Bagian berikut menjelaskan posisi implementasinya saat ini.

## Yang dapat diurai dan berfungsi {#what-parses-and-works}

**Tipe rekaman terbuka dalam tanda tangan.** `grammar/verum.ebnf` (produksi `record_type`) memberikan

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

sehingga `{ x: Float, y: Float | r }` sah secara tata bahasa pada posisi tipe mana pun, dan
pengurai membangunnya (`TypeKind::Record { fields, row_var }`). Sebuah fungsi yang
dideklarasikan dengan cara itu terkompilasi, dan sebuah `Point` yang diteruskan kepadanya diterima.

Perhatikan bahwa tata bahasa menerima **satu** variabel baris, bukan daftar: `{ x: Int | r, s }`
bukan bagian dari bahasa.

**Pembaruan rekaman, dengan penulisan koma.** Pembaruan fungsional tersedia —
`field_inits` diakhiri dengan `'..' , expression` opsional:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b berasal dari base
```

Ini mensyaratkan **tipe bernama** di depan dan **koma** sebelum `..`.

## Keterbatasan saat ini {#current-limitations}

**Tipe rekaman terbuka tidak membatasi apa pun.** Keduanya berikut diterima:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // diterima — benar
dist(Only { z: 1.0 });            // JUGA diterima — belum ditolak
```

Pemanggilan kedua meneruskan rekaman yang tidak memiliki `x` maupun `y`. Tipe baris
saat ini berupa sintaks tanpa pemeriksaan, sehingga mendokumentasikan maksud alih-alih
menegakkannya.

**Literal rekaman anonim tidak ada.** `record_expr = path , '{' ,
field_inits , '}'` mensyaratkan tipe bernama, sehingga

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

tanda kurung kurawal diurai sebagai **blok**, dan `a` sebagai ekspresi.

**Sintaks pipe-splat bukan pembaruan rekaman.** Menulis `{ a: 5 | ..base }`
dengan tipe bernama di depan diurai sebagai *bitwise OR* dari `5` dengan
*rentang* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Gunakan penulisan koma (`P { a: 5, ..base }`) yang ditunjukkan di atas.

**Predikat lacks menghasilkan galat penguraian.** `where r # y` tidak ada dalam
tata bahasa maupun pengurai:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Status {#status}

| Fitur | Status | Perilaku |
|---|---|---|
| Tipe rekaman terbuka terurai (`{ x: T \| r }`) | **Berfungsi** | diterima dalam tanda tangan tipe |
| Tipe rekaman terbuka *diperiksa* | **Belum diimplementasikan** | rekaman yang tidak memiliki bidang yang disebutkan tetap diterima |
| Pembaruan rekaman `P { a: 5, ..base }` | **Berfungsi** | terkompilasi dengan 0 galat |
| Literal rekaman anonim `{ a: 1 }` | **Belum diimplementasikan** | `E100` — diurai sebagai blok |
| Pipe-splat `{ a: 5 \| ..base }` | **Belum diimplementasikan** | diurai sebagai bitwise-or dengan rentang |
| Predikat lacks `where r # y` | **Belum diimplementasikan** | galat penguraian `E032` |
| Dua variabel baris `{ x: T \| r, s }` | **Tidak ada dalam tata bahasa** | hanya satu variabel baris |
| Pengiriman protokol berbasis baris | **Belum diimplementasikan** | — |

## Lihat juga {#see-also}

- [Tipe](./types.md) — rekaman dan bentuk tertutupnya.
- [Generik](./generics.md) — parameter tipe.
- [Referensi tata bahasa — Tipe](../reference/grammar-ebnf.md#2-7-types) —
  produksi `record_type` formal, yang menjadi otoritas di sini.
