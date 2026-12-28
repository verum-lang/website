---
sidebar_position: 5
title: Menulis parser dari nol
description: "Parsing bergaya kombinator dengan irisan &Text dan hasil bertipe penyempurnaan."
locale: "id"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/id/docs/tutorials/parser"
---

# Menulis parser dari nol {#write-a-parser-from-scratch}

**Waktu: 45 menit. Prasyarat: [Tur bahasa](/id/docs/getting-started/tour),
[Pola](/id/docs/language/patterns).**

Kita akan membangun parser untuk bahasa ekspresi kecil:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Sepanjang jalan kita akan:

- Merepresentasikan parser sebagai tipe fungsi `fn(&Text, Int) -> Maybe<(T, Int)>`
  dengan kursor berupa offset bita UTF-8.
- Membangun kombinator (`map`, `alt`, `seq`, `many`, `opt`).
- Mengekspor hierarki modul `parser` yang bersih.
- Menambahkan uji unit dan uji properti di bawah `tests/` serta sebuah REPL kecil.

## 1. Tipe-tipe dan akar modul {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Parser mengonsumsi masukan mulai pada offset bita UTF-8 `pos` dan
/// mengembalikan `Maybe.Some((value, new_pos))` atau `Maybe.None` jika tidak cocok.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST kita.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Galat parse membawa posisi bita + deskripsi yang diharapkan.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` mengekspor ulang permukaan publik modul `parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Kombinator atomik {#2-atomic-combinators}

`Text.len()` mengembalikan panjang dalam bita UTF-8, `Text.char_at(byte_pos)`
mendekode skalar pada batas bita UTF-8 (mengembalikan `Maybe.None` di
akhir masukan atau di tengah *codepoint*), `Char.len_utf8()` memberikan lebar
bitanya, dan `Text.slice(start, end)` memotong berdasarkan rentang bita. Menjaga `pos`
tetap konsisten dalam bita UTF-8 membuat setiap kombinator valid pada sembarang
masukan Unicode.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Cocokkan tepat satu karakter.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Cocokkan karakter apa pun yang memenuhi predikat.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Cocokkan deretan spasi putih (boleh kosong).
public fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while let Maybe.Some(ch) = input.char_at(p) {
            if !ch.is_whitespace() { break; }
            p += ch.len_utf8();
        }
        Maybe.Some(((), p))
    }
}

/// Cocokkan kata kunci tertentu (pencocokan persis tak-kosong).
public fn keyword(k: &Text) -> Parser<Text> {
    let k = k.clone();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && input.slice(pos, end) == k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Parser angka {#number-parser}

Tambahkan `number` ke `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Tanda opsional
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Digit sebelum titik desimal
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Titik desimal opsional + digit tambahan
        if input.char_at(p) == Maybe.Some('.') {
            p += 1;
            while let Maybe.Some(c) = input.char_at(p) {
                if !c.is_ascii_digit() { break; }
                p += c.len_utf8();
            }
        }

        let text = input.slice(start, p);
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Kombinator untuk kombinator {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Ubah nilai hasil parse.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Coba `a`; jika gagal, coba `b` di posisi yang sama.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Urutan: jalankan `a`, lalu `b` pada posisi akhirnya.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Urutan, hanya menyimpan nilai kiri.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Urutan, hanya menyimpan nilai kanan.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Nol-atau-lebih.
public fn many<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, mut pos| {
        let mut out = [];
        loop {
            match p(input, pos) {
                Maybe.Some((v, new_pos)) => {
                    out.push(v);
                    pos = new_pos;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((out, pos))
    }
}

/// Satu-atau-lebih.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Opsional.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Apit dengan token, buang pengapitnya.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Parse `p` yang dipisahkan oleh `sep`, minimal sekali.
public fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}
```

## 4. Tata bahasa {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Ekspresi: term ((+|-) term)*
public fn expr() -> Parser<Expr> {
    let add_op = map(right(whitespace(), char('+')), |_| "add");
    let sub_op = map(right(whitespace(), char('-')), |_| "sub");
    let op     = alt(add_op, sub_op);

    move |input, pos| {
        let (first, mut p) = term()(input, pos)?;
        let mut acc = first;
        loop {
            let ws = whitespace()(input, p).unwrap();
            p = ws.1;
            match op(input, p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = term()(input, np)?;
                    acc = match which.as_str() {
                        "add" => Expr.Add { left: Heap.new(acc), right: Heap.new(rhs) },
                        "sub" => Expr.Sub { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Suku: factor ((*|/) factor)*
public fn term() -> Parser<Expr> {
    move |input, pos| {
        let (first, mut p) = factor()(input, pos)?;
        let mut acc = first;
        loop {
            let (_, ws_p) = whitespace()(input, p).unwrap();
            let mul_op = char('*');
            let div_op = char('/');
            match alt(map(mul_op, |_| "mul"), map(div_op, |_| "div"))(input, ws_p) {
                Maybe.Some((which, np)) => {
                    let (rhs, rp) = factor()(input, np)?;
                    acc = match which.as_str() {
                        "mul" => Expr.Mul { left: Heap.new(acc), right: Heap.new(rhs) },
                        "div" => Expr.Div { left: Heap.new(acc), right: Heap.new(rhs) },
                        _     => unreachable(),
                    };
                    p = rp;
                }
                Maybe.None => break,
            }
        }
        Maybe.Some((acc, p))
    }
}

/// Faktor: number | '(' expr ')'
public fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if input.char_at(p1) == Maybe.Some('(') {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Tingkat atas: parse masukan penuh; kembalikan galat dengan posisi bita jika gagal.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Konsumsi spasi putih ekor
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input" })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression" }),
    }
}
```

## 5. Evaluator untuk AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount super.types.Expr;

public fn eval(e: &Expr) -> Float {
    match e {
        Expr.Num(n) => *n,
        Expr.Add { left, right } => eval(left) + eval(right),
        Expr.Sub { left, right } => eval(left) - eval(right),
        Expr.Mul { left, right } => eval(left) * eval(right),
        Expr.Div { left, right } => eval(left) / eval(right),
    }
}
```

## 6. REPL di `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF atau galat I/O
            Result.Ok(_) => {}
        }

        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed) {
            Result.Ok(e)    => println(&f"{eval(&e)}"),
            Result.Err(err) => eprintln(&f"error at byte {err.pos}: expected {err.expected}"),
        }
    }
}
```

Untuk prompt satu baris cepat yang tidak perlu membedakan EOF dari baris kosong, `core.io.stdio.read_line()` juga menyediakan pembantu tanpa argumen yang mengembalikan `IoResult<Text>`.

## 7. Pengujian {#7-tests}

`verum test` menemukan fungsi tingkat atas `@test` dan `@property` dalam berkas di bawah `tests/`. Letakkan pengujian parser di `tests/parser_test.vr`:

```verum
mount cog.parser.{Expr, eval, parse};

fn p(s: &Text) -> Float { eval(&parse(s).unwrap()) }

@test fn numbers() {
    assert_eq(p(&"42"), 42.0);
    assert_eq(p(&"3.14"), 3.14);
    assert_eq(p(&"-7"), -7.0);
}

@test fn precedence() {
    assert_eq(p(&"2 + 3 * 4"), 14.0);
    assert_eq(p(&"(2 + 3) * 4"), 20.0);
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // asosiatif kiri
}

@test fn whitespace_tolerance() {
    assert_eq(p(&"  1  +  2  *  3  "), 7.0);
}

@test fn parens() {
    assert_eq(p(&"(((42)))"), 42.0);
}

@test fn rejects_unbalanced() {
    assert(parse(&"(1 + 2").is_err());
    assert(parse(&"1 + 2)").is_err());
}

@property
fn round_trip(n: Float) {
    if !n.is_finite() { return; }
    // Parse float berhingga yang telah dirender; harapkan nilai yang sama kembali.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Sama hingga batas pembulatan float.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Menjalankannya {#8-run-it}

```bash
$ verum test
   test parser_test::numbers                 ... ok
   test parser_test::precedence              ... ok
   test parser_test::whitespace_tolerance    ... ok
   test parser_test::parens                  ... ok
   test parser_test::rejects_unbalanced      ... ok
   test parser_test::round_trip              ... ok (256 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Catatan desain {#design-notes}

### Mengapa closure, bukan protokol? {#why-closures-not-a-protocol}

Kita mendefinisikan `Parser<T>` sebagai tipe fungsi (`fn(&Text, Int) -> Maybe<(T, Int)>`). Ini memberi kita:
- Tanpa beban tambahan (*zero overhead*) — setiap kombinator hanyalah sebuah *closure*.
- Dapat dikomposisikan — tipe kembaliannya adalah fungsi biasa, tidak perlu membungkus apa pun dalam `Heap<dyn Parser>`.
- Tanpa kerumitan tingkat tipe — kombinator dikomposisikan melalui fungsi generik biasa.

### Mengapa tidak melacak `pos` dengan penyempurnaan? {#why-not-track-pos-with-refinements}

Anda dapat menyempurnakan `pos: Int { 0 <= self && self <= input.len() }` — solver membuktikan bahwa indeks tetap berada dalam batas, dan pemeriksaan batas `input.slice(...)` dapat dituntaskan secara statis. Demi alasan pedagogis kita melewatkannya; untuk parser produksi hal tersebut sangat layak dilakukan.

### Mengapa `Heap<Expr>` dalam varian rekursif? {#why-heap-in-recursive-variants}

Tipe jumlah (*sum type*) adalah *tagged union*; varian yang langsung memuat `Expr` lain akan berukuran tak hingga. `Heap<Expr>` adalah indireksi yang memutus rekursi — tepat satu alokasi *heap* per simpul AST.

### Pesan kesalahan {#error-messages}

Parser nyata mengakumulasi konteks galat (himpunan yang diharapkan, posisi galat terjauh, sumber yang dicetak rapi dengan penanda `^`). Versi pemula ini cukup untuk REPL; tipe hasil kombinator pengakumulasi galat adalah langkah berikutnya.

## Apa yang telah Anda pelajari {#what-you-learned}

- **Kombinator parser**: fungsi kelas satu + generik + *closure*.
- **Pelacakan kursor yang valid secara UTF-8**: `Text.char_at`, `Char.len_utf8`, dan `Text.slice`.
- **Bentuk AST rekursif**: tipe jumlah + indireksi `Heap<T>`.
- **Interpreter berbasis pola**: `match` atas varian `Expr`.
- **Pengujian properti**: invarian bolak-balik di bawah `tests/`.

## Berikutnya {#next}

- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)** — anotasikan parser ini dengan invarian (misalnya `ukuran AST ≤ panjang masukan`).
- Perluas tata bahasa dengan variabel, `let`, dan fungsi — Anda akan membutuhkan `ParserCtx` untuk meneruskan status. Itulah gerbang menuju kompilator nyata.

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — pencocokan yang digunakan dalam `eval` dan penanganan galat.
- **[base → Maybe](/id/docs/stdlib/base#maybe-optional-value)** — operator `?` bersinar dalam parsing kombinator.
