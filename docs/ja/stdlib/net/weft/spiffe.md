---
sidebar_position: 11
title: "SPIFFE ワークロードアイデンティティ"
description: "Weft の共有トラストバンドルソースを設定し、HTTP 資格情報の拒否レスポンスを解釈します。"
locale: "ja"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/ja/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` と `SpiffeAuthLayer.mtls(provider)` は Weft ハンドラをラップします。どちらのコンストラクタも1つの `TrustBundleProvider` の所有権を `Shared<P>` 内に保持します。同じレイヤーから `Layer.wrap` で構築されたハンドラはそのプロバイダを共有するため、トラストバンドルキャッシュをその場で更新できます。プロバイダは `TrustBundleProvider + Send + Sync + 'static` を実装する必要があります。

`core.net.weft.spiffe` のすべての公開項目は、アンブレラモジュール `core.net.weft` からも再エクスポートされています。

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

## リクエスト処理 {#request-handling}

JWT レイヤーは `authorization` ヘッダを読み取り、`Bearer ` プレフィックスを要求します。mTLS レイヤーは `x-weft-client-cert` で渡された証明書テキストを読み取ります。そのテキストは未検証の入力として扱ってください。

どちらのモードでも、現行の Weft 検証関数（`core/net/weft/spiffe.vr` の `runtime_validate_jwt_svid` および `runtime_validate_x509_svid`）はフェイルクローズで動作し、バンドルが存在する場合に `AuthRejection.InvalidCredential` を返します。そのため、すべてのリクエストは拒否レスポンスを受け取り、内部アプリケーションには認証済みプリンシパルが渡されません。検証に成功した場合、`SpiffeAuthHandler` は内部ハンドラを呼び出す前に `principal.spiffe_id().to_uri()` の値で `x-weft-spiffe-id` ヘッダを付与します。

| 入力 | 拒否バリアント | HTTP ステータス | レスポンスボディ |
|---|---|---|---|
| 必須の資格情報が存在しない | `MissingCredential` | 401 | `missing credential` |
| JWT ヘッダに `Bearer ` プレフィックスがない | `InvalidCredential` | 401 | `invalid credential` |
| 資格情報は存在するが、対応するトラストバンドルが存在しない | `UntrustedSource` | 403 | `untrusted issuer` |
| 資格情報と対応する種類のバンドルの両方が存在する | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` は HTTP ステータス 401 とボディ `credential expired` に対応します。`AuthRejection` は `http_status(&self) -> Int` および `public_message(&self) -> Text` を提供し、`IntoResponse` を実装します。

拒否は完了した HTTP レスポンスです。`SpiffeAuthHandler<P, H>` は `Handler` を実装し、その関連エラー型 `Error` は内部ハンドラの `H.Error` のまま維持されます。

## トラストバンドル {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

期待される形式の資格情報を提供する各リクエストに対して、レイヤーはプロバイダに対応バンドルを要求します。プロバイダは自身のキャッシュ、更新ポリシー、およびバックグラウンド更新処理を所有します。`JwtBundle` と `X509Bundle` は `core.security.spiffe.svid` で宣言されています。

## プリンシパルデータ {#principal-data}

`Principal` は検証済みの SPIFFE アイデンティティを表すレコードで、以下のアクセサを備えています。

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` は `spiffe_id.to_uri()` の URI を `/` 区切りのセグメント単位で比較します。`*` は1つの完全なセグメントに一致し、`/` をまたぎません。資格情報の検証が成功するまで、リクエストゲートは `Principal` を生成できません。

[Weft ハンドラ契約](./handler)および[レイヤー合成](./service)を参照してください。
