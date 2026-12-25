---
sidebar_position: 7
title: cache
description: "Hệ thống con bộ nhớ đệm trừu tượng — giao thức CacheBackend, mô hình giá trị và lỗi, các hàm trợ giúp định kiểu và bộ điều hợp Redis."
status: regression-only
locale: "vi"
canonicalId: "stdlib/cache"
canonicalSha256: "6f8fbade8891458c"
slug: "/vi/docs/stdlib/cache"
---

# `core.cache` — Hệ thống con bộ nhớ đệm trừu tượng {#core-cache-abstract-cache-subsystem}

`core.cache` cung cấp giao diện bộ nhớ đệm độc lập với phần phụ trợ (backend).
Bên sử dụng lập trình dựa trên giao thức `CacheBackend` và chọn một bộ điều hợp
cụ thể (hiện tại là `RedisCacheAdapter` trên `core.redis`) tại thời điểm khởi tạo.

Cách thiết kế này tách biệt *thứ bạn lưu đệm* (bề mặt giao thức) khỏi *nơi nó
tồn tại* (cài đặt phần phụ trợ), giúp mã nguồn của bên gọi luôn độc lập với
một kho lưu trữ cụ thể.

## Bố cục {#layout}

| Tệp | Nội dung |
|---|---|
| `mod.vr` | Các mục xuất lại công khai (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, các hàm trợ giúp định kiểu) |
| `types.vr` | Giao thức `CacheBackend`, mô hình giá trị/TTL/lỗi và các hàm trợ giúp tổng quát |
| `adapters/mod.vr` | Mô-đun bao trùm các bộ điều hợp |
| `adapters/redis.vr` | `RedisCacheAdapter` trên `core.redis` |

Kỷ luật hợp thành: các bộ điều hợp không cài đặt lại những mối quan tâm ở
tầng giao thức. Chúng ủy quyền cho phân hệ đa mục đích bên dưới (chẳng hạn như
`core.redis` đối với Redis) và chỉ phơi bày bề mặt có hình dạng `CacheBackend`.
Các phần phụ trợ bổ sung thuộc về `core/cache/adapters/<name>.vr` mà không yêu
cầu thay đổi ở phía bên gọi.

## Mô hình giá trị {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // tải trọng byte thô
    | TextValue(Text)                // chuỗi UTF-8 (thường là JSON)
    | Counter(Int)                   // bộ đếm đơn điệu — INCR/DECR nguyên tử
    | StringSet(List<Text>);         // tập hợp chuỗi (gắn thẻ / nhóm vô hiệu hóa)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // không hết hạn
    | Seconds(Int { >= 1 })          // hết hạn sau N giây
    | Millis(Int { >= 1 });          // độ chính xác đến mili-giây

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` cũng xuất ba hàm trợ giúp kiểm tra giá trị/TTL:

- `cache_value_kind(&CacheValue) -> Text` — trả về `"Bytes"`, `"TextValue"`,
  `"Counter"`, hoặc `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — trả về `Maybe.None` cho
  `Persistent`, làm tròn lên `Millis` thành số giây nguyên qua `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — trả về `Maybe.None` cho
  `Persistent` hoặc thời lượng tính bằng mili-giây trong trường hợp còn lại.

Lưu ý về độ trung thực của phần phụ trợ: trong `RedisCacheAdapter`, `set` mã hóa
`Bytes`, `TextValue` (UTF-8), và `Counter` (văn bản thập phân) thành các giá trị
chuỗi Redis, và `get` / `mget` trả về các giá trị đã lưu dưới dạng `CacheValue.Bytes`.
Việc truyền `CacheValue.StringSet` vào `RedisCacheAdapter.set` hoặc `set_if_absent`
sẽ trả về `CacheError.Encoding`; hãy sử dụng trực tiếp `core.redis.commands.sadd`
cho các tập hợp Redis.

## Mô hình lỗi {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // khóa vắng mặt hoặc đã hết hạn
    | Network(Text)                                          // khả năng kết nối tới phần phụ trợ
    | Encoding(Text)                                         // tuần tự hóa / giải tuần tự hóa
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // giá trị vượt quá giới hạn phần phụ trợ
    | InvalidKey(Text)                                       // khóa vi phạm ràng buộc phần phụ trợ
    | Backend(Text);                                         // lỗi chung đặc thù của phần phụ trợ
```

Một phần phụ trợ báo cáo kiểu được yêu cầu và kiểu đang lưu trữ trong hai
trường công khai `expected` và `found` của `CacheError.TypeMismatch`.
`RedisCacheAdapter` chuyển đổi `RedisError.TypeMismatch` với cả hai trường được
bảo toàn, ánh xạ trực tiếp `NotFound` và `Network`, và bọc các lỗi `Auth`,
`InvalidReply`, `RedirectLoop`, cùng `Backend` vào trong `CacheError.Backend`.

`Display` và `Debug` định dạng từng biến thể để ghi nhật ký.

## Giao thức CacheBackend {#cachebackend-protocol}

Mọi phần phụ trợ cụ thể đều cài đặt tám nguyên thủy `async` sau:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Nguyên thủy | Mục đích |
|---|---|
| `get(&self, key)` | Lấy giá trị theo khóa; trả về `Maybe.None` nếu vắng mặt hoặc đã hết hạn |
| `set(&self, key, value, ttl)` | Lưu giá trị kèm TTL; ghi đè mục nhập hiện có |
| `set_if_absent(&self, key, value, ttl)` | Chỉ lưu nếu khóa vắng mặt; trả về `true` khi đã lưu |
| `delete(&self, key)` | Xóa khóa; trả về số lượng khóa đã xóa (`0` hoặc `1`) |
| `mget(&self, keys)` | Lấy nhiều khóa; trả về một mục cho mỗi khóa theo đúng thứ tự yêu cầu |
| `incr_by(&self, key, delta)` | Tăng bộ đếm nguyên tử; khởi tạo ở `0` nếu vắng mặt |
| `expire(&self, key, ttl)` | Cập nhật TTL (`Persistent` xóa thời hạn); `false` nếu khóa vắng mặt |
| `ping(&self)` | Kiểm tra sức khỏe khứ hồi |

Các thao tác cấp cao hơn được cung cấp dưới dạng các hàm `async` tổng quát độc
lập trong `core.cache` (thay vì các phương thức mặc định của giao thức):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (thực hiện `get` rồi `delete` khi khóa tồn tại)

Khởi tạo `RedisCacheAdapter` (`core.cache.adapters.redis`) bằng
`from_client(client: RedisClient)` hoặc
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>`.
Lưu ý rằng `RedisCacheAdapter.set_if_absent` gọi `set_nx` rồi tới `pexpire`
khi có yêu cầu một TTL hữu hạn (hai lệnh Redis thay vì một lệnh `SET ... NX PX`
duy nhất).

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
|---|---|---|
| `mod.vr` | **chưa có tài liệu** | Chỉ xuất lại |
| `types.vr` | **chỉ kiểm thử hồi quy** | Giao thức, mô hình giá trị/lỗi và các hàm trợ giúp — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **chưa có tài liệu** | Ủy quyền cho `core.redis` |

## Hợp đồng bộ điều hợp cho phần phụ trợ mới {#adapter-contract-for-new-backends}

Để thêm phần phụ trợ `XYZ`:

1. Thêm tệp `core/cache/adapters/xyz.vr`.
2. Cài đặt `CacheBackend` cho `XyzAdapter`.
3. Ủy quyền cho `core.xyz` (phân hệ đa mục đích) xử lý các mối quan tâm
   ở tầng giao thức — gom kết nối (connection pooling), thử lại, che giấu thông tin nhạy cảm.
4. Chỉ phơi bày các phương thức có hình dạng `CacheBackend`.
5. Thêm một kiểm thử hồi quy dưới `core-tests/cache/xyz/` để kiểm tra
   đầy đủ bộ nguyên thủy dựa trên một stub phần phụ trợ.

Giao thức `CacheBackend` chính là ranh giới: bên gọi luôn tách rời khỏi
bộ điều hợp được chọn, và mỗi bộ điều hợp chỉ tập trung vào việc dịch các
lời gọi `CacheBackend` sang máy khách bên dưới của mình.
