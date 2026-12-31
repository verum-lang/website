---
sidebar_position: 42
title: "core.database.postgres — trình điều khiển PostgreSQL thuần Verum"
description: "Triển khai thuần Verum cho giao thức truyền dẫn PostgreSQL v3 — không dùng libpq, không lớp đệm FFI. Giao dịch affine, hủy truy vấn, LISTEN/NOTIFY, truyền luồng COPY, xác thực SCRAM-SHA-256, giao thức mở rộng kèm bộ nhớ đệm câu lệnh chuẩn bị trước."
status: partial
status_detail: "Vành 5 (domain). Độ phủ trình thông dịch trong core-tests/database/postgres bao gồm auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* và async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}; I/O mạng trực tiếp và tính tương đương AOT gốc cần được kiểm định riêng."
locale: "vi"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/vi/docs/stdlib/database-postgres"
---

# `core.database.postgres` — trình điều khiển PostgreSQL thuần Verum {#core-database-postgres-pure-verum-postgresql-driver}

**Vành 5 (`domain`) — Trình điều khiển giao thức truyền dẫn PostgreSQL v3 thuần Verum**

`core.database.postgres` — tên mã **spindle (postgres backend)** — là một triển khai thuần Verum cho giao thức truyền dẫn v3 của PostgreSQL. Bộ mã hóa và bộ giải mã giao thức được viết bằng Verum, không có lớp đệm FFI `libpq`. Điều này không loại bỏ các phần phụ thuộc của [hệ thống thực thi mạng](./net.md) bên dưới.

Bộ tiếp hợp (adapter) này triển khai các giao thức liên nhà cung cấp được định nghĩa trong `core.database.common.protocol` (`Adapter`, `Connection`, `Transaction` affine, `Pool`, `Row`, `Params`) để mã xử lý có thể di chuyển linh hoạt giữa các backend SQLite / Postgres / MySQL — xem [bảng năng lực liên nhà cung cấp](./database#postgres-mysql-parity-surface).

## Chọn bề mặt trình điều khiển PostgreSQL {#choosing-a-postgres-driver-surface}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Truy vấn đồng bộ trên một kết nối, xác thực SCRAM và pooling tường minh | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| Truy vấn bất đồng bộ không chặn, pool kết nối và tay cầm cơ sở dữ liệu định kiểu | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| Giao dịch ACID tường minh hoặc theo phạm vi callback và điểm lưu (savepoint) | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| Câu lệnh chuẩn bị trước thông lượng cao, pipelining phía máy khách và `COPY` hàng loạt | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| Thông báo pub/sub thời gian thực (`LISTEN`/`NOTIFY`), sao lưu cơ sở và CDC logic | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| Mã độc lập nhà cung cấp, khả chuyển giữa SQLite, PostgreSQL và MySQL | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## Bắt đầu nhanh {#quick-start}

### Trình dựng cấu hình thuần túy (chạy được mà không cần máy chủ cơ sở dữ liệu) {#pure-pg-config}

```verum
mount core.database.postgres.{PgConfig};

fn main() {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let dev = PgConfig.local_dev();
    let label = cfg.target_label();
    assert(label.contains("localhost"));
    assert(!dev.target_label().is_empty());
    print(f"pg config ok: {label}\n");
}
```

### Kết nối và chạy truy vấn {#connecting-and-querying}

```verum
mount core.database.common.error.DbError;
mount core.database.postgres.{PgConfig, connect};

fn ping_postgres() -> Result<(), DbError> {
    let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
        .with_application_name("verum-app")
        .with_connect_timeout_ms(5000);
    let mut conn = connect(&cfg)?;
    let _ = conn.simple_query(&"SELECT 1")?;
    Result.Ok(())
}
```

## Các tầng kiến trúc {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  API CÔNG KHAI        PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  PHIÊN LÀM VIỆC       cancel, listen/notify, copy        │
├─────────────────────────────────────────────────────────────┤
│ L5  GIAO THỨC MỞ RỘNG    Parse / Bind / Execute / Sync;     │
│                          bộ nhớ đệm chuẩn bị theo kết nối   │
├─────────────────────────────────────────────────────────────┤
│ L4  XÁC THỰC             SCRAM-SHA-256-PLUS, liên kết kênh  │
├─────────────────────────────────────────────────────────────┤
│ L3  KHUNG TRUYỀN         frontend / backend / loại thông điệp│
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  qua core.net.tls                   │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  qua core.net.tcp.TcpStream         │
└─────────────────────────────────────────────────────────────┘
```

## Mở kết nối {#opening-a-connection}

Các kết nối trình thông dịch dạng văn bản thuần hỗ trợ xác thực SCRAM, truy vấn chuẩn bị trước, tham số nhị phân và văn bản, khôi phục sau lỗi SQL, và đóng tường minh. Việc xác thực bị từ chối và từ chối TLS cũng giải phóng các socket TCP của chúng.

Kiểm thử trên trình thông dịch bao phủ đường lưu trữ PostgreSQL của registry: ghi và đọc qua các tiến trình mới, các byte lưu trữ chính xác, thử lại giống hệt nhau, các bản ghi xung đột và các trình ghi cạnh tranh dưới vai trò nhà xuất bản bị hạn chế. Điều này xác nhận hành vi lưu trữ đã kiểm thử; việc xuất bản HTTP hoàn chỉnh, khôi phục sau sự cố và tái sử dụng phiên trong pool dài hạn vẫn cần kiểm thử ở cấp ứng dụng. Việc xuất bản registry dùng PostgreSQL chưa sẵn sàng cho môi trường sản xuất (production). Biên dịch gốc (native compilation) vẫn từ chối các thao tác đọc mảng đóng gói (packed-array) qua luồng điều khiển. Các kết nối TLS đòi hỏi kiểm thử đầu-cuối (end-to-end) riêng biệt.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new` nhận năm trường kết nối theo đúng vị trí.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// Hoặc dùng cho một phiên bản cục bộ dùng tạm:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

Một `PgConfig` thuộc quyền sở hữu triển khai `Send` và có thể di chuyển sang luồng mở kết nối.

`AsyncPgPool.launch` nhận một giá trị tối đa dương và một giá trị tối thiểu từ không đến mức tối đa đó. Giá trị tối thiểu bằng không khởi tạo một pool rỗng và trì hoãn kết nối đầu tiên cho đến khi mượn (checkout). Kích thước không hợp lệ trả về lỗi bộ tiếp hợp `ASYNC_POOL` trước khi mở kết nối.

Các lượt mượn từ `PgPool` đồng bộ yêu cầu thao tác giải phóng tường minh ở trạng thái khỏe mạnh hoặc loại bỏ. Các guard bất đồng bộ có đường trả về dựa trên kênh riêng biệt; dọn dẹp tự động không được thiết lập bởi khai báo affine của chúng. Xem [nhóm kết nối (pool) và giải phóng](./database#connection-pools-and-release).

`async_database_from_pool(pool)` trả về một `Database<AsyncPgPool, DbReadWriteTx>`. Mount `AsyncPgTransactions` từ `core.database.postgres` để gọi `begin().await` hoặc `begin_with_opts(&opts).await`. Cả hai đều trả về `AsyncPgTxScope`. Chạy các câu lệnh trên `tx.conn_ref()` và kết thúc phạm vi bằng `tx.commit().await` hoặc `tx.rollback().await`.

Mount `AsyncPgReadDatabase` cho `query_simple` và `AsyncPgWriteDatabase` cho `execute_simple`. Một handle `DbRead` có thể truy vấn các hàng. Bắt đầu một giao dịch yêu cầu `CanTx`, và thực thi một thao tác ghi yêu cầu `CanWrite`.

## `PgTransaction` affine {#affine-pgtransaction}

`PgTransaction` tuân theo cùng kỷ luật affine được khai báo như handle SQLite: tối đa một lần sử dụng tiêu thụ, không có yêu cầu `@must_consume`. Người gọi phải kết thúc các giao dịch thủ công thông qua `commit_tx` hoặc `rollback_tx` và xử lý lỗi; một handle chưa sử dụng không bị từ chối chỉ vì nó là affine. Xem [quyền sở hữu giao dịch và giới hạn dọn dẹp](./database#affine-transaction).

`with_transaction` thử commit sau khi hàm gọi lại trả về `Ok`, hoặc rollback theo nỗ lực tốt nhất sau khi gặp `Err`. Lỗi rollback không thay thế lỗi gốc của thân hàm. Việc dọn dẹp khi panic và khi hủy bỏ không được thiết lập bởi hàm trợ giúp này hay bởi khai báo affine.

API giao dịch bất đồng bộ trả về một `AsyncPgTransaction` sau khi actor kết nối xác nhận `BEGIN`. Commit và rollback tiêu thụ token đó. Các hàm trợ giúp giao dịch và điểm lưu (savepoint) trả về lỗi bộ tiếp hợp với mã `ACTOR_CLOSED` nếu hộp thư từ chối yêu cầu hoặc kênh phản hồi đóng lại. Nếu phản hồi bị mất sau khi gửi đi, người gọi không thể suy luận kết quả cơ sở dữ liệu từ lỗi đó.

`core.database.postgres.async_connection.connect(&cfg, capacity).await` trả về handle sau khi máy chủ đạt trạng thái `ReadyForQuery`. Các bản sao gửi yêu cầu đến cùng phiên chính đó. `execute(&sql).await` trả về thẻ lệnh của máy chủ. `cancel_running_query().await` mở một socket riêng biệt và gửi ID tiến trình cùng khóa bí mật từ `BackendKeyData`. Nếu máy chủ bỏ qua khóa này, thao tác hủy trả về `CANCEL_NO_KEY`.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// Khuyến nghị — bộ kết hợp gọi lại (callback combinator).
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts` giữ các trường ở phạm vi riêng tư và xây dựng tùy chọn giao dịch qua `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)` và `.with_deferrable(...)`:

| Tùy chọn | Giá trị |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (mặc định), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (mặc định), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (mặc định), `PgDfDeferrable`, `PgDfNotDeferrable` |

Phòng vệ nhiều lớp: `commit_tx` kiểm tra `conn.tx_status()` (được cập nhật bởi mọi `ReadyForQuery` từ phía máy chủ) và từ chối thực thi nếu kết nối đang ở trạng thái `TxFailedTransaction` (Postgres yêu cầu ROLLBACK sau lỗi) hoặc `TxIdle` (không có giao dịch nào đang diễn ra) — báo `DbMisuse(...)` thay vì để phát sinh cảnh báo NOTICE thầm lặng.

`rollback_tx` trả về `Ok` ngay lập tức đối với `TxIdle`, nơi máy chủ đã kết thúc giao dịch rồi. Nếu không, nó gửi `ROLLBACK`, thao tác này có thể thất bại. Cả hai hàm kết thúc đều tiêu thụ handle ngay cả khi trả về lỗi; hãy khôi phục hoặc loại bỏ kết nối trước khi tái sử dụng thay vì cố gắng dùng lại token đó. Trong mã thủ công, hãy xử lý lỗi truy vấn trước khi trả về để một toán tử `?` sớm không bỏ qua nỗ lực rollback.

## Hủy truy vấn {#query-cancellation}

Giao thức Postgres §6.1.7: thao tác hủy phải đi trên một kết nối TCP *riêng biệt* (socket gốc đang bị giữ bận bởi truy vấn đang chạy). Trình điều khiển ghi nhận `(process_id, secret_key)` từ khung `BackendKeyData` lúc khởi động và cung cấp hai điểm đầu vào:

```verum
// Tiện lợi — dùng backend_key được lưu trữ của kết nối.
conn.cancel_running_query(&"localhost", 5432)?;

// Độc lập — cho người gọi giữ bộ giá trị bên ngoài một PgConnection
// (đặt trước trong pool, watchdog giám sát, phát lại nhật ký kiểm toán).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

Truyền `Maybe.Some(local_addr)` để gắn kết socket hủy vào một điểm cuối cục bộ. Với `Maybe.None`, hệ điều hành chọn địa chỉ nguồn. Cả hai dạng đều phân giải đồng thời tên máy chủ và cổng, bao gồm cả địa chỉ IPv6 trực tiếp. Giá trị trả về thành công nghĩa là trình điều khiển đã ghi xong toàn bộ yêu cầu. PostgreSQL không gửi phản hồi và có thể đã hoàn thành truy vấn trước đó rồi.

`PgConnection.cancel_running_query` sử dụng IP cục bộ và phạm vi giao diện IPv6 của kết nối chính khi khả dụng. Hệ điều hành cấp phát một cổng cục bộ riêng cho socket hủy để phiên chính có thể duy trì kết nối.

## LISTEN / NOTIFY {#listen-notify}

```verum
// Đăng ký nhận thông báo.
conn.listen(&"orders_channel")?;

// Phát thông báo (thoát dấu nháy đơn trong phần tải theo chuẩn SQL).
conn.notify(&"orders_channel", &"order_id=42")?;

// Rút toàn bộ các mục NotificationResponse ở tầng đường truyền đang chờ.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// Chặn cho đến khi có ít nhất một thông báo đến trên kết nối.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse` là khung đường truyền nội bộ (các trường của nó là riêng tư và các hàm truy cập có phạm vi giới hạn trong `core.database.postgres`). Đối với pub/sub ở cấp ứng dụng với các trường công khai `channel`, `payload` và `sender_pid` trên `Notification`, hãy dùng `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream` (đồng bộ) hoặc `connect_listener_async` / `AsyncPgListener` (bất đồng bộ, xem [Trình lắng nghe bất đồng bộ và sao lưu cơ sở](#asynchronous-listeners-and-base-backups)).

Triển khai: `read_message` tự động tách các khung `BmNotification(...)` vào `conn.notifications` bất cứ khi nào máy chủ đẩy một khung giữa các lượt truy vấn. Người gọi ở tầng cao hơn chỉ thấy các luồng phản hồi đồng bộ; thông báo được tích lũy một cách minh bạch.

## COPY FROM / TO — truyền luồng hàng loạt {#copy-from-to-bulk-streaming}

Nhanh hơn 5–10× so với ngay cả `INSERT` dạng pipeline khi nạp hàng loạt vì máy chủ bỏ qua các vòng lặp Parse+Bind cho từng hàng:

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// Nạp hàng loạt — mỗi hàng là một mục List<Text>, phân tách bằng tab.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// Xuất hàng loạt.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

Các phương thức trình điều khiển trên PgConnection (mức thấp hơn):

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — tự động kết thúc bằng ký tự xuống dòng
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — hủy ngang giữa luồng
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## Xác thực SCRAM-SHA-256-PLUS {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram` triển khai SCRAM-SHA-256 và xác minh chữ ký máy chủ trước khi xác thực thành công. Khi TLS đang hoạt động và máy chủ cung cấp `SCRAM-SHA-256-PLUS`, trình điều khiển sử dụng mã băm chứng chỉ máy chủ để liên kết kênh (channel binding); thiếu mã băm chứng chỉ sẽ khiến xác thực thất bại.

Máy khách yêu cầu các thuộc tính nonce, salt và số lần lặp theo đúng thứ tự, từ chối các phần mở rộng bắt buộc không được hỗ trợ và các thuộc tính xác thực trùng lặp, đồng thời yêu cầu nonce của máy chủ phải mở rộng nonce của máy khách. Các thử thách sai định dạng khiến máy khách giữ nguyên trạng thái thất bại. Các vectơ mật mã độc lập bao phủ cả bằng chứng thường, bằng chứng liên kết kênh và xác minh máy chủ.

Các thử thách mật khẩu văn bản thuần (cleartext) và MD5 bị từ chối tại thời điểm chạy. Máy chủ dùng `trust` có thể gửi thông báo xác thực thành công mà không cần thử thách mật khẩu; hãy cấu hình máy chủ yêu cầu SCRAM. Không có tùy chọn `@allow_legacy_auth`.

`PgConfig.with_connect_timeout_ms(ms)` thiết lập hạn chót kết nối TCP trên các địa chỉ đã phân giải. Giá trị không chọn thử kết nối TCP dạng chặn. Thương lượng TLS và xác thực SCRAM sử dụng các thao tác đọc và ghi dạng chặn của luồng đã kết nối.

`PtmDisable` sử dụng văn bản thuần. Các chế độ khác gửi một `SSLRequest` trên kết nối TCP trước. `PtmAllow` chấp nhận việc máy chủ từ chối dùng văn bản thuần. Các chế độ còn lại báo `TLS_REJECTED_BY_SERVER` khi máy chủ từ chối TLS. Nếu máy chủ chấp nhận nhưng trình cung cấp TLS thất bại, trình điều khiển báo `TLS_HANDSHAKE_FAILED`. Cả `PtmVerifyCa` và `PtmVerifyFull` đều yêu cầu xác minh chứng chỉ đầy đủ, bao gồm tên máy chủ.

## Giao thức mở rộng {#extended-protocol}

`core.database.postgres.extended` bao phủ Parse / Bind / Describe / Execute / Sync. Bộ nhớ đệm LRU theo từng kết nối trong `core.database.postgres.pg_stmt_cache` mặc định lưu giữ 128 câu lệnh chuẩn bị trước. Một lần trúng bộ nhớ đệm (cache hit) sẽ bỏ qua bước Parse.

`PgStmtCache.lookup(&sql)` và `invalidate(&sql)` so sánh văn bản SQL gốc. Khoảng trắng bên trong một giá trị được đặt trong dấu nháy có ý nghĩa phân biệt. `insert(statement)` sử dụng chuỗi SQL được ghi nhận bởi câu lệnh đã chuẩn bị và trả về bất kỳ handle máy chủ nào bị thay thế để người gọi đóng lại.

Sử dụng một `AsyncPgPreparedSession` với một kết nối vật lý, bao gồm các bản sao của handle bất đồng bộ của nó. Nếu quá trình thực thi báo SQLSTATE `26000` (`invalid_sql_statement_name`), `query_cached` sẽ chuẩn bị lại SQL và thực thi lại một lần với các tham số định kiểu ban đầu. Lỗi `26000` lần thứ hai hoặc bất kỳ lỗi thực thi nào khác sẽ được chuyển tới người gọi.

### Lô pipeline {#pipeline-batches}

`PgPipeline.submit` nhận yêu cầu đã mã hóa và trả về một `PipelineHandle` affine. Trình điều khiển kết nối ghi một lô (batch) kèm theo một Sync ở cuối và định tuyến các phản hồi tới handle của chúng theo thứ tự gửi. Sau khi bơm kết nối, gọi `handle.wait()` một lần để lấy kết quả của nó. Các handle có thể được thu thập theo thứ tự khác với thứ tự gửi.

Ở tầng đường truyền, `flush_into` trả về không trong khi một vòng Sync đang chờ xử lý. Một `ErrorResponse` đi tới câu lệnh đã thất bại. Tại `ReadyForQuery`, các câu lệnh sau được gửi trong cùng lô nhận `PIPELINE_ABORTED`. Các câu lệnh được xếp hàng sau lệnh flush vẫn sẵn sàng cho lô tiếp theo. Một `ReadyForQuery` đến sớm kèm thiếu phản hồi kết thúc sẽ tạo ra `PIPELINE_INCOMPLETE` cho các câu lệnh bị ảnh hưởng. Đóng hoặc hủy (drop) pipeline sẽ đánh thức các handle đang chờ.

## Bề mặt giao thức truyền dẫn {#wire-protocol-surface}

Các trình tạo khung và trình phân tích nằm trong `core.database.postgres.wire`:

| Mô-đun | Bề mặt |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)` đọc một khung có tiền tố độ dài. `into_frame()` trả về `PgFrame` đã giải mã. `into_parts()` trả về khung và số byte đầu vào đã tiêu thụ, bao gồm cả thẻ và trường độ dài. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, các hàm trợ giúp SCRAM |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` / v.v. |
| `wire.types` | Các hằng số byte `BE_*` / `FE_*`, các byte trạng thái `TX_*`, các mã con SASL `AUTH_*` |

Trong một `DataRow`, độ dài cột bằng `-1` biểu thị SQL NULL và độ dài bằng không biểu thị một giá trị rỗng hiện diện. Cả hai bộ giải mã hàng đều từ chối các cột bị cắt cụt, các độ dài âm khác và các byte dư sau các cột đã khai báo. `parse_data_row_arena(payload, formats, arena)` giải mã từng cột khác NULL vào `SpindleArena` của kết nối dưới dạng một `ArenaSlice` được bọc trong `ArenaWireRow`, chạy bên trong một `ArenaScope` theo từng hàng để một hàng thất bại sẽ hoàn tác các cấp phát dở dang của nó.

Đọc các hàng lưu trên arena bằng chính `SpindleArena` đã tạo ra chúng. Vì `SpindleArena` ủy quyền cho cơ chế mở rộng ghim theo khối (chunked pinning growth) của `GenerationalArena`, việc mở rộng arena sẽ cấp phát một khối mới và ghim cố định các khối trước đó tại chỗ thay vì di dời hoặc giải phóng vùng nhớ cũ; các giá trị `ArenaSlice` đã giải mã và kết quả `ArenaWireRow` vẫn sống tại địa chỉ nền của chúng xuyên suốt cả quá trình mở rộng arena trong cùng một hàng lẫn nhiều hàng. Loại bỏ một phạm vi truy vấn (`ArenaScope.discard` / `with_query_scope`) sẽ tua lại ảnh chụp qua mọi khối được thêm vào bên trong phạm vi đó và làm hết hạn các cấp phát tạo ra bên trong nó (bao gồm cả các trường rỗng hiện diện), trong khi giữ nguyên khả năng đọc cho các cấp phát ở phạm vi trước đó. Đặt lại (`SpindleArena.reset()`, chạy khi một kết nối trong pool được giải phóng ở trạng thái khỏe mạnh) sẽ giải phóng các khối đã ngưng dùng, tái sử dụng bộ đệm đang hoạt động, và tăng thế hệ dùng chung khiến mọi `ArenaSlice` và `ArenaWireRow` trước khi đặt lại trở nên cũ (stale); `destroy()` giải phóng mọi khối và làm mất hiệu lực tất cả các lát cắt. Để giữ các byte của cột vượt ra ngoài một lần tua lại phạm vi hoặc đặt lại arena, hãy gọi `slice.to_owned(&arena)` trong khi lát cắt vẫn còn hiệu lực.

## Bộ giải mã và mã hóa kiểu nhị phân {#binary-type-codecs}

`core.database.postgres.wire.codec` chứa bộ mã hóa/giải mã (codec) nhị phân ở mức đường truyền cho các kiểu vô hướng dựng sẵn, mảng, dải (range) và kiểu hợp thành (composite) của PostgreSQL. Codec tách riêng đường mã hóa và giải mã để việc ràng buộc tham số (giá trị Verum → byte PG) và giải mã hàng (byte PG → giá trị Verum) có thể phát triển độc lập cho từng kiểu.

Bảng điều phối `supports_binary` trả về `true` cho mọi kiểu mà đường nhị phân có thể truyền tải; các kiểu không có trong bảng sẽ lùi về biểu diễn dạng văn bản `FmtText` để kết nối không bao giờ bị kẹt trên một OID lạ.

### Ma trận hỗ trợ {#coverage-matrix}

| Kiểu PG            | Giải mã | Mã hóa | Ghi chú |
|--------------------|---------|--------|---------|
| `BOOL` / `BYTEA`   | ✓       | ✓      | Truyền thẳng (pass-through). |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | Thứ tự byte mạng (big-endian). |
| `FLOAT4` / `FLOAT8`| ✓       | ✓      | IEEE 754. |
| `TEXT` / `VARCHAR` | ✓       | ✓      | UTF-8. |
| `UUID`             | ✓       | ✓      | 16 byte. |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | Kỷ nguyên Postgres độ chính xác µs. |
| `INTERVAL`         | ✓       | ✓      | Bộ ba (tháng, ngày, µs). |
| `JSON` / `JSONB`   | ✓       | ✓      | Bảo toàn byte phiên bản JSONB. |
| `INET` / `CIDR`    | ✓       | ✓      | Byte họ địa chỉ + tiền tố. |
| **`NUMERIC`**      | ✓       | ✓      | Nhánh nhanh số nguyên cùng bộ mã hóa nhị phân `Decimal` / `BigDecimal` / văn bản. |
| **`tsvector`**     | ✓       | —      | Giải mã nhị phân; mã hóa phía máy chủ qua `to_tsvector`. |
| **`composite` / `record`** | ✓ | ✓  | `(type_oid, ArenaSlice)` cho từng trường qua `decode_composite` / `encode_composite`. |
| **`array<T>`** cho mọi `T` ở trên | ✓ | ✓ | Tiêu đề + điều phối theo từng phần tử. |
| `range<T>`         | ✓       | ✓      | `(lower, upper, flags)`. |

Các codec đường truyền bao phủ các kiểu vô hướng, mảng và kiểu hợp thành dựng sẵn của PostgreSQL, bao gồm cả `NUMERIC` và `tsvector`. Việc ràng buộc tham số sử dụng các codec này mà không lùi về `FmtText` cho các kiểu dựng sẵn.

### Tham số kiểu số (Numeric) {#numeric-parameters}

Dùng `encode_numeric_from_int` cho số nguyên. Các bộ mã hóa decimal và văn bản nhận cùng bộ đệm đầu ra và arena kết nối khả biến. Mỗi hàm trả về một boolean cho biết tham số đã được ghi hay chưa. Bộ giải mã nhị phân nhận lát cắt đầu vào và arena của nó.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### Đọc vectơ tìm kiếm văn bản {#reading-a-text-search-vector}

Gọi `decode_tsvector(&slice, &arena)` và dùng `lexemes()` trên vectơ trả về. Mỗi từ vị (lexeme) để lộ văn bản của nó dưới dạng một lát cắt arena và các vị trí của nó dưới dạng một chuỗi mượn. Một từ vị bị lược bỏ (stripped) có chuỗi vị trí rỗng. PostgreSQL đếm các từ bắt đầu từ một. Trọng số D, C, B và A có giá trị lần lượt là 0, 1, 2 và 3.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### Trường kiểu hợp thành (Composite) {#composite-fields}

Gọi `decode_composite(&slice, &arena)` để đọc một bản ghi nhị phân. Giá trị giải mã được cung cấp `field_count()` và `into_fields()`. Mỗi trường cung cấp OID kiểu PostgreSQL của nó qua `type_oid()`. Phương thức tiêu thụ `into_parts()` của nó trả về OID và một lát cắt arena tùy chọn. Lát cắt vắng mặt nghĩa là SQL NULL. Hãy dùng cùng arena đó khi đọc một trường có mặt.

`encode_composite(buf, arena, fields)` ghi một chuỗi các trường vào một `ArenaWireBuf` thông qua một `SpindleArena` khả biến.

Để truy cập có định kiểu, `decode_composite_at` trả về `Result<TypedValue, DbError>` bọc `TypedValue.TvComposite(TypedComposite)`. Các phương thức `arity()` và `field_at(index)` của `TypedComposite` bên trong để lộ các trường theo thứ tự khai báo trong PostgreSQL. Mỗi trường vẫn giữ OID kiểu trên đường truyền ngay cả khi giá trị của nó là SQL NULL.

Dùng `populate_from_pg_type` với một kết nối và một `CompositeRegistry` để tra cứu trường theo tên. Kết nối bất đồng bộ sử dụng `populate_from_pg_type_async`. Tên kiểu không đủ điều kiện (unqualified) tuân theo đường dẫn tìm kiếm (`search_path`) của kết nối. Định danh có lược đồ (schema-qualified) và có dấu nháy tuân theo cú pháp tên kiểu của PostgreSQL. Một truy vấn danh mục (catalog) duy nhất đọc kiểu khả kiến và các trường theo thứ tự của nó, bao gồm cả bố cục rỗng của một kiểu hợp thành có không thuộc tính. Trình điều khiển đăng ký ảnh chụp sau khi giải mã mọi hàng.

`field_by_name` mượn trường được chọn khi tên tồn tại, số lượng phần tử khớp và OID của trường đó khớp với lược đồ. Một giá trị SQL NULL hiện diện có trường mà `value()` trả về `Maybe.None`. Tên bị thiếu, số lượng phần tử cũ hoặc OID không khớp khiến chính thao tác tra cứu trả về `Maybe.None`.

## Mô hình lỗi {#error-model}

Các bộ giải mã phần tải backend trả về `BackendDecodeError` đối với các phản hồi sai định dạng. Trình điều khiển dịch các thông điệp `ErrorResponse` của máy chủ thông qua `dberr_from_pg`. Lớp SQLSTATE `08` tạo ra `DbError.ConnectionFailed`, và lớp `28` tạo ra `DbError.AuthFailed`. Các lớp khác tạo ra `DbError.QueryFailed` kèm SQLSTATE, thông báo của máy chủ và vị trí câu lệnh dạng số tùy chọn. SQLSTATE bị thiếu hoặc không hợp lệ sử dụng `XX000`.

Trình chạy di trú (migration runner) trả về `DbError` gốc khi một bước thất bại và việc dọn dẹp thành công. Nếu việc ghi nhận lỗi, hoàn tác bước trước đó, hoặc nhả khóa cũng thất bại, trình chạy trả về lỗi bộ tiếp hợp với mã `migration_cleanup_failed`. Thông điệp của nó bảo toàn cả hai nguyên nhân và nêu tên pha dọn dẹp. Lỗi kết hợp trả về `false` từ `is_retryable()`.

## Giải mã các hàng truyền dẫn định kiểu {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow` đọc một lát cắt dùng chung gồm các `TypedValue` và một mô tả hàng tùy chọn. Để giải mã một cột, hãy gọi `decode_field<T>(cells, index, desc)`. Chỉ số bắt đầu từ không. Bộ giải mã nhận một khung nhìn một cột của hàng ban đầu và mô tả được cung cấp. Chỉ số nhỏ hơn không hoặc vượt quá cột cuối cùng trả về `DbError.Adapter` với mã `TYPED_ROW_DECODE`.

## Lớp giao diện hàng định kiểu — `PgRow` (được tái xuất dưới tên `core.database.postgres.Row`) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow` (được định nghĩa trong `core.database.postgres.row` và tái xuất từ mô-đun bao dưới tên `core.database.postgres.Row`) là một khung nhìn theo tên cột trên cặp `(RowDescription, List<WireValue>)` ở tầng đường truyền do `PgConnection.simple_query` và `execute_prepared_typed` trả về. Mười một hàm lấy dữ liệu có định kiểu bao phủ các họ kiểu vô hướng và mảng văn bản PostgreSQL đã đăng ký với kiểm tra theo từng OID, kỷ luật NULL nghiêm ngặt, và hỗ trợ định dạng đường truyền TEXT + BINARY trên mọi đường dẫn.

```verum
mount core.database.postgres.{Row};
// Đường dẫn định nghĩa tương đương: mount core.database.postgres.row.PgRow;

let guard = pool.acquire().await?;
let row_result = guard.query_one(
    &"SELECT id, name, active, verified, payload, created_at FROM users WHERE id = $1",
    [Maybe.Some(TvInt4(42))],
).await;
guard.release().await;
let row: Row = row_result?;

let id:         Int               = row.get_int("id")?;
let name:       Text              = row.get_text("name")?;
let active:     Bool              = row.get_bool("active")?;
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // BOOL có thể NULL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // TEXT có thể NULL
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // BYTEA có thể NULL
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

Toàn bộ mười một hàm getter có định kiểu:

| Phương thức | Kiểu trả về | Họ OID | Định dạng đường truyền | Xử lý NULL |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY hội tụ) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY hội tụ) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) hoặc `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) hoặc `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | Văn bản thập phân (TEXT) hoặc big-endian mở rộng dấu (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | Văn bản thập phân (TEXT) hoặc big-endian mở rộng dấu (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `\x<hex>` theo `bytea_output=hex` (TEXT) hoặc byte thô (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `\x<hex>` theo `bytea_output=hex` (TEXT) hoặc byte thô (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Văn bản PostgreSQL đã chuẩn hóa hoặc int64 µs kể từ kỷ nguyên PG (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | Văn bản PostgreSQL đã chuẩn hóa hoặc int64 µs kể từ kỷ nguyên PG (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | Chuỗi `{a,b,"c"}` (TEXT) hoặc mảng nhị phân 1 chiều (mảng rỗng có thể có 0 chiều) | `DbError.DecodeFailed` khi cột NULL; phần tử NULL thu gọn thành `""`, còn phần tử trong ngoặc kép `"NULL"` giữ nguyên văn bản |

Cùng các hàm nội quan (introspection): `column_count()`, `column_index(name) -> Maybe<Int>`, `is_null(name) -> Bool`, `PgRow.new(description, values)` để đấu nối bộ tiếp hợp (`PgRow` dẫn xuất `Clone` và `Debug`). Lỗi qua `DbError.DecodeFailed { fault: DecodeFault { column_index, column_name, expected_type, found_oid, detail } }` cho trường hợp không khớp họ kiểu, và `DbError.Adapter(AdapterSpecific)` kèm mã bộ tiếp hợp `PG_ROW_COL_NOT_FOUND` cho tên cột không xác định.

**Kỷ luật NULL.** `get_X` báo lỗi khi cột là SQL-NULL; `get_X_opt` trả về `Result.Ok(Maybe.None)`. Người gọi truy vấn các cột có thể rỗng (nullable) BẮT BUỘC phải dùng dạng `_opt` — dùng `get_text` trên một cột NULL là lỗi lập trình.

## API truy vấn có tham số — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

Bốn phương thức trên `AsyncPgPoolGuard` chuẩn bị và thực thi một câu lệnh, sau đó thử gọi `close_prepared` sau khi có kết quả thực thi hoặc lỗi thực thi. Mỗi `PgRow` giữ lại giá trị nhị phân và các giá trị SQL null của các cột. Hàm lấy dấu thời gian trả về số nano-giây cho các micro-giây trước và sau kỷ nguyên PostgreSQL, và báo lỗi giải mã đối với dấu thời gian vô cực. Hãy giữ guard cho đến khi thao tác hoàn tất, thu nhận kết quả của nó, rồi thử giải phóng tường minh trước khi lan truyền một lỗi truy vấn thông thường. `release().await` không trả về xác nhận chuyển phát hay phán quyết sức khỏe; việc dọn dẹp khi panic và hủy bỏ vẫn chịu các [giới hạn của pool](./database#connection-pools-and-release).

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// Thu nhận kết quả để lỗi truy vấn thông thường không bỏ qua bước giải phóng.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| Phương thức | Kết quả thành công |
|---|---|
| `query` | Tất cả các hàng dưới dạng `List<PgRow>`. |
| `query_one` | `PgRow` đầu tiên; báo SQLSTATE `02000` khi không có hàng nào. |
| `query_one_opt` | Hàng đầu tiên dưới dạng `Maybe<PgRow>`, với `Maybe.None` cho kết quả rỗng. Các hàng được cung cấp mà không có mô tả tạo ra lỗi bộ tiếp hợp. |
| `execute_with_params` | Thẻ lệnh dưới dạng `Text`, chẳng hạn như `UPDATE 3`. |

Cùng bốn phương thức ủy quyền không tham số chuyển tiếp tới `AsyncPgConnection` bên trong: `execute(sql)`, `simple_query(sql)`, `ping()`, `prepare(sql)`.

**Mã hóa tham số.** Người gọi truyền một `List<Maybe<TypedValue>>` — thường được khởi tạo qua các hàm tạo `Tv*` từ `core.database.postgres.wire.typed`. `Maybe.None` mã hóa thành SQL NULL; `Maybe.Some(value)` chạy qua bộ mã hóa nhị phân theo từng OID và đi vào phần tham số của khung Bind.

**Chiếu kết quả.** Mọi ô từ `List<List<TypedValue>>` của `execute_prepared_typed` được mã hóa thành một `WireValue` định dạng nhị phân (`WireFormat.FmtBinary`) thông qua `core.database.postgres.wire.typed.encode_result_cells`, bảo toàn các giá trị SQL NULL để `PgRow` xử lý cả kết quả TEXT từ truy vấn đơn giản lẫn kết quả nhị phân từ câu lệnh chuẩn bị trước thông qua các hàm lấy dữ liệu thống nhất có kiểm tra OID.

## Trình lắng nghe bất đồng bộ và sao lưu cơ sở {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await` trả về handle sau khi worker xác thực và cấu hình socket. Gọi `subscribe(channel, capacity).await` để tạo trình nhận cục bộ, sau đó gọi `listen(channel).await` để đăng ký kênh với PostgreSQL. Đọc `channel`, `payload` và `sender_pid` từ mỗi thông báo.

`AsyncPgListener` chuyển phát các thông báo nhận được trong lúc xác nhận lệnh `LISTEN` hoặc `UNLISTEN` trước khi đọc khung tiếp theo. Mọi trình đăng ký khớp còn chỗ trống trong hàng đợi đều nhận một bản sao. Hàng đợi đầy sẽ làm rớt bản sao của trình đăng ký đó. Khi tất cả trình gửi lệnh ngắt kết nối, trình lắng nghe gửi cho PostgreSQL một thông điệp `Terminate` và đóng socket.

Mỗi mục tablespace báo cáo OID PostgreSQL của nó (`oid`), đường dẫn nguồn (`location`) và kích thước ước tính theo khối 1024 byte (`size_kb`). Một đoạn tablespace mang theo chỉ số bắt đầu từ không và các byte của nó trong `BseTsChunk { ts_idx, bytes }`.

Các handle `AsyncBaseBackupSession` đã sao chép cùng tiêu thụ một luồng sự kiện. Gọi `close().await` xả các sự kiện chưa đọc và trả về kết quả kết thúc của worker. Mọi handle đều có thể lấy lỗi cơ sở dữ liệu gốc ngay cả sau khi một trình đọc đã tiêu thụ `BseFailed`. Hủy handle cuối cùng sẽ ngắt thao tác đọc socket đang chờ.

Trong trình thông dịch, trình lắng nghe nhường quyền giữa các lần đọc socket, do đó người gọi có thể đăng ký, phát lệnh và nhận thông báo trên cùng kết nối. Khi hàng đợi sự kiện sao lưu đầy, worker nhường quyền cho đến khi trình đọc tạo chỗ trống. Các đoạn tablespace, đoạn manifest và sự kiện cuối cùng giữ nguyên thứ tự giao thức. Trong trình thông dịch, một thao tác đọc đang chờ từ socket sao lưu vẫn có thể chiếm dụng luồng gửi yêu cầu.

## Nhân bản truyền luồng {#streaming-replication}

Một kết nối nhân bản (replication connection) bước vào chế độ truyền luồng khi PostgreSQL gửi `CopyBothResponse`. Khung WAL đầu tiên vẫn khả dụng cho trình đọc. Các bản sao của một kết nối bất đồng bộ dùng chung socket. Thao tác đọc kéo khung theo yêu cầu. Quá trình bắt tay và các lệnh sử dụng tầng truyền dẫn đồng bộ, và các lần đọc truyền luồng nhàn rỗi giải phóng khóa phiên giữa các lần thử có định thời.

`AsyncPgReplicationConnection.attach_cancellation_token` và `LsnTracker.attach_cancellation_token` nhận `&CancellationToken`. Người gọi có thể truyền `source.token()` và giữ quyền kiểm soát qua `source.cancel()`. Kết nối chấp nhận một token đã bị hủy sẵn. Đóng kết nối sẽ rút lại các đăng ký đang chờ của nó.

Đóng một phiên nhân bản đang chạy sẽ gửi một khung `Terminate` của PostgreSQL và giải phóng socket. Nếu việc ghi khung thất bại, `close().await` trả về lỗi truyền dẫn. Một lần đọc tiếp theo báo lỗi kết thúc một lần, rồi trả về `Maybe.None`. Lần đóng thứ hai trên phiên dùng chung thành công.

Đối với nhân bản logic với `pgoutput`, mỗi thay đổi hàng mang theo mô tả quan hệ đang có hiệu lực khi thay đổi đó được giải mã. `PgoRelationCache.record` lưu trữ một bộ mô tả theo ID quan hệ và trả về một `Shared<RelationMessage>`. Thao tác tra cứu chia sẻ cùng bộ mô tả đó. Một thông báo lược đồ đến sau sẽ thay thế mục trong bộ nhớ đệm. Các sự kiện đã được giao vẫn giữ nguyên tên cột và OID kiểu trước đó của chúng, ngay cả sau khi bộ nhớ đệm được giải phóng.

`decode_pgoutput` đọc từng phần tải một lần. Một khởi đầu luồng phân biệt đoạn đầu tiên với đoạn tiếp nối. Một hủy luồng mang theo ID giao dịch cấp cao nhất và ID giao dịch con bị hủy. `position` tùy chọn của nó chứa cả vị trí WAL và dấu thời gian hủy. PostgreSQL gửi cặp này khi truyền luồng song song được bật từ phiên bản giao thức 4 trở đi. Bộ giải mã từ chối cờ sai định dạng, cặp thiếu phần và byte dư trên các thông điệp đã nhận diện. Nó bảo toàn phần tải của các thẻ thông điệp chưa biết. [Định dạng thông điệp nhân bản logic của PostgreSQL](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

Gọi `update_received` khi trình tiêu thụ nhận được WAL, `confirm_flush` sau khi lưu trữ bền vững, và `confirm_apply` sau khi áp dụng ở hạ nguồn. Trình theo dõi báo cáo tiền tố đã áp dụng lên tới vị trí flush đã xác nhận. Quá trình tắt của nó chờ phản hồi định kỳ dừng lại và trả về khi khung trạng thái cuối cùng đã được ghi vào socket. PostgreSQL để lộ các vị trí được báo cáo dưới dạng `write_lsn`, `flush_lsn` và `replay_lsn` trong `pg_stat_replication`.

## Giới hạn hiện tại {#whats-not-in-this-module-yet}

* Các mẫu phục hồi cho nhóm kết nối (tự động kết nối lại + thử lại).
* Bộ giải mã/mã hóa có định kiểu cho `pgvector`.

Xem thêm: [stdlib → database](./database.md) cho bề mặt liên nhà cung cấp, và [stdlib → database (mysql)](./database-mysql.md) cho triển khai tương ứng.
