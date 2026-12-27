---
sidebar_position: 11
title: "SPIFFE ワークロードアイデンティティ"
description: "Weft の TrustBundleProvider、SpiffeAuthLayer、純粋 Verum 製 JWT-SVID および X.509-SVID 検証器を設定し、HTTP 資格情報拒否を解釈し、Principal マッチングセマンティクスを検査します。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal、AuthRejection、および純粋 Verum 製 JWT-SVID・X.509-SVID 暗号検証器 (validate_jwt_svid、validate_jwt_svid_at、validate_x509_svid、validate_x509_svid_at) は core.net.weft.spiffe に実装されていますが、INVENTORY.md に専用の適合性行はまだ存在しません。"
locale: "ja"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/ja/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` は `SpiffeAuthLayer<P>` と `TrustBundleProvider` を介して SPIFFE ワークロードアイデンティティを Weft ミドルウェアパイプラインに統合し、JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）および X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）の双方に対して Ring 5 の純粋 Verum 製暗号検証器によって裏付けられています。すべての公開項目は `core.net.weft` アンブレラからも再エクスポートされます。

## クイックスタート {#quick-start}

SPIFFE ワークロード識別子をパースし、`AuthMode` および `AuthRejection` バリアントを検査します：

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

## コア型 {#core-types}

```verum
// `Copy` および `Clone` を実装します。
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

- `SpiffeAuthLayer.jwt(provider)` と `SpiffeAuthLayer.mtls(provider)` は `P: TrustBundleProvider + Send + Sync + 'static` を要求し、`Shared<P>` 内部で 1 つのプロバイダの所有権を受け取ってハンドラを `SpiffeAuthHandler<P, H>` にラップします。`ServiceBuilder.layer(&auth)` を介してハンドラをラップすると同じプロバイダハンドルを共有するため、トラストバンドルをその場で再読み込みできます。
- `JwtBundle` と `X509Bundle` は `core.security.spiffe.svid` に由来します。

## 暗号学的 SVID 検証器 {#cryptographic-svid-validators}

どちらのミドルウェアモードも純粋 Verum 製の Ring 5 検証器に委譲しており、アプリケーションコードや決定的なユニットテストから直接呼び出すこともできます:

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

`validate_jwt_svid` と `validate_x509_svid` は、現在のウォールクロックのエポック時刻（`core.time.system_time.epoch_seconds()`）に対して有効期限を評価します。一方、`*_at` 版は時計に依存しない決定的な検証のために明示的な Unix タイムスタンプ（`now_unix: Int`）を受け取ります。

### JWT-SVID 検証（`validate_jwt_svid` / `validate_jwt_svid_at`） {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **ヘッダおよびアルゴリズムの強制**: `core.security.jwt.decode_header_only` で JWS 保護ヘッダをデコードし、`alg=none`（`JwtError.AlgNone`）、対称 HMAC、および EdDSA 以外のすべてのアルゴリズムを拒否し、`JwtAlgorithm.EdDSA` のみを受理します。
2. **RFC 7517 Ed25519 JWKS パース**: 厳格な JSON デコード（`core.encoding.json.decode_bytes_strict`、上限 1 MiB）で `bundle.jwks()` をパースし、公開鍵 `"kty": "OKP"` / `"crv": "Ed25519"` を抽出します（任意の `"alg": "EdDSA"` と `"use": "sig"` を尊重し、正規の 43 文字パディングなし base64url 32 バイト `"x"` 公開鍵マテリアルを検証し、重複した `"kid"` エントリや秘密鍵フィールド `"d"` を含む JWK を拒否します）。鍵選択はヘッダの `kid` と一致させるか、単一鍵バンドル内の唯一の鍵にフォールバックします。不正なバンドル、未知の `kid`、または曖昧な複数鍵の参照は `AuthRejection.UntrustedSource` を返します。
3. **EdDSA 署名および時刻検証**: `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)`（`exp` と `nbf` に対して 60 秒のクロックスキュー許容）を指定して `core.security.jwt.verify_compact` によりコンパクト JWS を暗号学的に検証します。
4. **必須 SPIFFE クレームおよびトラストドメイン束縛**: 数値の `exp` クレーム（期限切れトークンは `AuthRejection.Expired` で拒否）および `SpiffeId.parse` でパース可能な文字列の `sub` クレームを要求します。`spiffe_id.is_member_of(bundle.trust_domain())` を検証し、トラストドメインの不一致時は `AuthRejection.UntrustedSource` を返します。
5. **Principal の構築**: 文字列、整数、および真偽値のトップレベル JWT クレームを `Principal.claims`（`Map<Text, Text>`、先に出現したキーが優先）にコピーし、`exp` までの残存有効期間から `Principal.expires_at` を設定します。

### X.509-SVID 検証（`validate_x509_svid` / `validate_x509_svid_at`） {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM チェーンおよび DER デコード**: `Certificate.from_pem_chain(cert_pem)` 経由で PEM からリーフ証明書および任意の中間証明書をデコードし、`core.security.x509.certificate.parse_certificate` で各証明書をパースします。
2. **SPIFFE リーフチェック**: `BasicConstraints cA=TRUE`（`leaf.is_ca()`）を持つリーフ証明書をすべて拒否し、`leaf.allows_client_auth()`（EKU がないか `clientAuth` / `anyExtendedKeyUsage` を許可していること）を要求し、`leaf.uri_sans()` に `bundle.trust_domain()` に属する `SpiffeId` としてパース可能な URI SAN が**ちょうど 1 つだけ**含まれることを要求します（トラストドメインの不一致には `AuthRejection.UntrustedSource` を返します）。
3. **RFC 5280 §6.1 パス構築と検証**: `bundle.cas()` を `core.security.x509.trust_store.TrustStore` に読み込み、`core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` で候補チェーンを構築し、`core.security.x509.path_validation.validate_path`（`input_default(chain, now_unix)`）を実行して署名、有効期間、発行者／主体者 DN チェーン、CA/keyCertSign/pathLen 上限、名前制約、およびクリティカル拡張を検証します。有効な候補パスが存在しない場合、`PathError.Expired` は `AuthRejection.Expired` に、その他の検証エラーは `AuthRejection.InvalidCredential` にマッピングされます。
4. **Principal の構築**: `leaf.validity_unix_bounds()`（`notAfter`）から `expires_at` を導出し、`"spiffe.trust_domain"` と `"spiffe.path"` を `Principal.claims` に格納します。

## リクエスト処理と HTTP 拒否マッピング {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：`authorization` ヘッダを読み取り、`Bearer ` プレフィックスを要求したうえで、`provider.jwt_bundle()` に対して `validate_jwt_svid` を呼び出します。
- **`AuthMode.Mtls`**：`x-weft-client-cert` から PEM 証明書チェーンを読み取り、`provider.x509_bundle()` に対して `validate_x509_svid` を呼び出します（信頼できる TLS ターミネータによって排他的に除去および設定されない限り、このヘッダは未検証入力として扱ってください）。
- 検証に成功すると、`SpiffeAuthHandler` は内部ハンドラを呼び出す前に `x-weft-spiffe-id` に `principal.spiffe_id().to_uri()` を設定します。
- 拒否時、`SpiffeAuthHandler<P, H>` は完了した HTTP `Response` を返します（`Handler.Error = H.Error` を維持）。

| リクエスト条件 | `AuthRejection` バリアント | HTTP ステータス | レスポンスボディ |
| --- | --- | :---: | --- |
| 必須ヘッダ欠落 | `MissingCredential` | `401` | `missing credential` |
| JWT ヘッダに `Bearer ` プレフィックスがない、`alg=none` または未対応アルゴリズムを使用、EdDSA 検証に失敗、あるいは `exp`/`sub` が欠落・不正 | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER が不正、リーフが `cA=TRUE`、EKU が `clientAuth` を不許可、URI SAN の数が 1 ではないか無効な SPIFFE ID、あるいは RFC 5280 §6.1 パス検証に失敗 | `InvalidCredential` | `401` | `invalid credential` |
| 期限切れの JWT-SVID（60 秒の猶予を超える `exp`）または期限切れの X.509-SVID 証明書チェーン | `Expired` | `401` | `credential expired` |
| トラストバンドル欠落・不正、JWK `kid` が不明・曖昧、バンドル CA への X.509 パスが存在しない、あるいは SPIFFE ID が `bundle.trust_domain()` 外 | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` は `http_status(&self) -> Int`、`public_message(&self) -> Text` を公開し、`IntoResponse` を実装します。

## `Principal` の検査 {#principal-inspection}

`Principal` は検証済みの SPIFFE アイデンティティを表現し、以下を公開します。

| メソッド | シグネチャ | セマンティクス |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | パース済み SPIFFE ID を借用します |
| `expires_at` | `expires_at(&self) -> Instant` | 資格情報の有効期限タイムスタンプを返します |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 検証済み JWT/SVID クレームを借用します |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | `spiffe_id.to_uri()` をセグメントごと（`/` 区切り）に比較します。`*` は `/` を跨がず 1 つの完全なセグメントに一致します |

## ミドルウェア実装例 {#worked-server-example}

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

## 関連項目 {#see-also}

- [`core.security.spiffe`](/ja/docs/stdlib/security/spiffe) — `SpiffeId`、`X509Svid`、`JwtSvid`、トラストバンドル、および `X509Certificate.{allows_client_auth, uri_sans}` ヘルパー。
- [Handler と FromRequest エクストラクタ](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [エラーモデル](./error)
