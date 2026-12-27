---
sidebar_position: 2
title: Kata Kunci
description: Referensi 3 tingkat lengkap untuk kata kunci tercadang, tidak dapat diikat, dan kontekstual di Verum.
locale: "id"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/id/docs/reference/keywords"
---

# Kata Kunci {#keywords}

Verum menjaga tata bahasa intinya tetap ringkas sembari memberi ruang bagi
pengidentifikasi sehari-hari. Memahami kata mana yang dapat Anda gunakan sebagai
nama variabel bergantung pada **tiga tingkat**:

1. **Kata kunci tercadang inti (3)** — `let`, `fn`, `is`. Tercadang di mana saja.
2. **Ditolak pada posisi pengikatan (51 tambahan; total 54 tidak dapat diikat)** —
   token yang tidak dapat diikat sebagai variabel biasa dalam `let <name> = ...`,
   parameter fungsi, atau pengikatan pola (`45` kata kunci `E071` tambahan
   ditambah `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **Kata kunci kontekstual** — kata yang membawa makna khusus hanya pada
   slot tata bahasa tertentu dan tetap menjadi pengidentifikasi yang valid di
   tempat lain.

```verum
// Tingkat 1 & Tingkat 2 — ditolak pada posisi pengikatan
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tingkat 3 — kata kunci kontekstual yang dapat digunakan sebagai variabel biasa
let protocol = 6;        // valid
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="Pencocokan seluruh token"}
Kata kunci dicocokkan sebagai token utuh. Pengidentifikasi yang lebih panjang
yang diawali dengan kata kunci — seperti `fn_pointer`, `is_valid`, `view_id`,
atau `match_count` — merupakan pengidentifikasi biasa di mana saja.
:::

---

## Mulai cepat {#quick-start}

Lihat tiga kata kunci tercadang inti Verum (`let`, `fn`, `is`) bersama
pencocokan tipe-jumlah dan pengidentifikasi kontekstual (`status`, `ready`):

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tingkat 1 — Kata kunci tercadang inti (3) {#tier-1-core-reserved-keywords-3}

Ketiga token ini membentuk tulang punggung struktural sintaks Verum dan **tidak
pernah** boleh muncul sebagai pengidentifikasi di posisi mana pun:

| Kata Kunci | Peran |
|---|---|
| `let` | Pengikatan variabel dan pola (`let x = ...;`). |
| `fn` | Definisi fungsi dan generator (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | Pemisah definisi tipe terpadu (`type T is ...;`) dan operator uji pola (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // valid — hanya pencocokan token utuh
let is_ready = true;        // valid
```

---

## Tingkat 2 — Ditolak pada posisi pengikatan (51 tambahan; total 54 tidak dapat diikat) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

Selain `let`, `fn`, dan `is`, parser aktif
(`crates/verum_fast_parser/src/pattern.rs`) menolak **51 token tambahan** pada
posisi pengikatan variabel (`let <name> = ...`, parameter fungsi, dan pengikatan
pola destrukturisasi), sehingga totalnya menjadi **54 pengidentifikasi yang
tidak dapat diikat**.

### 45 kata kunci `E071` tambahan {#45-additional-e071-keywords}

Mencoba mengikat salah satu dari 45 kata berikut (atau 3 kata kunci Tingkat 1
di atas — **total 48 kata `E071`**) gagal dengan
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`:

| Kategori | Kata Kunci |
|---|---|
| **Alur kendali (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **Pengikatan, cast & pola (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **Deklarasi & visibilitas (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **Asinkron, galat & pembersihan (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **Keamanan, FFI & injeksi (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **Tipe, linearitas & rekursi (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **Verifikasi & staging (3)** | `decreases`, `quote`, `lift` |

:::warning{title="Kata bahasa Inggris sehari-hari yang memicu E071"}
Waspadai kata benda dan kata sifat bahasa Inggris singkat pada tabel di atas
saat menamai variabel atau pengikatan perulangan: `view`, `checked`, `match`,
`in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`,
`quote`, `linear`, `unknown`, serta seluruh kata kunci alur kendali (`if`,
`else`, `for`, `while`, `loop`, `break`, `continue`, `return`) gagal dengan
`E071` pada posisi pengikatan. Ganti namanya dengan kata benda deskriptif atau
akhiran (misalnya `view_slice`, `is_checked`, `entry`, `kind`).
:::

### 6 token pengikatan, literal, dan penerima khusus {#6-special-binding-literal-and-receiver-tokens}

Enam token lexer tambahan tidak dapat diikat sebagai variabel biasa karena
memiliki makna pola, literal, atau penerima khusus:

| Token | Mengapa tidak dapat mengikat variabel biasa |
|---|---|
| `mut` | Pengubah pengikatan dapat diubah (`let mut x = 1;`); memerlukan pengidentifikasi setelahnya. |
| `ref` | Pengubah pengikatan berdasarkan referensi (`let ref x = v;`); memerlukan pengidentifikasi setelahnya. |
| `true` | Literal boolean; diurai sebagai pola literal alih-alih pengikatan variabel. |
| `false` | Literal boolean; diurai sebagai pola literal alih-alih pengikatan variabel. |
| `self` | Nilai penerima metode dan segmen jalur modul saat ini; bukan pola pengikatan `let`. |
| `Self` | Tipe pengimplementasi di dalam blok `protocol` dan `implement`; bukan pola pengikatan `let`. |

```verum
// Keenamnya gagal pada posisi pengikatan `let` biasa:
// let mut = 1;     // mengharapkan nama pengikatan setelah `mut`
// let ref = 1;     // mengharapkan nama pengikatan setelah `ref`
// let true = 1;    // pola literal refutable (E429)
// let self = 1;    // `self` tak terduga dalam pola
// let Self = 1;    // `Self` tak terduga dalam pola
```

---

## Tingkat 3 — Kata kunci kontekstual {#tier-3-contextual-keywords}

Kata kunci kontekstual mengambil makna kata kuncinya hanya pada slot tata bahasa
yang mengharapkannya. Kata kunci ini terbagi menjadi dua kelompok: token lexer
khusus yang diterima oleh parser pola sebagai nama pengikatan, dan
pengidentifikasi kontekstual khusus-parser yang merupakan token `Ident` biasa
bagi lexer.

### Kata kunci lexer kontekstual (58 token) {#contextual-lexer-keywords-58-tokens}

Ke-58 token ini dideklarasikan di `crates/verum_lexer/src/token.rs` dan diterima
pada posisi pengikatan oleh `crates/verum_fast_parser/src/pattern.rs`:

| Kelompok | Kata Kunci |
|---|---|
| **Visibilitas (2)** | `internal`, `protected` |
| **Modul & deklarasi (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **Pengubah & staging (4)** | `pure`, `volatile`, `meta`, `stage` |
| **Asinkron, aliran & komprehensi (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **Kontrak & verifikasi (4)** | `requires`, `ensures`, `invariant`, `result` |
| **DSL pembuktian & kuantor (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **Taktik pembuktian bawaan (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="Catatan posisi ekspresi untuk pembuka pernyataan dan klausa"}
Meskipun seluruh 58 token di atas lolos penguraian pola di `pattern.rs`,
sebagian pembuka deklarasi dan klausa — `await`, `axiom`, `corollary`,
`implement`, `lemma`, `module`, `provide`, `pure`, `theorem`, dan `using` —
**tidak** diurai sebagai ekspresi primer telanjang, sementara `spawn`, `yield`,
`forall`, dan `exists` memulai bentuk ekspresinya saat muncul di awal
ekspresi. Hindari penggunaan 14 kata tersebut sebagai nama variabel lokal; nama
kontekstual sehari-hari seperti `protocol`, `context`, `meta`, `result`,
`layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`,
`select`, `nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`,
`proof`, `ring`, `auto`, dan `requires` berfungsi dengan baik baik sebagai
pengikatan maupun ekspresi.
:::

Catatan mengenai token kontekstual utama:

- **`cog`**: kata kunci modul akar kanonis (`cog.math.Vector`, `public(cog)`).
  Lexer juga menerima `crate` sebagai alias kompatibilitas yang menghasilkan
  token `TokenKind::Cog` yang sama, meskipun `cog` adalah ejaan kanonis Verum.
- **`link`**: sinonim yang diterima untuk `mount` dalam `mount_stmt`; utamakan
  `mount` pada kode baru.
- **`layer`**: mengelompokkan pernyataan `provide` menjadi lapisan konteks yang
  dapat dikomposisikan (`layer AppLayer { provide Db = db; }`,
  `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: pengubah tipe pointer untuk I/O terpetakan memori
  (`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: awalan komprehensi dan aliran (`set{x for x in xs}`,
  `gen{x for x in xs}`, `stream[0..100]`); dapat digunakan sebagai
  pengidentifikasi biasa selama tidak diikuti oleh `{` atau `[`.
- **`select`, `nursery`, `calc`**: merupakan bentuk ekspresi jika diikuti oleh
  `{` (atau opsi dan `{`), dan menjadi pengidentifikasi biasa dalam kasus lain
  (misalnya `select(fd)`).
- **`result`**: merujuk pada nilai kembalian di dalam pascakondisi `ensures`,
  dan tetap menjadi nama variabel lokal yang sah di tempat lain.

### Pengidentifikasi kontekstual khusus-parser {#parser-only-contextual-identifiers}

Kata-kata ini adalah **pengidentifikasi biasa** (`TokenKind::Ident`) bagi lexer.
Parser memeriksanya berdasarkan ejaan hanya pada satu posisi sintaksis
tertentu, sehingga kata-kata ini merupakan nama variabel, parameter, dan fungsi
yang sepenuhnya bebas di mana saja selain posisi tersebut:

| Kata | Slot tata bahasa tempat kata ini berperan sebagai kata kunci |
|---|---|
| `default` | Pengubah item yang dapat ditimpa di dalam blok `implement` (`default fn fmt(&self) -> Text`). |
| `codata` | Definisi tipe koinduktif bergaya rekaman (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | Alias kontekstual untuk `implement` dalam tipe protokol statis (`fn f(x: impl Display)`). |
| `biased` | Ekspresi `select` berurutan prioritas (`select biased { ... }`). |
| `on_cancel` | Penangan pembatalan yang dilampirkan pada blok `nursery` (`nursery { ... } on_cancel { ... }`). |
| `tactic` | Deklarasi taktik pembuktian kustom (`tactic my_tactic(...) { ... }`). |
| `from` | Sumber premis atau saksi dalam `obtain`, `corollary`, dan kontrak teorema. |
| `given` | Klausa hipotesis dalam deklarasi `theorem` dan `lemma`. |
| `ghost` | Awalan klausa kontrak khusus-pembuktian yang dihapus pada deklarasi `theorem` dan `lemma`. |
| `some` | Awalan tipe eksistensial (`some I: Iterator<Item = Int>`). |
| `dyn` | Awalan tipe objek protokol dinamis (`dyn Display`). |
| `universe` | Parameter tingkat semesta dalam generik (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | Semesta tipe (`Type`, `Type(0)`, `Type(u)`) dan anotasi *kind* (`F: Type -> Type`). |
| `Prop` | Semesta proposisi tak relevan bukti (*proof-irrelevant*) (`Prop : Type(1)`). |
| `Level` | Anotasi *kind* tingkat semesta (`u: Level`). |
| `max` | Maksimum tingkat semesta (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // pengidentifikasi biasa di luar `implement`
let tactic = "greedy";  // pengidentifikasi biasa di luar deklarasi taktik
let from = 0;           // pengidentifikasi biasa di luar klausa pembuktian
```

---

## Token varian pendahuluan bawaan (4) {#built-in-prelude-variant-tokens-4}

Empat nama varian pendahuluan huruf besar juga di-lex sebagai token khusus di
`crates/verum_lexer/src/token.rs` sehingga pola dan ekspresi `Maybe<T>` serta
`Result<T, E>` dapat diurai langsung tanpa ambiguitas:

```
Some    None    Ok    Err
```

Secara keseluruhan, enum `TokenKind` milik lexer mendefinisikan **116** token
kata kunci dan varian: **3** tercadang inti + **51** tidak dapat diikat
tambahan + **58** kata kunci lexer kontekstual + **4** token varian
pendahuluan.

---

## Token yang bukan kata kunci {#tokens-that-are-not-keywords}

Beberapa simbol dan kata yang akrab dari bahasa lain **bukan** merupakan kata
kunci di Verum:

- **`!`**: token operator (NOT logis dalam ekspresi) dan tipe *never/bottom* pada
  posisi tipe (`fn diverge() -> !`). Verum tidak memiliki makro berakhiran `!`.
- **`null`**: bukan kata kunci. Gunakan `Maybe.None` pada kode yang aman, atau
  `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` untuk pointer
  mentah.
- **`Pi`**: bukan kata kunci. Fungsi dependen ditulis sebagai deklarasi `fn`
  biasa (`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: tidak didukung dalam ekspresi tingkat semesta (gunakan
  `max(u, v)`).
- **`struct`, `enum`, `trait`**: bukan kata kunci Verum — Verum menggunakan
  definisi terpadu `type Name is ...;` (`type Point is { ... };`,
  `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## Referensi tata bahasa {#grammar-reference}

Produksi kata kunci yang otoritatif berada dalam spesifikasi
[Tata Bahasa (EBNF)](/id/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## Lihat juga {#see-also}

- **[Tata Bahasa (EBNF)](/id/docs/reference/grammar-ebnf)** — produksi leksikal dan sintaksis lengkap.
- **[Sintaks](/id/docs/language/syntax)** — tur terpandu mengenai sintaks Verum.
- **[Operator](/id/docs/reference/operators)** — presedensi dan asosiatifitas operator.
- **[Fungsi Bawaan](/id/docs/reference/builtins)** — fungsi yang disediakan kompilator tanpa `!`.
