---
sidebar_position: 14
title: "capabilities — 권한 게이팅과 분류 경계"
description: "core.security.permission을 통한 런타임 권한 게이팅, 값 수준 역량 제한, 컴파일러 분류 애너테이션의 한계 및 런타임 레이블과의 구분입니다."
status: partial
status_detail: "Ring 5 (도메인). core-tests/security/permission이 인터프리터에서 통과합니다. 값 수준 역량 제한과 컴파일러 분류 애너테이션은 서로 별개의 메커니즘으로 동작하며, 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/ko/docs/stdlib/security/capabilities"
---

# 역량, 권한 게이팅 및 분류 경계 {#capabilities-permission-gating-and-classification-boundaries}

**Ring 5 (`domain`) — `core.security.permission` 런타임 게이팅 및 언어 수준 역량 경계**

Verum은 보안 검토에서 종종 혼동되는 네 가지 메커니즘을 명확히 분리합니다. 각 메커니즘이 실제로 무엇을 강제하는지 이해하면 지원되지 않는 애너테이션에 잘못 의존하는 일을 방지할 수 있습니다:

| 메커니즘 | 모듈 / 구문 | 실제 동작 |
|---|---|---|
| **런타임 권한 라우터** | `core.security.permission` | 캐시된 판정과 텔레메트리 카운터를 갖춘 호스트/인터프리터 `PermissionRouter`를 통해 명시적 런타임 권한 검사 `(PermissionScope, target_id)`를 라우팅함 |
| **값 수준 역량 제한** | `T with [Read, Write]` | 타입 수준에서 값에 허용되는 연산을 축소함(절대 새로운 권한을 부여하지 않음) |
| **런타임 분류 태그** | `core.security.labels` | 런타임 `Label` 값과 명시적 `flows_to` / `join` 비교를 전달함 |
| **컴파일러 분류 애너테이션** | `@classification`, `@declassify` | 높아진 `mls_level` 아래에서 정적 선언 및 컨텍스트 경계 검사를 수행함; 런타임 레이블과는 별개 |

:::warning{title="core.security.capabilities 모듈이나 @cap(...) 계약은 존재하지 않습니다"}
`core.security.capabilities`는 표준 라이브러리 모듈이 **아니며**, `@cap(...)` 또한 내장 인가 애너테이션이 **아닙니다**. 인식되지 않은 애너테이션은 어떤 정책도 강제하지 않은 채 경고만 내고 컴파일될 수 있습니다. 인식되는 애너테이션은 [애너테이션 레지스트리](/ko/docs/reference/attribute-registry)를 참조하고, 런타임 권한 검사에는 `core.security.permission`을 사용하십시오.
:::

---

## `core.security.permission` — 런타임 권한 라우터 {#core-security-permission-runtime-permission-router}

`core.security.permission`은 런타임 `PermissionRouter`로 연결되는 표준 라이브러리 브리지를 노출합니다. 게이팅된 시스템 연산—원시 시스템 호출, 파일시스템 접근, 네트워크 바인드/연결, 프로세스 제어, 원시 메모리 연산, 암호화 호스트 RNG/HSM 호출, 특권 시계—은 실행 전에 `(scope, target_id)` 쌍을 이 라우터로 보냅니다. `Deny` 판정이 나오면 연산이 단락 평가되어 구조화된 `PermissionDenied` 오류로 종료됩니다.

### 빠른 시작 — 파일시스템 및 네트워크 연산 게이팅 {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

구체적인 연산을 `Result`를 반환하는 헬퍼 함수로 감싸기:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

스코프는 대상 식별자 네임스페이스를 분할하므로 한 네임스페이스에서의 판정이 다른 네임스페이스를 별칭화하거나 오염시킬 수 없습니다(예: `(PermissionScope.Syscall, 99)`와 `(PermissionScope.FileSystem, 99)`는 서로 다른 캐시 키를 차지합니다).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| 배리언트 | 와이어 태그 | 일반적인 `target_id` 규약 |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | 플랫폼 시스템 호출 번호 |
| `PermissionScope.FileSystem` | `1_u32` | 해석된 경로의 안정 해시 (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | `"host:port"`의 안정 해시 (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | 프로세스 / 시그널 연산 종류 |
| `PermissionScope.Memory` | `4_u32` | 원시 메모리 영역 종류 또는 크기 클래스 |
| `PermissionScope.Cryptography` | `5_u32` | 암호화 알고리즘 또는 호스트 RNG / HSM 태그 |
| `PermissionScope.Time` | `6_u32` | 특권 시계 식별자 (예: `clock_settime`) |

`PermissionScope` 메서드:

- `name(self) -> Text` — 안정적인 배리언트 이름(`"Syscall"`, `"FileSystem"`, …)을 반환합니다.
- `to_wire_tag(self) -> UInt32` — 스코프를 `0..=6` 와이어 태그로 매핑합니다.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — 역매핑으로, 인식되지 않은 태그에 대해서는 `Maybe.None`을 반환합니다.

### `PermissionDecision` 및 `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied`는 `scope`, `target_id`, `policy` 필드를 비공개로 유지하며, 호출자는 `.message(self) -> Text`를 통해 거부 내용을 포맷합니다.

| 타입 | 메서드 | 시그니처 | 동작 |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `Allow`이면 `true`, `Deny`이면 `false` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `Deny`이면 `true`, `Allow`이면 `false` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | `policy: Maybe.None`으로 거부 객체 생성 |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | 명명된 정책 규칙을 귀속시켜 거부 객체 생성 |
| `PermissionDenied` | `message` | `fn(self) -> Text` | `"permission denied: <Scope>(<target_id>)"` 형식으로 포맷하며 규칙 귀속이 있으면 함께 출력 |

### 검사 라우팅 및 대상 ID 헬퍼 {#routing-checks-and-target-id-helpers}

| 함수 | 시그니처 | 용도 |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | 관용적인 `?`-호환 권한 게이트 |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | `PermissionDenied`를 생성하지 않는 타입 지정 `Allow` / `Deny` 결과 |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | 오류 컨텍스트가 필요 없을 때의 불리언 빠른 검사 |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `0_u32`(Allow) 또는 `1_u32`(Deny)를 반환하는 저수준 `@intrinsic("permission_check_wire")` |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | 경로 문자열의 결정론적 비암호화 FNV-1a 64비트 해시 |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | `"host:port"`의 무할당 FNV-1a 64비트 해시 |

### 라우터 관측성 — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats`는 할당 없이 라우터로부터 다섯 개의 런타임 카운터를 읽어, 테스트와 프로덕션 감사가 캐시 동작을 검증하고 호스트 정책이 실제로 실행되었는지 확인할 수 있게 해줍니다.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 베이시스 포인트
    stats.observed_active_policy()
}
```

`PermissionStats`는 다섯 개의 카운터 필드를 비공개로 유지하며, 외부 호출자는 `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` 또는 원시 `permission_stats_read_wire(0..=4)`를 통해 이를 조회합니다:

| 항목 | 시그니처 | 비고 |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | 다섯 개의 라우터 카운터(`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`)를 불투명한 `PermissionStats`로 스냅샷 |
| `permission_clear_stats` | `fn()` | `(scope, target_id)` 판정 캐시는 보존하면서 5개 카운터를 모두 0으로 리셋 |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | `last_entry_hits + map_hits` 반환 |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | 베이시스 포인트 단위의 캐시 적중률 (`0..=10000`; `total == 0`이면 `0` 반환) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `policy_invocations > 0` 또는 `denials > 0`일 때 `true` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | 저수준 `@intrinsic` 카운터 선택기 (`0..=4`; 범위 초과는 `0` 반환) 및 리셋 |

### 의미론 및 주의 사항 {#semantics-and-pitfalls}

- **기본 라우터는 모두 허용(allow-all)입니다.** 임베더나 호스트 런타임이 명시적인 정책을 설치하지 않는 한 `check_permission`은 `Result.Ok(())`를 반환합니다. 호스트 정책을 구성하지 않은 채 `check_permission`이 연산을 거부할 것이라고 가정하지 마십시오.
- **웜 패스 캐싱.** 동일한 `(scope, target_id)`에 대한 반복 검사는 단일 항목 빠른 캐시 또는 백킹 맵에 적중합니다. `permission_clear_stats()`를 호출하면 카운터만 리셋되며 캐시된 판정은 활성 상태로 유지됩니다.
- **비암호화 대상 해시.** `stable_path_id`와 `stable_address_id`는 빠른 결정론적 캐시 키를 위해 64비트 FNV-1a를 사용합니다. 동등한 경로들이 동일한 `target_id`로 매핑되도록 해싱하기 전에 경로를 정규화(`. `, `..`, 심볼릭 링크 해석)하십시오.

---

## 값 수준 역량 제한 {#capability-restrictions-on-values}

언어는 함수에 권한을 부여하는 대신 기존 값에 대한 제한을 기술하는 별도의 역량 제한 타입 형식 `T with [Read, Write]`를 제공합니다. [역량 감쇠](/ko/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired) 및 [역량 제한 타입](/ko/docs/language/types#capability-restricted-types)을 참조하십시오.

값 수준 역량 제한은 사용자를 인증하거나 런타임 보안 레이블로부터 권한을 도출하지 않습니다. 애플리케이션 코드는 특권 연산을 실행하기 전에 자격 증명을 검증하고 인가 정책을 명시적으로 강제해야 합니다.

## 런타임 레이블 및 기밀 해제 {#runtime-labels-and-declassification}

[`core.security.labels`](/ko/docs/stdlib/security/labels)는 런타임 분류 태그를 제공합니다. `Labeled<T>`는 타입 수준 레이블 매개변수 대신 런타임 `Label` 필드를 보유하며, `declassify` 추출기나 자동 감사 훅을 내보내지 않습니다. `combine` 콜백은 원시 값을 전달받으며 해당 값을 로깅하거나 내보내는 것이 제약되지 않으므로 콜백의 부수 효과를 직접 검토하십시오.

## 컴파일러 분류 애너테이션 {#compiler-classification-annotations}

`@classification`과 `@declassify`에 대한 컴파일러 처리는 `core.security.permission` 및 런타임 `Labeled<T>` 태그 모두와 별개입니다. 분류 하향 흐름 워커(down-flow walker)에서 함수의 `@declassify`는 해당 함수 본문을 건너뛰게 만들 뿐이며, `Labeled<T>`를 언래핑하거나 런타임 권한 검사를 요구하거나 데이터 공개가 안전함을 증명하지 않습니다.

일반 컴파일 파이프라인은 높아진 `mls_level` 아래에서 선언 및 컨텍스트 경계 검사를 강제합니다. 호출 분류 워커는 해당 파이프라인에 통합되어 있지 않으며, 그 분류 사이드카(sidecar)는 어휘적 또는 임포트된 시그니처 추적을 제공하지 않습니다. 따라서 선언 검사를 통과하더라도 비간섭성(noninterference)이 확립되거나 모든 프로시저 간 유출이 방지되는 것은 아닙니다.

애너테이션 리더와 워커는 [`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)와 [`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs)에 위치합니다. 보안 검토 시 런타임 권한 라우팅(`core.security.permission`), 값 수준 역량 타입, 런타임 `Label` 비교, 그리고 컴파일러 분류 애너테이션을 서로 별개의 메커니즘으로 취급하십시오.

## 함께 보기 {#see-also}

- [`core.security.labels`](/ko/docs/stdlib/security/labels) — 런타임 분류 태그, `flows_to` 및 `join`
- [`core.security.regions`](/ko/docs/stdlib/security/regions) — Tofte-Talpin 리전 계산법 모델
- [보안 가이드](/ko/docs/guides/security) — 애플리케이션 보안 모범 사례
- [역량 제한 타입](/ko/docs/language/types#capability-restricted-types) — 값 수준 `T with [...]` 타입 구문
- [애너테이션 레지스트리](/ko/docs/reference/attribute-registry) — 인식되는 컴파일러 애너테이션
