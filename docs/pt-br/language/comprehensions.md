---
sidebar_position: 26
title: Compreensões
description: "Compreensões de listas, streams, mapas, conjuntos e geradores com sintaxe de cláusulas unificada."
locale: "pt-br"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/pt-br/docs/language/comprehensions"
---

# Compreensões {#comprehensions}

Verum possui cinco formas de compreensão, todas compartilhando a mesma
gramática de cláusulas. A única diferença está no **contêiner** — aquilo que a
expressão produz.

| Forma                             | Sintaxe                                | Tipo de resultado   |
|-----------------------------------|----------------------------------------|---------------------|
| Compreensão de lista              | `[expr for p in iter …]`               | `List<T>`           |
| Compreensão de stream             | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Compreensão de mapa               | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Compreensão de conjunto           | `set{expr for p in iter …}`            | `Set<T>`            |
| Expressão geradora                | `gen{expr for p in iter …}`            | existencial `Iterator<T>` (`some I: Iterator<Item = T>`) |

A gramática de cláusulas é compartilhada:

```text
for pattern in iterable         // extrai elementos
let pattern [: Type] = expr     // vincula um valor intermediário
if condition                    // filtra
```

Qualquer número de cláusulas pode ser encadeado, em qualquer ordem, após o primeiro `for`.

Uma lista estrita, um array de tamanho fixo, um mapa ou um conjunto podem armazenar referências. Cada referência preserva o tempo de vida do armazenamento que endereça, inclusive quando uma cláusula `let` lhe atribui um novo nome. Uma função pode retornar referências para dentro de uma fatia de entrada enquanto o chamador mantiver essa fatia viva. Uma referência a uma variável local ou a um valor por iteração expira quando seu proprietário sai de escopo.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listas — `[expr for ... ]` {#lists-expr-for}

Uma compreensão de lista é avaliada de forma estrita (eager). Seu resultado padrão é um `List<T>`. Quando o tipo esperado é um array de tamanho fixo, um único intervalo semiaberto sem filtros pode estabelecer seu comprimento exato. Por exemplo, `let sequence: [Int; 3] = [i for i in 1..4];` armazena 1, 2 e 3. Um intervalo `0..N` também corresponde a `[T; N]` quando `N` é o mesmo parâmetro constante. Um limite em tempo de execução ou um filtro não consegue estabelecer o comprimento do array.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

O compilador unifica o tipo da expressão para determinar o tipo dos elementos;
anote o vínculo de destino para desambiguar caso a inferência falhe.

## Streams — `stream[expr for ...]` {#streams-stream-expr-for}

Sintaxe de compreensão preguiçosa (lazy) orientada a demanda (aceitando também um `yield` explícito, como em `stream[yield n for n in source]`). A expressão é tipada como `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Limitações atuais nas compreensões stream[...]"}
No verificador de tipos atual, uma compreensão `stream[...]` produz o tipo genérico `Stream<T>`, que ainda não expõe diretamente os combinadores de `StreamExt` (`take`, `collect`, `next`, …) nem uma implementação de `Iterator`:

- Chamar `.collect()`, `.take()` ou `.next()` sobre um valor `stream[...]` é rejeitado com `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Iterar sobre um valor `stream[...]` com `for` é rejeitado com `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Para obter streams assíncronos funcionais com combinadores (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), construa um stream concreto usando os construtores de `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) e os protocolos `Stream` / `StreamExt`.
:::

Compreensões de stream aceitam qualquer iterável ou fonte `Stream<T>`, como linhas de um texto:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Consulte [`stdlib/async`](/pt-br/docs/stdlib/async) para combinadores de `Stream` e `StreamExt`
(`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Mapas — `{key: val for ... }` {#maps-key-val-for}

Produz um `Map<K, V>`. É desambiguado de um literal de mapa pela palavra-chave `for`
após a expressão de valor.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Inverte chaves e valores:
let inverse = {v: k for (k, v) in original};
```

A expressão da chave é avaliada primeiro e depois a do valor; chaves duplicadas
seguem o comportamento documentado do mapa (consulte [`stdlib/collections`](/pt-br/docs/stdlib/collections)).

## Conjuntos — `set{expr for ... }` {#sets-set-expr-for}

O prefixo `set` desambigua de um bloco e de um literal de mapa. Produz um
`Set<T>`.

```verum
// `split_once` retorna `Maybe<(Text, Text)>` — as metades de cada lado do
// separador. Não existe `Text.after_at`.
//
// Uma cláusula é `if <expression>`, `let <pattern> = <expression>`, ou outro
// `for` (gramática: `comprehension_clause`). Não existe `if let`: a guarda
// e o vínculo são duas cláusulas, nessa ordem.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Uma cláusula let deve ser irrefutável — ela não filtra"}

A cláusula `let` de uma compreensão vincula uma vez por linha e precisa sempre casar.
Escrever um padrão de variante qualificado refutável como
`let Maybe.Some((_, domain)) = email.split_once(&"@")` é rejeitado em
tempo de compilação com `error<E429>: a qualified variant pattern cannot bind
in a comprehension's 'let' clause — the clause binds once per row and
must always match`.

Filtre primeiro com uma cláusula `if` e depois vincule com `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if` filtra primeiro; depois `let` vincula o valor casado.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Geradores — `gen{expr for ... }` {#generators-gen-expr-for}

A forma mais preguiçosa entre os contêineres — sem materialização, sem infraestrutura
de stream, apenas o protocolo de iterador. Uma expressão `gen{…}` é avaliada para
um `Generator<T>`; uma função pode retorná-lo sob esse nome concreto ou
ocultá-lo atrás da sintaxe canônica de tipo de retorno existencial
`some I: Iterator<Item = T>` (a gramática também aceita `implement Protocol`
e `impl Protocol` para tipos de protocolo estáticos, enquanto `some` é a
forma existencial idiomática; consulte
[Genéricos → Tipos existenciais](/pt-br/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Consuma um gerador por meio do protocolo de iterador (ou oculte-o atrás de
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Limitação atual nas expressões gen{...}"}
Embora `core.async.generator.Generator<T>` implemente `Iterator`, o tipo
genérico `Generator<T>` inferido para uma expressão `gen{...}` ainda não
conecta o despacho de métodos de `Iterator` no verificador de tipos: chamar
`.collect()` ou `.next()` produz `error<E400>`, e conduzi-lo com `for`
produz `error<E405>`. Para iteradores preguiçosos executáveis, use os
construtores em `core.async.generator` (`Generator.from_fn`,
`generator_from_fn`, `generator_unfold`, `generator_range`,
`generator_repeat`, `generator_successors`) ou defina uma função geradora (`fn*`).
:::

Uma observação sobre o parser: diretamente em uma posição de iterável (`for v in gen{…}`),
o `{` é lido como o corpo do laço — vincule o gerador a um `let` primeiro,
ou coloque-o entre parênteses `(gen{…})`. Essa é a mesma regra de desambiguação
dos literais de registro em condições de `if`.

Uma expressão geradora é a forma mais simples de retornar um iterador
sem definir um tipo de iterador nomeado. Para iteradores com estado — aqueles
com pontos `yield` — defina uma função geradora (`fn*`). Consulte
**[Geradores em funções](/pt-br/docs/language/functions#generator-functions)**.

## Cláusulas em detalhes {#clauses-in-detail}

### Cláusula `for` {#for-clause}

Uma compreensão de lista usa o mesmo iterador e tipo de item que um laço `for`. Iterar sobre uma lista emprestada empresta cada elemento, de modo que uma expressão pode inspecionar seus campos enquanto o chamador retém a lista.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Múltiplas cláusulas `for` se aninham (a mais à esquerda é a mais externa):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Produto cartesiano de xs × ys
```

### Cláusula `let` {#let-clause}

Vincula um valor intermediário — evita recalcular um valor no corpo e nas
cláusulas subsequentes:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Cláusula `if` {#if-clause}

Filtra. É executada depois que todas as cláusulas `for`/`let` anteriores estão em escopo:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // disco de raio r
```

## Literais de stream {#stream-literals}

Além das compreensões, streams possuem sintaxe **literal** para formas
comuns:

```verum
let fives  = stream[5, 5, 5, ...];       // ciclo infinito de 5
let nats   = stream[0, 1, 2, ...];       // padrão detectado: 0, 1, 2, 3, ...
let counts = stream[0..];                // intervalo crescente infinito
let lazy_r = stream[0..100];             // [0, 100) preguiçoso
let inc    = stream[0..=100];            // [0, 100] preguiçoso
```

Literais de stream são aceitos pelo parser (`stream_literal_expr`) e
possuem rebaixamento para VBC, embora a inferência de tipos isolada para literais de stream
atualmente exija contexto de tipo adicional. Para streams executáveis,
use os construtores em `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; consulte [`stdlib/async`](/pt-br/docs/stdlib/async)).

## Padrões de stream {#stream-patterns}

O par complementar dos literais e compreensões de stream é o **casamento de padrões**
em prefixos de stream:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` é um identificador que captura o restante do stream (ainda
preguiçoso). `stream[...all]` vincula o stream inteiro sem consumi-lo.

Padrões de stream consomem elementos **preguiçosamente**: `stream[a, b, ...rest]`
extrai exatamente dois valores e deixa `rest` disponível para iteração
posterior.

## Remoção de açúcar sintático (para os curiosos) {#desugaring-for-the-curious}

Uma compreensão equivale a chamadas aninhadas no protocolo de iterador
subjacente. Por exemplo:

```verum
[f(x) for x in xs if p(x)]
```

tem seu açúcar sintático removido para:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

O compilador emite a forma aninhada diretamente para os contêineres que não
são listas: `Stream`, `Map`, `Set` e o existencial
`some I: Iterator`. Nenhuma `List` intermediária é alocada.

## Quando escolher cada forma {#when-to-choose-which}

| Se você precisa de                                       | Use                       |
|----------------------------------------------------------|---------------------------|
| Uma coleção em memória agora                             | **compreensão de lista**  |
| Entradas infinitas ou custosas                           | **compreensão de stream** |
| Uma estrutura de busca indexada por chaves calculadas    | **compreensão de mapa**   |
| Deduplicação                                             | **compreensão de conjunto** |
| Um iterador para passar a outro combinador               | **expressão geradora**    |

## Gramática {#grammar}

Da [referência da gramática](/pt-br/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — desestruturação em cláusulas `for`/`let`.
- **[Funções → geradores](/pt-br/docs/language/functions#generator-functions)** — a forma `fn*`.
- **[`stdlib/async`](/pt-br/docs/stdlib/async)** — API de `Stream`.
- **[`stdlib/collections`](/pt-br/docs/stdlib/collections)** — `List`, `Map`, `Set`.
