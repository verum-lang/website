---
sidebar_position: 7
title: "작은 신경망 학습하기"
description: "math.nn, 자동 미분(autodiff), 동적 텐서를 활용한 MNIST 분류기입니다."
locale: "ko"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/ko/docs/tutorials/small-nn"
---

# 작은 신경망 학습하기 {#train-a-small-neural-net}

**소요 시간: 45분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world),
[math 표준 라이브러리 개요](/ko/docs/stdlib/math).**

소프트맥스(softmax)를 포함한 2층 MLP인 MNIST 분류기를 구현하고 AdamW로
학습시켜 보겠습니다. Verum의 `core.math.nn`이 레이어와 옵티마이저를 제공하고,
`core.math.autodiff`가 기울기(gradient)를 계산하며, `core.math.tensor`가
배치 텐서 연산을 처리합니다.

## 1. 스캐폴드 생성 {#1-scaffold}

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
# 필요한 모든 기능은 표준 라이브러리에 포함되어 있습니다.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # 텐서 연산을 위한 AVX2 / NEON 벡터화 활성화

[runtime]
async_scheduler = "work_stealing"
```

## 2. 데이터셋 로드 {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// IDX 형식의 MNIST 이미지 로드 (전통적인 Yann LeCun 형식).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // 매직 넘버 + 헤더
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
    // [n, 784] 형태로 평탄화
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// IDX 형식의 MNIST 클래스 레이블 로드 (0..9).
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

## 3. 모델 정의 {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = 편향(bias) 포함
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

:::note{title="무작위성의 출처"}
`Linear.new(in_features, out_features, use_bias)`는 **`Random` 컨텍스트**에서
초기 가중치를 추출하고 **`ComputeDevice`**에 할당합니다. 이 때문에 `MNISTNet.new`는
`using [Random, ComputeDevice]`를 선언하고 별도의 RNG 인자를 받지 않습니다.
진입점에서 시드가 고정된 `Random` 구현을 한 번 제공하면 모델 전체가 재현
가능해집니다.

`Linear.new`는 `in_features`로 스케일링된 **Kaiming 균등(Kaiming uniform)**
초기화를 사용합니다. `Linear`의 `weight` 및 `bias` 필드는
`core.math.nn` 내부 전용(private)이므로, Xavier 스케일링으로 레이어를
재초기화할 때는 `layer.params_mut()`를 통해 수행합니다(예: 반환된
가중치 `Parameter`에 대해 `params[0].xavier_uniform(fan_in, fan_out)` 호출).
:::

## 4. 학습 단계 {#4-training-step}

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

    // `Linear.weight`/`bias`와 `Parameter.data`는 `core.math` 내부 전용입니다.
    // `Module.parameters()`는 `[w1, b1, w2, b2]` 순서로 읽기 전용 텐서 뷰를 노출합니다.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp`는 `In: Differentiable`만 요구합니다(반면 `value_and_grad`는
    // `In: Copy`를 추가로 요구하므로 힙 기반 `DynTensor<Float>`보다는 스칼라 입력에 적합합니다).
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

    // `params_mut()`를 통해 각 Parameter에 기울기를 누적하고, 전역 노름을 클리핑한 뒤, 스텝을 실행합니다.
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

## 5. 메인 루프 {#5-main-loop}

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

/// `Rng`로 뒷받침되는 결정론적 `Random` 컨텍스트 제공자.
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
    // `AdamW.new(lr, weight_decay)`는 기본값이 beta1 = 0.9, beta2 = 0.999이며
    // (`.with_betas(...)` 및 `.with_eps(...)`로 설정 가능), `step`은
    // `&mut List<&mut Parameter>`를 받습니다.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 학습 인덱스 셔플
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

## 6. 테스트 {#6-tests}

`verum test`는 `tests/` 아래의 파일에서 최상위 `@test` 및 `@property` 함수를 탐색합니다.
모델 테스트를 `tests/mnist_test.vr`에 작성합니다:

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

## 7. 실행 {#7-run}

### 다운로드 없는 스모크 실행 (합성 데이터) {#zero-download-smoke-run}

MNIST 아카이브를 다운로드하기 전에 모델, 손실 함수, 자동 미분 테이프, AdamW 업데이트 루프를
미리 점검하려면 `tests/mnist_test.vr`에 있는 두 개의 합성 단위 테스트를 바로 검증해 보십시오:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

네트워크 접근 없이 종단 간 처리량을 벤치마크하려면 `src/main.vr` 내부에서 합성 `Dataset`
(`DynTensor<Float>.randn(&[64, 784])` 및 `0..10` 범위의 무작위 레이블)으로 대체할 수도 있습니다.

### 전체 MNIST 학습 실행 {#full-mnist-training-run}

먼저 MNIST 데이터를 다운로드합니다(전통적인 방식):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

테스트를 실행하고 학습을 시작합니다:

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

(NEON/AVX2 벡터화가 활성화된 워크스테이션 CPU에서의 예시 출력 및 실행 시간입니다.)

## 자동 미분(autodiff) 연결 동작 원리 {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp`는 미분 가능한 함수 `f: fn(In) -> Out`과 입력 `x: In`을 받습니다
   (`In: Differentiable`이며 `Copy`는 요구하지 않는 반면, `value_and_grad`는
   `In: Differentiable + Copy`를 요구하므로 스칼라나 복사 가능한 레코드용입니다).
2. `vjp(f, x)`를 평가하면 원시(primal) 계산을 위한 **역방향 모드(reverse-mode)**
   테이프를 기록하고 `.primal()`과 `.pullback(1.0)`을 노출하는 `VJPResult`를
   반환합니다.
3. 각 매개변수의 기울기는 `Parameter.accumulate_grad`를 통해 해당 `Parameter` 레코드에
   누적됩니다.
4. `clip_grad_norm(&mut params, 5.0)`은 `model.params_mut()` 전반의 전역 L2 노름을
   클리핑하고, `AdamW.step(&mut params)`는 제자리(in place)에서 분리된 가중치 감쇠
   (decoupled weight decay)와 모멘트 업데이트를 적용하며,
   `AdamW.zero_grad(&mut params)`는 다음 배치를 위해 기울기를 초기화합니다.

## 확장하기 {#going-bigger}

- **합성곱 신경망(Conv nets)**: `Linear`를 `Conv2d`로 교체합니다.
- **GPU에서 학습하기**: `ComputeDevice`에 `GPUDevice.best_available()`을 제공하고
  커널에 `@device(gpu)` 애너테이션을 붙여 `core.math.gpu`를 통해 텐서 연산을
  라우팅합니다. [simd.gpu](/ko/docs/stdlib/simd#gpu-simd-gpu)를 참고하십시오.
- **명시적 테이프 제어**: 다단계 기울기 누적(`accumulated_backward`)과 사용자 정의
  VJP 규칙(`register_vjp`)에는 `core.math.autodiff`의 `TensorTape`를 사용하십시오.
- **저장 / 로드**: 모델 가중치를 내보내고 복원하려면 `core.math.nn`의
  `Serializable`(`state_dict` / `load_state_dict`)를 구현하십시오.

## 배운 내용 {#what-you-learned}

- `DynTensor.zeros(&[n, 784])`, `DynTensor.from_slice`, `DynTensor<USize>.from_indices`를 통한
  **동적 텐서와 명시적 형상(shape)**.
- `core.math.nn`의 **`Module<In, Out>` 및 `Parameterized` 프로토콜**.
- 학습 루프를 위한 **`vjp`, `cross_entropy`, `clip_grad_norm`**
  (그리고 `Copy` / 스칼라 함수용 `value_and_grad`).
- 설정 가능한 베타 값과 분리된 가중치 감쇠를 지원하는 **`AdamW` 옵티마이저**.
- `verum.toml`의 `[profile.release] opt_level = 3` 및 `[llvm] target_cpu = "native"`를 통한
  **네이티브 SIMD 벡터화**.

## 함께 보기 {#see-also}

- **[math → autodiff](/ko/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/ko/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/ko/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/ko/docs/stdlib/simd)** — 텐서 연산을 구동하는 SIMD 경로.
