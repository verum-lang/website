---
sidebar_position: 7
title: 训练小型神经网络
description: "使用 math.nn、autodiff 与动态张量构建 MNIST 分类器。"
locale: "zh"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/zh/docs/tutorials/small-nn"
---

# 训练小型神经网络 {#train-a-small-neural-net}

**耗时：45 分钟。前置条件：[Hello, World](/zh/docs/getting-started/hello-world)、[math 标准库概览](/zh/docs/stdlib/math)。**

我们将构建一个 MNIST 分类器——带有 softmax 的两层多层感知机（MLP）——并使用 AdamW 对其进行训练。Verum 的 `core.math.nn` 提供网络层与优化器，`core.math.autodiff` 计算梯度，`core.math.tensor` 负责批处理张量运算。

## 1. 搭建项目骨架 {#1-scaffold}

```bash
$ verum new mnist
$ cd mnist
```

`verum.toml`：

```toml
[cog]
name    = "mnist"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# 所需一切均已随标准库提供。

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # 为张量运算启用 AVX2 / NEON 向量化

[runtime]
async_scheduler = "work_stealing"
```

## 2. 加载数据集 {#2-load-the-dataset}

`src/data.vr`：

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// 加载 IDX 格式的 MNIST 图像（经典的 Yann LeCun 格式）。
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // 魔数 + 文件头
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
    // 展平为 [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// 加载 IDX 格式的 MNIST 类别标签（0..9）。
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

## 3. 定义模型 {#3-define-the-model}

`src/model.vr`：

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
            fc1: Linear.new(784, 128, true),   // true = 带偏置项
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

:::note{title="随机数的来源"}
`Linear.new(in_features, out_features, use_bias)` 从 **`Random` 上下文**中抽取初始权重，并在 **`ComputeDevice`** 上分配内存——这也正是 `MNISTNet.new` 声明 `using [Random, ComputeDevice]` 且不接受 RNG 参数的原因。只需在程序入口处提供一次带种子的 `Random` 实现，整个模型即可完全复现。

`Linear.new` 使用按 `in_features` 缩放的 **Kaiming 均匀（Kaiming uniform）**初始化。由于 `Linear` 的 `weight` 与 `bias` 字段对 `core.math.nn` 外部私有，使用 Xavier 缩放重新初始化某一层需通过 `layer.params_mut()` 进行（例如对返回的权重 `Parameter` 调用 `params[0].xavier_uniform(fan_in, fan_out)`）。
:::

## 4. 训练步 {#4-training-step}

`src/train.vr`：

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

    // `Linear.weight`/`bias` 与 `Parameter.data` 对 `core.math` 外部私有；
    // `Module.parameters()` 按 `[w1, b1, w2, b2]` 顺序公开只读张量视图。
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` 仅要求 `In: Differentiable`（不像 `value_and_grad` 那样额外要求
    // `In: Copy`，后者更适合标量输入而非基于堆内存的 `DynTensor<Float>`）。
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

    // 通过 `params_mut()` 将梯度累积到每个 Parameter 上，裁剪全局范数，然后执行更新步。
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

## 5. 主循环 {#5-main-loop}

`src/main.vr`：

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

/// 基于 `Rng` 实现的确定性 `Random` 上下文提供者。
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
    // `AdamW.new(lr, weight_decay)` 默认 beta1 = 0.9, beta2 = 0.999
    // （可通过 `.with_betas(...)` 与 `.with_eps(...)` 配置）；`step`
    // 接受 `&mut List<&mut Parameter>`。
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 打乱训练索引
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

## 6. 测试 {#6-tests}

`verum test` 会自动发现 `tests/` 目录下文件中的顶层 `@test` 与 `@property` 函数。将模型测试放在 `tests/mnist_test.vr` 中：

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

## 7. 运行 {#7-run}

### 零下载冒烟测试（合成数据） {#zero-download-smoke-run}

在下载 MNIST 压缩包之前，如需先验证模型、损失函数、自动微分磁带与 AdamW 更新循环，可直接运行 `tests/mnist_test.vr` 中的两项合成单元测试：

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

你也可以在 `src/main.vr` 中替换为合成 `Dataset`（`DynTensor<Float>.randn(&[64, 784])` 与 `0..10` 范围内的随机标签），从而在无需联网的情况下完成端到端吞吐量基准测试。

### 完整 MNIST 训练运行 {#full-mnist-training-run}

首先下载 MNIST 数据集（经典数据集）：

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

运行测试并开始训练：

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

（以上为配备 NEON/AVX2 向量化的工作站 CPU 上的示例输出与耗时。）

## 自动微分管线的工作原理 {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` 接收一个可微函数 `f: fn(In) -> Out` 与输入 `x: In`（仅要求 `In: Differentiable`，不要求 `Copy`；而 `value_and_grad` 要求 `In: Differentiable + Copy`，适用于标量或可复制记录）。
2. 对 `vjp(f, x)` 求值会为原初计算（primal computation）记录一条**反向模式（reverse-mode）**磁带，并返回一个公开了 `.primal()` 与 `.pullback(1.0)` 的 `VJPResult`。
3. 每个参数的梯度通过 `Parameter.accumulate_grad` 累积到其 `Parameter` 记录上。
4. `clip_grad_norm(&mut params, 5.0)` 对 `model.params_mut()` 中的梯度进行全局 L2 范数裁剪，`AdamW.step(&mut params)` 原地应用解耦权重衰减与矩估计更新，随后 `AdamW.zero_grad(&mut params)` 清零梯度以备下一批次使用。

## 扩展至更大规模 {#going-bigger}

- **卷积网络**：将 `Linear` 替换为 `Conv2d`。
- **在 GPU 上训练**：为 `ComputeDevice` 提供 `GPUDevice.best_available()`，并用 `@device(gpu)` 注解核函数以通过 `core.math.gpu` 路由张量运算。请参阅 [simd.gpu](/zh/docs/stdlib/simd#gpu-simd-gpu)。
- **显式磁带控制**：使用 `core.math.autodiff` 中的 `TensorTape` 进行多步梯度累积（`accumulated_backward`）与自定义 VJP 规则（`register_vjp`）。
- **保存 / 加载**：实现 `core.math.nn` 中的 `Serializable`（`state_dict` / `load_state_dict`）以导出并恢复模型权重。

## 你学到了什么 {#what-you-learned}

- 通过 `DynTensor.zeros(&[n, 784])`、`DynTensor.from_slice` 与 `DynTensor<USize>.from_indices` 使用**动态张量与显式形状**。
- 来自 `core.math.nn` 的 **`Module<In, Out>` 与 `Parameterized` 协议**。
- 用于训练循环的 **`vjp`、`cross_entropy` 与 `clip_grad_norm`**（以及适用于 `Copy` / 标量函数的 `value_and_grad`）。
- 具有可配置 beta 参数与解耦权重衰减的 **`AdamW` 优化器**。
- 通过 `verum.toml` 中的 `[profile.release] opt_level = 3` 与 `[llvm] target_cpu = "native"` 启用**原生 SIMD 向量化**。

## 另请参阅 {#see-also}

- **[math → autodiff](/zh/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/zh/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/zh/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/zh/docs/stdlib/simd)** —— 驱动张量运算的 SIMD 路径。
