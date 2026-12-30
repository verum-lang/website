---
sidebar_position: 10
title: "spiffe — 工作负载身份（SPIFFE / SPIRE）"
description: "SPIFFE 工作负载身份 — X.509-SVID、JWT-SVID、信任束以及 SPIRE Workload API 客户端。"
status: partial
status_detail: "spiffe.id 与 spiffe.svid 位于 Ring 5（domain）并在解释器下通过（core-tests/security/spiffe/{id, svid}）；spiffe.workload_api 位于 Ring 5.5（integration-client），在 core-tests/security/spiffe/workload_api 中具备套接字常量与 WorkloadApiError 覆盖，而实时 SPIRE Agent UDS RPC 需要运行中的 Agent 套接字。"
locale: "zh"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/zh/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — 工作负载身份 {#core-security-spiffe-workload-identity}

**Ring 5（`id`、`svid`）/ Ring 5.5（`workload_api`）—— SPIFFE URI、X.509/JWT SVID 与纯 Verum SPIRE Workload API 客户端**

:::note{title="传输实现与测试覆盖范围"}

`core.security.spiffe.workload_api` 直接以纯 Verum 实现 SPIFFE Workload API，采用基于 Unix 域套接字的 HTTP/2 上的 gRPC（`core.net.unix`、`core.net.http2`、`core.protobuf.wire` 以及 `core.security.x509`）。

SPIFFE ID 解析、验证、SVID/信任束类型以及 Workload API 套接字常量与错误分类已在 `core-tests/security/spiffe/{id, svid, workload_api}` 中经过测试（在解释器下通过）。端到端 Workload API 调用需要运行中的 SPIRE Agent 套接字和异步运行时执行，需要单独的集成验证。

:::


## 快速开始 {#quick-start}

无需运行中的 SPIRE Agent，即可解析并验证 SPIFFE 工作负载 URI：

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

## 什么是 SPIFFE，为什么它很重要？ {#what-is-spiffe-and-why-does-it-matter}

**全民安全生产身份框架**（Secure Production Identity Framework For Everyone，SPIFFE）是针对一个看似简单问题的行业标准答案：“这个工作负载是什么身份？”

在云原生部署中，旧模式 — 基于 IP 地址的防火墙、长期有效的服务账号、带静态证书的双向 TLS — 在大规模环境下会崩溃：

- Pod 是临时的；它们的 IP 会频繁更替。
- Kubernetes 服务账号只能被授予集群局部作用域。
- 手动管理的证书轮换容易出错；证书过期导致的故障屡见不鲜（Microsoft Azure、Slack、GitHub 等）。
- 多集群、多云舰队需要统一的身份命名空间。

SPIFFE 通过以下组件解决这一问题：

1. **SPIFFE ID** — 在基础设施中统一命名工作负载的 URI：`spiffe://<trust-domain>/<path>`。
2. **SVID** — 证明该 ID 的密码学凭据。有两种形式：X.509-SVID（证书）和 JWT-SVID（承载令牌）。
3. **Workload API** — 一个本地 Unix 域套接字代理（通常是 [SPIRE](https://spiffe.io/docs/latest/spire-about/)），负责分发短期 SVID 并自动轮换它们。
4. **信任束（Trust bundles）** — 用于验证来自对等工作负载的 SVID 的公钥集合。

### 三重承诺 {#the-three-part-promise}

1. **短期凭据** — SVID 通常有效期为 1 小时，并在第 30 分钟时轮换。丢失的密钥会很快失效。
2. **零环境权限（Zero ambient authority）** — 想要获取身份的进程必须连接到本地 Workload API 套接字，证明其由内核认证的身份（UID、可执行文件路径、K8s Pod 元数据）。随后代理才会签发 SVID。
3. **跨平台** — 身份可在 K8s 集群、虚拟机、裸金属与无服务器环境之间联邦互通。同一套协议；无论工作负载运行在 AWS EKS、GKE、虚拟机还是裸金属机架上，`spiffe://prod/service` 都具有稳定一致的含义。

## Verum 的集成 {#verum-s-integration}

`core/security/spiffe/` 下的三个文件：

| 文件 | 作用 |
|---|---|
| `id.vr` | `SpiffeId` 类型 — 解析、验证、渲染 `spiffe://...` URI |
| `svid.vr` | `X509Svid`、`JwtSvid`、信任束 — 带类型的凭据 + 验证器状态 |
| `workload_api.vr` | SPIRE Workload API 客户端 — 获取 SVID、流式接收轮换更新 |

此外还有一个更高层的 Weft 中间件（[`core.net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe) — 不在此子树中），将这些类型封装在 `SpiffeAuthLayer<P>` 中，并为 JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）与 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）提供 Ring 5 纯 Verum 密码学验证器。

---

## `SpiffeId` — 身份标识 {#spiffeid-the-identity}

### 结构形态 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // 类 DNS 名称，例如 "prod.example.com"
    path: Text,                 // 路径组件，例如 "/ns/team/sa/billing"
};
```

一个 SPIFFE ID URI 形如：

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
           信任域（trust domain）     路径（path）
```

### API {#api}

```verum
implement SpiffeId {
    // 构造
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // 访问器
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // 当且仅当无路径组件时为 true

    // 渲染
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // 查询
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 验证规则（源自 SPIFFE 规范） {#validation-rules-from-the-spiffe-spec}

信任域（Trust domain）：

- 1–255 字节。
- 仅允许小写 `a-z`、`0-9`、`-`、`.`、`_`（大写字母会以 `InvalidCharacters` 被拒绝；仅 `spiffe://` 协议前缀按不区分大小写匹配）。

路径（Path）：

- 以 `/` 开头（对于仅含信任域的 ID 则为空）。
- `validate_path` 允许的字符：`a-z`、`A-Z`、`0-9`、`-`、`.`、`_`、`~`、`/`、`:`、`@`、`%`（不接受 RFC 3986 sub-delims）。
- 总 URI 长度 ≤ 2048 字节。

无效输入会返回带类型的错误（`SpiffeId.parse` 会将错误的协议前缀报告为 `MissingScheme`；`InvalidScheme` 为枚举中的保留变体）：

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

### 快速示例 {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — 凭据 {#svids-credentials}

有两种形式，每种都配有对应的*信任束*（trust bundle）类型。

### `X509Svid` — 基于证书 {#x509svid-certificate-based}

```verum
// svid.vr 复用 X.509 栈的证书和密钥类型，而不是定义自己的 DER 二进制块变体 —
// 统一解析器，统一审计。
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// 绑定在叶证书 URI SAN 中的 SPIFFE ID。
    id: SpiffeId,
    /// 叶证书在前，后接中间证书链。
    cert_chain: List<Certificate>,
    /// 叶证书的私钥（通常为 ECDSA-P256 或 Ed25519）。
    /// 敏感数据 — 释放前请擦除。
    private_key: PrivateKey,
    /// 叶证书的 NotAfter 过期时间。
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
    /// 被授权为该信任域签发对等 SVID 的 CA 证书。
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// 每个信任域对应一项 — 联邦部署持有多个；
    /// 单域部署仅持有一个。
    bundles: List<X509Bundle>,
};
```

使用场景 — **在证书 SAN 中携带 SPIFFE 身份的双向 TLS**。TLS 握手的客户端证书是一个 `X509Svid`；服务端根据其 `X509BundleSet` 验证它。对等方身份 = 已验证证书中的 SPIFFE URI SAN。

#### 用于 SPIFFE 验证的 X.509 证书辅助方法（`core.security.x509`） {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`core.security.x509.certificate` 中的 `X509Certificate`（由 `core.security.x509` 重导出）暴露了两个高层访问器，在 SPIFFE X.509-SVID 验证期间与 `is_ca()` 以及 RFC 5280 §6.1 路径验证配合使用：

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | 当 `extendedKeyUsage` 扩展不存在（宽容模式）或包含 `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose` 时返回 `true`。 |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | 返回所有 `uniformResourceIdentifier`（`GeneralName.Uri`）主体备用名称（RFC 5280 §4.2.1.6）。SPIFFE X.509-SVID 叶证书必须且仅能包含一个编码了合法 `SpiffeId` 的 URI SAN。 |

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

有关完整的信任束验证——将 `allows_client_auth()`、`uri_sans()`、信任域绑定与 RFC 5280 §6.1 `build_paths` / `validate_path` 结合使用——请参阅 [`core.net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe)。

### `JwtSvid` — 基于令牌 {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// 主体 SPIFFE ID（JWT "sub" 声明的副本）。
    id: SpiffeId,
    /// 受众列表 — JWT "aud" 声明。
    audiences: List<Text>,
    /// 紧凑序列化的 JWT（"header.payload.signature"）。
    token: Text,
    /// 解析后的 "exp" 声明。
    expires_at: Instant,
    /// 解析后的 "iat" 声明（若存在）。
    issued_at: Maybe<Instant>,
    /// 其余声明作为不透明 JSON 透传。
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
    /// 受信任签名密钥的 JWKS 格式 JSON（RFC 7517）。
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

使用场景 — **用于服务间认证的 HTTP `Authorization: Bearer ...`**，适用于 mTLS 不便使用的场景（例如代理剥离了客户端证书、浏览器客户端等）。JWT 在其 `sub` 声明中携带 SPIFFE ID。

### 信任束集合与响应 {#bundle-sets}

`X509BundleSet` 和 `JwtBundleSet` 为每个信任域保存一个信任束（`empty()`、`insert(bundle)`、`get(trust_domain)`、`all()`）— 工作负载通常既需要验证来自自身信任域的对等方，也需要验证与其互操作的任何联邦信任域的对等方。Workload API 将批量结果封装在 `X509SvidResponse`（`public svids`、`public bundles`、`new(...)`）、`JwtSvidResponse`（`public svids`、`new(...)`）和 `JwtBundlesResponse`（`public bundles`、`new(...)`）中。

---

## Workload API 客户端 — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API 作为本地代理运行，监听 Unix 域套接字（默认路径为 `unix:///tmp/spire-agent/public/api.sock` 或 `unix:///run/spire/sockets/agent.sock`）。进程连接后即可接收 SVID 与信任束，并自动获得轮换更新。

### 套接字发现 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

解析套接字路径：

1. `SPIFFE_ENDPOINT_SOCKET` 环境变量（会剥离前导 `"unix://"` 前缀；若设为 `""` 或 `"unix://"` 则返回 `NoEndpointConfigured`）。
2. 否则回退到 `DEFAULT_SOCKET`（`"/tmp/spire-agent/public/api.sock"`）。

### 客户端 {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // 外加不透明的内部 HTTP/2-over-UDS 会话状态
};

implement WorkloadApiClient {
    /// 使用环境变量或默认套接字路径建立连接。
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// 连接到显式指定的 UDS 路径（用于测试或非标准部署）。
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// 单次获取 X.509-SVID。对于需要感知轮换的应用，请使用
    /// 会在每次轮换时产生更新的 `x509_svid_stream`。
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// 流式接收 X.509-SVID 更新。在每次轮换和信任束变更时产生条目。
    /// 通过 `token` 响应取消请求。
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// 为指定受众获取签名后的 JWT-SVID。`subject` 为可选项 —
    /// 省略时，代理将为此工作负载选择默认身份。
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// 流式接收 JWT 信任束更新。
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// 使用代理自身的信任束针对给定受众验证 JWT-SVID —
    /// 当你不想自行管理信任束时非常方便。
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` 和 `JwtBundlesStream` 均实现了 [`Stream`](/zh/docs/stdlib/async#stream) 和 [`AsyncIterator`](/zh/docs/stdlib/async#stream) — 你既可以调用 `.poll_next(cx)`，也可以使用 `for await item in stream { ... }`。

### 错误类型 {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET 设为 "" / "unix://" 或 connect_to("")
    | ConnectFailed(UnixError)          // 套接字连接失败
    | HandshakeFailed(Text)             // gRPC 握手 / TLS 错误
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // 返回的 SVID 中包含无效 SPIFFE ID
    | NoIdentityAvailable               // 代理没有为此工作负载分配 SVID
    | Cancelled                          // 取消令牌已触发
    | Closed;                            // 客户端已关闭
```

### 快速示例 — 单次获取 SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() 会自动解析 SPIFFE_ENDPOINT_SOCKET
    // 环境变量，或回退到默认路径。
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### 快速示例 — 自动轮换 {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // 每当 SPIRE 轮换 SVID 时，流都会产生新的 SVID。
    let mut stream = client.x509_svid_stream(&token);

    // 后台任务：每当收到新的 SVID 时重新加载 TLS 配置。
    // 取消 `token` 即可干净地关闭该流。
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

将此轮换流与 `TrustBundleProvider` 实现配对，即可接入 [`core.net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe) 的 `SpiffeAuthLayer`，从而使传入请求能够持续针对刷新后的 JWT 与 X.509 信任束进行验证。

---

## 部署模式 {#deployment-patterns}

### 使用 SPIFFE 的 mTLS（服务间通信） {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        (每 30 分钟           X509Svid
       (bundle)         轮换一次)            (bundle)
                                          
       A 通过 TLS 与 B 通信：
         握手： A 出示其 X509Svid（客户端证书）
                B 使用其信任束进行验证
                A 使用其信任束验证 B 的证书
         授权： A 对照允许列表检查 B 证书 SAN 中的 SPIFFE ID；
                B 执行对等检查
```

### JWT-SVID 承载令牌 {#jwt-svid-bearer-token}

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
           │                                     │ 使用信任束验证签名
           │                                     │ 检查 sub 是否匹配 ACL
           │                                     │ 检查 aud 是否包含 "gw"
           │                                     │ 继续处理
```

---

## 安全考量 {#security-considerations}

### 信任域纪律 {#trust-domain-discipline}

同一个信任域内的工作负载会隐式信任彼此由 SPIRE 签发的 SVID。跨信任域联邦需要交换*信任束* — 信任域管理员发布自己的信任束；对等方导入后即可信任其 SVID。

切勿随意混用信任域。让 `spiffe://staging/` 与 `spiffe://prod/` 共享信任束，等同于授予预发布工作负载生产环境身份。

### SVID 轮换 {#svid-rotation}

不感知信任束轮换的工作负载会在其 SVID 过期时发生故障。务必订阅更新流 — 切勿仅调用一次 `fetch_*` 然后永久缓存。

### 私钥保护 {#private-key-protection}

`X509Svid.private_key` 属于敏感数据。切勿：

- 将其记录到日志中。
- 将其传输到工作负载之外。
- 在未加密的情况下写入磁盘。

SPIRE 通过本地 Unix 域套接字进行传输的设计，正是为了让密钥始终保留在进程内存中，绝不落盘。

释放秘密密钥字节前，请使用 [`core.subtle.zeroize.secure_zero`](/zh/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory) 进行擦除。

### 时钟偏移 {#clock-skew}

SVID 过期时间是绝对时间。时钟严重偏移的工作负载要么会继续使用已过期的证书（攻击者获利），要么会拒绝有效的 SVID（造成自身拒绝服务）。请运行 NTP。如果时钟偏差超过 5 分钟，应拒绝启动。

### 本模块不负责的内容 {#what-this-module-doesn-t-do}

- 它不负责运行 SPIRE。你需要自行部署 SPIRE — 包括 Server（签发 SVID）、Agent（本模块通信的本地套接字）以及 Attestor（Agent 用来验证连接进程身份的机制）。
- 它不负责管理信任束分发。信任束来自 SPIRE Agent（同一个 Workload API），而信任束联邦由服务端层面处理。
- `core.security.spiffe` 提供身份标识、SVID、信任束与 Workload API 客户端类型；针对 HTTP 与 mTLS 工作负载的密码学 SVID 验证位于基于 `core.security.jwt` 与 `core.security.x509` 构建的 [`core.net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe)（`validate_jwt_svid` / `validate_jwt_svid_at` 与 `validate_x509_svid` / `validate_x509_svid_at`）。

---

## 文件布局 {#file-layout}

| 文件 | 作用 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 类型 — 解析与验证 |
| `core/security/spiffe/svid.vr` | `X509Svid`、`JwtSvid`、信任束、响应类型 |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API 客户端 |
| `core/security/spiffe/mod.vr` | 公开重新导出 |

## 相关模块 {#related-modules}

- [`core.net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe) — Weft HTTP 中间件（`SpiffeAuthLayer`）以及 Ring 5 纯 Verum JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）与 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）密码学验证器。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) — 将 `X509Svid` 用作身份证书，将 `X509BundleSet` 用作信任根。
- [`core.security.secrets`](/zh/docs/stdlib/security/secrets) — 如果你除了身份之外还需要密钥（例如数据库密码），请从密钥存储中获取。

## 参考资料 {#references}

- [SPIFFE 规范](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID 规范](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID 规范](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID 规范](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE 项目](https://spiffe.io/docs/latest/spire-about/)
