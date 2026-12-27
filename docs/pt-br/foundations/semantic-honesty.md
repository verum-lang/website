---
sidebar_position: 2
title: Honestidade Semântica
description: "Os tipos nomeiam o que os valores significam, não como são armazenados."
locale: "pt-br"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/pt-br/docs/foundations/semantic-honesty"
---

# Honestidade Semântica {#semantic-honesty}

> Um nome de tipo é uma promessa sobre **o que um valor significa**, não
> sobre **como ele é armazenado**.

Essa única regra, aplicada de forma consistente, é o motivo pelo qual o
Verum tem a leitura que tem — e é o segundo dos
[princípios de engenharia](/pt-br/docs/foundations/principles) da linguagem.
Esta página explica o que ela significa, o que custa e o que proíbe.

## Início rápido {#quick-start}

Experimente o vocabulário semântico do Verum (`Text`, `List`, `Map`, `Maybe`) diretamente em um trecho executável:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## O problema dos nomes operacionais {#the-problem-with-operational-names}

Na maioria das linguagens de sistemas, a coleção padrão chama-se `Vec<T>`
(Rust), `vector<T>` (C++) ou `ArrayList<T>` (Java). O nome descreve o
layout: um arranjo expansível de armazenamento contíguo.

Mas os consumidores da API raramente se importam com o layout. Eles se
importam que:

- ela seja ordenada;
- possam inserir ao final em O(1) amortizado;
- possam indexar em O(1).

Eles não se importam se o armazenamento é contíguo, se usa crescimento
geométrico ou se aloca no heap. Essas são escolhas de implementação.

Quando o nome *é* a implementação, três custos se acumulam:

1. **Renomeação como refatoração.** Trocar `Vec` por `VecDeque` porque
   agora você também insere no início significa alterar todo ponto de
   chamada — até mesmo aqueles que só se importam que o tipo seja ordenado.
2. **APIs públicas com vazamento.** Uma assinatura de função `fn process(xs:
   &Vec<Int>)` proíbe os chamadores de passar uma base alternativa mesmo
   quando o corpo nunca depende da geometria ou da capacidade do buffer.
3. **Desvio de documentação.** Nomes de tipo tornam-se dicas de
   micro-otimização, não garantias comportamentais. Os leitores não
   conseguem mais saber se `HashMap` foi escolhido pelo seu O(1) médio ou
   porque o programador só conhecia um tipo de mapa.

Quando o nome *é* o significado, a implementação pode evoluir — e evolui.

## Como o Verum nomeia as coisas {#how-verum-names-things}

| Conceito                           | Tipo                    | Nome operacional evitado |
|------------------------------------|-------------------------|--------------------------|
| Coleção ordenada                   | `List<T>`               | `Vec`, `ArrayList` |
| Mapeamento chave-valor             | `Map<K, V>`             | `HashMap`, `Dict` |
| Coleção não ordenada               | `Set<T>`                | `HashSet`         |
| Mapeamento ordenado                | `BTreeMap<K, V>`        | `TreeMap`         |
| Fila de duas pontas                | `Deque<T>`              | `VecDeque`        |
| Fila de prioridade                 | `BinaryHeap<T>`         | `PriorityQueue`   |
| Texto UTF-8                        | `Text`                  | `String`, `str`   |
| Alocação própria (owned)           | `Heap<T>`               | `Box`             |
| Alocação com contagem atômica de referências | `Shared<T>`   | `Arc`, `Rc`, `shared_ptr` |
| Valor opcional                     | `Maybe<T>`              | `Option`, `Optional` |
| Resultado falível                  | `Result<T, E>`          | —                 |
| Células de mutabilidade interior   | `Cell<T>`, `RefCell<T>` | —                 |
| Referência gerenciada com escopo   | `&T`                    | `*const T`, `*mut T` |
| Elemento de buffer de bytes bruto  | `Byte`, `Bytes`         | `u8`, `Vec<u8>`   |

### Os casos difíceis {#the-tough-cases}

Alguns nomes na tabela acima *ainda* têm sabor de implementação:

- `BTreeMap<K, V>` — a "B-tree" (árvore B) é uma estrutura de dados
  concreta.
- `BinaryHeap<T>` — o "binary heap" (heap binário) é uma estrutura de dados
  concreta.
- `Shared<T>` — único manipulador com contagem atômica de referências
  (`core.base.memory`); a palavra "Shared" nomeia posse compartilhada entre
  threads sem expor o vocabulário dividido `Arc` / `Rc`, enquanto `Weak<T>`
  nomeia o manipulador não proprietário.
- `Cell<T>` e `RefCell<T>` — `core.base.cell` mantém a distinção familiar
  entre mutabilidade interior por substituição de valor (`Cell<T>`) e
  mutabilidade interior com verificação dinâmica de empréstimo
  (`RefCell<T>`), ao lado de `OnceCell<T>` e `LazyCell<T>`.

A regra é mais branda do que "nunca mencione uma estrutura de dados". Ela é:
*nunca deixe o nome comprometer-se com um detalhe de implementação que possa
razoavelmente mudar.* Para `Map<K, V>`, a estratégia interna da tabela hash
pode evoluir sem renomear cada assinatura pública; o nome permanece. Para
`BTreeMap<K, V>`, a "B-tree" é estrutural — o usuário escolheu uma árvore B
por sua travessia ordenada, consultas por intervalo em tempo logarítmico e
comportamento de cache. Chamá-la apenas de `OrderedMap` esconderia o
contrato algorítmico que motivou a escolha.

### `Heap` vs `Box` {#heap-vs-box}

`Heap<T>` é uma alocação própria no heap. O nome é honesto: *o valor vive
no heap*. Ele não afirma ser um ponteiro inteligente. Ele não afirma
participar do borrow checker de nenhuma maneira mágica. É a coisa que
mantém um valor vivo no heap.

`Box<T>` tem a mesma semântica, mas o nome — nas linguagens que o usam —
anuncia armazenamento (uma *caixa*), não posicionamento. O Verum prefere
`Heap<T>` porque o restante da linguagem fala sobre tempos de vida — *onde*
um valor vive — enquanto `Box` fala sobre layout.

## Consequências que você sente todos os dias {#consequences-you-feel-every-day}

### Testar é mais claro {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

não diz nada sobre como você organiza a memória subjacente. Mocks, geradores
de propriedades e fixtures de teste se compõem livremente em torno do
contrato semântico, em vez de uma estratégia de alocador ou buffer.

### A documentação é mais curta {#documentation-is-shorter}

Documentações de API leem-se como prosa. "Retorna uma lista de usuários" é
ao mesmo tempo exato e preciso. A documentação para `List<T>` não precisa
começar com "um buffer próprio, expansível, contíguo e alocado no heap de
elementos `T`" — porque a `List<T>` do Verum *é* uma lista de `T`, e pronto.

### A refatoração é local {#refactoring-is-local}

Trocar uma `List` interna por uma `Deque` porque você agora precisa de
inserção na frente em O(1) toca apenas a definição e o código que depende
da semântica de fila. Código que apenas itera não muda.

### A verificação é mais fácil {#verification-is-easier}

Predicados de refinamento falam sobre propriedades lógicas —
`self.is_sorted()`, `self.len() > 0` — não sobre geometria de buffer. O
motor de verificação tem muito mais facilidade em raciocinar sobre `List<T>`
do que sobre `Vec<T, A: Allocator>`. O parâmetro `Allocator` não carrega
informação lógica alguma; ele só existe porque a linguagem se comprometeu a
expô-lo em toda assinatura de coleção.

### Liberdade de representação entre alvos {#representation-freedom-across-targets}

Como o código do usuário nomeia `List<T>` e `Map<K, V>` pelo seu contrato
semântico em vez de um mecanismo fixo de armazenamento, implementações da
biblioteca padrão e perfis de alvo podem ajustar representações internas e
bases de alocação sem quebrar as assinaturas dos chamadores. Essa liberdade
existe apenas *porque o usuário não registrou um compromisso desnecessário
de layout*.

## As saídas de emergência {#the-escape-hatches}

Quando você genuinamente se importa com layout — fronteiras FFI,
micro-otimização de localidade de cache, alinhamento específico — o Verum
fornece saídas explícitas.

### Solicite um contrato de capacidade mais estreito {#request-a-narrower-capability-contract}

```verum
// Atenue um tipo de recurso ou contexto para as capacidades exatas exigidas:
type ReadOnlyDb is Database with [Read];
```

A atenuação de capacidades estreita o que uma API tem permissão para fazer
enquanto preserva a subtipagem de capacidades: chamadores que detêm um
conjunto mais amplo de capacidades (como `Database with [Read, Write]`)
podem passá-lo onde `Database with [Read]` é esperado.

### Desça para arranjos fixos ou layouts `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Quando você precisa de um layout contíguo fixo e empacotado ou precisa
cruzar uma fronteira de ABI em C, torne a decisão de layout explícita:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

O atributo `@repr(C)` e o ponteiro bruto `*mut Byte` tornam o compromisso
de layout explícito; o tipo não finge ser uma `List<Byte>` semântica.
Arranjos em pilha de tamanho fixo (`[T; N]`) e fatias (`&[T]`) também
expressam memória contígua diretamente quando o próprio layout faz parte do
contrato.

### Use uma referência em níveis para desempenho {#use-a-tiered-reference-for-performance}

O [sistema de referências em três níveis](/pt-br/docs/language/references) é
a saída mais comum das verificações de referência em tempo de execução:
promova uma `&List<T>` para `&checked List<T>` quando a análise de escape
puder provar que a verificação de CBGR é desnecessária, ou para
`&unsafe List<T>` quando você assume a prova de segurança.

## O que honestidade semântica *não* é {#what-semantic-honesty-is-not}

- Não é "não mencione implementações em lugar algum". Mencionamos árvores B
  quando a árvore B é o ponto central.
- Não é "use protocolos abstratos em todo lugar". Protocolos são uma saída
  mais fraca — uma função que é *apenas* genérica sobre um protocolo abstrato
  de coleção frequentemente paga tanto em tempo de compilação quanto em
  legibilidade. Tipos concretos semanticamente honestos são o padrão;
  protocolos genéricos são a generalização.
- Não é "proíba nomes operacionais no código do usuário". Se o seu programa
  legitimamente precisa de uma SwissTable, chame-a de `SwissTable`. A regra
  aplica-se à *superfície pública da biblioteca padrão*.

## Pelo que pagamos {#what-we-pay-for}

A honestidade semântica não é gratuita. Especificamente:

- **Conexão explícita de protocolos na biblioteca padrão.** `List<T>`
  implementa `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` e `Extend<T>` para que funções genéricas possam depender
  das propriedades comportamentais exatas de que precisam sem se acoplar a
  uma estratégia concreta de armazenamento.
- **Separação clara entre tipos semânticos e tipos de layout FFI.** Cruzar
  uma fronteira de ABI em C exige registros `@repr(C)` explícitos, arranjos
  `[Byte; N]` empacotados ou ponteiros brutos, em vez de presumir que toda
  coleção padrão tem um layout compatível com C.
- **Custo de ensino.** Aprendizes familiarizados com `Vec` / `HashMap` /
  `Option` gastam um ou dois minutos mapeando nomes. Depois disso, leem
  programas Verum mais rápido do que leem sua linguagem de origem.

A troca é deliberada: um pequeno aumento na disciplina da biblioteca padrão
compra uma grande redução na rotatividade de código do usuário ao longo da
vida útil da linguagem.

## Onde a regra aparece {#where-the-rule-shows-up}

- **Coleções** — [`stdlib/collections`](/pt-br/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Memória** — [`stdlib/mem`](/pt-br/docs/stdlib/mem) (referências CBGR e alocadores) e [`stdlib/base`](/pt-br/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Texto** — [`stdlib/text`](/pt-br/docs/stdlib/text) (`Text`, não `String`).
- **Erros e opcionalidade** — [`stdlib/base`](/pt-br/docs/stdlib/base) (`Maybe`, `Result`, sem `Option`).
- **Alocação** — [`cookbook/arenas`](/pt-br/docs/cookbook/arenas).

## Veja também {#see-also}

- **[Princípios de Engenharia](/pt-br/docs/foundations/principles)** — princípio 2.
- **[Comparações](/pt-br/docs/foundations/comparisons)** — como isso aparece
  ao lado de Rust, Swift e Haskell.
- **[Visão Geral da Linguagem](/pt-br/docs/language/overview)** — onde a
  honestidade semântica se encaixa na pilha de tipos.
- **[`stdlib/collections`](/pt-br/docs/stdlib/collections)** — o catálogo
  de coleções.
