---
sidebar_position: 1
title: Giới thiệu
description: Khám phá nền tảng ngôn ngữ Verum — ngôn ngữ, thực thi, thư viện, công cụ và kiểm chứng — và chọn điểm bắt đầu phù hợp.
slug: "/vi/docs/intro"
locale: "vi"
canonicalId: "intro"
canonicalSha256: "a3f5f1c54f15e378"
---

# Nền tảng ngôn ngữ Verum {#the-verum-language-platform}

**Verum kết hợp ngôn ngữ lập trình hệ thống, bộ máy thực thi, thư viện chuẩn,
công cụ phát triển và hạ tầng kiểm chứng vào một nền tảng thống nhất.** Câu hỏi
thiết kế trọng tâm của nền tảng là làm sao để kiểu dữ liệu, bộ nhớ, các phụ
thuộc, hợp đồng và kiến trúc phối hợp nhịp nhàng xuyên suốt vòng đời của một
chương trình.

Bạn có thể bắt đầu với các hàm thông thường, bản ghi và đối khớp mẫu. Các ràng
buộc tinh chỉnh diễn đạt điều kiện trên giá trị; ngữ cảnh định danh các phụ
thuộc; hợp đồng và chứng minh cho phép bạn phát biểu và kiểm tra những thuộc
tính chặt chẽ hơn. Tham vọng của nền tảng là kết nối các tầng này đủ chặt chẽ
để mọi khẳng định về một hệ thống đều có thể truy vết tới cả phần hiện thực lẫn
phần xác thực của nó.

## Verum trong 30 giây {#verum-in-30-seconds}

```verum
type Positive is Int { self > 0 };
type Order is { id: Positive, amount: Positive };
type Status is Pending | Paid(Positive);

implement Order {
    fn settle(&self) -> Status {
        Status.Paid(self.amount)
    }
}

fn main() {
    let order = Order { id: 1, amount: 42 };
    match order.settle() {
        Status.Paid(total) => print(f"Order {order.id} paid: {total}"),
        Status.Pending     => print(f"Order {order.id} pending"),
    }
}
```

Lưu đoạn mã này thành `order.vr` và chạy `verum run --interp order.vr`
(`--interp` là dạng viết tắt của `--tier interpret`, in ra
`Order 1 paid: 42`) hoặc `verum verify order.vr` để giải phóng các ràng buộc kiểu
tinh chỉnh `Positive` một cách tĩnh. Một cú pháp thống nhất `type ... is` bao
phủ cả kiểu tinh chỉnh, bản ghi và kiểu tổng; `implement` gắn phương thức;
`match` kiểm tra tính đầy đủ (exhaustiveness); `print(f"...")` định dạng và ghi
đầu ra mà không cần cú pháp macro.

## Chọn điểm bắt đầu {#choose-a-starting-point}

| Mục tiêu của bạn | Bắt đầu tại đây | Tiếp tục với |
|------------------|-----------------|--------------|
| Chuyển từ Rust, TypeScript, Go hoặc C++ | [Mô hình tư duy & Bảng đối chiếu](/vi/docs/getting-started/mental-model) | [Hướng dẫn chuyển đổi](/vi/docs/migrating/from-rust) |
| Chạy một chương trình | [Cài đặt](/vi/docs/getting-started/installation) | [Giờ đầu tiên với Verum](/vi/docs/getting-started/first-hour) |
| Học cú pháp | [Tổng quan ngôn ngữ nhanh](/vi/docs/getting-started/tour) | [Tài liệu tham chiếu ngôn ngữ](/vi/docs/language/overview) |
| Xây dựng ứng dụng | [Cấu trúc dự án](/vi/docs/getting-started/project-structure) | [Thư viện chuẩn](/vi/docs/stdlib/overview) |
| Bổ sung kiểm tra tính đúng đắn | [Kiểu tinh chỉnh](/vi/docs/language/refinement-types) | [Hợp đồng](/vi/docs/verification/contracts) |
| Tìm hiểu cơ chế thực thi | [Các tầng thực thi](/vi/docs/architecture/runtime-tiers) | [Quy trình biên dịch](/vi/docs/architecture/compilation-pipeline) |
| Tra cứu thông báo chẩn đoán | [Thông báo chẩn đoán](/vi/docs/reference/diagnostics) | [Tham chiếu CLI](/vi/docs/reference/cli-commands) |

## Cách các tầng kết nối với nhau {#how-the-layers-fit-together}

### Ngôn ngữ và dữ liệu {#language-and-data}

Bản ghi, kiểu tổng và đối khớp mẫu đầy đủ mô hình hóa miền bài toán của bạn.
Giao thức và kiểu tổng quát (generics) diễn đạt hành vi có thể tái sử dụng.
`List`, `Map`, `Set` và `Text` cung cấp bộ từ vựng tập hợp dùng chung, trong
khi `Result` và `Maybe` biểu diễn các thao tác có thể thất bại và các giá trị
tùy chọn.

Hãy bắt đầu với [kiểu dữ liệu](/vi/docs/language/types), sau đó khám phá
[giao thức](/vi/docs/language/protocols) và
[kiểu tổng quát](/vi/docs/language/generics). Tên kiểu định danh đầy đủ xác định
mô-đun sở hữu khai báo; hai bản ghi có các trường giống hệt nhau vẫn có thể là
hai kiểu khác nhau.

### Thực thi và bộ nhớ {#execution-and-memory}

Trình biên dịch hạ bậc mã nguồn xuống mã byte Verum. Trình thông dịch thực thi
trực tiếp mã byte đó, trong khi LLVM AOT biên dịch nó thành chương trình mã máy
gốc. Hãy chỉ định chế độ tường minh khi so sánh hành vi:

```bash
verum run --tier interpret events.vr   # viết tắt: verum run --interp events.vr
verum run --tier aot events.vr         # viết tắt: verum run --aot events.vr
```

`--interp` và `--aot` là dạng viết tắt của `--tier interpret` và
`--tier aot`. Các chế độ này dùng chung một ngôn ngữ và biểu diễn trung
gian, nhưng mức độ bao phủ hiện thực của chúng phải được đánh giá cho
đúng khối lượng công việc bạn sử dụng.
[Hướng dẫn các tầng thực thi](/vi/docs/architecture/runtime-tiers) giải
thích cách chọn chế độ và các giới hạn liên quan.

Các bộ bổ nghĩa tham chiếu mô tả chính sách truy cập và kiểm tra. Chúng tách
biệt với chế độ thực thi cũng như tách biệt với quyền sở hữu hay dọn dẹp tài
nguyên. Hãy đọc [hướng dẫn về tham chiếu](/vi/docs/language/references) trước
khi dựa vào một bộ bổ nghĩa tham chiếu để diễn đạt đảm bảo về vòng đời.

### Phụ thuộc, đồng thời và thư viện {#dependencies-concurrency-and-libraries}

Mệnh đề `using [...]` của một hàm định danh các ngữ cảnh mà hàm đó cần. Điều này
biến các phụ thuộc như ghi nhật ký và đồng hồ thành một phần trong giao diện
của hàm. Xem [hệ thống ngữ cảnh](/vi/docs/language/context-system).

Các API bất đồng bộ cũng có hợp đồng thực thi. Trong hiện thực hiện tại, việc
gọi một hàm bất đồng bộ sẽ bắt đầu thực thi thân hàm ngay lập tức; đừng giả
định rằng việc truyền một kết quả đã được tính toán vào lớp bọc giới hạn thời
gian hoặc hủy bỏ sẽ khiến thao tác gốc có thể bị ngắt giữa chừng.
[Hướng dẫn lập trình bất đồng bộ](/vi/docs/language/async-concurrency) giải thích
ranh giới của các thao tác.

[Thư viện chuẩn](/vi/docs/stdlib/overview) bao gồm các mô-đun tập hợp nền
tảng, I/O, đồng thời và mô-đun ứng dụng. Hãy tham khảo tài liệu và trạng thái
được ghi nhận của từng mô-đun để đánh giá API và các luồng thực thi được hỗ
trợ.

### Hợp đồng, chứng minh và kiến trúc {#contracts-proofs-and-architecture}

Kiểu tinh chỉnh đặt các vị từ lên kiểu dữ liệu. Hợp đồng diễn đạt tiền điều
kiện và hậu điều kiện. Các thiết lập kiểm chứng quyết định liệu một nghĩa vụ
được kiểm tra trong lúc chạy, được chứng minh tĩnh hay đi kèm chứng chỉ. Kiểm
tra lúc chạy có chi phí thực thi; đảm bảo của chứng minh phụ thuộc vào thuộc
tính, các cấu trúc được hỗ trợ và các giả định đã nêu.

Hãy đọc [hợp đồng](/vi/docs/verification/contracts) cho các thuộc tính ở mức
ứng dụng, [chứng minh](/vi/docs/verification/proofs) cho công việc chứng minh
tường minh, và [nhân tin cậy](/vi/docs/architecture/trusted-kernel) cho ranh
giới kiểm tra. Việc kiểm chứng một thuộc tính tự thân nó không chứng nhận
trình biên dịch, các thư viện hay môi trường triển khai.

[Kiến trúc dưới dạng kiểu](/vi/docs/architecture-types) mở rộng cùng ý tưởng đó
cho quyền năng, phụ thuộc và các bất biến ranh giới. Các khẳng định kiến trúc
cùng trạng thái vòng đời của chúng giúp cấu trúc dự kiến có thể được kiểm tra
trực tiếp.

### Công cụ và vòng lặp phát triển {#tools-and-the-development-loop}

CLI kết nối việc biên dịch và thực thi cùng các lệnh định dạng, kiểm thử và phân
tích. Để có một không gian làm việc cục bộ tích hợp gồm trình soạn thảo, góc
nhìn kiến trúc mã nguồn và kết quả chạy gắn với mã nguồn, hãy khởi chạy
**Verum Studio** bằng `verum studio .` (xem
[Tổng quan Studio](/vi/studio) và [Sổ tay Studio](/vi/docs/tooling/studio)).
Tích hợp trình soạn thảo sử dụng language server. Hãy bắt đầu với
[công cụ CLI](/vi/docs/tooling/cli),
[hỗ trợ trình soạn thảo](/vi/docs/tooling/lsp), hoặc
[tài liệu tham chiếu lệnh](/vi/docs/reference/cli-commands).

## Hiện thực hiện tại {#current-implementation}

**Giới hạn đã biết:** mức độ bao phủ của trình thông dịch và AOT mã máy gốc
không thể thay thế tương đương cho nhau. Cơ chế hủy tài nguyên ở mã máy gốc và
một số tổ hợp giữa kiểu tổng quát nhập từ mô-đun ngoài với kiểu có thể gọi vẫn
còn những khoảng trống về tính đúng đắn chưa được giải quyết. Việc một API có
tồn tại, kiểm tra kiểu thành công, hay chạy qua trên trình thông dịch không
chứng minh rằng cùng chương trình đó đã sẵn sàng để triển khai dưới dạng mã máy
gốc. Hãy tra cứu [hướng dẫn thực thi](/vi/docs/architecture/runtime-tiers) và
[tham chiếu](/vi/docs/language/references) để nắm các hợp đồng bị ảnh hưởng.

Để đánh giá cụ thể, hãy ghi lại phiên bản bộ công cụ, kiến trúc đích, chế độ
thực thi và các thiết lập; chạy thử cả các nhánh thành công lẫn thất bại của
chương trình trong cấu hình đó. Kiểm tra đầu ra quan sát được, hành vi tài
nguyên cũng như mã thoát của tiến trình. Lưu giữ các bài kiểm tra này cùng với
ứng dụng để mọi thay đổi đối với bộ công cụ đều có thể được đánh giá dựa trên
cùng một tập yêu cầu.

Độ tin cậy cấp công nghiệp là mục tiêu kỹ thuật của nền tảng. Mức độ sẵn sàng
là thuộc tính gắn với một cấu hình được hỗ trợ và một khối lượng công việc đã
được kiểm định, với các giới hạn tường minh và bằng chứng hậu thuẫn cho những
đảm bảo mà bạn tin cậy.
