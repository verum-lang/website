---
sidebar_position: 11
title: "SPIFFE 工作負載身分"
description: "設定 Weft 的 TrustBundleProvider 與 SpiffeAuthLayer、解讀 HTTP 憑證拒絕回應，以及檢視 Principal 比對語意。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal 與 AuthRejection 皆已實作於 core.net.weft.spiffe；SVID 密碼學驗證目前採失敗關閉（fail-closed）以待整合驗證器，且 INVENTORY.md 中尚無專用的一致性列。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/zh-tw/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` 透過 `SpiffeAuthLayer<P>` 與 `TrustBundleProvider` 將 SPIFFE 工作負載身分整合至 Weft 中介層管線中。所有公開項目皆由 `core.net.weft` 傘狀模組重新匯出。

:::warning{title="目前的失敗關閉（fail-closed）SVID 驗證限制"}
兩個執行階段驗證進入點（`core/net/weft/spiffe.vr` 中的 `runtime_validate_jwt_svid` 與 `runtime_validate_x509_svid`）目前皆採**失敗關閉（fail closed）**策略，每當存在相符的信任組合（trust bundle）時便回傳 `AuthRejection.InvalidCredential`。因此，在整合密碼學 SVID 驗證之前，`SpiffeAuthLayer` 目前會對每個請求回傳 HTTP 401（或當未載入信任組合時回傳 403）加以拒絕，且不會有任何已驗證的 `Principal` 到達內層處理器。
:::

## 核心型別 {#core-types}

```verum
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
```

- `SpiffeAuthLayer.jwt(provider)` 與 `SpiffeAuthLayer.mtls(provider)` 會取得單一 `TrustBundleProvider` 的所有權並置於 `Shared<P>` 內。透過 `ServiceBuilder.layer(&auth)` 包裝處理器會共用同一個提供者控制代碼，使信任組合得以就地重新整理。
- `JwtBundle` 與 `X509Bundle` 來自 `core.security.spiffe.svid`。

## 請求處理與 HTTP 拒絕回應映射 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：讀取 `authorization` 標頭並要求 `Bearer ` 前綴。
- **`AuthMode.Mtls`**：從 `x-weft-client-cert` 讀取對端憑證文字（除非已由受信任的 TLS 終結器剝除並專屬填入，否則請將此標頭視為未驗證輸入）。
- 驗證成功時，`SpiffeAuthHandler` 會在呼叫內層處理器之前，以 `principal.spiffe_id().to_uri()` 標記 `x-weft-spiffe-id`。
- 拒絕時，`SpiffeAuthHandler<P, H>` 會回傳一個完整的 HTTP `Response`（維持 `Handler.Error = H.Error`）：

| 請求條件 | `AuthRejection` 變體 | HTTP 狀態 | 回應主體 |
| --- | --- | :---: | --- |
| 缺少必要標頭 | `MissingCredential` | `401` | `missing credential` |
| JWT 標頭缺少 `Bearer ` 前綴 | `InvalidCredential` | `401` | `invalid credential` |
| 存在憑證，但缺少相符的信任組合 | `UntrustedSource` | `403` | `untrusted issuer` |
| 存在憑證與相符的信任組合（目前的失敗關閉路徑） | `InvalidCredential` | `401` | `invalid credential` |
| 已過期的 SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` 公開了 `http_status(&self) -> Int`、`public_message(&self) -> Text`，並實作了 `IntoResponse`。

## `Principal` 檢視 {#principal-inspection}

`Principal` 代表已驗證的 SPIFFE 身分，並公開以下方法：

| 方法 | 簽章 | 語意 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 借用已剖析的 SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | 回傳憑證到期時間戳記 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 借用已驗證的 JWT/SVID 聲明（claims） |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | 逐區段（以 `/` 分隔）比較 `spiffe_id.to_uri()`；`*` 匹配單一完整區段而不跨越 `/` |

## 完整伺服器範例 {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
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

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## 延伸閱讀 {#see-also}

- [Handler 與 FromRequest 擷取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [錯誤模型](./error)
