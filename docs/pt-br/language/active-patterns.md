---
sidebar_position: 33
title: Padrões Ativos
description: "Padrões definidos pelo usuário no estilo F# — totais, parciais e parametrizados."
locale: "pt-br"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/pt-br/docs/language/active-patterns"
---

# Padrões Ativos {#active-patterns}

Um **padrão ativo** (*active pattern*) é um ramo de correspondência definido pelo usuário. Ele se parece e se comporta como um padrão de construtor, mas a lógica de correspondência é um corpo de função comum — o que significa que o mecanismo de correspondência pode computar, analisar ou inspecionar a entrada antes de decidir se (e como) ela corresponde.

Esta página documenta:

- Como **declarar** um padrão ativo (`pattern …`).
- Como **usar** um padrão ativo em ramos de `match`.
- A diferença entre padrões **totais** e **parciais**.
- Combinadores de padrões (`&`, `|`).

## Início rápido {#quick-start}

Execute hoje um classificador total com tipo soma para modelar visões de padrão personalizadas de forma limpa em Verum executável:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## Um primeiro exemplo {#a-first-example}

O padrão idiomático de «números pares» no estilo F#:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

A declaração `pattern Even(n: Int) -> Bool = n % 2 == 0;` lê-se:
*"`Even` é um padrão que recebe um `Int` e corresponde quando `n % 2 == 0`."*

No ramo do `match`, `Even()` não carrega argumentos entre parênteses porque `n` é o próprio sujeito da correspondência. Os parênteses vazios são o sinal de que este é um padrão **total** — ele sempre chega a uma decisão sim/não e não extrai subvalores.

## Gramática de declaração {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* parâmetros para o padrão *)
pattern_params      = [ param , { ',' , param } ] ;  (* o(s) sujeito(s) da correspondência *)
```

O **tipo de resultado** do padrão determina sua categoria:

| Tipo de resultado | Espécie | Significado                                       |
|-------------------|---------|---------------------------------------------------|
| `Bool`            | Total   | O sujeito corresponde? Sem extração.              |
| `Maybe<T>`        | Parcial | Se o sujeito corresponder, extrai um `T`.         |

## Padrões totais {#total-patterns}

Retornam `Bool`. Use-os para testar uma condição como um padrão:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

Combinados com o E-de-padrões `&`, eles se compõem:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&` corresponde quando **ambos** os padrões correspondem. Ao contrário de `|` (ou-padrão), `&` não introduz nenhuma ramificação; ele encadeia o mesmo sujeito através de duas condições.

## Padrões parametrizados {#parameterised-patterns}

Um padrão pode receber **parâmetros de padrão** — valores fornecidos no local da correspondência — além do sujeito da correspondência. A gramática usa dois grupos entre parênteses:

```verum
//                   parâmetros do padrão     sujeito da correspondência
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

O **primeiro** grupo entre parênteses contém os parâmetros do padrão;
o **segundo** contém o sujeito da correspondência. Padrões totais parametrizados sempre usam parênteses duplos em ramos de `match`: `InRange(0, 100)()`.

:::caution{title="Parâmetros de padrão são analisados sintaticamente, mas ainda não passam pela verificação de tipos"}

O analisador sintático aceita a sintaxe parametrizada de dois grupos (`pattern Name(p: T)(subject: U)`),
mas atualmente descarta o primeiro grupo de parâmetros ao construir `PatternDecl`,
e `verum_types` registra apenas os parâmetros do sujeito da correspondência. Até que a
vinculação de parâmetros seja conectada na verificação e no rebaixamento, use padrões ativos
totais/parciais sem parâmetros ou guardas `if` em `match` para predicados parametrizados por valor.

:::

## Padrões parciais {#partial-patterns}

Um padrão que retorna `Maybe<T>` é **parcial**: ao corresponder, ele produz um `T` que o ramo de `match` pode vincular:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

Os segundos parênteses `(n)` contêm um **padrão de vinculação** — um padrão comum que vincula o que quer que o padrão parcial tenha extraído.

Padrões parciais parametrizados funcionam da mesma maneira:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

Ou a forma enxuta sem parâmetros:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## Uso de padrões em posições aninhadas {#using-patterns-in-nested-positions}

Padrões ativos aparecem **em qualquer lugar onde um padrão possa aparecer** — não apenas no nível superior em `match`:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

Eles se compõem com desestruturação, `let else`, cadeias de `if let` e padrões de fluxo (*stream patterns*).

## Interação com guardas {#interaction-with-guards}

Padrões ativos substituem a maioria dos usos de guardas `if` em ramos de `match`. As duas formas são intercambiáveis, mas carregam intenções diferentes:

```verum
// Forma com guarda: a condição é ad hoc, local a este ramo.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// Forma com padrão ativo: a condição é nomeada, reutilizável e composicional.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

Prefira padrões ativos quando a condição for reutilizável ou aparecer em vários locais; prefira guardas para verificações pontuais.

## Visibilidade {#visibility}

Um `public pattern` é exportado como qualquer outro item de nível superior. Padrões privados são locais ao módulo. Padrões ativos são sempre declarações de nível superior — blocos `implement` admitem funções, tipos associados, constantes e cláusulas `proof`, não itens `pattern` —, portanto um padrão com escopo em um tipo genérico declara seus próprios parâmetros de tipo:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## Padrões genéricos {#generic-patterns}

Padrões podem ser genéricos sobre o tipo de seu sujeito:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

Parâmetros de tipo são declarados com a sintaxe genérica comum (colchetes angulares).

## Exaustividade {#exhaustiveness}

Padrões ativos são **opacos** para o verificador de exaustividade — o compilador não consegue, em geral, provar que um conjunto de padrões ativos cobre todos os casos. Você **deve** incluir um ramo abrangente `_ =>` quando padrões ativos forem as únicas alternativas:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // obrigatório mesmo que Even e Odd cubram Int logicamente
}
```

O corpo de `unreachable()` é otimizado e eliminado se o solucionador puder provar que os ramos são completos sob uma função `@verify(formal)` — veja
[Proof DSL](/pt-br/docs/language/proof-dsl).

## Guia rápido de declarações {#declaration-cheatsheet}

| Formato                              | Declaração                                                                | Uso no local de `match` |
|--------------------------------------|---------------------------------------------------------------------------|-------------------------|
| Total, sem parâmetros                | `pattern Even(n: Int) -> Bool = n % 2 == 0;`                              | `Even()`                |
| Total, com parâmetros                | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()`     |
| Parcial, sem parâmetros              | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();`             | `Parse()(n)`            |
| Parcial, com parâmetros              | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)`    |
| Parcial genérico                     | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();`                | `First()(h)`            |

## Gramática {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* total, sem parâmetros *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* parcial, sem parâmetros *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* com parâmetros *)
```

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — a gramática completa de padrões.
- **[Desestruturação](/pt-br/docs/language/destructuring)** — formas de padrões em vinculações.
- **[Literais Marcados](/pt-br/docs/language/tagged-literals)** — `rx#"..."`, a entrada natural para `RegexMatch`.
