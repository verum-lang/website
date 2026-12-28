---
sidebar_position: 7
title: "Küçük bir sinir ağı eğitin"
description: "math.nn, autodiff ve dinamik tensörlerle MNIST sınıflandırıcısı."
locale: "tr"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/tr/docs/tutorials/small-nn"
---

# Küçük bir sinir ağı eğitin {#train-a-small-neural-net}

**Süre: 45 dakika. Ön koşullar: [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
[math standart kütüphanesine genel bakış](/tr/docs/stdlib/math).**

Softmax katmanlı iki katmanlı bir MLP olan bir MNIST sınıflandırıcısı
kuracak ve onu AdamW ile eğiteceğiz. Verum'un `core.math.nn` modülü
katmanları ve eniyileyiciyi (optimiser), `core.math.autodiff` gradyan
hesaplamasını, `core.math.tensor` ise yığın (batched) tensör işlemlerini
sağlar.

## 1. İskele oluşturma {#1-scaffold}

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
# Gereken her şey standart kütüphaneyle birlikte gelir.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # tensörler için AVX2 / NEON vektörleştirmesini etkinleştir

[runtime]
async_scheduler = "work_stealing"
```

## 2. Veri kümesini yükleyin {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// IDX biçimli MNIST görüntülerini yükler (klasik Yann LeCun biçimi).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Sihirli sayı + üstbilgi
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
    // [n, 784] biçimine düzleştir
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// IDX biçimli MNIST sınıf etiketlerini yükler (0..9).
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

## 3. Modeli tanımlayın {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = sapma (bias) ile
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

:::note{title="Rastgelelik nereden geliyor"}
`Linear.new(in_features, out_features, use_bias)`, başlangıç ağırlıklarını
**`Random` bağlamından** çeker ve **`ComputeDevice`** üzerinde bellek ayırır —
`MNISTNet.new` işlevinin `using [Random, ComputeDevice]` bildirip hiç RNG
argümanı almamasının nedeni budur. Giriş noktasında tohumlanmış (seeded)
bir `Random` uygulaması sağladığınızda tüm model yeniden üretilebilir hale gelir.

`Linear.new`, `in_features` ile ölçeklenmiş **Kaiming tekdüze** (Kaiming
uniform) başlatma kullanır. `Linear`'ın `weight` ve `bias` alanları
`core.math.nn` için özel (private) olduğundan, bir katmanı Xavier
ölçeklemesiyle yeniden başlatmak `layer.params_mut()` üzerinden yapılır
(örneğin döndürülen ağırlık `Parameter` değeri üzerinde
`params[0].xavier_uniform(fan_in, fan_out)` çağrılır).
:::

## 4. Eğitim adımı {#4-training-step}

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

    // `Linear.weight`/`bias` ve `Parameter.data`, `core.math` için özeldir (private);
    // `Module.parameters()`, `[w1, b1, w2, b2]` sırasıyla salt okunur tensör görünümleri sunar.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` yalnızca `In: Differentiable` gerektirir (`value_and_grad` ise
    // yığın destekli `DynTensor<Float>` yerine skaler girdilere uygun olan
    // `In: Copy` kısıtını da gerektirir).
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

    // Gradyanları `params_mut()` üzerinden her Parameter üzerine kaydet, küresel normu kırp, ardından adım at.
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

## 5. Ana döngü {#5-main-loop}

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

/// `Rng` tarafından desteklenen belirlenimci `Random` bağlam sağlayıcısı.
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
    // `AdamW.new(lr, weight_decay)` varsayılan olarak beta1 = 0.9, beta2 = 0.999 kullanır
    // (`.with_betas(...)` ve `.with_eps(...)` ile yapılandırılabilir); `step`
    // `&mut List<&mut Parameter>` alır.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Eğitim indislerini karıştır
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

## 6. Testler {#6-tests}

`verum test`, `tests/` altındaki dosyalarda bulunan üst düzey `@test` ve
`@property` işlevlerini otomatik olarak keşfeder. Model testlerini
`tests/mnist_test.vr` içine koyun:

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

## 7. Çalıştırın {#7-run}

### İndirme gerektirmeyen duman testi (sentetik veri) {#zero-download-smoke-run}

MNIST arşivini indirmeden önce modeli, kayıp işlevini, otomatik türev
şeridini ve AdamW güncelleme döngüsünü çalıştırmak için `tests/mnist_test.vr`
içindeki iki sentetik birim testini doğrudan doğrulayın:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Ağ erişimi olmadan uçtan uca iş hacmini ölçmek için `src/main.vr`
içinde sentetik bir `Dataset` (`DynTensor<Float>.randn(&[64, 784])` ve
`0..10` aralığında rastgele etiketler) de kullanabilirsiniz.

### Tam MNIST eğitim çalıştırması {#full-mnist-training-run}

Önce MNIST veri kümesini indirin (klasik):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Testleri çalıştırın ve eğitin:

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

(NEON/AVX2 vektörleştirmeli bir iş istasyonu CPU'sunda örnek çıktı ve süreler.)

## Otomatik türev mekanizması nasıl çalışır {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp`, türevlenebilir bir `f: fn(In) -> Out` işlevi ve bir `x: In`
   girdisi alır (`In: Differentiable`, `Copy` gerektirmez; buna karşılık
   `value_and_grad`, `In: Differentiable + Copy` gerektirir ve skalerler
   veya kopyalanabilir kayıtlar için tasarlanmıştır).
2. `vjp(f, x)` ifadesini değerlendirmek, birincil (primal) hesaplama için
   bir **ters mod (reverse-mode)** şeridi kaydeder ve `.primal()` ile
   `.pullback(1.0)` sunan bir `VJPResult` döndürür.
3. Her parametrenin gradyanı, `Parameter.accumulate_grad` aracılığıyla kendi
   `Parameter` kaydında biriktirilir.
4. `clip_grad_norm(&mut params, 5.0)`, `model.params_mut()` genelindeki
   küresel L2 normunu kırpar; `AdamW.step(&mut params)` ayrıştırılmış ağırlık
   azaltmayı (decoupled weight decay) ve moment güncellemelerini yerinde
   uygular; `AdamW.zero_grad(&mut params)` ise bir sonraki yığın için
   gradyanları temizler.

## Daha büyük modellere geçiş {#going-bigger}

- **Evrişimli ağlar**: `Linear` yerine `Conv2d` kullanın.
- **GPU üzerinde eğitim**: `ComputeDevice` için `GPUDevice.best_available()`
  sağlayın ve tensör işlemlerini `core.math.gpu` üzerinden yönlendirmek
  için çekirdekleri `@device(gpu)` ile ek açıklayın. Bkz.
  [simd.gpu](/tr/docs/stdlib/simd#gpu-simd-gpu).
- **Açık şerit denetimi**: Çok adımlı gradyan biriktirme
  (`accumulated_backward`) ve özel VJP kuralları (`register_vjp`) için
  `core.math.autodiff` içindeki `TensorTape` yapısını kullanın.
- **Kaydet / yükle**: Model ağırlıklarını dışa aktarmak ve geri yüklemek
  için `core.math.nn` modülünden `Serializable` (`state_dict` /
  `load_state_dict`) uygulayın.

## Neler öğrendiniz {#what-you-learned}

- `DynTensor.zeros(&[n, 784])`, `DynTensor.from_slice` ve
  `DynTensor<USize>.from_indices` ile **dinamik tensörler ve açık biçimler**.
- `core.math.nn` modülünden **`Module<In, Out>` ve `Parameterized` protokolleri**.
- Eğitim döngüsü için **`vjp`, `cross_entropy` ve `clip_grad_norm`**
  (`Copy` / skaler işlevler için ise `value_and_grad`).
- Yapılandırılabilir beta değerleri ve ayrıştırılmış ağırlık azaltma ile
  **`AdamW` eniyileyicisi**.
- `verum.toml` içinde `[profile.release] opt_level = 3` ve `[llvm] target_cpu = "native"`
  üzerinden **yerel SIMD vektörleştirme**.

## Ayrıca bakınız {#see-also}

- **[math → autodiff](/tr/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/tr/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/tr/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/tr/docs/stdlib/simd)** — tensör işlemlerini güçlendiren SIMD yolları.
