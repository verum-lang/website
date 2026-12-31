---
sidebar_position: 27
title: storage
description: "Hệ thống con lưu trữ đối tượng độc lập với backend — giao thức ObjectStore, siêu dữ liệu và tùy chọn yêu cầu, phân loại StorageError, bộ điều hợp MemoryObjectStore an toàn luồng và máy khách SigV4 tương thích S3."
status: partial
status_detail: "Các kiểu giao thức ObjectStore, bộ điều hợp trong bộ nhớ MemoryObjectStore, hành vi máy khách S3 và các vector ký SigV4 được bao phủ dưới trình thông dịch trên core-tests/storage/{types,memory,s3/client,s3/signing}; tích hợp S3 từ xa trực tiếp và tính tương đương AOT gốc vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/vi/docs/stdlib/storage"
---

# `core.storage` — Lưu trữ đối tượng {#core-storage-object-storage}

`core.storage` cung cấp một giao diện lưu trữ đối tượng độc lập với backend ở **Ring 5 (domain)** bao gồm các thao tác đơn lượt `put`, `get`, `head`, `delete`, liệt kê phân trang theo con trỏ tiếp nối `list`, kiểm tra sẵn sàng bucket `head_bucket`, và ký URL giới hạn thời gian cục bộ `presign`.

Mã ứng dụng lập trình theo giao thức `ObjectStore` và chọn một bộ điều hợp cụ thể tại thời điểm khởi tạo — hoặc `MemoryObjectStore` an toàn luồng không cần mạng (`core.storage.memory`, được tái xuất ở gốc), hoặc `S3Client<C>` trong `core.storage.s3` cho AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2 và các cổng tương thích S3 khác.

Gắn kết các kiểu giao thức, hàm tạo tùy chọn và `MemoryObjectStore` từ gốc (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`) và các nguyên thủy máy khách/ký S3 từ `core.storage.s3` hoặc `core.storage.s3.signing`.

## Bắt đầu nhanh {#quick-start}

### Tùy chọn đối tượng thuần và trình dựng cấu hình S3 (chạy được không cần bucket) {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### Tải lên, tải xuống và ký trước URL với `S3Client` {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. Xác minh khả năng truy cập bucket và thông tin xác thực khi khởi động.
    store.head_bucket().await?;

    // 2. Tải lên với tiền điều kiện chỉ tạo mới và siêu dữ liệu người dùng không phân biệt hoa thường.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Tải xuống theo dải byte (độ lệch byte bao gồm cả hai đầu mút).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL GET được ký trước SigV4 cục bộ đồng bộ (hợp lệ trong 15 phút).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Phân trang với `list()` {#paginating-list}

Duyệt mọi trang dưới một tiền tố bằng cách truyền lại `page.next_token` vào `ListOptions.continuation_token` cho tới khi gặp `Maybe.None`:

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## Chọn API lưu trữ đối tượng {#choosing-an-object-storage-api}

| Nhu cầu | API | Ghi chú |
| --- | --- | --- |
| Logic ứng dụng độc lập với backend trên các blob và tiền tố | Giao thức `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Tách rời mã nghiệp vụ khỏi mọi bộ điều hợp đám mây hoặc kiểm thử cụ thể |
| Kiểm thử đơn vị và tích hợp nhanh, tất định không cần I/O mạng | `MemoryObjectStore` (`core.storage`) | Bộ điều hợp trong bộ nhớ an toàn luồng triển khai đầy đủ bề mặt `ObjectStore` |
| Các bucket AWS S3, MinIO, Cloudflare R2, Backblaze B2 hoặc Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP thuần Verum + ký SigV4; hỗ trợ điểm cuối kiểu đường dẫn và kiểu máy chủ ảo |
| Tải lên/tải xuống trực tiếp có giới hạn thời gian từ trình duyệt hoặc máy khách không qua proxy | `store.presign(&key, &presign_options_get(ttl))` | Sinh URL SigV4 cục bộ đồng bộ với cận TTL tường minh |
| Tệp POSIX/Windows cục bộ hoặc bảng quan hệ có cấu trúc | [`core.io`](/vi/docs/stdlib/io) / [`core.database`](/vi/docs/stdlib/database) | Ưu tiên I/O hệ thống tệp cho đĩa cục bộ và Spindle cho dữ liệu SQL giao dịch |

## Bố cục mô-đun {#module-layout}

| Mô-đun | Thành phần xuất khẩu |
| --- | --- |
| `core.storage` | Tái xuất ở gốc gồm `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, các tùy chọn, `ListPage` và các hàm tạo mặc định. |
| `core.storage.types` | Định nghĩa giao thức, các vật mang siêu dữ liệu, bộ dựng tùy chọn có xác thực và `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — bộ điều hợp `ObjectStore` an toàn luồng (`Mutex`, `Send`, `Sync`), không cần mạng. |
| `core.storage.s3` | Tái xuất `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` và `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` và phần triển khai `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` và tái xuất `AwsCredentials` (từ `core.security.aws_credentials`). |

## Giao thức `ObjectStore` {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign là hàm đồng bộ"}
Sáu phương thức của `ObjectStore` thực hiện I/O mạng và là `async fn`, trong khi `presign` là một `fn` **đồng bộ**: nó tính toán URL đã ký có giới hạn thời gian ngay tại chỗ bằng SHA-256 và HMAC-SHA-256 mà không cần khứ hồi mạng.
:::

- `put` tải lên một `List<Byte>` đã đệm trong một yêu cầu duy nhất.
- `delete` mang tính lũy đẳng và thành công ngay cả khi khóa không tồn tại.
- `head_bucket` thăm dò sự tồn tại của bucket và thông tin xác thực (phù hợp cho kiểm tra sẵn sàng khi khởi động).

## Siêu dữ liệu và tùy chọn yêu cầu {#metadata-and-request-options}

### `UserMetadata` và `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` dẫn xuất `Eq` và `Debug` (cùng `Clone` thủ công) và chuẩn hóa các khóa siêu dữ liệu bằng tra cứu chữ thường ASCII: `insert("Owner", "a")` theo sau bởi `insert("OWNER", "b")` sẽ cập nhật cùng một mục.

| Kiểu / Phương thức | Chữ ký | Mô tả |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Tạo một ánh xạ siêu dữ liệu rỗng không phân biệt hoa thường. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Lưu `value` dưới khóa `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Tra cứu không phân biệt hoa thường. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Mượn ánh xạ khóa-giá trị đã chuẩn hóa. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Xác thực `content_length >= 0` (từ chối giá trị âm bằng `StorageError.Backend`). |
| Các hàm truy cập `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Mượn hoặc đọc các trường siêu dữ liệu đã lưu (`@derive(Eq, Clone, Debug)`). `last_modified()` trả về `Maybe.None` khi phản hồi dịch vụ không mang theo dấu thời gian sửa đổi (chẳng hạn một thao tác `put` chỉ ghi). Hãy coi `etag` là một token backend mờ đục. |

### Các kiểu tùy chọn và phân trang {#option-types-and-pagination}

| Kiểu | Hàm tạo / Phương thức | Các trường & ràng buộc |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Công khai: `content_type` (mặc định `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (chỉ tạo mới `If-None-Match: *`), `if_match_etag: Maybe<Text>` (ghi đè kiểm soát đồng thời lạc quan). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Riêng tư: `range` (yêu cầu `0 <= start <= end_inclusive`, nếu không trả về `InvalidOptions`); công khai: `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Công khai: `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; riêng tư: `max_keys: Int { >= 1, <= 1000 }` (ngoài phạm vi trả về `InvalidOptions`). |
| `ListPage` | *(literal bản ghi)* | Công khai: `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` khi danh sách đã hết). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Công khai: `method: PresignMethod`, `extra_query: Map<Text, Text>`; riêng tư: `expires_seconds: Int { >= 1, <= 604800 }` (1 giây đến 7 ngày). |

Phân trang chuyển tiếp trực tiếp `previous.next_token` vào `ListOptions` kế tiếp:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Phân loại lỗi {#error-taxonomy}

`StorageError` triển khai `Display`, `Debug`, `Clone`, `PartialEq`, và `Eq` (bằng cấu trúc trên tất cả biến thể và tải trọng):

| Biến thể | Tải trọng | Ý nghĩa |
| --- | --- | --- |
| `NotFound` | `(Text)` | Đối tượng hoặc bucket không tồn tại (S3 HTTP 404 trên `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Lỗi ủy quyền hoặc thông tin xác thực (S3 HTTP 403 trên `put`, `head_bucket`). |
| `Network` | `(Text)` | Lỗi tầng truyền tải hoặc `HttpClient`. |
| `InvalidKey` | `(Text)` | Khóa vi phạm ràng buộc đặt tên của backend. |
| `InvalidOptions` | `(Text)` | Dải byte, `max_keys`, `expires_seconds`, URL điểm cuối hoặc tên bucket không hợp lệ. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Tải trọng vượt quá giới hạn đơn yêu cầu của backend. |
| `Conflict` | `(Text)` | Tiền điều kiện thất bại (S3 HTTP 409 hoặc 412 trên `put` có điều kiện). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Sai lệch mã kiểm tra toàn vẹn. |
| `Backend` | `(Text)` | Lỗi HTTP chưa ánh xạ, lỗi ký, độ dài âm hoặc phản hồi XML sai định dạng. |

## Bộ điều hợp trong bộ nhớ (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` cung cấp một bộ điều hợp `ObjectStore` an toàn luồng (`Mutex`, `Send`, `Sync`), không cần mạng cho lưu trữ trong một tiến trình, phát triển cục bộ và kiểm thử ngoại tuyến tất định đối với mã tổng quát `S: ObjectStore`.

- **Tiền điều kiện & ETag:** `put` từ chối khóa rỗng bằng `StorageError.InvalidKey`, thực thi `if_none_match` (chỉ tạo mới) và `if_match_etag` (kiểm soát đồng thời lạc quan) bằng `StorageError.Conflict`, tính toán ETag dạng hex SHA-256 tất định, ghi nhận dấu thời gian `last_modified` kiểu `Rfc3339Time` theo UTC, và bảo toàn `UserMetadata` không phân biệt hoa thường.
- **Dải byte & GET có điều kiện:** `get` thực thi `if_none_match` có điều kiện (`Conflict` khi ETag khớp) và các dải byte bao gồm cả hai đầu mút theo RFC 7233 (`with_range(start, end_inclusive)`), báo cáo độ dài đầy đủ của đối tượng trong `ObjectMetadata.content_length()`.
- **Phân trang & phân cấp:** `list` trả về các khóa theo thứ tự từ điển, hỗ trợ `prefix`, gộp các tiền tố phân cấp dưới `delimiter` thành `common_prefixes` đã loại trùng, và phân trang bằng `max_keys` cùng `continuation_token` / `next_token`.
- **Ký trước URL & vòng đời:** `presign` đồng bộ phát ra `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (cộng với các tham số `extra_query` đã sắp xếp). Các phương thức tiện ích bao gồm `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` và `Debug`.

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## Bộ điều hợp tương thích S3 và SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` và `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Mục | Chữ ký | Mô tả |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Thông tin xác thực IAM dài hạn (`Debug` kết xuất `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Gắn token phiên STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Mượn access key ID. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Dựng cấu hình S3 mặc định định địa chỉ kiểu virtual-hosted (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Bật định địa chỉ kiểu path-style (`<endpoint>/<bucket>/<key>`) cho MinIO hoặc các cổng S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Khởi tạo bộ điều hợp `ObjectStore` được nâng đỡ bởi `http`. |

Khóa đối tượng được truyền dưới dạng văn bản thô: `S3Client` mã hóa phần trăm các byte UTF-8 một lần, giữ nguyên dấu phân tách `/`, mã hóa ký tự `%` nguyên văn thành `%25`, và áp dụng chính xác cùng một authority và đường dẫn chuẩn tắc cho cả URL yêu cầu đi lẫn chữ ký SigV4. Khi tải lên, các mục `UserMetadata` được gửi kèm tiền tố tiêu đề `x-amz-meta-`; khi `get` và `head`, các tiêu đề phản hồi `x-amz-meta-*` được tách tiền tố và khôi phục vào `ObjectMetadata.user_metadata()`.

Siêu dữ liệu phản hồi bảo toàn các giá trị chính thức từ dịch vụ: tiêu đề `Last-Modified` được phân tích nghiêm ngặt theo chuẩn dấu thời gian IMF-fixdate RFC 9110/7231 (từ chối ngày tháng không hợp lệ bằng `StorageError.Backend`, và trả về `Maybe.None` khi vắng mặt—chẳng hạn trên các phản hồi `put` chỉ ghi—mà không tự tạo thời gian đồng hồ cục bộ). `head` yêu cầu một tiêu đề `Content-Length` hợp lệ để phân biệt trường hợp thiếu độ dài với đối tượng không byte, và các phản hồi `get` theo dải `206 Partial Content` phân tích `Content-Range` để báo cáo tổng độ dài đầy đủ của đối tượng thay vì độ dài của lát cắt.

### Ký AWS Signature V4 cấp thấp (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Đối với các yêu cầu AWS REST tùy chỉnh bên ngoài `ObjectStore`, hãy gọi trực tiếp các hàm trợ giúp SigV4 (được xác minh đối chiếu với các vector kiểm thử [xác thực qua header](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) và [xác thực qua query](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html) của AWS):

| Mục | Chữ ký | Ghi chú |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Yêu cầu một mục `"host"` viết thường trong `req_headers` và dấu thời gian UTC `YYYYMMDDTHHMMSSZ`. Tạo ra `authorization`, `x-amz-date`, `x-amz-content-sha256`, và tùy chọn `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Kiểm tra hoặc gộp các tiêu đề đã ký vào một ánh xạ tiêu đề đi. |
| `presign` *(tái xuất dưới tên `sigv4_presign` trong `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Tính toán các tham số truy vấn SigV4 (`UNSIGNED-PAYLOAD`, ký `host`) hợp lệ trong `1..=604800` giây. |

## Các giới hạn hiện tại {#current-limitations}

- **`put` một lượt:** `S3Client.put` đệm toàn bộ `List<Byte>` trong một yêu cầu HTTP `PUT`; tải lên nhiều phần (multipart upload) chưa được cài đặt.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata`, và xác thực tùy chọn được bao phủ dưới trình thông dịch. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — bộ điều hợp `ObjectStore` trong bộ nhớ an toàn luồng được bao phủ dưới trình thông dịch trên các tiền điều kiện, ETag SHA-256, dải byte, phân trang tiền tố/dấu phân tách và ký trước URL. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — các vector tiêu đề SigV4, presigned GET, phiên STS PUT, và đầu vào không hợp lệ được bao phủ dưới trình thông dịch. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — định địa chỉ đích S3, mã hóa khóa, ký yêu cầu, và hành vi bộ điều hợp `ObjectStore` được bao phủ dưới trình thông dịch. |

## Hợp đồng bộ điều hợp cho các backend mới {#adapter-contract-for-new-backends}

1. Đặt bộ điều hợp dưới `core/storage/<backend>/` cùng với `mod.vr` và cài đặt `ObjectStore`.
2. Ánh xạ các lỗi dịch vụ gốc sang các biến thể `StorageError`, sử dụng `StorageError.Backend(msg)` cho các lỗi không thể ánh xạ thay vì nuốt lỗi.
3. Bảo toàn phân trang dựa trên con trỏ tiếp nối thông qua `ListPage.next_token` (một lệnh gọi liệt kê backend cho mỗi lần gọi `list()` — không bao giờ đệm toàn bộ một bucket trong bộ nhớ).
4. Thêm một bộ kiểm thử hồi quy dưới `core-tests/storage/<backend>/` kiểm nghiệm cả phản hồi thành công lẫn phản hồi lỗi đối với một stub backend.

## Xem thêm {#see-also}

- [`core.net`](/vi/docs/stdlib/net) — `HttpClient`, `Request`, `Response`, và mã hóa phần trăm URL.
- [`core.security`](/vi/docs/stdlib/security) — `AwsCredentials` và các nguyên thủy mật mã.
- [`core.time`](/vi/docs/stdlib/time) — phân tích cú pháp `Rfc3339Time` và định dạng cơ bản ISO 8601.
- [`core.cache`](/vi/docs/stdlib/cache) — giao thức bộ nhớ đệm chia sẻ cùng kỷ luật bộ điều hợp.
- [`core.search`](/vi/docs/stdlib/search) — giao thức tìm kiếm chia sẻ cùng kỷ luật bộ điều hợp.
