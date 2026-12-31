---
sidebar_position: 22
title: redis
description: "Máy khách Redis đa năng ở Vành 5 — bộ mã hóa/giải mã RESP2/RESP3, máy khách TCP dùng pool với trình dựng RedisConfig dạng chuỗi, 46 lệnh có định kiểu, Streams, xuất bản Pub/Sub, giao dịch MULTI/EXEC và kịch bản Lua."
status: partial
status_detail: "Mã hóa và giải mã đường truyền RESP2/RESP3 trên toàn bộ 16 biến thể RespValue cùng các kiểu PubSubMessage, StreamEntry và TxResult được bao phủ dưới trình thông dịch trên core-tests/redis/{protocol,codec,pubsub,stream,transaction}; tích hợp máy chủ TCP trực tiếp và tính tương đương AOT gốc vẫn đang được theo dõi."
locale: "vi"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/vi/docs/stdlib/redis"
---

# `core.redis` — Máy khách Redis đa năng {#core-redis-multi-purpose-redis-client}

`core.redis` là máy khách Redis đa năng ở **Vành 5 (`domain`)** giao tiếp theo
RESP3 (tự động lùi về RESP2 khi cần) qua TCP (`core.net.tcp`). Mô-đun này kết
hợp một pool kết nối giới hạn bằng semaphore với các lớp bao có định kiểu cho
chuỗi, khóa/TTL, danh sách, bảng băm (hash), tập hợp, tập hợp có thứ tự,
stream, xuất bản pub/sub, giao dịch `MULTI`/`EXEC` chạy pipeline và kịch bản Lua
phía máy chủ.

## Chọn API Redis {#choosing-a-redis-api}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Bộ nhớ đệm khóa/giá trị không phụ thuộc backend kèm TTL và bộ đếm | [`core.cache`](/vi/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Thiết lập TCP dùng pool, `HELLO 3` / lùi về RESP2, lệnh thô `exec` / `exec_bytes` và các lô chạy pipeline | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Chuỗi, khóa/TTL, danh sách, hash, set, sorted set có định kiểu và quản trị máy chủ (46 lớp bao) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan`, v.v. | `core.redis.commands` |
| Nhật ký sự kiện chỉ nối thêm, nhóm người tiêu thụ (consumer group) và xác nhận xử lý | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Khối `MULTI`/`EXEC` nguyên tử, xuất bản Pub/Sub hoặc kịch bản Lua phía máy chủ | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Đóng khung và giải mã đường truyền RESP2/RESP3 trực tiếp mà không cần socket sống | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Khởi đầu nhanh {#quick-start}

### Cấu hình máy khách thuần và bộ mã hóa RESP3 (chạy được không cần máy chủ) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Bộ đếm bất đồng bộ và pipeline trên máy chủ Redis trực tiếp {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Gửi nhiều lệnh trong một lượt khứ hồi trên một kết nối trong pool.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Bố cục mô-đun {#module-layout}

| Mô-đun | Nội dung |
| --- | --- |
| `core.redis` | Các tái xuất gốc: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Bộ mã hóa/giải mã đường truyền RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Máy khách TCP có pool, `RedisConfig` + các hàm dựng dạng chuỗi, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 lớp bao lệnh `async` có định kiểu cho chuỗi, khóa/TTL, danh sách, hash, set, sorted set và quản trị máy chủ. |
| `core.redis.stream` | `StreamEntry` (kèm hàm truy cập `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | Kiểu dữ liệu đại số `PubSubMessage` và `publish`. |
| `core.redis.transaction` | `TxResult` và `run_simple` (được tái xuất ở gốc dưới tên `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Cấu hình máy khách và nhóm kết nối {#client-configuration-and-connection-pool}

`RedisConfig` lưu giữ mọi trường ở phạm vi riêng tư và dẫn xuất `Clone` cùng
`Debug`. Bắt đầu từ `redis_config_default()` (kết nối tới `127.0.0.1:6379`, cơ sở
dữ liệu `0`, `pool_size = 16`, `command_timeout_ms = 5_000`,
`connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`,
`max_redirects = 6`) và nối chuỗi các hàm dựng `with_*`:

| Hàm dựng / Phương thức | Chữ ký | Ghi chú |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Cấu hình mặc định chuẩn cho một nút đơn. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Đặt điểm cuối `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Tên người dùng ACL tùy chọn của Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Mật khẩu `AUTH` tùy chọn. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Cơ sở dữ liệu logic được chọn qua `SELECT` sau bắt tay. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Số lượng lệnh/pipeline đồng thời tối đa (giấy phép semaphore). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Thời gian chờ đọc và ghi trên mỗi socket tính bằng mili-giây. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Ngân sách thời gian chờ kết nối TCP tính bằng mili-giây. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Hiện bị từ chối với `RedisError.Network` trước khi mở socket (tầng vận chuyển TLS chưa được nối). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Đưa các phản hồi `MOVED` / `ASK` lên thành `RedisError.Backend` để bên gọi xử lý. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Tên máy khách được gửi cùng `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Mượn chuỗi `"host:port"` đã cấu hình. |

### Kết nối và thực thi cấp thấp {#connecting-and-low-level-execution}

| Hàm | Chữ ký | Hành vi |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Mở kết nối TCP ban đầu, thương lượng `HELLO 3` (lùi về RESP2 `AUTH` nếu `HELLO` không được nhận diện), chọn `db` khác không và khởi tạo pool LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Phân tích `redis://[user[:pass]@]host:port[/db]` (`db` trong `0..=15`). `rediss://` đặt `tls = true` và thất bại với `RedisError.Network` trước khi kết nối. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Thực thi một lệnh tham số văn bản trên một kết nối trong pool. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Thực thi một lệnh đơn an toàn nhị phân. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Ghi toàn bộ `commands` và đọc toàn bộ phản hồi theo đúng thứ tự trên một kết nối trong pool. |

Mỗi lời gọi `exec`, `exec_bytes` hoặc `exec_pipeline` chiếm một giấy phép
semaphore cho toàn bộ lượt khứ hồi; khi gặp lỗi I/O socket hoặc giải mã, kết
nối bị loại bỏ thay vì trả về pool và giấy phép của nó được giải phóng.

### `RedisError` {#rediserror}

`RedisError` triển khai `Display`, `Debug`, `Clone`, `PartialEq` và `Eq`: `NotFound(Text)`,
`Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`,
`TypeMismatch { public expected: Text, public found: Text }`,
`RedirectLoop { public hops: Int }` và `Backend(Text)`.

## Các lệnh có định kiểu (`core.redis.commands`) {#typed-commands-core-redis-commands}

Tất cả 46 hàm lệnh trong `core.redis.commands` đều là `pub async fn` nhận
`client: &RedisClient` làm tham số đầu tiên và trả về `Result<T, RedisError>`.
Các thao tác ghi an toàn nhị phân nhận `&[Byte]`, `&[List<Byte>]` hoặc
`&[(Text, List<Byte>)]` (đối với `mset`) và đi qua `exec_bytes`.

### Chuỗi (16 hàm) {#strings-16-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Khóa và TTL (9 hàm) {#keys-and-ttl-9-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Danh sách (6 hàm) {#lists-6-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Bảng băm (5 hàm) {#hashes-5-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Tập hợp (4 hàm) {#sets-4-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Tập hợp có thứ tự (3 hàm) {#sorted-sets-3-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Máy chủ và quản trị (3 hàm) {#server-and-admin-3-functions}

| Hàm | Tham số (sau `client`) | Kiểu trả về `T` |
| --- | --- | --- |
| `ping` | *(không có)* | `()` |
| `flushdb` | *(không có)* | `()` |
| `dbsize` | *(không có)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` dẫn xuất `Eq`, `Clone` và `Debug`, khai báo các trường công khai
`id: Text` và `fields: List<(Text, List<Byte>)>`, đồng thời cũng phơi bày các hàm truy cập chỉ đọc:

- `entry.id(&self) -> &Text` — ID stream do máy chủ gán (ví dụ `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — các cặp trường/giá trị theo thứ tự chèn.

| Hàm | Chữ ký chính xác | Mô tả |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Nối thêm một mục; truyền `id = &"*"` để máy chủ tự gán ID. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Đọc các mục lịch sử giữa `start` và `end` (ví dụ từ `"-"` đến `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Đọc một hoặc nhiều cặp `(stream_name, last_id)`; trả về danh sách rỗng khi hết thời gian chờ hoặc nhận phản hồi nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Tạo một nhóm người tiêu thụ, tùy chọn tạo mới stream (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Tiêu thụ các mục `(stream_name, id_or_">")` dưới tư cách `consumer` trong `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Xác nhận các ID mục đã xử lý; trả về số lượng đã xác nhận. |

### Ví dụ nhóm người tiêu thụ Streams {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` định nghĩa kiểu tổng `PubSubMessage` và hàm `publish`:

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` gửi một lệnh `PUBLISH` an toàn nhị phân và trả về số lượng
người đăng ký đã nhận được thông điệp.

:::warning{title="Chỉ hỗ trợ xuất bản — chưa có vòng lặp người đăng ký"}
`core.redis.pubsub` hiện chỉ phơi bày `publish` và kiểu `PubSubMessage`. Một
vòng lặp `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` trên kết nối chuyên biệt
chưa được triển khai, và `RedisClient` dùng pool bỏ qua các khung
`RespValue.Push(_)` ngoài băng tần trong các lượt đọc yêu cầu/phản hồi thông thường.
:::

## Giao dịch (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — được tái xuất từ `core.redis` dưới tên **`transaction_run`** —
gửi `WATCH` tùy chọn, `MULTI`, toàn bộ các lệnh đã xếp hàng và `EXEC` thành
một lô pipeline trên một kết nối đơn trong pool:

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` triển khai `Clone`, `Debug`, `PartialEq`, và `Eq`. Vì `run_simple` gửi pipeline `WATCH`, `MULTI`, các lệnh và `EXEC` cùng nhau,
hàm này không cho phép đọc các giá trị trung gian giữa `WATCH` và `MULTI`. Đối
với các vòng lặp so sánh-và-tráo đổi (CAS) tương tác, hãy dùng kịch bản Lua
(`eval` / `evalsha`) để đạt tính nguyên tử trong một lượt khứ hồi.

## Kịch bản Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Cả năm hàm trợ giúp đều là `async` và được tái xuất tại `core.redis`:

| Hàm | Chữ ký chính xác | Mô tả |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Nạp một kịch bản Lua vào bộ nhớ đệm máy chủ và trả về mã băm hex SHA-1 của nó. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Đánh giá `source` phía máy chủ với `KEYS` và `ARGV` an toàn nhị phân. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Thực thi một kịch bản đã nạp trước đó theo mã băm SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Kiểm tra xem `sha` có đang nằm trong bộ nhớ đệm trên máy chủ hay không. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Xóa sạch bộ nhớ đệm kịch bản phía máy chủ. |

## Bộ mã hóa/giải mã đường truyền RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` mô hình hóa toàn bộ 16 dạng khung RESP2/RESP3 dưới dạng
`RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`,
`Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`,
`NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`,
`BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`,
`VerbatimString { public format: Text, public content: Text }`,
`MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`,
`Push(List<RespValue>)` và `Nil_`.

`Error_` và `Nil_` mang dấu gạch dưới ở cuối để tránh xung đột với prelude.
`NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) và `Nil_` (`_\r\n`) vẫn tách biệt
với `BulkString` / `Array` rỗng.

- **Mã hóa:** `encode(&RespValue) -> List<Byte>`,
  `encode_command(&List<List<Byte>>) -> List<Byte>`,
  `encode_command_text(&[Text]) -> List<Byte>`.
- **Giải mã:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` dẫn xuất `Clone` và `Debug`),
  `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` và
  `Cursor.remaining_bytes(&self) -> List<Byte>`. Giới hạn độ sâu lồng nhau tối đa
  là 64 và chuỗi bulk tối đa là 512 MiB.
- **`RespError` (8 biến thể, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`,
  `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`,
  `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`,
  `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) và [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — lượt khứ hồi mã hóa/giải mã đầy đủ 16 biến thể RESP2/RESP3, mã hóa lệnh, `Cursor` dạng pipeline và độ bao phủ `RespError` dưới trình thông dịch. |
| `client.vr` | **undocumented** | Vận chuyển TCP, bắt tay RESP3/RESP2, pool kết nối LIFO giới hạn bằng semaphore và pipeline. |
| `commands.vr` | **undocumented** | 46 lớp bao lệnh có định kiểu cho chuỗi, khóa, danh sách, hash, set, sorted set và quản trị máy chủ. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — các biến thể `PubSubMessage` và bề mặt `publish` được bao phủ dưới trình thông dịch. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` và bề mặt `run_simple` dạng pipeline (`transaction_run`) được bao phủ dưới trình thông dịch. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — các hàm truy cập `StreamEntry` và bề mặt lệnh stream được bao phủ dưới trình thông dịch. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` và `script_flush`. |

## Xem thêm {#see-also}

- [`core.cache`](/vi/docs/stdlib/cache) — lớp trừu tượng `CacheBackend` và `RedisCacheAdapter`.
- [`core.net`](/vi/docs/stdlib/net) — tầng vận chuyển `TcpStream` làm nền cho `RedisClient`.
- [`core.sync`](/vi/docs/stdlib/sync) — các nguyên thủy `RwLock` và `Semaphore` hỗ trợ pool kết nối.
- [`core.async`](/vi/docs/stdlib/async) — mô hình runtime bất đồng bộ.
