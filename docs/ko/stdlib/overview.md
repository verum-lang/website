---
sidebar_position: 1
title: "표준 라이브러리 개요"
description: "하나의 일관된 Verum 표준 라이브러리 — 9계층 링 의존성 계층으로 구성된 53개 핵심 모듈, 빠른 작업 색인, 시맨틱 타입, 런타임 가용성."
locale: "ko"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/ko/docs/stdlib/overview"
---

# 표준 라이브러리 개요 {#standard-library-overview}

Verum은 Verum으로 작성되어 내장 사전 컴파일 VBC(Verum 바이트코드) 아카이브(`runtime.vbca`)로 컴파일되는 **단 하나의** 표준 라이브러리 **`core`** 를 제공합니다. **`core`와 `std`의 분리는 없습니다.** 기초 어휘(`Maybe`, `Result`, `List`, `Text`), 직접 OS 시스템 인터페이스, 구조적 동시성, 네트워킹, 데이터베이스, 암호화, 순수 Verum 수학(libc의 `libm` 대체), 검증 프리미티브가 모두 `core/` 아래에 위치합니다.

할당자 경계를 기준으로 라이브러리를 나누는 대신, Verum은 `@cfg(runtime = "...")` 프로필(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`, `no_runtime` (`"none"`))에 따라 기능을 구성하고, `mount` 그래프에서의 도달 가능성에 따라 `runtime.vbca`에서 모듈을 지연 로드(lazy load)합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // 언어 어휘(Maybe, Result, List, Map, Set, Text, Heap, assert)는
    // core.prelude를 통해 자동으로 사용할 수 있으며, `print`는 컴파일러 내장 함수입니다.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## 하고 싶은 작업 — 빠른 작업 색인 {#i-want-to-quick-task-index}

| 작업 | 시작 위치 |
| --- | --- |
| `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, 재시도, semver, glob 사용 | [`core.base`](/ko/docs/stdlib/base) |
| `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, LRU 캐시, 그래프 다루기 | [`core.collections`](/ko/docs/stdlib/collections) |
| UTF-8 `Text`, 포매팅, 정규 표현식, 정확한 `Decimal` / `BigInt` 수치 처리 | [`core.text`](/ko/docs/stdlib/text), [`core.text.numeric.decimal`](/ko/docs/stdlib/decimal) |
| 파일 읽기/쓰기, 경로 조작, 표준 입출력, 자식 프로세스 생성 | [`core.io`](/ko/docs/stdlib/io) |
| `Duration`, 단조 시계 `Instant`, 벽시계 `SystemTime` 측정 | [`core.time`](/ko/docs/stdlib/time) |
| 구조적 동시성(`Future`, 태스크, 너서리, 채널, `select`, 타이머, 제너레이터) 작성 | [`core.async`](/ko/docs/stdlib/async) |
| 스레드 동기화(`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/ko/docs/stdlib/sync) |
| 실행기, 스레드 풀, 스택/아레나 할당자, OTP 감시 트리 설정 | [`core.runtime`](/ko/docs/stdlib/runtime) |
| 런타임 서비스 주입(`context`, `provide`, `using [...]`, 스코프, 프로바이더) | [`core.context`](/ko/docs/stdlib/context) |
| HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket 또는 REST 서버(Weft) 구축 | [`core.net`](/ko/docs/stdlib/net), [`core.net.weft`](/ko/docs/stdlib/net/weft/overview), [`core.net.http2`](/ko/docs/stdlib/http2), [`QUIC & HTTP/3`](/ko/docs/stdlib/quic-http3) |
| JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf 또는 TOML/YAML/INI 설정 파싱 | [`core.encoding`](/ko/docs/stdlib/encoding), [`core.configuration`](/ko/docs/stdlib/configuration), [`core.protobuf`](/ko/docs/stdlib/protobuf) |
| 아핀 트랜잭션으로 SQLite(순수 Verum 엔진), PostgreSQL, MySQL 쿼리 | [`core.database`](/ko/docs/stdlib/database), [`postgres`](/ko/docs/stdlib/database-postgres), [`mysql`](/ko/docs/stdlib/database-mysql) |
| Redis, S3 호환 객체 스토리지, 캐시, MeiliSearch 연결 | [`core.redis`](/ko/docs/stdlib/redis), [`core.storage`](/ko/docs/stdlib/storage), [`core.cache`](/ko/docs/stdlib/cache), [`core.search`](/ko/docs/stdlib/search) |
| 데이터 압축(`gzip`, `zstd`, `brotli`, `lz4`) 또는 `tar` / `zip` 아카이브 읽기/쓰기 | [`core.compress`](/ko/docs/stdlib/compress), [`core.archive`](/ko/docs/stdlib/archive) |
| 해시, MAC, 보안/결정적 난수, 상수 시간 비교 계산 | [`core.hash`](/ko/docs/stdlib/hash), [`core.mac`](/ko/docs/stdlib/mac), [`core.random`](/ko/docs/stdlib/random), [`core.subtle`](/ko/docs/stdlib/subtle) |
| 암호화, 서명(Ed25519/RSA), X.509/JWT/OIDC/TUF/Sigstore 검증, 시크릿 조회 | [`core.security`](/ko/docs/stdlib/security), [`security overview`](/ko/docs/stdlib/security/overview) |
| CLI 도구, 셸 파이프라인(`sh#"..."`), 대화형 터미널 UI 구축 | [`core.cli`](/ko/docs/stdlib/cli), [`core.shell`](/ko/docs/stdlib/shell), [`core.term`](/ko/docs/stdlib/term) |
| OpenTelemetry 트레이스, Prometheus 메트릭 방출, Unix 시그널 처리, 패닉 덤프 검사 | [`core.tracing`](/ko/docs/stdlib/tracing), [`core.metrics`](/ko/docs/stdlib/metrics), [`core.signal`](/ko/docs/stdlib/signal), [`core.diagnostics`](/ko/docs/stdlib/diagnostics) |
| 선형대수, 자동 미분, 텐서, 이식 가능한 SIMD, 정확한 ISO 4217 통화 연산 | [`core.math`](/ko/docs/stdlib/math), [`core.simd`](/ko/docs/stdlib/simd), [`core.money`](/ko/docs/stdlib/money) |
| UUID/ULID/NanoID/Snowflake ID 생성, Verum 스크립트 임베딩, `.vbca` cog 검사 | [`core.id`](/ko/docs/stdlib/id), [`core.script`](/ko/docs/stdlib/script), [`core.cog`](/ko/docs/stdlib/cog) |
| 컴파일 타임 메타프로그램, 형식 증명, 검증 API, ATS-V 검사 작성 | [`core.meta`](/ko/docs/stdlib/meta), [`core.proof`](/ko/docs/stdlib/proof), [`core.verify`](/ko/docs/stdlib/verify), [`core.architecture`](/ko/docs/stdlib/architecture) |

## 최상위 모듈 {#top-level-modules}

`core/`는 **53개의 최상위 모듈**(51개 모듈 디렉터리 및 `core/diagnostics.vr`, `core/signal.vr`)을 공개하며, 아래에서 12개 도메인으로 분류됩니다.

### 1. 핵심 어휘와 메모리 {#1-core-vocabulary-memory}

| 모듈 | 용도 |
| --- | --- |
| [`core.base`](/ko/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, 연산자 및 기능 프로토콜, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/ko/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/ko/docs/stdlib/text) | UTF-8 `Text`, `Char`, `TextBuilder`, 포매팅, 순수 Verum `Regex`, 태그 리터럴, 대소문자 폴딩, 정확 수치([`Decimal`](/ko/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/ko/docs/stdlib/mem) | CBGR(권한 기반 세대 참조) 할당자, 32바이트 `AllocationHeader`, `ThinRef`/`FatRef`, 권한(capability), 에포크(epoch), 해저드 포인터, 아레나 |
| [`core.intrinsics`](/ko/docs/stdlib/intrinsics) | 컴파일러 내장 함수(intrinsic): 산술, 비트, 부동소수점, 메모리, 원자적 연산, SIMD, 런타임 및 `@llvm_only` 아키텍처별 저수준 연산 |

### 2. 시스템, I/O와 시간 {#2-system-i-o-time}

| 모듈 | 용도 |
| --- | --- |
| [`core.sys`](/ko/docs/stdlib/sys) | V-LLSI 커널 부트스트랩: 직접 OS 시스템 콜(Linux), `libSystem`(macOS), `kernel32`/`ntdll`(Windows), `IOEngine`, MMIO, 인터럽트, `embedded`/`no_runtime` |
| [`core.io`](/ko/docs/stdlib/io) | `Read`/`Write`/`BufRead` 프로토콜, `File`, `Path`, 파일시스템 연산, 표준 입출력, 자식 프로세스 |
| [`core.time`](/ko/docs/stdlib/time) | `Duration`, 단조 `Instant`, 벽시계 `SystemTime` |
| [`core.signal`](/ko/docs/stdlib/signal) | 비동기 Unix (`linux` / `macos`) 시그널 구독 (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. 동시성, 런타임과 컨텍스트 {#3-concurrency-runtime-contexts}

| 모듈 | 용도 |
| --- | --- |
| [`core.sync`](/ko/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/ko/docs/stdlib/async) | `Future`, `Task`, 구조적 너서리, 채널, `select`, `join`, 비동기 인터벌/타이머, 제너레이터, 취소 |
| [`core.runtime`](/ko/docs/stdlib/runtime) | 모듈형 런타임 프로필, 작업 훔치기 실행기, OS 스레드 및 스레드 풀, `ExecutionEnv`, 복구 전략, OTP 감시 트리, 스택/아레나 할당자 |
| [`core.context`](/ko/docs/stdlib/context) | `context`, `provide`, `using [...]`을 뒷받침하는 런타임 의존성 주입: 스코프, 프로바이더, 컨텍스트 오류, 표준 서비스 계약 |

### 4. 네트워킹과 서비스 메시 {#4-networking-service-mesh}

| 모듈 | 용도 |
| --- | --- |
| [`core.net`](/ko/docs/stdlib/net) | IP/CIDR 주소, DNS, TCP/UDP/Unix 소켓, TLS 1.3, HTTP/1.1, [HTTP/2](/ko/docs/stdlib/http2), [QUIC & HTTP/3](/ko/docs/stdlib/quic-http3), WebSocket, [프록시](/ko/docs/stdlib/proxy), [Weft](/ko/docs/stdlib/net/weft/overview) 서버 프레임워크 |
| [`core.mesh`](/ko/docs/stdlib/mesh) | 프록시리스(proxyless) 서비스 메시 통합: Envoy xDS v3 (ADS) 클라이언트 및 Kubernetes Gateway API v1 클라이언트/CRD |

### 5. 데이터 포맷, 압축과 설정 {#5-data-formats-compression-configuration}

| 모듈 | 용도 |
| --- | --- |
| [`core.encoding`](/ko/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/ko/docs/stdlib/protobuf) | Protocol Buffers 와이어 포맷 코덱 및 스트리밍 리더 |
| [`core.compress`](/ko/docs/stdlib/compress) | gzip, deflate, zlib, brotli, zstd, lz4를 아우르는 통합 `Codec` |
| [`core.archive`](/ko/docs/stdlib/archive) | `core.compress` 위에 조합 가능한 컨테이너 포맷 (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) |
| [`core.configuration`](/ko/docs/stdlib/configuration) | TOML, YAML, JSON, INI 및 환경 변수 소스에 걸친 범용 `ConfigValue` 트리, 포맷 간 변환 및 `LossPolicy` |

### 6. 데이터베이스, 캐싱과 스토리지 {#6-databases-caching-storage}

| 모듈 | 용도 |
| --- | --- |
| [`core.database`](/ko/docs/stdlib/database) | Spindle DB 클라이언트 프레임워크: 순수 Verum SQLite 엔진, 아핀 `Transaction`, 온라인 백업, 훅, BLOB I/O, `LISTEN/NOTIFY`, `COPY`를 지원하는 [PostgreSQL](/ko/docs/stdlib/database-postgres) 및 [MySQL](/ko/docs/stdlib/database-mysql) 어댑터 |
| [`core.redis`](/ko/docs/stdlib/redis) | RESP3 클라이언트, 타입 지정 명령, pub/sub, 스트림, 트랜잭션, Lua 스크립팅 |
| [`core.cache`](/ko/docs/stdlib/cache) | 메모리, Redis 및 다중 계층 어댑터를 갖춘 추상 `CacheBackend` 프로토콜 |
| [`core.storage`](/ko/docs/stdlib/storage) | 스레드 안전 `MemoryObjectStore` 및 S3 호환(SigV4) 어댑터를 갖춘 추상 `ObjectStore` 프로토콜 |
| [`core.search`](/ko/docs/stdlib/search) | 패싯 쿼리 대수, 스레드 안전 `MemorySearchIndex` 및 Meilisearch 어댑터를 갖춘 추상 `SearchIndex` 프로토콜 |
| [`core.money`](/ko/docs/stdlib/money) | ISO 4217 `Currency` 기술자, 최소 단위(minor-unit) 정확 `Money` 산술, 공정 분배 |

### 7. 암호화, 보안과 신원 {#7-cryptography-security-identity}

| 모듈 | 용도 |
| --- | --- |
| [`core.hash`](/ko/docs/stdlib/hash) | 보증 수준별로 분류된 다이제스트: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/ko/docs/stdlib/mac) | 키 기반 메시지 인증: 상수 시간 검증을 갖춘 HMAC-SHA-1/256/384/512 및 Poly1305 |
| [`core.random`](/ko/docs/stdlib/random) | `secure` (플랫폼 CSPRNG) vs `deterministic` (재현 가능한 PRNG 및 분포) |
| [`core.subtle`](/ko/docs/stdlib/subtle) | 상수 시간 비교 및 최적화 내성 제로화(zeroization) |
| [`core.id`](/ko/docs/stdlib/id) | 고유 식별자: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/ko/docs/stdlib/security) | 통합 보안 스위트([개요](/ko/docs/stdlib/security/overview)): KDF (HKDF, PBKDF2), 대칭 암호 (AES, ChaCha20), AEAD (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, 양자내성 암호 (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/투명성 로그, SPIFFE 워크로드 신원, 시크릿 관리자 (Vault, AWS, GCP), 정보 흐름 레이블, 메모리 영역, 런타임 권한 |

### 8. 관측 가능성과 진단 {#8-observability-diagnostics}

| 모듈 | 용도 |
| --- | --- |
| [`core.tracing`](/ko/docs/stdlib/tracing) | OpenTelemetry 호환 `TraceId`/`SpanId`, `Span`, 샘플러, 프로세서, 익스포터, W3C Trace Context 전파 |
| [`core.metrics`](/ko/docs/stdlib/metrics) | 락프리 `Counter`, `UpDownCounter`, `Gauge`, `Histogram`, 제한된 카디널리티 `Registry`, EWMA 미터, Prometheus 텍스트 포맷 |
| [`core.diagnostics`](/ko/docs/stdlib/diagnostics) | 읽기 전용 런타임 자기 점검(introspection) 총괄 모듈: `PanicReport`, `MemHeaderView`, `CallFrame`, CBGR 권한 감사 링 (`CapEvent`), 비동기 `TaskInfo` |

### 9. CLI, 셸과 터미널 UI {#9-cli-shell-terminal-ui}

| 모듈 | 용도 |
| --- | --- |
| [`core.cli`](/ko/docs/stdlib/cli) | 선언적 argv 파싱, 정제 타입 인자, `AppBuilder`, 적응형 도움말, 셸 자동 완성/매뉴얼 페이지, `sysexits` 코드 |
| [`core.shell`](/ko/docs/stdlib/shell) | `sh#"..."` 태그 리터럴, 안전한 이스케이핑, 타입 지정 스트리밍 파이프라인, Git 및 Docker 명령 DSL, 보호된 시그널 처리 |
| [`core.term`](/ko/docs/stdlib/term) | 7계층 TUI 프레임워크: 원시 I/O (`termios`/`wincon`), 이벤트, 스타일링, 셀 렌더링, 레이아웃 엔진, 위젯, Elm 아키텍처 앱 |

### 10. 수학과 벡터 연산 {#10-math-vector-compute}

| 모듈 | 용도 |
| --- | --- |
| [`core.math`](/ko/docs/stdlib/math) | 순수 Verum 수학 (`libm` 대체), 초등/특수 함수, 선형대수, 자동 미분, ODE, 최적화, 텐서, 신경망, HoTT/입방(cubical) 타입 이론, 형식 프레임워크 |
| [`core.simd`](/ko/docs/stdlib/simd) | 이식 가능한 SIMD 타입과 연산: `Vec<T, N>`, `Mask<N>`, gather/scatter, 리덕션, 셔플 |

### 11. 메타프로그래밍, 도구와 검증 {#11-metaprogramming-tooling-verification}

| 모듈 | 용도 |
| --- | --- |
| [`core.meta`](/ko/docs/stdlib/meta) | 컴파일 타임 프로그래밍: `TokenStream`, AST 리플렉션, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/ko/docs/stdlib/cog) | 패키지 도구: 타입 지정 `CogManifest`, `.vbca` 아카이브 리더, Ed25519 서명 엔벨로프, 의존성 해결기 |
| [`core.script`](/ko/docs/stdlib/script) | 임베디드 스크립팅: VBC 인터프리터에서 인프로세스로 Verum 스크립트 컴파일 및 실행 |
| [`core.proof`](/ko/docs/stdlib/proof) | 증명 수반 코드(Proof-carrying code), 커널 브리지, 반영 프로토콜, 택틱 빌딩 블록 |
| [`core.verify`](/ko/docs/stdlib/verify) | 일급 검증 API: 검증 수준, 증명 시도, 인증서, 일관성(coherence) 검사 |
| [`core.architecture`](/ko/docs/stdlib/architecture) | 아키텍처 타입 시스템 (ATS-V): `@arch_module` 어휘 (`Foundation`, `MsfsStratum`, `Lifecycle`), 정규 타입, 안티패턴 카탈로그, MTAC |

### 12. 형식 의미론과 타입 이론 기초 {#12-formal-semantics-type-theory-foundations}

| 모듈 | 용도 |
| --- | --- |
| [`core.types`](/ko/docs/stdlib/types) | 다형성 카인드(kind), 양적 타입 이론 (QTT), 2단계 타입 이론 (2LTT) |
| [`core.logic`](/ko/docs/stdlib/logic) | 양상 (Kripke), 선형 및 분리 논리 커널 |
| [`core.concurrency`](/ko/docs/stdlib/concurrency) | 타입 지정 동시성 모델: π-계산 프로세스 및 세션 타입 |
| [`core.control`](/ko/docs/stdlib/control) | 구분된 연속(delimited continuation) (`shift` / `reset`) |
| [`core.eval`](/ko/docs/stdlib/eval) | Call-by-push-value (CBPV) 항 대수 |
| [`core.action`](/ko/docs/stdlib/action) | Actic/Ontic 이중성: 아티큘레이션(articulation), 인액트먼트(enactment), ε-프리미티브, 계산 모나드, 루딕스(ludics) 디자인, 게이지 일관성 |
| [`core.theory_interop`](/ko/docs/stdlib/theory-interop) | 이론 레지스트리, Kan 확장 변환, 하강 일관성 감사, JSON-RPC 상호운용 프로토콜 |

:::info{title="core.prelude와 core/target에 대하여"}
- **`core.prelude`** 는 `core/mod.vr` 내부에 인라인으로 정의되어 있으며(`@no_implicit_prelude`로 억제하지 않는 한) 모든 Verum 모듈에 자동으로 임포트됩니다. 이는 엄격한 **언어 포함 법칙**을 따릅니다. 즉, 문법, 타입 검사기, `@derive(...)`가 요구하는 항목만 다시 내보냅니다(`Maybe`, `Result`, `Ordering`, 핵심 프로토콜/연산자/오류, `Iterator` 모델과 범위 생성자, `panic`/`assert` 도우미, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, 기본 타입 메서드, 강제 변환, `Text`, `format_debug`/`format_debug_text`, 그리고 Ring 0 정의 모듈에서 직접 가져오는 `List`/`Map`/`Set`). `print`는 프렐류드 재내보내기가 아니라 컴파일러 내장 함수이며, `io`, `sync`, `time`, `math`, 표준 `context` 서비스와 같은 라이브러리는 항상 명시적으로 마운트합니다.
- **`target`** 은 플랫폼 타겟 기술자를 위해 `core/rings.toml`에서 Ring 1에 배정되어 있으며, 디스크상의 `core/target/` 디렉터리는 공개된 최상위 표준 라이브러리 모듈이 아니라 로컬 빌드 및 감사 아티팩트를 보관합니다.
:::

## 계층형 아키텍처 {#layered-architecture}

표준 라이브러리의 의존성 계층은 **선언적 데이터이며 모든 풀 리퀘스트마다 강제됩니다**. `core/rings.toml`은 모든 모듈(및 세분화된 하위 모듈)을 **9개의 링**(`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) 중 하나에 배정하고, `scripts/ci/check_core_rings.py`가 실제 `mount` 그래프를 이에 대조하여 검사합니다.

```sh
python3 scripts/ci/check_core_rings.py
```

루트 마운트(`mount core.*;`)는 `core/mod.vr`의 전체 재내보내기(re-export) 표면에 의존하는 것으로 간주됩니다. 하위 링은 위쪽 방향의 간선(upward edge)을 만들지 않도록 정의 모듈에 대해 선택적 마운트를 사용합니다.

| 링 | 계층 이름 | 구성원 (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(응집)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(응집)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (`runtime.thread`, `runtime.pool` 포함), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**링 법칙:** 링 *N*에 있는 모듈은 엄격히 *N*보다 낮은 링에만 의존할 수 있습니다. 두 개의 링은 내부의 상호 의존성이 우발적인 것이 아니라 본질적이기 때문에 *응집(cohesive)*으로 표시됩니다. Ring 0에서는 `Maybe` ↔ `Result`와 `base` ↔ `intrinsics` / `collections.list`가 하나의 분리 불가능한 언어 어휘를 형성하며, Ring 1에서는 futex 기반 `sync.atomic`이 `sys`를 호출하는 한편 `sys` 초기화는 원자적 연산을 사용하고, `intrinsics.lowlevel`이 `sys` CPU 기능 테이블을 읽는 한편 `sys`는 내장 함수 위에서 구축됩니다.

**배치는 주제가 아니라 실제 의존성 간선을 따릅니다.**

- **Ring 0의 언어 어휘:** `collections.{list, map, set, slice}`와 `text.{text, char, binary64}`는 `base`와 프렐류드가 이에 직접 의존하므로 Ring 0에 위치하는 반면, 나머지 `collections`(B-트리, 덱, LRU 캐시, 블룸 필터)와 `text`(정규 표현식, 포매터)는 Ring 2에 머무릅니다.
- **Ring 0.5의 의존성 없는 계약:** `context.random`과 `base.serde`는 Ring 0 타입만을 사용하여 프로토콜과 `context` 시그니처를 선언하므로, Ring 2의 수학 및 인코딩 모듈이 Ring 3 서비스에 위쪽 방향으로 의존하지 않고도 이를 참조할 수 있습니다.
- **Ring 1의 플랫폼 경계:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, 이식 가능한 `simd`, 값 수준 `net.addr`, `base.env`가 OS 및 하드웨어 경계를 형성하며, 상위 수준의 바이트 스캐닝 `simd.bytes`, `net.url`, `sys.interrupt`는 Ring 2에, `sys.signal`은 Ring 3에 위치합니다.
- **Ring 1.5의 바이트 프리미티브:** 다이제스트, MAC, 엔트로피, 상수 시간 연산, 타원 곡선, KDF(`hkdf`, `pbkdf2`), 암호, AEAD는 Ring 2와 Ring 5 아래에 위치하므로 `collections`, `encoding`, `cog`, TLS/QUIC가 전체 `security` 스택에 위쪽 방향으로 의존하지 않습니다.
- **Ring 3의 런타임 서비스:** `runtime.thread`, `runtime.pool`, `signal`, `sys.signal`은 `async` 및 `runtime`과 함께 Ring 3에 위치하고, 네트워크 클라이언트 절반(`sigstore`, `tuf`, `oidc`, `secrets`, `x509` 폐기 클라이언트, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`)은 `net` 위인 Ring 5.5에 위치합니다.

전체 링 법칙, 선언된 예외 사항, CI 강제 규칙에 대해서는 [표준 라이브러리 링 아키텍처](/ko/docs/architecture/stdlib-ring-architecture)를 참고하십시오.

## 시맨틱 중심 타입 — 치트 시트 {#semantic-honest-types-the-cheat-sheet}

| 사용할 타입 | 사용하지 말아야 할 표현 (타 언어 기준) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (원자적 참조 카운팅; CBGR 추적) |
| `Cow<T>` | `Cow<T>` (쓰기 시 복제 대여, 변이 시 소유) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## 명명 규칙 {#naming-conventions}

- **타입:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **프로토콜:** `UpperCamelCase`, 동사형 또는 기능(capability) 중심 형태 (`Clone`, `Display`, `Iterator`, `Read`).
- **함수 및 메서드:** `snake_case`.
- **상수:** `UPPER_SNAKE_CASE`.
- **모듈:** `lower_snake_case`.

## 런타임과 외부 의존성 {#zero-ffi}

표준 라이브러리는 Verum으로 작성되었으며, 그 VBC 내장 함수는 인터프리터 핸들러(Tier 0) 또는 네이티브 타겟 코드(Tier 1)로 로어링(lowering)됩니다. 생성된 AOT 프로그램은 문서화된 macOS `libSystem` ABI를 제외하고는 libc 의존성 없이 직접 OS 인터페이스를 대상으로 합니다. 즉, Linux와 FreeBSD에서는 직접 시스템 콜, macOS에서는 `libSystem.B.dylib`, Windows에서는 `kernel32.dll` + `ntdll.dll`을 사용합니다. 일부 생성된 런타임 경로에는 아직 해당 경계에 대한 위반 사항이 기록되어 있습니다. 호스트 CLI와 인터프리터는 기본 OS 라이브러리를 링크할 수 있지만, 추가적인 서드파티 설치 없이도 지원되는 깨끗한 OS 환경에서 독립 실행 가능해야 합니다.

전체 경계 계약에 대해서는 [AOT libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)와 [크로스 컴파일 요구 사항](/ko/docs/tooling/build-system#cross-compilation)을 참고하십시오.

## 런타임 가용성 및 플랫폼별 주의 사항 {#tier-specific-availability}

**53개의 최상위 모듈**은 모두 내장 `runtime.vbca` 아카이브로 깔끔하게 컴파일됩니다. 런타임에 개별 하위 모듈을 사용할 수 있는지 여부는 타겟 OS/아키텍처 게이트, 런타임 프로필, 현재 런타임 바인딩 커버리지에 따라 달라집니다.

### 런타임 프로필(`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

표준 라이브러리는 여섯 가지 런타임 프로필을 중심으로 구성됩니다.

| 프로필 | 비동기 실행기 | 힙 | 스레드 | 주요 타겟 |
| --- | --- | --- | --- | --- |
| `full` | 작업 훔치기(Work-stealing) | 시스템 할당자 | OS 스레드 | 서버, CLI, 데스크톱 앱 |
| `single_thread` | 협력적(Cooperative) | 시스템 할당자 | 단일 스레드 | WASM, 단일 코어 호스트 |
| `no_async` | 없음 (블로킹 I/O) | 시스템 할당자 | OS 스레드 | 동기 배치 도구 |
| `no_heap` | 협력적(Cooperative) | 스택 / 고정 아레나 | 단일 스레드 | 실시간, 안전 핵심 시스템 |
| `embedded` | 없음 | 스택 / 고정 아레나 | 단일 스레드 | 마이크로컨트롤러, 베어 메탈 |
| `no_runtime` (`"none"`) | 스텁 | 없음 | 단일 스레드 | 프리스탠딩 / OS 런타임 없음 |

:::note{title="현재 프로필 선택 동작"}
기본 `runtime.vbca` 아카이브 빌드는 `embedded` 및 `none`(`no_runtime`) 모듈(`core/sys/embedded.vr` 및 `core/sys/no_runtime.vr`)을 제외하고 나머지 프로필을 함께 컴파일합니다. `verum.toml`이나 CLI 플래그에서 사용자 정의 `@cfg(runtime = "...")` 프로필을 선택하는 기능은 아직 `verum build`에 연결되어 있지 않습니다. 자세한 내용은 [런타임 프로필](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)을 참고하십시오.
:::

### 플랫폼 게이트(`@cfg`) 서브트리 {#platform-gated-cfg-subtrees}

| 서브트리 | 게이트 | 비고 |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Unix 시그널 스트림 전용입니다. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | OS별 시스템 콜 / ABI 바인딩입니다. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | 프리스탠딩 스택 할당자 및 런타임 없음(no-runtime) 스텁입니다. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | 아키텍처별 내장 함수입니다. `@llvm_only` 항목은 Tier 1 AOT를 요구합니다. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | 플랫폼 원시 터미널 백엔드입니다. |

### 순수 Verum 도메인 구현 및 남은 부분 로어링 {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

`runtime.vbca`에 직접 컴파일되는 순수 Verum 도메인 구현은 다음과 같습니다:

- **`core.security`**: 순수 Verum BLS12-381 페어링 및 임계값 서명, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, SPIFFE Workload API (Unix 도메인 소켓 위 gRPC/HTTP/2) 및 시크릿 클라이언트.
- **`core.net`**: 순수 Verum QUIC (`core.net.quic`) 및 HTTP/3 (`core.net.h3`, `core.net.http3`) 전송 스택, 프레이밍, QPACK 및 TLS 1.3 레코드/핸드셰이크 계층.
- **`core.mesh`**: 순수 Verum Envoy xDS v3 ADS 클라이언트 (`core.net.http2` + `core.protobuf.wire` 기반 `core.mesh.xds.client`) 및 Kubernetes REST / Gateway API v1 클라이언트 (`core.net.http1_client` + `core.net.tls` + `core.encoding.json` 기반 `core.mesh.k8s`).

남아 있는 부분 런타임 로어링:

| 모듈 | 부분 서브트리 | 현재 상태 |
| --- | --- | --- |
| [`core.math`](/ko/docs/stdlib/math) | [`core.math.cubical`](/ko/docs/reference/meta-functions#empty-face-glue) | 빈 면(empty face)에서 `@builtin_glue_empty`는 전역 베이스를 저장하고 `@builtin_unglue`는 이를 반환합니다. 비어 있지 않은 면에서의 생성은 지원되지 않습니다. |
| [`core.net`](/ko/docs/stdlib/net) | `core.net.quic.transport.batch_io` | 선택적 OS 배치 UDP(`sendmmsg`/`recvmmsg`) 빠른 경로 내장 함수는 부분 구현 상태이며, 표준 단일 데이터그램 QUIC I/O는 순수 Verum으로 실행됩니다. |

특정 백엔드 경로에 의존하기 전에 [상태 규약](/ko/docs/stdlib/status-convention)과 각 모듈의 상태 패널을 확인하십시오.

## 표준 라이브러리 탐색 {#browsing-the-stdlib}

```bash
verum doc --open                   # 현재 프로젝트의 HTML 문서 생성 및 열기
verum doc --format json            # 기계 판독 가능 출력
```

:::warning{title="지원되는 verum doc 플래그"}
`verum doc`은 문서 주석으로부터 현재 프로젝트(`verum.toml` + `src/`)의 문서를 생성하며, 위치 기반 모듈 인자는 받지 않고 `--open`, `--format`, `--no-deps`, `--document-private-items`를 지원합니다. `verum api` 하위 명령이나 `verum doc`의 `--search` 플래그는 존재하지 않습니다. 표준 라이브러리 소스는 `core/`에 위치합니다.
:::

## 표준 라이브러리 상태 배지 시스템 {#stdlib-status-badge-system}

모듈의 상태 패널은 해당 모듈의 적합성(conformance) 커버리지를 요약합니다. API 및 백엔드 세부 사항, 알려진 제한 사항과 함께 상태를 읽으십시오. 인터프리터에서의 결과가 네이티브 동등성을 입증하지 않으며, 생성자 호출의 성공이 정리(cleanup) 또는 수명 주기 정확성을 입증하지도 않습니다.

### 상태 키워드 {#status-keywords}

[상태 규약](/ko/docs/stdlib/status-convention#status-keywords)에서 각 레이블의 의미를 정의합니다. `unaudited`는 해당 표면에 대해 공개된 적합성 평가가 없음을 의미하며(적합성 인벤토리에서는 이를 `undocumented`라 부릅니다), `unverified`는 통과나 실패 결과가 주장되지 않음을 의미합니다.

### 커버리지 세부 정보 {#coverage-details}

패널은 다루는 API를 설명하고 영역별 구체적인 제한 사항을 나열할 수 있습니다. 모듈 본문과 연결된 적합성 감사 문서에서 재현 방법과 실행 범위를 확인할 수 있습니다. 모듈 표는 수명 주기 선언, 백엔드 커버리지, 테스트 스위트 존재 여부를 구분하며, 이들은 각각 별개의 사실입니다.

### 상태 갱신 {#updating-status}

커버리지를 변경하려면 먼저 해당 모듈의 적합성 감사 문서에 근거를 마련한 뒤 인벤토리와 이 레퍼런스를 순서대로 갱신해야 합니다. 레이블 변경만으로 새로운 동작이 입증되지는 않습니다. 자세한 내용은 [갱신 절차](/ko/docs/stdlib/status-convention#update-procedure)를 참고하십시오.
