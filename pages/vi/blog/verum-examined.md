---
id: "page:/vi/blog/verum-examined"
slug: "/vi/blog/verum-examined"
title: "Vì sao Verum chấp nhận cổng 0 ở nơi này nhưng lại từ chối ở nơi khác"
description: "So sánh hai lời gọi thư viện chuẩn, phát hiện lỗi tại giá trị 65535 và xem vì sao trình kiểm chứng có thể chấp nhận một hàm từ chối mọi cổng."
publishedAt: "2026-04-17"
authors: ["Verum Team"]
cover: { src: "/img/blog/verum-examined.svg", width: 960, height: 540 }
tags: ["scripting", "testing", "contracts", "verification"]
locale: "vi"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Vì sao Verum chấp nhận cổng 0 ở nơi này nhưng lại từ chối ở nơi khác {#verum-examined-making-program-intent-checkable}

[Blog Kỹ thuật Verum](/vi/blog) · 1 / 3 · *Xuất bản 2026-04-17 · Verum Team*

Giá trị 0 hoạt động ở một phần của thư viện chuẩn Verum nhưng lại thất bại ở một phần khác. Khởi tạo một địa chỉ socket IPv4 với cổng 0, bạn có thể đọc lại giá trị 0 đó. Truyền chính số nguyên ấy vào trình phân tích cấu hình shell, bạn sẽ nhận về lỗi. Vậy một bộ kiểm tra tính hợp lệ nên tuân theo cách nào?

Chúng ta muốn có một trường cấu hình chỉ định một **cổng cố định**. Điều đó cho ta một quy tắc chính xác. Chấp nhận mọi số nguyên từ 1 đến 65535 và từ chối mọi giá trị khác. Chúng ta sẽ so sánh một cài đặt nhỏ với thư viện, đưa vào một lỗi sai một chữ số và sau đó cung cấp cho trình kiểm chứng một cài đặt tệ hơn nhiều nhưng nó vẫn có thể chứng minh là đúng.

## Thao tác nào chấp nhận giá trị 0? {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) khởi tạo một địa chỉ. Miền giá trị của nó bao gồm số 0. [`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) nhận vào một số nguyên và trả về một `Result`. Cận dưới của nó là 1. Chúng ta có thể gọi cả hai hàm mà không cần mở socket.

Lưu đoạn mã này thành `ports.vr`. Dòng đầu tiên đặt tệp vào [chế độ script](/vi/docs/getting-started/script-mode), nhờ vậy các lời gọi có thể nằm cùng chỗ với các khai báo hàm.

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

Câu lệnh khẳng định (assertion) cho địa chỉ vượt qua. Trình thông dịch in ra các dòng sau và thoát thành công.

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

Tại sao lại truyền `expected` khi chúng ta đã có sẵn hai cài đặt để đối chiếu? Nếu cả hai vô tình cùng chấp nhận giá trị 0, chúng sẽ khớp với nhau và vi phạm quy tắc cấu hình. Mỗi câu lệnh khẳng định đối chiếu kết quả của mình với quyết định được ghi sẵn trong ca kiểm thử.

## Dòng cuối cùng trước khi câu lệnh khẳng định thất bại {#verification-results-have-different-meanings}

Chỉ riêng trong `valid_port`, hãy đổi `n < 65536` thành `n < 65535`. Chạy lại các lệnh tương tự. Cả hai biểu thức đều có kiểu `Bool`, nên `check` vẫn thành công. Trình thông dịch chạy đến cặp dòng này rồi dừng.

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

Câu lệnh khẳng định thứ hai trong `sample` thất bại và tiến trình thoát với mã lỗi 1. Dòng bị thiếu cho giá trị 65536 rất quan trọng khi đọc báo cáo kiểm thử. Trường hợp đó có mặt trong tệp, nhưng lần thực thi này chưa bao giờ chạy tới nó. Hãy khôi phục lại phép so sánh ban đầu.

## Yêu cầu chỉ ra đầu vào phá vỡ quy tắc {#types-and-contracts-make-requirements-inspectable}

Đặt vị từ này vào tệp riêng của nó, `policy.vr`. Viết [hậu điều kiện](/vi/docs/verification/contracts) bằng các giới hạn bao gồm cả hai đầu mút theo yêu cầu. Giữ cận trên loại trừ trong phần thân hàm.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

Báo cáo kiểm chứng hiển thị `1 proved`. Để tìm ra một vi phạm, trình kiểm chứng cần một số nguyên mà tại đó phần thân hàm và hậu điều kiện không khớp nhau. Trên tập số nguyên, giá trị lớn nhất nhỏ hơn hẳn 65536 là 65535. Ở đầu còn lại, số nguyên nhỏ nhất lớn hơn 0 là 1. Hai biểu thức đồng nhất với nhau trên toàn bộ khoảng giá trị cũng như bên ngoài khoảng đó.

Thực hiện chỉnh sửa tương tự trong phần thân của `policy.vr`, giữ nguyên `ensures`. Lần này `verify` thoát với trạng thái thất bại và đưa ra phản ví dụ sau.

```text
n = 65535
result = false
```

Trình kiểm chứng không nhận được danh sách cổng mẫu nào. Đầu vào của nó là một hàm và một mệnh đề về giá trị mà hàm đó trả về. Nếu hết thời gian chờ hoặc báo cáo không có nghĩa vụ chứng minh nào, mệnh đề đó sẽ vẫn chưa được giải quyết.

## Một hàm đã kiểm chứng nhưng từ chối mọi cổng {#packages-and-foundations-need-an-auditable-trust-boundary}

Một nhận xét duyệt mã nghe rất hợp lý là “hãy đảm bảo mọi cổng được chấp nhận đều nằm trong khoảng cho phép”. Hãy thử chính xác yêu cầu đó trong `weak.vr`.

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

Báo cáo một lần nữa ghi `1 proved`. Hãy đọc `!result || …` từ trái sang phải. Bất cứ khi nào hàm từ chối một cổng, vế đầu tiên đã đúng sẵn rồi. Không có đầu vào nào khiến vế thứ hai phải hoạt động cả.

Chỉ thay thế `!result ||` bằng `result ==` và kiểm chứng lại tệp. Với quy tắc hai chiều ban đầu, lần chạy của chúng tôi tìm ra `n = 1` và `result = false`. Bất kỳ số nguyên nào trong khoảng cho phép đều sẽ làm lộ ra cùng một lỗi này.

## Nên giữ lại gì trong bộ kiểm thử? {#dependencies-computation-and-architecture-answer-different-questions}

Hãy giữ lại trường hợp giá trị 0 bên cạnh hai lời gọi thư viện. Nó ghi nhận API nào khớp với trường cấu hình này. Hãy giữ lại trường hợp 65535 vì nó phân biệt hai cận trên. Và khi duyệt một hợp đồng mới, hãy thử thay phần thân hàm bằng một hằng số. Nếu chứng minh vẫn vượt qua, hãy kiểm tra xem bạn đã viết xuống chiều nào của yêu cầu.

Chứng minh cho `policy.vr` bao phủ vị từ trên số nguyên. Đoạn script kiểm tra trình phân tích trên bảy đầu vào. Không bài thử nào trong số đó phân tích một chuỗi cấu hình hay thử gắn kết (bind) một địa chỉ. Một bước kiểm tra triển khai vẫn cần thử thao tác bind thực tế và xử lý trường hợp cổng đang bận.

[Bài viết tiếp theo](/vi/blog/architecture-as-types) đặt câu hỏi khi nào một bên ghi có thể xác nhận một thay đổi. [Bài thứ ba](/vi/blog/ai-agents-tests-and-proofs) xem xét một thay đổi giữ nguyên mọi đầu ra nhưng lại phá vỡ một điều kiện tại lời gọi.
