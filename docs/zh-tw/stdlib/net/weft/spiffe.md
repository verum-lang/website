---
sidebar_position: 11
title: "SPIFFE 工作負載身分"
description: "設定 Weft 的 TrustBundleProvider、SpiffeAuthLayer、純 Verum 的 JWT-SVID 與 X.509-SVID 驗證器、HTTP 憑證拒絕回應，以及檢視 Principal 比對語意。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal、AuthRejection 與純 Verum JWT-SVID 及 X.509-SVID 密碼學驗證器（validate_jwt_svid、validate_jwt_svid_at、validate_x509_svid、validate_x509_svid_at）皆已實作於 core.net.weft.spiffe；INVENTORY.md 中尚無專用的一致性列。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/zh-tw/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` 透過 `SpiffeAuthLayer<P>` 與 `TrustBundleProvider` 將 SPIFFE 工作負載身分整合至 Weft 中介層管線中，背後由 Ring-5 純 Verum 密碼學驗證器支援 JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）與 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）憑證。所有公開項目皆由 `core.net.weft` 傘狀模組重新匯出。

## 快速入門 {#quick-start}

剖析 SPIFFE 工作負載識別碼，並檢視 `AuthMode` 與 `AuthRejection` 變體：

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## 核心型別 {#core-types}

```verum
// 實作 `Copy` 與 `Clone`。
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` 與 `SpiffeAuthLayer.mtls(provider)` 要求 `P: TrustBundleProvider + Send + Sync + 'static`，會取得單一提供者的所有權並置於 `Shared<P>` 內，同時將處理器包裝為 `SpiffeAuthHandler<P, H>`。透過 `ServiceBuilder.layer(&auth)` 包裝處理器會共用同一個提供者控制代碼，使信任組合得以就地重新整理。
- `JwtBundle` 與 `X509Bundle` 來自 `core.security.spiffe.svid`。

## 密碼學 SVID 驗證器 {#cryptographic-svid-validators}

兩種中介層模式皆委派給純 Verum Ring-5 驗證器，這些驗證器亦可直接在應用程式碼或決定性單元測試中呼叫：

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` 與 `validate_x509_svid` 會根據目前牆上時鐘的紀元時間（`core.time.system_time.epoch_seconds()`）評估過期時間。對應的 `*_at` 函式則接受明確的 Unix 時間戳記（`now_unix: Int`），以進行不依賴時鐘的決定性驗證。

### JWT-SVID 驗證（`validate_jwt_svid` / `validate_jwt_svid_at`） {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **標頭與演算法強制檢查**：透過 `core.security.jwt.decode_header_only` 解碼 JWS 受保護標頭，拒絕 `alg=none`（`JwtError.AlgNone`）、對稱式 HMAC 與所有非 EdDSA 演算法，僅接受 `JwtAlgorithm.EdDSA`。
2. **RFC 7517 Ed25519 JWKS 剖析**：使用嚴格 JSON 解碼（`core.encoding.json.decode_bytes_strict`，上限為 1 MiB）剖析 `bundle.jwks()` 並擷取公開的 `"kty": "OKP"` / `"crv": "Ed25519"` 金鑰（遵循選用的 `"alg": "EdDSA"` 與 `"use": "sig"`、驗證規範的 43 字元無填充 base64url 32 位元組 `"x"` 公鑰資料，並拒絕重複的 `"kid"` 項目或任何包含私鑰欄位 `"d"` 的 JWK）。金鑰選擇會比對標頭的 `kid`，或退回使用單一金鑰組合中的唯一金鑰；格式錯誤的組合、未知的 `kid` 或具歧義的多金鑰查詢會回傳 `AuthRejection.UntrustedSource`。
3. **EdDSA 簽章與時間驗證**：透過 `core.security.jwt.verify_compact` 搭配 `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)`（針對 `exp` 與 `nbf` 提供 60 秒時鐘偏移寬限）對精簡 JWS 進行密碼學驗證。
4. **必要 SPIFFE 聲明與信任網域繫結**：要求必須有數值型的 `exp` 聲明（以 `AuthRejection.Expired` 拒絕已過期的權杖）以及可透過 `SpiffeId.parse` 剖析的字串型 `sub` 聲明。驗證 `spiffe_id.is_member_of(bundle.trust_domain())`，若信任網域不符則回傳 `AuthRejection.UntrustedSource`。
5. **Principal 建構**：將字串、整數與布林型的頂層 JWT 聲明複製到 `Principal.claims`（`Map<Text, Text>`，最先出現的鍵優先），並根據距離 `exp` 的剩餘生命週期設定 `Principal.expires_at`。

### X.509-SVID 驗證（`validate_x509_svid` / `validate_x509_svid_at`） {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM 憑證鏈與 DER 解碼**：透過 `Certificate.from_pem_chain(cert_pem)` 從 PEM 解碼葉憑證與選用的中繼憑證，並使用 `core.security.x509.certificate.parse_certificate` 剖析每張憑證。
2. **SPIFFE 葉憑證檢查**：拒絕任何帶有 `BasicConstraints cA=TRUE`（`leaf.is_ca()`）的葉憑證、要求 `leaf.allows_client_auth()`（未設定 EKU 或允許 `clientAuth` / `anyExtendedKeyUsage`），並要求 `leaf.uri_sans()` 必須包含**恰好一個**可剖析為隸屬 `bundle.trust_domain()` 之 `SpiffeId` 的 URI SAN（信任網域不符時回傳 `AuthRejection.UntrustedSource`）。
3. **RFC 5280 §6.1 路徑建置與驗證**：將 `bundle.cas()` 載入 `core.security.x509.trust_store.TrustStore`、使用 `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` 建置候選憑證鏈，並執行 `core.security.x509.path_validation.validate_path`（`input_default(chain, now_unix)`）以驗證簽章、有效期間、簽發者／主體 DN 串接、CA／keyCertSign／pathLen 限制、名稱限制與關鍵擴充功能。若沒有候選路徑通過驗證，任何 `PathError.Expired` 會對應至 `AuthRejection.Expired`，而其他驗證錯誤則對應至 `AuthRejection.InvalidCredential`。
4. **Principal 建構**：從 `leaf.validity_unix_bounds()`（`notAfter`）推導出 `expires_at`，並以 `"spiffe.trust_domain"` 與 `"spiffe.path"` 填入 `Principal.claims`。

## 請求處理與 HTTP 拒絕回應映射 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：讀取 `authorization` 標頭、要求 `Bearer ` 前綴，並對 `provider.jwt_bundle()` 呼叫 `validate_jwt_svid`。
- **`AuthMode.Mtls`**：從 `x-weft-client-cert` 讀取 PEM 憑證鏈，並對 `provider.x509_bundle()` 呼叫 `validate_x509_svid`（除非已由受信任的 TLS 終結器剝除並專屬填入，否則請將此標頭視為未驗證輸入）。
- 驗證成功時，`SpiffeAuthHandler` 會在呼叫內層處理器之前，以 `principal.spiffe_id().to_uri()` 標記 `x-weft-spiffe-id`。
- 拒絕時，`SpiffeAuthHandler<P, H>` 會回傳一個完整的 HTTP `Response`（維持 `Handler.Error = H.Error`）：

| 請求條件 | `AuthRejection` 變體 | HTTP 狀態 | 回應主體 |
| --- | --- | :---: | --- |
| 缺少必要標頭 | `MissingCredential` | `401` | `missing credential` |
| JWT 標頭缺少 `Bearer ` 前綴、使用 `alg=none` 或不支援的演算法、EdDSA 驗證失敗，或缺少／格式錯誤的 `exp`／`sub` | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER 格式錯誤、葉憑證含有 `cA=TRUE`、EKU 不允許 `clientAuth`、URI SAN 數量不為 1 或無效 SPIFFE ID，或 RFC 5280 §6.1 路徑驗證失敗 | `InvalidCredential` | `401` | `invalid credential` |
| 已過期的 JWT-SVID（`exp` 超過 60 秒寬限）或已過期的 X.509-SVID 憑證鏈 | `Expired` | `401` | `credential expired` |
| 信任組合缺少／格式錯誤、JWK `kid` 未知／具歧義、找不到連向組合 CA 的 X.509 路徑，或 SPIFFE ID 不在 `bundle.trust_domain()` 內 | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` 公開了 `http_status(&self) -> Int`、`public_message(&self) -> Text`，並實作了 `IntoResponse`。

## `Principal` 檢視 {#principal-inspection}

`Principal` 代表已驗證的 SPIFFE 身分，並公開以下方法：

| 方法 | 簽章 | 語意 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 借用已剖析的 SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | 回傳憑證到期時間戳記 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 借用已驗證的 JWT/SVID 聲明（claims） |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | 逐區段（以 `/` 分隔）比較 `spiffe_id.to_uri()`；`*` 匹配單一完整區段而不跨越 `/` |

## 完整中介層範例 {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## 延伸閱讀 {#see-also}

- [`core.security.spiffe`](/zh-tw/docs/stdlib/security/spiffe) — `SpiffeId`、`X509Svid`、`JwtSvid`、信任組合，以及 `X509Certificate.{allows_client_auth, uri_sans}` 輔助函式。
- [Handler 與 FromRequest 擷取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [錯誤模型](./error)
