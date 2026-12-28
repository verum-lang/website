---
sidebar_position: 7
title: Ein kleines neuronales Netz trainieren
description: "MNIST-Klassifikator mit math.nn, Autodiff und dynamischen Tensoren."
locale: "de"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/de/docs/tutorials/small-nn"
---

# Ein kleines neuronales Netz trainieren {#train-a-small-neural-net}

**Zeitaufwand: 45 Minuten. Voraussetzungen: [Hallo Welt](/de/docs/getting-started/hello-world),
[Übersicht der Mathe-Standardbibliothek](/de/docs/stdlib/math).**

Wir bauen einen MNIST-Klassifikator — ein zweischichtiges MLP mit Softmax — und
trainieren ihn mit AdamW. Verums `core.math.nn` liefert die Schichten und den
Optimierer, `core.math.autodiff` berechnet die Gradienten und
`core.math.tensor` übernimmt gestapelte (batched) Tensor-Operationen.

## 1. Projektgerüst {#1-scaffold}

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
# Alles Benötigte wird bereits mit der Standardbibliothek ausgeliefert.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # AVX2- / NEON-Vektorisierung für Tensoren aktivieren

[runtime]
async_scheduler = "work_stealing"
```

## 2. Datensatz laden {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// MNIST-Bilder im IDX-Format laden (klassisches Yann-LeCun-Format).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Magic + Header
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
    // Auf [n, 784] abflachen
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// MNIST-Klassenlabels (0..9) im IDX-Format laden.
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

## 3. Modell definieren {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = mit Bias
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

:::note{title="Woher die Zufälligkeit stammt"}
`Linear.new(in_features, out_features, use_bias)` bezieht seine initialen
Gewichte aus dem **`Random`-Kontext** und allokiert auf **`ComputeDevice`** —
weshalb `MNISTNet.new` `using [Random, ComputeDevice]` deklariert und kein
RNG-Argument entgegennimmt. Stellen Sie am Einstiegspunkt einmal eine
geseedete `Random`-Implementierung bereit, und das gesamte Modell arbeitet
reproduzierbar.

`Linear.new` verwendet eine **Kaiming-Uniform**-Initialisierung, skaliert mit
`in_features`. Da die Felder `weight` und `bias` von `Linear` privat zu
`core.math.nn` sind, erfolgt die Neuinitialisierung einer Schicht mit
Xavier-Skalierung über `layer.params_mut()` (zum Beispiel durch Aufruf von
`params[0].xavier_uniform(fan_in, fan_out)` auf dem zurückgegebenen
Gewichts-`Parameter`).
:::

## 4. Trainingsschritt {#4-training-step}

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

    // `Linear.weight`/`bias` und `Parameter.data` sind privat zu `core.math`;
    // `Module.parameters()` liefert schreibgeschützte Tensor-Ansichten in der Reihenfolge `[w1, b1, w2, b2]`.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` erfordert nur `In: Differentiable` (im Gegensatz zu `value_and_grad`, das
    // zusätzlich `In: Copy` erfordert und für skalare Eingaben statt für
    // heap-gestützte `DynTensor<Float>` geeignet ist).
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

    // Gradienten über `params_mut()` auf jedem Parameter akkumulieren, globale Norm clippen, dann step.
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

## 5. Hauptschleife {#5-main-loop}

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

/// Deterministischer `Random`-Kontextanbieter auf Basis von `Rng`.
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
    // `AdamW.new(lr, weight_decay)` verwendet standardmäßig beta1 = 0.9, beta2 = 0.999
    // (konfigurierbar über `.with_betas(...)` und `.with_eps(...)`); `step`
    // nimmt `&mut List<&mut Parameter>` entgegen.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Trainingsindizes mischen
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

## 6. Tests {#6-tests}

`verum test` erkennt Top-Level-`@test`- und `@property`-Funktionen in
Dateien unter `tests/`. Legen Sie Modelltests in `tests/mnist_test.vr` ab:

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

## 7. Ausführen {#7-run}

### Rauchtest ohne Download (synthetische Daten) {#zero-download-smoke-run}

Um Modell, Verlustfunktion, Autodiff-Tape und AdamW-Update-Schleife bereits vor
dem Herunterladen des MNIST-Archivs zu prüfen, führen Sie die beiden
synthetischen Unit-Tests in `tests/mnist_test.vr` direkt aus:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Sie können in `src/main.vr` auch ein synthetisches `Dataset`
(`DynTensor<Float>.randn(&[64, 784])` und zufällige Labels aus `0..10`)
einsetzen, um den Durchsatz Ende-zu-Ende ohne Netzwerkzugriff zu benchmarken.

### Vollständiger MNIST-Trainingslauf {#full-mnist-training-run}

Laden Sie zunächst MNIST herunter (klassisch):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Tests ausführen und trainieren:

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

(Beispielhafte Ausgabe und Laufzeiten auf einer Workstation-CPU mit NEON-/AVX2-Vektorisierung.)

## Funktionsweise der Autodiff-Anbindung {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` akzeptiert eine differenzierbare Funktion `f: fn(In) -> Out` und eine
   Eingabe `x: In` (`In: Differentiable`, ohne `Copy` zu erfordern, während
   `value_and_grad` `In: Differentiable + Copy` erfordert und für Skalare oder
   kopierbare Records gedacht ist).
2. Die Auswertung von `vjp(f, x)` zeichnet ein **Reverse-Mode**-Tape für die
   Primal-Berechnung auf und liefert ein `VJPResult` zurück, das `.primal()`
   und `.pullback(1.0)` bereitstellt.
3. Der Gradient jedes Parameters wird über `Parameter.accumulate_grad` auf seinem
   `Parameter`-Record akkumuliert.
4. `clip_grad_norm(&mut params, 5.0)` begrenzt die globale L2-Norm über
   `model.params_mut()`, `AdamW.step(&mut params)` wendet entkoppelten
   Weight Decay und Moment-Aktualisierungen direkt vor Ort (in place) an, und
   `AdamW.zero_grad(&mut params)` leert die Gradienten für den nächsten Batch.

## Skalierung {#going-bigger}

- **Convolutional Nets**: Ersetzen Sie `Linear` durch `Conv2d`.
- **Training auf der GPU**: Stellen Sie `GPUDevice.best_available()` für
  `ComputeDevice` bereit und annotieren Sie Kernel mit `@device(gpu)`, um
  Tensor-Operationen über `core.math.gpu` auszuführen. Siehe
  [simd.gpu](/de/docs/stdlib/simd#gpu-simd-gpu).
- **Explizite Tape-Steuerung**: Verwenden Sie `TensorTape` aus `core.math.autodiff`
  für mehrstufige Gradientenakkumulation (`accumulated_backward`) und
  benutzerdefinierte VJP-Regeln (`register_vjp`).
- **Speichern / Laden**: Implementieren Sie `Serializable` (`state_dict` /
  `load_state_dict`) aus `core.math.nn`, um Modellgewichte zu exportieren und
  wiederherzustellen.

## Was Sie gelernt haben {#what-you-learned}

- **Dynamische Tensoren und explizite Formen** über `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` und `DynTensor<USize>.from_indices`.
- **Die Protokolle `Module<In, Out>` und `Parameterized`** aus `core.math.nn`.
- **`vjp`, `cross_entropy` und `clip_grad_norm`** für die
  Trainingsschleife (sowie `value_and_grad` für `Copy`- / Skalarfunktionen).
- **Der `AdamW`-Optimierer** mit konfigurierbaren Betas und entkoppeltem Weight
  Decay.
- **Native SIMD-Vektorisierung** über `[profile.release] opt_level = 3` und
  `[llvm] target_cpu = "native"` in `verum.toml`.

## Siehe auch {#see-also}

- **[math → autodiff](/de/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/de/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/de/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/de/docs/stdlib/simd)** — die SIMD-Pfade hinter den Tensor-Operationen.
