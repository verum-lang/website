---
sidebar_position: 27
title: storage
description: "Hệ thống con lưu trữ đối tượng trừu tượng — giao thức ObjectStore cùng các bộ điều hợp cụ thể (hiện hỗ trợ tương thích S3; tương lai hỗ trợ GCS / Azure Blob / hệ thống tệp cục bộ)."
status: regression-only
locale: "vi"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/vi/docs/stdlib/storage"
---

# `core.storage` — Hệ thống con lưu trữ đối tượng trừu tượng {#core-storage-abstract-object-storage-subsystem}

`core.storage` cung cấp một giao diện kho lưu trữ đối tượng độc lập với backend
(theo phong cách S3: get / put / head / delete / list / presign). Bên sử dụng
lập trình theo giao thức `ObjectStore` và chọn một bộ điều hợp cụ thể
tại thời điểm khởi tạo.

Tuân theo cùng kỷ luật cấu trúc như `core.cache` và `core.search`:
các mối quan tâm ở mức giao thức (siêu dữ liệu đối tượng, lỗi, tùy chọn) nằm trong
`types.vr`; các bộ điều hợp ủy quyền cho mã đặc thù của từng engine (`core.storage.s3`
cho mọi backend tương thích S3: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; các bộ điều hợp tương lai cho GCS, Azure Blob,
hệ thống tệp cục bộ).

## Bố cục {#layout}

| Tệp | Nội dung |
|---|---|
| `mod.vr` | tái xuất (re-exports) |
| `types.vr` | giao thức `ObjectStore` + mô hình Siêu dữ liệu / Lỗi / Tùy chọn |
| `s3/` | bộ điều hợp tương thích S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Siêu dữ liệu đối tượng và tùy chọn yêu cầu {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
trả về `Result<ObjectMetadata, StorageError>`. Một backend cung cấp số byte lớn hơn
hoặc bằng không và thời gian sửa đổi `Rfc3339Time`. Bên gọi đọc chúng bằng
`content_length()` và `last_modified()`. Các hàm truy cập khác gồm `key()`,
`content_type()`, `etag()` và `user_metadata()`. Hãy xem ETag là một giá trị mờ
do backend cung cấp.

Thao tác liệt kê S3 đọc kích thước và thời gian sửa đổi từ dịch vụ. PUT, GET
và HEAD hiện báo cáo đồng hồ phía client làm thời gian sửa đổi. Thao tác GET theo phạm vi
báo cáo số byte của phần thân phản hồi. HEAD báo cáo bằng không khi dịch vụ
bỏ qua Content-Length.

`UserMetadata` lưu trữ các giá trị văn bản dưới các tên không phân biệt chữ hoa chữ thường ASCII.
`insert("Owner", "first")` và `insert("OWNER", "second")` trỏ tới cùng một
mục. Dùng `get(&name)` để tra cứu hoặc `as_map()` để duyệt chỉ đọc.
Bộ điều hợp S3 tự động thêm tiền tố `x-amz-meta-` khi tải lên.

| Yêu cầu | Khởi tạo và ràng buộc |
|---|---|
| PUT | `put_options_default()` chọn `application/octet-stream`. Đặt `content_type`, `user_metadata`, `if_none_match` cho thao tác ghi chỉ tạo mới, hoặc `if_match_etag` cho thao tác ghi đè có điều kiện. |
| GET | `get_options_default()` yêu cầu toàn bộ đối tượng. `with_range(start, end_inclusive)` chấp nhận `0 <= start <= end_inclusive` và trả về một `Result`. Đọc phạm vi bằng `byte_range()` và đặt `if_none_match` cho điều kiện ETag. |
| LIST | `ListOptions.new(max_keys)` chấp nhận từ 1 đến 1000. Các trường tùy chọn là `prefix`, `delimiter` và `continuation_token`. `max_keys()` đọc lại giới hạn. |
| Presign | `PresignOptions.new(method, expires_seconds)` chấp nhận từ 1 đến 604800 giây. Các phương thức gồm `Get`, `Put`, `Head` và `Delete`. `presign_options_get(seconds)` trả về cùng kết quả đã kiểm tra cho GET. Các tham số truy vấn ghi đè đi vào `extra_query`. |

`ListPage.objects` chứa siêu dữ liệu đối tượng và `ListPage.common_prefixes`
chứa các nhóm được chọn bởi ký tự phân tách. Truyền lại `next_token` mờ
ở lần gọi tiếp theo. `None` kết thúc quá trình liệt kê.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Lỗi lưu trữ {#storage-errors}

`StorageError.InvalidOptions` mang lý do khiến phạm vi, kích thước trang
hoặc thời hạn không hợp lệ bị từ chối. Độ dài đối tượng âm từ bộ điều hợp tạo ra
`StorageError.Backend`. Các trường hợp khác gồm `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` và
`ChecksumMismatch { expected, computed }`. S3 ánh xạ HTTP 409 và 412 trên
thao tác PUT có điều kiện thành `Conflict`.

## Giao thức ObjectStore {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` đệm một `List<Byte>` trong một yêu cầu duy nhất. `delete` có tính lũy đẳng trên
S3. `head_bucket` gửi yêu cầu kiểm tra mức độ sẵn sàng ở cấp bucket. `presign` tính toán
URL giới hạn thời gian cục bộ bằng SHA-256 và HMAC-SHA-256.

Khởi tạo S3 client bằng `s3_config(endpoint, region, bucket, credentials)`
và `s3_client(config, http)`. Mặc định đặt tên bucket vào trong hostname.
Dùng `config.with_path_style(true)` để đặt bucket vào trong đường dẫn cho
gateway. Khóa đối tượng là văn bản thô. Client mã hóa các byte UTF-8 của chúng,
giữ nguyên dấu gạch chéo, và dùng đường dẫn cùng authority thu được cho cả
URL lẫn chữ ký của nó. Dấu phần trăm nguyên bản trong khóa được mã hóa thành
`%25`. Các thiết lập truyền tải thuộc về `HttpClient` được truyền vào.

Đối với các yêu cầu tùy chỉnh, `core.storage.s3.signing.sign_request` trả về
`SignedHeaders`. Dùng `as_map()` để kiểm tra hoặc `apply_to(&mut headers)`
để đính kèm chúng. Cung cấp header `host` viết thường và dấu thời gian UTC ở
dạng `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` khởi tạo
thông tin xác thực. `with_session_token(token)` thêm STS token vào các đầu vào
ký. Chữ ký header và truy vấn được đối chiếu với các ví dụ S3 đã công bố. [Ví dụ header](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
và [ví dụ truy vấn](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — kiểm tra khởi tạo công khai, tra cứu siêu dữ liệu, phân trang và các đầu vào không hợp lệ. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — các vector kiểm thử cho header và presigned GET, PUT nhị phân có chữ ký phiên và đầu vào ký không hợp lệ; trạng thái kiểm kê là `unverified`. |

## Hợp đồng bộ điều hợp cho backend mới {#adapter-contract-for-new-backends}

1. Thêm `core/storage/<backend>/` cùng `mod.vr`.
2. Triển khai `ObjectStore` cho `<Backend>Adapter`.
3. Ánh xạ các lỗi gốc của backend → các biến thể `StorageError`. Dùng
   `StorageError.Backend(msg)` cho các trường hợp không ánh xạ được — không bao giờ
   nuốt lỗi âm thầm.
4. Hiển thị phân trang dựa trên token tiếp tục qua `ListPage.next_token`;
   một lần gọi liệt kê đầy đủ tới backend cho mỗi lần gọi `list()`. KHÔNG BAO GIỜ
   đệm toàn bộ tập khóa ở phía máy chủ.
5. Thêm bài kiểm thử hồi quy tại `core-tests/storage/<backend>/`
   kiểm tra toàn bộ bề mặt giao thức trên một stub backend
   trả về cả phản hồi thành công lẫn lỗi dịch vụ.
