---
sidebar_position: 21
title: "표준 라이브러리 링 아키텍처"
description: "Verum core/의 9계층 비순환 의존성 아키텍처, 응집 링, 런타임 프로파일 및 사전 컴파일된 .vbca 아카이브를 설명합니다."
locale: "ko"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/ko/docs/architecture/stdlib-ring-architecture"
---

# 표준 라이브러리 링 아키텍처 {#standard-library-ring-architecture}

Verum의 표준 라이브러리는 `core/rings.toml`에 정의된 기계 검증 의존성 법칙의 규율을 받는 단일 계층 트리 `core/`에 위치하며, 요청 시 로드되는 메타데이터 사이드카(`runtime.core_metadata`)와 함께 내장 바이트코드 아카이브(`runtime.vbca`)로 사전 베이킹(pre-bake)됩니다.

`core/`의 모든 모듈은 링 `0`에 있는 언어의 원시 어휘부터 링 `5.5`에 있는 원격 서비스 통합 클라이언트까지 **9개의 순서가 지정된 링** 중 하나에 속합니다. 지배 법칙은 단순합니다.

> **링 `N`의 모듈은 `< N`인 링에만 의존하거나 링 `N` 내에서 비순환적으로만 의존할 수 있습니다. 상향 간선은 절대 존재할 수 없으며, 명시적으로 선언된 응집 링(cohesive ring) 외부에서는 링 내부 순환이 금지됩니다.**

```verum
// 명시적 선택적 mount는 하위 링 의존성을 정직하게 유지합니다:
// 정의 서브모듈을 mount하면 링 2 우산 모듈이 아니라 링 0을 대상으로 삼습니다.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## 빠른 시작 {#quick-start}

사전 컴파일된 `core/` 아카이브의 링 0 기본 요소(`core.base`, `core.collections.list`, `core.text.text`)를 하나의 실행 가능한 스크립트에서 함께 사용해 보세요(링 1에는 `platform` 계층 — `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — 이 위치하며, 링 2는 `core.collections` 및 `core.text` 우산 모듈을 제공합니다):

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. 단일 계층 `core/` 라이브러리를 사용하는 이유 {#single-layered-core}

### 멘탈 모델 {#mental-model}

동일한 프로토콜과 어댑터를 크레이트 경계마다 중복 구현해야 하는 별도의 `core`, `alloc`, `std` 크레이트로 표준 라이브러리를 분리하는 대신, Verum은 전체 라이브러리를 `runtime.vbca`로 컴파일되는 **하나의 통합된 `core/` cog**로 구성합니다. 대상별 기능 하위 집합은 라이브러리 크레이트를 전환하는 대신 `@cfg(runtime = ...)` 프로파일을 통해 컴파일 시점에 선택됩니다.

### 런타임 프로파일 (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| 프로파일 | `@cfg` 선택자 | 런타임 구성 (`core.runtime`) | 기능 및 대상 사용 사례 |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | 작업 훔치기 비동기 실행기, CBGR(권한 기반 세대 참조) 힙 할당기, OS 스레드, 네이티브 I/O 드라이버 (`io_uring` / `kqueue` / `IOCP`) |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | WASM 및 제한된 환경용 단일 스레드 비동기 이벤트 루프 |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | 비동기 스케줄러 없는 동기 블로킹 I/O 및 스레드 |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | 동적 힙이 없는 스택, 아레나 및 고정 풀 할당기 (`core.runtime.stack_alloc`) |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | 마이크로컨트롤러용 최소 코어 인트린식, 정적 링 버퍼 및 베어메탈 패닉 핸들러 |
| No-runtime | `@cfg(runtime = "none")` (`no_runtime` 모드 포함) | `core.sys.no_runtime` | 런타임 부트스트랩이 전혀 없는 동기 스텁 (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |

기본 아카이브 사전 컴파일 중 `crates/verum_compiler/src/module_utils.rs`는 축소 런타임으로 게이트된 파일 서브모듈(`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — 구체적으로 `core/sys/embedded.vr` 및 `core/sys/no_runtime.vr`)을 제외하여 축소 런타임 스텁이 `runtime.vbca` 내의 전체 런타임 타입과 충돌하지 않도록 합니다. 대상 OS 및 대상 아키텍처 게이트(`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`)는 모듈 그래프에 남아 있으므로 크로스 타겟 컴파일에서도 항상 모든 플랫폼 선언을 볼 수 있습니다.

### 엄선된 프렐류드(Prelude) 규율 {#curated-prelude-discipline}

`core/mod.vr`은 `core.prelude`에 대해 엄격한 포함 법칙을 적용합니다. 즉, **언어 문법, 타입 검사기 또는 `@derive`가 모든 스코프에 존재해야 함을 요구하는 경우에만 이름이 프렐류드에 들어갑니다**.

- 프렐류드는 엄선된 `base` 서브모듈(`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, 핵심 `iterator` 프로토콜 및 범위 생성자, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, 컴파일러 대상 디버그 포매터(`text.format.{format_debug, format_debug_text}`), 그리고 링 `0` 정의 서브모듈(`collections.{list,map,set}`)에서 직접 mount한 `List`, `Map`, `Set`을 명시적으로 재내보냅니다.
- 도메인 유틸리티, 동기화 프리미티브, 수학 함수, 표준 `context` 서비스(`Database`, `Logger`, `Clock`, `FileSystem`)는 암묵적으로 내보내지 않으며, 코드가 명시적으로 mount하여 Verum의 명시적 의존성 원칙을 준수합니다.

---

## 2. 9계층 링 의존성 법칙 (`core/rings.toml`) {#nine-ring-dependency-law}

`core/`의 계층화는 `core/rings.toml`에 데이터로 선언됩니다. 의존성 법칙은 수치적 순서(`ring(src) < ring(dst)`)만 비교하므로 링은 소수점 인덱스(`0.5`, `1.5`, `5.5`)를 포함한 숫자 인덱스를 사용합니다. 중간 의미 경계를 삽입하는 데에는 기존 링 번호를 다시 매길 필요 없이 TOML 섹션 하나만 추가하면 됩니다.

```mermaid
flowchart BT
    R0["Ring 0 · primitive (응집)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Ring 0.5 · contract<br/>context.random, base.serde"]
    R1["Ring 1 · platform (응집)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Ring 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Ring 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Ring 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Ring 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Ring 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Ring 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### 전체 링 목록 {#complete-ring-roster}

`core/rings.toml`에 선언된 모든 표준 라이브러리 모듈 및 서브모듈 재정의 목록은 다음과 같습니다.

| 링 | 이름 | 응집 여부 | 선언된 모듈 (`core/rings.toml`) | 아키텍처 역할 |
|---|---|---|---|---|
| `0` | `primitive` | 예 (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | 문법, 타입 검사기, `@derive` 및 프렐류드가 참조하는 언어 어휘 |
| `0.5` | `contract` | 아니오 | `context.random`, `base.serde` | 플랫폼이나 I/O 구현 없이 링 `0`에만 의존하는 순수 프로토콜 및 `context` 계약 |
| `1` | `platform` | 예 | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | 하드웨어, 타겟 메타데이터, SIMD 프리미티브, 시스템 콜, CBGR 할당기, 메모리 순서, 프로세스 환경 및 주소 값 경계 |
| `1.5` | `byte-primitive` | 아니오 | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | 바이트 기반 순수 연산: 다이제스트, 키 기반 MAC, 엔트로피, 상수 시간 연산, 타원 곡선, KDF, 암호화기 및 AEAD |
| `2` | `data` | 아니오 | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | 컨테이너, 포매팅, 직렬화, 대수 수학, 바이트 수준 SIMD 헬퍼, URL 파싱, 인터럽트 헬퍼, 동기 I/O, 벽시계/단조 시계, 락 및 값 알고리즘 |
| `3` | `runtime` | 아니오 | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | 실행 서비스: 비동기 실행기, 태스크, 채널, 구조적 슈퍼비전, DI 컨텍스트 스코프, 시그널 감시, 관측 가능성 및 런타임 지원 수학 |
| `4` | `language-services` | 아니오 | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | 컴파일 타임 메타프로그래밍, 패키지 매니페스트/서명, 증명 커널 브리지, 검증 API, 내장 스크립팅 및 진단 |
| `5` | `domain` | 아니오 | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | 전체 애플리케이션 하위 시스템: SQLite/Postgres/MySQL 클라이언트, HTTP/TLS/QUIC 네트워킹, X.509/정책 보안, TUI, CLI/셸 DSL, 어댑터 |
| `5.5` | `integration-client` | 아니오 | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | `net`(링 `5`) 엄격히 상위에 위치하는 네트워크 호출 통합 클라이언트 |

:::tip{title="배치는 주제가 아니라 보장을 따릅니다"}
디렉터리 이름은 사용자 중심의 주제를 반영하는 반면, 링 배치는 **의존성 보장**을 반영합니다. 예를 들어 `security.cipher`, `security.aead`, `security.ecc`, `security.kdf.{hkdf,pbkdf2}`는 암호화 알고리즘이므로 `core/security/` 아래에 위치하지만, `net`(링 `5`)의 TLS와 QUIC이 `net <-> security` 순환을 만들지 않고 패킷을 암호화할 수 있도록 링 `1.5`에 배치됩니다. 반대로 `security.x509.crl_client`와 `ocsp_client`는 HTTP 왕복 통신을 수행하므로 `net` 위의 링 `5.5`에 위치하며, 오프라인 인증서 파싱은 링 `5`에 남습니다.
:::

---

## 3. 응집 링, `inherited_budget` 및 선언된 예외 {#cohesive-rings-and-enforcement}

### CI에서의 기계적 강제 {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py`(`make check-rings`로 호출됨)는 `core/**/*.vr`의 모든 `mount` 문을 파싱하고 네 가지 불변량을 강제합니다.

```bash
# 링 법칙 강제 (미배치 모듈, 상향 간선, 순환 또는 예산 초과 시 0이 아닌 종료 코드 반환)
python3 scripts/ci/check_core_rings.py

# 전체 모듈 간 의존성 센서스 출력
python3 scripts/ci/check_core_rings.py --census
```

1. **완전성**: `core/` 아래의 모든 `.vr` 파일은 `core/rings.toml`에서 가장 긴 선언 접두사(longest declared prefix)를 통해 링으로 해석되어야 합니다. 링을 할당하지 않고 새 최상위 모듈을 추가하면 게이트가 실패합니다.
2. **상향 간선 금지**: `[exceptions]` 아래에 명시적으로 나열되지 않는 한, `rd > rs`인 링 `rs`에서 링 `rd`로의 모든 `mount`는 실패합니다.
3. **링 내부 비순환성**: *같은* 링 내의 서로 다른 두 모듈 간의 간선(`text -> collections`, `io -> time`)은 적법한 수평 구조이지만, 비응집 링에서 별도로 배치된 두 단위 간의 순환은 게이트 실패로 이어집니다.
4. **전체 mount 가시성**:
   - **루트 mount(`mount core.*;` / `mount core.{...};`)**는 `core/mod.vr`이 재내보내는 정확한 정의 서브모듈로 확장되어, 루트 재내보내기가 수백 개 파일에 상향 간선을 몰래 유입시키는 것을 방지합니다.
   - **상대 `super.` mount**는 파일시스템을 기준으로 해석되어 모듈 간 상위 이동(예: `mount super.super.mem.allocator.{...};`)도 절대 mount와 동일하게 검사됩니다.
   - **대소문자 구분 경로 매칭**을 통해 심볼 이름이 파일 이름과 대소문자만 다를 때(예: `collections.List` 대 `collections/list.vr`) macOS와 Linux가 동일한 모듈 간선을 계산하도록 보장합니다.

### 링 `0`과 링 `1`이 응집 링인 이유 {#why-ring-0-and-ring-1-are-cohesive}

링은 구성원들이 수학적 또는 시스템적 필연성으로 상호 의존적이어서 순환을 끊으면 인위적인 코드 중복이 강제되는 경우에만 `cohesive = true`를 설정합니다.

- **링 `0` (`primitive`)**: `Maybe.ok_or`는 `Result`로 변환되고 `Result.ok`는 다시 `Maybe`로 변환됩니다. `base`와 `intrinsics`는 서로에 의존합니다. `base`는 핵심 시그니처에서 `List`, `Map`, `Set`, `Text`를 사용하는 반면 `collections.list`는 `base.{coercion,memory,ordering}`에 의존합니다.
- **링 `1` (`platform`)**: `sync.atomic`의 블로킹 아토믹 연산은 `sys.{linux,darwin,windows}.thread`의 OS futex 시스템 콜을 호출하고, `sys.windows.winsock2`는 Winsock 초기화를 보호하기 위해 `AtomicInt`를 필요로 합니다. `intrinsics.lowlevel`은 CPU 기능을 탐색하기 위해 `sys.linux.auxv`를 읽는 반면 `sys`는 저수준 인트린식 위에 구축됩니다. `mem`은 `sys` 가상 메모리 시스템 콜을 직접 호출합니다.

순환 검사는 명시적으로 `cohesive = true`로 표시된 링*만* 건너뜁니다. 다른 모든 링(`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`)은 배치된 단위들 간에 엄격한 DAG 순서를 강제합니다.

### 최장 접두사 해석 및 좁은 서브모듈 재정의 {#longest-prefix-resolution-narrow-submodule-overrides}

파일의 링은 `core/rings.toml`에서 **가장 긴 선언 접두사**로 해석됩니다. 이를 통해 단일 사용자 중심 디렉터리가 여러 링에 깔끔하게 걸쳐 있을 수 있습니다.

- **하향 재정의**: `collections.{list,map,set,slice}`와 `text.{text,char,binary64}`는 링 `0`으로 내려가고, 특수 컨테이너(`deque`, `btree`, `bloom`)와 정규식/포매팅은 링 `2`에 남습니다. `sync.atomic`과 `net.addr`은 링 `1`로 내려가고, 뮤텍스는 링 `2`에, DNS 해석(`net.resolve`)은 링 `5`에 남으며, `net.url`은 링 `2`로 내려갑니다.
- **상향 재정의**: `base.serde`는 링 `0.5`(링 `0`에서 사용하지 않는 직렬화 프로토콜)로, `base.env`는 링 `1`(OS 환경 조회)로 올라가며, `simd.bytes`, `sys.interrupt`, 그리고 값 알고리즘(`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`)은 링 `2`로 올라가고, `sys.signal`은 `signal`과 함께 링 `3`으로 올라갑니다.

접두사 해석은 우산 모듈을 자체 링에서 바라보기 때문에, 링 `0` 파일은 상향 의존성을 유발하는 링 `2` 우산 모듈(`mount core.collections.List;`) 대신 정의 서브모듈(`mount core.collections.list.List;`)을 임포트해야 합니다.

### 링 `0` `inherited_budget` 래칫(Ratchet) {#the-ring-0-inheritedbudget-ratchet}

최장 접두사 상속은 `core/base/` 또는 `core/intrinsics/` 내부에 새 파일을 만들면 명시적 재정의가 없는 한 조용히 링 `0`으로 들어간다는 뜻입니다. 모든 원시 파일에 상용구 항목을 요구하지 않으면서 기반 비대화를 방지하기 위해 `[ring.0]`은 다음을 선언합니다.

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py`는 `ring.0.modules`에 명시적으로 나열된 항목을 제외하고 상위 접두사를 상속받아 링 `0`에 배치되는 모든 모듈의 수를 셉니다. 이 개수는 자유롭게 줄어들 수 있으며(감소를 확정하기 위해 검사기가 예산을 낮추도록 안내함), `inherited_budget`을 초과하면 CI가 실패하므로 새 파일을 실제 링에 배치하거나 `core/rings.toml`에서 예산 증가의 타당성을 입증해야 합니다.

### 선언된 예외 (`[exceptions]`) {#declared-exceptions-exceptions}

간선을 어느 방향으로 옮겨도 아키텍처가 저하되는 경우 `core/rings.toml`은 `[exceptions]` 아래에 좁은 범위의 항목을 허용합니다. 모든 예외는 **모든 검사기 실행 시 눈에 띄게 출력되며**(절대 숨겨지지 않음), 대안이 더 나쁜 이유와 이를 해소할 아키텍처 변경 사항을 모두 문서화해야 합니다.

| 선언된 예외 | 이유 | 해소 경로 |
|---|---|---|
| `base.memory -> mem` | 링 `0`의 CBGR 참조 검사에는 `AllocationHeader`, `HEADER_SIZE`, `cbgr_alloc`/`cbgr_dealloc`이 필요한 반면, `mem`은 링 `1`의 OS `mmap` 시스템 콜에 의존합니다. | 시스템 콜이 없는 `mem/header.vr`을 링 `0`으로 분리하고 CBGR 인트린식을 통해 할당을 직접 바인딩합니다(또는 순수 참조 검증을 할당 헬퍼에서 분리합니다). |
| `random.deterministic -> math.constants` | 링 `1.5`의 Box-Muller 정규 분포 샘플링에는 `PI`가 필요합니다. `random.deterministic`을 올리면 링 `2`의 `math.{tensor,simple}`이 깨지고, `math.constants`를 내리면 단 하나의 소비자를 위해 링 `1`이 넓어집니다. | 초월 함수 샘플러를 추출하거나, 링 `1.5`가 균등 PRNG만으로 축소될 경우 자체 상수를 제공합니다. |
| `random.deterministic -> math.elementary` | 초월 분포(`normal_01`, `exponential`, `gamma`)에는 스칼라 `sqrt`, `log`, `cos`, `sin`, `exp`, `abs`, `floor`가 필요합니다. | 위의 `math.constants`와 함께 처리됩니다. |

---

## 4. 사전 컴파일 아카이브(`.vbca` v1.2) 및 메타데이터(`VRMETA2` v51) {#precompiled-archive-and-metadata}

`verum check` 또는 `verum build`를 실행할 때마다 `core/`의 53개 최상위 모듈 전체를 소스에서 컴파일하면 감당할 수 없는 콜드 스타트 지연 시간이 발생합니다. 대신 Verum은 툴체인 빌드 시 독립 실행형 `verum_stdlib_precompiler` 바이너리(`crates/verum_stdlib_precompiler/src/main.rs`)를 통해 `core/`를 한 번 사전 컴파일하고 검증된 출력을 컴파일러 바이너리에 직접 내장합니다.

### 빌드 파이프라인 및 엄격한 게시 정책 {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler`는 의도적으로 내장 아카이브를 포함하지 않습니다(부트스트랩 닭과 달걀 순환 문제 해결). `verum_common::memory_budget::BudgetedAllocator` 아래의 일반 OS 워커 스택에서 실행되는 `precompile_stdlib`(`crates/verum_compiler/src/precompile.rs`)은 다섯 개의 원자적 단계를 실행합니다.

1. **소스 스냅샷 및 요청 검증**: 동시 워크스페이스 편집이 베이킹을 손상시키지 않도록 `core/`를 격리된 스테이징 디렉터리에 스냅샷합니다.
2. **부트스트랩 VBC(Verum 바이트코드) 컴파일**: 컴파일러 다이제스트, 대상, 검증 모드 및 모듈 AST를 키로 하는 선택적 영구 `.vbcm` 모듈별 캐시를 사용하여 53개 최상위 모듈 전체(및 인라인 `prelude`)에 대해 `CompilationPipeline::compile_core`를 실행합니다. 컴파일 오류가 하나라도 있으면 게시가 중단됩니다(`!result.errors.is_empty()`이면 베이킹 실패).
3. **아카이브 재읽기 및 사이드카 생성**: 스테이징된 `runtime.vbca`를 다시 읽어 검증한 다음 `runtime.core_metadata`(`VRMETA2\0` v51)와 `runtime.symbol_graph`(빠른 지연 아카이브 조회를 위한 사전 스캔된 함수/심볼 인덱스)를 생성합니다.
4. **영수증 서명 및 원자적 게시**: 베이킹 영수증에 BLAKE3 콘텐츠 다이제스트를 기록하고, 스테이징된 모든 출력을 원자적으로 제자리에 이름 변경(rename)한 뒤, 영수증을 기준으로 게시된 아카이브를 검증합니다.
5. **컴파일러 내장**: `crates/verum_compiler/build.rs`는 `runtime.vbca`, `runtime.core_metadata`, `runtime.symbol_graph`를 `verum` 실행 파일의 읽기 전용 데이터 세그먼트(`.rodata`)에 내장합니다.

### 와이어 레이아웃: `runtime.vbca`(VBCA v1.2) 및 `runtime.core_metadata`(`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Archive v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): 독립적인 zstd 압축 기반 VbcModule                    │
│   PAGE     (tag 1): anchor_id + 행 테이블 + zstd 패치 + BLAKE3 (32B)      │
│                     (VBCA 1.2는 가역 8바이트 델타 예측기 추가)            │
│   FOLLOWER (tag 2): 4바이트 소유자 페이지 인덱스 (비재귀적)               │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (index_offset 위치)                                               │
│   모듈별: 이름, data_offset, data_size, content_hash, 의존성 인덱스       │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bytes, .rodata 내 제로 카피)                                  │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (디코딩 없이 O(1) 읽기 가능)                    │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd 압축 MetadataDirectory, 디코딩 < 2 ms)           │
│   샤드 TOC (오프셋, 길이, BLAKE3 다이제스트) + 타입/프로토콜/함수 인덱스   │
│   + 강제 변환 마커 + 배리언트 생성자 + public 상수 + context 선언         │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (연속 zstd ModuleMetadataShard 프레임)                 │
│   BLAKE3 검증, 제한된 압축 해제, 락프리 캐시 (OnceLock)                   │
└─────────────────────────────────────────────────────────────────────────┘
```

두 포맷의 핵심 효율성 속성은 다음과 같습니다.

- **VBCA v1.2 공유 페이지 (`crates/verum_vbc/src/archive/compact.rs`)**: 직렬화된 여러 표준 라이브러리 모듈은 상수 풀, 타입 디스크립터 및 상관된 `(FunctionId, StringId)` 테이블의 큰 영역을 공유합니다. `PAGE` 프레임은 단일 일반 `FRAME` 앵커에서 변경되지 않은 바이트 범위를 빌려오며(참조는 절대 재귀적이지 않음), 후행 32바이트 BLAKE3 페이지 지문으로 무결성을 검증하고, VBC 테이블을 파싱할 필요 없이 긴 상관 리터럴 구간에 가역 8바이트 스트라이드 델타 예측기를 적용합니다. 아카이브별 스레드 안전 `PageCache`는 디코딩된 기반과 페이지를 캐시하므로 아카이브를 순회할 때 동일한 페이지를 두 번 압축 해제하지 않습니다.
- **요청 시 로드되는 `VRMETA2\0` 스키마 v51 (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: 시작 시 `.rodata`에서 내장 사이드카를 제로 카피로 열고, 32바이트 `content_hash`를 상수 시간에 읽으며, `MetadataDirectory`**만** 디코딩합니다(2ms 미만 예산, 모듈 샤드는 전혀 구체화하지 않음). 타입 검사는 요청 시 개별 `ModuleMetadataShard` 프레임을 디코딩하고 — 각 샤드의 BLAKE3 다이제스트를 검증하며 zstd 출력을 제한(샤드 상한 32 MiB, 디렉터리 상한 16 MiB)하여 — 컴파일러 호출마다 `core/`를 중복 파싱하는 일을 제거합니다.

---

## 5. 플랫폼 및 런타임 하위 트리 경계 {#platform-and-runtime-boundaries}

플랫폼별 OS 인터페이스, 아키텍처별 `@llvm_only` 인트린식, 축소 런타임 스텁은 명시적 `@cfg` 모듈 게이트 뒤에 격리되어 이식 가능한 상위 링이 OS별 의존성을 누출하지 않도록 합니다.

| 하위 트리 | `@cfg` 게이트 | 경계 책임 |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | `core.sys.{linux,darwin}.signal_watch`가 지원하는 프로세스 소유 비동기 시그널 감시 |
| `core.sys.linux` | `@cfg(target_os = "linux")` | 직접 `syscall` / `svc #0` 커널 ABI, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | 지원되는 `libSystem.B.dylib` ABI, `kqueue`, Darwin `errno`, Mach / `ulock` 스레딩 |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, Windows 동기화 프리미티브 |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | 베어메탈 스택 할당기, 정적 링 버퍼, 중단/정지 패닉 핸들러 |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` 및 `@cfg(runtime = "embedded")` | 런타임 없는 동기 스텁 (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, 포트 I/O, 특권 레지스터 (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, 시스템 레지스터, 메모리 배리어, 캐시 연산 (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` 원시 터미널 모드 (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows Console API 입출력 모드 및 핸들 대기 |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | 비동기 실행기용 공유 작업 훔치기 / 로컬 태스크 큐 |

이식 가능한 파사드(facade)가 이러한 게이트된 하위 트리 바로 위에 위치하므로 호출자는 하나의 균일한 API를 통해 하드웨어 또는 OS 기능을 선택합니다.

```verum
// core/intrinsics/lowlevel/mod.vr 및 core/term/raw/mod.vr에서 사용하는 패턴:
// 플랫폼 하위 트리는 @cfg로 게이트되고, 이식 가능한 진입점은 깔끔하게 디스패치합니다.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

참고로 `core.runtime.stack_alloc`(스택, 아레나 및 고정 풀 할당기)은 의도적으로 `@cfg` 게이트가 적용되지 **않았습니다**. 이 고정 버퍼 할당기는 OS 의존성이 전혀 없으므로 `no_heap` 및 `embedded` 대상뿐만 아니라 `full` 런타임 프로파일의 결정적 지연 시간 스코프에서도 동일하게 사용할 수 있습니다.

---

## 함께 보기 {#see-also}

- [표준 라이브러리 개요](/ko/docs/stdlib/overview) — 사용자용 모듈 디렉터리, 시맨틱 타입 치트 시트 및 명명 규칙.
- [표준 라이브러리 모듈 상태 규약](/ko/docs/stdlib/status-convention) — 적합성 레이블(`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) 및 감사 증거 규칙.
- [인트린식, 값 복사 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts) — VBC 인트린식 디스패치, 반환 참조, 값 복사, FFI 바이트 버퍼 및 대상 트리플 로어링.
- [libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture) — 엄격한 생성 AOT 플랫폼 경계 및 아티팩트 검사.
- [VBC 바이트코드](/ko/docs/architecture/vbc-bytecode) — VBC 옵코드 패밀리 및 명령어 인코딩.
- [모듈 시스템](/ko/docs/architecture/module-system) — `mount` 해석, 가시성 수정자 및 cog 구조.
