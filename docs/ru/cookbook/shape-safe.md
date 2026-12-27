---
title: "Зависимо типизированные массивы с проверкой форм"
description: "Векторы и матрицы фиксированных размерностей с проверкой форм на этапе компиляции наряду с динамически формованным DynTensor<T>."
locale: "ru"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/ru/docs/cookbook/shape-safe"
---

# Массивы с проверкой форм {#shape-safe-arrays}

Зависимые типы и параметры размерности времени компиляции кодируют формы
массивов и матриц непосредственно в типе. Несовместимые размерности —
например, умножение матрицы `2 × 3` на другую матрицу `2 × 3` — отвергаются
на этапе компиляции вместо ошибки во время выполнения.

В стандартной библиотеке размерности времени компиляции задаются у массивов
фиксированного размера (`[T; N]`), а также у типов `StaticVector<T, N>` и
`StaticMatrix<T, M, N>` в `core.math.linalg`. N-мерные тензоры из
`core.math.tensor` (`DynTensor<T>`, также доступный под псевдонимами
`Tensor<T>` и `RuntimeShapedTensor<T>`) хранят форму во время выполнения.

## Быстрый старт {#quick-start}

Создайте значения `StaticVector<Float, 2>` и `StaticMatrix<Float, M, N>` с
размерностями времени компиляции через `from_array` и `from_rows`, заимствуйте
их базовые буферы с помощью `as_array()` и `as_rows()` и перемножьте `2 × 3`
на `3 × 2` в `2 × 2`:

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

### Статический тип матрицы {#static-matrix-type}

Модуль `core.math.linalg` определяет векторы и матрицы с размерностями
времени компиляции поверх массивов фиксированной длины и уточнённых границ
`meta USize`:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Базовые определения в core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

При желании можно определить собственный псевдоним с метапараметрами
для более компактной записи доменного типа:

```verum
/// Матрица размера M x N из элементов типа T, форма известна на этапе компиляции.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Конструирование {#construction}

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

`StaticMatrix.from_rows` принимает `[[T; N]; M]` напрямую, поэтому неверное
число строк или столбцов становится ошибкой типов ещё до запуска программы.

### Умножение с выводом форм {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Умножение матриц: (M x K) x (K x N) -> (M x N)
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

Вызов `matmul_static(&a, &a)` не проходит проверку типов, поскольку
внутренняя размерность `K` не может унифицировать `3` и `2` — не нужны ни
проверки во время выполнения, ни модульные тесты для исключения
несовместимых внутренних размерностей.

### Уточнения на размерности форм {#refinement-on-shape-dimensions}

Добавляйте предикат-уточнение к параметру размерности `meta USize`, когда
операция имеет смысл только для непустых или квадратных форм:

```verum
mount core.math.linalg.{StaticMatrix};

/// Квадратная матрица строго положительного размера N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Широковещание с ограничениями форм {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Прибавить вектор-строку длины N к каждой строке матрицы M x N.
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

Поскольку оба параметра разделяют один и тот же `N: meta USize{N > 0}`, вектор
смещения, длина которого не совпадает с числом столбцов матрицы, отвергается
на этапе компиляции.

### Конкатенация с арифметикой на уровне типов {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Сложить две матрицы по строкам: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` — это арифметика на уровне типов: компилятор вычисляет итоговое
число строк при мономорфизации.

### Зависимый размер в сигнатуре функции {#dependent-size-in-a-function-signature}

```verum
/// Вернуть нулевой вектор длины N времени компиляции.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Тензоры с формой времени выполнения (`DynTensor<T>`) {#runtime-shaped-tensors-with-dyntensor}

Когда формы поступают из файлов, пользовательского ввода или произвольных
N-мерных тензорных графов, используйте `DynTensor<T>` (псевдоним `Tensor<T>`)
из `core.math.tensor`. Операции вроде `matmul`, `add` (с широковещанием в
стиле NumPy), `expand`, `cat` и `det` представляют собой свободные функции
над `&DynTensor<T>`, а проверка форм выполняется во время исполнения:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Проверяемое умножение двумерных тензоров с динамической формой.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Сложение с широковещанием и конкатенация вдоль оси 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Создавайте `DynTensor<Float>` из плоских данных с помощью
`DynTensor.from_slice(data, shape)` или выделяйте заполненный нулями тензор
с помощью `DynTensor.zeros(shape)` — оба конструктора требуют
`using [ComputeDevice]`.

### Типовые паттерны {#common-patterns}

| Что нужно | Как выразить |
|---|---|
| Массив фиксированного размера | `[T; N]` |
| Статический вектор (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Статическая матрица (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Матрица с формой времени выполнения | `Matrix<T>` (`core.math.linalg`) |
| N-мерный тензор с формой времени выполнения | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### См. также {#see-also}

- **[math → tensor](/ru/docs/stdlib/math#layer-4-tensor-system)** — операции,
  широковещание и разложения `DynTensor<T>` / `Tensor<T>`.
- **[Зависимые типы](/ru/docs/language/dependent-types)** — базовая
  возможность системы типов.
- **[Руководство по небольшой нейросети](/ru/docs/tutorials/small-nn)** —
  применение тензоров в цикле обучения.
