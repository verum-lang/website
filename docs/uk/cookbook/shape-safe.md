---
title: Масиви з безпекою форм на основі залежних типів
description: Форми матриць і тензорів як типи — несумісне множення стає помилкою компіляції.
locale: "uk"
canonicalId: "cookbook/shape-safe"
canonicalSha256: "b654b610e6306176"
slug: "/uk/docs/cookbook/shape-safe"
---

# Масиви з безпекою форм {#shape-safe-arrays}

Залежні типи кодують форми масивів на етапі компіляції. Класичний
приклад: множення матриць, яке відхиляє несумісні форми
без перевірки під час виконання.

### Статичний тип матриці {#static-matrix-type}

```verum
mount core.math.tensor.*;

/// Матриця M x N елементів T, форма відома на етапі компіляції.
type Matrix<const M: Int, const N: Int, T> is Tensor<T, [M, N]>;
```

`Tensor<T, Shape>` у Verum уже несе форму в типі. `Matrix` —
це лише зручніший псевдонім.

### Побудова {#construction}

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

### Множення з виведенням форми {#multiplication-with-shape-inference}

```verum
/// Множення матриць: (M x K) × (K x N) -> (M x N)
fn matmul<const M: Int, const K: Int, const N: Int>(
    a: &Matrix<M, K, Float>,
    b: &Matrix<K, N, Float>,
) -> Matrix<M, N, Float> {
    a.matmul(b)      // операція stdlib над тензором; форму доведено на етапі компіляції
}

let c = matmul(&a, &b);          // c: Matrix<2, 2, Float>
```

Спробуйте викликати `matmul(&a, &a)` — очікується відхилення через
невідповідність форм на етапі компіляції. Протокол виводу для цього випадку з цієї сторінки
вилучено, а не виправлено: кожен запис вигляду `error[V####]: ...
--> file:line:col`, перевірений в інших місцях цього сайту,
виявився сфабрикованим за формою (реальний вивід `verum verify` — це
звіт по кожній функції з сирим контрприкладом, а не діагностика з прив'язкою до рядка коду — див. [інструменти → LSP](/uk/docs/tooling/lsp#diagnostics) для
зафіксованого прикладу), і саме цей випадок не було відтворено незалежно
до виявлення зазначеної проблеми.

Помилка виникає на **етапі компіляції**. Тести не потрібні.

### Уточнення на вимірах форми {#refinement-on-shape-dimensions}

```verum
/// Квадратна матриця розміру N.
type SquareMatrix<const N: Int, T> is Matrix<N, N, T>
    where N > 0;

fn determinant<const N: Int { self > 0 }>(m: &SquareMatrix<N, Float>) -> Float {
    // Форма — [N, N]; можна безпечно опрацювати LU-розкладом.
    m.det()
}
```

### Розширення (broadcasting) з обмеженнями форми {#broadcasting-with-shape-constraints}

```verum
/// Поелементне додавання з розширенням (broadcasting).
fn add_broadcast<const M: Int, const N: Int>(
    a: &Matrix<M, N, Float>,
    b: &Tensor<Float, [N]>,          // вектор-рядок
) -> Matrix<M, N, Float> {
    a + b.broadcast<[M, N]>()
}
```

Виклик `broadcast<shape![M, N]>()` повідомляє компілятору цільову
форму; якщо вихідна форма не може розширитися до неї, виникає помилка компіляції.

### Конкатенація {#concatenation}

```verum
/// Скласти дві матриці по рядках.
fn vstack<const M1: Int, const M2: Int, const N: Int>(
    a: &Matrix<M1, N, Float>,
    b: &Matrix<M2, N, Float>,
) -> Matrix<M1 + M2, N, Float> {
    concat(&[a, b], axis = 0)
}
```

`{M1 + M2}` — це арифметика на рівні типів: компілятор обчислює її під час
мономорфізації.

### Динамічні форми за потреби {#dynamic-shapes-when-you-need-them}

```verum
/// Та сама функція з динамічними формами. Зазнає збою під час виконання, якщо форми несумісні.
fn matmul_dyn(a: &DynTensor<Float>, b: &DynTensor<Float>) -> Result<DynTensor<Float>, Error> {
    if a.shape().dim(-1) != b.shape().dim(0) {
        return Result.Err(Error.new(&"shape mismatch"));
    }
    Result.Ok(a.matmul(b))
}
```

Використовуйте `DynTensor<T>`, коли форми не відомі до часу виконання (наприклад,
тензори завантажуються з файлу). Їх можна вільно поєднувати зі статичними тензорами —
перетворення виконують `tensor.to_dyn()` і `tensor.try_reshape_static<Shape>()`.

### Залежний тип у сигнатурі функції {#dependent-type-in-function-signature}

```verum
/// Повернути нульовий вектор довжини n (n визначається в місці виклику).
fn zeros<const n: Int { self >= 0 }>() -> Tensor<Float, [n]> {
    Tensor.zeros<Float, [n]>()
}

let z: Tensor<Float, [10]> = zeros<10>();
```

### Типові патерни {#common-patterns}

| Що | Як |
|---|---|
| Вектор фіксованого розміру | `Tensor<T, shape![N]>` |
| Матриця фіксованого розміру | `Matrix<M, N, T>` (псевдонім вище) |
| Пакет матриць (batched matrix) | `Tensor<T, shape![B, M, N]>` |
| Форма часу виконання | `DynTensor<T>` |
| Поліморфна за формою функція | `fn f<const S: Shape>(t: &Tensor<T, S>)` |

### Дивіться також {#see-also}

- **[math → tensor](/uk/docs/stdlib/math#layer-4-tensor-system)**
- **[Залежні типи](/uk/docs/language/dependent-types)** — базова
  можливість системи типів.
- **[Посібник: мала нейромережа](/uk/docs/tutorials/small-nn)** — реальне використання
  тензорів із типізованою формою під час навчання.
