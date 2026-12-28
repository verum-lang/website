---
sidebar_position: 12
title: Correspondência de Padrões
description: Construa um pequeno interpretador de linguagem de expressões para ver cada forma de padrão em ação.
locale: "pt-br"
canonicalId: "tutorials/pattern-matching"
canonicalSha256: "873421f459b8e68b"
slug: "/pt-br/docs/tutorials/pattern-matching"
---

# Tutorial: Correspondência de Padrões {#tutorial-pattern-matching}

O sistema de padrões de Verum é um de seus recursos mais expressivos. Este
tutorial percorre a **construção de um pequeno interpretador semelhante a
Scheme** — um analisador léxico, parser e avaliador — para que cada forma
de padrão apareça em contexto, não como um exemplo isolado.

**Tempo: 30 minutos.**

**Pré-requisitos:** [Olá, Mundo](/pt-br/docs/getting-started/hello-world).

## Configuração do projeto {#project-setup}

```bash
verum new mini-scheme --profile application
cd mini-scheme
```

Construa o analisador léxico, o parser e o avaliador passo a passo em `src/main.vr` e teste à medida que avança com `verum run --interp src/main.vr`.

## Passo 0 — A linguagem que vamos interpretar {#step-0-the-language-we-ll-interpret}

```text
(+ 1 2 3)                         ; 6
(if (< x 0) "neg" "pos")          ; "neg" if x < 0 else "pos"
(let ((x 5) (y 10)) (* x y))      ; 50
(lambda (n) (* n n))              ; a function
```

Uma pequena linguagem de S-expressions com inteiros, strings, símbolos,
listas e lambdas.

## Passo 1 — O tipo de token (padrões `or`, padrões de variante) {#step-1-the-token-type-or-patterns-variant-patterns}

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

**Padrões de variante** desestruturam tipos soma. `Token.IntTok(n)`
corresponde à variante `IntTok` e vincula seu payload inteiro a `n`.

Quando um `match` seleciona um valor contendo uma referência, a referência
mantém seu tempo de vida original. Uma função pode retornar esse valor
quando cada braço de retorno obtém suas referências de dados que sobrevivem
à chamada. Uma referência a uma variável local em qualquer braço desse tipo
impede o valor de escapar.

## Passo 2 — O analisador léxico (padrões de intervalo, guardas) {#step-2-the-lexer-range-patterns-guards}

```verum
fn lex(input: &Text) -> List<Token> {
    let mut tokens = List.new();
    let mut chars = input.chars().peekable();

    while let Maybe.Some(c) = chars.next() {
        match c {
            // Padrão or — espaço em branco ASCII:
            ' ' | '\t' | '\n' | '\r' => continue,

            '('  => tokens.push(Token.LParen),
            ')'  => tokens.push(Token.RParen),

            // Padrão de intervalo — início de dígito decimal:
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

            // Guarda — qualquer caractere de símbolo que não seja espaço em branco:
            c if !c.is_whitespace() => {
                let mut s = c.to_text();
                while let Maybe.Some(&d) = chars.peek() {
                    if d.is_whitespace() || d == '(' || d == ')' { break; }
                    s.push(d); chars.next();
                }
                tokens.push(Token.SymTok(s));
            }

            // Curinga — ignora qualquer espaço em branco Unicode restante:
            _ => continue,
        }
    }
    tokens
}
```

**Padrões `or`** (`' ' | '\t' | '\n' | '\r'`) correspondem a qualquer um
dentre vários literais.
**Padrões de intervalo** (`'0'..='9'`) correspondem a qualquer caractere
em um intervalo inclusivo.
**Guardas** (`c if !c.is_whitespace()`) testam um predicado sobre a
variável já vinculada. **Curingas** (`_`) correspondem a qualquer coisa
restante.

## Passo 3 — A AST (variante recursiva) {#step-3-the-ast-recursive-variant}

```verum
@derive(Clone)
type Expr is
    | IntLit(Int)
    | StrLit(Text)
    | Symbol(Text)
    | List(List<Heap<Expr>>)                // recursivo via Heap
    | Lambda { params: List<Text>, body: Heap<Expr> };
```

`List<Heap<Expr>>` é recursivo; `Heap<T>` quebra o ciclo para o cálculo
de tamanho.

## Passo 4 — O parser (padrões de fatia, padrões aninhados) {#step-4-the-parser-slice-patterns-nested-patterns}

Primeiro, um cursor sobre a lista de tokens:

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
        Token.RParen    => Maybe.None,       // inesperado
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

**`match tokens.next()?`** — `?` propaga `Maybe.None`.

## Passo 5 — O avaliador (padrões de registro, vinculação `@`) {#step-5-the-evaluator-record-patterns-binding}

Defina a representação de valor em tempo de execução e o ambiente léxico:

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

Agora implemente o avaliador e seus auxiliares de forma especial:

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

        // Padrão de fatia — o primeiro elemento escolhe a forma:
        Expr.List(items) => match items.as_slice() {
            [] => Value.Nil,

            // Forma especial: (+ a b c ...)
            [op, rest @ ..] if is_symbol(op, &"+") => {
                rest.iter()
                    .map(|e| eval(&**e, env).as_int())
                    .sum()
                    |> Value.Int
            }

            // Forma especial: (* a b c ...)
            [op, rest @ ..] if is_symbol(op, &"*") => {
                let mut prod = 1;
                for e in rest.iter() {
                    prod = prod * eval(&**e, env).as_int();
                }
                Value.Int(prod)
            }

            // Forma especial: (if cond then else)
            [op, cond, t, f] if is_symbol(op, &"if") => {
                if eval(&**cond, env).is_truthy() { eval(&**t, env) }
                else                              { eval(&**f, env) }
            }

            // Forma especial: (let ((x 1) (y 2)) body)
            [op, bindings, body] if is_symbol(op, &"let") => {
                eval_let(&**bindings, &**body, env)
            }

            // Forma especial: (lambda (x ...) body)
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

            // Chamada de função:
            [func, args @ ..] => eval_call(&**func, args, env),
        }

        // Padrão de registro — corresponde aos campos de Lambda:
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

**Padrões de fatia**: `[op, rest @ ..]` vincula o primeiro elemento a `op`
e o restante como uma fatia chamada `rest`. **`rest @ ..`** é a forma de
vinculação `@` — ela dá um nome ao restante `..`, que de outro modo seria
anônimo (Verum também aceita a forma abreviada `[op, ..rest]`).

**Padrões de registro**: `Expr.Lambda { params, body }` desestrutura os
campos da variante de registro.

## Passo 6 — O operador `is` e padrões de teste de tipo {#step-6-the-is-operator-and-type-test-patterns}

O operador `is` de Verum é uma forma compacta de testar um padrão sem um
`match` completo:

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

Use `is` para verificações booleanas de padrões (vinculações introduzidas
dentro de um padrão `is` não se propagam através de `&&` fora de condições
`if`/`while` — use `if let` ou `match` quando precisar do payload
desestruturado).

E padrões de teste de tipo refinam um valor pelo seu tipo em tempo de compilação:

```verum
fn describe_typed<T>(v: T) -> Text {
    match v {
        v is Int         => f"int {v}",       // v refinado para Int
        v is Text        => f"str {v:?}",
        v is List<Value> => f"list of {v.len()}",
        _                => "unknown",
    }
}
```

## Passo 7 — `if let` e `while let` {#step-7-if-let-and-while-let}

Para testes de variante única:

```verum
// Desestrutura se houver correspondência:
if let Expr.Symbol(name) = &first_item {
    print(f"got symbol: {name}");
}

// Laço enquanto houver correspondência:
while let Maybe.Some(tok) = tokens.next() {
    process(tok);
}

// Encadeia com && para verificações de múltiplas vinculações:
if let Expr.Symbol(op) = &head
   && let Expr.IntLit(n) = &arg
   && op == "double"
{
    return Value.Int(n * 2);
}
```

Uma vinculação `ref` toma emprestado o payload selecionado para uso no ramo
bem-sucedido. Use `ref mut` quando o alvo permitir escrita. Cada guarda em
uma cadeia enxerga as vinculações das guardas anteriores bem-sucedidas. Se
uma guarda falhar, a execução entra no `else` com as vinculações externas e
quaisquer movimentações já realizadas ao avaliar as guardas.

## Passo 8 — `let else` para vinculações refutáveis {#step-8-let-else-for-refutable-bindings}

Quando um padrão **precisa** corresponder ou a função não pode prosseguir:

```verum
fn eval_if(items: &[Heap<Expr>], env: &mut Env) -> Value {
    let [_, cond, t, f] = items else {
        panic("malformed if");
    };
    // Abaixo, sabemos que temos exatamente 4 elementos, vinculados como cond/t/f.
    if eval(&**cond, env).is_truthy() { eval(&**t, env) } else { eval(&**f, env) }
}
```

`let else` exige que o bloco `else` **divirja** (`return`, `panic`,
`continue`, `break`).

## Passo 9 — Padrões ativos {#step-9-active-patterns}

Padrões definidos pelo usuário:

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

Veja [language/active-patterns](/pt-br/docs/language/active-patterns) para
a explicação completa sobre padrões ativos.

## Passo 10 — Exaustividade {#step-10-exhaustiveness}

Para este tipo soma, o compilador verifica se o `match` cobre todas as
variantes. Remova um braço:

```verum
fn description(t: &Token) -> Text {
    match t {
        Token.LParen     => "left paren".to_text(),
        Token.RParen     => "right paren".to_text(),
        Token.IntTok(n)  => f"int {n}",
        Token.StrTok(s)  => f"str {s:?}",
        // Token.SymTok ausente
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

## O que você construiu {#what-you-built}

Um pequeno interpretador que exercita todas as formas de padrão:

- **Padrões de variante**: `Token.IntTok(n)`.
- **Padrões `or`**: `' ' | '\t' | '\n' | '\r'`.
- **Padrões de intervalo**: `'0'..='9'`.
- **Guardas**: `c if !c.is_whitespace()`.
- **Curingas**: `_`.
- **Padrões de fatia**: `[op, rest @ ..]`.
- **Padrões de registro**: `Expr.Lambda { params, body }`.
- **Vinculação `@`**: `rest @ ..`.
- **Padrões de teste de tipo**: `v is Int`.
- **`if let` / `while let` / `let else`**.
- **Cadeias de `if let`**: `if let A = x && let B = y && …`.
- **Padrões ativos**: `Even()`, `Even_Positive()`.

## Para onde ir a seguir {#where-to-go-next}

- **[language/patterns](/pt-br/docs/language/patterns)** — a gramática
  normativa de padrões.
- **[language/active-patterns](/pt-br/docs/language/active-patterns)** —
  comparadores de padrões definidos pelo usuário.
- **[language/destructuring](/pt-br/docs/language/destructuring)** —
  desestruturação em `let`, atribuição e parâmetros.
- **[tutorials/parser](/pt-br/docs/tutorials/parser)** — um parser por
  combinadores maior (o próximo passo natural).
