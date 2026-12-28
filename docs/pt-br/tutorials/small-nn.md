---
sidebar_position: 7
title: Treine uma pequena rede neural
description: Classificador MNIST com math.nn, autodiff e tensores dinâmicos.
locale: "pt-br"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/pt-br/docs/tutorials/small-nn"
---

# Treine uma pequena rede neural {#train-a-small-neural-net}

**Tempo: 45 minutos. Pré-requisitos: [Olá, Mundo](/pt-br/docs/getting-started/hello-world),
[visão geral da stdlib math](/pt-br/docs/stdlib/math).**

Vamos construir um classificador MNIST — um MLP de duas camadas com softmax — e
treiná-lo com AdamW. O módulo `core.math.nn` do Verum fornece as camadas e o
otimizador, `core.math.autodiff` calcula os gradientes e
`core.math.tensor` cuida das operações em lote com tensores.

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

[language]
profile = "application"

[dependencies]
# Tudo o que precisamos já vem com a stdlib.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # habilita vetorização AVX2 / NEON para tensores

[runtime]
async_scheduler = "work_stealing"
```

## 2. Carregue o conjunto de dados {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// Carrega imagens MNIST no formato IDX (formato clássico de Yann LeCun).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Magic + cabeçalho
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
    // Achata para [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// Carrega os rótulos de classe MNIST no formato IDX (0..9).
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

## 3. Defina o modelo {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = com viés (bias)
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

:::note{title="De onde vem a aleatoriedade"}
`Linear.new(in_features, out_features, use_bias)` obtém seus pesos iniciais
do **contexto `Random`** e aloca em **`ComputeDevice`** — motivo pelo qual
`MNISTNet.new` declara `using [Random, ComputeDevice]` e não recebe nenhum
argumento de RNG. Forneça uma implementação de `Random` com semente uma única
vez no ponto de entrada e todo o modelo será reprodutível.

`Linear.new` usa inicialização **Kaiming uniforme** escalonada por
`in_features`. Como os campos `weight` e `bias` de `Linear` são
privados para `core.math.nn`, a reinicialização de uma camada com
escalonamento Xavier passa por `layer.params_mut()` (por exemplo,
chamando `params[0].xavier_uniform(fan_in, fan_out)` no `Parameter`
de peso retornado).
:::

## 4. Passo de treinamento {#4-training-step}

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

    // `Linear.weight`/`bias` e `Parameter.data` são privados para `core.math`;
    // `Module.parameters()` expõe visões somente leitura de tensor na ordem `[w1, b1, w2, b2]`.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` exige apenas `In: Differentiable` (ao contrário de `value_and_grad`, que
    // exige adicionalmente `In: Copy`, adequado para entradas escalares em vez de
    // `DynTensor<Float>` alocado no heap).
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

    // Registra os gradientes em cada Parameter via `params_mut()`, aplica clipping pela norma global e avança um passo.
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

## 5. Laço principal {#5-main-loop}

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

/// Provedor determinístico do contexto `Random` respaldado por `Rng`.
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
    // `AdamW.new(lr, weight_decay)` usa por padrão beta1 = 0.9, beta2 = 0.999
    // (configuráveis com `.with_betas(...)` e `.with_eps(...)`); `step`
    // recebe `&mut List<&mut Parameter>`.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Embaralha os índices de treinamento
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

## 6. Testes {#6-tests}

`verum test` descobre funções de nível superior `@test` e `@property` em
arquivos sob `tests/`. Coloque os testes do modelo em `tests/mnist_test.vr`:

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

## 7. Execute {#7-run}

### Execução rápida sem download (dados sintéticos) {#zero-download-smoke-run}

Para exercitar o modelo, a perda, a fita de autodiff e o laço de atualização do AdamW antes
de baixar o arquivo MNIST, verifique os dois testes unitários sintéticos em
`tests/mnist_test.vr` diretamente:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Você também pode substituir por um `Dataset` sintético (`DynTensor<Float>.randn(&[64, 784])`
e rótulos aleatórios em `0..10`) dentro de `src/main.vr` para fazer benchmark de vazão
de ponta a ponta sem acesso à rede.

### Execução completa de treinamento no MNIST {#full-mnist-training-run}

Baixe o MNIST primeiro (clássico):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Execute os testes e treine:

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

(Saída e tempos ilustrativos em uma CPU de estação de trabalho com vetorização NEON/AVX2.)

## Como funciona a conexão com autodiff {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` aceita uma função diferenciável `f: fn(In) -> Out` e uma entrada
   `x: In` (`In: Differentiable`, sem exigir `Copy`, enquanto
   `value_and_grad` exige `In: Differentiable + Copy` e é destinado a
   escalares ou registros copiáveis).
2. Avaliar `vjp(f, x)` registra uma fita em **modo reverso** para a
   computação primal e retorna um `VJPResult` expondo `.primal()` e
   `.pullback(1.0)`.
3. O gradiente de cada parâmetro é acumulado em seu registro `Parameter`
   por meio de `Parameter.accumulate_grad`.
4. `clip_grad_norm(&mut params, 5.0)` limita a norma L2 global entre
   `model.params_mut()`, `AdamW.step(&mut params)` aplica decaimento de peso
   desacoplado e atualizações de momento no local, e
   `AdamW.zero_grad(&mut params)` limpa os gradientes para o próximo lote.

## Escalando {#going-bigger}

- **Redes convolucionais**: substitua `Linear` por `Conv2d`.
- **Treinamento em GPU**: forneça `GPUDevice.best_available()` para
  `ComputeDevice` e anote os kernels com `@device(gpu)` para rotear
  operações de tensor por `core.math.gpu`. Consulte
  [simd.gpu](/pt-br/docs/stdlib/simd#gpu-simd-gpu).
- **Controle explícito da fita**: use `TensorTape` de `core.math.autodiff`
  para acúmulo de gradientes em múltiplos passos (`accumulated_backward`) e
  regras VJP personalizadas (`register_vjp`).
- **Salvar / carregar**: implemente `Serializable` (`state_dict` /
  `load_state_dict`) de `core.math.nn` para exportar e restaurar os pesos
  do modelo.

## O que você aprendeu {#what-you-learned}

- **Tensores dinâmicos e formas explícitas** via `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` e `DynTensor<USize>.from_indices`.
- **Protocolos `Module<In, Out>` e `Parameterized`** de `core.math.nn`.
- **`vjp`, `cross_entropy` e `clip_grad_norm`** para o
  laço de treinamento (e `value_and_grad` para funções escalares / `Copy`).
- **Otimizador `AdamW`** com betas configuráveis e decaimento de peso
  desacoplado.
- **Vetorização SIMD nativa** via `[profile.release] opt_level = 3` e
  `[llvm] target_cpu = "native"` em `verum.toml`.

## Veja também {#see-also}

- **[math → autodiff](/pt-br/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/pt-br/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/pt-br/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/pt-br/docs/stdlib/simd)** — os caminhos SIMD que impulsionam as operações de tensor.
