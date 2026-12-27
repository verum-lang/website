---
sidebar_position: 8
title: Kiểm chứng nhân đối chiếu
description: "Kiểm tra chứng minh trực tiếp và bằng NbE, lớp bọc chính sách dựa trên bản kê khai, và phạm vi kiểm chứng chéo giữa các cài đặt."
slug: "/vi/docs/verification/two-kernel-architecture"
locale: "vi"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Kiểm chứng nhân đối chiếu {#differential-kernel-verification}

Bộ đăng ký (registry) của Verum chạy nhiều cơ chế kiểm chứng trên cùng một
chứng chỉ. Bộ kiểm tra trực tiếp và bộ kiểm tra NbE sử dụng các thuật toán
khác nhau. Vị trí `kernel_v0` bọc bộ kiểm tra trực tiếp bằng các bước kiểm tra
bổ sung về bản kê khai (manifest) và chính sách siêu lý thuyết. Sự phân biệt
này quyết định những loại khiếm khuyết dùng chung nào mà phép so sánh có thể
phát hiện.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một đẳng thức số học đóng mà cả bộ kiểm tra phép thế và bộ kiểm tra NbE của Verum đều xác thực giống hệt nhau:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. Tại sao cần nhiều nhân? {#1-why-multiple-kernels}

Các cài đặt độc lập có thể bất đồng do khiếm khuyết về phép thế, chuyển đổi,
định kiểu hoặc xử lý vũ trụ. Việc so sánh chúng trên các chứng chỉ hợp lệ và
không hợp lệ giúp những bất đồng như vậy có thể tái lập được. Sự đồng thuận
không loại trừ lỗi đặc tả dùng chung, lỗi hàm trợ giúp dùng chung hoặc một
trường hợp chưa được kiểm thử.

Đơn vị so sánh là một chứng chỉ thuộc phân mảnh được hỗ trợ, không phải mọi
tính năng được biểu diễn bởi crate `verum_kernel` rộng hơn. Kết quả phải xác
định rõ các cài đặt tham gia và liệu quá trình kiểm tra của chúng có hoàn tất
trong các giới hạn đã chọn hay không.

## 2. Nhân nền tảng tin cậy — Thuật toán A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` kiểm tra ngôn ngữ `Term` kiểu de Bruijn với
các hàm phụ thuộc, cặp phụ thuộc, biểu thức cấp vũ trụ và kiểu đồng nhất cùng
bộ loại trừ vận chuyển (transport eliminator) đã được cài đặt. Nó thực hiện
dịch chuyển/thế tường minh và kiểm tra chuyển đổi.

Một `Certificate` đóng chứa hạng tử và kiểu được tuyên bố của nó.
`Certificate::verify` kiểm tra kiểu được tuyên bố và hạng tử trong ngữ cảnh
rỗng. Các nút SMT tùy ý, tinh chỉnh, hình khối (cubical) và tiên đề khung
không thuộc ngôn ngữ này. Xem [tài liệu tham chiếu quy tắc](./trusted-kernel.md).

## 3. Nhân NbE — Thuật toán B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` kiểm tra cùng ngôn ngữ hạng tử đó bằng phương
pháp Chuẩn hóa bằng Đánh giá (Normalisation by Evaluation). Các hạng tử được
đánh giá thành giá trị và bao đóng (closure); bước trích xuất dạng chuẩn
(quotation) tái dựng các dạng chuẩn để so sánh.

Các thuật toán đánh giá và xử lý bộ ràng buộc (binder) khác với bộ kiểm tra
trực tiếp. Các cài đặt dùng chung cú pháp, biểu diễn cấp vũ trụ và các kiểu
lỗi, bao gồm cả các hàm trợ giúp cấp vũ trụ. Do đó, một khiếm khuyết trong
chuẩn hóa vũ trụ dùng chung có thể ảnh hưởng đến cả hai. “Thuật toán khác
nhau” là một đặc tính kỹ thuật hữu ích, không phải tuyên bố về sự độc lập
hoàn toàn giữa các cài đặt.

## 4. Trình xác minh bản kê khai kernel_v0 — Thuật toán C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` thực hiện các thao tác sau:

1. Gọi `Certificate::verify`, tức bộ kiểm tra trực tiếp.
2. Kiểm tra chính sách trạng thái giải tỏa (discharge-status) của bản kê khai khởi tạo (bootstrap manifest).
3. Kiểm tra các yêu cầu siêu lý thuyết được khai báo so với ngưỡng trần đã cấu hình.
4. Kiểm tra các kết quả điều phối nội tại nghiêm ngặt (strict-intrinsic dispatch) tương ứng.

Lớp bọc này có thể phát hiện sự sai lệch về bản kê khai hoặc chính sách. Nó
không thể độc lập bác bỏ một phán quyết hạng tử sai vốn đã được chia sẻ với
bước đầu tiên của mình. Nó cũng không biên dịch và chạy kho mã nguồn khởi tạo
bằng ngôn ngữ Verum như một bộ kiểm tra chứng minh riêng biệt. Nhãn “Thuật
toán C” đặt tên cho một vị trí trong bộ đăng ký, chứ không phải một cài đặt
độc lập thứ ba cho phép chuyển đổi.

Thẩm quyền nguồn được thể hiện rõ trong
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. Cổng đối chiếu {#5-the-differential-gate}

Chạy từ bản sao mã nguồn Verum với tệp nhị phân dự định đã được chọn:

```bash
verum audit --differential-kernel --format json
```

Quy trình kiểm toán sử dụng bộ kiểm tra chuẩn tắc từ
`verum_kernel::canonical_battery`. Bộ đăng ký báo cáo sự chấp nhận đồng thuận,
từ chối đồng thuận hoặc bất đồng kèm theo chẩn đoán của các bộ kiểm tra tham
gia. Bộ kiểm tra bao gồm các trường hợp kỳ vọng bị từ chối: chấp nhận mọi đầu
vào là một khiếm khuyết, không phải một lần kiểm toán thành công.

`verum check-proof file.vproof` sử dụng bộ kiểm tra trực tiếp. Lệnh này không
ngầm chạy toàn bộ bộ đăng ký. Các bên tiêu thụ cần nhiều bước kiểm tra phải
gọi hồ sơ so sánh đã chọn của họ và lưu giữ kết quả.

Lỗi từ một bộ kiểm tra có thể phản ánh đầu vào không được hỗ trợ, giới hạn
tài nguyên hoặc hạn chế chính sách. Hãy điều tra kết quả cụ thể trước khi
khẳng định rằng bộ kiểm tra khác đã chấp nhận một định lý không hợp lệ. Một
chứng chỉ sai định dạng và một mệnh đề toán học sai cũng là hai khẳng định
khác nhau.

## 6. Tầng kiểm thử mờ hóa đột biến {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

Quy trình kiểm toán đột biến khám phá các thay đổi đối với chứng chỉ hạt
giống và giữ lại các phản ví dụ phá vỡ sự đồng thuận. Độ phủ phụ thuộc vào
tập hạt giống, các phép đột biến và ngân sách thực thi. Một bất đồng đã được
thu gọn tối thiểu là bằng chứng hồi quy hữu ích; việc không có bất đồng không
phải là kiểm chứng vét cạn đối với phép tính hoặc các cài đặt của nó.

Đối với phép so sánh xuyên ngôn ngữ:

```bash
verum audit --differential-lean-checker --format json
```

Lệnh này chạy một bộ kiểm tra tham chiếu Verum khả thi được viết bằng Lean.
Việc này khác với việc chứng minh bộ kiểm tra đó đúng đắn trong Lean, và càng
khác với việc xuất mỗi chứng minh Verum thành một dẫn xuất trong lý thuyết
kiểu của chính Lean. Xem [giao thức so sánh Lean](../architecture/differential-lean-checker.md).

## 7. Chốt kiểm tra hoạt động — cơ chế tự kiểm tra của quy trình kiểm toán {#7-liveness-pin-the-audit-s-own-check}

Một bộ kiểm tra cố tình luôn chấp nhận là một đối tượng giả lập kiểm thử
(test double) hữu ích: nó phải bất đồng trên các mẫu đối chứng bị từ chối.
Điều này kiểm tra rằng bộ khung kiểm thử thực sự so sánh các kết quả thực
tế. Các mẫu đối chứng dương tính bổ sung giúp ngăn một cài đặt hỏng kiểu
luôn từ chối trông có vẻ thành công.

Giữ các mẫu đối chứng này tách biệt khỏi thẩm quyền sản xuất. Một đối tượng
giả lập kiểm thử có thể vận hành quy trình kiểm toán; nó tuyệt đối không bao
giờ được đóng góp một phiếu bầu cấp quyền cho một định lý.

## 8. Ý nghĩa thực tiễn {#8-why-this-matters-in-practice}

Đối với một hệ thống quản lý lý thuyết, biên nhận so sánh xác định một tạo
tác, các cơ chế đã kiểm tra nó, kết quả của chúng và mọi bất đồng. Nó hỗ trợ
các báo cáo hồi quy chính xác và việc kiểm tra lại sau khi cập nhật bộ kiểm
tra. [Hồ sơ Noesis](./knowledge-systems.md) giữ bằng chứng này tách biệt với
các giả định nền tảng và các tuyên bố dịch thuật.

Kỹ thuật này có tiền lệ. Tài liệu của chính Lean mô tả các cài đặt bộ kiểm
tra độc lập; đóng góp của Verum phải được đánh giá qua phạm vi bao phủ đã cài
đặt và sự tích hợp hữu ích, thay vì tuyên bố rằng các hệ thống khác thiếu
bước kiểm tra độc lập.
[Tài liệu nhân của Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. Ủy thác độ tin cậy {#9-the-trust-delegation}

Mỗi chứng chỉ được chấp nhận vẫn phụ thuộc có điều kiện vào tính đúng đắn của
bộ kiểm tra đã chọn, bộ giải mã và môi trường thực thi. Việc so sánh các thuật
toán giúp giảm mức độ phơi nhiễm trước một số sai sót cài đặt. Nó không loại
bỏ mã dùng chung, phụ thuộc trình biên dịch hoặc phần cứng, và không chứng
minh sự tương ứng giữa phát biểu hình thức và tuyên bố ngoại tại dự định.

Các mục bản kê khai và trích dẫn khung ghi nhận những giả định bổ sung; chúng
không thể thay thế cho một dẫn xuất bị thiếu. Hãy giữ tách biệt việc kiểm tra
chứng minh, bảng kê giả định và bằng chứng bảo toàn biên dịch.

## 10. Hợp đồng tự lưu chủ (self-hosting) {#10-self-hosting-contract}

Một bộ kiểm tra tự lưu chủ (self-hosted) sẽ cần một cài đặt khả thi bằng
Verum, một đường dẫn khởi tạo/trình biên dịch được ghim cố định, và các bài
kiểm thử so sánh trên cùng một ngôn ngữ chứng chỉ. Quá trình biên dịch và
siêu lý thuyết của chính nó vẫn sẽ đòi hỏi một lập luận tin cậy tường minh.
Lớp bọc bản kê khai hiện có không thiết lập các thuộc tính đó chỉ bằng cách
đọc các khai báo được viết bằng Verum.

## 11. Tham chiếu chéo {#11-cross-references}

- [Quy tắc hạng tử chứng minh](./trusted-kernel.md)
- [Ranh giới tin cậy của nhân](../architecture/trusted-kernel.md)
- [Giao thức đối chiếu trong tiến trình](../architecture/three-kernel-differential.md)
- [Phát lại bộ chứng minh bên ngoài](../architecture/external-prover-verification.md)
- [Hồ sơ kiểm chứng hệ thống tri thức](./knowledge-systems.md)
