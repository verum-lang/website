---
sidebar_position: 11
title: "Kiểu tensor"
description: "Literal tensor trên CPU, suy luận hình dạng và chẩn đoán sớm cho phép toán theo phần tử."
locale: "vi"
canonicalId: "language/tensor-types"
canonicalSha256: "423b1b7a3eed0d84"
slug: "/vi/docs/language/tensor-types"
---

# Kiểu tensor {#tensor-types}

Một tensor lưu trữ các giá trị dọc theo một hoặc nhiều trục. Trên CPU, hãy viết `tensor<2,3> Float32` trước các giá trị để chỉ định hai hàng và ba cột.

## Tại sao dùng tensor định kiểu theo hình dạng? {#why-shape-typed-tensors}

Trình biên dịch theo dõi hình dạng xuyên suốt các ràng buộc `let`. Nó có thể đánh dấu một cặp trục không khớp ngay tại biểu thức kết hợp các giá trị.

## Kiểu dữ liệu {#the-type}

Hình dạng `[2,3]` có hạng 2. Các literal cho phép tối đa 8 trục. Chọn `Float32`, `Float64` hoặc `Float` và sử dụng cùng kiểu phần tử cho cả hai toán hạng.

## Ví dụ đầu tiên: tích vô hướng được kiểm tra hình dạng {#first-example-shape-checked-dot-product}

Nhân từng hàng với các trọng số. Hàng thứ hai bắt đầu ở chỉ số phẳng 3. Các tích của nó cộng lại bằng `4 + 10 + 18 = 32`. Chương trình trả về 0 nếu tổng khớp.

```verum
fn main() -> Int {
    let matrix = tensor<2,3> Float32 { { 1.0, 2.0, 3.0 }, { 4.0, 5.0, 6.0 } };
    let weights = tensor<3> Float32 { 1.0, 2.0, 3.0 };
    let terms = matrix * weights;
    let x: Float = @vbc(TENSOR_GET_SCALAR, terms, 3);
    let y: Float = @vbc(TENSOR_GET_SCALAR, terms, 4);
    let z: Float = @vbc(TENSOR_GET_SCALAR, terms, 5);
    if x + y + z == 32.0 { 0 } else { 1 }
}
```

## Tham chiếu nhanh các phép toán tensor {#tensor-ops-reference}

| Phép toán | Quy tắc hình dạng | Ví dụ | Chẩn đoán khi không khớp |
|---|---|---|---|
| Theo từng phần tử `+`, `-`, `*`, `/` | Lan truyền căn phải; kích thước `1` mở rộng theo | `[2,3] * [3] → [2,3]` | `E405` khi các kích thước &gt; 1 không tương thích |
| Nhân ma trận | Thu gọn chiều bên trong | `[2,3] × [3,4] → [2,4]` | Không khớp hình dạng trước khi thực thi |
| Thu gọn theo trục | Loại bỏ trục bị thu gọn | `[2,3] → [2]` | Trục vượt quá giới hạn hạng |
| Định hình lại (Reshape) | Bảo toàn tổng số phần tử | `[2,3] → [6]` | Không khớp tổng số lượng phần tử |
| Literal điền số không | Khối `{}` rỗng khởi tạo mọi phần tử bằng `0.0` | `tensor<2,3> Float32 {}` | Từ chối hạng &gt; 8 |

## Số học hình dạng {#shape-arithmetic}

Nhân các kích thước chiều để đếm số phần tử. Cả `[2,3]` và `[3,2]` đều chứa sáu giá trị, nhưng các trục của chúng khác nhau.

## Lan truyền kích thước (Broadcasting) {#broadcasting}

Đối với `+`, `-`, `*` và `/`, căn chỉnh các trục từ bên phải. Các trục đầu bị thiếu được tính là có kích thước 1. Các kích thước bằng nhau thì khớp nhau và kích thước 1 mở rộng theo kích thước kia. Hai kích thước khác nhau lớn hơn 1 sẽ kích hoạt `E405` trước khi thực thi.

```text
[2,3] + [3] → [2,3]
[2,3] + [2] → E405
```

## Phép nhân ma trận {#matrix-multiplication}

Phép nhân ma trận thu gọn một trục. Toán tử `*` ở trên nhân các phần tử tương ứng và giữ nguyên cả hai trục.

```text
[2,3] × [3,4] → [2,4]
```

## Phép thu gọn {#reductions}

Tính tổng mỗi hàng cho ra hai giá trị. Ví dụ chỉ đọc ba tích cần thiết cho tổng thứ hai.

```text
[2,3] → [2]
```

## Định hình lại {#reshape}

Phép định hình lại bảo toàn số lượng phần tử. Thay đổi hình dạng không làm chuyển vị các hàng và cột.

```text
[2,3] → [6]
```

## Literal tensor {#tensor-literals}

Viết các giá trị dấu phẩy động một cách tường minh, chẳng hạn như `1.0`. Bộ khởi tạo rỗng sẽ điền đầy số không vào tensor.

```text
tensor<2,3> Float32 {}
```

## Tương tác với kiểu phụ thuộc {#interaction-with-dependent-types}

Suy luận hình dạng ở đây bắt đầu từ các kích thước chiều cụ thể. Nó không chứng minh các đồng nhất thức liên quan đến chiều ký hiệu.

## Tương tác với đạo hàm tự động {#interaction-with-autodiff}

Hãy kiểm tra riêng hình dạng của gradient. Một tổng xuôi có thể che giấu việc chọn nhầm trục.

## Sổ tay mẫu {#cookbook}

Các hình dạng sau đây minh họa nơi áp dụng độ lệch (bias) hoặc mặt nạ (mask).

### Một tầng kết nối đầy đủ {#a-fully-connected-layer}

Cộng một độ lệch cho mỗi cột đầu ra trên bốn mẫu.

```text
[4,3] + [3] → [4,3]
```

### Một đầu chú ý đa đầu {#a-multi-head-attention-head}

Tái sử dụng một mặt nạ vuông qua các lô (batch) và các đầu (head).

```text
[2,4,8,8] + [8,8] → [2,4,8,8]
```

### Tích chập (đơn giản hóa) {#convolution-simplified}

Đối với kênh đặt trước (channels first), dùng một độ lệch cho mỗi kênh và các trục không gian đơn phần tử.

```text
[1,8,4,4] + [8,1,1] → [1,8,4,4]
```

## Tương tác với các tính năng khác {#interaction-with-other-features}

Đặt tên các giá trị trung gian bằng `let` để cô lập phép toán gây ra sự không khớp.

## Các lỗi thường gặp {#common-pitfalls}

### "Trình biên dịch báo `[3, 4]` và `[A, B]` không hợp nhất được" {#the-compiler-says-3-4-and-a-b-don-t-unify}

Sử dụng kích thước cụ thể trong literal và kiểm tra riêng từng toán hạng.

### "Phép `reshape` của tôi thất bại dù tích các chiều khớp nhau" {#my-reshape-fails-even-though-the-products-match}

Kiểm tra bố cục được yêu cầu và thứ tự trục cũng như số lượng phần tử.

### "Lan truyền kích thước báo 'dimension 2: 7 vs 7' mà vẫn thất bại" {#broadcasting-says-dimension-2-7-vs-7-and-still-fails}

So sánh mọi trục. Các kích thước cuối khớp nhau ở đây, nhưng các kích thước đầu xung đột.

```text
[2,7] + [3,7] → E405
```

### "`shape[0]` biên dịch được, nhưng `shape[i]` báo lỗi" {#shape-0-compiled-but-shape-i-complains}

Kiểm tra các chỉ số động so với hạng trước khi đọc một trục.

## Cấu hình trình kiểm chứng hình dạng {#shape-verifier-configuration}

Lưu ví dụ dưới tên `tensor_example.vr` và chạy `verum check tensor_example.vr`. Thay các trọng số bằng `tensor<2> Float32 { 1.0, 2.0 }` để thấy `E405`.

## Trạng thái triển khai {#implementation-status}

Kiểm tra này bao phủ các literal trên CPU và các biểu thức theo phần tử của chúng. Chú thích kiểu và các API tensor động có quy tắc riêng.

## Câu hỏi thường gặp {#faq}

**Làm sao để nhân tỷ lệ theo hàng thay vì theo cột?** Dùng `[2,1]` để có một trọng số cho mỗi hàng. Một vector có hình dạng `[2]` sẽ căn chỉnh với ba cột.

## Xem thêm {#see-also}

- [Kiểu dữ liệu](./types.md)
- [Kiểu tinh chỉnh](./refinement-types.md)
- [Kiểu phụ thuộc](./dependent-types.md)
- [Hướng dẫn mạng nơ-ron nhỏ](../tutorials/small-nn.md)
- [Tham chiếu ngữ pháp — Kiểu dữ liệu](../reference/grammar-ebnf.md#2-7-types)
