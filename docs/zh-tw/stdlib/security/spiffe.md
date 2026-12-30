---
sidebar_position: 10
title: "spiffe — 工作負載身分（SPIFFE / SPIRE）"
description: "SPIFFE 工作負載身分 — X.509-SVID、JWT-SVID、信任套件（trust bundles）與 SPIRE 工作負載 API 用戶端。"
status: partial
status_detail: "spiffe.id 與 spiffe.svid 位於 Ring 5（領域層）並已在直譯器下通過（core-tests/security/spiffe/{id, svid}）；spiffe.workload_api 位於 Ring 5.5（整合用戶端），在 core-tests/security/spiffe/workload_api 中具備通訊端常數與 WorkloadApiError 涵蓋，而即時 SPIRE 代理程式 UDS RPC 則需要運作中的代理程式通訊端。"
locale: "zh-tw"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/zh-tw/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — 工作負載身分 {#core-security-spiffe-workload-identity}

**Ring 5（`id`、`svid`）/ Ring 5.5（`workload_api`）— SPIFFE URI、X.509/JWT SVID 與純 Verum 實作的 SPIRE Workload API 用戶端**

:::note{title="傳輸實作與測試涵蓋範圍"}

`core.security.spiffe.workload_api` 直接以純 Verum 實作 SPIFFE Workload API，
作為在 Unix 網域通訊端（Unix-domain socket）上透過 HTTP/2 執行的 gRPC
（`core.net.unix`、`core.net.http2`、`core.protobuf.wire` 與 `core.security.x509`）。

SPIFFE ID 剖析、驗證、SVID／信任套件型別，以及 Workload API 通訊端常數與錯誤分類已在
`core-tests/security/spiffe/{id, svid, workload_api}` 中進行測試（已在直譯器下通過）。
端對端 Workload API 呼叫需要執行中的 SPIRE 代理程式通訊端與非同步執行期環境，
需要另行進行整合驗證。

:::


## 快速入門 {#quick-start}

無須執行中的 SPIRE 代理程式，即可剖析並驗證 SPIFFE 工作負載 URI：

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

## 什麼是 SPIFFE，為何它很重要？ {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone**（SPIFFE）
是業界針對一個看似簡單卻至關重要的問題所提出的標準解答：
「這個工作負載（workload）究竟是什麼身分？」

在雲端原生部署中，舊有模型——IP 位址防火牆、長效服務帳號、手動維護憑證的雙向 TLS——
在規模擴大後便會失效：

- Pod 是短暫存在的；其 IP 位址會頻繁更替。
- Kubernetes 服務帳號只能授予叢集本地端的作用域。
- 手動管理的憑證輪替極易出錯；憑證過期導致的停機事故屢見不鮮（Microsoft Azure、Slack、GitHub 等）。
- 多叢集、多雲端機群需要統一的身分命名空間。

SPIFFE 透過以下四個核心機制解決這個問題：

1. **SPIFFE ID** — 在基礎架構間統一命名工作負載的 URI：`spiffe://<trust-domain>/<path>`。
2. **SVID** — 證明該 ID 的密碼學憑據。共有兩種形式：X.509-SVID（憑證）與 JWT-SVID（持有人權杖）。
3. **Workload API** — 本機 Unix 網域通訊端代理程式
   （通常為 [SPIRE](https://spiffe.io/docs/latest/spire-about/)），
   負責核發短效期 SVID 並自動執行輪替。
4. **信任套件（Trust bundles）** — 用於驗證來自同儕工作負載的 SVID 之公開金鑰集合。

### 三重承諾 {#the-three-part-promise}

1. **短效期憑據** — SVID 的有效期限通常僅為 1 小時，並在 30 分鐘時進行輪替。遺失的金鑰會迅速失效。
2. **零環境預設權限（Zero ambient authority）** — 想要取得身分的程序必須連線至本機 Workload API 通訊端，
   證明其經核心驗證的身分（UID、執行檔路徑、Kubernetes Pod 中繼資料），代理程式接著才會核發 SVID。
3. **跨平台互通** — 身分可跨 Kubernetes 叢集、虛擬機、裸機與無伺服器環境進行聯邦（federate）。
   單一協定即可通吃；無論工作負載執行於 AWS EKS、GKE、虛擬機還是裸機機櫃，
   `spiffe://prod/service` 都具有穩定一致的語意。

## Verum 的整合 {#verum-s-integration}

位於 `core/security/spiffe/` 的三個檔案：

| 檔案 | 角色 |
|---|---|
| `id.vr` | `SpiffeId` 型別 — 剖析、驗證與輸出 `spiffe://...` URI |
| `svid.vr` | `X509Svid`、`JwtSvid`、信任套件 — 型別化憑據與驗證器狀態 |
| `workload_api.vr` | SPIRE Workload API 用戶端 — 取得 SVID、串流接收輪替更新 |

此外還有更高層級的 Weft 中介軟體
（[`core.net.weft.spiffe`](/zh-tw/docs/stdlib/net/weft/spiffe)——不在此子目錄樹中），
將上述型別包裝至 `SpiffeAuthLayer<P>`，並為 JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）與 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）提供 Ring-5 純 Verum 密碼學驗證器。

---

## `SpiffeId` — 身分識別 {#spiffeid-the-identity}

### 形狀 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // 類似 DNS，例如 "prod.example.com"
    path: Text,                 // 路徑元件，例如 "/ns/team/sa/billing"
};
```

SPIFFE ID URI 的結構如下：

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
           信任網域                  路徑
```

### API {#api}

```verum
implement SpiffeId {
    // 建構
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // 存取子
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // 僅當無路徑元件時為 true

    // 輸出呈現
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // 查詢
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 驗證規則（源自 SPIFFE 規格） {#validation-rules-from-the-spiffe-spec}

信任網域（Trust domain）：

- 長度為 1–255 位元組。
- 僅允許小寫 `a-z`、`0-9`、`-`、`.`、`_`（大寫字母會以 `InvalidCharacters` 拒絕；僅 `spiffe://` 配置前綴採不區分大小寫比對）。

路徑（Path）：

- 以 `/` 開頭（若為僅含信任網域的 ID 則為空字串）。
- `validate_path` 允許的字元：`a-z`、`A-Z`、`0-9`、`-`、`.`、`_`、`~`、`/`、`:`、`@`、`%`（不接受 RFC 3986 的 sub-delims）。
- URI 總長度 ≤ 2048 位元組。

無效輸入會傳回具型別的錯誤（`SpiffeId.parse` 會將錯誤的 scheme 回報為 `MissingScheme`；`InvalidScheme` 為列舉中保留之變體）：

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

### 快速範例 {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — 憑證 {#svids-credentials}

共有兩種形式，各自搭配相應的*信任套件（trust bundle）*型別。

### `X509Svid` — 基於憑證 {#x509svid-certificate-based}

```verum
// svid.vr 重用 X.509 堆疊的憑證與金鑰型別，而非自行定義 DER 位元組變體
// ——單一剖析器、單一稽核邊界。
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// 繫結於葉節點憑證 URI SAN 中的 SPIFFE ID。
    id: SpiffeId,
    /// 葉節點憑證居首，其後接著中繼憑證鏈。
    cert_chain: List<Certificate>,
    /// 葉節點憑證的私密金鑰（通常為 ECDSA-P256 或 Ed25519）。
    /// 機敏資料 — 釋放前請務必清除。
    private_key: PrivateKey,
    /// 葉節點憑證的 NotAfter 到期時間。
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
    /// 授權簽署此信任網域同儕 SVID 的 CA 憑證。
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// 每個信任網域對應一筆項目 — 聯邦式部署會持有多筆；
    /// 單一網域部署則僅持有一筆。
    bundles: List<X509Bundle>,
};
```

使用情境 — **將 SPIFFE 身分嵌入憑證 SAN 的雙向 TLS（mTLS）**。
TLS 交握中的用戶端憑證即為一個 `X509Svid`；伺服器會依據其 `X509BundleSet` 進行驗證。
對等端身分即為已驗證憑證中的 SPIFFE URI SAN。

#### 用於 SPIFFE 驗證的 X.509 憑證輔助函式（`core.security.x509`） {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`core.security.x509.certificate`（由 `core.security.x509` 重新匯出）中的 `X509Certificate` 公開了兩個高階存取子，在 SPIFFE X.509-SVID 驗證期間與 `is_ca()` 及 RFC 5280 §6.1 路徑驗證搭配使用：

| 方法 | 簽章 | 語意 |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | 當缺乏 `extendedKeyUsage` 擴充欄位（寬鬆模式）或包含 `ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose` 時回傳 `true`。 |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | 回傳所有 `uniformResourceIdentifier`（`GeneralName.Uri`）主體別名（Subject Alternative Names，RFC 5280 §4.2.1.6）。SPIFFE X.509-SVID 葉節點憑證必須剛好攜帶一個編碼有效 `SpiffeId` 的 URI SAN。 |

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

關於結合 `allows_client_auth()`、`uri_sans()`、信任網域繫結與 RFC 5280 §6.1 `build_paths` / `validate_path` 的完整信任套件驗證，請參閱 [`core.net.weft.spiffe`](/zh-tw/docs/stdlib/net/weft/spiffe)。

### `JwtSvid` — 基於權杖 {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// 主體 SPIFFE ID（JWT "sub" 宣告的複本）。
    id: SpiffeId,
    /// 受眾清單 — JWT "aud" 宣告。
    audiences: List<Text>,
    /// 緊湊序列化 JWT ("header.payload.signature")。
    token: Text,
    /// 已剖析的 "exp" 宣告。
    expires_at: Instant,
    /// 已剖析的 "iat" 宣告（若有）。
    issued_at: Maybe<Instant>,
    /// 其餘宣告以不透明 JSON 直接透傳。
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
    /// 受信任簽章金鑰的 JWKS 格式 JSON（RFC 7517）。
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

使用情境 — 在 mTLS 不便使用的場景（例如代理伺服器剝除了用戶端憑證、瀏覽器用戶端等），
用於**服務對服務驗證的 HTTP `Authorization: Bearer ...`**。該 JWT 會在 `sub` 宣告中攜帶 SPIFFE ID。

### 套件集與回應型別 {#bundle-sets}

`X509BundleSet` 與 `JwtBundleSet` 針對每個信任網域保存一個套件
（`empty()`、`insert(bundle)`、`get(trust_domain)`、`all()`）——工作負載通常需要驗證來自自身信任網域
**以及**任何與之互通的聯邦網域的同儕。Workload API 會將批次結果包裝於
`X509SvidResponse`（`public svids`、`public bundles`、`new(...)`）、
`JwtSvidResponse`（`public svids`、`new(...)`）與 `JwtBundlesResponse`
（`public bundles`、`new(...)`）之中。

---

## 工作負載 API 用戶端 — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API 作為本機代理程式執行，並監聽 Unix 網域通訊端
（預設為 `unix:///tmp/spire-agent/public/api.sock` 或 `unix:///run/spire/sockets/agent.sock`）。
程序連線後即可取得 SVID 與信任套件，並自動進行輪替。

### Socket 探索 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

解析通訊端路徑：

1. `SPIFFE_ENDPOINT_SOCKET` 環境變數（會剝除開頭的 `"unix://"` 前綴；若設為 `""` 或 `"unix://"` 則傳回 `NoEndpointConfigured`）。
2. 否則退回至 `DEFAULT_SOCKET`（`"/tmp/spire-agent/public/api.sock"`）。

### 用戶端 {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // 加上不透明的內部 HTTP/2-over-UDS 工作階段狀態
};

implement WorkloadApiClient {
    /// 使用環境變數或預設通訊端路徑進行連線。
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// 連線至明確指定的 UDS 路徑（用於測試或非標準部署）。
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// 單次取得 X.509-SVID。若應用程式需感知輪替，請使用會在每次輪替時產生更新的
    /// `x509_svid_stream`。
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// 串流取得 X.509-SVID 更新。每次輪替與信任套件變更時皆會產出結果。
    /// 遵循 `token` 以進行取消控制。
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// 為指定的受眾清單取得經簽章的 JWT-SVID。`subject` 為選填——省略時，
    /// 代理程式會選擇此工作負載的預設身分。
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// 串流取得 JWT 信任套件更新。
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// 使用代理程式自身的信任套件驗證針對指定受眾的 JWT-SVID——
    /// 當你不想自行管理套件時十分方便。
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` 與 `JwtBundlesStream` 兩者皆實作了
[`Stream`](/zh-tw/docs/stdlib/async#stream) 與
[`AsyncIterator`](/zh-tw/docs/stdlib/async#stream)——可使用
`.poll_next(cx)` 或 `for await item in stream { ... }`。

### 錯誤 {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET 設為 "" / "unix://" 或 connect_to("")
    | ConnectFailed(UnixError)          // 通訊端連線失敗
    | HandshakeFailed(Text)             // gRPC 交握 / TLS 錯誤
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // 回傳的 SVID 中包含錯誤的 SPIFFE ID
    | NoIdentityAvailable               // 代理程式沒有對應此工作負載的 SVID
    | Cancelled                          // 已觸發取消權杖
    | Closed;                            // 用戶端已關閉
```

### 快速範例 — 單次取得 SVID {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() 會自動解析 SPIFFE_ENDPOINT_SOCKET 環境變數，或退回至預設路徑。
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### 快速範例 — 自動輪替 {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // 每當 SPIRE 輪替 SVID 時，串流便會產出新的 SVID。
    let mut stream = client.x509_svid_stream(&token);

    // 背景任務會在收到新 SVID 時重新載入 TLS 設定。
    // 取消 `token` 即可乾淨地關閉該串流。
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

請將此輪替串流與 [`core.net.weft.spiffe`](/zh-tw/docs/stdlib/net/weft/spiffe) 之 `SpiffeAuthLayer` 的 `TrustBundleProvider` 實作配對使用，以便依據持續重新整理的 JWT 與 X.509 信任套件驗證傳入的請求。

---

## 部署模式 {#deployment-patterns}

### 搭配 SPIFFE 的 mTLS（服務對服務） {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │   agent    │   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid        （每 30 分鐘          X509Svid
       (bundle)         輪替一次）           (bundle)
                                          
       A 與 B 建立 TLS 連線：
         交握階段：  A 出示其 X509Svid（用戶端憑證）
                     B 使用其套件驗證
                     A 使用其套件驗證 B 的憑證
         授權階段：  A 檢查 B 憑證 SAN 中的 SPIFFE ID
                     是否位於允許清單內；B 亦同
```

### JWT-SVID 持有人權杖（Bearer Token） {#jwt-svid-bearer-token}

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
           │                                     │ 使用套件驗證簽章
           │                                     │ 檢查 sub 是否符合 ACL
           │                                     │ 檢查 aud 是否包含 "gw"
           │                                     │ 繼續處理
```

---

## 安全性考量 {#security-considerations}

### 信任網域紀律 {#trust-domain-discipline}

同一信任網域內的工作負載會隱含地信任彼此由 SPIRE 核發的 SVID。
跨信任網域進行聯邦則需要交換*套件（bundles）*——信任網域管理員發布其套件；
同儕匯入該套件以信任其 SVID。

切勿隨意混用信任網域。讓 `spiffe://staging/` 與 `spiffe://prod/` 共用同一個套件，
等同於將正式環境的身分授予測試環境的工作負載。

### SVID 輪替 {#svid-rotation}

未接收套件輪替的工作負載，將在其 SVID 到期時發生服務中斷。
請務必訂閱串流——切勿只呼叫一次 `fetch_*` 便永久快取。

### 私密金鑰保護 {#private-key-protection}

`X509Svid.private_key` 屬於機敏資料。絕對不可：

- 將其記錄至日誌。
- 將其傳輸至工作負載之外。
- 未經加密即寫入磁碟。

SPIRE 透過本機 Unix 網域通訊端傳遞的設計，旨在使金鑰僅存於程序記憶體中，絕不落地至磁碟。

在釋放秘密金鑰位元組之前，請使用
[`core.subtle.zeroize.secure_zero`](/zh-tw/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory)
將其抹除。

### 時鐘偏移（Clock skew） {#clock-skew}

SVID 的到期時間採用絕對時間。若工作負載的時鐘嚴重偏移，不是會過度使用已過期的憑證（讓攻擊者得逞），
就是會拒絕有效的 SVID（造成自身阻斷服務）。請務必執行 NTP，並在時鐘誤差超過 5 分鐘時拒絕啟動。

### 此模組未涵蓋的範圍 {#what-this-module-doesn-t-do}

- 它不負責執行 SPIRE。你仍需自行部署 SPIRE——包含伺服器（核發 SVID）、
  代理程式（此模組通訊的本機通訊端），以及證明器（attestor，代理程式據以驗證連線程序的機制）。
- 它不負責管理信任套件的派送。套件直接來自 SPIRE 代理程式（同一個 Workload API），
  而套件聯邦則在伺服器層級處理。
- `core.security.spiffe` 提供身分、SVID、信任套件與 Workload API 用戶端型別；針對 HTTP 與 mTLS 工作負載的密碼學 SVID 驗證則位於建構於 `core.security.jwt` 與 `core.security.x509` 之上的 [`core.net.weft.spiffe`](/zh-tw/docs/stdlib/net/weft/spiffe)（`validate_jwt_svid` / `validate_jwt_svid_at` 與 `validate_x509_svid` / `validate_x509_svid_at`）。

---

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 型別 — 剖析與驗證 |
| `core/security/spiffe/svid.vr` | `X509Svid`、`JwtSvid`、套件、回應 |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API 用戶端 |
| `core/security/spiffe/mod.vr` | 公開重新匯出 |

## 相關模組 {#related-modules}

- [`core.net.weft.spiffe`](/zh-tw/docs/stdlib/net/weft/spiffe) — Weft HTTP 中介軟體（`SpiffeAuthLayer`）以及 Ring-5 純 Verum JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）與 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）密碼學驗證器。
- [`core.net.tls`](/zh-tw/docs/stdlib/net/tls/) — 消耗 `X509Svid` 作為身分憑證，並以 `X509BundleSet` 作為信任根憑證。
- [`core.security.secrets`](/zh-tw/docs/stdlib/security/secrets) — 若除了身分之外還需要秘密資料（例如資料庫密碼），請從秘密儲存庫取得。

## 參考資料 {#references}

- [SPIFFE specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE project](https://spiffe.io/docs/latest/spire-about/)
