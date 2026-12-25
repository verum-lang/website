---
sidebar_position: 12
title: Desen Eşleme
description: Her desen biçimini iş başında görmek için küçük bir ifade dili yorumlayıcısı oluşturun.
locale: "tr"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "8e19dc3a242f136e"
slug: "/tr/docs/tutorials/pattern-matching"
---

# Eğitim: Desen Eşleme {#tutorial-pattern-matching}

Verum'un desen sistemi en ifade gücü yüksek özelliklerinden biridir. Bu
eğitim, her desen biçiminin tek başına bir örnek olarak değil de bağlamı
içinde görünmesi için **küçük bir Scheme benzeri yorumlayıcı oluşturma**
— bir sözcüksel çözümleyici, ayrıştırıcı ve değerlendirici — adımlarını
izler.

**Süre: 30 dakika.**

**Ön koşullar:** [Merhaba, Dünya](/tr/docs/getting-started/hello-world).

## Adım 0 — Yorumlayacağımız dil {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; x < 0 ise "neg", değilse "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; bir işlev
```

Tamsayılar, dizgeler, semboller, listeler ve lambdalar içeren küçük
bir s-ifadesi dili.

## Adım 1 — Belirteç türü (or-desenler, varyant desenleri) {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
type Token is
    | LParen
    | RParen
    | IntTok(Int)
    | StrTok(Text)
    | SymTok(Text);

fn display_token(t: &Token) -> Text {
    match t {
        Token.LParen     => "(".to_text(),
        Token.RParen     => ")".to_text(),
        Token.IntTok(n)  => f"{n}",
        Token.StrTok(s)  => f"\"{s}\"",
        Token.SymTok(s)  => s.clone(),
    }
}
```

**Varyant desenleri** toplam türlerini ayrıştırır. `Token.IntTok(n)`,
`IntTok` varyantıyla eşleşir ve tamsayı yükünü `n` değişkenine bağlar.

Bir `match` bir referans içeren bir değer seçtiğinde, referans özgün
yaşam süresini korur. Her döndüren kol referanslarını çağrıdan daha
uzun yaşayan verilerden aldığında, bir işlev o değeri döndürebilir. Bu
tür herhangi bir koldaki yerel bir değişkene referans, değerin dışarı
kaçmasını engeller.

## Adım 2 — Sözcüksel çözümleyici (aralık desenleri, koruyucular) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Or-desen — ASCII boşluk karakterleri:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Aralık deseni — onluk rakam başlangıcı:
            '0'..='9' => {
                let mut num_text = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_ascii_digit() { num_text.push(d); chars.next(); }
                    else { break; }
                }
                tokens.push(Token.IntTok(num_text.parse_int().unwrap()));
            }

            '"' => {
                let mut s = Text.new();
                while let Maybe.Some(d) = chars.next() {
                    if d == '"' { break; }
                    s.push(d);
                }
                tokens.push(Token.StrTok(s));
            }

            // Koruyucu — boşluk olmayan herhangi bir sembol karakteri:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Joker (Wildcard) — kalan tüm Unicode boşluklarını atla:
            _ => continue,
        }
    }
    tokens
}
```

**Or-desenler** (`' ' | '\t' | '\n' | '\r'`) birkaç değişmezden herhangi
biriyle eşleşir. **Aralık desenleri** (`'0'..='9'`) kapsayıcı bir aralıktaki
herhangi bir karakterle eşleşir. **Koruyucular** (`c if !c.is_whitespace()`)
önceden bağlanmış değişken üzerinde bir yüklemi sınar. **Jokerler** (`_`)
geriye kalan her şeyle eşleşir.

## Adım 3 — AST (özyinelemeli varyant) {#step-3-the-ast-recursive-variant}

```verum
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // Heap aracılığıyla özyinelemeli
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` özyinelemelidir; `Heap<T>` boyut hesaplaması için
döngüyü kırar.

## Adım 4 — Ayrıştırıcı (dilim desenleri, iç içe desenler) {#step-4-the-parser-slice-patterns-nested-patterns}

```verum
fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // beklenmeyen
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if *t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?`, `Maybe.None` değerini yayar.

## Adım 5 — Değerlendirici (kayıt desenleri, `@` bağlama) {#step-5-the-evaluator-record-patterns-binding}

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Dilim deseni — biçimi ilk öğe seçer:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Özel biçim: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&*e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Özel biçim: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(cond, env).is_truthy() { eval(t, env) }
                else                           { eval(f, env) }
            }

            // Özel biçim: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(bindings, body, env)
            }

            // İşlev çağrısı:
            [func, args @ ..] => eval_call(func, args, env),
        }

        // Kayıt deseni — Lambda alanları üzerinde eşle:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}
```

**Dilim desenleri**: `[op, rest @ ..]` ilk öğeyi `op` değişkenine, geri
kalanını ise `rest` adlı bir dilime bağlar. **`rest @ ..`**, `@`-bağlama
biçimidir — aksi halde anonim olan `..` kalanına bir ad verir (Verum
`[op, ..rest]` kısaltmasını da kabul eder).

**Kayıt desenleri**: `Expr.Lambda { params, body }` kayıt varyantının
alanlarını ayrıştırır.

## Adım 6 — `is` işleci ve tür sınama desenleri {#step-6-the-is-operator-and-type-test-patterns}

Verum'un `is` işleci, tam bir `match` yazmadan bir deseni sınamanın
özlü bir yoludur:

```verum
fn is_special_form(e: &Expr) -> Bool {
    e is Expr.List(items) && items.len() > 0 && {
        if let Expr.Symbol(name) = &*items[0] {
            name is "if" | "let" | "lambda" | "+"
        } else { false }
    }
}
```

Ve tür sınama desenleri:

```verum
fn describe(v: &Value) -> Text {
    match v {
        v is Int         => f"int {v}",       // v, &Int olarak daraltıldı
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Adım 7 — `if let` ve `while let` {#step-7-if-let-and-while-let}

Tek varyantlı sınamalar için:

```verum
// Eşleşme varsa ayrıştır:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Eşleşme sürdüğü sürece döngüde kal:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Çoklu bağlama denetimleri için && ile zincirle:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Bir `ref` bağlaması, başarılı dalda kullanılmak üzere seçilen yükü
ödünç alır. Özne yazmaya izin verdiğinde `ref mut` kullanın. Zincirdeki
her koruyucu, kendisinden önceki başarılı koruyucuların bağlamalarını
görür. Bir koruyucu başarısız olursa, yürütme dış bağlamalarla ve
koruyucular değerlendirilirken halihazırda yapılmış tüm taşımalarla
birlikte `else` dalına girer.

## Adım 8 — Çürütülebilir bağlamalar için `let else` {#step-8-let-else-for-refutable-bindings}

Bir desenin **mutlaka** eşleşmesi gerektiğinde ve aksi halde işlev
ilerleyemediğinde:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Aşağıda, cond/t/f olarak bağlanmış tam olarak 4 öğemiz olduğunu biliyoruz.
    if eval(cond, env).is_truthy() { eval(t, env) } else { eval(f, env) }
}
```

`let else`, `else` bloğunun **sapmasını** (diverge) gerektirir (return,
panic, continue, break).

## Adım 9 — Aktif desenler {#step-9-active-patterns}

Kullanıcı tanımlı desenler:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;
pattern Even_Positive(n: Int) -> Bool = n > 0 && n % 2 == 0;

fn describe(v: Value) -> Text {
    match v {
        Value.Int(Even_Positive()) => "positive even",
        Value.Int(Even())          => "even",
        Value.Int(_)               => "odd",
        _                          => "non-integer",
    }
}
```

Aktif desenlerin tüm ayrıntıları için
[language/active-patterns](/tr/docs/language/active-patterns) bölümüne
bakın.

## Adım 10 — Kapsayıcılık {#step-10-exhaustiveness}

Bu toplam türü için derleyici, eşleşmenin her varyantı kapsayıp
kapsamadığını denetler. Bir kolu çıkarın:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok eksik
    }
}
```

```bash
$ verum check
error<E0601>: non-exhaustive patterns: `SymTok(_)` not covered
  --> src/main.vr:2:5
   │
 2 │     match t {
   │     ^
```

## Ne inşa ettiniz {#what-you-built}

Her desen biçimini çalıştıran küçük bir yorumlayıcı:

- **Varyant desenleri**: `Token.IntTok(n)`.
- **Or-desenler**: `' ' | '\t' | '\n' | '\r'`.
- **Aralık desenleri**: `'0'..='9'`.
- **Koruyucular**: `c if !c.is_whitespace()`.
- **Jokerler**: `_`.
- **Dilim desenleri**: `[op, rest @ ..]`.
- **Kayıt desenleri**: `Expr.Lambda { params, body }`.
- **`@` bağlama**: `rest @ ..`.
- **Tür sınama desenleri**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **If-let zincirleri**: `if let A = x && let B = y && …`.
- **Aktif desenler**: `Even()`, `Even_Positive()`.

## Sırada ne var {#where-to-go-next}

- **[language/patterns](/tr/docs/language/patterns)** — normatif desen
  dilbilgisi.
- **[language/active-patterns](/tr/docs/language/active-patterns)** —
  kullanıcı tanımlı desen eşleyiciler.
- **[language/destructuring](/tr/docs/language/destructuring)** —
  `let`, atama ve parametrelerde yapı ayrıştırma.
- **[tutorials/parser](/tr/docs/tutorials/parser)** — daha büyük bir
  birleştirici ayrıştırıcı (doğal sonraki adım).
