---
sidebar_position: 22
title: redis
description: "Hệ thống con Redis đa năng — máy khách RESP3 + lệnh + pub/sub + stream + giao dịch + kịch bản."
status: regression-only
locale: "vi"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/vi/docs/stdlib/redis"
---

# `core.redis` — Hệ thống con Redis đa năng {#core-redis-multi-purpose-redis-subsystem}

Máy khách Redis gửi các lệnh RESP2 và RESP3 qua TCP. Thư viện chuẩn
cung cấp các hàm hỗ trợ lệnh cho bộ nhớ đệm (cache), pub/sub, stream,
giao dịch và kịch bản (scripting).

## Cấu trúc kiến trúc {#architectural-composition}

Mô-đun giao thức mã hóa các lệnh và giải mã các phản hồi. Máy khách sử dụng
một semaphore để giới hạn các yêu cầu đồng thời và một pool gồm các kết nối TCP nhàn rỗi.
Mỗi lệnh hoặc pipeline giữ một giấy phép (permit) cho đến khi nhận được phản hồi cuối cùng. Lỗi đọc,
ghi socket hoặc giải mã sẽ loại bỏ kết nối đó và giải phóng giấy phép của nó.
Yêu cầu tiếp theo có thể mở một kết nối mới.

**Cấu thành dựa trên** các hệ thống con stdlib tầng thấp hơn:

| Thành phần phụ thuộc | Chức năng cung cấp |
|---|---|
| `core.net.tcp` | Vận chuyển (Transport) |
| `core.async` | Đồng thời (Concurrency) |
| `core.sync.{rwlock, semaphore}` | Các nguyên thủy cho pool |

Không có nguyên thủy cấp thấp mới — mọi vấn đề về giao thức đều ủy thác
cho hệ thống con chuẩn tắc.

## Bố cục thư mục {#layout}

| Tệp | Nội dung bên trong |
|---|---|
| `protocol.vr` | Đóng khung RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Các lớp bao có kiểu trên tập lệnh phổ biến |
| `pubsub.vr` | `PubSubMessage`, `publish` + các vòng lặp người đăng ký |
| `transaction.vr` | `TxResult`, kịch bản MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Mô hình giao thức RESP {#resp-protocol-model}

```verum
// RESP3, không phải RESP2: mười sáu nhánh, và tính null là một biến thể riêng
// thay vì dùng `Maybe` bên trong payload.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (dấu _ ở cuối)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // ngoài băng tần, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // mang theo byte vi phạm
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` triển khai `PartialEq`. Hai phản hồi được coi là bằng nhau khi các biến thể của chúng khớp nhau và payload của chúng bằng nhau. Mảng, tập hợp và ánh xạ so sánh các mục được lưu trữ theo đúng thứ tự. Một `Double` với payload NaN được coi là không bằng chính nó, kể cả khi nằm bên trong các phản hồi lồng nhau.

Hai tên mang dấu gạch dưới ở cuối — `Error_` và `Nil_` — bởi vì
các dạng trần của chúng xung đột với prelude.

Tính null là một biến thể riêng, không phải là `Maybe` trong payload: `NullBulk` và
`NullArray` tách biệt với một `BulkString` hoặc `Array` rỗng, đây là
sự phân biệt mà Redis tạo ra và `Maybe<List<Byte>>` sẽ làm phẳng đi.

Mỗi lỗi phân tích cú pháp đều chỉ rõ thứ mà nó gặp phải. `InvalidPrefix` mang theo byte lỗi,
`TooDeep` và `TooLarge` mang theo cả giá trị lẫn giới hạn — nhờ đó bên gọi
báo cáo lỗi mà không cần đọc lại khung dữ liệu. Không có lỗi gom chung
`InvalidFrame` và không có `IntegerOverflow`.

Bộ giải mã an toàn nhị phân (binary-safe): `BulkString` lưu giữ `List<Byte>` và
bảo toàn nguyên vẹn từng byte của payload không phải UTF-8. Việc chuyển đổi UTF-8 diễn ra tại
ranh giới lệnh ở tầng trên.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", một trường duy nhất
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>;
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>;
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` cung cấp một ngân sách thời gian kết nối duy nhất trên các điểm cuối
đã phân giải. `command_timeout_ms` thiết lập riêng lẻ thời gian chờ đọc và ghi của socket
chặn (blocking socket). Một pipeline có thể trải dài qua nhiều lần đọc.

Sử dụng `redis://` cho tầng vận chuyển TCP. Một URL `rediss://` hoặc `tls = true`
trả về lỗi mạng trước khi máy khách mở socket hoặc truyền
thông tin xác thực. Máy khách thương lượng RESP3 bằng lệnh `HELLO 3`. Máy chủ báo cáo
`HELLO` là lệnh không xác định sẽ kích hoạt xác thực RESP2. Việc từ chối
xác thực được trả về cho bên gọi.

Khi bật `cluster_mode`, `exec` báo cáo phản hồi `MOVED` hoặc `ASK` của máy chủ
dưới dạng `RedisError.Backend`. Bên gọi tự quyết định có đi theo chuyển hướng đó hay không.
`RedisError.RedirectLoop` mang theo số đếm `hops` công khai.
`RedisError.TypeMismatch` mang theo tên kiểu `expected` và `found` công khai.
Cấu hình mặc định kết nối tới `127.0.0.1:6379`, chọn cơ sở dữ liệu
0 và cho phép 16 lệnh đồng thời. Cả hai thiết lập thời gian chờ mặc định đều là
5000 mili-giây.

## Bề mặt thực thi lệnh {#command-execution-surface}

| Hàm | Mục đích |
|---|---|
| `exec(client, args)` | Các đối số văn bản và một phản hồi `RespValue` đã giải mã |
| `exec_bytes(client, args)` | Các đối số nhị phân dạng `List<List<Byte>>` và một phản hồi `RespValue` đã giải mã |
| `exec_pipeline(client, batches)` | Danh sách phản hồi `List<RespValue>` theo thứ tự trên một kết nối trong pool |

Các lớp bao có kiểu trong `commands.vr` là điểm vào được khuyến nghị —
chúng đóng gói việc định dạng đối số và phân tích phản hồi cho
tập lệnh phổ biến (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD`,
v.v.). Chỉ dùng xuống `exec` thô khi bạn cần một lệnh chưa được
bao bọc hoặc một dạng phản hồi không chuẩn.

## Streams (hàng đợi sự kiện) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| hàm | tham số | giá trị trả về |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Ngữ nghĩa của stream khớp với Redis 5+: nhật ký chỉ nối thêm (append-only log) định khóa theo từng stream,
xác nhận từ nhóm người tiêu thụ (consumer-group acknowledgement), tùy chọn `MKSTREAM` khi tạo
nhóm lần đầu. Các hàm có kiểu `xread` / `xreadgroup` chặn trên
socket nền cho đến khi có phản hồi hoặc hết thời gian chờ của socket. Bên gọi dùng await để nhận kết quả.

## Pub/Sub {#pub-sub}

```verum
// Là một kiểu tổng, không phải bản ghi: luồng dữ liệu mang các xác nhận
// subscribe/unsubscribe đi kèm payload, và bên tiêu thụ phải khớp
// xem mình nhận được loại nào.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

Việc đăng ký (subscription) tiêu thụ từ `RedisClient` qua một kết nối chuyên biệt
(tách biệt khỏi pool lệnh — ngữ nghĩa pub/sub của Redis yêu cầu
kết nối phải giữ ở chế độ đăng ký cho đến khi gọi UNSUBSCRIBE).

## Giao dịch {#transactions}

`MULTI` / `EXEC` thông qua `transaction.run_simple`, được tái xuất từ
`core.redis` dưới tên **`transaction_run`** — bí danh này là thứ mà một câu lệnh
`mount core.redis.{...}` nhìn thấy. Nó trả về một `TxResult`. Đối với tính đồng thời
lạc quan (CAS dựa trên WATCH), hãy dùng xuống `exec` thô và điều phối
thủ công — không có lớp bao có kiểu nào cho phần này.

## Kịch bản (Lua) {#scripting-lua}

```verum
// Cả năm hàm đều là `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Chu trình khứ hồi SCRIPT LOAD / EVALSHA chuẩn; mã SHA của kịch bản được
trả về bởi `script_load` và được sử dụng bởi `evalsha` cho
đường dẫn nhanh đã tối ưu hóa.

## Trạng thái {#status}

| Tệp | Trạng thái |
|---|---|
| `protocol.vr` | **regression-only** — hoàn tất đóng khung RESP2 + RESP3 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Vận chuyển TCP, các lệnh theo pool và pipeline |
| `commands.vr` | **undocumented** — các lệnh phổ biến đã được bao bọc; phần đuôi dài TBD — chưa có bộ kiểm thử tuân thủ |
| `pubsub.vr` | **unverified** — publish + các vòng lặp người đăng ký — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC đã được bao bọc; CAS dựa trên WATCH TBD — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — đầy đủ bề mặt XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — đầy đủ bề mặt SCRIPT LOAD/EVAL/EVALSHA — chưa có bộ kiểm thử tuân thủ |

## Tích hợp với `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` là bộ điều hợp bộ nhớ đệm trừu tượng nhằm
tái xuất một tập con của `core.redis` thông qua giao thức `CacheBackend`.
Áp dụng cùng kỷ luật cấu thành như mọi bộ điều hợp khác —
ủy thác cho `core.redis` đối với các vấn đề ở mức giao thức, chỉ phơi bày
các phương thức có hình dạng `CacheBackend` lên tầng trên.
