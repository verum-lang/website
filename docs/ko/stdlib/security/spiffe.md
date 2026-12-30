---
sidebar_position: 10
title: "spiffe — 워크로드 신원 (SPIFFE / SPIRE)"
description: "SPIFFE 워크로드 신원 — X.509-SVID, JWT-SVID, 신뢰 번들, SPIRE 워크로드 API 클라이언트."
status: partial
status_detail: "spiffe.id와 spiffe.svid는 Ring 5(domain)에 위치하며 인터프리터에서 통과합니다(core-tests/security/spiffe/{id, svid}). spiffe.workload_api는 Ring 5.5(integration-client)에 위치하며 core-tests/security/spiffe/workload_api에서 소켓 상수 및 WorkloadApiError 커버리지를 갖추고 있고, 실제 SPIRE 에이전트 UDS RPC에는 실행 중인 에이전트 소켓이 필요합니다."
locale: "ko"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/ko/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — 워크로드 신원 {#core-security-spiffe-workload-identity}

**Ring 5 (`id`, `svid`) / Ring 5.5 (`workload_api`) — SPIFFE URI, X.509/JWT SVID 및 순수 Verum SPIRE Workload API 클라이언트**

:::note{title="전송 구현 및 테스트 커버리지"}

`core.security.spiffe.workload_api`는 Unix 도메인 소켓(`core.net.unix`, `core.net.http2`, `core.protobuf.wire` 및 `core.security.x509`) 위에서 동작하는 HTTP/2 기반 gRPC로 SPIFFE Workload API를 순수 Verum으로 직접 구현합니다.

SPIFFE ID 파싱, 검증, SVID/번들 타입 및 Workload API 소켓 상수와 오류 분류는 `core-tests/security/spiffe/{id, svid, workload_api}`에서 테스트됩니다(인터프리터에서 통과). 종단 간 Workload API 호출에는 실행 중인 SPIRE 에이전트 소켓과 비동기 런타임 실행이 필요하므로 별도의 통합 검증이 필요합니다.

:::


## 빠른 시작 {#quick-start}

실행 중인 SPIRE 에이전트 없이 SPIFFE 워크로드 URI를 파싱하고 검증합니다:

```verum
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/payments/sa/checkout").unwrap();
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    assert_eq(id.path(), "/ns/payments/sa/checkout");
    assert(SpiffeId.parse(&"https://prod.example.org/wrong").is_err());
    print(f"spiffe ok: {id.to_uri()}\n");
}
```

## SPIFFE란 무엇이며 왜 중요한가? {#what-is-spiffe-and-why-does-it-matter}

**SPIFFE(Secure Production Identity Framework For Everyone)** 는 언뜻 단순해 보이지만 중요한 질문인 "이 워크로드의 신원은 무엇인가?"에 대한 업계 표준 해답입니다.

클라우드 네이티브 배포 환경에서는 IP 주소 방화벽, 장기 서비스 계정, 인증서 기반 상호 TLS(mTLS)와 같은 기존 모델이 대규모 환경에서 한계를 드러냅니다:

- 파드(Pod)는 일시적이며 IP가 끊임없이 바뀝니다.
- Kubernetes 서비스 계정은 클러스터 로컬 범위로만 부여할 수 있습니다.
- 수동 인증서 교체(rotation)는 오류가 발생하기 쉬우며, 인증서 만료로 인한 서비스 장애 사례가 널리 알려져 있습니다(Microsoft Azure, Slack, GitHub 등).
- 멀티 클러스터 및 멀티 클라우드 환경에는 통합된 신원 네임스페이스가 필요합니다.

SPIFFE는 다음 요소들로 이 문제를 해결합니다:

1. **SPIFFE ID** — 인프라 전반에서 워크로드를 일관되게 명명하는 URI: `spiffe://<trust-domain>/<path>`.
2. **SVID** — 해당 ID를 증명하는 암호화 자격 증명. X.509-SVID(인증서)와 JWT-SVID(베어러 토큰)의 두 가지 형태가 있습니다.
3. **Workload API** — 단명(short-lived) SVID를 발급하고 자동으로 교체하는 로컬 Unix 도메인 소켓 에이전트(일반적으로 [SPIRE](https://spiffe.io/docs/latest/spire-about/)).
4. **신뢰 번들(Trust bundles)** — 피어 워크로드의 SVID를 검증하는 데 사용되는 공개 키 모음.

### 세 가지 핵심 보장 {#the-three-part-promise}

1. **단명 자격 증명** — SVID는 보통 1시간 동안 유효하며 30분 시점에 교체됩니다. 유출된 키는 빠르게 무력화됩니다.
2. **제로 암묵적 권한(Zero ambient authority)** — 신원을 얻으려는 프로세스는 로컬 워크로드 API 소켓에 연결하여 커널이 증명하는 자신의 신원(UID, 실행 파일 경로, K8s 파드 메타데이터)을 입증해야 합니다. 그 후 에이전트가 SVID를 발급합니다.
3. **크로스 플랫폼** — 신원은 K8s 클러스터, VM, 베어메탈, 서버리스 전반에서 연합(federate)됩니다. 단일 프로토콜을 사용하므로 워크로드가 AWS EKS, GKE, VM 또는 베어메탈 랙 어디에서 실행되든 `spiffe://prod/service`는 일관된 의미를 지닙니다.

## Verum 통합 {#verum-s-integration}

`core/security/spiffe/`에는 세 개의 파일이 있습니다:

| 파일 | 역할 |
|---|---|
| `id.vr` | `SpiffeId` 타입 — `spiffe://...` URI 파싱, 검증, 렌더링 |
| `svid.vr` | `X509Svid`, `JwtSvid`, 신뢰 번들 — 타입 지정 자격 증명 + 검증기 상태 |
| `workload_api.vr` | SPIRE Workload API 클라이언트 — SVID 조회, 교체 업데이트 스트리밍 |

또한 이러한 타입들을 `SpiffeAuthLayer<P>`로 감싸고 JWT-SVID(`validate_jwt_svid` / `validate_jwt_svid_at`) 및 X.509-SVID(`validate_x509_svid` / `validate_x509_svid_at`) 모두에 대해 Ring-5 순수 Verum 암호화 검증기를 제공하는 상위 수준 Weft 미들웨어([`core.net.weft.spiffe`](/ko/docs/stdlib/net/weft/spiffe) — 이 하위 트리에 포함되지 않음)가 있습니다.

---

## `SpiffeId` — 신원 {#spiffeid-the-identity}

### 형태 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS-like, e.g. "prod.example.com"
    path: Text,                 // path component, e.g. "/ns/team/sa/billing"
};
```

SPIFFE ID URI는 다음과 같은 형태를 가집니다:

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         trust domain              path
```

### API {#api}

```verum
implement SpiffeId {
    // Construction
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // Accessors
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // true iff no path component

    // Rendering
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // Queries
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 검증 규칙(SPIFFE 명세 준수) {#validation-rules-from-the-spiffe-spec}

신뢰 도메인(Trust domain):

- 1–255바이트.
- 소문자 `a-z`, `0-9`, `-`, `.`, `_`만 허용(대문자는 `InvalidCharacters`로 거부되며, `spiffe://` 스킴 접두사만 대소문자를 구분하지 않고 일치시킵니다).

경로(Path):

- `/`로 시작(또는 신뢰 도메인 전용 ID인 경우 비어 있음).
- `validate_path`가 허용하는 문자: `a-z`, `A-Z`, `0-9`, `-`, `.`, `_`, `~`, `/`, `:`, `@`, `%`(RFC 3986 sub-delims는 허용되지 않습니다).
- 전체 URI 길이 ≤ 2048바이트.

유효하지 않은 입력은 타입 지정 오류를 반환합니다(`SpiffeId.parse`는 잘못된 스킴을 `MissingScheme`으로 보고하며, `InvalidScheme`은 열거형에 예약되어 있습니다):

```verum
public type SpiffeIdError is
    | Empty
    | MissingScheme
    | InvalidScheme(Text)
    | EmptyTrustDomain
    | InvalidTrustDomain { reason: Text }
    | PathTooLong { len: Int }
    | InvalidCharacters { at: Int, character: Byte };
```

### 빠른 예제 {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — 자격 증명 {#svids-credentials}

두 가지 형태가 있으며, 각각 대응하는 *신뢰 번들* 타입을 가집니다.

### `X509Svid` — 인증서 기반 {#x509svid-certificate-based}

```verum
// svid.vr reuses the X.509 stack's certificate and key types rather
// than defining its own DER-blob variants — one parser, one audit.
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// SPIFFE ID bound in the leaf cert's URI SAN.
    id: SpiffeId,
    /// Leaf cert first, followed by the intermediate chain.
    cert_chain: List<Certificate>,
    /// Private key for the leaf cert (ECDSA-P256 or Ed25519 typically).
    /// SENSITIVE — wipe before releasing.
    private_key: PrivateKey,
    /// NotAfter of the leaf cert.
    expires_at: Instant,
};

implement X509Svid {
    public fn new(id: SpiffeId, cert_chain: List<Certificate>,
                  private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    public fn id(&self) -> &SpiffeId;
    public fn cert_chain(&self) -> &List<Certificate>;
    public fn private_key(&self) -> &PrivateKey;
    public fn expires_at(&self) -> Instant;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// CA certs authorised to sign peer SVIDs for this trust domain.
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// One entry per trust domain — federated deployments hold many;
    /// single-domain deployments hold exactly one.
    bundles: List<X509Bundle>,
};
```

사용 사례 — **인증서 SAN에 SPIFFE 신원을 포함한 상호 TLS(mTLS)**.
TLS 핸드셰이크의 클라이언트 인증서는 `X509Svid`이며, 서버는 자신의 `X509BundleSet`으로 이를 검증합니다. 피어 신원은 검증된 인증서의 SPIFFE URI SAN입니다.

#### SPIFFE 검증용 X.509 인증서 헬퍼 (`core.security.x509`) {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`core.security.x509.certificate`의 `X509Certificate`(`core.security.x509`에서 재내보냄)는 `is_ca()` 및 RFC 5280 §6.1 경로 검증과 함께 SPIFFE X.509-SVID 검증 중에 사용되는 두 가지 고수준 접근자를 제공합니다:

| 메서드 | 시그니처 | 의미론 |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | `extendedKeyUsage` 확장이 없거나(허용적) `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose`를 포함하는 경우 `true`를 반환합니다. |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | 모든 `uniformResourceIdentifier` (`GeneralName.Uri`) 주체 대체 이름(Subject Alternative Names, RFC 5280 §4.2.1.6)을 반환합니다. SPIFFE X.509-SVID 리프 인증서는 유효한 `SpiffeId`를 인코딩하는 URI SAN을 정확히 하나만 포함해야 합니다. |

```verum
mount core.security.x509.{parse_certificate};
mount core.security.spiffe.id.{SpiffeId};

fn inspect_svid_leaf(leaf_der: &[Byte]) -> Result<SpiffeId, Text> {
    let cert = match parse_certificate(leaf_der) {
        Result.Ok(c)  => c,
        Result.Err(e) => return Result.Err(f"bad certificate DER: {e}"),
    };
    if cert.is_ca() || !cert.allows_client_auth() {
        return Result.Err("leaf certificate is not eligible for SPIFFE clientAuth");
    }
    let uris = cert.uri_sans();
    if uris.len() != 1 {
        return Result.Err("X.509-SVID leaf must contain exactly one URI SAN");
    }
    match SpiffeId.parse(&uris[0]) {
        Result.Ok(id) => Result.Ok(id),
        Result.Err(e) => Result.Err(f"invalid SPIFFE URI SAN: {e}"),
    }
}
```

`allows_client_auth()`, `uri_sans()`, 신뢰 도메인 바인딩, 그리고 RFC 5280 §6.1 `build_paths` / `validate_path`를 결합한 전체 신뢰 번들 검증에 대해서는 [`core.net.weft.spiffe`](/ko/docs/stdlib/net/weft/spiffe)를 참조하십시오.

### `JwtSvid` — 토큰 기반 {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// Subject SPIFFE ID (copy of the JWT "sub" claim).
    id: SpiffeId,
    /// Audience list — JWT "aud" claim.
    audiences: List<Text>,
    /// Compact-serialised JWT ("header.payload.signature").
    token: Text,
    /// Parsed "exp" claim.
    expires_at: Instant,
    /// Parsed "iat" claim, if present.
    issued_at: Maybe<Instant>,
    /// Remaining claims as opaque JSON passthrough.
    extra_claims: Text,
};

implement JwtSvid {
    public fn new(
        id: SpiffeId,
        audiences: List<Text>,
        token: Text,
        expires_at: Instant,
        issued_at: Maybe<Instant>,
        extra_claims: Text,
    ) -> JwtSvid;
    public fn id(&self) -> &SpiffeId;
    public fn token(&self) -> &Text;
    public fn audiences(&self) -> &List<Text>;
    public fn expires_at(&self) -> Instant;
    public fn issued_at(&self) -> &Maybe<Instant>;
    public fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JWKS-format JSON of trusted signing keys (RFC 7517).
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

사용 사례 — 프록시가 클라이언트 인증서를 제거하거나 브라우저 클라이언트를 사용하는 등 mTLS가 불편한 환경에서 **서비스 간 인증을 위한 HTTP `Authorization: Bearer ...`**. JWT는 `sub` 클레임에 SPIFFE ID를 담습니다.

### 번들 집합 및 응답 {#bundle-sets}

`X509BundleSet`과 `JwtBundleSet`은 신뢰 도메인별 번들을 보유합니다(`empty()`, `insert(bundle)`, `get(trust_domain)`, `all()`) — 워크로드는 일반적으로 자체 신뢰 도메인뿐만 아니라 상호 운용하는 모든 연합 도메인의 피어도 검증해야 합니다. Workload API는 배치를 `X509SvidResponse`(`public svids`, `public bundles`, `new(...)`), `JwtSvidResponse`(`public svids`, `new(...)`) 및 `JwtBundlesResponse`(`public bundles`, `new(...)`)로 감쌉니다.

---

## Workload API 클라이언트 — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE 워크로드 API는 Unix 도메인 소켓(기본값 `unix:///tmp/spire-agent/public/api.sock` 또는 `unix:///run/spire/sockets/agent.sock`)에서 수신 대기하는 로컬 에이전트로 실행됩니다. 프로세스는 이 소켓에 연결하여 자동으로 교체되는 SVID와 번들을 수신합니다.

### 소켓 탐색 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

소켓 경로를 해석합니다:

1. `SPIFFE_ENDPOINT_SOCKET` 환경 변수(선행 `"unix://"` 접두사를 제거하며, `""` 또는 `"unix://"`로 설정된 경우 `NoEndpointConfigured`를 반환합니다).
2. 그 외의 경우 `DEFAULT_SOCKET`(`"/tmp/spire-agent/public/api.sock"`)으로 폴백합니다.

### 클라이언트 {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // plus opaque internal HTTP/2-over-UDS session state
};

implement WorkloadApiClient {
    /// Connect using the env-var / default socket path.
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// Connect to an explicit UDS path (tests / non-standard deploys).
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// One-shot X.509-SVID fetch. For rotation-aware apps use
    /// `x509_svid_stream` which yields updates on each rotation.
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// Streaming X.509-SVID updates. Yields on every rotation and
    /// trust-bundle change. Honour `token` for cancellation.
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// Fetch a signed JWT-SVID for the given audiences. `subject`
    /// is optional — when omitted, the agent picks the default
    /// identity for this workload.
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// Stream JWT trust-bundle updates.
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// Validate a JWT-SVID against the given audience using the
    /// agent's own bundle — convenient when you don't want to manage
    /// bundles yourself.
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream`과 `JwtBundlesStream`은 모두 [`Stream`](/ko/docs/stdlib/async#stream) 및 [`AsyncIterator`](/ko/docs/stdlib/async#stream)를 구현하므로 `.poll_next(cx)` 또는 `for await item in stream { ... }` 중 하나를 사용할 수 있습니다.

### 오류 {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET set to "" / "unix://" or connect_to("")
    | ConnectFailed(UnixError)          // socket connect failed
    | HandshakeFailed(Text)             // gRPC handshake / TLS error
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // bad SPIFFE ID in a returned SVID
    | NoIdentityAvailable               // agent has no SVID for this workload
    | Cancelled                          // cancellation token fired
    | Closed;                            // client already closed
```

### 빠른 예제 — SVID 한 번 가져오기 {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() automatically resolves the SPIFFE_ENDPOINT_SOCKET
    // env var or falls back to the default path.
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### 빠른 예제 — 자동 교체 {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // The stream yields fresh SVIDs each time SPIRE rotates them.
    let mut stream = client.x509_svid_stream(&token);

    // Background task that reloads TLS config whenever a new SVID
    // arrives. Cancel `token` to tear the stream down cleanly.
    task.spawn(async {
        for await update in stream {
            match update {
                Result.Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Result.Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    Result.Ok(())
}
```

이 교체 스트림을 [`core.net.weft.spiffe`](/ko/docs/stdlib/net/weft/spiffe)의 `SpiffeAuthLayer`용 `TrustBundleProvider` 구현과 짝지어 사용하면, 수신 요청이 지속적으로 갱신되는 JWT 및 X.509 신뢰 번들에 대해 검증됩니다.

---

## 배포 패턴 {#deployment-patterns}

### SPIFFE 기반 mTLS(서비스 간 통신) {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (rotates             X509Svid
       (bundle)         every 30min)         (bundle)
                                          
       A speaks TLS to B:
         handshake:  A presents its X509Svid (client cert)
                     B verifies with its bundle
                     A verifies B's cert with its bundle
         authorise:  A checks the SPIFFE ID in B's cert SAN
                     against its allow-list; B reciprocates
```

### JWT-SVID 베어러 토큰 {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                 │
           │  (audience=gw)    ▼                 │
           │◀──── jwt ────┐                      │
           │              ▼                      │
           │       jwt:{sub:"spiffe://prod/A",   │
           │            aud:["gw"],              │
           │            exp:Instant+1h}          │
           │                                     │
           │ GET /api  Authorization: Bearer <jwt>
           │─────────────────────────────────────▶
           │                                     │ verify signature with bundle
           │                                     │ check sub match ACL
           │                                     │ check aud contains "gw"
           │                                     │ proceed
```

---

## 보안 고려 사항 {#security-considerations}

### 신뢰 도메인 규율 {#trust-domain-discipline}

동일한 신뢰 도메인 내의 워크로드들은 서로의 SPIRE 발급 SVID를 암묵적으로 신뢰합니다. 신뢰 도메인 간에 연합하려면 *번들* 을 교환해야 합니다 — 신뢰 도메인 관리자가 자신의 번들을 게시하고, 피어가 이를 가져와 상대방의 SVID를 신뢰합니다.

신뢰 도메인을 무분별하게 혼합하지 마십시오. `spiffe://staging/`과 `spiffe://prod/`를 공유 번들로 묶어 생성하면 스테이징 워크로드에 프로덕션 신원을 부여하는 것과 같습니다.

### SVID 교체 {#svid-rotation}

번들 교체를 반영하지 않는 워크로드는 SVID가 만료될 때 장애를 겪게 됩니다. 한 번만 `fetch_*`를 호출해 영구 캐싱하지 말고 항상 스트림을 구독하십시오.

### 개인 키 보호 {#private-key-protection}

`X509Svid.private_key`는 민감한 정보입니다. 다음 행위는 절대 금지됩니다:

- 로그에 기록하기.
- 워크로드 외부로 전송하기.
- 암호화 없이 디스크에 기록하기.

로컬 Unix 도메인 소켓을 통한 SPIRE의 전달 방식은 키가 디스크에 닿지 않고 프로세스 메모리에만 유지되도록 설계되었습니다.

비밀 키 바이트를 해제하기 전에는 [`core.subtle.zeroize.secure_zero`](/ko/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory)를 사용하여 내용을 지우십시오.

### 시계 오차(Clock skew) {#clock-skew}

SVID 만료 시각은 절대 시간입니다. 시계가 심하게 어긋난 워크로드는 만료된 인증서를 계속 사용하거나(공격자가 이득을 얻음) 유효한 SVID를 거부하게 됩니다(스스로 서비스 거부 유발). NTP를 실행하고, 시계가 5분 이상 어긋난 경우 시작을 거부하십시오.

### 이 모듈이 하지 않는 일 {#what-this-module-doesn-t-do}

- SPIRE 자체를 실행하지 않습니다. 별도의 SPIRE 배포 — 서버(SVID 발급), 에이전트(이 모듈이 통신하는 로컬 소켓), 어테스터(에이전트가 연결하는 프로세스를 검증하는 메커니즘) — 가 필요합니다.
- 신뢰 번들 배포를 관리하지 않습니다. 번들은 SPIRE 에이전트(동일한 워크로드 API)로부터 수신하며, 번들 연합은 서버 수준에서 처리됩니다.
- `core.security.spiffe`는 신원, SVID, 신뢰 번들 및 Workload API 클라이언트 타입을 제공하며, HTTP 및 mTLS 워크로드를 위한 암호화 SVID 검증은 `core.security.jwt` 및 `core.security.x509` 위에 구축된 [`core.net.weft.spiffe`](/ko/docs/stdlib/net/weft/spiffe)(`validate_jwt_svid` / `validate_jwt_svid_at` 및 `validate_x509_svid` / `validate_x509_svid_at`)에 위치합니다.

---

## 파일 구성 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 타입 — 파싱 + 검증 |
| `core/security/spiffe/svid.vr` | `X509Svid`, `JwtSvid`, 번들, 응답 타입 |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API 클라이언트 |
| `core/security/spiffe/mod.vr` | 공개 재내보내기(re-exports) |

## 관련 모듈 {#related-modules}

- [`core.net.weft.spiffe`](/ko/docs/stdlib/net/weft/spiffe) — Weft HTTP 미들웨어(`SpiffeAuthLayer`) 및 Ring-5 순수 Verum JWT-SVID(`validate_jwt_svid` / `validate_jwt_svid_at`), X.509-SVID(`validate_x509_svid` / `validate_x509_svid_at`) 암호화 검증기.
- [`core.net.tls`](/ko/docs/stdlib/net/tls/) — `X509Svid`를 신원 인증서로, `X509BundleSet`을 신뢰 루트로 소비합니다.
- [`core.security.secrets`](/ko/docs/stdlib/security/secrets) — 신원 외에 비밀 값(예: DB 비밀번호)이 추가로 필요한 경우 비밀 저장소에서 가져옵니다.

## 참고 문헌 {#references}

- [SPIFFE 명세](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID 명세](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID 명세](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID 명세](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE 프로젝트](https://spiffe.io/docs/latest/spire-about/)
