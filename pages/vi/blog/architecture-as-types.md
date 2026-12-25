---
id: "page:/vi/blog/architecture-as-types"
slug: "/vi/blog/architecture-as-types"
title: "Bộ nhớ đệm báo 42. Điều gì còn tồn tại sau khi khởi động lại?"
description: "Di chuyển một dòng trong bài kiểm thử Verum để xác nhận thao tác ghi quá sớm. Sau đó chỉ làm mất khóa yêu cầu và xem vì sao lần thử lại sẽ tạo ra phiên bản 43."
publishedAt: "2026-04-25"
authors: ["Verum Team"]
cover: { src: "/img/blog/architecture-as-types.svg", width: 960, height: 540 }
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "vi"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# Bộ nhớ đệm báo 42. Điều gì còn tồn tại sau khi khởi động lại? {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Blog Kỹ thuật Verum](/vi/blog) · 2 / 3 · *Xuất bản 2026-04-25 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

Dòng đó xuất phát từ một bài kiểm thử Verum bị lỗi. Máy khách đã nhận được xác nhận cho phiên bản 42. Một thao tác đọc qua bộ nhớ đệm sẽ trả về 42. Một trình đọc chỉ có quyền truy cập vào hàng đã cam kết sẽ nhận được 41.

Chỉ cần một dòng mã để tạo ra sự sai lệch này. Chúng ta sẽ di chuyển lời xác nhận sang phía bên kia của bước cam kết, rồi thử một thay đổi thứ hai giữ nguyên tài liệu nhưng làm mất thông tin cần thiết để xử lý lần thử lại. Thử nghiệm chạy hoàn toàn trong bộ nhớ. Chúng ta chọn chính xác trạng thái nào còn tồn tại sau mỗi lần gián đoạn.

## Máy khách đã được hứa hẹn điều gì? {#start-with-questions-the-system-must-answer}

Xét một tài liệu và một trình ghi. Phiên bản 41 chứa `"red"`. Một yêu cầu với khóa 7 đề nghị thay thế nó bằng `"blue"`. Không có chỉnh sửa nào sau đó. Chúng ta muốn ba điều.

- Một khi máy khách nhận được thông báo thành công, quá trình khôi phục phải trả về phiên bản 42 với nội dung `"blue"`.
- Nếu máy khách bị lỡ phản hồi, việc thử lại một yêu cầu đã cam kết với cùng khóa và nội dung phải tái sử dụng phiên bản 42. Cùng khóa đó nhưng với nội dung khác phải tạo ra xung đột.
- Trên nhánh thực thi không bị gián đoạn, máy khách thực sự phải nhận được phản hồi. Sự im lặng sẽ khiến điều kiện đầu tiên trở nên quá dễ thỏa mãn.

Chúng ta sẽ mô hình hóa một thao tác cam kết nguyên tử gồm phiên bản, khóa và nội dung. Bộ nhớ đệm giữ hàng được đề xuất. Chỉ có `saved` tồn tại sau một lần gián đoạn mô phỏng. Máy khách lưu giữ quan sát riêng của mình, `ack`, để sự cố của trình ghi không thể xóa đi lời hứa mà máy khách đã nhận được.

## Dừng tại ba điểm trong quá trình ghi {#architectural-analysis-has-a-model-boundary}

Trong một thư mục trống, hãy tạo `tests/recovery.vr`. Mỗi lần gọi `probe` sẽ kiểm tra xem hai trình đọc sẽ thấy gì nếu thao tác ghi dừng lại tại đó. Quá trình thực thi sau đó tiếp tục để cùng một lần chạy bao phủ điểm gián đoạn tiếp theo. Hàm thử lại chỉ nhận hàng còn tồn tại và yêu cầu đến. Kết quả của nó mô tả việc cần làm tiếp theo.

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

Trình thông dịch in ra ba dòng và thoát thành công.

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

Hãy nhìn vào hai dòng đầu tiên. Một máy khách đang chờ phản hồi đều thấy cùng một kết quả trong cả hai trường hợp. Trình đọc dùng bộ nhớ đệm cũng vậy. Thế nhưng lần thử lại phải làm những việc khác nhau. Trước khi cam kết, nó phải nối thêm phiên bản 42. Sau khi cam kết, nó phải tái sử dụng 42. Một bài kiểm thử chỉ kiểm tra con số trả về từ lần thử lại có thể bỏ sót sự khác biệt này. Đó là lý do các khẳng định kiểm tra cả biến thể lẫn tải dữ liệu của nó, `Append(42)` hoặc `Reuse(42)`.

## Khiến thao tác đọc bộ nhớ đệm tạo cảm giác yên tâm giả tạo {#three-axes-three-different-obligations}

Di chuyển `ack = true;` từ cuối `main` lên ngay trước `probe("queued", cache, saved, ack);`. Giữ nguyên cả hai lần gọi `probe` theo sau nó và chạy lại các lệnh.

Mã nguồn vẫn vượt qua `check`. Trình thông dịch in ra dòng ở đầu bài viết này và thoát với mã 1. Khẳng định đối với `warm` thành công. Khẳng định đầu tiên bên trong `if ack` thất bại vì `cold` vẫn là 41. Đây chính xác là khoảng thời gian mà một phản hồi thành công có thể tồn tại lâu hơn chính dữ liệu mà nó mô tả.

Để giữ mã này như một [bài kiểm thử dự án](/vi/docs/tooling/testing), hãy thêm một tệp có tên `Verum.toml` cùng cấp với thư mục `tests`.

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

Trình chạy kiểm thử tìm thấy một bài kiểm thử toàn tệp. Với phản hồi sớm, nó báo cáo một lỗi trong `probe`. Hãy đưa dòng đó về vị trí ban đầu và chạy lại bài kiểm thử. Nó sẽ báo một lượt đạt. Việc thiếu tệp kê khai (manifest) sẽ làm dừng quá trình phát hiện trước khi chương trình chạy.

## Chỉ làm mất khóa {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

Bắt đầu từ phiên bản đã đạt, hãy thay `saved = cache;` bằng `saved = Row { version: 42, key: 6, body: "blue" };`. Chạy lại trình thông dịch. Hai dòng đầu tiên được in ra trông y hệt như trong lần chạy đạt. Khẳng định kỳ vọng `Reuse(42)` giờ đây thất bại.

Hàng còn tồn tại mang khóa của yêu cầu trước đó. Khi khóa 7 đến lại, `retry` đi theo nhánh đầu tiên và đề xuất `Append(43)`. Ngay cả một trình đọc mới kiểm tra phiên bản và nội dung cũng sẽ bỏ sót khóa bị mất. Đây là lý do cần cam kết bản ghi của yêu cầu cùng với kết quả của nó.

Khôi phục lại phép gán và thử xóa hẳn `ack = true;`. Cả ba lần gọi `probe` đều hoàn tất. Lệnh `assert(ack)` cuối cùng thất bại. Khẳng định cuối cùng đó kiểm tra nhánh thành công cụ thể trong chương trình này. Một cận trên cho thời gian mà máy khách thực tế phải chờ sẽ cần một bài kiểm thử riêng.

## Một khai báo kiến trúc xác lập được điều gì? {#what-the-compiler-actually-checks}

Hai thay đổi trên liên quan đến thứ tự thao tác và nội dung của một hàng. Bạn có thể thực hiện cả hai trong khi vẫn giữ nguyên quyền ghi y như cũ. Để thấy phạm vi của một [kiểu kiến trúc](/vi/docs/architecture-types/primitives), hãy lưu riêng khai báo sau thành `publisher.vr`.

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

Trong mảng `modules`, hãy tìm `example.publisher`. Cờ `annotated` của nó mang giá trị true, và `shape.requires` ghi nhận quyền ghi vào cơ sở dữ liệu có tên `versions`. Tệp này vượt qua kiểm tra dù không hề có bất kỳ phần triển khai trình ghi nào.

Đổi `Lifecycle.Definition` thành `Lifecycle.Theorem("1.0")` và chạy lại lệnh. Trình kiểm tra báo cáo `CveIncomplete`. Vòng đời đó đòi hỏi một chứng nhân kiến tạo (constructive witness), một chiến lược kiểm chứng và một tạo tác thực thi được. Chỉ thay đổi nhãn không cung cấp bất kỳ yếu tố nào trong số đó. Bạn vẫn cần chỉ rõ thuộc tính nào của trình ghi mà bằng chứng phải xác lập.

## Ngắt một trình ghi thực tế tại đâu? {#the-direction-less-annotation-stronger-correspondence}

Trong mô hình, một phép gán đơn lẻ giúp toàn bộ hàng có thể khôi phục được. Trong một bài kiểm thử lưu trữ thực tế, hãy xác định thao tác mà hợp đồng của nó hứa hẹn kết quả đó cho sự cố bạn quan tâm. Tạm dừng trình ghi ở cả hai phía của thao tác đó. Ghi lại bất kỳ phản hồi nào ở bên ngoài trình ghi, ngắt nó đi, sau đó mở một trình đọc mới để kiểm tra phiên bản, nội dung và quyết định thử lại. Hãy bao gồm cả một lần chạy làm mất phản hồi sau khi cam kết.

Ví dụ này không bao giờ gọi `fsync` hay ghi tệp. Việc khởi động lại một tiến trình có thể vẫn giữ nguyên các thao tác ghi nằm trong bộ nhớ đệm của hệ điều hành. Một khẳng định về tình huống mất điện cần một môi trường kiểm thử có thể loại bỏ các thao tác ghi chưa được xả xuống đĩa (unflushed writes). Và một khi các chỉnh sửa sau đó được cho phép, việc chỉ giữ khóa yêu cầu gần nhất sẽ không còn đủ để nhận diện các lần thử lại cũ hơn.

[Ví dụ về cổng](/vi/blog/verum-examined) cho thấy cách một hợp đồng có vẻ hợp lý vẫn có thể chấp nhận một hàm vô dụng. [Bài viết tiếp theo](/vi/blog/ai-agents-tests-and-proofs) đặt câu hỏi điều gì mà người đánh giá vẫn có thể bỏ sót ngay cả sau khi đã kiểm tra mọi giá trị trả về.
