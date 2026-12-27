---
sidebar_position: 7
title: Entrena una pequeña red neuronal
description: Clasificador MNIST con math.nn, autodiff y tensores dinámicos.
locale: "es"
canonicalId: "tutorials/small-nn"
canonicalSha256: "c6a045a055647025"
slug: "/es/docs/tutorials/small-nn"
---

# Entrena una pequeña red neuronal {#train-a-small-neural-net}

**Tiempo: 45 minutos. Prerrequisitos: [Hola, mundo](/es/docs/getting-started/hello-world),
[resumen de la biblioteca estándar matemática](/es/docs/stdlib/math).**

Construiremos un clasificador MNIST —un MLP de dos capas con softmax— y
lo entrenaremos con AdamW. `core.math.nn` de Verum proporciona las capas y
el optimizador, `core.math.autodiff` calcula los gradientes y
`core.math.tensor` maneja las operaciones tensoriales por lotes.

## 1. Estructura inicial {#1-scaffold}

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
# Todo lo que necesitamos viene incluido en la biblioteca estándar.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # habilita la vectorización AVX2 / NEON para tensores

[runtime]
async_scheduler = "work_stealing"
```

## 2. Carga del conjunto de datos {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// Carga imágenes MNIST en formato IDX (formato clásico de Yann LeCun).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Número mágico + cabecera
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
    // Aplanar a [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// Carga etiquetas de clase MNIST en formato IDX (0..9).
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

## 3. Definición del modelo {#3-define-the-model}

`src/model.vr`:

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.nn.{Linear, Module, Parameter, Parameterized, relu};
mount core.math.tensor.DynTensor;

public type MNISTNet is {
    fc1: Linear,
    fc2: Linear,
};

implement MNISTNet {
    public fn new() -> MNISTNet using [Random, ComputeDevice] {
        MNISTNet {
            fc1: Linear.new(784, 128, true),   // true = con sesgo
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
        ps.extend(self.fc2.parameters());
        ps
    }

    fn parameters_mut(&mut self) -> List<&mut DynTensor<Float>> {
        let mut ps = self.fc1.parameters_mut();
        ps.extend(self.fc2.parameters_mut());
        ps
    }
}

implement Parameterized for MNISTNet {
    fn params(&self) -> List<&Parameter> {
        let mut ps = self.fc1.params();
        ps.extend(self.fc2.params());
        ps
    }

    fn params_mut(&mut self) -> List<&mut Parameter> {
        let mut ps = self.fc1.params_mut();
        ps.extend(self.fc2.params_mut());
        ps
    }
}
```

:::note{title="De dónde proviene la aleatoriedad"}
`Linear.new(in_features, out_features, use_bias)` obtiene sus pesos
iniciales del **contexto `Random`** y los asigna en **`ComputeDevice`**,
razón por la cual `MNISTNet.new` declara `using [Random, ComputeDevice]` y
no recibe ningún argumento de generador aleatorio. Proporciona una
implementación de `Random` con semilla una sola vez en el punto de entrada
y todo el modelo será reproducible.

`Linear.new` utiliza inicialización **uniforme de Kaiming** escalada por
`in_features`. Cuando una capa necesite escalado de Xavier en su lugar,
llama a `Parameter.xavier_uniform(&mut self, fan_in, fan_out)` sobre
`layer.weight`.
:::

## 4. Paso de entrenamiento {#4-training-step}

`src/train.vr`:

```verum
mount core.math.autodiff.value_and_grad;
mount core.math.nn.{
    AdamW, Module, Optimizer, Parameter, Parameterized,
    clip_grad_norm, relu,
};
mount core.math.tensor.{
    DynTensor, add, cross_entropy, matmul, one_hot,
    top_k_accuracy, transpose,
};
mount .self.model.MNISTNet;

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

    let w1 = model.fc1.weight.data.clone();
    let b1 = model.fc1.bias.as_ref().unwrap().data.clone();
    let w2 = model.fc2.weight.data.clone();
    let b2 = model.fc2.bias.as_ref().unwrap().data.clone();

    // `value_and_grad` transforma una función con valor escalar `fn(In) -> Float`
    // en `fn(In) -> (Float, In.Cotangent)`.
    let (loss, d_w1) = value_and_grad(|w: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
        cross_entropy(&logits, &targets, -1)
    })(w1.clone());

    let (_, d_b1) = value_and_grad(|b: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b, &w2, &b2);
        cross_entropy(&logits, &targets, -1)
    })(b1.clone());

    let (_, d_w2) = value_and_grad(|w: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b1, &w, &b2);
        cross_entropy(&logits, &targets, -1)
    })(w2.clone());

    let (_, d_b2) = value_and_grad(|b: DynTensor<Float>| {
        let logits = forward_with_weights(images, &w1, &b1, &w2, &b);
        cross_entropy(&logits, &targets, -1)
    })(b2.clone());

    // Registra los gradientes en cada Parameter, recorta la norma global y avanza.
    model.fc1.weight.accumulate_grad(&d_w1);
    model.fc1.bias.as_mut().unwrap().accumulate_grad(&d_b1);
    model.fc2.weight.accumulate_grad(&d_w2);
    model.fc2.bias.as_mut().unwrap().accumulate_grad(&d_b2);

    let mut params: List<&mut Parameter> = model.params_mut();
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

## 5. Bucle principal {#5-main-loop}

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
mount .self.data.{load_images, load_labels};
mount .self.model.MNISTNet;
mount .self.train.{accuracy, train_step};

const BATCH_SIZE: USize = 64;
const EPOCHS: Int = 10;
const LR: Float = 0.001;
const DATA_DIR: &Text = &"./data";

/// Proveedor determinista del contexto `Random` respaldado por `Rng`.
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
    // `AdamW.new(lr, weight_decay)` usa por defecto beta1 = 0.9, beta2 = 0.999
    // (configurable con `.with_betas(...)` y `.with_eps(...)`); `step`
    // recibe `&mut List<&mut Parameter>`.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Barajar los índices de entrenamiento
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

## 6. Pruebas {#6-tests}

`verum test` descubre funciones `@test` y `@property` de nivel superior en
archivos bajo `tests/`. Coloca las pruebas del modelo en `tests/mnist_test.vr`:

```verum
mount core.context.random.Random;
mount core.math.autodiff.value_and_grad;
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
        let b2 = m.fc2.bias.as_ref().unwrap().data.clone();
        let (loss, grad_w2) = value_and_grad(|w2: DynTensor<Float>| {
            let logits = add(&matmul(&h, &transpose(&w2)), &b2);
            cross_entropy(&logits, &targets, -1)
        })(m.fc2.weight.data.clone());

        assert(loss.is_finite());
        assert_eq(grad_w2.dim(0), 10);
        assert_eq(grad_w2.dim(1), 128);
        assert(sum(&grad_w2).is_finite());
    }
}
```

## 7. Ejecución {#7-run}

### Prueba de humo sin descargas (datos sintéticos) {#zero-download-smoke-run}

Para ejercitar el modelo, la pérdida, la cinta de autodiff y el bucle de actualización de AdamW antes
de descargar el archivo de MNIST, verifica directamente las dos pruebas unitarias sintéticas en
`tests/mnist_test.vr`:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

También puedes sustituir un `Dataset` sintético (`DynTensor<Float>.randn(&[64, 784])`
y etiquetas aleatorias en `0..10`) dentro de `src/main.vr` para medir el rendimiento
de extremo a extremo sin acceso a la red.

### Ejecución completa de entrenamiento MNIST {#full-mnist-training-run}

Descarga MNIST primero (clásico):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Ejecuta las pruebas y entrena:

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

(Salida y tiempos ilustrativos en una CPU de estación de trabajo con vectorización NEON/AVX2.)

## Cómo funciona la fontanería de autodiff {#how-the-autodiff-plumbing-works}

```verum
let evaluate = value_and_grad(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
});
let (loss, grad_w) = evaluate(w1.clone());
```

1. `value_and_grad` acepta una función escalar `f: fn(In) -> Float`
   y devuelve una función diferenciada `fn(In) -> (Float, In.Cotangent)`.
2. Evaluar esa función registra una cinta en **modo inverso** para el
   cómputo primal e inicializa la pasada hacia atrás con `1.0`.
3. El gradiente de cada parámetro se acumula en su registro `Parameter`
   mediante `Parameter.accumulate_grad`.
4. `clip_grad_norm(&mut params, 5.0)` recorta la norma L2 global en
   `model.params_mut()`, `AdamW.step(&mut params)` aplica decaimiento de
   pesos desacoplado y actualizaciones de momentos in situ, y
   `AdamW.zero_grad(&mut params)` limpia los gradientes para el siguiente lote.

## Escalar más {#going-bigger}

- **Redes convolucionales**: sustituye `Linear` por `Conv2d`.
- **Entrenamiento en GPU**: proporciona `GPUDevice.best_available()` para
  `ComputeDevice` y anota los kernels con `@device(gpu)` para enrutar las
  operaciones tensoriales mediante `core.math.gpu`. Consulta
  [simd.gpu](/es/docs/stdlib/simd#gpu-simd-gpu).
- **Control explícito de cinta**: usa `TensorTape` de `core.math.autodiff`
  para acumulación de gradientes en múltiples pasos (`accumulated_backward`)
  y reglas VJP personalizadas (`register_vjp`).
- **Guardar / cargar**: implementa `Serializable` (`state_dict` /
  `load_state_dict`) de `core.math.nn` para exportar y restaurar los pesos
  del modelo.

## Lo que aprendiste {#what-you-learned}

- **Tensores dinámicos y formas explícitas** mediante `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` y `DynTensor<USize>.from_indices`.
- **Protocolos `Module<In, Out>` y `Parameterized`** de `core.math.nn`.
- **`value_and_grad`, `cross_entropy` y `clip_grad_norm`** para el
  bucle de entrenamiento.
- **Optimizador `AdamW`** con betas configurables y decaimiento de pesos
  desacoplado.
- **Vectorización SIMD nativa** mediante `[profile.release] opt_level = 3` y
  `[llvm] target_cpu = "native"` en `verum.toml`.

## Véase también {#see-also}

- **[math → autodiff](/es/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/es/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/es/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/es/docs/stdlib/simd)** — las rutas SIMD que impulsan las operaciones tensoriales.
