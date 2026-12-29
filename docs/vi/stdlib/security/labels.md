---
sidebar_position: 12
title: "labels — thẻ phân loại thời gian chạy"
description: "Giá trị nhãn, phép so sánh luồng tường minh và API lớp bọc Labeled."
status: partial
status_detail: "Ring 5 (domain). core-tests/security/labels đạt dưới trình thông dịch, bao phủ các biến thể Label, khởi tạo Labeled, thứ tự flows_to và join; mức tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/security/labels"
canonicalSha256: "630f57a493af1335"
slug: "/vi/docs/stdlib/security/labels"
---

# `core.security.labels` — thẻ phân loại thời gian chạy {#core-security-labels-runtime-classification-tags}

**Ring 5 (`domain`) — Các thẻ phân loại luồng thông tin tại thời gian chạy**

`core.security.labels` ghép cặp các giá trị với thẻ phân loại và cung cấp các
hàm để so sánh và kết hợp những thẻ đó. Một nhãn là một giá trị tại thời gian
chạy: `Labeled<Text>` mang `Secret` và `Labeled<Text>` mang `Public` có cùng
một kiểu. Lớp bọc này không tự động ngăn thông tin đi tới nhật ký, phản hồi
hoặc các đầu ra khác.

## Khởi đầu nhanh {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
}
```

### Tóm tắt API {#api-summary}

| Ký hiệu | Chữ ký | Vai trò |
|---|---|---|
| `labeled` | `fn<T>(label: Label, value: T) -> Labeled<T>` | Gắn thẻ phân loại thời điểm chạy (`public label`, `public value`) |
| `flows_to` | `fn(lo: Label, hi: Label) -> Bool` | Kiểm tra thứ tự chuẩn tắc (`Public <= Internal <= Secret <= TopSecret`) hoặc `Custom { name }` trùng khớp |
| `join` | `fn(a: Label, b: Label) -> Label` | Cận trên đúng trên các nhãn chuẩn tắc (nhãn tùy chỉnh không so sánh được trả về `TopSecret`) |
| `combine` | `fn<T, U>(a: Labeled<T>, b: Labeled<U>, op: fn(T, U) -> T) -> Labeled<T>` | Áp dụng `op` lên dữ liệu và gắn thẻ kết quả bằng `join(a.label, b.label)` |

## Nhãn và thứ tự {#labels-and-ordering}

```verum
mount core.security.labels.{
    Label, Labeled, labeled, flows_to, join, combine,
};

public type Label is
    | Public
    | Internal
    | Secret
    | TopSecret
    | Custom { public name: Text };
```

`Label` cài đặt `PartialEq`, `Eq`, `Clone`, `Display` và `Debug`.
`flows_to(lo, hi)` trả về một `Bool` theo thứ tự chuẩn tắc sau:

```text
Public ⊑ Internal ⊑ Secret ⊑ TopSecret
```

Hàm này so sánh các thẻ; bên gọi tự quyết định cách sử dụng câu trả lời của
nó. Ví dụ, phép so sánh từ `Secret` tới `Public` trả về `false`, trong khi
phép so sánh ngược lại trả về `true`.

Một nhãn tùy chỉnh chỉ chảy tới một nhãn tùy chỉnh có cùng tên. Nó không chảy
tới hoặc xuất phát từ bất kỳ nhãn chuẩn tắc nào, kể cả `Public` và `TopSecret`.
Mô-đun không có API để khai báo thêm các quan hệ thứ tự. Nếu ứng dụng của bạn
cần một thứ tự khác, nó phải tự cài đặt và áp dụng chính sách đó riêng biệt.

## Lớp bọc `Labeled<T>` {#the-labeled-wrapper}

`Labeled<T>` phơi bày hai trường công khai: `public label: Label` và
`public value: T` (và `Label.Custom` phơi bày `public name: Text`).
Hãy dùng hàm nhà máy `labeled` để khởi tạo các giá trị gắn thẻ và `combine` để
lan truyền nhãn qua các phép toán hai ngôi; mã bên ngoài có thể kiểm tra
trực tiếp `x.label` và `x.value` khi phù hợp:

```verum
public fn labeled<T>(label: Label, value: T) -> Labeled<T>;

public fn combine<T, U>(
    a: Labeled<T>,
    b: Labeled<U>,
    op: fn(T, U) -> T,
) -> Labeled<T>;
```

`labeled` gắn thẻ được cung cấp mà không xác thực giá trị đó được thu thập
bằng cách nào. `combine` gọi `op` với hai giá trị thô, sau đó trả về kết quả
kèm theo các thẻ được kết hợp bởi `join`. Hàm gọi lại trả về `T`, vì vậy
`combine` không phải là phép chuyển đổi tổng quát từ `Labeled<T>` sang `Labeled<U>`.

Hàm gọi lại là một hàm thông thường. Việc lan truyền nhãn không hạn chế tác
dụng phụ của nó hay ngăn nó làm lộ các đối số của mình. Hãy rà soát hành vi
của hàm gọi lại và các thao tác xuất ở bất cứ nơi nào tính bí mật là quan
trọng; các nhãn thời điểm chạy mang siêu dữ liệu phân loại tường minh thay
vì cơ chế cô lập luồng thông tin tại thời điểm biên dịch.

## So sánh và kết hợp thẻ {#comparing-and-combining-tags}

```verum
public fn flows_to(lo: Label, hi: Label) -> Bool;
public fn join(a: Label, b: Label) -> Label;
```

| Đầu vào | Kết quả `join` |
|---|---|
| Hai nhãn chuẩn tắc | Nhãn cao hơn trong thứ tự chuẩn tắc |
| Các nhãn tùy chỉnh cùng tên | Nhãn tùy chỉnh đó |
| Các nhãn tùy chỉnh khác tên, hoặc một nhãn tùy chỉnh và một nhãn chuẩn tắc | `TopSecret` |

Đối với các nhãn chuẩn tắc, `join` tính cận trên đúng (least upper bound).
Giá trị dự phòng `TopSecret` cho các nhãn tùy chỉnh không so sánh được chỉ là
một giá trị trả về: `flows_to` vẫn từ chối một luồng từ nhãn tùy chỉnh tới
`TopSecret`. Đừng coi giá trị dự phòng này là bằng chứng rằng cả hai đầu vào
đều có thể chảy tới kết quả dưới một chính sách tùy chỉnh.

## Sử dụng nhãn trong ứng dụng {#using-labels-in-an-application}

Hãy dùng `Label` và `flows_to` cho các quyết định phân loại tường minh tại nơi
ứng dụng của bạn có sẵn các thẻ liên quan. Kiểm tra kết quả trước thao tác mà
bạn muốn thực thi chính sách; mô-đun không đi kèm các bộ chuyển đổi ghi nhật ký
hay tuần tự hóa có kiểm tra dựng sẵn, vì vậy việc thực thi chính sách vẫn
được giữ tường minh tại điểm gọi.

```verum
mount core.security.labels.{Label, Labeled, labeled, flows_to, join, combine};

fn main() {
    assert(flows_to(Label.Public, Label.Secret));
    assert(!flows_to(Label.Secret, Label.Public));

    let a: Labeled<Int> = labeled(Label.Internal, 10);
    let b: Labeled<Int> = labeled(Label.Secret, 20);
    let _sum: Labeled<Int> = combine(a, b, |x, y| x + y);

    let combined_tag = join(Label.Internal, Label.Secret);
    assert(flows_to(combined_tag, Label.TopSecret));
    print("labels: ok");
}
```

Hãy giữ bí mật tránh xa nhật ký và các phản hồi công khai thông qua chính mã
ứng dụng tạo ra những đầu ra đó. Việc tạo một `Labeled<T>` không khiến trình
ghi nhật ký tự theo dõi thẻ của nó, và một `Text` thông thường không trở
thành kiểu bị hạn chế tĩnh chỉ vì nó đã đi qua lớp bọc này.

Mô-đun không cung cấp thao tác `declassify(Labeled<T>)`, kiểm toán hạ cấp nhãn
tự động hay lệnh `verum analyze --label-lattice`. Các chú thích phân loại của
trình biên dịch là một cơ chế tách biệt; một trường `Label` tại thời gian chạy
không cấu hình chúng. Hãy xem
[các giới hạn năng lực](/vi/docs/stdlib/security/capabilities) trước khi dựa vào
chú thích để ủy quyền cho một thao tác.

## Mã nguồn và hướng dẫn liên quan {#source-and-related-guidance}

- [`core/security/labels.vr`](https://github.com/verum-lang/verum/blob/main/core/security/labels.vr)
  — khai báo và cài đặt của các hàm ở trên.
- [Hướng dẫn bảo mật](/vi/docs/guides/security) — thực hành bảo mật ứng dụng.
- [Vùng nhớ (Regions)](/vi/docs/stdlib/security/regions) — các API vùng nhớ và giới hạn.
