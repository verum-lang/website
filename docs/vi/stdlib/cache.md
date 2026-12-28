---
sidebar_position: 7
title: cache
description: "Hệ thống con bộ nhớ đệm độc lập backend — giao thức CacheBackend, mô hình CacheValue và CacheTtl, các hàm trợ giúp bất đồng bộ định kiểu, bộ điều hợp LRU/TTL trong bộ nhớ MemoryCache và RedisCacheAdapter trên core.redis."
status: partial
status_detail: "core-tests/cache/types bao phủ CacheValue, CacheTtl và CacheError, và core-tests/cache/memory kiểm thử MemoryCache (tất cả tám nguyên thủy CacheBackend, loại bỏ theo LRU, hết hạn TTL đơn điệu và các hàm trợ giúp bất đồng bộ định kiểu) trên trình thông dịch; các lượt khứ hồi mạng trực tiếp của RedisCacheAdapter đòi hỏi một máy chủ Redis bên ngoài."
locale: "vi"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/vi/docs/stdlib/cache"
---

# `core.cache` — Hệ thống con bộ nhớ đệm trừu tượng {#core-cache-abstract-cache-subsystem}

`core.cache` định nghĩa một giao diện bộ nhớ đệm độc lập với phần phụ trợ (backend), được tách rõ ràng qua hai tầng ring:

- **`core.cache` và `core.cache.types`** nằm ở **Ring 3 (runtime)** — cung cấp giao thức `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` và các hàm trợ giúp bất đồng bộ tổng quát mà không phụ thuộc vào bất kỳ kho lưu trữ mạng cụ thể nào.
- **`core.cache.adapters`** nằm ở **Ring 5 (domain)** — gắn kết `CacheBackend` với các backend lưu trữ cụ thể: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (bộ nhớ đệm LRU trong bộ nhớ an toàn luồng + TTL đơn điệu, cũng được xuất lại từ `core.cache`) và `RedisCacheAdapter` trên [`core.redis`](/vi/docs/stdlib/redis).

Mã ứng dụng lập trình dựa trên `C: CacheBackend` và chọn một bộ điều hợp cụ thể lúc khởi động. Các bộ điều hợp không bao giờ tự triển khai lại cấu trúc khung đường truyền hay quản lý nhóm kết nối; chúng ủy quyền trực tiếp cho hệ thống con bên dưới.

## Bắt đầu nhanh {#quick-start}

### Các hàm trợ giúp giá trị và TTL thuần túy (chạy được không cần máy chủ) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### Hàm trợ giúp cache-aside tổng quát trên `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // Tính toán hoặc lấy từ bộ lưu trữ chính, sau đó lưu đệm trong 5 phút.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Bộ nhớ đệm trong bộ nhớ với `MemoryCache` (chạy được không cần máy chủ) {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### Kết nối `RedisCacheAdapter` và hạ tầng xuống `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text ghi các byte UTF-8; get_text giải mã cả TextValue lẫn UTF-8 Bytes.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Tăng bộ đếm nguyên tử qua CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Mượn RedisClient nền cho các lệnh chỉ có trên Redis như SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Chọn mẫu bộ nhớ đệm phù hợp {#choosing-a-caching-pattern}

| Nhu cầu | API | Ghi chú |
|---|---|---|
| Lưu đệm chuỗi UTF-8 hoặc tải trọng JSON | `get_text` / `set_text` với `CacheTtl` | Chấp nhận cả `TextValue` lẫn `Bytes` UTF-8 khi đọc |
| Lưu đệm khối dữ liệu nhị phân thô | `get_bytes` / `set_bytes` | Tránh chi phí phụ trội cho việc kiểm tra tính hợp lệ UTF-8 |
| Bộ đếm giới hạn tốc độ hoặc lượt truy cập nguyên tử | `cache.incr_by(&key, delta)` | Trả về bộ đếm `Int` có dấu đã cập nhật |
| Đọc một lần rồi xóa ngay (consume-and-evict) | `get_and_delete` | Hữu ích cho token dùng một lần hoặc bộ nhớ đệm nonce |
| Các lệnh Redis đặc thù theo backend (`SADD`, streams, pub/sub) | `cache.client()` + `core.redis.commands` | Hạ tầng xuống trực tiếp một cách gọn gàng mà không bỏ qua quản lý kết nối |

## Bố cục mô-đun {#module-layout}

| Mô-đun | Ring | Các thành phần xuất |
| --- | --- | --- |
| `core.cache` | 3 | Các mục xuất lại tại gốc gồm `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Giao thức, các định nghĩa giá trị/TTL/lỗi và các hàm trợ giúp bất đồng bộ tổng quát. |
| `core.cache.adapters` | 5 | Xuất lại `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | `MemoryCache` triển khai `CacheBackend` trong bộ nhớ an toàn luồng với LRU + TTL đơn điệu. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` triển khai `CacheBackend` trên `core.redis.RedisClient`. |

## Mô hình giá trị và TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` dẫn xuất `Eq`, `Clone` và `Debug`:

| Biến thể | Tải trọng | Công dụng điển hình |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Tải trọng nhị phân thô hoặc các byte cấp đường truyền do các kho hướng byte trả về. |
| `TextValue` | `(Text)` | Văn bản UTF-8 (ví dụ: JSON đã tuần tự hóa). |
| `Counter` | `(Int)` | Bộ đếm số nguyên có dấu đi kèm với `incr_by` nguyên tử. |
| `StringSet` | `(List<Text>)` | Các thành viên nhóm gắn thẻ hoặc vô hiệu hóa bộ nhớ đệm. |

`cache_value_kind(v: &CacheValue) -> Text` trả về `"Bytes"`, `"TextValue"`, `"Counter"` hoặc `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` dẫn xuất `Eq` và `Debug` và triển khai `Clone`. Các tải trọng số nguyên tinh chế (refined) từ chối thời hạn hết hiệu lực không dương:

| Biến thể | Tải trọng | Ý nghĩa |
| --- | --- | --- |
| `Persistent` | *(không có)* | Không hết hạn; tồn tại cho đến khi bị ghi đè hoặc loại bỏ. |
| `Seconds` | `(Int { >= 1 })` | Hết hạn sau ít nhất 1 giây. |
| `Millis` | `(Int { >= 1 })` | Hết hạn sau ít nhất 1 mili-giây. |

| Hàm trợ giúp | Chữ ký | Hành vi |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` cho `Persistent`; làm tròn lên `Millis(ms)` qua `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` cho `Persistent`; nhân `Seconds(s)` với `1000`. |

## Phân loại lỗi {#error-taxonomy}

`CacheError` triển khai `Display`, `Debug`, `Clone`, `PartialEq` và `Eq` (đẳng thức cấu trúc qua các biến thể và tải trọng):

| Biến thể | Trường / Tải trọng | Ý nghĩa |
| --- | --- | --- |
| `NotFound` | `(Text)` | Khóa không tồn tại hoặc đã hết hạn. |
| `Network` | `(Text)` | Không thể kết nối backend hoặc lỗi truyền tải. |
| `Encoding` | `(Text)` | Không thể mã hóa giá trị cho backend hoặc các byte đã lưu đệm không phải UTF-8 hợp lệ. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Loại giá trị lưu trữ không khớp với hàm trợ giúp định kiểu được yêu cầu hoặc kiểu khóa Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Giá trị vượt quá giới hạn kích thước của backend. |
| `InvalidKey` | `(Text)` | Khóa vi phạm ràng buộc đặt tên của backend. |
| `Backend` | `(Text)` | Lỗi backend tổng quát hoặc chưa được ánh xạ (lỗi xác thực, phản hồi sai định dạng, vòng lặp chuyển hướng). |

## Giao thức `CacheBackend` {#cachebackend-protocol}

Mọi backend cụ thể đều hiện thực tám nguyên thủy `async`:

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

| Nguyên thủy | Giá trị trả về khi thành công | Ngữ nghĩa |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` khi khóa vắng mặt hoặc đã hết hạn. |
| `set` | `()` | Lưu trữ hoặc ghi đè mục nhập với `ttl`. |
| `set_if_absent` | `Bool` | Chỉ lưu trữ nếu khóa chưa tồn tại; `true` khi và chỉ khi vừa được lưu mới. |
| `delete` | `Int` | Số lượng khóa đã xóa (`0` hoặc `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Một mục cho mỗi khóa được yêu cầu theo đúng thứ tự đầu vào. |
| `incr_by` | `Int` | Cộng nguyên tử thêm `delta` (khởi tạo các khóa chưa có ở `0`); trả về giá trị đếm mới. |
| `expire` | `Bool` | Cập nhật TTL (`Persistent` xóa thời hạn); `false` nếu khóa không tồn tại. |
| `ping` | `()` | Kiểm tra sức khỏe khứ hồi tới backend. |

## Các hàm trợ giúp bất đồng bộ định kiểu {#typed-async-helper-functions}

`core.cache` xuất năm hàm `async` độc lập tổng quát xây dựng trên `CacheBackend`:

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Chấp nhận cả `CacheValue.TextValue` lẫn `CacheValue.Bytes` là UTF-8 hợp lệ (nhờ đó các giá trị lưu qua `RedisCacheAdapter` khứ hồi trực tiếp). Trả về `CacheError.Encoding` nếu UTF-8 không hợp lệ và `CacheError.TypeMismatch` đối với `Counter` hoặc `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Trả về tải trọng `CacheValue.Bytes` hoặc `CacheError.TypeMismatch` cho mọi biến thể khác. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Bọc `value` trong `CacheValue.TextValue` và ủy quyền cho `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Bọc `value` trong `CacheValue.Bytes` và ủy quyền cho `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Gọi `c.get(key).await?` theo sau bởi `c.delete(key).await?` khi có mặt (hai thao tác riêng biệt, không phải lệnh `GETDEL` nguyên tử phía máy chủ). |

## Bộ điều hợp trong bộ nhớ (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (cũng được xuất lại trực tiếp từ `core.cache`) cung cấp một `CacheBackend` không mạng, an toàn luồng (`Send` + `Sync`) được hậu thuẫn bởi một `Mutex` với cơ chế hết hạn TTL theo đồng hồ đơn điệu (`Instant`) và loại bỏ theo LRU có dung lượng giới hạn tùy chọn.

| Thành phần | Chữ ký | Hành vi |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Tạo một bộ nhớ đệm trong bộ nhớ không giới hạn (`Default` ủy quyền tại đây). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Giới hạn các mục đang sống ở `max_entries` (panic nếu `< 1`); dọn sạch các mục đã hết hạn trước, sau đó loại bỏ mục được truy cập ít gần đây nhất. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Thu hồi các mục đã hết hạn và trả về số lượng hiện còn sống. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Trả về `Maybe.Some(cap)` khi có giới hạn hoặc `Maybe.None` khi không giới hạn. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Xóa ngay lập tức tất cả các mục đã hết hạn và trả về số mục đã được thu hồi. |
| `clear` | `fn clear(&self)` | Xóa toàn bộ các mục đang lưu trữ. |

`MemoryCache` bảo toàn chính xác các biến thể `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Gọi `incr_by` trên một mục còn sống không phải `Counter` sẽ trả về `CacheError.TypeMismatch { expected: "Counter", found }`, trong khi gọi `set_if_absent` trên một khóa đã hết hạn sẽ coi khóa đó như vắng mặt và thành công.

## Bộ điều hợp Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Thành phần | Chữ ký | Mô tả |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(trường riêng tư `inner: RedisClient`)* | Triển khai `CacheBackend` ủy quyền cho `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Bọc một `RedisClient` đã kết nối sẵn. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Kết nối qua `core.redis.connect_url(url).await` và bọc trong `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Mượn `RedisClient` nền cho các lệnh nằm ngoài `CacheBackend` (tập hợp, bảng băm, tập có thứ tự, luồng, pub/sub, kịch bản Lua). |

### Độ trung thực giá trị và các lưu ý với Redis {#redis-value-fidelity-and-caveats}

- **Mã hóa giá trị:** `set` và `set_if_absent` lưu trữ `Bytes`, `TextValue` (UTF-8) và `Counter` (văn bản thập phân) dưới dạng giá trị chuỗi Redis. `get` và `mget` luôn trả về `CacheValue.Bytes`; hãy dùng `get_text` để giải mã chuỗi UTF-8 một cách minh bạch.
- **Từ chối `StringSet`:** Truyền `CacheValue.StringSet` cho `RedisCacheAdapter.set` hoặc `set_if_absent` sẽ trả về `CacheError.Encoding`. Hãy dùng `adapter.client()` với `core.redis.commands.sadd` / `smembers` cho tập hợp Redis gốc.
- **TTL không nguyên tử trên `set_if_absent`:** `RedisCacheAdapter.set_if_absent` phát ra `SET ... NX` theo sau bởi `PEXPIRE` khi `ttl` hữu hạn (hai lệnh Redis thay vì một lệnh nguyên tử `SET ... NX PX` duy nhất). Nếu kết nối rớt giữa hai lệnh, khóa có thể tồn tại vĩnh viễn mà không có TTL.
- **Ánh xạ lỗi:** `RedisError.NotFound`, `Network` và `TypeMismatch { expected, found }` ánh xạ 1-1; `Auth`, `InvalidReply`, `RedirectLoop` và `Backend` ánh xạ sang `CacheError.Backend`.

### Chiếm giữ hợp đồng thuê phân tán và tra cứu hàng loạt {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` và `mget` hỗ trợ chiếm giữ hợp đồng thuê (lease) đơn giản và đọc hàng loạt trên bất kỳ `CacheBackend` nào:

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## Ngữ nghĩa đồng thời và bộ nhớ {#concurrency-and-memory-semantics}

- **Truy cập dùng chung:** `RedisCacheAdapter` ủy quyền cho `RedisClient`, vốn bảo vệ nhóm kết nối TCP nhàn rỗi của nó sau một `RwLock` và giới hạn các yêu cầu đang xử lý đồng thời bằng một `Semaphore`. Mọi phương thức `CacheBackend` đều nhận `&self`, cho phép dùng chung đồng thời qua các tác vụ bất đồng bộ.
- **Đầu vào dạng mượn:** Khóa (`&Text`), giá trị (`&CacheValue`) và thời hạn (`&CacheTtl`) được truyền qua tham chiếu được kiểm tra bởi CBGR để các lời gọi thất bại hoặc tra cứu chỉ đọc tránh chuyển giao quyền sở hữu không cần thiết.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Chỉ xuất lại tại gốc. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — bao phủ `CacheValue`, `CacheTtl`, `CacheError` và `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — bao phủ trình thông dịch cho tất cả tám phương thức `CacheBackend`, loại bỏ theo LRU, hết hạn TTL, các hàm trợ giúp bất đồng bộ định kiểu, `Send`/`Sync` và `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Bộ điều hợp mỏng ủy quyền cho `core.redis`. |

## Hợp đồng bộ điều hợp cho các backend mới {#adapter-contract-for-new-backends}

1. Thêm `core/cache/adapters/<name>.vr` và hiện thực `CacheBackend`.
2. Ủy quyền giao thức truyền dẫn, nhóm kết nối và thử lại cho mô-đun lưu trữ bên dưới thay vì nhân bản logic truyền tải bên trong bộ điều hợp.
3. Ánh xạ các lỗi kho lưu trữ sang `CacheError` mà không làm mất tên trường `TypeMismatch` hay nuốt lỗi.
4. Thêm bộ kiểm thử hồi quy dưới `core-tests/cache/<name>/` kiểm chứng cả tám phương thức giao thức trên một đối tượng giả lập backend.

## Xem thêm {#see-also}

- [`core.redis`](/vi/docs/stdlib/redis) — client Redis đầy đủ, lệnh định kiểu, luồng, giao dịch và kịch bản Lua.
- [`core.storage`](/vi/docs/stdlib/storage) — giao thức lưu trữ đối tượng trừu tượng.
- [`core.search`](/vi/docs/stdlib/search) — giao thức chỉ mục tìm kiếm trừu tượng.
- [`core.async`](/vi/docs/stdlib/async) — mô hình thực thi bất đồng bộ được `CacheBackend` sử dụng.
