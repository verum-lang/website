---
sidebar_position: 11
title: Tipos de tensor
description: Literais de tensor em CPU, inferência de forma e diagnósticos antecipados para aritmética elemento a elemento.
locale: "pt-br"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/pt-br/docs/language/tensor-types"
---

# Tipos de tensor {#tensor-types}

Um tensor armazena valores ao longo de um ou mais eixos. Na CPU, escreva `tensor<2,3> Float32` antes dos valores para especificar duas linhas e três colunas.

## Por que tensores tipados por forma? {#why-shape-typed-tensors}

O compilador rastreia a forma através de vinculações `let`. Ele consegue sinalizar um par de eixos incompatível na expressão que combina os valores.

## O tipo {#the-type}

A forma `[2,3]` tem posto 2. Literais permitem até 8 eixos. Escolha `Float32`, `Float64` ou `Float` e use o mesmo tipo de elemento para ambos os operandos.

## Primeiro exemplo: produto escalar verificado por forma {#first-example-shape-checked-dot-product}

Multiplique cada linha pelos pesos. A segunda linha começa no índice linear 3. Seus produtos somam `4 + 10 + 18 = 32`. O programa retorna 0 se a soma coincidir.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Referência rápida de operações de tensor {#tensor-ops-reference}

| Operação | Regra de forma | Exemplo | Diagnóstico em caso de incompatibilidade |
|---|---|---|---|
| Elemento a elemento `+`, `-`, `*`, `/` | Broadcasting alinhado à direita; tamanho `1` expande | `[2,3] * [3] → [2,3]` | `E405` em extensões incompatíveis &gt; 1 |
| Multiplicação de matrizes | Contrai a dimensão interna | `[2,3] × [3,4] → [2,4]` | Incompatibilidade de forma antes da execução |
| Redução por eixo | Remove o eixo reduzido | `[2,3] → [2]` | Eixo fora dos limites do posto |
| Redimensionamento (reshape) | Preserva a contagem total de elementos | `[2,3] → [6]` | Incompatibilidade na contagem de elementos |
| Literal preenchido com zeros | `{}` vazio inicializa todos os elementos com `0.0` | `tensor<2,3> Float32 {}` | Posto &gt; 8 rejeitado |

## Aritmética de formas {#shape-arithmetic}

Multiplique as extensões para contar os elementos. Tanto `[2,3]` quanto `[3,2]` armazenam seis valores, mas seus eixos diferem.

## Broadcasting {#broadcasting}

Para `+`, `-`, `*` e `/`, alinhe os eixos a partir da direita. Eixos iniciais ausentes contam como tamanho 1. Tamanhos iguais coincidem e o tamanho 1 expande-se para o outro tamanho. Dois tamanhos diferentes maiores que 1 disparam `E405` antes da execução.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Multiplicação de matrizes {#matrix-multiplication}

A multiplicação de matrizes contrai um eixo. O operador `*` acima multiplica os elementos correspondentes e mantém ambos os eixos.

```text
[2,3] × [3,4] → [2,4]
```

## Reduções {#reductions}

Somar cada linha produz dois valores. O exemplo lê apenas os três produtos necessários para a segunda soma.

```text
[2,3] → [2]
```

## Redimensionamento (reshape) {#reshape}

Um redimensionamento preserva a contagem de elementos. Alterar a forma não transpõe as linhas e colunas.

```text
[2,3] → [6]
```

## Literais de tensor {#tensor-literals}

Escreva valores de ponto flutuante explicitamente, como `1.0`. Um inicializador vazio preenche o tensor com zeros.

```text
tensor<2,3> Float32 {}
```

## Interação com tipos dependentes {#interaction-with-dependent-types}

Aqui, a inferência de forma parte de extensões concretas. Ela não prova identidades envolvendo dimensões simbólicas.

## Interação com diferenciação automática {#interaction-with-autodiff}

Verifique a forma do gradiente separadamente. Uma soma direta pode ocultar uma escolha incorreta de eixo.

## Receitas práticas {#cookbook}

As formas a seguir mostram onde um viés ou máscara se aplica.

### Uma camada totalmente conectada {#a-fully-connected-layer}

Adicione um viés por coluna de saída ao longo de quatro amostras.

```text
[4,3] + [3] → [4,3]
```

### Uma cabeça de atenção multi-cabeça {#a-multi-head-attention-head}

Reutilize uma máscara quadrada entre lotes e cabeças.

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Convolução (simplificada) {#convolution-simplified}

Para canais primeiro, use um viés por canal e eixos espaciais unitários.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Interação com outros recursos {#interaction-with-other-features}

Nomeie valores intermediários com `let` para isolar a operação que introduz uma incompatibilidade.

## Armadilhas comuns {#common-pitfalls}

### "O compilador diz que `[3, 4]` e `[A, B]` não se unificam" {#the-compiler-says-3-4-and-a-b-don-t-unify}

Use tamanhos concretos no literal e inspecione cada operando separadamente.

### "Meu `reshape` falha mesmo quando os produtos coincidem" {#my-reshape-fails-even-though-the-products-match}

Verifique o layout solicitado e a ordem dos eixos, além da contagem de elementos.

### "O broadcasting diz 'dimension 2: 7 vs 7' e ainda assim falha" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

Compare cada eixo. Os tamanhos finais concordam aqui, mas os tamanhos iniciais conflitam.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` compilou, mas `shape[i]` reclama" {#shape-0-compiled-but-shape-i-complains}

Verifique os índices dinâmicos em relação ao posto antes de ler um eixo.

## Configuração do verificador de formas {#shape-verifier-configuration}

Salve o exemplo como `tensor_example.vr` e execute `verum check tensor_example.vr`. Substitua os pesos por `tensor<2> Float32 { 1.0, 2.0 }` para ver `E405`.

## Estado de implementação {#implementation-status}

Esta verificação cobre literais de CPU e suas expressões elemento a elemento. Anotações de tipo e APIs de tensores dinâmicos possuem regras separadas.

## Perguntas frequentes {#faq}

**Como faço para escalar linhas em vez de colunas?** Use `[2,1]` para um peso por linha. Um vetor de forma `[2]` se alinharia com as três colunas.

## Veja também {#see-also}

- [Tipos](./types.md)
- [Tipos de refinamento](./refinement-types.md)
- [Tipos dependentes](./dependent-types.md)
- [Tutorial de rede neural pequena](../tutorials/small-nn.md)
- [Referência da gramática — Tipos](../reference/grammar-ebnf.md#2-7-types)
