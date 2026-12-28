---
sidebar_position: 5
title: "Sıfırdan ayrıştırıcı yazın"
description: "&Text dilimleri ve iyileştirme tipli sonuçlarla birleştirici (combinator) tarzı ayrıştırma."
locale: "tr"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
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

- İmlecin UTF-8 bayt ofseti olduğu `fn(&Text, Int) -> Maybe<(T, Int)>`
  işlev türü olarak ayrıştırıcıyı temsil edeceğiz.
- Birleştiriciler (`map`, `alt`, `seq`, `many`, `opt`) oluşturacağız.
- Temiz bir `parser` modül hiyerarşisi dışa aktaracağız.
- `tests/` altında birim ve özellik testleri ile küçük bir REPL ekleyeceğiz.

## 1. Türler ve modül kökü {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Bir ayrıştırıcı UTF-8 bayt ofseti `pos` konumundan başlayarak girdiyi
/// tüketir ve `Maybe.Some((value, new_pos))` ya da eşleşme yoksa `Maybe.None` döndürür.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// AST yapımız.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Ayrıştırma hataları bayt konumunu + beklenen açıklamayı taşır.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr`, `parser` modülünün genel yüzeyini yeniden dışa
aktarır:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Atomik birleştiriciler {#2-atomic-combinators}

`Text.len()` uzunluğu UTF-8 baytları cinsinden döndürür, `Text.char_at(byte_pos)`
bir UTF-8 bayt sınırındaki skaler değeri çözer (girdi sonunda veya kod
noktası ortasında `Maybe.None` döndürür), `Char.len_utf8()` karakterin bayt
genişliğini verir ve `Text.slice(start, end)` bayt aralığına göre dilimler.
`pos` değerini tutarlı biçimde UTF-8 baytları cinsinden tutmak, her
birleştiricinin keyfi Unicode girdisinde sağlam çalışmasını sağlar.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Tek bir karakteri tam olarak eşleştir.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Yüklemi sağlayan herhangi bir karakteri eşleştir.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Boşluk dizisini eşleştir (boş olabilir).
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

/// Belirli bir anahtar sözcüğü eşleştir (boş olmayan tam eşleşme).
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

### Sayı ayrıştırıcısı {#number-parser}

`src/parser/atoms.vr` dosyasına `number` ekleyin:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // İsteğe bağlı işaret
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Ondalık noktadan önceki rakamlar
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // İsteğe bağlı ondalık nokta + daha fazla rakam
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

## 3. Birleştirici kombinatörler {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Ayrıştırılan değeri dönüştür.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// `a`'yı dene; başarısız olursa aynı konumda `b`'yi dene.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sıralama: `a`'yı çalıştır, ardından bitiminde `b`'yi çalıştır.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sıralama, yalnızca sol değeri tut.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sıralama, yalnızca sağ değeri tut.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Sıfır veya daha fazla.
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

/// Bir veya daha fazla.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// İsteğe bağlı.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Belirteçle çevreleyin, çevreleyenleri atın.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// `sep` ile ayrılmış `p`'yi en az bir kez ayrıştır.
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

## 4. Dilbilgisi {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// İfade: term ((+|-) term)*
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

/// Terim: factor ((*|/) factor)*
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

/// Çarpan: number | '(' expr ')'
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

/// Üst düzey: tam bir girdiyi ayrıştır; hatada bayt konumuyla hata döndür.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Sondaki boşlukları tüket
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

## 5. AST için bir değerlendirici {#5-an-evaluator-for-the-ast}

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

## 6. `src/main.vr` içinde REPL {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF veya G/Ç hatası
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

EOF ile boş bir satırı ayırt etmeniz gerekmeyen hızlı tek satırlık istemler
için `core.io.stdio.read_line()` ayrıca `IoResult<Text>` döndüren sıfır
argümanlı bir yardımcı da sağlar.

## 7. Testler {#7-tests}

`verum test`, `tests/` altındaki dosyalarda üst düzey `@test` ve `@property`
işlevlerini keşfeder. Ayrıştırıcı testlerini `tests/parser_test.vr` içine
koyun:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // sol-birleşimli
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
    // İşlenmiş bir sonlu kayan noktalı sayıyı ayrıştır; geri gelmesini bekle.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Kayan nokta yuvarlama payı içinde eşit.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Çalıştırın {#8-run-it}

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

## Tasarım notları {#design-notes}

### Neden bir protokol değil de kapamalar (closure)? {#why-closures-not-a-protocol}

`Parser<T>` türünü bir işlev türü (`fn(&Text, Int) -> Maybe<(T, Int)>`)
olarak tanımladık. Bu bize şunları sağlar:
- Sıfır ek yük — her birleştirici yalnızca bir kapamadır.
- Birleştirilebilir — dönüş türleri düz işlevlerdir; `Heap<dyn Parser>`
  içine sarılacak bir şey yoktur.
- Tür düzeyinde cambazlık yok — birleştiriciler olağan soysal işlevler
  üzerinden birleşir.

### Neden `pos` değerini iyileştirmelerle izlemedik? {#why-not-track-pos-with-refinements}

`pos: Int { 0 <= self && self <= input.len() }` iyileştirmesi yazabilirsiniz —
çözücü indekslerin sınırlar içinde kaldığını kanıtlar ve `input.slice(...)`
sınır denetimleri statik olarak boşaltılabilir. Öğreticilik açısından bunu
atladık; üretim ayrıştırıcıları için buna değer.

### Özyinelemeli varyantlarda neden `Heap<Expr>` var? {#why-heap-in-recursive-variants}

Toplam türler etiketli birleşimlerdir; doğrudan başka bir `Expr` içeren
bir varyant sonsuz boyutlu olurdu. `Heap<Expr>`, özyinelemeyi kıran dolaylamadır
— AST düğümü başına tam olarak bir yığın (heap) ayırması.

### Hata mesajları {#error-messages}

Gerçek ayrıştırıcılar hata bağlamını biriktirir (beklenen kümeler, en uzak
hata konumu, şapka işaretli güzel yazdırılmış kaynak). Bu başlangıç sürümü
bir REPL için yeterlidir; hata biriktiren bir birleştirici sonuç türü
sonraki adımdır.

## Neler öğrendiniz {#what-you-learned}

- **Ayrıştırıcı birleştiriciler**: birinci sınıf işlevler + soysallar + kapamalar.
- **UTF-8 sağlam imleç takibi**: `Text.char_at`, `Char.len_utf8` ve
  `Text.slice`.
- **Özyinelemeli AST biçimi**: toplam türler + `Heap<T>` dolaylaması.
- **Desen tabanlı yorumlayıcı**: `Expr` varyantları üzerinde `match`.
- **Özellik testi**: `tests/` altında gidiş-dönüş değişmezleri.

## Sonraki adım {#next}

- **[Doğrulanmış veri yapısı öğreticisi](/tr/docs/tutorials/verified-data-structure)** —
  bu ayrıştırıcıya değişmezler (ör. `AST size ≤ input length`) ekleyin.
- Dilbilgisini değişkenler, `let` ve işlevlerle genişletin — durumu taşımak
  için bir `ParserCtx` isteyeceksiniz. Bu, gerçek bir derleyiciye açılan
  kapıdır.

## Ayrıca bkz. {#see-also}

- **[Desenler](/tr/docs/language/patterns)** — `eval` ve hata işlemede
  kullanılan eşleştirme.
- **[base → Maybe](/tr/docs/stdlib/base#maybe-optional-value)** — `?`
  işleci birleştirici ayrıştırmada parlar.
