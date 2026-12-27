---
sidebar_position: 7
title: "Kiểm tra tham số đường dẫn"
description: "Trích xuất tham số đường dẫn kiểu số nguyên và văn bản có kiểm tra vị từ với PathRefinement<T>, các hàm tạo quy tắc dựng sẵn và tự động từ chối bằng HTTP 400."
status: unverified
status_detail: "PathRefinement<T>, các hàm tạo quy tắc và refined_path_int/refined_path_text đã được triển khai trong core.net.weft.refined_routes; chưa có hàng tuân thủ riêng cho mô-đun con này trong INVENTORY.md."
locale: "vi"
canonicalId: "stdlib/net/weft/refined_routes"
canonicalSha256: "410390ccd4816bc9"
slug: "/vi/docs/stdlib/net/weft/refined_routes"
---

# `core.net.weft.refined_routes` {#core-net-weft-refinedroutes}

`core.net.weft.refined_routes` kiểm tra các phân đoạn đường dẫn URL được bắt từ `WeftRequest` đối chiếu với các vị từ định kiểu trước khi mã miền thực thi. Mọi mục công khai đều được tái xuất từ mô-đun bao quát `core.net.weft`.

## Bắt đầu nhanh {#quick-start}

Khởi tạo các quy tắc đường dẫn có thể tái sử dụng cho số nguyên, danh sách cho phép, slug và vị từ tùy chỉnh bằng `PathRefinement<T>`:

```verum
mount core.net.weft.refined_routes.{PathRefinement, int_between, slug, text_one_of};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn main() {
    let version_rule = int_between("version", 1, 5);
    let env_rule = text_one_of("env", ["dev", "staging", "prod"]);
    let slug_rule = slug("post");
    let bucket_rule = PathRefinement.new("bucket", "positive even integer", is_even_positive);
    let _ = (version_rule, env_rule, slug_rule, bucket_rule);
    print("weft refined_routes rules ok\n");
}
```

## Các hàm tạo quy tắc dựng sẵn {#built-in-rule-factories}

| Hàm tạo | Chữ ký | Giá trị được chấp nhận |
| --- | --- | --- |
| `int_between` | `int_between(name: Text, min: Int, max: Int) -> PathRefinement<Int>` | Số nguyên thập phân có dấu `min <= n <= max` (bao gồm cả hai đầu mút) |
| `text_one_of` | `text_one_of(name: Text, allowed: List<Text>) -> PathRefinement<Text>` | Phần tử khớp chính xác trong `allowed` (bao gồm cả văn bản Unicode) |
| `slug` | `slug(name: Text) -> PathRefinement<Text>` | 1 đến 64 chữ cái ASCII, chữ số hoặc dấu gạch nối (`[0-9a-zA-Z-]`) |

## Các hàm trích xuất {#extraction-functions}

```verum
public fn refined_path_int(
    req: &WeftRequest,
    rule: &PathRefinement<Int>,
) -> Result<Int, ExtractRejection>;

public fn refined_path_text(
    req: &WeftRequest,
    rule: &PathRefinement<Text>,
) -> Result<Text, ExtractRejection>;
```

Cả hai trình trích xuất đều mượn `&WeftRequest` và `&PathRefinement<T>`:

- Đối với đoạn bắt số nguyên như `02`, `refined_path_int` phân tích cú pháp văn bản thập phân và kiểm tra vị từ, trả về `Result.Ok(2)`.
- Tham số bị thiếu trả về `ExtractRejection.MissingParam(name)`.
- Cú pháp không phải số nguyên hoặc vị từ thất bại trả về `ExtractRejection.InvalidParam { name, value, expected }`, bảo toàn chính tả phân đoạn URL gốc (ví dụ `0005` trong `public_message()`).
- `ExtractRejection` triển khai `IntoResponse` và kết xuất cả hai biến thể thất bại thành HTTP `400 Bad Request`.

## Vị từ tùy chỉnh {#custom-predicates}

Định nghĩa các quy tắc đường dẫn đặc thù miền bằng `PathRefinement.new(name, expected, check)`:

```verum
mount core.net.weft.refined_routes.{PathRefinement};

fn is_even_positive(n: Int) -> Bool {
    n > 0 && (n % 2 == 0)
}

fn even_bucket_rule() -> PathRefinement<Int> {
    PathRefinement.new("bucket", "positive even integer", is_even_positive)
}
```

Trình trích xuất truyền một `T` thuộc sở hữu cho `check: fn(T) -> Bool` và trả về chính tả gốc đối với các đoạn bắt văn bản được chấp nhận. Hãy giữ `expected` ngắn gọn và an toàn với máy khách vì nó xuất hiện trong `ExtractRejection.public_message()`.

## Ví dụ máy chủ hoàn chỉnh {#worked-server-example}

Ví dụ hoàn chỉnh này đăng ký một tuyến đường tham số hóa trên `Router`, kiểm tra cả `:version` và `:slug` bên trong một `Handler`, chuyển đổi mọi `ExtractRejection` thành phản hồi HTTP 400, và gắn kết máy chủ với `WeftApp`:

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.refined_routes.{
    int_between, text_one_of, slug,
    refined_path_int, refined_path_text,
};
mount core.net.weft.response_ext.{resp_json};
mount core.net.weft.router.{Router};

type ArticleHandler is ();

implement Handler for ArticleHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let ver_rule = text_one_of("version", ["v1", "v2"]);
        let id_rule = int_between("org_id", 1, 1_000_000);
        let slug_rule = slug("slug");

        let version = match refined_path_text(&req, &ver_rule) {
            Result.Ok(v)    => v,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let org_id = match refined_path_int(&req, &id_rule) {
            Result.Ok(id)   => id,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let article_slug = match refined_path_text(&req, &slug_rule) {
            Result.Ok(s)    => s,
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };

        let body = f"{{\"version\":\"{version}\",\"org\":{org_id},\"slug\":\"{article_slug}\"}}";
        Result.Ok(resp_json(body))
    }
}

async fn run_article_server() -> Result<(), Text> {
    let router = Router.new()
        .route("/api/:version/orgs/:org_id/articles/:slug", Method.Get, ArticleHandler);

    let server = WeftApp.new(router).bind("127.0.0.1:8080")?;
    server.serve().await
}
```

## Xem thêm {#see-also}

- [Router](./router) — cú pháp mẫu đường dẫn (`:param`, `*wildcard`) và độ ưu tiên khớp.
- [Handler & trình trích xuất FromRequest](./handler) — `path_text`, `path_int`, `query_*` và `Json<T>`.
- [Mô hình lỗi](./error) — `ExtractRejection` và `IntoResponse`.
