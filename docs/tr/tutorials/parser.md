---
sidebar_position: 5
title: Sıfırdan ayrıştırıcı yazın
description: "`&Text` dilimleri ve iyileştirme tipli sonuçlarla birleştirici (combinator) tarzı ayrıştırma."
locale: "tr"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
slug: "/tr/docs/tutorials/parser"
---

# Sıfırdan ayrıştırıcı yazın {#write-a-parser-from-scratch}

**Süre: 45 dakika. Ön koşullar: [Dil turu](/tr/docs/getting-started/tour),
[Desenler](/tr/docs/language/patterns).**

Küçük bir ifade dili için bir ayrıştırıcı oluşturacağız:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Bu süreçte şunları yapacağız:

- Ayrıştırıcıyı `fn(&Text, Int) -> Maybe<(T, Int)>` işlev türü olarak
  temsil edeceğiz.
- Birleştiriciler (`map`, `alt`, `seq`, `many`, `opt`) oluşturacağız.
- "Girdi içindeki konum" bilgisinin her zaman sağlam olması için imleç
  üzerinde iyileştirme türleri kullanacağız.
- Kapsamlı testler ve küçük bir REPL ekleyeceğiz.

## 1. Türler {#1-the-types}

`src/parser/types.vr`:

```verum
/// Bir ayrıştırıcı `pos` konumundan başlayarak bir dilimi tüketir ve ya
/// `Some((değer, yeni_pos))` ya da `None` (bu konumda eşleşme yok) döndürür.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST yapımız.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Ayrıştırma hataları konum + mesaj taşır.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Atomik birleştiriciler {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Tek bir karakteri birebir eşleştir.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Yüklemi sağlayan herhangi bir karakteri eşleştir.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Boşluk dizisini eşleştir (boş olabilir).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Belirli bir anahtar sözcüğü eşleştir (boş olmayan birebir eşleşme).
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

### Sayı ayrıştırıcısı {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // İsteğe bağlı işaret
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Ondalık noktadan önceki rakamlar
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // İsteğe bağlı ondalık nokta + daha fazla rakam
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

## 3. Birleştirici kombinatörler {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Ayrıştırılan değeri dönüştür.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a`'yı dene; başarısız olursa aynı konumda `b`'yi dene.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Ardışık düzen: `a`'yı çalıştır, ardından bittiği yerden `b`'yi çalıştır.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Ardışık düzen, yalnızca sol değeri koru.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Ardışık düzen, yalnızca sağ değeri koru.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Sıfır veya daha fazla.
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

/// Bir veya daha fazla.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// İsteğe bağlı.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Belirteçle çevreleyip çevreleyenleri at.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep` ile ayrılmış `p`'yi en az bir kez ayrıştır.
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

## 4. Dilbilgisi {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// İfade: term ((+|-) term)*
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

/// Terim: factor ((*|/) factor)*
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

/// Çarpan: number | '(' expr ')'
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

/// En üst düzey: girdinin tamamını ayrıştır; başarısızlıkta konumlu hata döndür.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Sondaki boşlukları tüket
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

## 5. AST için bir değerlendirici {#5-an-evaluator-for-the-ast}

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

## 6. `src/main.vr` içinde REPL {#6-repl-in-src-main-vr}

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

## 7. Testler {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // sola birleşmeli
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
        // Metne dönüştürülmüş bir ondalıklı sayıyı ayrıştır; aynısını geri bekle.
        let s = n.to_text();
        let parsed = parse(&s).unwrap();
        match parsed {
            Expr.Num(got) => {
                // Kayan nokta yuvarlama payı dahilinde eşit.
                assert((got - n).abs() < 0.0001);
            }
            _ => unreachable(),
        }
    }
}
```

## 8. Çalıştırın {#8-run-it}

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

## Tasarım notları {#design-notes}

### Neden bir protokol (trait) değil de kapamalar (closure)? {#why-closures-not-a-trait}

`Parser<T>` türünü bir işlev türü (`fn(&Text, Int) -> Maybe<(T, Int)>`) olarak
tanımladık. Bu bize şunları sağlar:
- Sıfır ek yük — her birleştirici yalnızca bir kapamadır (closure).
- Birleştirilebilir — dönüş türleri düz işlevlerdir; `Heap<dyn Parser>`
  içine sarmalanacak hiçbir şey yoktur.
- Tür düzeyi akrobasi yok — birleştiriciler sıradan soysal (generic)
  işlevlerle bir araya gelir.

### Neden `pos` değerini iyileştirmelerle izlemedik? {#why-not-track-pos-with-refinements}

`pos: Int { self <= input.len() }` şeklinde iyileştirme yapabilirdiniz —
çözücü indislerin sınırlar içinde kaldığını kanıtlar ve `input[pos]`
çalışma zamanı denetimleri olmadan güvenli hale gelirdi. Öğretici
amaçla bunu atladık; üretim ayrıştırıcıları için buna değer.

### Özyinelemeli varyantlarda neden `Heap<Expr>` var? {#why-heap-in-recursive-variants}

Toplam türleri etiketli birleşimlerdir (tagged unions); doğrudan başka
bir `Expr` içeren bir varyant sonsuz boyutlu olurdu. `Heap<Expr>`,
özyinelemeyi kıran dolaylamadır — AST düğümü başına tam olarak bir yığın
ayırması.

### Hata mesajları {#error-messages}

Gerçek ayrıştırıcılar hata bağlamını biriktirir (beklenen kümeler, en
uzak hata konumu, düzeltme imleciyle güzel yazdırılmış kaynak kodu). Bu
başlangıç sürümü bir REPL için yeterlidir; `combine` tarzı hata izleyen
bir monad bir sonraki adımdır.

## Neler öğrendiniz {#what-you-learned}

- **Ayrıştırıcı birleştiricileri**: birinci sınıf işlevler + soysal
  türler + kapamalar.
- **Özyinelemeli AST yapısı**: toplam türleri + `Heap<T>` dolaylaması.
- **Desen tabanlı yorumlayıcı**: `Expr` varyantları üzerinde `match`.
- **Özellik testi**: gidiş-dönüş (round-trip) değişmezleri.

## Sonraki adım {#next}

- **[Doğrulanmış veri yapısı eğitimi](/tr/docs/tutorials/verified-data-structure)** —
  bu ayrıştırıcıyı değişmezlerle (ör. `AST size ≤ input length`) ek açıklamalarla donatın.
- Dilbilgisini değişkenler, `let` ve işlevlerle genişletin — durumu
  aktarmak için bir `ParserCtx` isteyeceksiniz. Gerçek bir derleyiciye
  giden kapı budur.

## Ayrıca bkz. {#see-also}

- **[Desenler](/tr/docs/language/patterns)** — `eval` ve hata işlemede
  kullanılan eşleme.
- **[base → Maybe](/tr/docs/stdlib/base#maybe-optional-value)** —
  `?` işleci birleştirici ayrıştırmada parlar.
