---
title: Масиви з безпекою форм на основі залежних типів
description: "Вектори й матриці фіксованих розмірностей із перевіркою форм під час компіляції поряд із динамічно формованим DynTensor<T>."
locale: "uk"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "4954cc6ab36ff52b"
slug: "/uk/docs/cookbook/shape-safe"
---

# Масиви з безпекою форм {#shape-safe-arrays}

Залежні типи та параметри розмірності часу компіляції кодують форми
масивів і матриць безпосередньо в типі. Несумісні розмірності — наприклад,
множення матриці `2 × 3` на іншу матрицю `2 × 3` — відхиляються під час
компіляції замість збою під час виконання.

У стандартній бібліотеці розмірності часу компіляції задаються на масивах
фіксованого розміру (`[T; N]`) та на типах `StaticVector<T, N>` і
`StaticMatrix<T, M, N>` у `core.math.linalg`. N-вимірні тензори з
`core.math.tensor` (`DynTensor<T>`, із псевдонімами `Tensor<T>` і
`RuntimeShapedTensor<T>`) несуть свою форму під час виконання.

## Швидкий старт {#quick-start}

Створіть значення `StaticVector<Float, 2>` та `StaticMatrix<Float, M, N>` із
розмірностями часу компіляції через `from_array` і `from_rows`, позичте їхні
базові буфери за допомогою `as_array()` та `as_rows()`, і перемножте
`2 × 3` на `3 × 2` у `2 × 2`:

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

### Статичний тип матриці {#static-matrix-type}

`core.math.linalg` визначає вектори й матриці з розмірностями часу
компіляції на базі масивів фіксованого розміру з уточненими межами
`meta USize`:

```verum
mount core.math.linalg.{StaticVector, StaticMatrix};

// Базові визначення в core.math.linalg:
// type StaticVector<T, N: meta USize{N > 0}> is { data: [T; N] };
// type StaticMatrix<T, M: meta USize{M > 0}, N: meta USize{N > 0}> is { data: [[T; N]; M] };
```

Ви також можете оголосити власний метапараметризований псевдонім, коли
потрібен компактніший доменний тип:

```verum
/// Матриця M x N елементів T, форма відома на етапі компіляції.
type Matrix2D<M: meta USize{M > 0}, N: meta USize{N > 0}, T> is StaticMatrix<T, M, N>;
```

### Побудова {#construction}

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

`StaticMatrix.from_rows` приймає `[[T; N]; M]` напряму, тож передавання
неправильної кількості рядків або стовпців є помилкою типів ще до запуску
коду.

### Множення з виведенням форм {#multiplication-with-shape-inference}

```verum
mount core.math.linalg.{StaticMatrix};

/// Множення матриць: (M x K) x (K x N) -> (M x N)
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

Виклик `matmul_static(&a, &a)` не проходить перевірку типів, оскільки
внутрішня розмірність `K` не може уніфікувати `3` і `2` — для виключення
несумісних внутрішніх розмірностей не потрібні ані перевірки часу
виконання, ані модульні тести.

### Уточнення розмірностей форми {#refinement-on-shape-dimensions}

Додайте предикат уточнення до параметра розмірності `meta USize`, коли
операція має сенс лише для непорожніх або квадратних форм:

```verum
mount core.math.linalg.{StaticMatrix};

/// Квадратна матриця суворо додатного розміру N.
type SquareMatrix<N: meta USize{N > 0}, T> is StaticMatrix<T, N, N>;

fn trace<N: meta USize{N > 0}>(m: &SquareMatrix<N, Float>) -> Float {
    let mut sum = 0.0;
    for i in 0..N {
        sum += m.as_rows()[i][i];
    }
    sum
}
```

### Широкомовлення з обмеженнями форм {#broadcasting-with-shape-constraints}

```verum
mount core.math.linalg.{StaticMatrix, StaticVector};

/// Додати вектор-рядок довжини N до кожного рядка матриці M x N.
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

Оскільки обидва параметри поділяють `N: meta USize{N > 0}`, вектор
зміщення, довжина якого не збігається з кількістю стовпців матриці,
відхиляється під час компіляції.

### Конкатенація з арифметикою на рівні типів {#concatenation-with-type-level-arithmetic}

```verum
mount core.math.linalg.{StaticMatrix};

/// Скласти дві матриці по рядках: (M1 x N) + (M2 x N) -> ((M1 + M2) x N).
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

`M1 + M2` — це арифметика на рівні типів: компілятор обчислює сумарну
кількість рядків під час мономорфізації.

### Залежний розмір у сигнатурі функції {#dependent-size-in-a-function-signature}

```verum
/// Повернути нульовий вектор довжини N часу компіляції.
fn zeros_vec<N: meta USize>() -> [Float; N] {
    [0.0; N]
}

let z: [Float; 10] = zeros_vec<10>();
```

### Тензори з формою часу виконання (`DynTensor<T>`) {#runtime-shaped-tensors-with-dyntensor}

Коли форми надходять із файлів, введення користувача або довільних
N-вимірних тензорних графів, використовуйте `DynTensor<T>` (псевдонім
`Tensor<T>`) із `core.math.tensor`. Такі операції, як `matmul`, `add`
(із широкомовленням у стилі NumPy), `expand`, `cat` і `det`, є вільними
функціями над `&DynTensor<T>`, а перевірка форм відбувається під час
виконання:

```verum
mount core.base.result.Error;
mount core.math.tensor.{DynTensor, matmul, add, cat};

/// Перевірене множення 2D-тензорів із динамічною формою.
fn matmul_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
) -> Result<DynTensor<Float>, Error> {
    if a.rank() != 2 || b.rank() != 2 || a.dim(1) != b.dim(0) {
        return Result.Err(Error.new("shape mismatch"));
    }
    Result.Ok(matmul(a, b))
}

/// Додавання з широкомовленням і конкатенація вздовж осі 0.
fn combine_dyn(
    a: &DynTensor<Float>,
    b: &DynTensor<Float>,
    row_bias: &DynTensor<Float>,
) -> DynTensor<Float> {
    let shifted = add(a, row_bias);
    cat(&[&shifted, b], 0)
}
```

Створюйте `DynTensor<Float>` із плоских даних через
`DynTensor.from_slice(data, shape)` або виділяйте заповнений нулями
тензор через `DynTensor.zeros(shape)` — обидва конструктори потребують
`using [ComputeDevice]`.

### Поширені патерни {#common-patterns}

| Що потрібно | Як записати |
|---|---|
| Масив фіксованого розміру | `[T; N]` |
| Статичний вектор (`N > 0`) | `StaticVector<T, N>` (`core.math.linalg`) |
| Статична матриця (`M > 0`, `N > 0`) | `StaticMatrix<T, M, N>` (`core.math.linalg`) |
| Матриця з формою часу виконання | `Matrix<T>` (`core.math.linalg`) |
| N-вимірний тензор із формою часу виконання | `DynTensor<T>` / `Tensor<T>` (`core.math.tensor`) |

### Дивіться також {#see-also}

- **[math → tensor](/uk/docs/stdlib/math#layer-4-tensor-system)** — операції,
  широкомовлення й розклади для `DynTensor<T>` / `Tensor<T>`.
- **[Залежні типи](/uk/docs/language/dependent-types)** — базова можливість
  системи типів.
- **[Підручник зі створення невеликої НМ](/uk/docs/tutorials/small-nn)** —
  використання тензорів у циклі навчання.
