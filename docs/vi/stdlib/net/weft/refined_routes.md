---
sidebar_position: 7
title: "Kiểm tra tham số đường dẫn"
description: "Kiểm tra tham số đường dẫn kiểu số nguyên và văn bản trong yêu cầu Weft và trả về phản hồi HTTP 400 khi giá trị không đạt kiểm tra."
locale: "vi"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "c2b2a858cfc1b3e9"
slug: "/vi/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

Một handler có thể kiểm tra hợp lệ một phân đoạn URL được bắt bằng `refined_path_int` hoặc `refined_path_text`. Cả hai hàm đều đọc một tham số có tên từ `WeftRequest` và trả về `Result<T, ExtractRejection>`. Bộ định tuyến điền sẵn các tham số đó khi khớp đường dẫn yêu cầu.

Mọi mục công khai trong `core.net.weft.refined_routes` cũng được tái xuất khẩu từ mô-đun tổng `core.net.weft`.

## Quy tắc số nguyên và văn bản {#integer-and-text-rules}

| Hàm khởi tạo | Chữ ký | Giá trị được chấp nhận |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Số nguyên thập phân có dấu nằm giữa `min` và `max`, bao gồm cả hai đầu mút. |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Khớp chính xác một phần tử trong `List<Text>` được cung cấp, bao gồm cả văn bản Unicode. |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | Từ một đến 64 ký tự chữ cái ASCII, chữ số hoặc dấu gạch nối (`[0-9a-zA-Z-]`). |

Dùng `refined_path_int(&req, &rule)` để lấy một `Int`. Dùng `refined_path_text(&req, &rule)` để lấy một `Text` được sở hữu. Mỗi trình trích xuất đọc yêu cầu thông qua một tham chiếu dùng chung.

```verum
mount core.net.weft.error.{ExtractRejection};
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.refined_routes.{int_between, refined_path_int, slug, refined_path_text};

fn user_id(req: &WeftRequest) -> Result<Int, ExtractRejection> {
    let rule = int_between("id", 2, 4);
    refined_path_int(req, &rule)
}

fn article_slug(req: &WeftRequest) -> Result<Text, ExtractRejection> {
    let rule = slug("slug");
    refined_path_text(req, &rule)
}
```

Với phần bắt có tên `id`, giá trị `02` trả về `Result.Ok(2)`. Phần bắt bị thiếu trả về `ExtractRejection.MissingParam(name)`. Cú pháp số nguyên không hợp lệ và các giá trị không thỏa mãn vị từ trả về `ExtractRejection.InvalidParam { name, value, expected }`. Cả hai lỗi từ chối đều triển khai `IntoResponse` và tạo ra mã trạng thái HTTP 400. Lỗi giữ nguyên cách viết ban đầu của phân đoạn, vì vậy `0005` xuất hiện dưới dạng `0005` trong thông điệp do `public_message()` trả về.

## Vị từ tùy chỉnh {#custom-predicates}

`PathRefinement.new(name: Text, expected: Text, check: fn(T) -> Bool)` lưu một vị từ có kiểu `fn(T) -> Bool`. Trình trích xuất truyền cho vị từ một giá trị được sở hữu. Một vị từ văn bản có thể giữ lại văn bản đó, và một lần trích xuất thành công sẽ trả về cách viết ban đầu. Hãy cung cấp một mô tả `expected` ngắn gọn cho thông điệp lỗi công khai.

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn even(n: Int) -> Bool { n % 2 == 0 }

fn even_id() -> PathRefinement<Int> {
    PathRefinement.new("id", "even integer", even)
}
```

Xem [bộ định tuyến](./router) để biết cách khớp đường dẫn và [tài liệu tham khảo handler](./handler) cho các trình trích xuất đường dẫn và truy vấn thông thường.
