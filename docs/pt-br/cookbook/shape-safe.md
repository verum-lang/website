---
title: "Arrays com segurança de forma e tipos dependentes"
description: "Vetores e matrizes de dimensão fixa com verificação de forma em tempo de compilação junto a DynTensor<T> com forma em tempo de execução."
locale: "pt-br"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/pt-br/docs/cookbook/shape-safe"
---

# Arrays com segurança de forma {#shape-safe-arrays}

Tipos dependentes e parâmetros de dimensão em tempo de compilação codificam formas de arrays e
matrizes no próprio tipo. Dimensões incompatíveis — como
multiplicar uma matriz `2 × 3` por outra matriz `2 × 3` — são rejeitadas em
tempo de compilação em vez de falhar em tempo de execução.

Na biblioteca padrão, dimensões em tempo de compilação vivem em arrays de tamanho fixo
(`[T; N]`) e em `StaticVector<T, N>` / `StaticMatrix<T, M, N>` em
`core.math.linalg`. Tensores N-dimensionais em `core.math.tensor`
(`DynTensor<T>`, com os aliases `Tensor<T>` e `RuntimeShapedTensor<T>`) carregam
sua forma em tempo de execução.

## Início rápido {#quick-start}

Construa valores `StaticVector<Float, 2>` e `StaticMatrix<Float, M, N>` com
dimensões em tempo de compilação via `from_array` e `from_rows`, tome por
empréstimo seus buffers subjacentes com `as_array()` e `as_rows()`, e
multiplique `2 × 3` por `3 × 2` em `2 × 2`:

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

fn matmul_2x3_3x2(
    a: &StaticMatrix<Float, 2, 3>,
    b: &StaticMatrix<Float, 3, 2>,
) -> StaticMatrix<Float, 2, 2> {
    let ar = a.as_rows();
    let br = b.as_rows();
    let mut out = [[0.0; 2]; 2];
    for i in 0..2 {
        for j in 0..2 {
            let mut sum = 0.0;
            for k in 0..3 {
                sum += ar[i][k] * br[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

fn main() {
    let bias: StaticVector<Float, 2> = StaticVector.from_array([1.0, 2.0]);
    assert_eq(bias.as_array()[0] + bias.as_array()[1], 3.0);

    let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
        [1.0, 2.0, 3.0],
        [4.0, 5.0, 6.0],
    ]);
    let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
        [7.0, 8.0],
        [9.0, 10.0],
        [11.0, 12.0],
    ]);
    let c = matmul_2x3_3x2(&a, &b);
    let rows = c.as_rows();
    assert_eq(rows[0][0], 58.0);
    assert_eq(rows[1][1], 154.0);
    print(f"shape-safe v2 ok: c00={rows[0][0]}, c11={rows[1][1]}");
}
```

### Tipo de matriz estática {#static-matrix-type}

`core.math.linalg` define vetores e matrizes dimensionados em tempo de compilação respaldados por
arrays de tamanho fixo, com limites de dimensão `meta USize` refinados:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Definições principais em core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Você também pode definir um alias metaparâmetros personalizado quando quiser
um tipo de domínio compacto:

```verum
/// Matriz M x N de T, forma conhecida em tempo de compilação.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Construção {#construction}

```verum
mount core.math.linalg.{StaticMatrix};

let a: StaticMatrix<Float, 2, 3> = StaticMatrix.from_rows([
    [1.0, 2.0, 3.0],
    [4.0, 5.0, 6.0],
]);

let b: StaticMatrix<Float, 3, 2> = StaticMatrix.from_rows([
    [7.0,  8.0],
    [9.0, 10.0],
    [11.0, 12.0],
]);
```

`StaticMatrix.from_rows` recebe `[[T; N]; M]` diretamente, portanto passar o número
errado de linhas ou colunas é um erro de tipo antes que qualquer código execute.

### Multiplicação com inferência de forma {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Multiplicação de matrizes: (M x K) x (K x N) -> (M x N)
fn matmul_static<
    M: meta USize{M > 0},
    K: meta USize{K > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M, K>,
    b: &StaticMatrix<Float, K, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            let mut sum = 0.0;
            for k in 0..K {
                sum += a.as_rows()[i][k] * b.as_rows()[k][j];
            }
            out[i][j] = sum;
        }
    }
    StaticMatrix.from_rows(out)
}

let c = matmul_static(&a, &b);   // c: StaticMatrix<Float, 2, 2>
```

Chamar `matmul_static(&a, &a)` falha na verificação de tipos porque a dimensão
interna `K` não pode unificar `3` com `2` — nenhuma guarda em tempo de execução ou teste
unitário é necessário para descartar dimensões internas incompatíveis.

### Refinamento em dimensões de forma {#refinement-on-shape-dimensions}

Anexe um predicado de refinamento ao parâmetro de dimensão `meta USize`
quando uma operação só fizer sentido para formas não vazias ou quadradas:

```verum
mount core.math.linalg.{StaticMatrix};

/// Matriz quadrada de tamanho estritamente positivo N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Broadcasting com restrições de forma {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Soma um vetor linha de comprimento N a cada linha de uma matriz M x N.
fn add_row_bias<M: meta USize{M > 0}, N: meta USize{N > 0}>(
    a: &StaticMatrix<Float, M, N>,
    bias: &StaticVector<Float, N>,
) -> StaticMatrix<Float, M, N> {
    let mut out = [[0.0; N]; M];
    for i in 0..M {
        for j in 0..N {
            out[i][j] = a.as_rows()[i][j] + bias.as_array()[j];
        }
    }
    StaticMatrix.from_rows(out)
}
```

Como ambos os parâmetros compartilham `N: meta USize{N > 0}`, um vetor de
bias cujo comprimento não corresponda à contagem de colunas da matriz é
rejeitado em tempo de compilação.

### Concatenação com aritmética em nível de tipos {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Empilha duas matrizes por linha: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
fn vstack<
    M1: meta USize{M1 > 0},
    M2: meta USize{M2 > 0},
    N: meta USize{N > 0},
>(
    a: &StaticMatrix<Float, M1, N>,
    b: &StaticMatrix<Float, M2, N>,
) -> StaticMatrix<Float, M1 + M2, N> {
    let mut out = [[0.0; N]; M1 + M2];
    for i in 0..M1 {
        out[i] = a.as_rows()[i];
    }
    for i in 0..M2 {
        out[M1 + i] = b.as_rows()[i];
    }
    StaticMatrix.from_rows(out)
}
```

`M1 + M2` é aritmética em nível de tipos — o compilador resolve a contagem
combinada de linhas na monomorfização.

### Tamanho dependente em uma assinatura de função {#dependent-size-in-a-function-signature}

```verum
/// Retorna um vetor nulo de comprimento N em tempo de compilação.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Tensores com forma em tempo de execução com `DynTensor<T>` {#runtime-shaped-tensors-with-dyntensor}

Quando as formas vêm de arquivos, entrada do usuário ou grafos de tensores de posto N arbitrário,
use `DynTensor<T>` (com alias `Tensor<T>`) de `core.math.tensor`. Operações com tensores
como `matmul`, `add` (com broadcasting no estilo NumPy), `expand`,
`cat` e `det` são funções livres sobre `&DynTensor<T>`, e verificações de forma
acontecem em tempo de execução:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Multiplicação de matrizes verificada sobre tensores 2D com forma em tempo de execução.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Soma com broadcast e concatenação ao longo do eixo 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Construa um `DynTensor<Float>` a partir de dados planos com
`DynTensor.from_slice(data, shape)` ou aloque um tensor preenchido com
zeros com `DynTensor.zeros(shape)` — ambos os construtores exigem
`using [ComputeDevice]`.

### Padrões comuns {#common-patterns}

| O quê | Como |
|---|---|
| Array de tamanho fixo | `[T; N]` |
| Vetor estático (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Matriz estática (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Matriz com forma em tempo de execução | `Matrix<T>` (`core.math.linalg`) |
| Tensor N-D com forma em tempo de execução | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Veja também {#see-also}

- **[math → tensor](/pt-br/docs/stdlib/math#layer-4-tensor-system)** — operações com
  `DynTensor<T>` / `Tensor<T>`, broadcasting e decomposições.
- **[Tipos dependentes](/pt-br/docs/language/dependent-types)** — o recurso subjacente
  do sistema de tipos.
- **[Tutorial de pequena rede neural](/pt-br/docs/tutorials/small-nn)** — tensores em um laço de treinamento.
