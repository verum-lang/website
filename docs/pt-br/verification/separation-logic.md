---
sidebar_position: 10
title: "Lógica de separação"
description: "Posse exata de heap, asserções de separação suportadas e a fronteira entre acarretamento SMT e verificação de programas."
slug: "/pt-br/docs/verification/separation-logic"
locale: "pt-br"
canonicalId: "verification/separation-logic"
canonicalSha256: "e8338af9d44f4fb7"
---

# Lógica de separação {#separation-logic}

A lógica de separação descreve o que um programa possui em memória. Uma
asserção aponta-para possui uma célula; a conjunção separadora combina
asserções sobre células disjuntas. Isso torna possível o raciocínio local:
uma operação pode preservar uma região não relacionada sem descrever cada
célula dessa região.

O codificador de separação SMT do Verum verifica implicações entre
asserções de heap. Ele não verifica, por si só, a execução do corpo de uma
função nem produz uma prova verificada pelo núcleo. Essa distinção importa
ao escolher a evidência necessária para uma afirmação de segurança de
memória.

## Início rápido {#quick-start}

Modifique campos disjuntos exclusivamente por meio de uma única referência `&mut`
(`swap_slots`) sem conflitos de aliasing:

```verum
type SlotPair is { left: Int, right: Int };

fn swap_slots(p: &mut SlotPair) {
    let tmp = p.left;
    p.left = p.right;
    p.right = tmp;
}

fn main() {
    let mut pair = SlotPair { left: 10, right: 20 };
    swap_slots(&mut pair);
    assert_eq(pair.left, 20);
    assert_eq(pair.right, 10);
    print(f"separation ok: ({pair.left}, {pair.right})");
}
```

## Relação com a stdlib e as camadas de verificação do Verum {#relationship-to-stdlib}

| Camada | Localização | O que oferece |
|---|---|---|
| Modelo algébrico de lógica de separação | [`core.logic.separation`](/pt-br/docs/stdlib/logic) | Tipos de dados puros do Verum (`HeapPredicate`, conjunção separadora, modelo da regra do quadro) para ferramentas de usuário e testes |
| Codificador de acarretamento SMT (esta página) | `verum_smt::separation_logic::SepLogicEncoder` | Verificações automatizadas de resolvedor (`Valid` / `Invalid` / `Unknown`) sobre asserções `PartialHeap` |
| Triplas de heap no nível do programa | `verum_verification::separation_logic::verify_triple` | Verificação explícita de comando único de heap sobre a mesma álgebra espacial |
| Aceitação confiável de provas | `verum_kernel` | Reverificação independente pelo núcleo exigida para afirmações de prova certificadas |

## Asserções de heap {#heap-assertions}

O backend de acarretamento é `verum_smt::separation_logic::SepLogicEncoder`.
Suas operações espaciais usam a álgebra compartilhada
`verum_smt::partial_heap::PartialHeap`. Ela representa um heap parcial
usando um arranjo de valores e um mapa booleano de alocação, ambos
indexados por endereços de 64 bits. Valores são palavras de 64 bits.
Apenas células alocadas pertencem ao heap.

A notação abaixo descreve lógica, não sintaxe executável do Verum.

| Asserção | Significado |
|----------|-------------|
| `emp` | O domínio possuído é vazio. |
| `x ↦ v` | O domínio possuído contém exatamente `x`, cujo valor é `v`. |
| `P ∗ Q` | Todo o domínio possuído se divide em duas partes disjuntas que satisfazem `P` e `Q`. |
| `P ∧ Q`, `P ∨ Q` | Conjunção ou disjunção comum sobre o mesmo heap. |
| `pure(b)` | Uma proposição booleana independente da posse de heap. Não exige heap vazio. |
| `∃x. P`, `∀x. P` | Quantificação sobre valores de palavra, com vinculação léxica e sombreamento. |
| `P −∗ Q` | Toda extensão disjunta que satisfaz `P` faz o heap combinado satisfazer `Q`. |
| Predicado nomeado | Uma relação opaca de seu nome, de todos os argumentos e do heap possuído. Não pode inspecionar valores não possuídos. |

Por exemplo, `x ↦ a ∗ y ↦ b` exige endereços distintos e possui exatamente
duas células. Não acarreta `x ↦ a`: essa conclusão descartaria a segunda
célula possuída. Em contrapartida, `P ∗ emp` e `emp ∗ P` têm o mesmo
significado que `P`. As testemunhas de partição são locais a cada
asserção, incluindo asserções na conclusão.

Variáveis livres repetidas mantêm sua identidade por toda uma obrigação.
Variáveis vinculadas ocultam uma variável externa apenas dentro do corpo
de seu quantificador. Predicados nomeados não têm definição implícita:
assumir um predicado não estabelece um nome diferente, argumentos
diferentes ou uma forma particular.

## Expressões escalares e layouts não suportados {#scalar-expressions-and-unsupported-layouts}

O codificador aceita lógica booleana, igualdade de palavras e comparações
com sinal, além de adição, subtração, multiplicação e negação de palavras.
A aritmética é módulo o tamanho de palavra de 64 bits. Literais inteiros
devem caber no intervalo de 64 bits com sinal e ser sem sufixo ou
explicitamente `i64`. Outras larguras, sufixos sem sinal, sufixos de
unidade, chamadas arbitrárias e formas de expressão não suportadas
produzem um erro de codificação. Uma variável não pode ser simultaneamente
um booleano e uma palavra na mesma obrigação. Essas são a semântica do
codificador, não uma garantia de tradução para tipos de origem arbitrários
ou aritmética verificada.

O caso base de segmento de lista vazio exige extremidades iguais e um heap
vazio. Segmentos de lista não vazios, árvores, blocos e segmentos de array
carecem de uma definição exata de layout/domínio neste codificador e são
rejeitados. Aumentar um orçamento de desdobramento não fornece essa
definição ausente. Atingir um limite de trabalho nunca substitui uma
asserção inacabada por `true`.

## Resultados e evidências {#results-and-evidence}

`verify_entailment` pergunta se o antecedente e a conclusão negada podem
valer simultaneamente:

| Resultado | Interpretação |
|-----------|---------------|
| `Valid` | O solucionador considerou insatisfatível a condição codificada de contraexemplo. |
| `Invalid` | O solucionador encontrou um contraexemplo para a implicação codificada. |
| `Unknown` | O solucionador não conseguiu decidir, incluindo timeout ou suporte incompleto de teoria. |
| Erro de codificação | A asserção usa semântica que o codificador não consegue representar. |

A API explícita de interpretação de AST em
`verum_smt::separation_recognizer` mapeia erros de codificação para
`Unknown`. Ela não resolve declarações de origem. Um resultado do
solucionador é evidência sobre as asserções codificadas. A certificação
pelo núcleo exige adicionalmente uma prova da mesma proposição que o
núcleo verifica.

## Comandos explícitos de heap {#explicit-heap-commands}

A API de compatibilidade em Rust
`verum_verification::separation_logic::verify_triple` e sua variante
diagnóstica apoiada por solucionador verificam um único comando explícito
de heap com a mesma álgebra espacial. Esse front-end usa endereços e
valores inteiros matemáticos. Ele não os converte silenciosamente em
palavras de máquina com wraparound nem estabelece correspondência com o
corpo de uma função Verum arbitrária.

Uma escrita atualiza o valor endereçado e preserva as demais células. Uma
leitura atribui o valor selecionado ao seu destino após avaliar o endereço;
uma liberação remove essa célula do domínio possuído. Cada operação deve
estabelecer posse, mesmo quando a pós-condição for `true`. A alocação
exige um endereço disponível, preserva as células ocupadas e verifica a
pós-condição para cada escolha nova. A exaustão não pode fazer a obrigação
passar vacuosamente.

Os termos escalares suportados são literais inteiros e variáveis, adição,
subtração, multiplicação, negação, valor absoluto e condicionais sobre
comparações inteiras suportadas. Quantificadores espaciais vinculam
inteiros lexicamente. Campos precisam de um layout declarado; valores
estruturados e booleanos no heap precisam de uma representação explícita. A
API rejeita essas interpretações ausentes e fórmulas puras não
suportadas. A incerteza do solucionador permanece um erro. Auxiliares
antigos de geração simbólica de fórmulas não são cobertos por esse caminho
de verificação de comandos.

## Integração com o código-fonte e raciocínio local {#source-integration-and-local-reasoning}

Teoremas no código-fonte e tradução SMT genérica mantêm chamadas de função
em sua forma declarada. Nomes como `emp` e `points_to` não conferem
nenhuma autoridade lógica especial. O verificador de teoremas verifica a
proposição real e seu corpo de prova; pré-condições e pós-condições
correspondentes não podem substituir essa proposição nem contornar uma
tática que falha.

O compilador retorna um `ProofSummary` contendo o objetivo elaborado, as
hipóteses iniciais e o tipo de evidência: suposição, descarga por tática ou
admissão explícita. Esses metadados não constituem um certificado do
núcleo. A elaboração vinculada a declarações de predicados espaciais e uma
cadeia de prova específica de separação do código-fonte ao núcleo ainda
não estão implementadas. Use a API explícita de asserção SMT apenas com
sua interpretação documentada.

Os portadores `HeapPredicate` e `HoareTriple` em `core/logic/separation.vr`
e `verum_kernel::separation_logic` descrevem asserções e triplas. A
existência deles não estabelece elaboração sem perdas de cargas úteis de
texto, verificação de corpo ou reprodução de provas. Texto opaco não é um
modelo executável de heap.

A regra de moldura preserva uma região de heap não relacionada quando uma
operação não pode modificá-la. Aplicar essa regra a programas reais
requer pegadas completas de posse e os acessos reais à memória da
operação. Os auxiliares de pegada existentes ainda não estabelecem isso
para layouts arbitrários ou predicados nomeados. Enquadramento automático
geral e provas sobre regiões de array não devem ser presumidos a partir do
suporte central de acarretamento descrito aqui.

Para contratos de programa comuns, comece por [Contratos](./contracts.md).
Para evidências de prova e seu limite de confiança, veja [Núcleo confiável](./trusted-kernel.md).
