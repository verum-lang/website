---
sidebar_position: 7
title: Küçük bir sinir ağı eğitin
description: math.nn, autodiff ve tensör değişmezleriyle MNIST sınıflandırıcısı.
locale: "tr"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/tr/docs/tutorials/small-nn"
---

# Küçük bir sinir ağı eğitin {#train-a-small-neural-net}

**Süre: 45 dakika. Ön koşullar: [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
[math standart kütüphanesine genel bakış](/tr/docs/stdlib/math).**

Bir MNIST sınıflandırıcısı — softmax'lı iki katmanlı bir MLP — kuracak ve
onu SGD ile eğiteceğiz. Verum'un `math.nn` modülü bize katmanları verir,
`math.autodiff` gradyanları hesaplar ve `math.tensor` veriyi işler.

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
edition = "2026"
profile = "application"

[dependencies]
# İhtiyacımız olan her şey stdlib ile birlikte gelir.

[build]
optimize = "aggressive"
target-cpu = "native"        # tensörler için AVX2 / NEON vektörleştirmeyi etkinleştir

[runtime]
kind = "full"
```

## 2. Veri kümesini yükleyin {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// IDX biçimli MNIST verisini yükle (klasik Yann LeCun biçimi).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Sihirli sayı + başlık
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
    // [n, 784] biçimine düzleştir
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

## 3. Modeli tanımlayın {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = sapma (bias) ile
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

:::note{title="Rastgelelik nereden geliyor"}
`Linear.new(in, out, use_bias)`, başlangıç ağırlıklarını kurucu içinden
aktardığınız bir `Rng` nesnesinden değil, **`Random` bağlamından** çeker —
bu nedenle `MNISTNet.new`, `using [Random, ComputeDevice]` bildirir ve
hiç argüman almaz. En üstte bağlamı bir kez tohumladığınızda
(`provide Random = Rng.new(42);`) tüm model tekrar üretilebilir olur.

Başlatma, `in_features` ile ölçeklenen **Kaiming tekdüze (uniform)**
dağılımıdır. Bu sayfanın daha eski bir sürümü `Linear.new_xavier(in, out, rng)`
çağrısı yapıyordu; böyle bir kurucu yoktur. Xavier bir katman aşağıda
`Parameter.xavier_uniform(fan_in, fan_out)` olarak mevcuttur; dolayısıyla
bunu kullanması gereken bir katman `Linear.new` ile oluşturulur ve
ardından `layer.weight` üzerinden yeniden başlatılır.
:::

## 4. Eğitim adımı {#4-training-step}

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
    // İleri geçiş + kayıp (çapraz entropi)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Kırp, ardından eniyileyici adımı
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — serbest işlev ve eksen
                                            // biçiminin kendi adı vardır
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Ana döngü {#5-main-loop}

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
    // AdamW yalnızca öğrenme hızını ve ağırlık sönümünü alır; betalar
    // 0.9 / 0.999 olarak sabitlenmiştir ve parametreler kurucuya değil
    // `step` yöntemine verilir.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // İndisleri karıştır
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

## 6. Testler {#6-tests}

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

## 7. Çalıştırın {#7-run}

Önce MNIST'i indirin (klasik):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Eğitin:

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

(Süreler AVX2 eşdeğeri NEON yoluna sahip bir M3 Max üzerindedir.)

## Otomatik türev (autodiff) tesisatı nasıl çalışır {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. Kapama (closure), skaler kaybı hesaplamak için bir kez çağrılır.
2. Verum'un autodiff altyapısı bu sırada **ters modda** (reverse-mode)
   bir hesaplama grafiği kurar (her tensör işlemi kendi geriye yayılımını
   kaydeder).
3. `value_and_grad`, kayıp skalerinden başlayarak her parametre boyunca
   geriye geçişi tetikler.
4. `grads`, eşleşen şekillerle parametre başına bir tensör içeren bir
   listedir.

`AdamW.step(&grads)` ardından AdamW güncellemelerini yerinde uygular.

## Büyütme {#going-bigger}

- **Evrişimli ağlar**: `Linear` yerine `Conv2d` kullanın. 4 katmanlı bir
  evrişimli ağ ile MNIST 5 dönem (epoch) içinde %99.3 doğruluk oranına ulaşır.
- **GPU üzerinde eğitim**: ileri geçişe `@device(gpu)` ekleyin; derleyici
  tensör işlemlerini `math.gpu` üzerinden yönlendirir. Bkz.
  [simd.gpu](/tr/docs/stdlib/simd#gpu-simd-gpu).
- **Karma duyarlık**: etkinleştirmeler için `Float16` kullanın; AdamW,
  `Float32` ana ağırlıkları taşır.
- **Kaydetme / yükleme**: `Parameter` tensörlerini `@derive(Serialize)`
  aracılığıyla serileştirin.

## Neler öğrendiniz {#what-you-learned}

- `shape![N, 784]` üzerinden **tensör değişmezleri ve durağan şekiller**.
- `math.nn` içinden **Module + Parameter protokolleri**.
- Eğitim döngüsü için **`value_and_grad` ve `clip_grad_norm`**.
- Ağırlık sönümlü **AdamW eniyileyicisi**.
- `target-cpu = "native"` altında otomatik vektörleştirme ile **verimli
  yığınlı ileri/geri yayılım**.

## Ayrıca bkz. {#see-also}

- **[math → autodiff](/tr/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/tr/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/tr/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/tr/docs/stdlib/simd)** — tensör işlemlerine güç veren SIMD yolları.
