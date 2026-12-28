---
sidebar_position: 7
title: "Обучение небольшой нейросети"
description: "Классификатор MNIST с math.nn, autodiff и динамическими тензорами."
locale: "ru"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/ru/docs/tutorials/small-nn"
---

# Обучение небольшой нейросети {#train-a-small-neural-net}

**Время: 45 минут. Предварительные требования: [Hello, World](/ru/docs/getting-started/hello-world),
[обзор математической стандартной библиотеки](/ru/docs/stdlib/math).**

Мы создадим классификатор MNIST — двухслойный MLP с softmax — и обучим его с
помощью AdamW. Модуль `core.math.nn` в Verum предоставляет слои и
оптимизатор, `core.math.autodiff` вычисляет градиенты, а `core.math.tensor`
обрабатывает пакетные тензорные операции.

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

[language]
profile = "application"

[dependencies]
# Всё необходимое входит в стандартную библиотеку.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # включить векторизацию AVX2 / NEON для тензоров

[runtime]
async_scheduler = "work_stealing"
```

## 2. Загрузка набора данных {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// Загружает изображения MNIST в формате IDX (классический формат Яна Лекуна).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Магическое число + заголовок
    let magic = u32_from_be(&bytes[0..4]);
    assert_eq(magic, 0x00000803);
    let n = u32_from_be(&bytes[4..8]) as USize;
    let rows = u32_from_be(&bytes[8..12]) as USize;
    let cols = u32_from_be(&bytes[12..16]) as USize;

    let total = (n * rows * cols) as Int;
    let mut data = List<Float>.with_capacity(total);
    for i in 0..total {
        data.push((bytes[16 + i] as Float) / 255.0);
    }
    // Выравнивание в [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// Загружает метки классов MNIST в формате IDX (0..9).
public fn load_labels(path: &Path) -> IoResult<List<USize>> {
    let bytes = fs.read(path)?;
    assert_eq(u32_from_be(&bytes[0..4]), 0x00000801);
    let n = u32_from_be(&bytes[4..8]) as Int;
    let mut labels = List<USize>.with_capacity(n);
    for i in 0..n {
        labels.push(bytes[8 + i] as USize);
    }
    Result.Ok(labels)
}

fn u32_from_be(bytes: &[Byte]) -> UInt32 {
    ((bytes[0] as UInt32) << 24)
        | ((bytes[1] as UInt32) << 16)
        | ((bytes[2] as UInt32) << 8)
        | (bytes[3] as UInt32)
}
```

## 3. Определение модели {#3-define-the-model}

`src/model.vr`:

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.nn.{Linear, Module, Parameter, Parameterized, relu};
mount core.math.tensor.DynTensor;

public type MNISTNet is {
    public fc1: Linear,
    public fc2: Linear,
};

implement MNISTNet {
    public fn new() -> MNISTNet using [Random, ComputeDevice] {
        MNISTNet {
            fc1: Linear.new(784, 128, true),   // true = со смещением (bias)
            fc2: Linear.new(128, 10,  true),
        }
    }
}

implement Module<DynTensor<Float>, DynTensor<Float>> for MNISTNet {
    fn forward(&self, x: DynTensor<Float>) -> DynTensor<Float> {
        // x: [batch, 784] -> [batch, 10]
        let h = self.fc1.forward(x);
        let h = relu(&h);
        self.fc2.forward(h)
    }

    fn parameters(&self) -> List<&DynTensor<Float>> {
        let mut ps = self.fc1.parameters();
        ps.extend(self.fc2.parameters().into_iter());
        ps
    }

    fn parameters_mut(&mut self) -> List<&mut DynTensor<Float>> {
        let mut ps = self.fc1.parameters_mut();
        ps.extend(self.fc2.parameters_mut().into_iter());
        ps
    }
}

implement Parameterized for MNISTNet {
    fn params(&self) -> List<&Parameter> {
        let mut ps = self.fc1.params();
        ps.extend(self.fc2.params().into_iter());
        ps
    }

    fn params_mut(&mut self) -> List<&mut Parameter> {
        let mut ps = self.fc1.params_mut();
        ps.extend(self.fc2.params_mut().into_iter());
        ps
    }
}
```

:::note{title="Откуда берётся случайность"}
`Linear.new(in_features, out_features, use_bias)` получает начальные веса из
**контекста `Random`** и выделяет память на **`ComputeDevice`** — поэтому
`MNISTNet.new` объявляет `using [Random, ComputeDevice]` и не принимает
генератор случайных чисел в аргументах. Предоставьте реализацию `Random` с
фиксированным seed один раз в точке входа, и вся модель станет воспроизводимой.

`Linear.new` использует инициализацию **Kaiming uniform**, масштабируемую по
`in_features`. Поскольку поля `weight` и `bias` типа `Linear` являются
приватными для `core.math.nn`, повторная инициализация слоя с масштабированием
Xavier выполняется через `layer.params_mut()` (например, вызовом
`params[0].xavier_uniform(fan_in, fan_out)` для возвращённого `Parameter`
весов).
:::

## 4. Шаг обучения {#4-training-step}

`src/train.vr`:

```verum
mount core.math.autodiff.vjp;
mount core.math.nn.{
    AdamW, Module, Optimizer, Parameter, Parameterized,
    clip_grad_norm, relu,
};
mount core.math.tensor.{
    DynTensor, add, cross_entropy, matmul, one_hot,
    top_k_accuracy, transpose,
};
mount self.model.MNISTNet;

fn forward_with_weights(
    images: &DynTensor<Float>,
    w1: &DynTensor<Float>,
    b1: &DynTensor<Float>,
    w2: &DynTensor<Float>,
    b2: &DynTensor<Float>,
) -> DynTensor<Float> {
    let h = relu(&add(&matmul(images, &transpose(w1)), b1));
    add(&matmul(&h, &transpose(w2)), b2)
}

public fn train_step(
    model: &mut MNISTNet,
    optimiser: &mut AdamW,
    images: &DynTensor<Float>,        // [batch, 784]
    labels: &DynTensor<USize>,        // [batch]
) -> Float {
    let targets: DynTensor<Float> = one_hot<Float>(labels, 10);

    // Поля `Linear.weight`/`bias` и `Parameter.data` приватны для `core.math`;
    // `Module.parameters()` предоставляет представления тензоров только для чтения в порядке `[w1, b1, w2, b2]`.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` требует только `In: Differentiable` (в отличие от `value_and_grad`, которая
    // дополнительно требует `In: Copy`, что подходит для скалярных входов, а не для
    // `DynTensor<Float>` в куче).
    let r_w1 = vjp(|w: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
        cross_entropy(&logits, &targets, -1)
    }, w1.clone());
    let loss = *r_w1.primal();
    let d_w1 = r_w1.pullback(1.0);

    let d_b1 = vjp(|b: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b, &w2, &b2);
        cross_entropy(&logits, &targets, -1)
    }, b1.clone()).pullback(1.0);

    let d_w2 = vjp(|w: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b1, &w, &b2);
        cross_entropy(&logits, &targets, -1)
    }, w2.clone()).pullback(1.0);

    let d_b2 = vjp(|b: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b1, &w2, &b);
        cross_entropy(&logits, &targets, -1)
    }, b2.clone()).pullback(1.0);

    // Накапливаем градиенты в каждом Parameter через `params_mut()`, ограничиваем глобальную норму, делаем шаг.
    let mut params: List<&mut Parameter> = model.params_mut();
    params[0].accumulate_grad(&d_w1);
    params[1].accumulate_grad(&d_b1);
    params[2].accumulate_grad(&d_w2);
    params[3].accumulate_grad(&d_b2);

    let _norm = clip_grad_norm(&mut params, 5.0);
    optimiser.step(&mut params);
    optimiser.zero_grad(&mut params);

    loss
}

public fn accuracy(
    model: &MNISTNet,
    images: &DynTensor<Float>,
    labels: &DynTensor<USize>,
) -> Float {
    let logits = model.forward(images.clone());   // [N, 10]
    top_k_accuracy(&logits, labels, 1)
}
```

## 5. Основной цикл {#5-main-loop}

`src/main.vr`:

```verum
mount core.context.random.Random;
mount core.io.Path;
mount core.math.gpu.{CPUDevice, ComputeDevice};
mount core.math.nn.AdamW;
mount core.math.tensor.{DynTensor, index_select};
mount core.random.deterministic.Rng;
mount core.sync.Mutex;
mount core.time.Instant;
mount self.data.{load_images, load_labels};
mount self.model.MNISTNet;
mount self.train.{accuracy, train_step};

const BATCH_SIZE: USize = 64;
const EPOCHS: Int = 10;
const LR: Float = 0.001;
const DATA_DIR: &Text = &"./data";

/// Детерминированный провайдер контекста `Random` на основе `Rng`.
public type SeededRandom is {
    rng: Mutex<Rng>,
};

implement SeededRandom {
    public fn new(seed: UInt64) -> SeededRandom {
        SeededRandom { rng: Mutex.new(Rng.new(seed)) }
    }

    public fn int(&self, max: Int) -> Int {
        let mut g = self.rng.lock().expect("rng poisoned");
        g.uniform_int(max as UInt64) as Int
    }

    public fn int_range(&self, min: Int, max: Int) -> Int {
        min + self.int(max - min)
    }

    public fn float(&self) -> Float {
        let mut g = self.rng.lock().expect("rng poisoned");
        g.uniform_01()
    }

    public fn bytes(&self, count: Int) -> List<Byte> {
        let mut g = self.rng.lock().expect("rng poisoned");
        let mut out = List<Byte>.with_capacity(count);
        for _ in 0..count {
            out.push(g.uniform_int(256) as Byte);
        }
        out
    }

    public fn bool(&self) -> Bool {
        let mut g = self.rng.lock().expect("rng poisoned");
        g.bernoulli(0.5)
    }
}

fn gather_labels(labels: &List<USize>, indices: &[USize]) -> DynTensor<USize> {
    let mut batch = List<USize>.with_capacity(indices.len());
    for i in 0..indices.len() {
        batch.push(labels[indices[i] as Int]);
    }
    DynTensor<USize>.from_indices(batch.as_slice(), &[indices.len() as USize])
}

fn main() {
    provide Random = SeededRandom.new(42),
            ComputeDevice = CPUDevice {
        run_training();
    }
}

fn run_training() using [Random, ComputeDevice] {
    print("loading data…");
    let train_images = load_images(&Path.from_str(&f"{DATA_DIR}/train-images-idx3-ubyte")).unwrap();
    let train_labels = load_labels(&Path.from_str(&f"{DATA_DIR}/train-labels-idx1-ubyte")).unwrap();
    let test_images = load_images(&Path.from_str(&f"{DATA_DIR}/t10k-images-idx3-ubyte")).unwrap();
    let test_labels_list = load_labels(&Path.from_str(&f"{DATA_DIR}/t10k-labels-idx1-ubyte")).unwrap();
    let test_labels = DynTensor<USize>.from_indices(
        test_labels_list.as_slice(),
        &[test_labels_list.len() as USize],
    );

    print(f"train: {train_images.dim(0)} examples");
    print(f"test:  {test_images.dim(0)} examples");

    let mut rng = Rng.new(42);
    let mut model = MNISTNet.new();
    // По умолчанию `AdamW.new(lr, weight_decay)` использует beta1 = 0.9, beta2 = 0.999
    // (настраивается через `.with_betas(...)` и `.with_eps(...)`); `step`
    // принимает `&mut List<&mut Parameter>`.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Перемешивание индексов обучения
        let mut indices = List<USize>.with_capacity(num_samples as Int);
        for i in 0..num_samples {
            indices.push(i);
        }
        rng.shuffle(&mut indices);

        let mut total_loss = 0.0;
        let start = Instant.now();

        for batch_id in 0..num_batches {
            let start_idx = (batch_id * BATCH_SIZE) as Int;
            let end_idx = start_idx + (BATCH_SIZE as Int);
            let batch_slice = &indices[start_idx..end_idx];

            let batch_idx = DynTensor<USize>.from_indices(batch_slice, &[BATCH_SIZE]);
            let batch_x = index_select(&train_images, 0, &batch_idx);
            let batch_y = gather_labels(&train_labels, batch_slice);

            total_loss += train_step(&mut model, &mut optimiser, &batch_x, &batch_y);
        }

        let avg_loss = total_loss / (num_batches as Float);
        let test_acc = accuracy(&model, &test_images, &test_labels);
        print(f"epoch {epoch}/{EPOCHS}  loss={avg_loss:.4}  test_acc={test_acc * 100.0:.2}%  ({start.elapsed().as_secs()}s)");
    }

    print(f"final test accuracy: {accuracy(&model, &test_images, &test_labels) * 100.0:.2}%");
}
```

## 6. Тесты {#6-tests}

`verum test` автоматически обнаруживает функции верхнего уровня с атрибутами
`@test` и `@property` в файлах каталога `tests/`. Разместите тесты модели в
`tests/mnist_test.vr`:

```verum
mount core.context.random.Random;
mount core.math.autodiff.vjp;
mount core.math.gpu.{CPUDevice, ComputeDevice};
mount core.math.nn.{Module, Parameterized};
mount core.math.tensor.{DynTensor, add, cross_entropy, matmul, one_hot, sum, transpose};
mount core.math.nn.relu;
mount cog.main.SeededRandom;
mount cog.model.MNISTNet;

@test
fn forward_shape() {
    provide Random = SeededRandom.new(0),
            ComputeDevice = CPUDevice {
        let m = MNISTNet.new();
        let x = DynTensor<Float>.zeros(&[16, 784]);
        let out = m.forward(x);
        assert_eq(out.dim(0), 16);
        assert_eq(out.dim(1), 10);
    }
}

@test
fn output_layer_produces_finite_gradients() {
    provide Random = SeededRandom.new(0),
            ComputeDevice = CPUDevice {
        let m = MNISTNet.new();
        let x = DynTensor<Float>.randn(&[4, 784]);
        let y = DynTensor<USize>.from_indices(&[0, 1, 2, 3], &[4]);
        let targets: DynTensor<Float> = one_hot<Float>(&y, 10);

        let h = relu(&m.fc1.forward(x));
        let fc2_tensors = m.fc2.parameters();
        let w2 = fc2_tensors[0].clone();
        let b2 = fc2_tensors[1].clone();
        let res = vjp(|w2: DynTensor<Float>| {
            let logits = add(&matmul(&h, &transpose(&w2)), &b2);
            cross_entropy(&logits, &targets, -1)
        }, w2);
        let loss = *res.primal();
        let grad_w2 = res.pullback(1.0);

        assert(loss.is_finite());
        assert_eq(grad_w2.dim(0), 10);
        assert_eq(grad_w2.dim(1), 128);
        assert(sum(&grad_w2).is_finite());
    }
}
```

## 7. Запуск {#7-run}

### Дымовой прогон без загрузки данных (синтетические данные) {#zero-download-smoke-run}

Чтобы проверить модель, функцию потерь, ленту автодифференцирования и цикл
обновления AdamW ещё до загрузки архива MNIST, запустите два синтетических
модульных теста в `tests/mnist_test.vr`:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Вы также можете подставить синтетический `Dataset` (`DynTensor<Float>.randn(&[64, 784])`
и случайные метки из `0..10`) в `src/main.vr`, чтобы замерить сквозную
пропускную способность без доступа к сети.

### Полное обучение на MNIST {#full-mnist-training-run}

Сначала загрузите MNIST (классический набор):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Запустите тесты и обучение:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed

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

(Иллюстративный вывод и замеры времени на рабочей станции с CPU и векторизацией
NEON/AVX2.)

## Как устроено автоматическое дифференцирование {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` принимает дифференцируемую функцию `f: fn(In) -> Out` и входное
   значение `x: In` (`In: Differentiable`, без требования `Copy`, тогда как
   `value_and_grad` требует `In: Differentiable + Copy` и предназначена для
   скаляров или копируемых записей).
2. Вычисление `vjp(f, x)` записывает ленту **обратного режима** (reverse-mode)
   для прямого вычисления и возвращает `VJPResult`, предоставляющий методы
   `.primal()` и `.pullback(1.0)`.
3. Градиент каждого параметра накапливается в его записи `Parameter` через
   `Parameter.accumulate_grad`.
4. `clip_grad_norm(&mut params, 5.0)` ограничивает глобальную L2-норму по
   `model.params_mut()`, `AdamW.step(&mut params)` применяет разделённое
   затухание весов (decoupled weight decay) и обновление моментов на месте, а
   `AdamW.zero_grad(&mut params)` обнуляет градиенты перед следующим батчем.

## Движемся дальше {#going-bigger}

- **Свёрточные сети**: замените `Linear` на `Conv2d`.
- **Обучение на GPU**: предоставьте `GPUDevice.best_available()` для
  `ComputeDevice` и аннотируйте ядра с помощью `@device(gpu)`, чтобы направлять
  тензорные операции через `core.math.gpu`. См.
  [simd.gpu](/ru/docs/stdlib/simd#gpu-simd-gpu).
- **Явное управление лентой**: используйте `TensorTape` из
  `core.math.autodiff` для многошагового накопления градиентов
  (`accumulated_backward`) и пользовательских правил VJP (`register_vjp`).
- **Сохранение / загрузка**: реализуйте `Serializable` (`state_dict` /
  `load_state_dict`) из `core.math.nn` для экспорта и восстановления весов
  модели.

## Чему вы научились {#what-you-learned}

- **Динамические тензоры и явные формы** через `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` и `DynTensor<USize>.from_indices`.
- **Протоколы `Module<In, Out>` и `Parameterized`** из `core.math.nn`.
- **`vjp`, `cross_entropy` и `clip_grad_norm`** для цикла обучения (и
  `value_and_grad` для `Copy` / скалярных функций).
- **Оптимизатор `AdamW`** с настраиваемыми параметрами бета и разделённым
  затуханием весов.
- **Нативная векторизация SIMD** через `[profile.release] opt_level = 3` и
  `[llvm] target_cpu = "native"` в `verum.toml`.

## Смотрите также {#see-also}

- **[math → autodiff](/ru/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/ru/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/ru/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/ru/docs/stdlib/simd)** — пути SIMD, обеспечивающие работу тензорных операций.
