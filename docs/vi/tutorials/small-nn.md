---
sidebar_position: 7
title: "Huấn luyện một mạng nơ-ron nhỏ"
description: "Bộ phân loại MNIST với math.nn, autodiff và các tensor động."
locale: "vi"
canonicalId: "tutorials/small-nn"
canonicalSha256: "5a0d0e6cff9c0f05"
slug: "/vi/docs/tutorials/small-nn"
---

# Huấn luyện một mạng nơ-ron nhỏ {#train-a-small-neural-net}

**Thời gian: 45 phút. Điều kiện tiên quyết: [Xin chào thế giới](/vi/docs/getting-started/hello-world),
[Tổng quan thư viện chuẩn toán học](/vi/docs/stdlib/math).**

Chúng ta sẽ xây dựng một bộ phân loại MNIST — một mạng MLP hai lớp kèm softmax
— và huấn luyện nó bằng AdamW. `core.math.nn` của Verum cung cấp các lớp mạng
và bộ tối ưu, `core.math.autodiff` tính đạo hàm, còn `core.math.tensor` xử lý
các phép toán tensor theo lô.

## 1. Dựng khung dự án {#1-scaffold}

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
# Mọi thứ chúng ta cần đều đi kèm sẵn trong stdlib.

[profile.release]
opt_level = 3

[llvm]
target_cpu = "native"        # bật vector hóa AVX2 / NEON cho tensor

[runtime]
async_scheduler = "work_stealing"
```

## 2. Tải tập dữ liệu {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.{fs, Path, IoResult};
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.DynTensor;

public type Dataset is {
    images: DynTensor<Float>,      // [N, 784]
    labels: List<USize>,           // [N]
};

/// Tải ảnh MNIST định dạng IDX (định dạng Yann LeCun kinh điển).
public fn load_images(path: &Path) -> IoResult<DynTensor<Float>>
    using [ComputeDevice]
{
    let bytes = fs.read(path)?;
    // Magic + phần đầu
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
    // Duỗi phẳng thành [n, 784]
    Result.Ok(DynTensor.from_slice(data.as_slice(), &[n, rows * cols]))
}

/// Tải nhãn lớp MNIST định dạng IDX (0..9).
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

## 3. Định nghĩa mô hình {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = có bias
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

:::note{title="Tính ngẫu nhiên đến từ đâu"}
`Linear.new(in_features, out_features, use_bias)` lấy các trọng số khởi tạo
từ **ngữ cảnh `Random`** và cấp phát trên **`ComputeDevice`** — đó là lý do
`MNISTNet.new` khai báo `using [Random, ComputeDevice]` và không nhận đối số
RNG nào. Chỉ cần cung cấp một bộ triển khai `Random` có hạt giống (seeded) một
lần tại điểm vào, toàn bộ mô hình sẽ có tính tái lập.

`Linear.new` sử dụng phép khởi tạo **Kaiming uniform** được chia tỉ lệ theo
`in_features`. Vì các trường `weight` và `bias` của `Linear` là riêng tư
đối với `core.math.nn`, việc khởi tạo lại một lớp với tỉ lệ Xavier sẽ đi qua
`layer.params_mut()` (ví dụ: gọi `params[0].xavier_uniform(fan_in, fan_out)`
trên `Parameter` trọng số được trả về).
:::

## 4. Bước huấn luyện {#4-training-step}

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

    // `Linear.weight`/`bias` và `Parameter.data` là riêng tư đối với `core.math`;
    // `Module.parameters()` cung cấp các góc nhìn tensor chỉ đọc theo thứ tự `[w1, b1, w2, b2]`.
    let tensors = model.parameters();
    let w1 = tensors[0].clone();
    let b1 = tensors[1].clone();
    let w2 = tensors[2].clone();
    let b2 = tensors[3].clone();

    // `vjp` chỉ yêu cầu `In: Differentiable` (khác với `value_and_grad`, vốn
    // yêu cầu thêm `In: Copy`, phù hợp với đầu vào vô hướng hơn là
    // `DynTensor<Float>` được cấp phát trên heap).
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

    // Ghi nhận gradient vào từng Parameter thông qua `params_mut()`, cắt ngưỡng chuẩn toàn cục, rồi cập nhật.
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

## 5. Vòng lặp chính {#5-main-loop}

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

/// Trình cung cấp ngữ cảnh `Random` tất định dựa trên `Rng`.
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
    // `AdamW.new(lr, weight_decay)` mặc định beta1 = 0.9, beta2 = 0.999
    // (cấu hình được bằng `.with_betas(...)` và `.with_eps(...)`); `step`
    // nhận `&mut List<&mut Parameter>`.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_samples = train_images.dim(0);
    let num_batches = num_samples / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Trộn ngẫu nhiên các chỉ mục huấn luyện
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

## 6. Kiểm thử {#6-tests}

`verum test` tự động phát hiện các hàm `@test` và `@property` ở cấp cao nhất
trong các tệp dưới thư mục `tests/`. Đặt các bài kiểm thử mô hình trong
`tests/mnist_test.vr`:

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

## 7. Chạy chương trình {#7-run}

### Chạy thử nhanh không cần tải xuống (dữ liệu tổng hợp) {#zero-download-smoke-run}

Để chạy thử mô hình, hàm mất mát, băng ghi autodiff và vòng lặp cập nhật
AdamW trước khi tải bộ lưu trữ MNIST, hãy xác minh trực tiếp hai bài kiểm
thử đơn vị tổng hợp trong `tests/mnist_test.vr`:

```bash
$ verum test
   test mnist_test::forward_shape                             ... ok
   test mnist_test::output_layer_produces_finite_gradients    ... ok
   all 2 tests passed
```

Bạn cũng có thể thay thế bằng một `Dataset` tổng hợp (`DynTensor<Float>.randn(&[64, 784])`
và các nhãn ngẫu nhiên trong `0..10`) bên trong `src/main.vr` để đo thông
lượng đầu cuối mà không cần truy cập mạng.

### Chạy huấn luyện MNIST đầy đủ {#full-mnist-training-run}

Tải bộ dữ liệu MNIST trước (kinh điển):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Chạy kiểm thử và huấn luyện:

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

(Đầu ra và thời gian minh họa trên một CPU máy trạm có vector hóa NEON/AVX2.)

## Cơ chế kết nối autodiff hoạt động ra sao {#how-the-autodiff-plumbing-works}

```verum
let res = vjp(|w: DynTensor<Float>| {
    let logits = forward_with_weights(images, &w, &b1, &w2, &b2);
    cross_entropy(&logits, &targets, -1)
}, w1.clone());
let loss = *res.primal();
let grad_w = res.pullback(1.0);
```

1. `vjp` nhận một hàm khả vi `f: fn(In) -> Out` và một đầu vào
   `x: In` (`In: Differentiable`, không yêu cầu `Copy`, trong khi
   `value_and_grad` yêu cầu `In: Differentiable + Copy` và được thiết kế
   cho các đại lượng vô hướng hoặc bản ghi có thể sao chép).
2. Đánh giá `vjp(f, x)` sẽ ghi lại một băng ghi (tape) **chế độ ngược (reverse-mode)**
   cho phép tính thuận và trả về một `VJPResult` cung cấp `.primal()` và
   `.pullback(1.0)`.
3. Gradient của mỗi tham số được tích lũy vào bản ghi `Parameter` của nó
   thông qua `Parameter.accumulate_grad`.
4. `clip_grad_norm(&mut params, 5.0)` cắt ngưỡng chuẩn L2 toàn cục trên toàn bộ
   `model.params_mut()`, `AdamW.step(&mut params)` áp dụng suy giảm trọng số
   tách rời (decoupled weight decay) và cập nhật các mô-men tại chỗ, còn
   `AdamW.zero_grad(&mut params)` xóa các gradient cho lô tiếp theo.

## Mở rộng quy mô lớn hơn {#going-bigger}

- **Mạng tích chập**: thay `Linear` bằng `Conv2d`.
- **Huấn luyện trên GPU**: cung cấp `GPUDevice.best_available()` cho
  `ComputeDevice` và chú thích các hạt nhân (kernel) bằng `@device(gpu)` để
  định tuyến các phép toán tensor qua `core.math.gpu`. Xem
  [simd.gpu](/vi/docs/stdlib/simd#gpu-simd-gpu).
- **Điều khiển băng ghi tường minh**: dùng `TensorTape` từ `core.math.autodiff`
  để tích lũy gradient nhiều bước (`accumulated_backward`) và thiết lập các quy
  tắc VJP tùy chỉnh (`register_vjp`).
- **Lưu / nạp mô hình**: triển khai `Serializable` (`state_dict` /
  `load_state_dict`) từ `core.math.nn` để xuất và khôi phục trọng số mô hình.

## Bạn đã học được gì {#what-you-learned}

- **Tensor động và hình dạng tường minh** thông qua `DynTensor.zeros(&[n, 784])`,
  `DynTensor.from_slice` và `DynTensor<USize>.from_indices`.
- **Giao thức `Module<In, Out>` và `Parameterized`** từ `core.math.nn`.
- **`vjp`, `cross_entropy` và `clip_grad_norm`** cho vòng lặp huấn luyện
  (cùng với `value_and_grad` cho các hàm `Copy` / vô hướng).
- **Bộ tối ưu `AdamW`** với các tham số beta có thể cấu hình và suy giảm trọng
  số tách rời.
- **Vector hóa SIMD gốc** thông qua `[profile.release] opt_level = 3` và
  `[llvm] target_cpu = "native"` trong `verum.toml`.

## Xem thêm {#see-also}

- **[math → autodiff](/vi/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/vi/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/vi/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/vi/docs/stdlib/simd)** — các đường dẫn SIMD cung cấp sức mạnh cho các phép toán tensor.
