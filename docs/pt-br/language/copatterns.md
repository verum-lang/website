---
sidebar_position: 29
title: Copadrões e Coindução
description: "Estruturas de dados infinitas via observações — `cofix`, corpos de copadrão e produtividade."
locale: "pt-br"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/pt-br/docs/language/copatterns"
---

# Copadrões e Coindução {#copatterns-coinduction}

A maioria dos dados em Verum é **indutiva**: construída por construtores, consumida por
casamento de padrões. Listas são `Nil | Cons(head, tail)`; você as constrói
de baixo para cima e as desestrutura de cima para baixo.

Dados coindutivos são o oposto: **construídos por observações, consumidos
um passo de cada vez, potencialmente infinitos**. Um `Stream<Int>` não é uma
lista finita de inteiros — é uma promessa de responder, para todo número natural
*n*, "qual é o n-ésimo elemento?".

A sintaxe de Verum para isso é o modificador de função `cofix` com um
**corpo de copadrão**.

## A forma básica {#the-basic-shape}

Definição indutiva, para contraste:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Coindutiva — um `Stream<T>` definido por suas observações `.head` e
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Cada ramo responde a uma observação. O valor inteiro é a *função de
observação*: peça `.head`, obtenha `n`; peça `.tail`, obtenha a continuação.

O stream resultante é preguiçoso — nenhum trabalho acontece até que uma observação
seja disparada. `nats_from(0).tail().tail().head()` avalia para `2` sem
construir uma lista infinita.

## Gramática {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

O corpo é válido *somente* em funções marcadas com `cofix`. Cada ramo pareia
uma **observação** — um `.name` referindo-se a um método de protocolo — com
a expressão a retornar quando essa observação for disparada.

## Produtividade {#productivity}

Para que uma `cofix fn` seja bem-definida, toda observação deve **fazer
progresso** — ela precisa produzir *algo* antes de recursar. A
verificação de produtividade é estrutural:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // progresso: entrega 1
    .tail => ones(),            // chamada em cauda para si mesma, mas .head foi atendido
}
```

Uma definição que recursa em `.head` sem um construtor de guarda
deve ser rejeitada:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // sem progresso
    .tail => bad(),
}
```

Esse é o dual da verificação de terminação da indução: a indução exige
que a entrada encolha; a coindução exige que a saída cresça.

:::warning{title="Limitação da inferência de tipos em copadrões"}
O parser aceita funções `cofix` com corpos de copadrão e o compilador
conecta a verificação estrutural de produtividade (`check_cofix_productivity`), mas a
inferência de tipos para expressões `copattern body` é incompleta e relata
`Type inference for expression kind 'copattern body' requires additional context`
tanto para definições produtivas quanto para improdutivas antes que a verificação de produtividade
seja executada.
:::

## Protocolos e tipos coindutivos {#coinductive-protocols}

O protocolo contra o qual uma função `cofix` responde pode ser declarado como
um protocolo comum:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

A gramática também fornece definições de tipo dedicadas `coinductive` e
`codata` (`coinductive_def`) para declarar tipos diretamente por suas
observações (seja como destrutores de método ou como campos de registro):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Grafia em forma de registro (`codata` é um identificador contextual):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Qualquer protocolo ou tipo coindutivo cujas observações retornam o mesmo
tipo (ou outro tipo coindutivo) é admissível como alvo de `cofix`.

## Exemplo resolvido: números de Hamming {#worked-example-hamming-numbers}

A sequência de Hamming (números da forma 2^i · 3^j · 5^k) é uma
definição coindutiva clássica.

:::caution{title="Definição coindutiva ilustrativa"}
`merge3` e `map_stream` são combinadores de stream definidos pelo usuário, e não
exportações de `core/` (`map_stream` e `take` são mostrados na próxima seção;
`core.async.stream` fornece um `Stream` assíncrono não relacionado). Corpos de
copadrão também estão sujeitos à limitação de inferência de tipos observada acima, portanto trate
esta definição como uma ilustração da forma de copadrão e não como um trecho
executável.
:::

```verum
// Forma ilustrativa de copadrão (depende de `merge3` e `map_stream`
// definidos pelo usuário, e sujeita à limitação de inferência de copadrões acima).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Combinadores: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Uma biblioteca coindutiva tem aparência familiar:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take` é comum (indutiva): ela descasca um prefixo finito do
stream. Você consome um valor coindutivo com recursão indutiva e
o produz com recursão coindutiva — as duas nunca se misturam do mesmo
lado da definição.

## Provas de bissimulação {#bisimulation-proofs}

Provar que dois streams são iguais requer bissimulação: concordância em `.head` e uma
relação de bissimulação nas duas observações `.tail`. Embora o subsistema de verificação
inclua verificação interna de bissimulação coindutiva
(`CoinductiveChecker`), `bisimulation` não é uma tática de superfície em
`grammar/verum.ebnf` — escrever `proof by bisimulation` em código-fonte Verum é
rejeitado pelo parser de passos de prova.

Consulte [verification/cubical-hott](/pt-br/docs/verification/cubical-hott) para
igualdades de caminho e a tática `cubical`.

## `cofix` e `async` {#cofix-and-async}

`cofix` compõe com `async`. Uma função assíncrona e coindutiva produz
um `Stream` cujas observações realizam E/S:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Cada observação realiza uma leitura no barramento; o stream é infinito até
que o barramento subjacente falhe.

## Relação com geradores (`fn*`) {#relationship-with-generators-fn}

Geradores (`fn*`) são a contraparte imperativa. Um gerador usa
`yield` para produzir valores passo a passo, mas sua forma é uma
**função** cujo controle retorna ao chamador em cada ponto de yield.
Uma definição `cofix` é **dado**: um objeto respondendo a observações sob
demanda.

| Recurso                           | Gerador `fn*`           | Stream `cofix`        |
|-----------------------------------|-------------------------|-----------------------|
| Forma                             | imperativa com `yield`  | observacional         |
| Protocolo exigido                 | `Iterator`              | definido pelo usuário |
| Resultado natural                 | `Iterator<T>`           | tipo coindutivo       |
| Provas de bissimulação            | indiretas               | diretas via `cofix`   |
| Compõe com `async`                | sim                     | sim                   |

Use geradores para produtores orientados a fluxo de controle; use `cofix` para
valores infinitos orientados a fluxo de dados.

## Veja também {#see-also}

- **[Padrões](/pt-br/docs/language/patterns)** — para desestruturação **indutiva**.
- **[Funções → geradores](/pt-br/docs/language/functions#generator-functions)**.
- **[DSL de Provas](/pt-br/docs/language/proof-dsl)** — provas estruturadas e táticas de superfície.
- **[verification/cubical-hott](/pt-br/docs/verification/cubical-hott)**.
