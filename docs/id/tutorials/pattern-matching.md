---
sidebar_position: 12
title: Pencocokan Pola
description: Membangun interpreter bahasa ekspresi kecil untuk melihat setiap bentuk pola beraksi.
locale: "id"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/id/docs/tutorials/pattern-matching"
---

# Tutorial: Pencocokan Pola {#tutorial-pattern-matching}

Sistem pola Verum adalah salah satu fiturnya yang paling ekspresif. Tutorial ini memandu Anda **membangun interpreter kecil bergaya Scheme** — sebuah lexer, parser, dan evaluator — sehingga setiap bentuk pola muncul dalam konteksnya, bukan sebagai contoh yang berdiri sendiri.

**Waktu: 30 menit.**

**Prasyarat:** [Hello, World](/id/docs/getting-started/hello-world).

## Penyiapan proyek {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Bangun lexer, parser, dan evaluator langkah demi langkah di `src/main.vr`, lalu uji seiring proses berjalan dengan `verum run --interp src/main.vr`.

## Langkah 0 — Bahasa yang akan kita interpretasikan {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; sebuah fungsi
```

Bahasa s-expression kecil dengan bilangan bulat, string, simbol, daftar, dan lambda.

## Langkah 1 — Tipe token (pola or, pola varian) {#step-1-the-token-type-or-patterns-variant-patterns}

```verum
@derive(Clone, PartialEq, Eq)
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

**Pola varian** mendestrukturisasi tipe jumlah. `Token.IntTok(n)` mencocokkan varian `IntTok` dan mengikat muatan bilangan bulatnya ke `n`.

Ketika `match` memilih nilai yang berisi referensi, referensi tersebut mempertahankan masa hidup aslinya. Sebuah fungsi dapat mengembalikan nilai tersebut ketika setiap lengan yang mengembalikan mengambil referensinya dari data yang hidup lebih lama daripada pemanggilan. Referensi ke variabel lokal di salah satu lengan tersebut mencegah nilai lolos keluar.

## Langkah 2 — Lexer (pola rentang, penjaga) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Pola-or — spasi putih ASCII:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Pola rentang — awal digit desimal:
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

            // Penjaga — karakter simbol bukan spasi putih apa pun:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Wildcard — lewati spasi putih Unicode yang tersisa:
            _ => continue,
        }
    }
    tokens
}
```

**Pola-or** (`' ' | '\t' | '\n' | '\r'`) mencocokkan salah satu dari beberapa literal.
**Pola rentang** (`'0'..='9'`) mencocokkan karakter apa pun dalam rentang inklusif.
**Penjaga** (`c if !c.is_whitespace()`) menguji predikat pada variabel yang sudah terikat.
**Wildcard** (`_`) mencocokkan apa pun yang tersisa.

## Langkah 3 — AST (varian rekursif) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // rekursif melalui Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` bersifat rekursif; `Heap<T>` memutus siklus untuk penghitungan ukuran.

## Langkah 4 — Parser (pola irisan, pola bersarang) {#step-4-the-parser-slice-patterns-nested-patterns}

Pertama, kursor atas daftar token:

```verum
type TokenCursor is {
    tokens: List<Token>,
    pos:    Int,
};

implement TokenCursor {
    fn new(tokens: List<Token>) -> Self {
        Self { tokens, pos: 0 }
    }

    fn peek(&self) -> Maybe<Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Maybe<Token> {
        if self.pos >= self.tokens.len() {
            return Maybe.None;
        }
        let tok = self.tokens[self.pos].clone();
        self.pos += 1;
        Maybe.Some(tok)
    }
}

fn parse(tokens: &mut TokenCursor) -> Maybe<Expr> {
    match tokens.next()? {
        Token.LParen    => parse_list(tokens),
        Token.IntTok(n) => Maybe.Some(Expr.IntLit(n)),
        Token.StrTok(s) => Maybe.Some(Expr.StrLit(s)),
        Token.SymTok(s) => Maybe.Some(Expr.Symbol(s)),
        Token.RParen    => Maybe.None,       // tak terduga
    }
}

fn parse_list(tokens: &mut TokenCursor) -> Maybe<Expr> {
    let mut items = List.new();
    while let Maybe.Some(t) = tokens.peek() {
        if t == Token.RParen { tokens.next(); break; }
        items.push(Heap.new(parse(tokens)?));
    }
    Maybe.Some(Expr.List(items))
}
```

**`match tokens.next()?`** — `?` menyebarkan `Maybe.None`.

## Langkah 5 — Evaluator (pola rekaman, pengikatan `@`) {#step-5-the-evaluator-record-patterns-binding}

Definisikan representasi nilai runtime dan lingkungan leksikal:

```verum
@derive(Clone)
type Value is
    | Int(Int)
    | Str(Text)
    | Nil
    | Function {
        params:       List<Text>,
        body:         Heap<Expr>,
        captured_env: Map<Text, Value>,
    };

implement Value {
    fn as_int(&self) -> Int {
        match self {
            Value.Int(n) => *n,
            _            => panic("expected Int value"),
        }
    }

    fn is_truthy(&self) -> Bool {
        match self {
            Value.Nil    => false,
            Value.Int(0) => false,
            _            => true,
        }
    }
}

type Env is {
    bindings: Map<Text, Value>,
};

implement Env {
    fn new() -> Self {
        Self { bindings: Map.new() }
    }

    fn from_map(bindings: Map<Text, Value>) -> Self {
        Self { bindings }
    }

    fn lookup(&self, name: &Text) -> Maybe<Value> {
        self.bindings.get(name.clone())
    }

    fn define(&mut self, name: Text, value: Value) {
        self.bindings.insert(name, value);
    }

    fn snapshot(&self) -> Map<Text, Value> {
        self.bindings.clone()
    }
}
```

Sekarang implementasikan evaluator dan pembantu bentuk khususnya:

```verum
fn is_symbol(expr: &Heap<Expr>, expected: &Text) -> Bool {
    match &**expr {
        Expr.Symbol(name) => name == expected,
        _ => false,
    }
}

fn eval_let(bindings: &Expr, body: &Expr, env: &mut Env) -> Value {
    let mut local = Env.from_map(env.snapshot());
    if let Expr.List(pairs) = bindings {
        for pair in pairs.iter() {
            if let Expr.List(kv) = &**pair {
                if let [name_expr, val_expr] = kv.as_slice() {
                    if let Expr.Symbol(name) = &**name_expr {
                        let val = eval(&**val_expr, &mut local);
                        local.define(name.clone(), val);
                    }
                }
            }
        }
    }
    eval(body, &mut local)
}

fn eval_call(func: &Expr, args: &[Heap<Expr>], env: &mut Env) -> Value {
    match eval(func, env) {
        Value.Function { params, body, captured_env } => {
            let mut call_env = Env.from_map(captured_env);
            let mut i = 0;
            while i < params.len() && i < args.len() {
                let arg_val = eval(&**args[i], env);
                call_env.define(params[i].clone(), arg_val);
                i += 1;
            }
            eval(&*body, &mut call_env)
        }
        _ => panic("attempted to call a non-function value"),
    }
}

fn eval(expr: &Expr, env: &mut Env) -> Value {
    match expr {
        Expr.IntLit(n)    => Value.Int(*n),
        Expr.StrLit(s)    => Value.Str(s.clone()),
        Expr.Symbol(name) => env.lookup(name).unwrap(),

        // Pola irisan — elemen pertama memilih bentuknya:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Bentuk khusus: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Bentuk khusus: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Bentuk khusus: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Bentuk khusus: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Bentuk khusus: (lambda (x ...) body)
            [op, param_list, body] if is_symbol(op, &"lambda") => {
                let mut params = List.new();
                if let Expr.List(ps) = &**param_list {
                    for p in ps.iter() {
                        if let Expr.Symbol(name) = &**p {
                            params.push(name.clone());
                        }
                    }
                }
                Value.Function {
                    params,
                    body: body.clone(),
                    captured_env: env.snapshot(),
                }
            }

            // Pemanggilan fungsi:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Pola rekaman — mencocokkan bidang-bidang Lambda:
        Expr.Lambda { params, body } => Value.Function {
            params: params.clone(),
            body: body.clone(),
            captured_env: env.snapshot(),
        },
    }
}

fn main() {
    let source = "(let ((x 5) (y 10)) (* x y))";
    let mut cursor = TokenCursor.new(lex(&source));
    let ast = parse(&mut cursor).unwrap();
    let mut env = Env.new();
    let result = eval(&ast, &mut env);
    print(f"result = {result.as_int()}");    // result = 50
}
```

**Pola irisan**: `[op, rest @ ..]` mengikat elemen pertama ke `op` dan sisanya sebagai irisan bernama `rest`. **`rest @ ..`** adalah bentuk pengikatan `@` — bentuk ini memberi nama pada sisa `..` yang seharusnya anonim (Verum juga menerima bentuk singkat `[op, ..rest]`).

**Pola rekaman**: `Expr.Lambda { params, body }` mendestrukturisasi bidang-bidang varian rekaman.

## Langkah 6 — Operator `is` dan pola uji tipe {#step-6-the-is-operator-and-type-test-patterns}

Operator `is` Verum adalah cara ringkas untuk menguji suatu pola tanpa `match` penuh:

```verum
fn is_special_form(e: &Expr) -> Bool {
    if let Expr.List(items) = e {
        if items.len() > 0 {
            if let Expr.Symbol(name) = &*items[0] {
                return name is "if" | "let" | "lambda" | "+";
            }
        }
    }
    false
}
```

Gunakan `is` untuk pemeriksaan pola boolean (pengikatan yang diperkenalkan
di dalam pola `is` tidak merambat melintasi `&&` di luar kondisi `if`/`while` —
gunakan `if let` atau `match` ketika Anda membutuhkan muatan yang
didestrukturisasi).

Dan pola uji tipe mempersempit nilai berdasarkan tipe waktu kompilasinya:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v dipersempit menjadi Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Langkah 7 — `if let` dan `while let` {#step-7-if-let-and-while-let}

Untuk pengujian varian tunggal:

```verum
// Destrukturisasi jika cocok:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Perulangan selama cocok:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Rangkai dengan && untuk pemeriksaan multipengikatan:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Pengikatan `ref` meminjam muatan yang dipilih untuk digunakan di cabang yang berhasil. Gunakan `ref mut` ketika subjek mengizinkan penulisan. Setiap penjaga dalam rantai melihat pengikatan dari penjaga sebelumnya yang berhasil. Jika sebuah penjaga gagal, eksekusi masuk ke `else` dengan pengikatan luar dan setiap pemindahan (move) yang sudah dilakukan saat mengevaluasi penjaga.

## Langkah 8 — `let else` untuk pengikatan yang dapat ditolak {#step-8-let-else-for-refutable-bindings}

Ketika sebuah pola **harus** cocok atau fungsi tidak dapat melanjutkan:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Di bawah, kita tahu kita memiliki tepat 4 elemen, terikat sebagai cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` mewajibkan blok `else` untuk **bercabang keluar (diverge)** (return, panic, continue, break).

## Langkah 9 — Pola aktif {#step-9-active-patterns}

Pola yang didefinisikan pengguna:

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

Lihat [language/active-patterns](/id/docs/language/active-patterns) untuk kisah lengkap pola aktif.

## Langkah 10 — Kelengkapan {#step-10-exhaustiveness}

Untuk tipe jumlah ini, kompiler memeriksa bahwa `match` mencakup setiap varian. Hapus satu lengan:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok hilang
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

## Apa yang telah Anda bangun {#what-you-built}

Interpreter kecil yang melatih setiap bentuk pola:

- **Pola varian**: `Token.IntTok(n)`.
- **Pola-or**: `' ' | '\t' | '\n' | '\r'`.
- **Pola rentang**: `'0'..='9'`.
- **Penjaga**: `c if !c.is_whitespace()`.
- **Wildcard**: `_`.
- **Pola irisan**: `[op, rest @ ..]`.
- **Pola rekaman**: `Expr.Lambda { params, body }`.
- **Pengikatan `@`**: `rest @ ..`.
- **Pola uji tipe**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Rantai if-let**: `if let A = x && let B = y && …`.
- **Pola aktif**: `Even()`, `Even_Positive()`.

## Ke mana selanjutnya {#where-to-go-next}

- **[language/patterns](/id/docs/language/patterns)** — tata bahasa pola normatif.
- **[language/active-patterns](/id/docs/language/active-patterns)** — pencocok pola yang didefinisikan pengguna.
- **[language/destructuring](/id/docs/language/destructuring)** — destrukturisasi dalam `let`, penugasan, parameter.
- **[tutorials/parser](/id/docs/tutorials/parser)** — parser kombinator yang lebih besar (langkah berikutnya yang alami).
