---
sidebar_position: 7
title: Entraîner un petit réseau de neurones
description: Classifieur MNIST avec math.nn, autodiff et littéraux de tenseurs.
locale: "fr"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/fr/docs/tutorials/small-nn"
---

# Entraîner un petit réseau de neurones {#train-a-small-neural-net}

**Durée : 45 minutes. Prérequis : [Hello, World](/fr/docs/getting-started/hello-world),
[aperçu de math stdlib](/fr/docs/stdlib/math).**

Nous allons construire un classifieur MNIST — un MLP à deux couches avec softmax — et
l'entraîner avec SGD. `math.nn` de Verum nous fournit les couches, `math.autodiff`
calcule les gradients et `math.tensor` gère les données.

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
edition = "2026"
profile = "application"

[dependencies]
# Tout ce dont nous avons besoin est fourni par la stdlib.

[build]
optimize = "aggressive"
target-cpu = "native"        # active la vectorisation AVX2 / NEON pour les tenseurs

[runtime]
kind = "full"
```

## 2. Charger le jeu de données {#2-load-the-dataset}

`src/data.vr` :

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Charge les données MNIST au format IDX (format classique de Yann LeCun).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Nombre magique + en-tête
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
    // Aplatit en [n, 784]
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

## 3. Définir le modèle {#3-define-the-model}

`src/model.vr` :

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
            fc1: Linear.new(784, 128, true),   // true = avec biais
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

:::note{title="D'où vient l'aléatoire"}
`Linear.new(in, out, use_bias)` tire ses poids initiaux du
**contexte `Random`**, et non d'un `Rng` passé en paramètre au
constructeur — c'est pourquoi `MNISTNet.new` déclare
`using [Random, ComputeDevice]` et ne prend aucun argument. Initialisez la graine du contexte
une seule fois au sommet (`provide Random = Rng.new(42);`) et tout le modèle devient
reproductible.

L'initialisation est **Kaiming uniforme**, mise à l'échelle par `in_features`. Une
version antérieure de cette page appelait `Linear.new_xavier(in, out, rng)` ;
aucun constructeur de ce nom n'existe. Xavier est disponible un niveau plus bas sous
`Parameter.xavier_uniform(fan_in, fan_out)`, de sorte qu'une couche devant l'utiliser
se construit avec `Linear.new` puis se réinitialise via
`layer.weight`.
:::

## 4. Étape d'entraînement {#4-training-step}

`src/train.vr` :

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
    // Passe avant + perte (entropie croisée)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Écrêtage, puis pas de l'optimiseur
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — fonction libre, et la
                                            // forme avec axe a son propre nom
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Boucle principale {#5-main-loop}

`src/main.vr` :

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
    // AdamW ne prend que le taux d'apprentissage et la décroissance des poids ; les
    // bêtas sont fixés à 0.9 / 0.999 et les paramètres sont passés à
    // `step`, non au constructeur.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Mélange des indices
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

## 7. Exécution {#7-run}

Téléchargez d'abord MNIST (classique) :

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Entraînez :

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

(Temps mesurés sur un M3 Max avec chemin NEON équivalent à AVX2.)

## Fonctionnement de la plomberie autodiff {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. La fermeture est appelée une fois pour calculer la perte scalaire.
2. L'autodiff de Verum construit en chemin un graphe de calcul en **mode inverse**
   (chaque opération tensorielle enregistre son passe arrière).
3. `value_and_grad` déclenche la passe arrière depuis le scalaire de perte
   à travers chaque paramètre.
4. `grads` est une liste de tenseurs, un par paramètre, aux formes correspondantes.

`AdamW.step(&grads)` applique ensuite les mises à jour AdamW sur place.

## Aller plus loin {#going-bigger}

- **Réseaux convolutifs** : remplacez `Linear` par `Conv2d`. MNIST avec un
  convnet à 4 couches atteint 99,3 % en 5 époques.
- **Entraînement sur GPU** : ajoutez `@device(gpu)` à la passe avant ; le
  compilateur achemine les opérations tensorielles via `math.gpu`. Voir
  [simd.gpu](/fr/docs/stdlib/simd#gpu-simd-gpu).
- **Précision mixte** : utilisez `Float16` pour les activations ; AdamW conserve
  les poids maîtres en `Float32`.
- **Sauvegarde / chargement** : sérialisez les tenseurs `Parameter` via
  `@derive(Serialize)`.

## Ce que vous avez appris {#what-you-learned}

- **Littéraux de tenseurs et formes statiques** via `shape![N, 784]`.
- **Protocoles `Module` + `Parameter`** de `math.nn`.
- **`value_and_grad` et `clip_grad_norm`** pour la boucle d'entraînement.
- **Optimiseur AdamW** avec décroissance des poids.
- **Passes avant/arrière par lots efficaces** via l'auto-vectorisation avec
  `target-cpu = "native"`.

## Voir aussi {#see-also}

- **[math → autodiff](/fr/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/fr/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/fr/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/fr/docs/stdlib/simd)** — les chemins SIMD qui alimentent les opérations tensorielles.
