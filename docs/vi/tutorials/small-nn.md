---
sidebar_position: 7
title: Huấn luyện một mạng nơ-ron nhỏ
description: "Bộ phân loại MNIST với math.nn, autodiff và các hằng tensor."
locale: "vi"
canonicalId: "tutorials/small-nn"
canonicalSha256: "04fed77101e707d1"
slug: "/vi/docs/tutorials/small-nn"
---

# Huấn luyện một mạng nơ-ron nhỏ {#train-a-small-neural-net}

**Thời gian: 45 phút. Điều kiện tiên quyết: [Xin chào thế giới](/vi/docs/getting-started/hello-world),
[Tổng quan thư viện chuẩn toán học](/vi/docs/stdlib/math).**

Chúng ta sẽ xây dựng một bộ phân loại MNIST — một MLP hai lớp kèm softmax
— và huấn luyện nó bằng SGD. `math.nn` của Verum cung cấp các lớp mạng,
`math.autodiff` tính đạo hàm, còn `math.tensor` xử lý dữ liệu.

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
edition = "2026"
profile = "application"

[dependencies]
# Mọi thứ chúng ta cần đều đi kèm sẵn trong stdlib.

[build]
optimize = "aggressive"
target-cpu = "native"        # bật vector hóa AVX2 / NEON cho tensor

[runtime]
kind = "full"
```

## 2. Tải tập dữ liệu {#2-load-the-dataset}

`src/data.vr`:

```verum
mount core.io.*;
mount core.math.tensor.*;

public type Dataset is {
    images: Tensor<Float32>,      // [N, 784]
    labels: Tensor<Int32>,         // [N]
};

/// Tải dữ liệu MNIST định dạng IDX (định dạng Yann LeCun kinh điển).
fn load_images(path: &Path) -> IoResult<Tensor<Float32>> {
    let bytes = fs.read(path)?;
    // Magic + phần đầu (header)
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
    // Trải phẳng về [n, 784]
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

## 3. Định nghĩa mô hình {#3-define-the-model}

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
            fc1: Linear.new(784, 128, true),   // true = có bias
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

:::note{title="Tính ngẫu nhiên đến từ đâu"}
`Linear.new(in, out, use_bias)` lấy trọng số khởi tạo từ **ngữ cảnh `Random`**,
không phải từ một `Rng` bạn truyền qua hàm khởi tạo — đó là lý do
`MNISTNet.new` khai báo `using [Random, ComputeDevice]` và không nhận đối
số nào. Khởi tạo seed cho ngữ cảnh một lần ở tầng trên cùng
(`provide Random = Rng.new(42);`) thì toàn bộ mô hình sẽ tái lập được kết quả.

Phép khởi tạo là **Kaiming uniform**, được co giãn theo `in_features`.
Một phiên bản trước đây của trang này từng gọi `Linear.new_xavier(in, out, rng)`;
không hề có hàm khởi tạo nào như vậy tồn tại. Xavier có sẵn ở tầng dưới
một bậc dưới tên `Parameter.xavier_uniform(fan_in, fan_out)`, nên một lớp
bắt buộc phải dùng nó sẽ được tạo bằng `Linear.new` rồi khởi tạo lại thông
qua `layer.weight`.
:::

## 4. Bước huấn luyện {#4-training-step}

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
    // Lan truyền xuôi + hàm mất mát (cross-entropy)
    let (loss, grads) = value_and_grad(|params| {
        let logits = model.forward(images);
        cross_entropy(&logits, labels)
    }, model.parameters());

    // Cắt ngưỡng gradient, sau đó cập nhật bộ tối ưu
    clip_grad_norm(&grads, 5.0);
    optimiser.step(&grads);

    loss.to_scalar()
}

fn accuracy(model: &MNISTNet, images: &Tensor<Float32>, labels: &Tensor<Int32>) -> Float {
    let logits = model.forward(images);         // [N, 10]
    let preds = argmax_axis(&logits, 1);        // [N] — hàm tự do, và dạng
                                            // theo trục có tên riêng của nó
    let correct = preds.eq(labels).sum().to_scalar() as Int;
    correct as Float / (labels.shape().dim(0) as Float)
}
```

## 5. Vòng lặp chính {#5-main-loop}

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
    // AdamW chỉ nhận tốc độ học và hệ số suy giảm trọng số; các hệ số
    // beta được cố định ở 0.9 / 0.999 và tham số mô hình được đưa cho
    // `step`, không phải cho hàm khởi tạo.
    let mut optimiser = AdamW.new(LR, 0.0001);

    let num_batches = train_images.shape().dim(0) / BATCH_SIZE;

    for epoch in 1..=EPOCHS {
        // Xáo trộn chỉ số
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

## 6. Kiểm thử {#6-tests}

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

## 7. Chạy {#7-run}

Tải xuống MNIST trước (kinh điển):

```bash
$ mkdir -p data && cd data
$ for f in train-images-idx3-ubyte train-labels-idx1-ubyte \
           t10k-images-idx3-ubyte t10k-labels-idx1-ubyte ; do
    curl -O http://yann.lecun.com/exdb/mnist/$f.gz
    gunzip $f.gz
  done
```

Huấn luyện:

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

(Thời gian đo trên M3 Max với đường dẫn NEON tương đương AVX2.)

## Cơ chế đường ống autodiff hoạt động ra sao {#how-the-autodiff-plumbing-works}

```verum
let (loss, grads) = value_and_grad(|params| {
    cross_entropy(&model.forward(images), labels)
}, model.parameters());
```

1. Closure được gọi một lần để tính giá trị mất mát vô hướng.
2. Hệ thống autodiff của Verum xây dựng một đồ thị tính toán **chế độ ngược
   (reverse-mode)** trong lúc chạy (mỗi phép toán tensor ghi nhận bước
   lan truyền ngược của nó).
3. `value_and_grad` kích hoạt lượt truyền ngược từ vô hướng mất mát đi
   xuống qua từng tham số.
4. `grads` là một danh sách các tensor, mỗi tensor tương ứng một tham số,
   khớp đúng hình dạng.

`AdamW.step(&grads)` sau đó áp dụng cập nhật AdamW tại chỗ.

## Mở rộng quy mô lớn hơn {#going-bigger}

- **Mạng tích chập (Conv net)**: thay `Linear` bằng `Conv2d`. MNIST với
  mạng convnet 4 lớp đạt 99,3% sau 5 epoch.
- **Huấn luyện trên GPU**: thêm `@device(gpu)` vào bước lan truyền xuôi;
  trình biên dịch định tuyến các phép toán tensor qua `math.gpu`. Xem
  [simd.gpu](/vi/docs/stdlib/simd#gpu-simd-gpu).
- **Độ chính xác hỗn hợp (Mixed precision)**: dùng `Float16` cho các giá
  trị kích hoạt; AdamW giữ trọng số chính dạng `Float32`.
- **Lưu / tải**: tuần tự hóa các tensor `Parameter` qua `@derive(Serialize)`.

## Bạn đã học được gì {#what-you-learned}

- **Hằng tensor và hình dạng tĩnh** qua `shape![N, 784]`.
- **Các giao thức Module + Parameter** từ `math.nn`.
- **`value_and_grad` và `clip_grad_norm`** cho vòng lặp huấn luyện.
- **Bộ tối ưu AdamW** với suy giảm trọng số (weight decay).
- **Lan truyền xuôi/ngược theo lô hiệu quả** nhờ tự động vector hóa tại
  `target-cpu = "native"`.

## Xem thêm {#see-also}

- **[math → autodiff](/vi/docs/stdlib/math#layer-6-automatic-differentiation)**
- **[math → nn](/vi/docs/stdlib/math#layer-7-neural-networks)**
- **[math → tensor](/vi/docs/stdlib/math#layer-4-tensor-system)**
- **[simd](/vi/docs/stdlib/simd)** — các đường dẫn SIMD vận hành các phép toán tensor.
