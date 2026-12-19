---
title: "Зависимо типизированные массивы с проверкой форм"
description: "Формы матриц и тензоров как типы — несовместимое умножение становится ошибкой компиляции."
locale: "ru"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/ru/docs/cookbook/shape-safe"
---

# Массивы с проверкой форм {#shape-safe-arrays}

Зависимые типы кодируют формы массивов на этапе компиляции. Классический пример: умножение матриц, которое отвергает несовместимые формы без проверок во время выполнения.

### Статический тип матрицы {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// Матрица размера M x N из элементов типа T, форма известна на этапе компиляции.
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

Тип `Tensor<T, Shape>` в Verum уже несёт форму в самом типе. `Matrix` — это просто более удобный псевдоним.

### Конструирование {#construction}

```verum
let a: Matrix<2, 3, Float> = Tensor.from_slice<Float, [2, 3]>(&[
    1.0, 2.0, 3.0,
    4.0, 5.0, 6.0,
]);

let b: Matrix<3, 2, Float> = Tensor.from_slice<Float, [3, 2]>(&[
    7.0,  8.0,
    9.0, 10.0,
    11.0, 12.0,
]);
```

### Умножение с выводом форм {#multiplication-with-shape-inference}

```verum
/// Умножение матриц: (M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // тензорная операция stdlib; форма доказана при компиляции
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

Попробуйте вызвать `matmul(&a, &a)` — это должно быть отклонено на этапе компиляции из-за несовпадения форм. Предыдущий вывод диагностики на этой странице был удалён, а не исправлен: каждый вывод формата `error[V####]: ... --> file:line:col`, проверенный в других разделах сайта, оказался вымышленным по форме (реальный вывод `verum verify` представляет собой отчёт по каждой функции с необработанным контрпримером, а не диагностику с привязкой к строке исходника — см. [инструментарий → LSP](/ru/docs/tooling/lsp#diagnostics) для реального примера), и этот конкретный случай не был воспроизведён независимо до выявления данного расхождения.

Ошибка возникает на **этапе компиляции**. Тесты не требуются.

### Уточнения для размерностей формы {#refinement-on-shape-dimensions}

```verum
/// Квадратная матрица размера N.
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // Форма равна [N, N]; может безопасно обрабатываться LU-разложением.
    m.det()
}
```

### Трансляция (broadcasting) с ограничениями формы {#broadcasting-with-shape-constraints}

```verum
/// Поэлементное сложение с трансляцией (broadcasting).
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // вектор-строка
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

Вызов `broadcast<shape![M, N]>()` сообщает компилятору целевую форму; если исходная форма не может быть приведена к ней, возникает ошибка компиляции.

### Конкатенация {#concatenation}

```verum
/// Соединить две матрицы построчно.
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` — это арифметика на уровне типов: компилятор вычисляет её при мономорфизации.

### Динамические формы при необходимости {#dynamic-shapes-when-you-need-them}

```verum
/// Та же функция с динамическими формами. При несовместимости падает во время выполнения.
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

Используйте `DynTensor<T>`, когда формы неизвестны до этапа выполнения (например, для тензоров, загруженных из файла). Их можно свободно смешивать со статическими тензорами — для преобразования служат `tensor.to_dyn()` и `tensor.try_reshape_static<Shape>()`.

### Зависимый тип в сигнатуре функции {#dependent-type-in-function-signature}

```verum
/// Вернуть нулевой вектор длины n (n определяется в месте вызова).
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### Распространённые паттерны {#common-patterns}

| Что | Как |
|---|---|
| Вектор фиксированного размера | `Tensor<T, shape![N]>` |
| Матрица фиксированного размера | `Matrix<M, N, T>` (псевдоним выше) |
| Батч матриц | `Tensor<T, shape![B, M, N]>` |
| Форма во время выполнения | `DynTensor<T>` |
| Полиморфизм по форме | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### Смотрите также {#see-also}

- **[math → тензоры](/ru/docs/stdlib/math#layer-4-tensor-system)**
- **[Зависимые типы](/ru/docs/language/dependent-types)** — базовая возможность системы типов.
- **[Руководство по небольшой нейросети](/ru/docs/tutorials/small-nn)** — реальное применение тензоров с типизированными формами в обучении.
