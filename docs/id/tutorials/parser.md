---
sidebar_position: 5
title: Menulis parser dari nol
description: "Parsing bergaya kombinator dengan irisan `&Text` dan hasil bertipe penyempurnaan."
locale: "id"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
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

- Merepresentasikan parser sebagai tipe fungsi `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Membangun kombinator (`map`, `alt`, `seq`, `many`, `opt`).
- Menggunakan tipe penyempurnaan pada kursor agar "posisi di dalam masukan" selalu valid secara matematis.
- Menambahkan pengujian komprehensif dan sebuah REPL kecil.

## 1. Tipe-tipe {#1-the-types}

`src/parser/types.vr`:

```verum
/// Sebuah parser mengonsumsi irisan mulai dari `pos` dan mengembalikan
/// `Some((value, new_pos))` atau `None` (tidak cocok pada posisi ini).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST kita.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Kesalahan parse membawa posisi + pesan.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Kombinator atomik {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Mencocokkan satu karakter secara persis.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Mencocokkan karakter apa pun yang memenuhi predikat.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Mencocokkan deretan spasi putih (boleh kosong).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Mencocokkan kata kunci tertentu (pencocokan persis tak kosong).
fn keyword(k: &Text) -> Parser<Text> {
    let k = k.to_string();
    move |input, pos| {
        let end = pos + k.len();
        if end <= input.len() && &input[pos..end] == &k {
            Maybe.Some((k.clone(), end))
        } else {
            Maybe.None
        }
    }
}
```

### Parser angka {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Tanda opsional
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Digit sebelum titik desimal
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Titik desimal opsional + digit lanjutan
        if p < input.len() && input.chars().nth(p).unwrap() == '.' {
            p += 1;
            while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
                p += 1;
            }
        }

        let text = &input[start..p];
        text.parse_float().ok().map(|f| (f, p))
    }
}
```

## 3. Kombinator untuk kombinator {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Mengubah nilai hasil parse.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Mencoba `a`; jika gagal, coba `b` pada posisi yang sama.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Urutan: jalankan `a`, lalu `b` di posisi akhirnya.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Urutan, hanya menyimpan nilai kiri.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Urutan, hanya menyimpan nilai kanan.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Nol atau lebih.
fn many<T>(p: Parser<T>) -> Parser<List<T>> {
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

/// Satu atau lebih.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Opsional.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Mengapit dengan token, membuang pengapitnya.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Mem-parse `p` yang dipisahkan oleh `sep`, minimal sekali.
fn sep_by1<T, S>(p: Parser<T>, sep: Parser<S>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let rest_parser = many(right(sep, p));
        let (rest, p2) = rest_parser(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}
```

## 4. Tata bahasa {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Ekspresi: term ((+|-) term)*
fn expr() -> Parser<Expr> {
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
fn term() -> Parser<Expr> {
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
fn factor() -> Parser<Expr> {
    move |input, pos| {
        let (_, p1) = whitespace()(input, pos).unwrap();
        if p1 < input.len() && input.chars().nth(p1).unwrap() == '(' {
            let (e, p2) = right(char('('), left(expr(), right(whitespace(), char(')'))))(input, p1)?;
            Maybe.Some((e, p2))
        } else {
            map(number(), |n| Expr.Num(n))(input, p1)
        }
    }
}

/// Tingkat atas: mem-parse seluruh masukan; kembalikan kesalahan beserta posisi jika gagal.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Konsumsi spasi putih di akhir
            let (_, end) = whitespace()(input, p).unwrap();
            if end == input.len() {
                Result.Ok(e)
            } else {
                Result.Err(ParseError { pos: end, expected: "end of input".to_string() })
            }
        }
        Maybe.None => Result.Err(ParseError { pos: 0, expected: "expression".to_string() }),
    }
}
```

## 5. Evaluator untuk AST {#5-an-evaluator-for-the-ast}

`src/parser/eval.vr`:

```verum
mount .super.types.Expr;

fn eval(e: &Expr) -> Float {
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
mount .self.parser.*;

fn main() {
    let stdin = stdin();
    loop {
        print(&"> ");
        let line = stdin.read_line().unwrap_or("".to_string());
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed == "quit" { break; }

        match parse(&trimmed.to_string()) {
            Result.Ok(e)  => print(&f"{eval(&e)}"),
            Result.Err(err) => eprint(&f"error at pos {err.pos}: expected {err.expected}"),
        }
    }
}
```

## 7. Pengujian {#7-tests}

```verum
@cfg(test)
module tests {
    mount .super.parser.*;

    fn p(s: &'static str) -> Float { eval(&parse(&s.to_string()).unwrap()) }

    @test fn numbers() {
        assert_eq(p("42"), 42.0);
        assert_eq(p("3.14"), 3.14);
        assert_eq(p("-7"), -7.0);
    }

    @test fn precedence() {
        assert_eq(p("2 + 3 * 4"), 14.0);
        assert_eq(p("(2 + 3) * 4"), 20.0);
        assert_eq(p("10 - 2 - 3"), 5.0);       // asosiatif kiri
    }

    @test fn whitespace_tolerance() {
        assert_eq(p("  1  +  2  *  3  "), 7.0);
    }

    @test fn parens() {
        assert_eq(p("(((42)))"), 42.0);
    }

    @test fn rejects_unbalanced() {
        assert(parse(&"(1 + 2".to_string()).is_err());
        assert(parse(&"1 + 2)".to_string()).is_err());
    }

    @property
    fn round_trip(n: Float) {
        // Mem-parse float yang dirender; harapkan nilai semula kembali.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Sama dalam batas pembulatan float.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Menjalankannya {#8-run-it}

```bash
$ verum test
   test tests.numbers                 ... ok
   test tests.precedence               ... ok
   test tests.whitespace_tolerance     ... ok
   test tests.parens                   ... ok
   test tests.rejects_unbalanced       ... ok
   test tests.round_trip               ... ok (100 cases)
   all 6 tests passed

$ verum run
> 2 + 3 * (4 - 1)
11
> 100 / 4 + 1
26
> quit
```

## Catatan desain {#design-notes}

### Mengapa closure, bukan trait? {#why-closures-not-a-trait}

Kita mendefinisikan `Parser<T>` sebagai tipe fungsi (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Ini memberi kita:
- Tanpa overhead — setiap kombinator hanyalah sebuah closure.
- Dapat dikomposisikan — tipe kembaliannya adalah fungsi biasa, tidak perlu membungkus apa pun dalam `Heap<dyn Parser>`.
- Tanpa kerumitan tingkat tipe — kombinator dikomposisikan melalui fungsi generik biasa.

### Mengapa tidak melacak `pos` dengan tipe penyempurnaan? {#why-not-track-pos-with-refinements}

Anda dapat menyempurnakan `pos: Int { self <= input.len() }` — pemecah membuktikan bahwa indeks tetap berada dalam batas, dan `input[pos]` menjadi aman tanpa pemeriksaan saat runtime. Demi kejelasan pembelajaran, kita melewati bagian ini; untuk parser produksi hal ini sangat layak dilakukan.

### Mengapa `Heap<Expr>` dalam varian rekursif? {#why-heap-in-recursive-variants}

Tipe jumlah adalah union bertag; sebuah varian yang memuat `Expr` lain secara langsung akan berukuran tak hingga. `Heap<Expr>` adalah indireksi yang memutus rekursi — tepat satu alokasi heap per simpul AST.

### Pesan kesalahan {#error-messages}

Parser nyata mengakumulasi konteks kesalahan (himpunan yang diharapkan, posisi kesalahan terjauh, kode sumber yang dicetak rapi dengan tanda caret). Versi pemula ini sudah cukup untuk sebuah REPL; monad pelacak kesalahan bergaya `combine` adalah langkah berikutnya.

## Apa yang telah Anda pelajari {#what-you-learned}

- **Kombinator parser**: fungsi kelas satu + generik + closure.
- **Bentuk AST rekursif**: tipe jumlah + indireksi `Heap<T>`.
- **Interpreter berbasis pola**: `match` atas varian `Expr`.
- **Pengujian properti**: invarian bolak-balik.

## Berikutnya {#next}

- **[Tutorial struktur data terverifikasi](/id/docs/tutorials/verified-data-structure)** —
  anotasi parser ini dengan invarian (misalnya `ukuran AST ≤ panjang masukan`).
- Perluas tata bahasa dengan variabel, `let`, fungsi — Anda akan membutuhkan `ParserCtx` untuk meneruskan status. Itulah gerbang menuju kompiler nyata.

## Lihat juga {#see-also}

- **[Pola](/id/docs/language/patterns)** — pencocokan yang digunakan dalam `eval` dan penanganan kesalahan.
- **[base → Maybe](/id/docs/stdlib/base#maybe-optional-value)** — operator `?` bersinar dalam parsing kombinator.
