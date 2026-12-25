---
sidebar_position: 7
title: "작은 신경망 학습하기"
description: "`math.nn`, 자동 미분(autodiff), 텐서 리터럴을 활용한 MNIST 분류기입니다."
locale: "ko"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/ko/docs/tutorials/small-nn"
---

# 작은 신경망 학습하기 {#train-a-small-neural-net}

**소요 시간: 45분. 선수 지식: [Hello, World](/ko/docs/getting-started/hello-world),
[math 표준 라이브러리 개요](/ko/docs/stdlib/math).**

소프트맥스(softmax)를 포함한 2층 MLP인 MNIST 분류기를 구현하고 SGD로
학습시켜 보겠습니다. Verum의 `math.nn`이 레이어를 제공하고, `math.autodiff`가
기울기(gradient)를 계산하며, `math.tensor`가 데이터를 다룹니다.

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
edition = "2026"
profile = "application"

[dependencies]
# 필요한 모든 기능은 표준 라이브러리에 포함되어 있습니다.

[build]
optimize = "aggressive"
target-cpu = "native"        # 텐서 연산을 위한 AVX2 / NEON 벡터화 활성화

[runtime]
kind = "full"
```

## 2. 데이터셋 불러오기 {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// IDX 형식의 MNIST 데이터를 불러옵니다(고전적인 Yann LeCun 포맷).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // 매직 넘버 + 헤더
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
    // [n, 784] 형태로 평탄화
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

## 3. 모델 정의하기 {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = 편향(bias) 포함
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

:::note{title="무작위성은 어디에서 오는가"}
`Linear.new(in, out, use_bias)`는 생성자에 직접 `Rng`를 전달받는 대신
**`Random` 컨텍스트**에서 초기 가중치를 가져옵니다. 그래서 `MNISTNet.new`가
인자를 받지 않고 `using [Random, ComputeDevice]`를 선언하는 것입니다.
최상단에서 컨텍스트에 한 번 시드를 제공(`provide Random = Rng.new(42);`)하면
모델 전체가 재현 가능해집니다.

초기화 방식은 `in_features`로 스케일링되는 **Kaiming 균등 초기화**입니다.
이 문서의 이전 버전에서는 `Linear.new_xavier(in, out, rng)`를 호출했으나,
해당 생성자는 존재하지 않습니다. Xavier 초기화는 한 단계 아래 수준인
`Parameter.xavier_uniform(fan_in, fan_out)`로 제공되므로, Xavier를
사용해야 하는 레이어는 `Linear.new`로 생성한 뒤 `layer.weight`를 통해
다시 초기화합니다.
:::

## 4. 학습 단계 {#4-training-step}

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
    // 순전파 + 손실(교차 엔트로피)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // 기울기 클리핑 후 옵티마이저 스텝
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — 자유 함수이며,
                                            // 축 지정 형태는 별도 이름을 가짐
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. 메인 루프 {#5-main-loop}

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
    // AdamW는 학습률과 가중치 감쇠만 인자로 받습니다.
    // beta 값은 0.9 / 0.999로 고정되어 있으며, 파라미터는 생성자가 아니라
    // `step`에 전달됩니다.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // 인덱스 셔플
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

## 6. 테스트 {#6-tests}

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

## 7. 실행하기 {#7-run}

먼저 MNIST 데이터를 내려받습니다(고전 데이터셋):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

학습 실행:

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

(AVX2에 상응하는 NEON 경로가 적용된 M3 Max에서의 측정 시간입니다.)

## 자동 미분 배선 동작 방식 {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. 스칼라 손실을 계산하기 위해 클로저가 한 번 호출됩니다.
2. 그 과정에서 Verum의 자동 미분기가 **역방향(reverse-mode)** 계산
   그래프를 구축합니다(모든 텐서 연산이 자신의 역전파를 기록합니다).
3. `value_and_grad`는 손실 스칼라에서 시작해 모든 파라미터를 거슬러
   올라가는 역전파 패스를 실행합니다.
4. `grads`는 파라미터당 하나씩, 동일한 형상(shape)을 갖는 텐서들의 리스트입니다.

이후 `AdamW.step(&grads)`가 제자리(in-place)에서 AdamW 업데이트를 적용합니다.

## 더 크게 확장하기 {#going-bigger}

- **합성곱 신경망(Conv nets)**: `Linear`를 `Conv2d`로 교체해 보십시오.
  4층 컨브넷으로 MNIST를 학습하면 5에포크 만에 99.3%에 도달합니다.
- **GPU에서 학습하기**: 순전파에 `@device(gpu)`를 추가하면 컴파일러가
  텐서 연산을 `math.gpu`로 라우팅합니다.
  [simd.gpu](/ko/docs/stdlib/simd#gpu-simd-gpu)를 참고하십시오.
- **혼합 정밀도(Mixed precision)**: 활성화 값에는 `Float16`을 사용하고,
  AdamW는 `Float32` 마스터 가중치를 유지합니다.
- **저장 / 불러오기**: `@derive(Serialize)`를 통해 `Parameter` 텐서를
  직렬화할 수 있습니다.

## 배운 내용 {#what-you-learned}

- `shape![N, 784]`를 통한 **텐서 리터럴과 정적 형상**.
- `math.nn`의 **Module + Parameter 프로토콜**.
- 학습 루프를 위한 **`value_and_grad`와 `clip_grad_norm`**.
- 가중치 감쇠가 적용된 **AdamW 옵티마이저**.
- `target-cpu = "native"`에서의 자동 벡터화를 통한 **효율적인 배치 순전파/역전파**.

## 함께 보기 {#see-also}

- **[math → autodiff](/ko/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/ko/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/ko/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/ko/docs/stdlib/simd)** — 텐서 연산을 뒷받침하는 SIMD 경로입니다.
