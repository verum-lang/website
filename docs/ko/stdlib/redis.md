---
sidebar_position: 22
title: "Redis (redis)"
description: "Ring 5의 다목적 Redis 클라이언트 — RESP2/RESP3 코덱, 플루언트 RedisConfig 빌더를 갖춘 풀링 TCP 클라이언트, 46개 타입 지정 명령어, 스트림, Pub/Sub 게시, MULTI/EXEC 트랜잭션 및 Lua 스크립팅."
status: partial
status_detail: "16개 모든 RespValue 배리언트에 대한 RESP2/RESP3 와이어 인코딩 및 디코딩, PubSubMessage, StreamEntry 및 TxResult 타입은 core-tests/redis/{protocol,codec,pubsub,stream,transaction} 전반에서 인터프리터 커버리지를 갖추고 있습니다. 라이브 TCP 서버 통합 및 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/ko/docs/stdlib/redis"
---

# `core.redis` — 다목적 Redis 클라이언트 {#core-redis-multi-purpose-redis-client}

`core.redis`는 TCP(`core.net.tcp`) 위에서 RESP3(자동 RESP2 폴백 포함)로 통신하는 **Ring 5 (domain)**의 다목적 Redis 클라이언트입니다. 세마포어로 제한된 연결 풀과 문자열, 키/TTL, 리스트, 해시, 집합, 정렬된 집합, 스트림, pub/sub 게시, 파이프라인 방식의 `MULTI`/`EXEC` 트랜잭션 및 서버 측 Lua 스크립팅을 위한 타입 지정 래퍼를 결합합니다.

## Redis API 선택하기 {#choosing-a-redis-api}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 백엔드 비의존적인 TTL 및 카운터 기반 키/값 캐싱 | [`core.cache`](/ko/docs/stdlib/cache)(`RedisCacheAdapter`) | `core.cache` |
| 풀링 TCP 설정, `HELLO 3` / RESP2 폴백, 원시 `exec` / `exec_bytes` 및 파이프라인 배치 | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| 타입 지정 문자열, 키/TTL, 리스트, 해시, 집합, 정렬된 집합 및 서버 관리(래퍼 46개) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` 등 | `core.redis.commands` |
| 추가 전용 이벤트 로그, 컨슈머 그룹 및 확인 응답(acknowledgement) | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| 원자적 `MULTI`/`EXEC` 블록, Pub/Sub 게시 또는 서버 측 Lua 스크립트 | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| 라이브 소켓 없이 직접 RESP2/RESP3 와이어 프레이밍 및 디코딩 | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## 빠른 시작 {#quick-start}

### 순수 클라이언트 구성 및 RESP3 인코더 (서버 없이 실행 가능) {#pure-redis-config-and-resp3}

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

### 라이브 Redis 서버에서의 비동기 카운터 및 파이프라인 {#async-counter-and-pipeline}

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

    // 풀링된 연결 하나에서 한 번의 왕복으로 여러 명령어를 전송합니다.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## 모듈 레이아웃 {#module-layout}

| 모듈 | 내용 |
| --- | --- |
| `core.redis` | 루트 재내보내기: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | RESP2/RESP3 와이어 코덱: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | 풀링 TCP 클라이언트, `RedisConfig` + 플루언트 빌더, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 문자열, 키/TTL, 리스트, 해시, 집합, 정렬된 집합 및 서버 관리 전반에 걸친 46개의 타입 지정 `async` 명령어 래퍼. |
| `core.redis.stream` | `StreamEntry`(`id()` / `fields()` 접근자 포함), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | `PubSubMessage` ADT 및 `publish`. |
| `core.redis.transaction` | `TxResult` 및 `run_simple`(루트에서 `transaction_run`으로 재내보냄). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## 클라이언트 구성 및 연결 풀 {#client-configuration-and-connection-pool}

`RedisConfig`는 모든 필드를 비공개로 저장하고 `Clone` 및 `Debug`를 파생합니다. `redis_config_default()`(`127.0.0.1:6379`에 연결, 데이터베이스 `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`, `tls = false`, `cluster_mode = false`, `max_redirects = 6`)에서 시작해 플루언트 `with_*` 빌더를 체이닝하십시오:

| 빌더 / 메서드 | 시그니처 | 비고 |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | 정식 기본 단일 노드 구성. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | `"host:port"` 엔드포인트 설정. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | 선택적 Redis 6+ ACL 사용자 이름. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | 선택적 `AUTH` 비밀번호. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | 핸드셰이크 후 `SELECT`를 통해 선택되는 논리 DB. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | 최대 동시 명령어/파이프라인 수(세마포어 허가권). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | 밀리초 단위의 소켓별 읽기/쓰기 타임아웃. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | 밀리초 단위의 TCP 연결 타임아웃 예산. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | 현재 소켓을 열기 전에 `RedisError.Network`로 거부됨(TLS 전송이 아직 연결되지 않음). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | 호출자가 처리할 수 있도록 `MOVED` / `ASK` 응답을 `RedisError.Backend`로 노출함. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | `HELLO 3 ... SETNAME`으로 전송되는 클라이언트 이름. |
| `address` | `fn address(&self) -> &Text` | 구성된 `"host:port"` 문자열을 대여함. |

### 연결 및 저수준 실행 {#connecting-and-low-level-execution}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | 초기 TCP 연결을 열고 `HELLO 3`을 협상한 뒤(`HELLO`를 알 수 없으면 RESP2 `AUTH`로 폴백), 0이 아닌 `db`를 선택하고 LIFO 풀을 초기화합니다. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | `redis://[user[:pass]@]host:port[/db]`(`db`는 `0..=15`)를 파싱합니다. `rediss://`는 `tls = true`를 설정하고 연결 전에 `RedisError.Network`로 실패합니다. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | 풀링된 연결에서 텍스트 인자 명령어 하나를 실행합니다. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | 바이너리 안전 단일 명령어 실행. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | 하나의 풀링된 연결에서 모든 `commands`를 순서대로 쓰고 모든 응답을 읽습니다. |

각 `exec`, `exec_bytes` 또는 `exec_pipeline` 호출은 전체 왕복 동안 하나의 세마포어 허가권(permit)을 획득합니다. 소켓 I/O 또는 디코드 실패 시 연결은 풀로 반환되지 않고 폐기되며 허가권은 해제됩니다.

### `RedisError` {#rediserror}

`RedisError`는 `Display`, `Debug`, `Clone`, `PartialEq`, 및 `Eq`를 구현합니다: `NotFound(Text)`, `Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`, `TypeMismatch { public expected: Text, public found: Text }`, `RedirectLoop { public hops: Int }`, 및 `Backend(Text)`.

## 타입 지정 명령어 (`core.redis.commands`) {#typed-commands-core-redis-commands}

`core.redis.commands`의 모든 46개 명령어 함수는 `client: &RedisClient`를 첫 번째 매개변수로 받고 `Result<T, RedisError>`를 반환하는 `pub async fn`입니다. 바이너리 안전 변경 연산은 `&[Byte]`, `&[List<Byte>]` 또는 `&[(Text, List<Byte>)]`(`mset`용)를 받으며 `exec_bytes`를 통해 라우팅됩니다.

### 문자열 (16개 함수) {#strings-16-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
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

### 키와 TTL (9개 함수) {#keys-and-ttl-9-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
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

### 리스트 (6개 함수) {#lists-6-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### 해시 (5개 함수) {#hashes-5-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### 집합 (4개 함수) {#sets-4-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### 정렬된 집합 (3개 함수) {#sorted-sets-3-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### 서버 및 관리 (3개 함수) {#server-and-admin-3-functions}

| 함수 | 매개변수 (`client` 이후) | 반환 `T` |
| --- | --- | --- |
| `ping` | *(없음)* | `()` |
| `flushdb` | *(없음)* | `()` |
| `dbsize` | *(없음)* | `Int` |

## Redis 스트림 (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry`는 `Eq`, `Clone` 및 `Debug`를 파생하며 공개 `id: Text` 및 `fields: List<(Text, List<Byte>)>` 필드를 선언하고 읽기 전용 접근자도 노출합니다:

- `entry.id(&self) -> &Text` — 서버가 할당한 스트림 ID(예: `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — 삽입 순서의 필드/값 쌍.

| 함수 | 정확한 시그니처 | 설명 |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | 항목을 추가합니다. 서버가 ID를 할당하게 하려면 `id = &"*"`를 전달하십시오. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | `start`와 `end`(예: `"-"`부터 `"+"`까지) 사이의 이력 항목을 읽습니다. |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | 하나 이상의 `(stream_name, last_id)` 쌍을 읽습니다. 타임아웃/nil 응답 시 빈 리스트를 반환합니다. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | 컨슈머 그룹을 생성하며, 선택적으로 스트림도 함께 생성(`MKSTREAM`)합니다. |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | `group` 내의 `consumer`로서 `(stream_name, id_or_">")` 항목을 소비합니다. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | 처리된 항목 ID를 확인 응답(acknowledge)하고 확인된 개수를 반환합니다. |

### 스트림 컨슈머 그룹 예제 {#streams-consumer-group-example}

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

`core.redis.pubsub`는 `PubSubMessage` 합 타입과 `publish` 함수를 정의합니다:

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

`publish`는 바이너리 안전 `PUBLISH` 명령어를 전송하고 메시지를 수신한 구독자 수를 반환합니다.

:::warning{title="게시자 전용 — 구독자 루프 미제공"}
`core.redis.pubsub`는 현재 `publish`와 `PubSubMessage` 타입만 노출합니다. 전용 연결 기반의 `Subscriber` / `SUBSCRIBE` / `PSUBSCRIBE` 루프는 구현되어 있지 않으며, 풀링된 `RedisClient`는 일반 요청/응답 읽기 중에 대역 외(out-of-band) `RespValue.Push(_)` 프레임을 건너뜁니다.
:::

## 트랜잭션 (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — `core.redis`에서 **`transaction_run`**으로 재내보냄 — 은 선택적 `WATCH`, `MULTI`, 대기 중인 모든 명령어, 그리고 `EXEC`를 단일 풀링 연결에서 하나의 파이프라인 배치로 전송합니다:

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

`TxResult`는 `Clone`, `Debug`, `PartialEq`, `Eq`를 구현합니다. `run_simple`은 `WATCH`, `MULTI`, 명령어 및 `EXEC`를 함께 파이프라인으로 전송하므로, `WATCH`와 `MULTI` 사이에 중간 값을 읽을 수 없습니다. 대화형 compare-and-swap 루프가 필요하면 단일 왕복 원자성을 위해 Lua 스크립팅(`eval` / `evalsha`)을 사용하십시오.

## Lua 스크립팅 (`core.redis.script`) {#lua-scripting-core-redis-script}

다섯 개의 헬퍼 모두 `async`이며 `core.redis`에서 재내보냅니다:

| 함수 | 정확한 시그니처 | 설명 |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Lua 스크립트를 서버 캐시에 로드하고 SHA-1 16진수 다이제스트를 반환합니다. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | `KEYS`와 바이너리 안전 `ARGV`로 서버 측에서 `source`를 평가합니다. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | 이전에 로드된 스크립트를 SHA-1 다이제스트로 실행합니다. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | `sha`가 서버에 캐시되어 있는지 확인합니다. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | 서버 측 스크립트 캐시를 비웁니다. |

## RESP2 / RESP3 와이어 코덱 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol`은 16가지 모든 RESP2/RESP3 프레임 형태를 `RespValue`(`@derive(PartialEq, Clone, Debug)`)로 모델링합니다: `SimpleString(Text)`, `Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`, `NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`, `BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`, `VerbatimString { public format: Text, public content: Text }`, `MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`, `Push(List<RespValue>)`, 및 `Nil_`.

`Error_`와 `Nil_`은 프렐류드 충돌을 피하기 위해 뒤에 밑줄이 붙습니다. `NullBulk`(`$-1\r\n`), `NullArray`(`*-1\r\n`) 및 `Nil_`(`_\r\n`)은 빈 `BulkString` / `Array`와 구별됩니다.

- **인코딩:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **디코딩:** `cursor_new(bytes: List<Byte>) -> Cursor`(`Cursor`는 `Clone`과 `Debug`를 파생함), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>`, 및 `Cursor.remaining_bytes(&self) -> List<Byte>`. 중첩 깊이는 64로, 벌크 문자열은 512 MiB로 제한됩니다.
- **`RespError` (8개 배리언트, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) 및 [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — 16개 모든 배리언트의 RESP2/RESP3 인코드/디코드 왕복, 명령어 인코딩, 파이프라인 `Cursor` 및 `RespError`가 인터프리터에서 커버됨. |
| `client.vr` | **undocumented** | TCP 전송, RESP3/RESP2 핸드셰이크, 세마포어로 제한된 LIFO 연결 풀 및 파이프라이닝. |
| `commands.vr` | **undocumented** | 문자열, 키, 리스트, 해시, 집합, 정렬된 집합 및 서버 관리에 걸친 46개의 타입 지정 명령어 래퍼. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — `PubSubMessage` 배리언트 및 `publish` API 표면이 인터프리터에서 커버됨. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` 및 파이프라인 `run_simple` (`transaction_run`) API 표면이 인터프리터에서 커버됨. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — `StreamEntry` 접근자 및 스트림 명령어 API 표면이 인터프리터에서 커버됨. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` 및 `script_flush`. |

## 함께 보기 {#see-also}

- [`core.cache`](/ko/docs/stdlib/cache) — `CacheBackend` 추상화 및 `RedisCacheAdapter`.
- [`core.net`](/ko/docs/stdlib/net) — `RedisClient`의 기반이 되는 `TcpStream` 전송.
- [`core.sync`](/ko/docs/stdlib/sync) — 연결 풀을 뒷받침하는 `RwLock` 및 `Semaphore` 프리미티브.
- [`core.async`](/ko/docs/stdlib/async) — 비동기 런타임 모델.
