---
sidebar_position: 7
title: 訓練小型神經網路
description: 使用 math.nn、自動微分與動態張量實作 MNIST 分類器。
locale: "zh-tw"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/zh-tw/docs/tutorials/small-nn"
---

# 訓練小型神經網路 {#train-a-small-neural-net}

**時間：45 分鐘。先備知識：[Hello, World](/zh-tw/docs/getting-started/hello-world)、[數學標準程式庫概覽](/zh-tw/docs/stdlib/math)。**

我們將建構一個 MNIST 分類器 — 帶有 softmax 的雙層 MLP — 並使用 AdamW 進行訓練。Verum 的 `core.math.nn` 提供網路層與最佳化器，`core.math.autodiff` 負責計算梯度，而 `core.math.tensor` 則處理批次張量運算。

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

[language]
profile = "application"

[dependencies]
# 我們所需的一切皆已內建於標準程式庫。

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # 為張量啟用 AVX2 / NEON 向量化

[runtime]
async_scheduler = "work_stealing"
```

## 2. 載入資料集 {#2-load-the-dataset}

`src/data.vr`：

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// 載入 IDX 格式的 MNIST 影像（經典 Yann LeCun 格式）。
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // 魔術數字 + 標頭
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
    // 展平為 [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// 載入 IDX 格式的 MNIST 類別標籤（0..9）。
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

## 3. 定義模型 {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = 包含偏置項（bias）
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

:::note{title="隨機性從何而來"}
`Linear.new(in_features, out_features, use_bias)` 會從 **`Random` 上下文**中抽取初始權重，並在 **`ComputeDevice`** 上配置記憶體——這也是為什麼 `MNISTNet.new` 宣告了 `using [Random, ComputeDevice]` 且不接受任何 RNG 引數。只要在進入點提供一次已設定種子的 `Random` 實作，整個模型便具備可重現性。

`Linear.new` 使用依據 `in_features` 縮放的 **Kaiming uniform** 初始化。由於 `Linear` 的 `weight` 與 `bias` 欄位對 `core.math.nn` 之外為私有，若要改以 Xavier 縮放重新初始化某一層，需透過 `layer.params_mut()` 進行（例如對回傳的權重 `Parameter` 呼叫 `params[0].xavier_uniform(fan_in, fan_out)`）。
:::

## 4. 訓練步驟 {#4-training-step}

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

    // `Linear.weight`/`bias` 與 `Parameter.data` 對 `core.math` 之外為私有；
    // `Module.parameters()` 會依 `[w1, b1, w2, b2]` 順序提供唯讀張量檢視。
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` 僅要求 `In: Differentiable`（不同於 `value_and_grad` 額外要求
    // `In: Copy`，較適合純量輸入而非配置於堆積的 `DynTensor<Float>`）。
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

    // 透過 `params_mut()` 將梯度記錄到每個 Parameter 上，裁剪全域範數，然後執行步進更新。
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

## 5. 主迴圈 {#5-main-loop}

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

/// 由 `Rng` 支援的確定性 `Random` 上下文提供者。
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
    // `AdamW.new(lr, weight_decay)` 預設為 beta1 = 0.9、beta2 = 0.999
    // （可透過 `.with_betas(...)` 與 `.with_eps(...)` 設定）；`step`
    // 接受 `&mut List<&mut Parameter>`。
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 隨機洗牌訓練索引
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

## 6. 測試 {#6-tests}

`verum test` 會探索 `tests/` 底下檔案中的頂層 `@test` 與 `@property` 函式。將模型測試放在 `tests/mnist_test.vr`：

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

## 7. 執行 {#7-run}

### 零下載冒煙測試（合成資料） {#zero-download-smoke-run}

若要在下載 MNIST 封存檔之前驗證模型、損失函式、自動微分膠帶（autodiff tape）與 AdamW 更新迴圈，請直接驗證 `tests/mnist_test.vr` 中的兩個合成單元測試：

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

您也可以在 `src/main.vr` 中替換為合成的 `Dataset`（`DynTensor<Float>.randn(&[64, 784])` 與 `0..10` 的隨機標籤），以在無需網路連線的情況下進行端對端吞吐量基準測試。

### 完整 MNIST 訓練執行 {#full-mnist-training-run}

先下載 MNIST（經典資料集）：

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

執行測試與訓練：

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

（在配備 NEON/AVX2 向量化的工作站 CPU 上的示意輸出與耗時。）

## 自動微分管線的運作方式 {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` 接受一個可微函式 `f: fn(In) -> Out` 與輸入 `x: In`（僅要求 `In: Differentiable` 而非 `Copy`，相較之下 `value_and_grad` 要求 `In: Differentiable + Copy`，適用於純量或可複製記錄）。
2. 評估 `vjp(f, x)` 時會為原始（primal）計算記錄一條**反向模式（reverse-mode）** 計算磁帶，並回傳一個提供 `.primal()` 與 `.pullback(1.0)` 的 `VJPResult`。
3. 每個參數的梯度會透過 `Parameter.accumulate_grad` 累積到其 `Parameter` 記錄上。
4. `clip_grad_norm(&mut params, 5.0)` 會裁剪 `model.params_mut()` 的全域 L2 範數，`AdamW.step(&mut params)` 會就地套用解耦權重衰減與動量更新，而 `AdamW.zero_grad(&mut params)` 則為下一個批次清除梯度。

## 進一步擴展 {#going-bigger}

- **卷積網路**：將 `Linear` 替換為 `Conv2d`。
- **在 GPU 上訓練**：為 `ComputeDevice` 提供 `GPUDevice.best_available()`，並使用 `@device(gpu)` 標註核心函式，以透過 `core.math.gpu` 路由張量運算。請參閱 [simd.gpu](/zh-tw/docs/stdlib/simd#gpu-simd-gpu)。
- **顯式磁帶控制**：使用來自 `core.math.autodiff` 的 `TensorTape`，以進行多步梯度累積（`accumulated_backward`）與自訂 VJP 規則（`register_vjp`）。
- **儲存／載入**：從 `core.math.nn` 實作 `Serializable`（`state_dict` / `load_state_dict`），以匯出並還原模型權重。

## 學到了什麼 {#what-you-learned}

- 透過 `DynTensor.zeros(&[n, 784])`、`DynTensor.from_slice` 與 `DynTensor<USize>.from_indices` 使用**動態張量與顯式形狀**。
- 來自 `core.math.nn` 的 **`Module<In, Out>` 與 `Parameterized` 協定（protocol）**。
- 用於訓練迴圈的 **`vjp`、`cross_entropy` 與 `clip_grad_norm`**（以及適用於 `Copy`／純量函式的 `value_and_grad`）。
- 具備可設定 beta 參數與解耦權重衰減的 **`AdamW` 最佳化器**。
- 透過 `verum.toml` 中的 `[profile.release] opt_level = 3` 與 `[llvm] target_cpu = "native"` 啟用**原生 SIMD 向量化**。

## 延伸閱讀 {#see-also}

- **[math → autodiff](/zh-tw/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/zh-tw/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/zh-tw/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/zh-tw/docs/stdlib/simd)** — 驅動張量運算的 SIMD 路徑。
