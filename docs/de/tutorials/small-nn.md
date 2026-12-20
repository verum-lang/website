---
sidebar_position: 7
title: Ein kleines neuronales Netz trainieren
description: "MNIST-Klassifikator mit math.nn, Autodiff und Tensor-Literalen."
locale: "de"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/de/docs/tutorials/small-nn"
---

# Ein kleines neuronales Netz trainieren {#train-a-small-neural-net}

**Zeitaufwand: 45 Minuten. Voraussetzungen: [Hallo Welt](/de/docs/getting-started/hello-world),
[Übersicht der Mathe-Standardbibliothek](/de/docs/stdlib/math).**

Wir bauen einen MNIST-Klassifikator — ein zweischichtiges MLP mit Softmax — und
trainieren es mit SGD. `math.nn` von Verum liefert die Schichten, `math.autodiff`
berechnet die Gradienten und `math.tensor` übernimmt die Daten.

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
edition = "2026"
profile = "application"

[dependencies]
# Alles, was wir brauchen, wird mit der Standardbibliothek geliefert.

[build]
optimize = "aggressive"
target-cpu = "native"        # AVX2- / NEON-Vektorisierung für Tensoren aktivieren

[runtime]
kind = "full"
```

## 2. Den Datensatz laden {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// MNIST-Daten im IDX-Format laden (klassisches Yann-LeCun-Format).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Magic + Header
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
    // Auf [n, 784] abflachen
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

## 3. Das Modell definieren {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = mit Bias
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

:::note{title="Woher die Zufälligkeit stammt"}
`Linear.new(in, out, use_bias)` bezieht seine Anfangsgewichte aus dem
**`Random`-Kontext**, nicht aus einem `Rng`, den Sie durch den
Konstruktor durchreichen — deshalb deklariert `MNISTNet.new`
`using [Random, ComputeDevice]` und nimmt kein Argument entgegen. Initialisieren Sie den
Kontext einmal ganz oben mit einem Seed (`provide Random = Rng.new(42);`), und das gesamte
Modell ist reproduzierbar.

Die Initialisierung ist **Kaiming-Gleichverteilung**, skaliert mit `in_features`. Eine
frühere Version dieser Seite rief `Linear.new_xavier(in, out, rng)` auf;
ein solcher Konstruktor existiert nicht. Xavier steht eine Ebene tiefer als
`Parameter.xavier_uniform(fan_in, fan_out)` zur Verfügung, sodass eine Schicht, die es
verwenden muss, mit `Linear.new` erstellt und anschließend über
`layer.weight` neu initialisiert wird.
:::

## 4. Trainingsschritt {#4-training-step}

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
    // Forward + Verlust (Kreuzentropie)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Clipping, danach Optimiererschritt
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — freie Funktion, und die
                                            // Achsenform hat einen eigenen Namen
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Hauptschleife {#5-main-loop}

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
    // AdamW nimmt nur die Lernrate und den Weight Decay entgegen; die
    // Betas sind fest auf 0.9 / 0.999 gesetzt, und die Parameter werden an
    // `step` übergeben, nicht an den Konstruktor.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Indizes mischen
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

## 6. Tests {#6-tests}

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

## 7. Ausführen {#7-run}

Laden Sie zuerst MNIST herunter (klassisch):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Trainieren:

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

(Laufzeiten auf einem M3 Max mit zum AVX2-Pfad äquivalentem NEON-Pfad.)

## Wie die Autodiff-Mechanik funktioniert {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. Die Closure wird einmal aufgerufen, um den skalaren Verlust zu berechnen.
2. Das Autodiff von Verum baut unterwegs einen **Reverse-Mode**-Berechnungsgraphen auf
   (jede Tensor-Operation zeichnet ihren Rückwärtsschritt auf).
3. `value_and_grad` stößt den Rückwärtsdurchlauf vom Verlustskalar
   durch jeden Parameter hinab an.
4. `grads` ist eine Liste von Tensoren, einer pro Parameter, mit übereinstimmenden Formen.

`AdamW.step(&grads)` wendet anschließend die AdamW-Aktualisierungen direkt in place an.

## Größer skalieren {#going-bigger}

- **Faltungsnetze (Conv Nets)**: ersetzen Sie `Linear` durch `Conv2d`. MNIST erreicht
  mit einem 4-schichtigen ConvNet 99,3 % in 5 Epochen.
- **Training auf der GPU**: fügen Sie `@device(gpu)` zum Forward-Pass hinzu; der
  Compiler leitet Tensor-Operationen über `math.gpu`. Siehe
  [simd.gpu](/de/docs/stdlib/simd#gpu-simd-gpu).
- **Gemischte Präzision**: verwenden Sie `Float16` für Aktivierungen; AdamW führt
  `Float32`-Mastergewichte mit.
- **Speichern / Laden**: serialisieren Sie `Parameter`-Tensoren über
  `@derive(Serialize)`.

## Was Sie gelernt haben {#what-you-learned}

- **Tensor-Literale und statische Formen** über `shape![N, 784]`.
- **`Module`- + `Parameter`-Protokolle** aus `math.nn`.
- **`value_and_grad` und `clip_grad_norm`** für die Trainingsschleife.
- **AdamW-Optimierer** mit Weight Decay.
- **Effizienter gebatchter Forward-/Backward-Pass** durch Auto-Vektorisierung bei
  `target-cpu = "native"`.

## Siehe auch {#see-also}

- **[math → autodiff](/de/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/de/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/de/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/de/docs/stdlib/simd)** — die SIMD-Pfade, die Tensor-Operationen antreiben.
