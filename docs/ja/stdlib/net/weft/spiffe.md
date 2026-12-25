---
sidebar_position: 11
title: "SPIFFE ワークロードアイデンティティ"
description: "Weft の TrustBundleProvider と SpiffeAuthLayer を設定し、HTTP 資格情報拒否を解釈し、Principal マッチングセマンティクスを検査します。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal、および AuthRejection は core.net.weft.spiffe に実装されています。SVID 暗号検証は検証器の統合待ちのため現在フェイルクローズとなっており、INVENTORY.md に専用の適合性行はまだ存在しません。"
locale: "ja"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/ja/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` は `SpiffeAuthLayer<P>` と `TrustBundleProvider` を介して SPIFFE ワークロードアイデンティティを Weft ミドルウェアパイプラインに統合します。すべての公開項目は `core.net.weft` アンブレラからも再エクスポートされます。

:::warning{title="現在のフェイルクローズ SVID 検証の制限事項"}
双方のランタイム検証エントリーポイント（`core/net/weft/spiffe.vr` 内の `runtime_validate_jwt_svid` および `runtime_validate_x509_svid`）は、一致するトラストバンドルが存在するとき常に現在**フェイルクローズ**となり `AuthRejection.InvalidCredential` を返します。そのため、暗号学的な SVID 検証が接続されるまで、`SpiffeAuthLayer` は現在すべてのリクエストを HTTP 401（トラストバンドルが読み込まれていない場合は 403）で拒否し、認証済み `Principal` が内部ハンドラに到達することはありません。
:::

## コア型 {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` と `SpiffeAuthLayer.mtls(provider)` は、`Shared<P>` 内部で 1 つの `TrustBundleProvider` の所有権を受け取ります。`ServiceBuilder.layer(&auth)` を介してハンドラをラップすると同じプロバイダハンドルを共有するため、トラストバンドルをその場で再読み込みできます。
- `JwtBundle` と `X509Bundle` は `core.security.spiffe.svid` に由来します。

## リクエスト処理と HTTP 拒否マッピング {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：`authorization` ヘッダを読み取り、`Bearer ` プレフィックスを要求します。
- **`AuthMode.Mtls`**：`x-weft-client-cert` からピア証明書テキストを読み取ります（信頼できる TLS ターミネータによって排他的に除去および設定されない限り、このヘッダは未検証入力として扱ってください）。
- 検証に成功すると、`SpiffeAuthHandler` は内部ハンドラを呼び出す前に `x-weft-spiffe-id` に `principal.spiffe_id().to_uri()` を設定します。
- 拒否時、`SpiffeAuthHandler<P, H>` は完了した HTTP `Response` を返します（`Handler.Error = H.Error` を維持）。

| リクエスト条件 | `AuthRejection` バリアント | HTTP ステータス | レスポンスボディ |
| --- | --- | :---: | --- |
| 必須ヘッダ欠落 | `MissingCredential` | `401` | `missing credential` |
| JWT ヘッダに `Bearer ` プレフィックスがない | `InvalidCredential` | `401` | `invalid credential` |
| 資格情報あり、一致するトラストバンドルなし | `UntrustedSource` | `403` | `untrusted issuer` |
| 資格情報および一致するトラストバンドルあり（現在のフェイルクローズパス） | `InvalidCredential` | `401` | `invalid credential` |
| 期限切れの SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` は `http_status(&self) -> Int`、`public_message(&self) -> Text` を公開し、`IntoResponse` を実装します。

## `Principal` の検査 {#principal-inspection}

`Principal` は検証済みの SPIFFE アイデンティティを表現し、以下を公開します。

| メソッド | シグネチャ | セマンティクス |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | パース済み SPIFFE ID を借用します |
| `expires_at` | `expires_at(&self) -> Instant` | 資格情報の有効期限タイムスタンプを返します |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 検証済み JWT/SVID クレームを借用します |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()` をセグメントごと（`/` 区切り）に比較します。`*` は `/` を跨がず 1 つの完全なセグメントに一致します |

## サーバー実装例 {#worked-server-example}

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

## 関連項目 {#see-also}

- [Handler と FromRequest エクストラクタ](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [エラーモデル](./error)
