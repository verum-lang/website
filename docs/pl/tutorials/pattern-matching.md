---
sidebar_position: 12
title: Dopasowywanie wzorców
description: Zbuduj mały interpreter języka wyrażeń, aby zobaczyć każdą formę wzorca w akcji.
locale: "pl"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/pl/docs/tutorials/pattern-matching"
---

# Samouczek: Dopasowywanie wzorców {#tutorial-pattern-matching}

System wzorców Verum to jedna z jego najbardziej wyrazistych cech. Ten
samouczek prowadzi przez **budowę małego interpretera w stylu Scheme** —
leksera, parsera i ewaluatora — tak, aby każda forma wzorca pojawiała się
w kontekście, a nie jako oderwany przykład.

**Czas: 30 minut.**

**Wymagania wstępne:** [Hello, World](/pl/docs/getting-started/hello-world).

## Konfiguracja projektu {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Buduj lekser, parser i ewaluator krok po kroku w pliku `src/main.vr` i testuj na bieżąco za pomocą `verum run --interp src/main.vr`.

## Krok 0 — Język, który będziemy interpretować {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Niewielki język S-wyrażeń z liczbami całkowitymi, napisami, symbolami,
listami oraz lambdami.

## Krok 1 — Typ tokenu (wzorce alternatywne, wzorce wariantów) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Wzorce wariantów** destrukturyzują typy sumaryczne. `Token.IntTok(n)`
dopasowuje wariant `IntTok` i wiąże jego całkowity ładunek z `n`.

Gdy `match` wybiera wartość zawierającą referencję, referencja zachowuje
swój pierwotny czas życia. Funkcja może zwrócić tę wartość wtedy, gdy
każda zwracająca gałąź pobiera swoje referencje z danych żyjących dłużej
niż wywołanie. Referencja do zmiennej lokalnej w którejkolwiek z takich
gałęzi uniemożliwia ucieczkę wartości.

## Krok 2 — Lekser (wzorce zakresowe, strażnicy) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Wzorzec alternatywny — białe znaki ASCII:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Wzorzec zakresowy — początek cyfry dziesiętnej:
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

            // Strażnik — dowolny niebiały znak symbolu:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Symbol wieloznaczny — pomiń pozostałe białe znaki Unicode:
            _ => continue,
        }
    }
    tokens
}
```

**Wzorce alternatywne (or-patterns)** (`' ' | '\t' | '\n' | '\r'`)
dopasowują dowolny z kilku literałów. **Wzorce zakresowe** (`'0'..='9'`)
dopasowują dowolny znak z przedziału domkniętego. **Strażnicy**
(`c if !c.is_whitespace()`) sprawdzają predykat na już powiązanej
zmiennej. **Symbole wieloznaczne** (`_`) dopasowują wszystko, co
pozostało.

## Krok 3 — AST (wariant rekurencyjny) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // rekurencyjny przez Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` jest rekurencyjne; `Heap<T>` przerywa cykl podczas
obliczania rozmiaru.

## Krok 4 — Parser (wzorce wycinków, wzorce zagnieżdżone) {#step-4-the-parser-slice-patterns-nested-patterns}

Najpierw kursor po liście tokenów:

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
        Token.RParen    => Maybe.None,       // nieoczekiwany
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

**`match tokens.next()?`** — `?` propaguje `Maybe.None`.

## Krok 5 — Ewaluator (wzorce rekordowe, wiązanie `@`) {#step-5-the-evaluator-record-patterns-binding}

Zdefiniuj reprezentację wartości w czasie wykonania oraz środowisko leksykalne:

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

Teraz zaimplementuj ewaluator i jego funkcje pomocnicze dla form specjalnych:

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

        // Wzorzec wycinka — pierwszy element wybiera formę:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Forma specjalna: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Forma specjalna: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Forma specjalna: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Forma specjalna: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Forma specjalna: (lambda (x ...) body)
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

            // Wywołanie funkcji:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Wzorzec rekordowy — dopasowanie pól Lambda:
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

**Wzorce wycinków**: `[op, rest @ ..]` wiąże pierwszy element z `op`,
a resztę jako wycinek o nazwie `rest`. **`rest @ ..`** to forma wiązania
`@` — nadaje nazwę skądinąd anonimowej reszcie `..` (Verum akceptuje
również zapis skrócony `[op, ..rest]`).

**Wzorce rekordowe**: `Expr.Lambda { params, body }` destrukturyzuje
pola wariantu rekordowego.

## Krok 6 — Operator `is` oraz wzorce testów typów {#step-6-the-is-operator-and-type-test-patterns}

Operator `is` w Verum to zwięzły sposób na sprawdzenie wzorca bez
pełnego `match`:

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

Używaj `is` do logicznych sprawdzeń wzorca (wiązania wprowadzone wewnątrz
wzorca `is` nie propagują się przez `&&` poza warunkami `if`/`while` —
użyj `if let` lub `match`, gdy potrzebujesz zdestrukturyzowanego ładunku).

Oraz wzorce testów typów zawężają wartość według jej typu z czasu kompilacji:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v zawężone do Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Krok 7 — `if let` i `while let` {#step-7-if-let-and-while-let}

Dla testów pojedynczego wariantu:

```verum
// Destrukturyzuj w przypadku dopasowania:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Pętla dopóki zachodzi dopasowanie:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Łączenie za pomocą && dla sprawdzeń wielokrotnego wiązania:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Wiązanie `ref` pożycza wybrany ładunek do użycia w pomyślnej gałęzi.
Użyj `ref mut`, gdy obiekt dopasowania pozwala na zapis. Każdy strażnik
w łańcuchu widzi wiązania z poprzedzających udanych strażników. Jeśli
którykolwiek strażnik zawiedzie, wykonanie przechodzi do `else` z
zewnętrznymi wiązaniami i wszystkimi przeniesieniami (moves) już
wykonanymi podczas ewaluacji strażników.

## Krok 8 — `let else` dla wiązań odrzucalnych {#step-8-let-else-for-refutable-bindings}

Gdy wzorzec **musi** pasować albo funkcja nie może kontynuować:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Poniżej wiemy, że mamy dokładnie 4 elementy, związane jako cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` wymaga, aby blok `else` **rozbiegał** (return, panic,
continue, break).

## Krok 9 — Wzorce aktywne {#step-9-active-patterns}

Wzorce definiowane przez użytkownika:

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

Zobacz [language/active-patterns](/pl/docs/language/active-patterns), aby
poznać pełną historię wzorców aktywnych.

## Krok 10 — Wyczerpywalność {#step-10-exhaustiveness}

Dla tego typu sumarycznego kompilator sprawdza, czy `match` pokrywa
każdy wariant. Usuń jedną gałąź:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // brak Token.SymTok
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

## Co zbudowałeś {#what-you-built}

Mały interpreter wykorzystujący każdą formę wzorca:

- **Wzorce wariantów**: `Token.IntTok(n)`.
- **Wzorce alternatywne**: `' ' | '\t' | '\n' | '\r'`.
- **Wzorce zakresowe**: `'0'..='9'`.
- **Strażnicy**: `c if !c.is_whitespace()`.
- **Symbole wieloznaczne**: `_`.
- **Wzorce wycinków**: `[op, rest @ ..]`.
- **Wzorce rekordowe**: `Expr.Lambda { params, body }`.
- **Wiązanie `@`**: `rest @ ..`.
- **Wzorce testów typów**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Łańcuchy `if let`**: `if let A = x && let B = y && …`.
- **Wzorce aktywne**: `Even()`, `Even_Positive()`.

## Dokąd dalej {#where-to-go-next}

- **[language/patterns](/pl/docs/language/patterns)** — normatywna
  gramatyka wzorców.
- **[language/active-patterns](/pl/docs/language/active-patterns)** —
  dopasowywacze wzorców definiowane przez użytkownika.
- **[language/destructuring](/pl/docs/language/destructuring)** —
  destrukturyzacja w `let`, przypisaniach, parametrach.
- **[tutorials/parser](/pl/docs/tutorials/parser)** — większy parser
  kombinatorowy (naturalny kolejny krok).
