---
sidebar_position: 7
title: "小さなニューラルネットを訓練する"
description: "math.nn、自動微分、動的テンソルを用いた MNIST 分類器。"
locale: "ja"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/ja/docs/tutorials/small-nn"
---

# 小さなニューラルネットを訓練する {#train-a-small-neural-net}

**所要時間: 45 分。前提知識: [Hello, World](/ja/docs/getting-started/hello-world)、[math 標準ライブラリ概要](/ja/docs/stdlib/math)。**

ここでは MNIST 分類器（ソフトマックス付きの 2 層 MLP）を構築し、AdamW で訓練します。Verum の `core.math.nn` がレイヤーとオプティマイザを提供し、`core.math.autodiff` が勾配を計算し、`core.math.tensor` がバッチ化テンソル演算を処理します。

## 1. スキャフォールド作成 {#1-scaffold}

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
# 必要なものはすべて標準ライブラリに含まれています。

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # テンソル向けに AVX2 / NEON ベクトル化を有効化

[runtime]
async_scheduler = "work_stealing"
```

## 2. データセットの読み込み {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// IDX 形式の MNIST 画像を読み込みます（古典的な Yann LeCun 形式）。
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // マジックナンバー + ヘッダー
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
    // [n, 784] にフラット化
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// IDX 形式の MNIST クラスラベル（0..9）を読み込みます。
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

## 3. モデルの定義 {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = バイアスあり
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

:::note{title="乱数の供給元について"}
`Linear.new(in_features, out_features, use_bias)` は初期重みを **`Random` コンテキスト**から取得し、**`ComputeDevice`** 上にメモリを確保します。そのため、`MNISTNet.new` は `using [Random, ComputeDevice]` を宣言し、RNG 引数を一切取りません。エントリポイントで一度だけシード付きの `Random` 実装を `provide` すれば、モデル全体の再現性が保たれます。

`Linear.new` は `in_features` でスケーリングされた **Kaiming 一様分布**初期化を使用します。`Linear` の `weight` フィールドと `bias` フィールドは `core.math.nn` に対して非公開であるため、レイヤーを Xavier スケーリングで再初期化する場合は `layer.params_mut()` を経由します（例えば、返された重み `Parameter` に対して `params[0].xavier_uniform(fan_in, fan_out)` を呼び出します）。
:::

## 4. 訓練ステップ {#4-training-step}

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

    // `Linear.weight`/`bias` および `Parameter.data` は `core.math` に対して非公開であるため、
    // `Module.parameters()` を使って読み取り専用のテンソルビューを `[w1, b1, w2, b2]` の順で取得する。
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` が要求するのは `In: Differentiable` のみである（さらに `In: Copy` を要求し、
    // ヒープ管理の `DynTensor<Float>` ではなくスカラー入力に適した `value_and_grad` とは異なる）。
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

    // `params_mut()` を介して各 Parameter に勾配を累積し、全体のノルムをクリッピングしてからステップを進める。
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

## 5. メインループ {#5-main-loop}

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

/// `Rng` をバックエンドとする決定論的な `Random` コンテキストプロバイダ。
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
    // `AdamW.new(lr, weight_decay)` のデフォルトは beta1 = 0.9, beta2 = 0.999
    // （`.with_betas(...)` と `.with_eps(...)` で設定可能）。`step` は
    // `&mut List<&mut Parameter>` を受け取る。
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 訓練インデックスをシャッフル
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

## 6. テスト {#6-tests}

`verum test` は `tests/` 配下のファイルにあるトップレベルの `@test` および `@property` 関数を検出します。モデルのテストは `tests/mnist_test.vr` に配置します：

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

## 7. 実行 {#7-run}

### ゼロダウンロード・スモーク実行（合成データ） {#zero-download-smoke-run}

MNIST アーカイブをダウンロードする前に、モデル、損失関数、自動微分テープ、および AdamW 更新ループの動作を確認するには、`tests/mnist_test.vr` 内の 2 つの合成単体テストを直接検証してください。

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

また、ネットワークアクセスなしでエンドツーエンドのスループットをベンチマークするために、`src/main.vr` 内で合成 `Dataset`（`DynTensor<Float>.randn(&[64, 784])` および `0..10` のランダムラベル）に置き換えることもできます。

### 完全な MNIST 訓練実行 {#full-mnist-training-run}

まず MNIST データをダウンロードします（定番の公開データセットです）：

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

テストと訓練を実行します：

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

（NEON / AVX2 ベクトル化を有効にしたワークステーション CPU での実行結果および計測時間の例です。）

## 自動微分の仕組み {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` は微分可能な関数 `f: fn(In) -> Out` と入力 `x: In` を受け取ります（`In: Differentiable` であり、`Copy` は不要です。これに対し `value_and_grad` は `In: Differentiable + Copy` を要求し、スカラーやコピー可能なレコード向けです）。
2. `vjp(f, x)` を評価すると、順伝播計算のための**リバースモード**のテープが記録され、`.primal()` と `.pullback(1.0)` を公開する `VJPResult` が返されます。
3. 各パラメーターの勾配は、`Parameter.accumulate_grad` を通じてその `Parameter` レコードに累積されます。
4. `clip_grad_norm(&mut params, 5.0)` は `model.params_mut()` 全体のグローバル L2 ノルムをクリッピングし、`AdamW.step(&mut params)` は分離された重み減衰（decoupled weight decay）とモーメント更新をインプレースで適用し、`AdamW.zero_grad(&mut params)` は次のバッチに向けて勾配をクリアします。

## さらに規模を拡大するには {#going-bigger}

- **畳み込みネット**: `Linear` を `Conv2d` に置き換えます。
- **GPU 上での訓練**: `ComputeDevice` に `GPUDevice.best_available()` を `provide` し、カーネルに `@device(gpu)` を付与することで `core.math.gpu` 経由でテンソル演算をルーティングします。[simd.gpu](/ja/docs/stdlib/simd#gpu-simd-gpu) を参照してください。
- **明示的なテープ制御**: 複数ステップにわたる勾配累積（`accumulated_backward`）やカスタム VJP ルール（`register_vjp`）には、`core.math.autodiff` の `TensorTape` を使用します。
- **保存 / 読み込み**: `core.math.nn` の `Serializable`（`state_dict` / `load_state_dict`）を実装して、モデルの重みをエクスポートおよび復元します。

## 学んだこと {#what-you-learned}

- `DynTensor.zeros(&[n, 784])`、`DynTensor.from_slice`、`DynTensor<USize>.from_indices` による**動的テンソルと明示的な形状**。
- `core.math.nn` の **`Module<In, Out>` および `Parameterized` プロトコル**。
- 訓練ループのための **`vjp`、`cross_entropy`、`clip_grad_norm`**（および `Copy` 型／スカラー関数向けの `value_and_grad`）。
- 設定可能なベータ値と分離された重み減衰を備えた **`AdamW` オプティマイザ**。
- `verum.toml` の `[profile.release] opt_level = 3` と `[llvm] target_cpu = "native"` による**ネイティブ SIMD ベクトル化**。

## 関連項目 {#see-also}

- **[math → autodiff](/ja/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/ja/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/ja/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/ja/docs/stdlib/simd)** — テンソル演算を支える SIMD パス。
