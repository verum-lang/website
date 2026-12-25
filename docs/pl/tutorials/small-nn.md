---
sidebar_position: 7
title: Trenowanie małej sieci neuronowej
description: Klasyfikator MNIST z użyciem math.nn, autodiff i literałów tensorowych.
locale: "pl"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/pl/docs/tutorials/small-nn"
---

# Trenowanie małej sieci neuronowej {#train-a-small-neural-net}

**Czas: 45 minut. Wymagania wstępne: [Hello, World](/pl/docs/getting-started/hello-world),
[przegląd biblioteki matematycznej](/pl/docs/stdlib/math).**

Zbudujemy klasyfikator MNIST — dwuwarstwowy perceptron wielowarstwowy
(MLP) z funkcją softmax — i wytrenujemy go za pomocą SGD. Moduł `math.nn`
w Verum dostarcza nam warstwy, `math.autodiff` oblicza gradienty, a
`math.tensor` obsługuje dane.

## 1. Szablon projektu {#1-scaffold}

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
# Wszystko, czego potrzebujemy, jest w bibliotece standardowej.

[build]
optimize = "aggressive"
target-cpu = "native"        # włącz wektoryzację AVX2 / NEON dla tensorów

[runtime]
kind = "full"
```

## 2. Wczytanie zbioru danych {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Wczytaj dane MNIST w formacie IDX (klasyczny format Yanna LeCuna).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Liczba magiczna + nagłówek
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
    // Spłaszcz do [n, 784]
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

## 3. Definicja modelu {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = z wyrazem wolnym (bias)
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

:::note{title="Skąd pochodzi losowość"}
`Linear.new(in, out, use_bias)` pobiera swoje początkowe wagi z
**kontekstu `Random`**, a nie z generatora `Rng` przekazywanego przez
konstruktor — dlatego `MNISTNet.new` deklaruje
`using [Random, ComputeDevice]` i nie przyjmuje żadnego argumentu.
Zainicjuj kontekst ziarnem raz na samej górze (`provide Random = Rng.new(42);`),
a cały model będzie powtarzalny.

Inicjalizacja to **rozkład jednostajny Kaiminga**, skalowany przez
`in_features`. Wcześniejsza wersja tej strony wywoływała
`Linear.new_xavier(in, out, rng)`; taki konstruktor nie istnieje.
Inicjalizacja Xaviera jest dostępna poziom niżej jako
`Parameter.xavier_uniform(fan_in, fan_out)`, więc warstwę, która musi z
niej korzystać, tworzy się przez `Linear.new`, a następnie inicjalizuje
ponownie przez `layer.weight`.
:::

## 4. Krok treningu {#4-training-step}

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
    // Przebieg w przód + strata (entropia krzyżowa)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Przytnij gradienty, potem krok optymalizatora
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — funkcja wolna, a forma
                                            // osiowa ma własną nazwę
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Pętla główna {#5-main-loop}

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
    // AdamW przyjmuje wyłącznie współczynnik uczenia i zanik wag (weight decay);
    // wartości beta są ustalone na 0.9 / 0.999, a parametry przekazuje się do
    // `step`, a nie do konstruktora.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Wymieszaj indeksy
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

## 6. Testy {#6-tests}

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

## 7. Uruchomienie {#7-run}

Najpierw pobierz MNIST (klasycznie):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Trenuj:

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

(Czasy na układzie M3 Max ze ścieżką NEON równoważną AVX2.)

## Jak działa mechanizm automatycznego różniczkowania {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. Domknięcie jest wywoływane raz w celu obliczenia skalarnej straty.
2. Autodiff w Verum buduje po drodze graf obliczeniowy w **trybie
   wstecznym (reverse-mode)** (każda operacja tensorowa zapisuje swój
   krok wsteczny).
3. `value_and_grad` uruchamia przejście wsteczne od skalara straty w dół
   przez każdy parametr.
4. `grads` to lista tensorów, po jednym na parametr, o pasujących
   kształtach.

Następnie `AdamW.step(&grads)` stosuje aktualizacje AdamW w miejscu.

## Większa skala {#going-bigger}

- **Sieci konwolucyjne**: zamień `Linear` na `Conv2d`. MNIST z
  4-warstwową siecią konwolucyjną osiąga 99,3% w 5 epok.
- **Trenowanie na GPU**: dodaj `@device(gpu)` do przebiegu w przód;
  kompilator kieruje operacje tensorowe przez `math.gpu`. Zobacz
  [simd.gpu](/pl/docs/stdlib/simd#gpu-simd-gpu).
- **Mieszana precyzja**: użyj `Float16` dla aktywacji; `AdamW` przechowuje
  główne wagi w `Float32`.
- **Zapis / wczytywanie**: serializuj tensory `Parameter` za pomocą
  `@derive(Serialize)`.

## Czego się nauczyłeś {#what-you-learned}

- **Literały tensorowe i kształty statyczne** za pomocą `shape![N, 784]`.
- **Protokoły Module + Parameter** z `math.nn`.
- **`value_and_grad` i `clip_grad_norm`** dla pętli treningowej.
- **Optymalizator AdamW** z zanikiem wag.
- **Wydajny przebieg w przód/wstecz na partiach danych** dzięki
  automatycznej wektoryzacji przy `target-cpu = "native"`.

## Zobacz także {#see-also}

- **[math → autodiff](/pl/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/pl/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/pl/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/pl/docs/stdlib/simd)** — ścieżki SIMD napędzające operacje tensorowe.
