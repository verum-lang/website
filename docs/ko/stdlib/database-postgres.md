---
sidebar_position: 42
title: "core.database.postgres — 순수 Verum PostgreSQL 드라이버"
description: "libpq나 FFI 심(shim) 없이 구현한 순수 Verum 기반 PostgreSQL v3 와이어 프로토콜입니다. 아핀 트랜잭션, 쿼리 취소, LISTEN/NOTIFY, COPY 스트리밍, SCRAM-SHA-256 인증, 프리페어드 스테이트먼트 캐시를 갖춘 확장 프로토콜을 지원합니다."
status: partial
status_detail: "Ring 5 (domain). core-tests/database/postgres의 인터프리터 커버리지에는 auth/scram, adapter, base_backup, composite_registry, config, connection, copy, error, extended, migrations, notify, pg_prepared_session, pg_stmt_cache, pgoutput, pipeline, pool, async_pool, replication, replication_tracker, row, stmt_cache, transaction, typed_database, typed_row, wire/* 및 async_{base_backup, connection, copy, listener, pgoutput, pgoutput_buffered, pgoutput_typed, replication, typed_database}가 포함되며, 라이브 네트워크 I/O 및 네이티브 AOT 동등성은 별도의 검증이 필요합니다."
locale: "ko"
canonicalId: "stdlib/database-postgres"
canonicalSha256: "faa7ffa88eddb21f"
slug: "/ko/docs/stdlib/database-postgres"
---

# `core.database.postgres` — 순수 Verum PostgreSQL 드라이버 {#core-database-postgres-pure-verum-postgresql-driver}

**Ring 5 (`domain`) — 순수 Verum PostgreSQL v3 와이어 프로토콜 드라이버**

`core.database.postgres`(코드명 **spindle (postgres backend)**)는
PostgreSQL v3 와이어 프로토콜의 순수 Verum 구현입니다.
프로토콜 인코더와 디코더는 `libpq` FFI 심(shim) 없이 Verum으로 작성되었습니다.
다만 기반이 되는 [네트워크 런타임](./net.md)의 의존성까지 제거되는 것은 아닙니다.

이 어댑터는 `core.database.common.protocol`에 정의된 크로스 벤더 프로토콜
(`Adapter`, `Connection`, 아핀 `Transaction`, `Pool`, `Row`, `Params`)을
구현하므로, 핸들러 코드는 SQLite / Postgres / MySQL 백엔드 전반에서 이식 가능합니다.
자세한 내용은 [크로스 벤더 기능 표](./database#postgres-mysql-parity-surface)를 참고하십시오.

## PostgreSQL 드라이버 표면 선택하기 {#choosing-a-postgres-driver-surface}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 동기 단일 연결 쿼리, SCRAM 인증 및 명시적 커넥션 풀링 | `core.database.postgres.{connection, pool}` | `PgConfig`, `connect`, `PgConnection`, `PgPool`, `PgRow` (`Row`), `cancel_running_query` |
| 논블로킹 비동기 쿼리, 커넥션 풀 및 타입 지정 데이터베이스 핸들 | `core.database.postgres.{async_connection, async_pool, async_typed_database}` | `AsyncPgConnection`, `AsyncPgPool`, `AsyncPgPoolGuard`, `async_database_from_pool`, `AsyncPgPreparedSession` |
| 명시적 또는 콜백 범위 ACID 트랜잭션 및 세이브포인트 | `core.database.postgres.transaction` | `with_transaction`, `PgTransaction`, `PgTxOpts`, `AsyncPgTxScope`, `savepoint` |
| 고처리량 프리페어드 스테이트먼트, 클라이언트 측 파이프라이닝 및 대량 `COPY` | `core.database.postgres.{extended, pipeline, copy}` | `PgStmtCache`, `PgPipeline`, `PipelineHandle`, `copy_in`, `copy_out` |
| 실시간 pub/sub 알림(`LISTEN`/`NOTIFY`), 베이스 백업 및 논리 CDC | `core.database.postgres.{notify, async_listener, async_base_backup, replication, pgoutput}` | `NotifyDispatcher`, `AsyncPgListener`, `AsyncBaseBackupSession`, `AsyncPgReplicationConnection`, `decode_pgoutput`, `LsnTracker` |
| SQLite, PostgreSQL, MySQL 전반에 이식 가능한 벤더 중립 코드 | [`core.database.common`](./database) | `Adapter`, `Connection`, `Transaction`, `Pool`, `DbError` |

## 빠른 시작 {#quick-start}

### 순수 설정 빌더 (데이터베이스 서버 없이 실행 가능) {#pure-pg-config}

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

### 연결 및 쿼리 실행 {#connecting-and-querying}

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

## 아키텍처 계층 {#architectural-layers}

```
┌─────────────────────────────────────────────────────────────┐
│ L7  PUBLIC API           PgConnection, PgTransaction        │
├─────────────────────────────────────────────────────────────┤
│ L6  SESSION              취소, listen/notify, copy          │
├─────────────────────────────────────────────────────────────┤
│ L5  EXTENDED PROTOCOL    Parse / Bind / Execute / Sync;      │
│                          연결별 프리페어드 캐시              │
├─────────────────────────────────────────────────────────────┤
│ L4  AUTH                 SCRAM-SHA-256-PLUS, 채널 바인딩    │
├─────────────────────────────────────────────────────────────┤
│ L3  WIRE FRAMES          frontend / backend / 메시지 타입   │
├─────────────────────────────────────────────────────────────┤
│ L2  TLS                  core.net.tls 경유                  │
├─────────────────────────────────────────────────────────────┤
│ L1  TCP                  core.net.tcp.TcpStream 경유        │
└─────────────────────────────────────────────────────────────┘
```

## 연결 열기 {#opening-a-connection}

평문 인터프리터 연결은 SCRAM 인증, 프리페어드 쿼리, 바이너리 및 텍스트 매개변수,
SQL 오류 복구, 명시적 닫기를 지원합니다. 거부된 인증과 TLS 거부 또한 해당 TCP
소켓을 해제합니다.

인터프리터 검증은 레지스트리의 PostgreSQL 저장 경로(신규 프로세스 간 쓰기 및 읽기,
정확한 저장 바이트, 동일한 재시도, 충돌하는 레코드, 제한된 게시자 역할 하에서의
경합하는 라이터)를 다룹니다. 이는 테스트된 저장소 동작을 입증하지만, 완전한 HTTP
게시, 크래시 복구 및 지속적인 풀 세션 재사용은 여전히 애플리케이션 수준의 검증이
필요합니다. PostgreSQL 기반 레지스트리 게시는 프로덕션 환경에 사용할 준비가 되지
않았습니다. 네이티브 컴파일은 여전히 제어 흐름을 가로지르는 패킹 배열(packed-array)
읽기를 거부합니다. TLS 연결에는 별도의 종단 간(end-to-end) 검증이 필요합니다.

```verum
mount core.database.postgres.{PgConfig, PgConnection, connect};

// `new`는 다섯 개의 연결 필드를 위치 인자로 받습니다.
let cfg = PgConfig.new("localhost", 5432, "alice", "secret", "prod")
    .with_application_name("reports")
    .with_connect_timeout_ms(5000);

// 또는 일회성 로컬 인스턴스용 설정:
let cfg = PgConfig.local_dev();

let mut conn = connect(&cfg)?;
let result = conn.simple_query(&"SELECT 1")?;
```

소유된 `PgConfig`는 `Send`를 구현하며 연결을 여는 스레드로 이동할 수 있습니다.

`AsyncPgPool.launch`는 양수인 최댓값과 0 이상 최댓값 이하인 최솟값을 받습니다.
최솟값이 0이면 빈 풀로 시작하여 첫 번째 체크아웃 시점까지 연결 생성을 지연합니다.
크기가 유효하지 않으면 연결을 열기 전에 어댑터 오류 `ASYNC_POOL`을 반환합니다.

동기식 `PgPool` 체크아웃은 정상 반납(healthy) 또는 폐기(discard) 해제를 명시적으로
호출해야 합니다. 비동기 가드는 별도의 채널 기반 반환 경로를 가지며,
아핀 선언만으로 자동 정리가 보장되지는 않습니다. 자세한 내용은
[연결 풀과 해제](./database#connection-pools-and-release)를 참고하십시오.

`async_database_from_pool(pool)`은 `Database<AsyncPgPool, DbReadWriteTx>`를 반환합니다.
`core.database.postgres`에서 `AsyncPgTransactions`를 마운트하면 `begin().await` 또는
`begin_with_opts(&opts).await`를 호출할 수 있습니다. 두 메서드 모두 `AsyncPgTxScope`를
반환합니다. `tx.conn_ref()`에서 문장을 실행하고 `tx.commit().await` 또는
`tx.rollback().await`로 스코프를 종료합니다.

`query_simple`을 사용하려면 `AsyncPgReadDatabase`를, `execute_simple`을 사용하려면
`AsyncPgWriteDatabase`를 마운트합니다. `DbRead` 핸들은 행을 조회할 수 있습니다.
트랜잭션을 시작하려면 `CanTx`가 필요하고, 쓰기를 실행하려면 `CanWrite`가 필요합니다.

## 아핀 `PgTransaction` {#affine-pgtransaction}

`PgTransaction`은 SQLite 핸들과 동일하게 선언된 아핀 규칙을 따릅니다. 즉,
`@must_consume` 요구 사항 없이 최대 한 번의 소비적 사용만 허용합니다.
호출자는 `commit_tx` 또는 `rollback_tx`를 통해 수동 트랜잭션을 종료하고 오류를
처리해야 합니다. 사용하지 않은 핸들이 단순히 아핀이라는 이유만으로 거부되지는
않습니다. 자세한 내용은 [트랜잭션 소유권과 정리 한계](./database#affine-transaction)를 참고하십시오.

`with_transaction`은 콜백이 `Ok`를 반환하면 커밋을 시도하고, `Err`를 반환하면
최선형(best-effort) 롤백을 시도합니다. 롤백 실패가 원래의 본문 오류를 대체하지는
않습니다. 패닉 및 취소 시의 정리는 이 헬퍼나 아핀 선언에 의해 보장되지 않습니다.

비동기 트랜잭션 API는 연결 액터가 `BEGIN`을 확인(acknowledge)한 후
`AsyncPgTransaction`을 반환합니다. 커밋과 롤백은 해당 토큰을 소비합니다.
트랜잭션 및 세이브포인트 헬퍼는 메일박스가 요청을 거부하거나 응답 채널이 닫히면
코드가 `ACTOR_CLOSED`인 어댑터 오류를 반환합니다. 제출 후 응답이 손실된 경우
호출자는 해당 오류만으로 데이터베이스 결과를 추론할 수 없습니다.

`core.database.postgres.async_connection.connect(&cfg, capacity).await`는 서버가
`ReadyForQuery`에 도달한 후 핸들을 반환합니다. 복제본은 동일한 기본 세션에 요청을
제출합니다. `execute(&sql).await`는 서버의 명령 태그를 반환합니다.
`cancel_running_query().await`는 별도의 소켓을 열고 `BackendKeyData`에서 받은 프로세스
ID와 시크릿을 전송합니다. 서버가 키를 생략한 경우 취소는 `CANCEL_NO_KEY`를 반환합니다.

```verum
mount core.database.postgres.{
    PgTransaction, PgTxOpts,
    PgTkSerializable, PgAmReadOnly,
    begin_tx, begin_tx_with, begin_tx_serializable, begin_tx_read_only,
    commit_tx, rollback_tx,
    with_transaction, with_transaction_serializable,
    savepoint, release_savepoint, rollback_to_savepoint,
};

// 권장 방식 — 콜백 콤비네이터.
with_transaction(&mut conn, |c| {
    c.execute(&"INSERT INTO orders (id, total) VALUES (1, 100)")?;
    c.execute(&"UPDATE accounts SET balance = balance - 100 WHERE id = 1")?;
    Result.Ok(())
})?;
```

`PgTxOpts`는 필드를 비공개로 유지하며 `pg_tx_opts_default()`, `.with_isolation(...)`, `.with_mode(...)`, 및 `.with_deferrable(...)`를 통해 트랜잭션 옵션을 구성합니다:

| 옵션 | 값 |
|---|---|
| `isolation: PgTxKind` | `PgTkReadCommitted` (기본값), `PgTkRepeatableRead`, `PgTkSerializable` |
| `mode: PgAccessMode` | `PgAmReadWrite` (기본값), `PgAmReadOnly` |
| `deferrable: PgDeferrable` | `PgDfNone` (기본값), `PgDfDeferrable`, `PgDfNotDeferrable` |

심층 방어(defence-in-depth): `commit_tx`는 (서버 측 모든 `ReadyForQuery`에 의해
갱신되는) `conn.tx_status()`를 검사하여, 연결이 `TxFailedTransaction`(오류 이후
Postgres는 ROLLBACK을 요구함)이거나 `TxIdle`(진행 중인 트랜잭션 없음) 상태이면
실행을 거부합니다 — 조용한 경고 `NOTICE`를 발생시키는 대신 `DbMisuse(...)`를 반환합니다.

`rollback_tx`는 서버가 이미 트랜잭션을 종료한 `TxIdle` 상태에 대해 즉시 `Ok`를
반환합니다. 그렇지 않으면 `ROLLBACK`을 전송하며, 이는 실패할 수 있습니다. 두 종료
함수 모두 오류를 반환하는 경우에도 핸들을 소비하므로, 해당 토큰을 다시 사용하려 하지
말고 재사용 전에 연결을 복구하거나 폐기하십시오. 수동 코드에서는 조기 `?` 연산자로
인해 롤백 시도가 건너뛰어지지 않도록 반환 전에 쿼리 오류를 처리하십시오.

## 쿼리 취소 {#query-cancellation}

Postgres 프로토콜 §6.1.7: 취소 요청은 반드시 *별도의* TCP 연결을 통해 전달되어야
합니다(기존 소켓은 실행 중인 쿼리에 의해 점유되어 있습니다). 드라이버는 시작 시
`BackendKeyData` 프레임에서 `(process_id, secret_key)`를 캡처하며 두 가지 진입점을
제공합니다.

```verum
// 편의 메서드 — 연결에 저장된 backend_key를 사용합니다.
conn.cancel_running_query(&"localhost", 5432)?;

// 독립 실행형 — PgConnection 외부에서 튜플을 보유한 호출자용
// (풀 예약, 슈퍼바이저 워치독, 감사 로그 리플레이 등).
mount core.database.postgres.cancel_running_query_at;
cancel_running_query_at(&"localhost", 5432, pid, secret_key, Maybe.None)?;
```

취소 소켓을 로컬 엔드포인트에 바인딩하려면 `Maybe.Some(local_addr)`를 전달하십시오.
`Maybe.None`을 전달하면 운영체제가 출발지 주소를 선택합니다. 두 형태 모두 IPv6
리터럴을 포함하여 호스트 이름과 포트를 함께 해석합니다. 성공 반환은 드라이버가
전체 요청을 기록했음을 의미합니다. PostgreSQL은 응답을 보내지 않으며 이미 쿼리를
완료했을 수도 있습니다.

`PgConnection.cancel_running_query`는 가능한 경우 기본 연결의 로컬 IP와 IPv6
인터페이스 스코프를 사용합니다. 운영체제는 기본 세션의 연결이 유지될 수 있도록
취소 소켓에 별도의 로컬 포트를 할당합니다.

## LISTEN / NOTIFY {#listen-notify}

```verum
// 구독.
conn.listen(&"orders_channel")?;

// 게시 (SQL 표준에 따라 페이로드의 작은따옴표를 이스케이프합니다).
conn.notify(&"orders_channel", &"order_id=42")?;

// 대기 중인 모든 와이어 수준 NotificationResponse 항목 비우기.
let pending = conn.take_notifications();
let _pending_count = pending.len();

// 연결에 최소 하나의 알림이 도착할 때까지 대기.
let batch = conn.wait_for_notification()?;
```

`NotificationResponse`는 내부 와이어 프레임입니다(필드는 비공개이며 접근자는 `core.database.postgres` 범위로 제한됩니다). `Notification`에 공개 `channel`, `payload`, 및 `sender_pid` 필드가 있는 애플리케이션 수준 pub/sub의 경우 `core.database.postgres.notify.NotifyDispatcher` / `NotificationStream`(동기) 또는 `connect_listener_async` / `AsyncPgListener`(비동기, [비동기 리스너 및 베이스 백업](#asynchronous-listeners-and-base-backups) 참조)를 사용하십시오.

구현: `read_message`는 쿼리 라운드 사이에 서버가 `BmNotification(...)` 프레임을
푸시할 때마다 이를 `conn.notifications`로 자동 역다중화(auto-demux)합니다.
상위 수준 호출자는 동기식 응답 스트림만 보게 되며, 알림은 투명하게 누적됩니다.

## COPY FROM / TO — 대량 스트리밍 {#copy-from-to-bulk-streaming}

서버가 행별 Parse+Bind 왕복을 건너뛰기 때문에 파이프라인 방식의 `INSERT`보다도
대량 수집(bulk ingest)에서 5–10배 빠릅니다.

```verum
mount core.database.postgres.copy.{copy_in, copy_out};

// 대량 수집 — List<Text> 항목당 한 행, 탭으로 구분됨.
let n_rows = copy_in(&"events")
    .with_columns(["ts", "user_id", "kind"])
    .run(&mut conn, &rows)?;

// 대량 내보내기.
let chunks = copy_out(&"users")
    .with_columns(["id", "email"])
    .run(&mut conn)?;
```

`PgConnection`의 저수준 드라이버 메서드:

* `copy_in_bytes(sql, rows: &List<List<Byte>>) -> Result<Int, DbError>`
* `copy_in_text_lines(sql, rows: &List<Text>) -> Result<Int, DbError>` — 개행 자동 종료
* `copy_fail_in(reason: &Text) -> Result<(), DbError>` — 스트림 도중 중단
* `copy_out_bytes(sql) -> Result<List<List<Byte>>, DbError>`

## SCRAM-SHA-256-PLUS 인증 {#scram-sha-256-plus-authentication}

`core.database.postgres.auth.scram`은 SCRAM-SHA-256을 구현하며 인증이 성공하기 전에
서버 서명을 검증합니다. TLS가 활성화되어 있고 서버가 `SCRAM-SHA-256-PLUS`를
제공하면 드라이버는 채널 바인딩을 위해 서버 인증서 해시를 사용하며, 인증서 해시가
누락되면 인증에 실패합니다.

클라이언트는 정렬된 nonce, salt 및 반복 횟수 속성을 요구하고, 지원되지 않는 필수
확장 및 중복 인증 속성을 거부하며, 서버 nonce가 클라이언트 nonce를 확장할 것을
요구합니다. 잘못된 형식의 챌린지는 클라이언트를 실패 상태로 남깁니다. 독립적인
암호화 벡터가 일반 증명과 채널 바인딩 증명 및 서버 검증을 포괄합니다.

평문(cleartext) 암호 및 MD5 챌린지는 런타임에 거부됩니다. `trust`를 사용하는 서버는
암호 챌린지 없이 인증 성공을 보낼 수 있으므로, 서버가 SCRAM을 요구하도록 구성하십시오.
`@allow_legacy_auth` 옵트인(opt-in) 기능은 제공되지 않습니다.

`PgConfig.with_connect_timeout_ms(ms)`는 해석된 주소들에 대한 TCP 연결 제한 시간을
설정합니다. 0을 지정하면 블로킹 TCP 연결 시도를 선택합니다. TLS 협상과 SCRAM
인증은 연결된 스트림의 블로킹 읽기 및 쓰기를 사용합니다.

`PtmDisable`은 평문을 사용합니다. 다른 모드는 먼저 TCP 연결에서 `SSLRequest`를
전송합니다. `PtmAllow`는 서버의 평문 거부를 허용합니다. 나머지 모드는 서버가 TLS를
거부하면 `TLS_REJECTED_BY_SERVER`를 보고합니다. 서버가 수락했으나 TLS 제공자가
실패하면 드라이버는 `TLS_HANDSHAKE_FAILED`를 보고합니다. `PtmVerifyCa`와
`PtmVerifyFull`은 모두 호스트 이름을 포함한 전체 인증서 검증을 요청합니다.

## 확장 프로토콜 {#extended-protocol}

`core.database.postgres.extended`는 Parse / Bind / Describe /
Execute / Sync를 다룹니다. `core.database.postgres.pg_stmt_cache`의 연결별 LRU는
기본적으로 128개의 프리페어드 스테이트먼트를 보관합니다. 캐시 적중 시 Parse를
건너뜁니다.

`PgStmtCache.lookup(&sql)`과 `invalidate(&sql)`은 원본 SQL 텍스트를 비교합니다.
따옴표로 묶인 값 내부의 공백은 유의미한 문자로 취급됩니다. `insert(statement)`는
프리페어드 스테이트먼트에 기록된 SQL을 사용하며, 캐시에서 밀려난 서버 핸들이 있으면
호출자가 닫을 수 있도록 반환합니다.

`AsyncPgPreparedSession`은 비동기 핸들의 복제본을 포함하여 하나의 물리적 연결과
함께 사용하십시오. 실행 시 SQLSTATE `26000`(`invalid_sql_statement_name`)을 보고하면
`query_cached`는 SQL을 다시 준비(prepare)하고 원래의 타입이 지정된 매개변수로 한 번
더 실행합니다. 두 번째 `26000` 오류나 기타 실행 오류는 호출자에게 그대로 전달됩니다.

### 파이프라인 배치 {#pipeline-batches}

`PgPipeline.submit`은 인코딩된 요청을 받아 아핀 `PipelineHandle`을 반환합니다. 연결 드라이버는 후행 `Sync` 하나와 함께 배치를 기록하고 제출 순서대로 해당 핸들로 응답을 라우팅합니다. 연결을 펌핑(pump)한 후 `handle.wait()`를 한 번 호출하여 결과를 가져오십시오. 핸들은 제출 순서와 다른 순서로 수집할 수 있습니다.

와이어 수준에서 `flush_into`는 `Sync` 라운드가 미완료 상태인 동안 0을 반환합니다. `ErrorResponse`는 실패한 문장에 도달합니다. `ReadyForQuery` 시점에 같은 배치로 전송된 후속 문장들은 `PIPELINE_ABORTED`를 수신합니다. 플러시 이후에 큐에 대기한 문장들은 다음 배치에서 계속 사용할 수 있습니다. 종료 응답이 누락된 채 조기에 `ReadyForQuery`가 도착하면 영향을 받은 문장들에 `PIPELINE_INCOMPLETE`가 생성됩니다. 파이프라인을 닫거나 드롭하면 대기 중인 핸들들을 깨웁니다.

## 와이어 프로토콜 인터페이스 {#wire-protocol-surface}

프레임 빌더와 파서는 `core.database.postgres.wire` 아래에 위치합니다.

| 모듈 | 인터페이스 |
|---|---|
| `wire.frame` | `try_parse_tagged(bytes)`는 길이 접두사 프레임을 읽습니다. `into_frame()`은 디코딩된 `PgFrame`을 반환합니다. `into_parts()`는 프레임과 함께 태그 및 길이 필드를 포함하여 소비된 입력 바이트 수를 반환합니다. |
| `wire.frontend` | `startup`, `simple_query`, `parse`, `bind`, `execute`, `sync`, `flush`, `terminate`, `cancel_request`, `copy_data`, `copy_done`, `copy_fail`, SCRAM 헬퍼 |
| `wire.backend` | `parse_backend(frame, formats)` → `BackendMessage`; `BmAuth` / `BmReadyForQuery` / `BmRowDescription` / `BmDataRow` / `BmCommandComplete` / `BmError` / `BmNotice` / `BmNotification` / `BmCopyInResponse` / `BmCopyOutResponse` / `BmCopyData` / `BmCopyDone` / `BmParseComplete` / `BmBindComplete` / `BmCloseComplete` 등 |
| `wire.types` | `BE_*` / `FE_*` 바이트 상수, `TX_*` 상태 바이트, `AUTH_*` SASL 하위 코드 |

`DataRow`에서 컬럼 길이가 `-1`이면 SQL NULL을 나타내고 길이가 `0`이면 존재하는 빈 값을 나타냅니다. 두 행 디코더 모두 잘린 컬럼, 그 외의 음수 길이, 선언된 컬럼 뒤의 추가 바이트를 거부합니다. `parse_data_row_arena(payload, formats, arena)`는 NULL이 아닌 각 컬럼을 `ArenaWireRow`로 감싼 `ArenaSlice`로서 연결의 `SpindleArena`에 디코딩하며, 행 단위 `ArenaScope` 내부에서 실행되어 실패한 행의 부분 할당을 롤백합니다.

아레나 기반 행은 해당 행을 생성한 동일한 `SpindleArena`로 읽어야 합니다. `SpindleArena`는 `GenerationalArena`의 청크 고정(chunked pinning) 확장에 위임하므로, 아레나가 커질 때 이전 메모리를 재배치하거나 해제하는 대신 새 청크를 할당하고 기존 청크를 제자리에 고정합니다. 따라서 디코딩된 `ArenaSlice` 값과 `ArenaWireRow` 결과는 행 내부 및 다중 행 아레나 확장 전반에 걸쳐 원래의 백킹 주소에서 계속 유효하게 유지됩니다. 쿼리 스코프(`ArenaScope.discard` / `with_query_scope`)를 폐기하면 해당 스코프 안에서 추가된 모든 청크에 걸쳐 스냅샷을 되감고 그 내부에서 이루어진 할당(존재하는 빈 필드 포함)을 만료시키지만, 이전 스코프의 할당은 계속 읽을 수 있는 상태로 남깁니다. 리셋(풀링된 연결이 정상 반납될 때 실행되는 `SpindleArena.reset()`)은 은퇴한 청크를 해제하고 활성 버퍼를 재사용하며 공유 세대(generation)를 증가시키므로, 리셋 이전의 모든 `ArenaSlice`와 `ArenaWireRow`는 무효화(stale)됩니다. `destroy()`는 모든 청크를 해제하고 모든 슬라이스를 무효화합니다. 스코프 되감기나 아레나 리셋 이후에도 컬럼 바이트를 유지하려면 슬라이스가 유효한 동안 `slice.to_owned(&arena)`를 호출하십시오.

## 바이너리 타입 코덱 {#binary-type-codecs}

`core.database.postgres.wire.codec`은 PostgreSQL 기본 내장 스칼라, 배열,
범위(range) 및 복합 타입의 와이어 수준 바이너리 코덱을 제공합니다. 이 코덱은 인코드 경로와 디코드 경로를
분리하여, 매개변수 바인딩(Verum 값 → PG 바이트)과 행 디코딩(PG 바이트 → Verum 값)이
타입별로 독립적으로 발전할 수 있도록 합니다.

디스패치 테이블 `supports_binary`는 바이너리 경로가 처리할 수 있는 모든 타입에 대해
`true`를 반환합니다. 테이블에 없는 타입은 텍스트 기반 `FmtText` 표현으로 폴백하므로
특수한 OID 때문에 연결이 막히는 일이 없습니다.

### 지원 범위 매트릭스 {#coverage-matrix}

| PG 타입 | 디코드 | 인코드 | 비고 |
|---|---|---|---|
| `BOOL` / `BYTEA` | ✓ | ✓ | 패스스루(pass-through) |
| `INT2` / `INT4` / `INT8` | ✓ | ✓ | 네트워크 바이트 순서 |
| `FLOAT4` / `FLOAT8` | ✓ | ✓ | IEEE 754 |
| `TEXT` / `VARCHAR` | ✓ | ✓ | UTF-8 |
| `UUID` | ✓ | ✓ | 16바이트 |
| `DATE` / `TIME` / `TIMESTAMP[TZ]` | ✓ | ✓ | µs 정밀도 Postgres 에포크 |
| `INTERVAL` | ✓ | ✓ | (months, days, µs) 삼중쌍 |
| `JSON` / `JSONB` | ✓ | ✓ | JSONB 버전 바이트 보존 |
| `INET` / `CIDR` | ✓ | ✓ | 패밀리 바이트 + 프리픽스 |
| **`NUMERIC`** | ✓ | ✓ | 정수 빠른 경로 및 `Decimal` / `BigDecimal` / 텍스트 바이너리 인코더 |
| **`tsvector`** | ✓ | — | 바이너리 디코드; 인코드는 서버 측 `to_tsvector` 경유 |
| **`composite` / `record`** | ✓ | ✓ | `decode_composite` / `encode_composite`를 통한 필드당 `(type_oid, ArenaSlice)` |
| 위 모든 `T`에 대한 **`array<T>`** | ✓ | ✓ | 헤더 + 요소별 디스패치 |
| `range<T>` | ✓ | ✓ | `(lower, upper, flags)` |

와이어 코덱은 `NUMERIC`과 `tsvector`를 포함한 PostgreSQL 기본 내장 스칼라,
배열 및 복합 타입을 포괄합니다. 매개변수 바인딩은 내장 타입에 대해 `FmtText`로
폴백하지 않고 이 코덱들을 사용합니다.

### 숫자 매개변수 {#numeric-parameters}

정수에는 `encode_numeric_from_int`를 사용하십시오. 십진수(decimal) 및 텍스트 인코더는
동일한 출력 버퍼와 가변 연결 아레나를 받습니다. 각 함수는 매개변수가 기록되었는지
여부를 나타내는 불리언을 반환합니다. 바이너리 디코더는 입력 슬라이스와 해당 아레나를 받습니다.

```verum
mount core.database.common.arena.SpindleArena;
mount core.database.common.types.ArenaWireBuf;
mount core.database.postgres.wire.codec.encode_numeric_from_int;

fn write_amount(buf: &mut ArenaWireBuf, arena: &mut SpindleArena, amount: Int) -> Bool {
    encode_numeric_from_int(buf, arena, amount)
}
```

### 텍스트 검색 벡터 읽기 {#reading-a-text-search-vector}

`decode_tsvector(&slice, &arena)`를 호출하고 반환된 벡터에서 `lexemes()`를 사용하십시오.
각 어휘소(lexeme)는 텍스트를 아레나 슬라이스로, 위치 정보를 차용된 시퀀스로 노출합니다.
위치 정보가 제거된(stripped) 어휘소는 빈 시퀀스를 가집니다. PostgreSQL의 위치는 1부터
단어를 셉니다. 가중치 D, C, B, A는 각각 0, 1, 2, 3의 값을 가집니다.

```verum
mount core.database.postgres.wire.codec.PgTsPosition;

fn is_title_match(hit: &PgTsPosition) -> Bool {
    hit.position() == 1 && hit.weight() == 3
}
```

### 복합 타입 필드 {#composite-fields}

바이너리 레코드를 읽으려면 `decode_composite(&slice, &arena)`를 호출하십시오. 디코딩된 값은
`field_count()`와 `into_fields()`를 노출합니다. 각 필드는 `type_oid()`를 통해 PostgreSQL
타입 OID를 제공합니다. 소비 메서드 `into_parts()`는 OID와 선택적 아레나 슬라이스를 반환합니다.
슬라이스가 없으면 SQL NULL을 의미합니다. 존재하는 필드를 읽을 때는 동일한 아레나를 사용하십시오.

`encode_composite(buf, arena, fields)`는 가변 `SpindleArena`를 통해 `ArenaWireBuf`에
필드 시퀀스를 기록합니다.

타입이 지정된 접근을 위해 `decode_composite_at`은 `TypedValue.TvComposite(TypedComposite)`를 감싼 `Result<TypedValue, DbError>`를 반환합니다. 내부 `TypedComposite`의 `arity()` 및 `field_at(index)` 메서드는 PostgreSQL 선언 순서대로 필드를 노출합니다. 각 필드는 값이 SQL NULL인 경우에도 와이어 타입 OID를 유지합니다.

이름으로 필드를 조회하려면 연결 및 `CompositeRegistry`와 함께 `populate_from_pg_type`을
사용하십시오. 비동기 연결에서는 `populate_from_pg_type_async`를 사용합니다. 수식되지 않은
타입 이름은 연결의 `search_path`를 따릅니다. 스키마 수식 식별자와 따옴표로 묶인 식별자는
PostgreSQL의 타입 이름 문법을 따릅니다. 단일 카탈로그 쿼리가 속성이 0개인 복합 타입의
빈 레이아웃을 포함해 가시적인 타입과 정렬된 필드를 읽습니다. 드라이버는 모든 행을
디코딩한 후 스냅샷을 등록합니다.

`field_by_name`은 이름이 존재하고, 항수(arity)가 일치하며, 해당 필드의 OID가 스키마와
일치할 때 선택된 필드를 차용합니다. 존재하는 SQL NULL은 `value()`가 `Maybe.None`인 필드를
가집니다. 누락된 이름, 오래된 항수 또는 일치하지 않는 OID가 있는 경우 조회 자체가
`Maybe.None`을 반환합니다.

## 오류 모델 {#error-model}

백엔드 페이로드 디코더는 잘못된 형식의 응답에 대해 `BackendDecodeError`를 반환합니다.
드라이버는 `dberr_from_pg`를 통해 서버의 `ErrorResponse` 메시지를 변환합니다.
SQLSTATE 클래스 `08`은 `DbError.ConnectionFailed`를, 클래스 `28`은
`DbError.AuthFailed`를 생성합니다. 다른 클래스는 SQLSTATE, 서버 메시지 및 선택적
숫자 문장 위치와 함께 `DbError.QueryFailed`를 생성합니다. SQLSTATE가 누락되었거나
유효하지 않으면 `XX000`을 사용합니다.

마이그레이션 실행기는 단계가 실패하고 정리가 성공하면 원래의 `DbError`를 반환합니다.
실패 기록, 이전 단계 롤백 또는 잠금 해제까지 실패하면 실행기는 코드가
`migration_cleanup_failed`인 어댑터 오류를 반환합니다. 해당 메시지는 두 원인을 모두
보존하고 정리 단계의 이름을 명시합니다. 이 결합된 오류는 `is_retryable()`에서
`false`를 보고합니다.

## 타입이 지정된 와이어 행 디코딩 {#decoding-typed-wire-rows}

`core.database.postgres.typed_row.TypedRow`는 `TypedValue`의 공유 슬라이스와
선택적 행 설명(row description)을 읽습니다. 단일 컬럼을 디코딩하려면
`decode_field<T>(cells, index, desc)`를 호출하십시오. 인덱스는 0부터 시작합니다.
디코더는 원본 행의 1컬럼 뷰와 제공된 설명을 받습니다. 인덱스가 0보다 작거나
마지막 컬럼을 벗어나면 코드가 `TYPED_ROW_DECODE`인 `DbError.Adapter`를 반환합니다.

## 타입이 지정된 행 파사드 — `PgRow` (`core.database.postgres.Row`로 재내보내기) {#typed-row-façade-pgrow-re-exported-as-core-database-postgres-row}

`PgRow`(`core.database.postgres.row`에 정의되고 우산 모듈에서 `core.database.postgres.Row`로 재내보냄)는 `PgConnection.simple_query`와 `execute_prepared_typed`가 반환하는 와이어 수준의 `(RowDescription, List<WireValue>)` 쌍 위에 구축된 컬럼 이름 기반 키 뷰입니다. 11개의 타입 지정 게터가 OID별 가드, 엄격한 NULL 규율, 그리고 모든 경로에서의 TEXT + BINARY 와이어 포맷 지원과 함께 등록된 PostgreSQL 스칼라 및 텍스트 배열 패밀리를 다룹니다.

```verum
mount core.database.postgres.{Row};
// 동등한 정의 경로: mount core.database.postgres.row.PgRow;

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
let verified:   Maybe<Bool>       = row.get_bool_opt("verified")?;    // nullable BOOL
let nickname:   Maybe<Text>       = row.get_text_opt("nickname")?;    // nullable TEXT
let payload:    Maybe<List<Byte>> = row.get_bytes_opt("payload")?;    // nullable BYTEA
let created_at: Rfc3339Time       = row.get_timestamp("created_at")?;
```

11개의 모든 타입 지정 게터:

| 메서드 | 반환 타입 | OID 패밀리 | 와이어 포맷 | NULL 처리 |
|---|---|---|---|---|
| `get_text` | `Result<Text, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY 합류) | `DbError.DecodeFailed` |
| `get_text_opt` | `Result<Maybe<Text>, DbError>` | `TEXT`, `VARCHAR`, `BPCHAR` | UTF-8 (TEXT + BINARY 합류) | `Result.Ok(Maybe.None)` |
| `get_bool` | `Result<Bool, DbError>` | `BOOL` | `t`/`f` (TEXT) 또는 `0x00`/`0x01` (BINARY) | `DbError.DecodeFailed` |
| `get_bool_opt` | `Result<Maybe<Bool>, DbError>` | `BOOL` | `t`/`f` (TEXT) 또는 `0x00`/`0x01` (BINARY) | `Result.Ok(Maybe.None)` |
| `get_int` | `Result<Int, DbError>` | `INT2`, `INT4`, `INT8` | 10진수 텍스트 (TEXT) 또는 부호 확장 빅 엔디언 (BINARY) | `DbError.DecodeFailed` |
| `get_int_opt` | `Result<Maybe<Int>, DbError>` | `INT2`, `INT4`, `INT8` | 10진수 텍스트 (TEXT) 또는 부호 확장 빅 엔디언 (BINARY) | `Result.Ok(Maybe.None)` |
| `get_bytes` | `Result<List<Byte>, DbError>` | `BYTEA` | `bytea_output=hex` 기준 `\x<hex>` (TEXT) 또는 원시 바이트 (BINARY) | `DbError.DecodeFailed` |
| `get_bytes_opt` | `Result<Maybe<List<Byte>>, DbError>` | `BYTEA` | `bytea_output=hex` 기준 `\x<hex>` (TEXT) 또는 원시 바이트 (BINARY) | `Result.Ok(Maybe.None)` |
| `get_timestamp` | `Result<Rfc3339Time, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | 정규화된 PostgreSQL 텍스트 또는 PG 에포크 기준 int64 µs (BINARY) | `DbError.DecodeFailed` |
| `get_timestamp_opt` | `Result<Maybe<Rfc3339Time>, DbError>` | `TIMESTAMP`, `TIMESTAMPTZ` | 정규화된 PostgreSQL 텍스트 또는 PG 에포크 기준 int64 µs (BINARY) | `Result.Ok(Maybe.None)` |
| `get_text_array` | `Result<List<Text>, DbError>` | `_text` (1009), `_varchar` (1015), `_bpchar` (1014) | `{a,b,"c"}` 리터럴 (TEXT) 또는 1차원 바이너리 배열(빈 배열은 차원이 0일 수 있음) | 컬럼 NULL 시 `DbError.DecodeFailed`; NULL 요소는 `""`로 축약되며 따옴표로 묶인 `"NULL"`은 텍스트 유지 |

또한 내부 검사(introspection) 메서드로 `column_count()`, `column_index(name) -> Maybe<Int>`,
`is_null(name) -> Bool`, 어댑터 연결용 `PgRow.new(description, values)`(`PgRow`는 `Clone`과 `Debug`를 파생함)를 제공합니다.
타입 패밀리 불일치 시에는 `DbError.DecodeFailed { fault: DecodeFault { column_index, column_name, expected_type, found_oid, detail } }`를,
알 수 없는 컬럼 이름에 대해서는 어댑터 코드 `PG_ROW_COL_NOT_FOUND`를 담은 `DbError.Adapter(AdapterSpecific)`를 반환합니다.

**NULL 규율.** `get_X`는 컬럼이 SQL NULL일 때 오류를 반환하며, `get_X_opt`는
`Result.Ok(Maybe.None)`을 반환합니다. 널 허용(nullable) 컬럼을 조회하는 호출자는
반드시 `_opt` 형태를 사용해야 합니다 — NULL 컬럼에 `get_text`를 사용하는 것은
프로그래머 오류입니다.

## 매개변수화 쿼리 API — `AsyncPgPoolGuard` {#parameterised-query-api-asyncpgpoolguard}

`AsyncPgPoolGuard`의 네 가지 메서드는 문장을 준비(prepare)하고 실행한 뒤,
실행 결과나 실행 오류 중 무엇이 나오든 `close_prepared`를 시도합니다. 각 `PgRow`는
컬럼의 바이너리 값과 SQL null을 유지합니다. 타임스탬프 게터는 PostgreSQL 에포크
이전 및 이후의 마이크로초에 대해 나노초를 반환하며, 무한(infinite) 타임스탬프에
대해서는 디코드 오류를 보고합니다. 작업이 완료될 때까지 가드를 유지하고 결과를
포착한 다음, 일반적인 쿼리 오류를 전파하기 전에 명시적으로 해제를 시도하십시오.
`release().await`는 전달 확인이나 상태 판정을 반환하지 않으며, 패닉 및 취소 정리는
여전히 [풀 제약 사항](./database#connection-pools-and-release)의 적용을 받습니다.

```verum
let pool: AsyncPgPool = ...;
let conn = pool.acquire().await?;

// 일반 쿼리 오류로 인해 해제가 건너뛰어지지 않도록 결과를 먼저 포착합니다.
let query_result = conn.query(
    &"SELECT * FROM users WHERE active = $1",
    [Maybe.Some(TvBool(true))],
).await;
conn.release().await;
let rows: List<PgRow> = query_result?;
```

| 메서드 | 성공 결과 |
|---|---|
| `query` | `List<PgRow>` 형태의 모든 행. |
| `query_one` | 첫 번째 `PgRow`; 행이 없으면 SQLSTATE `02000` 보고. |
| `query_one_opt` | `Maybe<PgRow>` 형태의 첫 번째 행, 빈 결과는 `Maybe.None`. 설명(description) 없이 제공된 행은 어댑터 오류를 생성. |
| `execute_with_params` | `UPDATE 3`과 같은 `Text` 형태의 명령 태그. |

그 외에 내부 `AsyncPgConnection`으로 위임하는 네 가지 매개변수 없는 메서드도 제공합니다:
`execute(sql)`, `simple_query(sql)`, `ping()`, `prepare(sql)`.

**매개변수 인코딩.** 호출자는 일반적으로 `core.database.postgres.wire.typed`의
`Tv*` 생성자를 통해 구성한 `List<Maybe<TypedValue>>`를 전달합니다. `Maybe.None`은
SQL NULL로 인코딩되며, `Maybe.Some(value)`는 OID별 바이너리 인코더를 거쳐 Bind
프레임의 매개변수 섹션에 기록됩니다.

**결과 투영.** `execute_prepared_typed`의 `List<List<TypedValue>>`에 있는 모든 셀은
`core.database.postgres.wire.typed.encode_result_cells`를 통해 바이너리 형식의
`WireValue`(`WireFormat.FmtBinary`)로 인코딩되며 SQL NULL을 보존하므로, `PgRow`가
통합된 OID 검사 게터를 통해 단순 쿼리 TEXT 결과와 프리페어드 스테이트먼트
바이너리 결과를 모두 처리합니다.

## 비동기 리스너 및 베이스 백업 {#asynchronous-listeners-and-base-backups}

`connect_listener_async(config).await`는 워커가 인증을 마치고 소켓을 구성한 후 핸들을 반환합니다. 로컬 수신자를 생성하려면 `subscribe(channel, capacity).await`를 호출한 뒤, PostgreSQL에 채널을 등록하기 위해 `listen(channel).await`를 호출하십시오. 각 알림에서 `channel`, `payload` 및 `sender_pid`를 읽을 수 있습니다.

`AsyncPgListener`는 `LISTEN` 또는 `UNLISTEN` 명령의 확인 응답 중에 수신된 알림을 다음 프레임을 읽기 전에 전달합니다. 큐에 여유 공간이 있는 모든 일치하는 구독자가 사본을 받습니다. 큐가 가득 찬 경우 해당 구독자의 사본은 폐기됩니다. 모든 명령 송신자가 연결을 끊으면 리스너는 PostgreSQL에 `Terminate` 메시지를 전송하고 소켓을 닫습니다.

각 테이블스페이스 항목은 PostgreSQL OID(`oid`), 원본 경로(`location`) 및 1024바이트 블록 단위의 예상 크기(`size_kb`)를 보고합니다. 테이블스페이스 청크는 `BseTsChunk { ts_idx, bytes }`에 0부터 시작하는 인덱스와 바이트를 담습니다.

복제된 `AsyncBaseBackupSession` 핸들은 하나의 이벤트 스트림을 소비합니다. `close().await`를 호출하면 읽지 않은 이벤트를 비우고 워커의 종료 결과를 반환합니다. 한 리더가 이미 `BseFailed`를 소비한 뒤에도 모든 핸들은 원래의 데이터베이스 오류를 가져올 수 있습니다. 마지막 핸들을 드롭하면 대기 중인 소켓 읽기를 중단합니다.

인터프리터에서 리스너는 소켓 읽기 사이에 양보(yield)하므로 호출자가 동일한 연결에서 구독하고, 명령을 내리고, 알림을 받을 수 있습니다. 백업 이벤트 큐가 가득 차면 워커는 리더가 공간을 확보할 때까지 양보합니다. 테이블스페이스 청크, 매니페스트 청크 및 최종 이벤트는 프로토콜 순서를 유지합니다. 인터프리터에서는 백업 소켓의 대기 중인 읽기가 여전히 제출 스레드를 점유할 수 있습니다.

## 스트리밍 복제 {#streaming-replication}

복제 연결은 PostgreSQL이 `CopyBothResponse`를 전송할 때 스트리밍 모드로 전환됩니다.
첫 번째 WAL 프레임은 리더가 계속 사용할 수 있습니다. 비동기 연결의 복제본은 소켓을
공유합니다. 읽기는 요청 시 프레임을 가져옵니다. 핸드셰이크와 명령은 동기 전송을
사용하며, 유휴 스트리밍 읽기는 시간 제한된 시도 사이에 세션 잠금을 해제합니다.

`AsyncPgReplicationConnection.attach_cancellation_token`과
`LsnTracker.attach_cancellation_token`은 `&CancellationToken`을 받습니다. 호출자는
`source.token()`을 전달하고 `source.cancel()`을 통해 제어를 유지할 수 있습니다.
연결은 이미 취소된 토큰도 수락합니다. 연결을 닫으면 미완료 등록이 철회됩니다.

활성 복제 세션을 닫으면 하나의 PostgreSQL `Terminate` 프레임을 전송하고 소켓을
해제합니다. 프레임 쓰기에 실패하면 `close().await`가 전송 오류를 반환합니다. 이후의
읽기는 종료 오류를 한 번 보고한 뒤 `Maybe.None`을 반환합니다. 공유 세션에 대한
두 번째 닫기는 성공합니다.

`pgoutput`을 사용한 논리적 복제의 경우, 각 행 변경은 변경이 디코딩될 당시 유효하던
관계 설명(relation description)을 함께 유지합니다. `PgoRelationCache.record`는
관계 ID별로 디스크립터를 저장하고 `Shared<RelationMessage>`를 반환합니다. 조회는
해당 동일한 디스크립터를 공유합니다. 이후의 스키마 공지는 캐시 항목을 교체합니다.
이미 전달된 이벤트는 캐시가 해제된 후에도 이전 컬럼 이름과 타입 OID를 유지합니다.

`decode_pgoutput`은 한 번에 하나의 페이로드를 읽습니다. 스트림 시작은 첫 번째
세그먼트와 연속(continuation) 세그먼트를 구분합니다. 스트림 중단은 최상위 트랜잭션
ID와 중단된 하위 트랜잭션 ID를 포함합니다. 선택적 `position`에는 WAL 위치와 중단
타임스탬프가 모두 담깁니다. PostgreSQL은 프로토콜 버전 4 이상에서 병렬 스트리밍이
활성화된 경우 이 쌍을 전송합니다. 디코더는 인식된 메시지의 잘못된 플래그, 부분 쌍
및 추가 바이트를 거부합니다. 알 수 없는 메시지 태그의 페이로드는 그대로 보존합니다.
[PostgreSQL 논리적 복제 메시지 형식](https://www.postgresql.org/docs/current/protocol-logicalrep-message-formats.html).

컨슈머가 WAL을 수신할 때 `update_received`를, 지속성 있는 저장 후에는
`confirm_flush`를, 다운스트림 적용 후에는 `confirm_apply`를 호출하십시오. 트래커는
확인된 플러시 위치까지의 적용된 접두사(applied prefix)를 보고합니다. 종료 시
주기적 피드백이 중지될 때까지 기다린 후 최종 상태 프레임이 소켓에 기록되면
반환합니다. PostgreSQL은 보고된 위치를 `pg_stat_replication`의 `write_lsn`,
`flush_lsn`, `replay_lsn`으로 노출합니다.

## 현재 제약 사항 {#whats-not-in-this-module-yet}

* 연결 풀 복원력 패턴(자동 재연결 및 재시도).
* `pgvector` 타입 코덱.

참고: 크로스 벤더 인터페이스는 [stdlib → database](./database.md)를,
자매 구현은 [stdlib → database (mysql)](./database-mysql.md)를
참고하십시오.
