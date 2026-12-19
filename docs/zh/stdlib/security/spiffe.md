---
sidebar_position: 10
title: "spiffe — 工作负载身份（SPIFFE / SPIRE）"
description: "SPIFFE 工作负载身份 — X.509-SVID、JWT-SVID、信任包以及 SPIRE 工作负载 API 客户端。"
locale: "zh"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/zh/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — 工作负载身份 {#core-security-spiffe-workload-identity}

:::caution{title="当前构建中的 Workload API 客户端尚未实现后端"}

`core.security.spiffe.workload_api` 通过运行时内建函数访问 SPIFFE Workload API，而当前构建并未实现这些内建函数——`connect`、`fetch_jwt_svid`、`fetch_x509_svid` 及其同类方法各自仅包含一次 `@intrinsic("verum.spiffe.…")` 调用，而这些键位于冻结的未实现集合中。调用会在打开任何套接字之前停留在该处，并触发包含该键名的 panic。

建议阅读代码而非运行：该客户端为 `async` 且需要运行时支持，因此这里记录的是各方法体的结构形态，而非实测执行记录。panic 的形式与同类模块家族一致——参见 [`pq`](/zh/docs/stdlib/security/pq)。

**当前可用的部分：** SPIFFE ID 与信任域（trust-domain）类型、其解析与校验规则以及 SVID 结构体均为普通 Verum 代码，其行为与文档描述一致。

一旦实现了任一 `verum.spiffe.*` 内建函数，本提示即不再适用。

:::


## 什么是 SPIFFE，为什么它很重要？ {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone**（SPIFFE）是业界针对一个看似简单却至关重要的问题的标准答案：
“当前这个工作负载的身份是什么？”

在云原生部署中，旧有的模式——基于 IP 地址的防火墙、长生命周期的服务账号、基于人工证书的双向 TLS——在大规模场景下会失效：

- Pod 是短暂易变的；其 IP 地址频繁更替。
- Kubernetes 服务账号仅能授予集群本地作用域。
- 手动管理证书轮换极易出错；证书过期引发的生产事故屡见不鲜（如 Microsoft Azure、Slack、GitHub 等）。
- 多集群、多云机群需要一个统一的身份命名空间。

SPIFFE 通过以下组件解决这一问题：

1. **SPIFFE ID** —— 在跨基础设施环境中统一命名工作负载的 URI：`spiffe://<trust-domain>/<path>`。
2. **SVID** —— 证明该身份的密码学凭据。包含两种形式：X.509-SVID（证书）和 JWT-SVID（持有者令牌）。
3. **Workload API** —— 一个本地 Unix 域套接字代理（通常为 [SPIRE](https://spiffe.io/docs/latest/spire-about/)），负责签发短生命周期 SVID 并自动轮换。
4. **信任包（Trust bundles）** —— 用于验证来自对端工作负载的 SVID 的公钥集合。

### 三重承诺 {#the-three-part-promise}

1. **短生命周期凭据** —— SVID 通常有效期为 1 小时，在第 30 分钟时进行轮换。丢失的密钥会迅速失效。
2. **零环境隐式权限（Zero ambient authority）** —— 希望获取身份的进程必须连接本地 Workload API 套接字，并证明其由内核鉴证的身份（UID、可执行文件路径、K8s Pod 元数据），随后代理才会签发 SVID。
3. **跨平台** —— 身份可在 K8s 集群、虚拟机、裸金属与无服务器环境之间联邦互通。同一套协议；无论工作负载运行在 AWS EKS、GKE、虚拟机还是裸金属机架上，`spiffe://prod/service` 都具有稳定一致的语义。

## Verum 的集成方式 {#verum-s-integration}

`core/security/spiffe/` 下包含三个文件：

| 文件 | 职责 |
|---|---|
| `id.vr` | `SpiffeId` 类型 —— 解析、校验并渲染 `spiffe://...` URI |
| `svid.vr` | `X509Svid`、`JwtSvid` 与信任包 —— 带类型的凭据及验证器状态 |
| `workload_api.vr` | SPIRE Workload API 客户端 —— 获取 SVID 并流式接收轮换更新 |

此外还有一个更高层的 Weft 中间件（[`net/weft/spiffe.vr`](/zh/docs/stdlib/net/weft/overview)——不在此子树中），将这些能力封装为 HTTP 认证层。

---

## `SpiffeId` — 身份标识 {#spiffeid-the-identity}

### 结构形态 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // 类 DNS 格式，例如 "prod.example.com"
    path: Text,                 // 路径部分，例如 "/ns/team/sa/billing"
};
```

一个 SPIFFE ID URI 的格式如下所示：

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
          trust domain              path
```

### API {#api}

```verum
implement SpiffeId {
    // 构造
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // 访问器
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // 仅当无路径部分时为 true

    // 渲染
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // 查询
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 校验规则（遵循 SPIFFE 规范） {#validation-rules-from-the-spiffe-spec}

信任域（Trust domain）：

- 长度 1–255 字节。
- 仅允许 `a-z`、`0-9`、`-`、`.`、`_`。
- 不区分大小写，但规范化为全小写。
- 不能以点号开头或结尾；不能出现连续两个点号。

路径（Path）：

- 必须以 `/` 开头（对于仅含信任域的 ID 则为空）。
- 每个分段须符合 URL 安全字符：`a-z`、`A-Z`、`0-9`、`-`、`.`、`_`、`~`、子分隔符（sub-delims）、`:`、`@`、`%`。
- 总长度 ≤ 2048 字节。

无效输入将返回带类型的错误：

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

## SVID —— 凭据 {#svids-credentials}

包含两种形式，每种均配有对应的*信任包（trust bundle）*类型。

### `X509Svid` — 基于证书 {#x509svid-certificate-based}

```verum
// svid.vr 复用 TLS 协议栈的证书和私钥类型，而不另行定义 DER 二进制变体——
// 单一解析器，单一审计面。
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// 绑定在叶子证书 URI SAN 中的 SPIFFE ID。
    id: SpiffeId,
    /// 叶子证书在前，随后是中间证书链。
    cert_chain: List<Certificate>,
    /// 叶子证书对应的私钥（通常为 ECDSA-P256 或 Ed25519）。
    /// 敏感数据 —— 析构时应擦除。
    private_key: PrivateKey,
    /// 叶子证书的 NotAfter 过期时间。
    expires_at: Instant,
};

implement X509Svid {
    pub fn new(id: SpiffeId, cert_chain: List<Certificate>,
               private_key: PrivateKey, expires_at: Instant) -> X509Svid;
    pub fn id(&self) -> &SpiffeId;
    pub fn cert_chain(&self) -> &List<Certificate>;
    pub fn private_key(&self) -> &PrivateKey;
    pub fn expires_at(&self) -> Instant;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type X509Bundle is {
    trust_domain: Text,
    /// 有权为该信任域签发对端 SVID 的 CA 证书列表。
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// 每个信任域对应一项——联邦部署中会包含多项；
    /// 单域部署中恰好包含一项。
    bundles: List<X509Bundle>,
};
```

使用场景 —— **将 SPIFFE 身份置于证书 SAN 中的双向 TLS（mTLS）**。
TLS 握手时的客户端证书即为一个 `X509Svid`；服务端使用其 `X509BundleSet` 对其进行验证。对端身份即为已验证证书中的 SPIFFE URI SAN。

### `JwtSvid` — 基于令牌 {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// 主体 SPIFFE ID（JWT "sub" 声明的副本）。
    id: SpiffeId,
    /// 受众列表 —— JWT "aud" 声明。
    audiences: List<Text>,
    /// 紧凑序列化的 JWT（"header.payload.signature"）。
    token: Text,
    /// 解析后的 "exp" 声明。
    expires_at: Instant,
    /// 若存在，则为解析后的 "iat" 声明。
    issued_at: Maybe<Instant>,
    /// 其余声明，以不透明 JSON 透传保留。
    extra_claims: Text,
};

implement JwtSvid {
    pub fn id(&self) -> &SpiffeId;
    pub fn token(&self) -> &Text;
    pub fn audiences(&self) -> &List<Text>;
    pub fn expires_at(&self) -> Instant;
    pub fn issued_at(&self) -> &Maybe<Instant>;
    pub fn is_expired(&self, now: Instant) -> Bool;
}

public type JwtBundle is {
    trust_domain: Text,
    /// JWKS 格式的受信任签名公钥 JSON（RFC 7517）。
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

使用场景 —— **在不便使用 mTLS 时（例如代理会剥离客户端证书、或浏览器客户端等场景），通过 HTTP `Authorization: Bearer ...` 实现服务间认证**。JWT 在其 `sub` 声明中携带 SPIFFE ID。

### 信任包集合 {#bundle-sets}

`X509BundleSet` 与 `JwtBundleSet` 为每个信任域保存一个信任包——工作负载通常需要验证来自自身信任域以及任何与之互通的联邦信任域的对端身份。

---

## Workload API 客户端 — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API 作为本地代理运行，监听 Unix 域套接字（默认为 `unix:/tmp/spire-agent/public/api.sock` 或 `unix:/run/spire/sockets/agent.sock`）。进程连接后即可获取 SVID 与信任包，并自动接收轮换更新。

### 套接字发现 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

按 SPIFFE 规范解析套接字路径：

1. `SPIFFE_ENDPOINT_SOCKET` 环境变量（最高优先级）。
2. 默认操作系统路径（`/tmp/spire-agent/public/api.sock`）。
3. 若两者均不存在则返回错误。

### 客户端 {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// 使用环境变量或默认套接字路径进行连接。
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// 连接到显式指定的 UDS 路径（用于测试或非标准部署）。
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// 一次性获取 X.509-SVID。对于需要感知轮换的应用，请使用
    /// 每次轮换时产出更新的 `x509_svid_stream`。
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// 流式接收 X.509-SVID 更新。每次轮换或信任包变更时均会产出项。
    /// 遵循 `token` 进行取消控制。
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// 为指定受众获取带签名的 JWT-SVID。`subject` 为可选项——
    /// 省略时，代理将选择此工作负载的默认身份。
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// 流式接收 JWT 信任包更新。
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// 使用代理自身的信任包针对给定受众校验 JWT-SVID——
    /// 当你不想自行管理信任包时非常便捷。
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` 与 `JwtBundlesStream` 均实现了 [`Stream`](/zh/docs/stdlib/async#stream) 和 [`AsyncIterator`](/zh/docs/stdlib/async#stream)——既可以调用 `.poll_next(cx)`，也可以使用 `for await item in stream { ... }`。

### 错误类型 {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET 未设置/为空且无默认路径
    | ConnectFailed(UnixError)          // 套接字连接失败
    | HandshakeFailed(Text)             // gRPC 握手或 TLS 错误
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // 返回的 SVID 中包含无效的 SPIFFE ID
    | NoIdentityAvailable               // 代理没有该工作负载对应的 SVID
    | Cancelled                          // 取消令牌已触发
    | Closed;                            // 客户端已关闭
```

### 快速示例 —— 单次获取 SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() 会自动解析 SPIFFE_ENDPOINT_SOCKET 环境变量或回退到默认路径。
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### 快速示例 —— 自动轮换 {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // 每次 SPIRE 轮换时，该流都会产出新的 SVID。
    let mut stream = client.x509_svid_stream(&token);

    // 后台任务在每次收到新 SVID 时重新加载 TLS 配置。
    // 取消 `token` 即可干净地关闭该流。
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // 应用程序继续运行...
}
```

这正是 [`net/weft/spiffe.vr`](/zh/docs/stdlib/net/weft/overview) 中 `SpiffeAuthLayer` 与 `SpiffeClientTransport` 背后的模式——它们在后台管理 SVID 流，并将刷新后的凭据交给 TLS 协议栈。

---

## 部署模式 {#deployment-patterns}

### 基于 SPIFFE 的 mTLS（服务间通信） {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │  (服务 A) │   │   agent    │   │  (服务 B) │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid         (每 30 分钟          X509Svid
       (bundle)          轮换一次)           (bundle)

       A 通过 TLS 与 B 通信：
         握手阶段：A 出示其 X509Svid（客户端证书）
                   B 使用其信任包进行验证
                   A 使用其信任包验证 B 的证书
         授权阶段：A 检查 B 证书 SAN 中的 SPIFFE ID 是否在允许列表中；
                   B 执行对等检查
```

### JWT-SVID 持有者令牌 {#jwt-svid-bearer-token}

```
     ┌───────────┐      ┌────────────┐    ┌──────────┐
     │ Service A │      │   SPIRE    │    │  API GW  │
     └─────┬─────┘      └─────┬──────┘    └────┬─────┘
           │ fetch_jwt_svid    │                │
           │  (audience=gw)    ▼                │
           │◀──── jwt ────┐                     │
           │              ▼                     │
           │       jwt:{sub:"spiffe://prod/A",  │
           │            aud:["gw"],             │
           │            exp:Instant+1h}         │
           │                                    │
           │ GET /api  Authorization: Bearer <jwt>
           │───────────────────────────────────▶│
           │                                    │ 使用信任包验证签名
           │                                    │ 检查 sub 是否匹配 ACL
           │                                    │ 检查 aud 是否包含 "gw"
           │                                    │ 放行请求
```

---

## 安全性考量 {#security-considerations}

### 信任域纪律 {#trust-domain-discipline}

同一个信任域内的工作负载隐式信任彼此由 SPIRE 签发的 SVID。跨信任域联邦需要交换*信任包（bundles）*——由信任域管理员发布其信任包，对端导入后即可信任其 SVID。

切勿随意混用信任域。若让 `spiffe://staging/` 与 `spiffe://prod/` 共享同一个信任包，等同于将生产环境的身份权限授予预发布工作负载。

### SVID 轮换 {#svid-rotation}

未订阅信任包轮换的工作负载将在 SVID 过期时发生服务中断。请始终订阅流——切勿只调用一次 `fetch_*` 然后永久缓存。

### 私钥保护 {#private-key-protection}

`X509Svid.private_key` 属于敏感数据。切勿：

- 将其写入日志。
- 将其传输到工作负载外部。
- 未经加密即写入磁盘。

SPIRE 通过本地 Unix 域套接字投递凭据，旨在将私钥保留在进程内存中，绝不落盘。

析构时可使用 [`zeroise`](/zh/docs/stdlib/subtle) 擦除内存（计划中的 P1 任务）。

### 时钟偏移 {#clock-skew}

SVID 过期时间采用绝对时间。时钟严重偏移的工作负载要么会继续使用已过期的证书（攻击者获利），要么会拒绝合法的 SVID（导致自身拒绝服务）。请运行 NTP 校时，并在时钟偏差超过 5 分钟时拒绝启动。

### 本模块不涵盖的职责 {#what-this-module-doesn-t-do}

- 它不负责运行 SPIRE。你需要自行部署 SPIRE——包括服务器（签发 SVID）、代理（本模块交互的本地套接字）以及鉴证器（attestors，代理借以验证连接进程的机制）。
- 它不管理信任包的分发。信任包来自 SPIRE 代理（同一个 Workload API），信任包联邦则在服务器层面处理。
- 它不能替代高层代码中的标准 TLS 证书校验——请将其作为 `TlsConfig` 的凭据材料来源，而非独立验证器。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 类型 —— 解析 + 校验 |
| `core/security/spiffe/svid.vr` | `X509Svid`、`JwtSvid`、信任包、响应类型 |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API 客户端 |
| `core/security/spiffe/mod.vr` | 公共重导出 |

## 相关模块 {#related-modules}

- [`net.weft.spiffe`](/zh/docs/stdlib/net/weft/spiffe) —— 封装这些类型以实现逐请求 SPIFFE 认证的 HTTP 中间件。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) —— 将 `X509Svid` 用作身份证书，将 `X509BundleSet` 用作信任根。
- [`core.security.secrets`](/zh/docs/stdlib/security/secrets) —— 如果除身份外还需要机密信息（例如数据库密码），请从密钥存储中获取。

## 参考文献 {#references}

- [SPIFFE 规范](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID 规范](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID 规范](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID 规范](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE 项目](https://spiffe.io/docs/latest/spire-about/)