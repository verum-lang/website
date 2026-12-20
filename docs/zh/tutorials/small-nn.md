---
sidebar_position: 7
title: 训练小型神经网络
description: "使用 math.nn、autodiff 与张量字面量构建 MNIST 分类器。"
locale: "zh"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/zh/docs/tutorials/small-nn"
---

# 训练小型神经网络 {#train-a-small-neural-net}

**耗时：45 分钟。前置条件：[Hello, World](/zh/docs/getting-started/hello-world)、[math 标准库概览](/zh/docs/stdlib/math)。**

我们将构建一个 MNIST 分类器——带有 softmax 的两层多层感知机（MLP）——并使用 SGD 对其进行训练。Verum 的 `math.nn` 提供网络层，`math.autodiff` 计算梯度，`math.tensor` 负责张量数据。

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
edition = "2026"
profile = "application"

[dependencies]
# 所需功能全部随标准库提供。

[build]
optimize = "aggressive"
target-cpu = "native"        # 为张量启用 AVX2 / NEON 向量化

[runtime]
kind = "full"
```

## 2. 加载数据集 {#2-load-the-dataset}

`src/data.vr`：

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// 加载 IDX 格式的 MNIST 数据（经典的 Yann LeCun 格式）。
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // 魔数 + 头部信息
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
    // 展平为 [n, 784]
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

## 3. 定义模型 {#3-define-the-model}

`src/model.vr`：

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
            fc1: Linear.new(784, 128, true),   // true = 包含偏置项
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

:::note{title="随机性的来源"}
`Linear.new(in, out, use_bias)` 从 **`Random` 上下文**中抽取初始权重，而不是从你显式传入构造函数的 `Rng` 中获取——这就是为什么 `MNISTNet.new` 声明了 `using [Random, ComputeDevice]` 而不接收参数。只需在顶层提供一次上下文种子（`provide Random = Rng.new(42);`），整个模型即可完全复现。

其默认初始化采用按 `in_features` 缩放的 **Kaiming 均匀分布**。本页早期版本曾调用过 `Linear.new_xavier(in, out, rng)`，但实际上并不存在该构造函数。Xavier 初始化位于下一层抽象 `Parameter.xavier_uniform(fan_in, fan_out)` 中，因此必须使用 Xavier 初始化的层应先通过 `Linear.new` 构建，再通过 `layer.weight` 重新初始化。
:::

## 4. 训练步 {#4-training-step}

`src/train.vr`：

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
    // 前向传播 + 损失计算（交叉熵）
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // 梯度裁剪，随后执行优化器步进
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — 自由函数，且按轴版本有独立名称
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. 主循环 {#5-main-loop}

`src/main.vr`：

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
    // AdamW 仅接收学习率与权重衰减；beta 参数固定为 0.9 / 0.999，
    // 待更新参数在调用 `step` 时传入，而非传给构造函数。
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 打乱索引顺序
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

## 6. 测试 {#6-tests}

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

## 7. 运行 {#7-run}

先下载 MNIST 数据集（经典数据集）：

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

开始训练：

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

（耗时测得于 M3 Max 启用等效于 AVX2 的 NEON 路径。）

## 自动微分管线的工作原理 {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. 闭包会被调用一次，用于计算标量损失。
2. 在此过程中，Verum 的自动微分系统会构建一个**反向模式（reverse-mode）**计算图（每个张量操作都会记录自身的反向传播逻辑）。
3. `value_and_grad` 从损失标量出发，沿计算图向下触发反向传播，直至每一个参数。
4. `grads` 是一个张量列表，每个参数对应一个梯度张量，且形状一一匹配。

随后，`AdamW.step(&grads)` 会就地应用 AdamW 参数更新。

## 进一步扩展 {#going-bigger}

- **卷积网络**：将 `Linear` 替换为 `Conv2d`。一个 4 层卷积网络在 MNIST 上训练 5 个 epoch 即可达到 99.3% 的准确率。
- **GPU 训练**：为前向传播函数添加 `@device(gpu)`；编译器会将张量操作路由至 `math.gpu`。参阅 [simd.gpu](/zh/docs/stdlib/simd#gpu-simd-gpu)。
- **混合精度**：激活值使用 `Float16`；AdamW 保留 `Float32` 主权重。
- **保存 / 加载**：通过 `@derive(Serialize)` 序列化 `Parameter` 张量。

## 你学到了什么 {#what-you-learned}

- 通过 `shape![N, 784]` 使用**张量字面量与静态形状**。
- 来自 `math.nn` 的 **`Module` 与 `Parameter` 协议**。
- 用于训练循环的 **`value_and_grad` 与 `clip_grad_norm`**。
- 带权重衰减的 **AdamW 优化器**。
- 在 `target-cpu = "native"` 下通过自动向量化实现**高效的批量前向/反向传播**。

## 另请参阅 {#see-also}

- **[math → autodiff](/zh/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/zh/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/zh/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/zh/docs/stdlib/simd)**——驱动张量运算的 SIMD 执行路径。
