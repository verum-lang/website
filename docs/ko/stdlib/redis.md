---
sidebar_position: 22
title: "Redis (redis)"
description: "다목적 Redis 하위 시스템 — RESP3 클라이언트, 명령어, pub/sub, 스트림, 트랜잭션, 스크립팅을 제공합니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/ko/docs/stdlib/redis"
---

# `core.redis` — 다목적 Redis 하위 시스템 {#core-redis-multi-purpose-redis-subsystem}

Redis 클라이언트는 TCP를 통해 RESP2 및 RESP3 명령어를 전송합니다. 표준 라이브러리는 캐시, pub/sub, 스트림, 트랜잭션 및 스크립팅을 위한 명령어 헬퍼를 제공합니다.

## 아키텍처 구성 {#architectural-composition}

프로토콜 모듈은 명령어를 인코딩하고 응답을 디코딩합니다. 클라이언트는 세마포어를 사용하여 동시 요청을 제한하고 유휴 TCP 연결 풀을 관리합니다. 각 명령어나 파이프라인은 최종 응답을 받을 때까지 하나의 허가권(permit)을 보유합니다. 소켓 읽기, 쓰기 또는 디코딩에 실패하면 해당 연결을 폐기하고 허가권을 해제합니다. 다음 요청에서는 새 연결을 열 수 있습니다.

하위 표준 라이브러리 시스템과 다음과 같이 **조합**됩니다:

| 의존성 | 제공 기능 |
|---|---|
| `core.net.tcp` | 전송 계층 |
| `core.async` | 동시성 |
| `core.sync.{rwlock, semaphore}` | 풀 프리미티브 |

새로운 저수준 프리미티브 없이, 모든 프로토콜 처리는 표준 하위 시스템에 위임됩니다.

## 구조 {#layout}

| 파일 | 내용 |
|---|---|
| `protocol.vr` | RESP2 / RESP3 프레이밍 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | 일반 명령어 집합에 대한 타입 지정 래퍼 |
| `pubsub.vr` | `PubSubMessage`, `publish` 및 구독자 루프 |
| `transaction.vr` | `TxResult`, MULTI/EXEC 스크립팅 |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## RESP 프로토콜 모델 {#resp-protocol-model}

```verum
// RESP2가 아닌 RESP3: 16개의 분기를 가지며, 널(null) 여부는 페이로드 내부의
// `Maybe`가 아니라 별도의 배리언트로 표현됩니다.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (후행 _)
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
    | Push(List<RespValue>)               // 대역 외(out-of-band), pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // 문제가 된 바이트 포함
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue`는 `PartialEq`를 구현합니다. 두 응답은 배리언트가 일치하고 페이로드가 같을 때 동일한 것으로 비교됩니다. 배열, 집합, 맵은 저장된 항목을 순서대로 비교합니다. NaN 페이로드를 가진 `Double`은 중첩된 응답 내부를 포함하여 자기 자신과도 같지 않은 것으로 비교됩니다.

`Error_`와 `Nil_` 두 이름에는 후행 밑줄이 붙습니다. 밑줄이 없는 형태는 프렐류드(prelude)와 이름이 충돌하기 때문입니다.

널(null) 여부는 페이로드 내부의 `Maybe`가 아니라 별도의 배리언트입니다. `NullBulk`와 `NullArray`는 빈 `BulkString`이나 `Array`와 구별되는데, 이는 Redis가 구분하는 차이이며 `Maybe<List<Byte>>`를 사용하면 이 구분이 사라져 버립니다.

모든 파싱 오류는 감지한 대상을 명시합니다. `InvalidPrefix`는 해당 바이트를 담고 있고, `TooDeep`과 `TooLarge`는 값과 제한치를 모두 담고 있어 호출자가 프레임을 다시 읽지 않고도 실패를 보고할 수 있습니다. 포괄적인 `InvalidFrame`이나 `IntegerOverflow`는 존재하지 않습니다.

디코더는 바이너리 안전(binary-safe)합니다. `BulkString`은 `List<Byte>`를 보관하며 비-UTF-8 페이로드를 바이트 단위로 그대로 보존합니다. UTF-8 변환은 상위 계층의 명령어 경계에서 수행됩니다.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", 단일 필드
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

`connect_timeout_ms`는 해석된 엔드포인트들에 대해 하나의 연결 시간 예산을 제공합니다. `command_timeout_ms`는 블로킹 소켓의 읽기 및 쓰기 타임아웃을 개별적으로 설정합니다. 파이프라인은 여러 번의 읽기에 걸쳐 실행될 수 있습니다.

TCP 전송에는 `redis://`를 사용하십시오. `rediss://` URL이나 `tls = true` 설정은 클라이언트가 소켓을 열거나 자격 증명을 전송하기 전에 네트워크 오류를 반환합니다. 클라이언트는 `HELLO 3`으로 RESP3 협상을 시도합니다. 서버가 `HELLO`를 알 수 없는 명령어로 보고하면 RESP2 인증으로 전환됩니다. 인증 거부는 호출자에게 반환됩니다.

`cluster_mode`가 활성화된 경우 `exec`는 서버의 `MOVED` 또는 `ASK` 응답을 `RedisError.Backend`로 보고합니다. 리디렉션을 따를지는 호출자가 결정합니다. `RedisError.RedirectLoop`는 공개 `hops` 횟수를 포함합니다. `RedisError.TypeMismatch`는 공개 `expected` 및 `found` 타입 이름을 포함합니다. 기본 구성은 `127.0.0.1:6379`에 연결하고 데이터베이스 0을 선택하며 16개의 동시 명령어를 허용합니다. 두 타임아웃 설정의 기본값은 5000밀리초입니다.

## 명령어 실행 인터페이스 {#command-execution-surface}

| 함수 | 용도 |
|---|---|
| `exec(client, args)` | 텍스트 인자와 디코딩된 `RespValue` 응답 |
| `exec_bytes(client, args)` | `List<List<Byte>>` 형태의 바이너리 인자와 디코딩된 `RespValue` 응답 |
| `exec_pipeline(client, batches)` | 하나의 풀링된 연결에서 순서가 보장된 `List<RespValue>` 응답 |

`commands.vr`의 타입 지정 래퍼가 권장되는 진입점입니다. 이 래퍼들은 일반 명령어 집합(`GET`, `SET`, `INCR`, `LPUSH`, `ZADD` 등)에 대한 인자 포맷팅과 응답 파싱을 캡슐화합니다. 아직 래퍼가 없는 명령어나 비표준 응답 형태가 필요한 경우에만 원시 `exec`를 직접 사용하십시오.

## 스트림 (이벤트 큐) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| 함수 | 매개변수 | 반환값 |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


스트림 시맨틱은 Redis 5 이상과 일치합니다. 즉, 스트림별 키를 가진 추가 전용(append-only) 로그, 컨슈머 그룹 확인 응답(acknowledgement), 최초 그룹 생성 시 선택적 `MKSTREAM`을 지원합니다. 타입 지정 `xread` / `xreadgroup`은 응답이나 소켓 타임아웃이 발생할 때까지 기반 소켓에서 블로킹됩니다. 호출자는 결과를 `await`합니다.

## Pub/Sub {#pub-sub}

```verum
// 레코드가 아닌 합 타입: 스트림은 페이로드와 함께 구독/구독 취소
// 확인 응답을 전달하므로, 컨슈머는 수신한 배리언트를 매칭해야 합니다.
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

구독은 명령어 풀과 분리된 전용 연결을 통해 `RedisClient`에서 메시지를 소비합니다(Redis pub/sub 시맨틱상 연결이 `UNSUBSCRIBE`될 때까지 구독 모드를 유지해야 하기 때문입니다).

## 트랜잭션 {#transactions}

`MULTI` / `EXEC`는 `transaction.run_simple`을 통해 제공되며 `core.redis`에서 **`transaction_run`**이라는 이름으로 재내보내기 됩니다. `mount core.redis.{...}`로 가져올 때 보이는 이름이 바로 이 별칭입니다. 이 함수는 `TxResult`를 반환합니다. 낙관적 동시성 제어(`WATCH` 기반 CAS)의 경우 원시 `exec`를 사용하여 직접 조율해야 하며, 타입 지정 래퍼는 아직 없습니다.

## 스크립팅 (Lua) {#scripting-lua}

```verum
// 다섯 함수 모두 `async`입니다.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

표준 `SCRIPT LOAD` / `EVALSHA` 왕복 흐름을 따릅니다. `script_load`가 반환한 스크립트 SHA를 `evalsha`에 전달하여 최적화된 빠른 경로로 실행할 수 있습니다.

## 상태 {#status}

| 파일 | 상태 |
|---|---|
| `protocol.vr` | **regression-only** — RESP2 + RESP3 프레이밍 완료 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | TCP 전송, 풀링된 명령어 및 파이프라인 |
| `commands.vr` | **undocumented** — 일반 명령어 래핑 완료; 나머지 명령어(long tail) 미정 — 적합성 테스트 스위트 미구축 |
| `pubsub.vr` | **unverified** — publish 및 구독자 루프 — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — MULTI/EXEC 래핑 완료; WATCH 기반 CAS 미정 — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — 전체 XADD/XREAD/XREADGROUP/XACK 인터페이스 — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — 전체 SCRIPT LOAD/EVAL/EVALSHA 인터페이스 — 적합성 테스트 스위트 미구축 |

## `core.cache`와의 통합 {#integration-with-core-cache}

`core.cache.adapters.redis`는 `CacheBackend` 프로토콜을 통해 `core.redis`의 일부를 다시 노출하는 추상 캐시 어댑터입니다. 다른 모든 어댑터와 동일한 조합 원칙을 따르며, 프로토콜 수준의 처리는 `core.redis`에 위임하고 상위 계층에는 `CacheBackend` 형태의 메서드만 노출합니다.
