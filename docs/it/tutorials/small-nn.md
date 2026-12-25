---
sidebar_position: 7
title: Addestrare una piccola rete neurale
description: Classificatore MNIST con math.nn, autodiff e letterali tensoriali.
locale: "it"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/it/docs/tutorials/small-nn"
---

# Addestrare una piccola rete neurale {#train-a-small-neural-net}

**Tempo: 45 minuti. Prerequisiti: [Hello, World](/it/docs/getting-started/hello-world),
[panoramica della stdlib math](/it/docs/stdlib/math).**

Costruiremo un classificatore MNIST — un MLP a due strati con softmax —
e lo addestreremo con SGD. `math.nn` di Verum ci fornisce gli strati,
`math.autodiff` calcola i gradienti e `math.tensor` gestisce i dati.

## 1. Struttura del progetto {#1-scaffold}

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
# Tutto ciò di cui abbiamo bisogno è incluso nella stdlib.

[build]
optimize = "aggressive"
target-cpu = "native"        # abilita la vettorizzazione AVX2 / NEON per i tensori

[runtime]
kind = "full"
```

## 2. Caricare il dataset {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Carica i dati MNIST in formato IDX (formato classico di Yann LeCun).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Magic number + intestazione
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
    // Appiattisce in [n, 784]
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

## 3. Definire il modello {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = con bias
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

:::note{title="Da dove proviene la casualità"}
`Linear.new(in, out, use_bias)` estrae i propri pesi iniziali dal
**contesto `Random`**, non da un `Rng` passato attraverso il
costruttore — ed è per questo che `MNISTNet.new` dichiara
`using [Random, ComputeDevice]` e non accetta argomenti. Imposta il
seed del contesto una volta all'inizio (`provide Random = Rng.new(42);`)
e l'intero modello sarà riproducibile.

L'inizializzazione è **Kaiming uniforme**, scalata in base a `in_features`.
Una versione precedente di questa pagina chiamava
`Linear.new_xavier(in, out, rng)`; tale costruttore non esiste. Xavier è
disponibile un livello più in basso come
`Parameter.xavier_uniform(fan_in, fan_out)`, quindi uno strato che
debba usarla viene costruito con `Linear.new` e poi reinizializzato
tramite `layer.weight`.
:::

## 4. Passo di addestramento {#4-training-step}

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
    // Forward + perdita (cross-entropy)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Clipping, poi passo dell'ottimizzatore
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — funzione libera, e la
                                            // forma con asse ha un nome dedicato
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Ciclo principale {#5-main-loop}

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
    // AdamW accetta solo il learning rate e il weight decay; i valori
    // beta sono fissati a 0.9 / 0.999 e i parametri vengono passati a
    // `step`, non al costruttore.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Mescola gli indici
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

## 6. Test {#6-tests}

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

## 7. Esecuzione {#7-run}

Scarica prima MNIST (classico):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Addestra:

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

(Tempi rilevati su M3 Max con percorso NEON equivalente ad AVX2.)

## Come funziona l'infrastruttura di autodiff {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. La closure viene chiamata una volta per calcolare la perdita scalare.
2. L'autodiff di Verum costruisce lungo il percorso un grafo
   computazionale in **modalità inversa** (reverse-mode): ogni
   operazione tensoriale registra il proprio passo backward.
3. `value_and_grad` avvia la passata backward dallo scalare di perdita
   fino a ogni parametro.
4. `grads` è una lista di tensori, uno per parametro, con forme
   corrispondenti.

`AdamW.step(&grads)` applica quindi gli aggiornamenti AdamW sul posto.

## Andare oltre {#going-bigger}

- **Reti convolutive**: sostituisci `Linear` con `Conv2d`. MNIST con una
  convnet a 4 strati raggiunge il 99.3% in 5 epoche.
- **Addestramento su GPU**: aggiungi `@device(gpu)` al passaggio
  forward; il compilatore instrada le operazioni tensoriali attraverso
  `math.gpu`. Consulta [simd.gpu](/it/docs/stdlib/simd#gpu-simd-gpu).
- **Precisione mista**: usa `Float16` per le attivazioni; AdamW mantiene
  i pesi master in `Float32`.
- **Salvataggio / caricamento**: serializza i tensori `Parameter`
  tramite `@derive(Serialize)`.

## Cosa hai imparato {#what-you-learned}

- **Letterali tensoriali e forme statiche** tramite `shape![N, 784]`.
- **Protocolli Module + Parameter** da `math.nn`.
- **`value_and_grad` e `clip_grad_norm`** per il ciclo di addestramento.
- **Ottimizzatore AdamW** con weight decay.
- **Forward/backward in batch efficienti** tramite autovettorizzazione
  con `target-cpu = "native"`.

## Vedi anche {#see-also}

- **[math → autodiff](/it/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/it/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/it/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/it/docs/stdlib/simd)** — i percorsi SIMD alla base delle
  operazioni tensoriali.
