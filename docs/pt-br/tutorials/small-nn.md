---
sidebar_position: 7
title: Treine uma pequena rede neural
description: Classificador MNIST com math.nn, diferenciação automática e literais de tensor.
locale: "pt-br"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/pt-br/docs/tutorials/small-nn"
---

# Treine uma pequena rede neural {#train-a-small-neural-net}

**Tempo: 45 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[visão geral da stdlib math](/pt-br/docs/stdlib/math).**

Vamos construir um classificador MNIST — um MLP de duas camadas com
softmax — e treiná-lo com SGD. O `math.nn` de Verum nos fornece as camadas,
`math.autodiff` calcula os gradientes e `math.tensor` cuida dos dados.

## 1. Estrutura inicial {#1-scaffold}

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
# Tudo o que precisamos já vem com a stdlib.

[build]
optimize = "aggressive"
target-cpu = "native"        # habilita vetorização AVX2 / NEON para tensores

[runtime]
kind = "full"
```

## 2. Carregue o conjunto de dados {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Carrega dados MNIST no formato IDX (formato clássico de Yann LeCun).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Magic + cabeçalho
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
    // Achata para [n, 784]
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

## 3. Defina o modelo {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = com viés (bias)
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

:::note{title="De onde vem a aleatoriedade"}
`Linear.new(in, out, use_bias)` extrai seus pesos iniciais do **contexto
`Random`**, e não de um `Rng` que você repassa pelo construtor — razão
pela qual `MNISTNet.new` declara `using [Random, ComputeDevice]` e não
recebe argumentos. Inicialize a semente do contexto uma vez no topo
(`provide Random = Rng.new(42);`) e todo o modelo será reprodutível.

A inicialização é **uniforme de Kaiming**, escalada por `in_features`. Uma
versão anterior desta página chamava `Linear.new_xavier(in, out, rng)`; não
existe tal construtor. Xavier está disponível um nível abaixo como
`Parameter.xavier_uniform(fan_in, fan_out)`, portanto uma camada que
precise usá-lo é construída com `Linear.new` e então reinicializada por
meio de `layer.weight`.
:::

## 4. Passo de treinamento {#4-training-step}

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
    // Forward + perda (entropia cruzada)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Recorta e então executa o passo do otimizador
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — função livre, e a
                                            // forma por eixo tem nome próprio
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Laço principal {#5-main-loop}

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
    // AdamW recebe apenas a taxa de aprendizado e o decaimento de pesos; os
    // betas são fixados em 0.9 / 0.999 e os parâmetros são entregues a
    // `step`, não ao construtor.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Embaralha os índices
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

## 6. Testes {#6-tests}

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

## 7. Execute {#7-run}

Baixe o MNIST primeiro (clássico):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Treine:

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

(Tempos em um M3 Max com caminho NEON equivalente a AVX2.)

## Como funciona a infraestrutura de autodiff {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. A closure é chamada uma vez para calcular a perda escalar.
2. O autodiff de Verum constrói um grafo computacional em **modo reverso**
   ao longo do caminho (cada operação de tensor registra seu passo reverso).
3. `value_and_grad` dispara a passagem reversa a partir do escalar de
   perda através de cada parâmetro.
4. `grads` é uma lista de tensores, um por parâmetro, com formatos
   correspondentes.

`AdamW.step(&grads)` aplica então as atualizações do AdamW no local (in place).

## Indo além {#going-bigger}

- **Redes convolucionais**: substitua `Linear` por `Conv2d`. O MNIST com
  uma rede convolucional de 4 camadas alcança 99,3% em 5 épocas.
- **Treinamento em GPU**: adicione `@device(gpu)` à passagem forward; o
  compilador roteia as operações de tensor via `math.gpu`. Veja
  [simd.gpu](/pt-br/docs/stdlib/simd#gpu-simd-gpu).
- **Precisão mista**: use `Float16` para ativações; `AdamW` mantém pesos
  mestres em `Float32`.
- **Salvar / carregar**: serialize tensores `Parameter` via
  `@derive(Serialize)`.

## O que você aprendeu {#what-you-learned}

- **Literais de tensor e formas estáticas** via `shape![N, 784]`.
- **Protocolos Module + Parameter** de `math.nn`.
- **`value_and_grad` e `clip_grad_norm`** para o laço de treinamento.
- **Otimizador AdamW** com decaimento de pesos.
- **Forward/backward em lote eficiente** via autovetorização com
  `target-cpu = "native"`.

## Veja também {#see-also}

- **[math → autodiff](/pt-br/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/pt-br/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/pt-br/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/pt-br/docs/stdlib/simd)** — os caminhos SIMD que impulsionam as operações de tensor.
