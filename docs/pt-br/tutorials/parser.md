---
sidebar_position: 5
title: Escreva um parser do zero
description: "Parsing no estilo de combinadores com fatias &Text e resultados com tipos de refinamento."
locale: "pt-br"
canonicalId: "tutorials/parser"
canonicalSha256: "169dbbd4546684e5"
slug: "/pt-br/docs/tutorials/parser"
---

# Escreva um parser do zero {#write-a-parser-from-scratch}

**Tempo: 45 minutos. Pré-requisitos: [Tour pela linguagem](/pt-br/docs/getting-started/tour),
[Padrões](/pt-br/docs/language/patterns).**

Vamos construir um parser para uma pequena linguagem de expressões:

```
expr   = term { ('+' | '-') term }
term   = factor { ('*' | '/') factor }
factor = number | '(' expr ')'
number = integer | float
```

Ao longo do caminho, vamos:

- Representar o parser como um tipo de função `fn(&Text, Int) -> Maybe<(T, Int)>`
  em que o cursor é um deslocamento de byte UTF-8.
- Construir combinadores (`map`, `alt`, `seq`, `many`, `opt`).
- Exportar uma hierarquia limpa do módulo `parser`.
- Adicionar testes de unidade e de propriedade em `tests/` e um pequeno REPL.

## 1. Os tipos e a raiz do módulo {#1-the-types-and-module-root}

`src/parser/types.vr`:

```verum
/// Um parser consome a entrada a partir do deslocamento de byte UTF-8 `pos` e
/// retorna `Maybe.Some((value, new_pos))` ou `Maybe.None` quando não houver correspondência.
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Nossa AST.
public type Expr is
    | Num(Float)
    | Add  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Sub  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Mul  { public left: Heap<Expr>, public right: Heap<Expr> }
    | Div  { public left: Heap<Expr>, public right: Heap<Expr> };

/// Erros de parsing carregam a posição em bytes + descrição do que era esperado.
public type ParseError is { public pos: Int, public expected: Text };
```

`src/parser/mod.vr` reexporta a superfície pública do módulo
`parser`:

```verum
public mount self.types.*;
public mount self.atoms.*;
public mount self.combinators.*;
public mount self.grammar.parse;
public mount self.eval.eval;
```

## 2. Combinadores atômicos {#2-atomic-combinators}

`Text.len()` retorna o comprimento em bytes UTF-8, `Text.char_at(byte_pos)`
decodifica o escalar em um limite de byte UTF-8 (retornando `Maybe.None` no
fim da entrada ou no meio de um ponto de código), `Char.len_utf8()` fornece
sua largura em bytes e `Text.slice(start, end)` fatia por intervalo de bytes.
Manter `pos` consistentemente em bytes UTF-8 torna todo combinador sólido
para qualquer entrada Unicode arbitrária.

`src/parser/atoms.vr`:

```verum
mount super.types.Parser;

/// Casa exatamente um único caractere.
public fn char(c: Char) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if ch == c => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Casa qualquer caractere que satisfaça o predicado.
public fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    move |input, pos| {
        match input.char_at(pos) {
            Maybe.Some(ch) if pred(ch) => Maybe.Some((ch, pos + ch.len_utf8())),
            _ => Maybe.None,
        }
    }
}

/// Casa uma sequência de espaços em branco (possivelmente vazia).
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

/// Casa uma palavra-chave específica (correspondência exata não vazia).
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

### Parser de números {#number-parser}

Adicione `number` em `src/parser/atoms.vr`:

```verum
public fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Sinal opcional
        if let Maybe.Some(c) = input.char_at(p) {
            if c == '-' || c == '+' { p += c.len_utf8(); }
        }

        // Dígitos antes do ponto decimal
        let int_start = p;
        while let Maybe.Some(c) = input.char_at(p) {
            if !c.is_ascii_digit() { break; }
            p += c.len_utf8();
        }
        if p == int_start { return Maybe.None; }

        // Ponto decimal opcional + mais dígitos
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

## 3. Combinadores de combinadores {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount super.types.Parser;

/// Transforma o valor analisado.
public fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Tenta `a`; se falhar, tenta `b` na mesma posição.
public fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sequência: executa `a`, depois `b` ao final dele.
public fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sequência, mantendo apenas o valor da esquerda.
public fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sequência, mantendo apenas o valor da direita.
public fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zero ou mais ocorrências.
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

/// Uma ou mais ocorrências.
public fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest.into_iter());
        Maybe.Some((out, p2))
    }
}

/// Opcional.
public fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Delimita com tokens, descartando os delimitadores.
public fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analisa `p` separado por `sep`, pelo menos uma vez.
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

## 4. A gramática {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount super.types.{Expr, ParseError, Parser};
mount super.atoms.{char, number, whitespace};
mount super.combinators.{alt, left, map, right};

/// Expressão: term ((+|-) term)*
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

/// Termo: factor ((*|/) factor)*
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

/// Fator: number | '(' expr ')'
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

/// Nível superior: analisa uma entrada completa; retorna erro com posição em bytes em caso de falha.
public fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consome espaços em branco finais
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

## 5. Um avaliador para a AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL em `src/main.vr` {#6-repl-in-src-main-vr}

```verum
mount core.io.stdio.{eprintln, print, println, stdin};
mount self.parser.{eval, parse};

fn main() {
    let mut input = stdin();
    loop {
        print(&"> ");
        let mut line = Text.new();
        match input.read_line(&mut line) {
            Result.Ok(0) | Result.Err(_) => break,   // EOF ou erro de E/S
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

Para prompts rápidos de uma única linha em que não é necessário distinguir EOF
de uma linha vazia, `core.io.stdio.read_line()` também fornece um auxiliar
sem argumentos que retorna `IoResult<Text>`.

## 7. Testes {#7-tests}

`verum test` descobre funções `@test` e `@property` de nível superior em
arquivos sob `tests/`. Coloque os testes do parser em `tests/parser_test.vr`:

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
    assert_eq(p(&"10 - 2 - 3"), 5.0);       // associativo à esquerda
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
    // Analisa um float finito renderizado; espera obtê-lo de volta.
    let s = n.to_text();
    let parsed = parse(&s).unwrap();
    match parsed {
        Expr.Num(got) => {
            // Igual dentro do arredondamento de ponto flutuante.
            assert((got - n).abs() < 0.0001);
        }
        _ => unreachable(),
    }
}
```

## 8. Execução {#8-run-it}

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

## Notas de design {#design-notes}

### Por que closures, e não um protocolo? {#why-closures-not-a-protocol}

Definimos `Parser<T>` como um tipo de função (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Isso nos proporciona:
- Zero sobrecarga — cada combinador é apenas uma closure.
- Componível — tipos de retorno são funções simples, sem precisar
  encaixotar em `Heap<dyn Parser>`.
- Sem malabarismos no nível de tipos — combinadores se compõem por meio de
  funções genéricas comuns.

### Por que não rastrear `pos` com refinamentos? {#why-not-track-pos-with-refinements}

Você poderia refinar `pos: Int { 0 <= self && self <= input.len() }` — o
resolvedor prova que os índices permanecem dentro dos limites, e as verificações
de limites de `input.slice(...)` podem ser descarregadas estaticamente. Por
didática pulamos isso; para parsers em produção, vale a pena.

### Por que `Heap<Expr>` em variantes recursivas? {#why-heap-in-recursive-variants}

Tipos soma são uniões etiquetadas; uma variante que contivesse outro
`Expr` diretamente teria tamanho infinito. `Heap<Expr>` é a
indireção que quebra a recursão — exatamente uma alocação no heap
por nó da AST.

### Mensagens de erro {#error-messages}

Parsers reais acumulam contexto de erro (conjuntos esperados, posição de erro
mais distante, código-fonte formatado com um circunflexo). Esta versão inicial
basta para um REPL; um tipo de resultado de combinador que acumula erros é o
próximo passo.

## O que você aprendeu {#what-you-learned}

- **Combinadores de parser**: funções de primeira classe + genéricos + closures.
- **Rastreamento de cursor sólido em UTF-8**: `Text.char_at`, `Char.len_utf8`
  e `Text.slice`.
- **Formato recursivo de AST**: tipos soma + indireção `Heap<T>`.
- **Interpretador baseado em padrões**: `match` sobre variantes de `Expr`.
- **Testes baseados em propriedades**: invariantes de ida e volta em `tests/`.

## Próximos passos {#next}

- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)** —
  anote este parser com invariantes (por exemplo, `AST size ≤ input length`).
- Estenda a gramática com variáveis, `let` e funções — você vai querer um
  `ParserCtx` para propagar o estado. Essa é a porta de entrada para um
  compilador real.

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — a correspondência usada em
  `eval` e no tratamento de erros.
- **[base → Maybe](/pt-br/docs/stdlib/base#maybe-optional-value)** —
  o operador `?` brilha no parsing com combinadores.
