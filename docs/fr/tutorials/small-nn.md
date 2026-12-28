---
sidebar_position: 7
title: "Entraîner un petit réseau de neurones"
description: "Classifieur MNIST avec math.nn, autodiff et tenseurs dynamiques."
locale: "fr"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/fr/docs/tutorials/small-nn"
---

# Entraîner un petit réseau de neurones {#train-a-small-neural-net}

**Durée : 45 minutes. Prérequis : [Hello, World](/fr/docs/getting-started/hello-world),
[aperçu de la stdlib math](/fr/docs/stdlib/math).**

Nous allons construire un classifieur MNIST — un MLP à deux couches avec softmax — et
l'entraîner avec AdamW. `core.math.nn` de Verum fournit les couches et
l'optimiseur, `core.math.autodiff` calcule les gradients et
`core.math.tensor` gère les opérations tensorielles par lots.

## 1. Squelette du projet {#1-scaffold}

```bash
$ verum new mnist
$ cd mnist
```

`verum.toml` :

```toml
[cog]
name    = "mnist"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
# Tout ce dont nous avons besoin est fourni par la stdlib.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # active la vectorisation AVX2 / NEON pour les tenseurs

[runtime]
async_scheduler = "work_stealing"
```

## 2. Charger le jeu de données {#2-load-the-dataset}

`src/data.vr` :

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// Charge les images MNIST au format IDX (format classique de Yann LeCun).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Nombre magique + en-tête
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
    // Aplatit en [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// Charge les étiquettes de classes MNIST au format IDX (0..9).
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

## 3. Définir le modèle {#3-define-the-model}

`src/model.vr` :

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
            fc1: Linear.new(784, 128, true),   // true = avec biais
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

:::note{title="D'où vient l'aléatoire"}
`Linear.new(in_features, out_features, use_bias)` tire ses poids initiaux du
**contexte `Random`** et alloue sur **`ComputeDevice`** — c'est pourquoi
`MNISTNet.new` déclare `using [Random, ComputeDevice]` et ne prend aucun
argument RNG. Fournissez une implémentation `Random` initialisée par graine une
seule fois au point d'entrée et tout le modèle devient reproductible.

`Linear.new` utilise l'initialisation **Kaiming uniforme** mise à l'échelle par
`in_features`. Comme les champs `weight` et `bias` de `Linear` sont privés
dans `core.math.nn`, la réinitialisation d'une couche avec une mise à l'échelle
Xavier passe par `layer.params_mut()` (par exemple en appelant
`params[0].xavier_uniform(fan_in, fan_out)` sur le `Parameter` de poids
renvoyé).
:::

## 4. Étape d'entraînement {#4-training-step}

`src/train.vr` :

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

    // `Linear.weight`/`bias` et `Parameter.data` sont privés dans `core.math` ;
    // `Module.parameters()` expose des vues tensorielles en lecture seule dans l'ordre `[w1, b1, w2, b2]`.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` requiert uniquement `In: Differentiable` (contrairement à `value_and_grad`,
    // qui requiert en plus `In: Copy`, adapté aux entrées scalaires plutôt qu'aux
    // `DynTensor<Float>` alloués sur le tas).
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

    // Enregistre les gradients sur chaque Parameter via `params_mut()`, écrête la norme globale, puis avance d'un pas.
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

## 5. Boucle principale {#5-main-loop}

`src/main.vr` :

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

/// Fournisseur déterministe du contexte `Random` adossé à `Rng`.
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
    // `AdamW.new(lr, weight_decay)` utilise par défaut beta1 = 0.9, beta2 = 0.999
    // (configurables avec `.with_betas(...)` et `.with_eps(...)`) ; `step`
    // prend `&mut List<&mut Parameter>`.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Mélange des indices d'entraînement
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

`verum test` découvre les fonctions `@test` et `@property` de premier niveau
dans les fichiers sous `tests/`. Placez les tests du modèle dans `tests/mnist_test.vr` :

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

## 7. Exécution {#7-run}

### Exécution de validation sans téléchargement (données synthétiques) {#zero-download-smoke-run}

Pour exercer le modèle, la perte, la bande d'autodiff et la boucle de mise à jour
AdamW avant de télécharger l'archive MNIST, vérifiez directement les deux tests
unitaires synthétiques dans `tests/mnist_test.vr` :

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Vous pouvez également substituer un `Dataset` synthétique (`DynTensor<Float>.randn(&[64, 784])`
et des étiquettes aléatoires dans `0..10`) dans `src/main.vr` pour mesurer le débit
de bout en bout sans accès réseau.

### Exécution complète de l'entraînement MNIST {#full-mnist-training-run}

Téléchargez d'abord MNIST (classique) :

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Exécutez les tests et lancez l'entraînement :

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

(Sortie et temps illustratifs sur un processeur de station de travail doté d'une vectorisation NEON/AVX2.)

## Fonctionnement de la plomberie autodiff {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` accepte une fonction différentiable `f: fn(In) -> Out` et une entrée
   `x: In` (`In: Differentiable`, sans exiger `Copy`, tandis que
   `value_and_grad` exige `In: Differentiable + Copy` et est destiné aux
   scalaires ou aux enregistrements copiables).
2. L'évaluation de `vjp(f, x)` enregistre un ruban en **mode inverse** pour
   le calcul primal et renvoie un `VJPResult` exposant `.primal()` et
   `.pullback(1.0)`.
3. Le gradient de chaque paramètre est accumulé dans son enregistrement
   `Parameter` via `Parameter.accumulate_grad`.
4. `clip_grad_norm(&mut params, 5.0)` écrête la norme L2 globale sur
   `model.params_mut()`, `AdamW.step(&mut params)` applique la décroissance
   découplée des poids et les mises à jour de moments sur place, et
   `AdamW.zero_grad(&mut params)` remet les gradients à zéro pour le lot suivant.

## Aller plus loin {#going-bigger}

- **Réseaux convolutifs** : remplacez `Linear` par `Conv2d`.
- **Entraînement sur GPU** : fournissez `GPUDevice.best_available()` pour
  `ComputeDevice` et annotez les noyaux avec `@device(gpu)` afin d'acheminer
  les opérations tensorielles via `core.math.gpu`. Voir
  [simd.gpu](/fr/docs/stdlib/simd#gpu-simd-gpu).
- **Contrôle explicite du ruban** : utilisez `TensorTape` depuis `core.math.autodiff`
  pour l'accumulation de gradients sur plusieurs pas (`accumulated_backward`) et
  les règles VJP personnalisées (`register_vjp`).
- **Sauvegarde / chargement** : implémentez `Serializable` (`state_dict` /
  `load_state_dict`) depuis `core.math.nn` pour exporter et restaurer les poids
  du modèle.

## Ce que vous avez appris {#what-you-learned}

- **Tenseurs dynamiques et formes explicites** via `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` et `DynTensor<USize>.from_indices`.
- **Protocoles `Module<In, Out>` et `Parameterized`** de `core.math.nn`.
- **`vjp`, `cross_entropy` et `clip_grad_norm`** pour la
  boucle d'entraînement (et `value_and_grad` pour les fonctions `Copy` / scalaires).
- **Optimiseur `AdamW`** avec bêtas configurables et décroissance découplée
  des poids.
- **Vectorisation SIMD native** via `[profile.release] opt_level = 3` et
  `[llvm] target_cpu = "native"` dans `verum.toml`.

## Voir aussi {#see-also}

- **[math → autodiff](/fr/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/fr/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/fr/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/fr/docs/stdlib/simd)** — les chemins SIMD qui alimentent les opérations tensorielles.
