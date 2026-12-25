---
sidebar_position: 7
title: 訓練小型神經網路
description: 使用 math.nn、自動微分與張量字面值實作 MNIST 分類器。
locale: "zh-tw"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/zh-tw/docs/tutorials/small-nn"
---

# 訓練小型神經網路 {#train-a-small-neural-net}

**時間：45 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)、[數學標準程式庫概覽](/zh-tw/docs/stdlib/math)。**

我們將建構一個 MNIST 分類器 — 帶有 softmax 的雙層 MLP — 並使用 SGD 進行訓練。Verum 的 `math.nn` 提供網路層，`math.autodiff` 負責計算梯度，而 `math.tensor` 則處理資料運算。

## 1. 建立專案骨架 {#1-scaffold}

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
# 我們所需的一切皆已內建於標準程式庫。

[build]
optimize = "aggressive"
target-cpu = "native"        # 為張量啟用 AVX2 / NEON 向量化

[runtime]
kind = "full"
```

## 2. 載入資料集 {#2-load-the-dataset}

`src/data.vr`：

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// 載入 IDX 格式的 MNIST 資料（經典 Yann LeCun 格式）。
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // 魔術數字 + 標頭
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
    // 攤平為 [n, 784]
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

## 3. 定義模型 {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = 包含偏置項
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

:::note{title="隨機性的來源"}
`Linear.new(in, out, use_bias)` 是從 **`Random` 上下文**中抽取初始權重，而非從您傳入建構子的 `Rng` 物件取得 — 這也是為何 `MNISTNet.new` 會宣告 `using [Random, ComputeDevice]` 且不接受引數。只要在頂層設定一次上下文的隨機種子（`provide Random = Rng.new(42);`），整個模型便具備可重現性。

預設的初始化方式為依 `in_features` 縮放的 **Kaiming 均勻分布**。本頁面早期版本曾呼叫 `Linear.new_xavier(in, out, rng)`，但實際上並不存在該建構子。Xavier 初始化位於下一層的 `Parameter.xavier_uniform(fan_in, fan_out)`，因此若某個網路層必須使用 Xavier，應先以 `Linear.new` 建立，再透過 `layer.weight` 重新初始化。
:::

## 4. 訓練步驟 {#4-training-step}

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
    // 前向傳播 + 損失（交叉熵）
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // 梯度裁剪，接著執行最佳化器更新步驟
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — 自由函式，且指定軸的形式
                                            // 擁有自己的獨立名稱
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. 主迴圈 {#5-main-loop}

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
    // AdamW 只接受學習率與權重衰減；beta 參數固定為 0.9 / 0.999，
    // 且參數張量是在呼叫 `step` 時傳入，而非在建構子中傳入。
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 洗牌索引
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

## 6. 測試 {#6-tests}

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

## 7. 執行訓練 {#7-run}

先下載 MNIST（經典資料集）：

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

開始訓練：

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

（計時為於 M3 Max 上使用等同 AVX2 的 NEON 路徑實測之結果。）

## 自動微分管線的運作方式 {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. 閉包會被呼叫一次以計算純量損失值。
2. Verum 的自動微分會在過程中建構一張**反向模式**（reverse-mode）計算圖（每個張量操作都會記錄其反向傳播步驟）。
3. `value_and_grad` 會從純量損失值出發，沿著圖向後傳遞至每一個參數。
4. `grads` 是一份張量清單，對應每一個參數，且形狀完全一致。

接著 `AdamW.step(&grads)` 會就地套用 AdamW 權重更新。

## 擴展至更大規模 {#going-bigger}

- **卷積網路**：將 `Linear` 替換為 `Conv2d`。使用 4 層卷積網路在 MNIST 上只需 5 個 epoch 即可達到 99.3% 準確率。
- **在 GPU 上訓練**：為前向傳播加上 `@device(gpu)`；編譯器會將張量運算路由至 `math.gpu`。請參閱 [simd.gpu](/zh-tw/docs/stdlib/simd#gpu-simd-gpu)。
- **混合精度**：活化值使用 `Float16`；AdamW 則保留 `Float32` 主權重。
- **儲存 / 載入**：透過 `@derive(Serialize)` 序列化 `Parameter` 張量。

## 您學到了什麼 {#what-you-learned}

- 透過 `shape![N, 784]` 使用**張量字面值與靜態形狀**。
- 來自 `math.nn` 的 **`Module` + `Parameter` 協定**。
- 用於訓練迴圈的 **`value_and_grad` 與 `clip_grad_norm`**。
- 帶有權重衰減的 **`AdamW` 最佳化器**。
- 在 `target-cpu = "native"` 下透過自動向量化實現的**高效能批次前向/反向傳播**。

## 延伸閱讀 {#see-also}

- **[math → autodiff](/zh-tw/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/zh-tw/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/zh-tw/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/zh-tw/docs/stdlib/simd)** — 驅動張量運算的 SIMD 路徑。
