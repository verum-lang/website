---
sidebar_position: 11
title: SPIFFE 工作負載身分
description: 設定 Weft 的共用信任組合來源並解讀 HTTP 憑證拒絕回應。
locale: "zh-tw"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/zh-tw/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` 與 `SpiffeAuthLayer.mtls(provider)` 用於包裹 Weft 處理器。這兩個建構子都會取得同一個 `TrustBundleProvider` 的所有權並置於 `Shared<P>` 內。透過 `Layer.wrap` 從同一個層建立的處理器會共用該提供者，因此其信任組合（trust bundle）快取可就地重新整理。提供者必須實作 `TrustBundleProvider + Send + Sync + 'static`。

`core.net.weft.spiffe` 中的所有公開項目亦由 `core.net.weft` 傘狀模組重新匯出。

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## 請求處理 {#request-handling}

JWT 層會讀取 `authorization` 標頭，並要求具備 `Bearer ` 前綴。mTLS 層會讀取 `x-weft-client-cert` 中提供的憑證文字；請將該文字視為未經驗證的輸入。

在這兩種模式下，目前的 Weft 驗證函式（位於 `core/net/weft/spiffe.vr` 的 `runtime_validate_jwt_svid` 與 `runtime_validate_x509_svid`）皆採用預設失敗（fail closed）機制，只要存在信任組合便會回傳 `AuthRejection.InvalidCredential`。因此每個請求都會收到拒絕回應，而內部應用程式不會收到任何已驗證的主體（principal）。當驗證成功時，`SpiffeAuthHandler` 會在呼叫內部處理器之前，將 `x-weft-spiffe-id` 標記為 `principal.spiffe_id().to_uri()`。

| 輸入 | 拒絕變體 | HTTP 狀態碼 | 回應主體 |
|---|---|---|---|
| 缺少必要憑證 | `MissingCredential` | 401 | `missing credential` |
| JWT 標頭缺少 `Bearer ` 前綴 | `InvalidCredential` | 401 | `invalid credential` |
| 存在憑證，但缺少對應的信任組合 | `UntrustedSource` | 403 | `untrusted issuer` |
| 同時存在憑證與對應種類的信任組合 | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` 對應至 HTTP 狀態碼 401 與主體 `credential expired`。`AuthRejection` 公開了 `http_status(&self) -> Int`、`public_message(&self) -> Text`，並實作了 `IntoResponse`。

拒絕結果是一個完整的 HTTP 回應。`SpiffeAuthHandler<P, H>` 實作了 `Handler`，且其關聯型別 `Error` 仍保持為內部處理器的 `H.Error`。

## 信任組合 {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

每當請求以預期格式提供憑證時，該層便會向提供者請求對應的信任組合。提供者擁有其快取、重新整理原則及任何背景重新整理作業。`JwtBundle` 與 `X509Bundle` 宣告於 `core.security.spiffe.svid`。

## 主體資料 {#principal-data}

`Principal` 是一個表示已驗證 SPIFFE 身分的記錄，具備下列存取器：

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` 會將來自 `spiffe_id.to_uri()` 的 URI 依 `/` 分隔逐區段進行比對。`*` 會比對一個完整區段，且不會跨越 `/`。在憑證驗證成功之前，請求閘門無法產生 `Principal`。

請參閱 [Weft 處理器契約](./handler)與[層級組合](./service)。
