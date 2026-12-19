---
sidebar_position: 11
title: "SPIFFE ワークロードアイデンティティ"
description: "Weft の共有トラストバンドルソースを設定し、HTTP 資格情報の拒否レスポンスを解釈します。"
locale: "ja"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "78932b14881289a0"
slug: "/ja/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` と `SpiffeAuthLayer.mtls(provider)` は Weft ハンドラをラップします。どちらのコンストラクタも1つの `TrustBundleProvider` の所有権を取得します。同じレイヤーから構築されたハンドラはそのプロバイダを共有するため、トラストバンドルキャッシュをその場で更新できます。プロバイダは `Send` および `Sync` を実装し、`'static` を満たす必要があります。

## リクエスト処理 {#request-handling}

JWT レイヤーは `authorization` ヘッダを読み取ります。mTLS レイヤーは `x-weft-client-cert` で渡された証明書テキストを読み取ります。そのテキストは未検証の入力として扱ってください。どちらのモードでも、バンドルが存在する場合、Weft の検証関数は常に `InvalidCredential` を返します。そのため、すべてのリクエストは拒否レスポンスを受け取り、内部アプリケーションには認証済みプリンシパルが渡されません。2つの検証関数は `core/net/weft/spiffe.vr` で定義されています。

| 入力 | HTTP ステータス | レスポンスボディ |
|---|---|---|
| 必須の資格情報が存在しない | 401 | `missing credential` |
| JWT ヘッダに `Bearer ` プレフィックスがない | 401 | `invalid credential` |
| 資格情報は存在するが、対応するトラストバンドルが存在しない | 403 | `untrusted issuer` |
| 資格情報と対応する種類のバンドルの両方が存在する | 401 | `invalid credential` |

拒否は完了した HTTP レスポンスです。ラップされたハンドラの `Error` 型は、引き続き内部ハンドラの関連エラー型のままとなります。

## トラストバンドル {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

期待される形式の資格情報を提供する各リクエストに対して、レイヤーはプロバイダに対応バンドルを要求します。プロバイダは自身のキャッシュ、更新ポリシー、およびバックグラウンド処理を所有します。`JwtBundle` と `X509Bundle` は `core.security.spiffe.svid` で宣言されています。

## プリンシパルデータ {#principal-data}

`Principal` は SPIFFE 識別子、有効期限の時点、およびクレームマップのアクセサを持つレコードです。`Principal.matches(pattern)` は URI をセグメント単位で比較します。`*` は1つの完全なセグメントに一致します。資格情報の検証が成功するまで、リクエストゲートはこのレコードを生成できません。

[Weft ハンドラ契約](./handler)および[レイヤー合成](./service)を参照してください。
