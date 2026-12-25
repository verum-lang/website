---
sidebar_position: 5
title: Escreva um parser do zero
description: "Parsing no estilo de combinadores com fatias `&Text` e resultados com tipos de refinamento."
locale: "pt-br"
canonicalId: "tutorials/parser"
canonicalSha256: "bc868581eee67029"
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

- Representar o parser como um tipo de função `fn(&Text, Int) -> Maybe<(T, Int)>`.
- Construir combinadores (`map`, `alt`, `seq`, `many`, `opt`).
- Usar tipos de refinamento no cursor para que «posição dentro da entrada»
  seja sempre sólida.
- Adicionar testes abrangentes e um pequeno REPL.

## 1. Os tipos {#1-the-types}

`src/parser/types.vr`:

```verum
/// Um parser consome uma fatia a partir de `pos` e retorna
/// `Some((value, new_pos))` ou `None` (sem correspondência nesta posição).
public type Parser<T> is fn(input: &Text, pos: Int) -> Maybe<(T, Int)>;

/// Nossa AST.
public type Expr is
    | Num(Float)
    | Add  { left: Heap<Expr>, right: Heap<Expr> }
    | Sub  { left: Heap<Expr>, right: Heap<Expr> }
    | Mul  { left: Heap<Expr>, right: Heap<Expr> }
    | Div  { left: Heap<Expr>, right: Heap<Expr> };

/// Erros de parsing carregam posição + mensagem.
public type ParseError is { pos: Int, expected: Text };
```

## 2. Combinadores atômicos {#2-atomic-combinators}

`src/parser/atoms.vr`:

```verum
mount .super.types.*;

/// Corresponde exatamente a um único caractere.
fn char(c: Char) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() && input.chars().nth(pos).unwrap() == c {
            Maybe.Some((c, pos + 1))
        } else {
            Maybe.None
        }
    }
}

/// Corresponde a qualquer caractere que satisfaça o predicado.
fn satisfy(pred: fn(Char) -> Bool) -> Parser<Char> {
    |input, pos| {
        if pos < input.len() {
            let c = input.chars().nth(pos).unwrap();
            if pred(c) { Maybe.Some((c, pos + 1)) } else { Maybe.None }
        } else { Maybe.None }
    }
}

/// Corresponde a uma sequência de espaços em branco (possivelmente vazia).
fn whitespace() -> Parser<()> {
    |input, pos| {
        let mut p = pos;
        while p < input.len() && input.chars().nth(p).unwrap().is_whitespace() {
            p += 1;
        }
        Maybe.Some(((), p))
    }
}

/// Corresponde a uma palavra-chave específica (correspondência exata não vazia).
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

### Parser de números {#number-parser}

```verum
fn number() -> Parser<Float> {
    |input, pos| {
        let start = pos;
        let mut p = pos;

        // Sinal opcional
        if p < input.len() {
            let c = input.chars().nth(p).unwrap();
            if c == '-' || c == '+' { p += 1; }
        }

        // Dígitos antes do ponto decimal
        let int_start = p;
        while p < input.len() && input.chars().nth(p).unwrap().is_ascii_digit() {
            p += 1;
        }
        if p == int_start { return Maybe.None; }

        // Ponto decimal opcional + mais dígitos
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

## 3. Combinadores de combinadores {#3-combinator-combinators}

`src/parser/combinators.vr`:

```verum
mount .super.types.*;

/// Transforma o valor analisado.
fn map<A, B>(p: Parser<A>, f: fn(A) -> B) -> Parser<B> {
    move |input, pos| p(input, pos).map(|(v, p)| (f(v), p))
}

/// Tenta `a`; se falhar, tenta `b` na mesma posição.
fn alt<T>(a: Parser<T>, b: Parser<T>) -> Parser<T> {
    move |input, pos| match a(input, pos) {
        Maybe.Some(r) => Maybe.Some(r),
        Maybe.None    => b(input, pos),
    }
}

/// Sequência: executa `a`, depois `b` ao final dele.
fn seq<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<(A, B)> {
    move |input, pos| {
        let (va, p1) = a(input, pos)?;
        let (vb, p2) = b(input, p1)?;
        Maybe.Some(((va, vb), p2))
    }
}

/// Sequência, mantendo apenas o valor à esquerda.
fn left<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<A> {
    map(seq(a, b), |(av, _)| av)
}

/// Sequência, mantendo apenas o valor à direita.
fn right<A, B>(a: Parser<A>, b: Parser<B>) -> Parser<B> {
    map(seq(a, b), |(_, bv)| bv)
}

/// Zero ou mais.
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

/// Um ou mais.
fn many1<T>(p: Parser<T>) -> Parser<List<T>> {
    move |input, pos| {
        let (first, p1) = p(input, pos)?;
        let (rest, p2) = many(p)(input, p1)?;
        let mut out = [first];
        out.extend(rest);
        Maybe.Some((out, p2))
    }
}

/// Opcional.
fn opt<T>(p: Parser<T>) -> Parser<Maybe<T>> {
    move |input, pos| match p(input, pos) {
        Maybe.Some((v, new_pos)) => Maybe.Some((Maybe.Some(v), new_pos)),
        Maybe.None               => Maybe.Some((Maybe.None,    pos)),
    }
}

/// Envolve com delimitadores, descartando-os.
fn between<A, B, T>(open: Parser<A>, p: Parser<T>, close: Parser<B>) -> Parser<T> {
    right(open, left(p, close))
}

/// Analisa `p` separado por `sep`, pelo menos uma vez.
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

## 4. A gramática {#4-the-grammar}

`src/parser/grammar.vr`:

```verum
mount .super.types.*;
mount .super.atoms.*;
mount .super.combinators.*;

/// Expressão: term ((+|-) term)*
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

/// Termo: factor ((*|/) factor)*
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

/// Fator: number | '(' expr ')'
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

/// Nível superior: analisa uma entrada completa; retorna erro com posição em caso de falha.
fn parse(input: &Text) -> Result<Expr, ParseError> {
    match expr()(input, 0) {
        Maybe.Some((e, p)) => {
            // Consome espaços em branco finais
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

## 5. Um avaliador para a AST {#5-an-evaluator-for-the-ast}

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

## 6. REPL em `src/main.vr` {#6-repl-in-src-main-vr}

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

## 7. Testes {#7-tests}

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
        assert_eq(p("10 - 2 - 3"), 5.0);       // associativo à esquerda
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
        // Analisa um float renderizado; espera o mesmo valor de volta.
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
}
```

## 8. Execute {#8-run-it}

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

## Notas de design {#design-notes}

### Por que closures, e não um trait? {#why-closures-not-a-trait}

Definimos `Parser<T>` como um tipo de função (`fn(&Text, Int) -> Maybe<(T, Int)>`).
Isso nos dá:
- Sobrecarga zero — cada combinador é apenas uma closure.
- Componibilidade — os tipos de retorno são funções simples, nada para
  embrulhar em um `Heap<dyn Parser>`.
- Sem malabarismos em nível de tipo — combinadores se compõem via funções
  genéricas comuns.

### Por que não rastrear `pos` com refinamentos? {#why-not-track-pos-with-refinements}

Você poderia refinar `pos: Int { self <= input.len() }` — o solucionador
prova que os índices permanecem dentro dos limites, e `input[pos]` se
torna seguro sem verificações em tempo de execução. Por razões pedagógicas,
pulamos isso; para parsers de produção, vale a pena.

### Por que `Heap<Expr>` em variantes recursivas? {#why-heap-in-recursive-variants}

Tipos soma são uniões marcadas (tagged unions); uma variante que contivesse
outro `Expr` diretamente teria tamanho infinito. `Heap<Expr>` é a
indireção que quebra a recursão — exatamente uma alocação no heap por nó
da AST.

### Mensagens de erro {#error-messages}

Parsers reais acumulam contexto de erro (conjuntos esperados, posição de
erro mais distante, código-fonte formatado com um indicador `^`). Esta
versão inicial basta para um REPL; uma mônada de rastreamento de erros no
estilo `combine` é o próximo passo.

## O que você aprendeu {#what-you-learned}

- **Combinadores de parser**: funções de primeira classe + genéricos + closures.
- **Formato recursivo de AST**: tipos soma + indireção `Heap<T>`.
- **Interpretador baseado em padrões**: `match` sobre variantes de `Expr`.
- **Testes de propriedade**: invariantes de ida e volta (round-trip).

## Próximos passos {#next}

- **[Tutorial de estrutura de dados verificada](/pt-br/docs/tutorials/verified-data-structure)** —
  anote este parser com invariantes (ex.: `tamanho da AST ≤ comprimento da entrada`).
- Estenda a gramática com variáveis, `let`, funções — você vai querer um
  `ParserCtx` para encadear o estado. Essa é a porta de entrada para um
  compilador real.

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — a correspondência usada em
  `eval` e no tratamento de erros.
- **[base → Maybe](/pt-br/docs/stdlib/base#maybe-optional-value)** —
  o operador `?` brilha no parsing por combinadores.
