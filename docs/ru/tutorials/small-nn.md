---
sidebar_position: 7
title: Обучение небольшой нейросети
description: Классификатор MNIST с math.nn, autodiff и тензорными литералами.
locale: "ru"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/ru/docs/tutorials/small-nn"
---

# Обучение небольшой нейросети {#train-a-small-neural-net}

**Время: 45 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[обзор математической стандартной библиотеки](/ru/docs/stdlib/math).**

Мы создадим классификатор MNIST — двухслойный MLP с softmax — и обучим его
с помощью SGD. Модуль `math.nn` в Verum предоставляет слои, `math.autodiff`
вычисляет градиенты, а `math.tensor` работает с данными.

## 1. Каркас проекта {#1-scaffold}

```bash
$ verum new mnist
$ cd mnist
```

`verum.toml`:

```toml
[cog]
name    = "mnist"
version = "0.1.0"
edition = "2026"
profile = "application"

[dependencies]
# Всё необходимое входит в стандартную библиотеку.

[build]
optimize = "aggressive"
target-cpu = "native"        # включить векторизацию AVX2 / NEON для тензоров

[runtime]
kind = "full"
```

## 2. Загрузка набора данных {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Загрузка данных MNIST в формате IDX (классический формат Яна Лекуна).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Магическое число + заголовок
    let magic = u32_from_be(&bytes[0..4]);
    assert_eq(magic, 0x00000803);
    let n = u32_from_be(&bytes[4..8]) as Int;
    let rows = u32_from_be(&bytes[8..12]) as Int;
    let cols = u32_from_be(&bytes[12..16]) as Int;

    let total = n * rows * cols;
    let mut data = List<Float32>.with_capacity(total);
    for i in 0..total {
        data.push(bytes[16 + i] as Float32 / 255.0);
    }
    // Преобразование в [n, 784]
    Result.Ok(Tensor.from_slice<Float32, [n, 784]>(&data))
}

fn load_labels(path: &Path) -> IoResult<Tensor<Int32>> {
    let bytes = fs.read(path)?;
    assert_eq(u32_from_be(&bytes[0..4]), 0x00000801);
    let n = u32_from_be(&bytes[4..8]) as Int;
    let data: List<Int32> = bytes[8..8 + n].iter().map(|b| *b as Int32).collect();
    Result.Ok(Tensor.from_slice<Int32, [n]>(&data))
}

fn u32_from_be(bytes: &[Byte]) -> UInt32 {
    (bytes[0] as UInt32) << 24
    | (bytes[1] as UInt32) << 16
    | (bytes[2] as UInt32) << 8
    | (bytes[3] as UInt32)
}
```

## 3. Определение модели {#3-define-the-model}

`src/model.vr`:

```verum
mount core.math.nn.*;
mount core.math.tensor.*;
mount core.random.deterministic.*;

public type MNISTNet is {
    fc1: Linear,
    fc2: Linear,
};

implement MNISTNet {
    fn new() -> MNISTNet using [Random, ComputeDevice] {
        MNISTNet {
            fc1: Linear.new(784, 128, true),   // true = со смещением (bias)
            fc2: Linear.new(128, 10,  true),
        }
    }
}

implement Module for MNISTNet {
    fn forward(&self, x: &Tensor<Float32>) -> Tensor<Float32> {
        // x: [batch, 784]  ->  [batch, 10]
        let h = self.fc1.forward(x);
        let h = relu(&h);
        self.fc2.forward(&h)
    }

    fn parameters(&self) -> List<&Parameter<Tensor<Float32>>> {
        let mut ps = [];
        ps.extend(self.fc1.parameters());
        ps.extend(self.fc2.parameters());
        ps
    }
}
```

:::note{title="Откуда берётся случайность"}
`Linear.new(in, out, use_bias)` берёт начальные веса из
**контекста `Random`**, а не из `Rng`, пробрасываемого вручную через
конструктор — именно поэтому `MNISTNet.new` объявляет
`using [Random, ComputeDevice]` и не принимает аргументов. Задайте зерно контекста
один раз наверху (`provide Random = Rng.new(42);`), и вся модель станет
воспроизводимой.

Используется инициализация **Kaiming uniform**, масштабированная по `in_features`.
Более ранняя версия этой страницы вызывала `Linear.new_xavier(in, out, rng)`;
такого конструктора не существует. Инициализация Xavier доступна уровнем ниже как
`Parameter.xavier_uniform(fan_in, fan_out)`, поэтому слой, которому она нужна,
создаётся через `Linear.new` и затем переинициализируется через
`layer.weight`.
:::

## 4. Шаг обучения {#4-training-step}

`src/train.vr`:

```verum
mount core.math.nn.*;
mount core.math.tensor.*;
mount core.math.autodiff.*;
mount .self.model.MNISTNet;

fn train_step(
    model: &mut MNISTNet,
    optimiser: &mut AdamW,
    images: &Tensor<Float32>,        // [batch, 784]
    labels: &Tensor<Int32>,          // [batch]
) -> Float {
    // Прямой проход + функция потерь (кросс-энтропия)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Ограничение нормы градиента, затем шаг оптимизатора
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — свободная функция, у формы
                                            // с осью своё имя
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Главный цикл {#5-main-loop}

`src/main.vr`:

```verum
mount core.io.*;
mount core.random.deterministic.{Rng, PCG};
mount core.math.nn.AdamW;
mount core.math.tensor.*;
mount .self.data.*;
mount .self.model.MNISTNet;
mount .self.train.*;

const BATCH_SIZE: Int = 64;
const EPOCHS: Int = 10;
const LR: Float = 0.001;
const DATA_DIR: &str = "./data";

fn main() {
    print(&"loading data…");
    let train_images = load_images(&Path.from(&f"{DATA_DIR}/train-images-idx3-ubyte")).unwrap();
    let train_labels = load_labels(&Path.from(&f"{DATA_DIR}/train-labels-idx1-ubyte")).unwrap();
    let test_images = load_images(&Path.from(&f"{DATA_DIR}/t10k-images-idx3-ubyte")).unwrap();
    let test_labels = load_labels(&Path.from(&f"{DATA_DIR}/t10k-labels-idx1-ubyte")).unwrap();

    print(&f"train: {train_images.shape().dim(0)} examples");
    print(&f"test:  {test_images.shape().dim(0)} examples");

    let mut rng = Rng.new(42);
    let mut model = MNISTNet.new();
    // AdamW принимает только скорость обучения и weight decay;
    // коэффициенты бета фиксированы (0.9 / 0.999), а параметры передаются
    // в `step`, а не в конструктор.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Перемешивание индексов
        let mut indices: List<Int> = (0..train_images.shape().dim(0)).collect();
        rng.shuffle_vec(&mut indices);

        let mut total_loss = 0.0;
        let start = Instant.now();

        for batch_id in 0..num_batches {
            let start_idx = batch_id * BATCH_SIZE;
            let batch_indices = &indices[start_idx..start_idx + BATCH_SIZE];

            let batch_x = train_images.index_select(batch_indices);
            let batch_y = train_labels.index_select(batch_indices);

            total_loss += train_step(&mut model, &mut optimiser, &batch_x, &batch_y);
        }

        let avg_loss = total_loss / num_batches as Float;
        let test_acc = accuracy(&model, &test_images, &test_labels);
        print(&f"epoch {epoch}/{EPOCHS}  loss={avg_loss:.4}  test_acc={test_acc:.2%}  ({start.elapsed().as_secs()}s)");
    }

    print(&f"final test accuracy: {accuracy(&model, &test_images, &test_labels):.2%}");
}
```

## 6. Тесты {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.model.MNISTNet;
    mount core.math.tensor.*;
    mount core.random.deterministic.PCG;

    @test
    fn forward_shape() {
        let mut rng = Rng.new(0);
        let m = MNISTNet.new(&mut rng);
        let x = Tensor.zeros<Float32, [16, 784]>();
        let out = m.forward(&x);
        assert_eq(out.shape().dim(0), 16);
        assert_eq(out.shape().dim(1), 10);
    }

    @test
    fn parameters_have_gradients() {
        let mut rng = Rng.new(0);
        let m = MNISTNet.new(&mut rng);
        let x = Tensor.randn<Float32, [4, 784]>(&mut rng);
        let y = Tensor.from_slice<Int32, [4]>(&[0, 1, 2, 3]);

        let (_loss, grads) = value_and_grad(
            |params| cross_entropy(&m.forward(&x), &y),
            m.parameters(),
        );

        for g in &grads { assert(!g.has_nan()); }
    }
}
```

## 7. Запуск {#7-run}

Сначала скачайте MNIST (классический набор):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Обучите модель:

```bash
$ verum run --release
loading data…
train: 60000 examples
test:  10000 examples
epoch 1/10  loss=0.3218  test_acc=94.02%  (3s)
epoch 2/10  loss=0.1426  test_acc=96.40%  (3s)
...
epoch 10/10 loss=0.0294  test_acc=97.82%  (3s)
final test accuracy: 97.82%
```

(Время замерено на M3 Max с путём NEON, эквивалентным AVX2.)

## Как устроен механизм автоматического дифференцирования {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. Замыкание вызывается один раз для вычисления скалярной функции потерь.
2. Подсистема автоматического дифференцирования Verum по ходу вычисления строит
   вычислительный граф **обратного режима** (каждая тензорная операция записывает свой обратный шаг).
3. `value_and_grad` запускает обратный проход от скаляра потерь
   вниз по каждому параметру.
4. `grads` — это список тензоров, по одному на каждый параметр, с совпадающими формами.

Затем `AdamW.step(&grads)` применяет обновления AdamW на месте.

## Дальнейшее масштабирование {#going-bigger}

- **Свёрточные сети**: замените `Linear` на `Conv2d`. Четырёхслойная
  свёрточная сеть на MNIST достигает 99,3 % за 5 эпох.
- **Обучение на GPU**: добавьте `@device(gpu)` к прямому проходу;
  компилятор направит тензорные операции через `math.gpu`. См.
  [simd.gpu](/ru/docs/stdlib/simd#gpu-simd-gpu).
- **Смешанная точность**: используйте `Float16` для активаций; AdamW хранит
  основные веса в `Float32`.
- **Сохранение / загрузка**: сериализуйте тензоры `Parameter` через
  `@derive(Serialize)`.

## Что вы изучили {#what-you-learned}

- **Тензорные литералы и статические формы** через `shape![N, 784]`.
- **Протоколы `Module` + `Parameter`** из `math.nn`.
- **`value_and_grad` и `clip_grad_norm`** для цикла обучения.
- **Оптимизатор `AdamW`** с weight decay.
- **Эффективный пакетный прямой/обратный проход** за счёт автовекторизации при
  `target-cpu = "native"`.

## См. также {#see-also}

- **[math → autodiff](/ru/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/ru/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/ru/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/ru/docs/stdlib/simd)** — SIMD-пути, обеспечивающие работу тензорных операций.
