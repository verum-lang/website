---
sidebar_position: 10
title: "spiffe — ワークロードアイデンティティ（SPIFFE / SPIRE）"
description: "SPIFFE ワークロードアイデンティティ — X.509-SVID、JWT-SVID、トラストバンドル、および SPIRE Workload API クライアント。"
status: partial
status_detail: "spiffe.id および spiffe.svid は Ring 5（domain）に位置し、インタプリタ下で合格しています（core-tests/security/spiffe/{id, svid}）。spiffe.workload_api は Ring 5.5（integration-client）に位置し、core-tests/security/spiffe/workload_api でソケット定数および WorkloadApiError のカバレッジを備えていますが、ライブな SPIRE エージェント UDS RPC には稼働中のエージェントソケットが必要です。"
locale: "ja"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "2fef9aca4d0c452c"
slug: "/ja/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — ワークロードアイデンティティ {#core-security-spiffe-workload-identity}

**Ring 5（`id`, `svid`） / Ring 5.5（`workload_api`） — SPIFFE URI、X.509/JWT SVID、および純粋 Verum 製 SPIRE Workload API クライアント**

:::note{title="トランスポート実装とテストカバレッジ"}

`core.security.spiffe.workload_api` は、Unix ドメインソケット上の HTTP/2 を介した gRPC として、SPIFFE Workload API を純粋な Verum で直接実装しています（`core.net.unix`、`core.net.http2`、`core.protobuf.wire`、および `core.security.x509`）。

SPIFFE ID のパース・検証用の型、SVID／バンドル型、ならびに Workload API のソケット定数とエラー分類は `core-tests/security/spiffe/{id, svid, workload_api}` で検証されています（インタプリタ下で合格）。エンドツーエンドの Workload API 呼び出しには実行中の SPIRE エージェントソケットと非同期ランタイムの実行が必要であり、個別の統合検証が必要です。

:::


## クイックスタート {#quick-start}

稼働中の SPIRE エージェントを必要とせずに、SPIFFE ワークロード URI をパースおよび検証します：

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

## SPIFFE とは何か、なぜ重要なのか？ {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone**（SPIFFE）は、「このワークロードのアイデンティティは何か？」という一見単純な問いに対する業界標準の答えです。

クラウドネイティブなデプロイ環境では、IP アドレスベースのファイアウォール、長寿命のサービスアカウント、証明書を用いた相互 TLS といった従来のモデルはスケール時に破綻します。

- Pod はエフェメラルであり、その IP は頻繁に入れ替わります。
- Kubernetes のサービスアカウントにはクラスターローカルのスコープしか付与できません。
- 手動での証明書ローテーションはエラーが起きやすく、証明書の期限切れによる障害はよく知られています（Microsoft Azure、Slack、GitHub など）。
- マルチクラスター、マルチクラウドのフリートには統一されたアイデンティティ名前空間が必要です。

SPIFFE はこれを以下の要素で解決します。

1. **SPIFFE ID** — インフラストラクチャ全体でワークロードを一様に命名する URI: `spiffe://<trust-domain>/<path>`。
2. **SVID** — その ID を証明する暗号クレデンシャル。X.509-SVID（証明書）と JWT-SVID（ベアラートークン）の 2 種類があります。
3. **Workload API** — 短寿命の SVID を配布し、自動的にローテーションするローカルの Unix ドメインソケットエージェント（通常は [SPIRE](https://spiffe.io/docs/latest/spire-about/)）。
4. **トラストバンドル** — ピアワークロードからの SVID を検証するために使用される公開鍵。

### 3 つの約束 {#the-three-part-promise}

1. **短寿命のクレデンシャル** — SVID は通常 1 時間有効で、30 分の時点でローテーションされます。漏洩した鍵はすぐに無価値になります。
2. **アンビエント権限の排除（Zero ambient authority）** — アイデンティティを必要とするプロセスはローカルの Workload API ソケットに接続し、カーネルによって証明された自身のアイデンティティ（UID、実行ファイルパス、K8s Pod メタデータ）を提示しなければなりません。その後、エージェントが SVID を発行します。
3. **クロスプラットフォーム** — アイデンティティは K8s クラスター、VM、ベアメタル、サーバーレスを横断してフェデレーションできます。プロトコルは 1 つであり、ワークロードが AWS EKS、GKE、VM、あるいはベアメタルラックのどこで動作しているかに関わらず、`spiffe://prod/service` は安定した意味を持ちます。

## Verum による統合 {#verum-s-integration}

`core/security/spiffe/` には 3 つのファイルがあります。

| ファイル | 役割 |
|---|---|
| `id.vr` | `SpiffeId` 型 — `spiffe://...` URI のパース、検証、描画 |
| `svid.vr` | `X509Svid`、`JwtSvid`、トラストバンドル — 型付きクレデンシャル + 検証器の状態 |
| `workload_api.vr` | SPIRE Workload API クライアント — SVID の取得、ローテーション更新のストリーミング |

さらに高水準の Weft ミドルウェア（[`core.net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe) — このサブツリーには含まれません）が、これらの型を `SpiffeAuthLayer<P>` でラップし、JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）および X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）の双方に対する Ring 5 純粋 Verum 製暗号検証器を提供しています。

---

## `SpiffeId` — アイデンティティ {#spiffeid-the-identity}

### 形状 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS 形式、例: "prod.example.com"
    path: Text,                 // パスコンポーネント、例: "/ns/team/sa/billing"
};
```

SPIFFE ID URI は次のような形式です。

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
         trust domain              path
```

### API {#api}

```verum
implement SpiffeId {
    // 構築
    public fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    public fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // アクセサ
    public fn trust_domain(&self) -> &Text;
    public fn path(&self) -> &Text;
    public fn is_trust_domain_id(&self) -> Bool;   // パスコンポーネントがない場合のみ true

    // 描画
    public fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // クエリ
    public fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 検証ルール（SPIFFE 仕様より） {#validation-rules-from-the-spiffe-spec}

トラストドメイン:

- 1〜255 バイト。
- 小文字の `a-z`、`0-9`、`-`、`.`、`_` のみ（大文字は `InvalidCharacters` として拒否されます。大文字・小文字を区別せずに照合されるのは `spiffe://` スキームプレフィックスのみです）。

パス:

- `/` で始まる（またはトラストドメインのみの ID の場合は空）。
- `validate_path` によって許可される文字：`a-z`、`A-Z`、`0-9`、`-`、`.`、`_`、`~`、`/`、`:`、`@`、`%`（RFC 3986 の sub-delims は受け付けられません）。
- URI 全長 ≤ 2048 バイト。

不正な入力は型付きエラーを返します（`SpiffeId.parse` は誤ったスキームを `MissingScheme` として報告し、`InvalidScheme` は列挙型内で予約されています）：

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

### クイック例 {#quick-example}

```verum
mount core.security.spiffe.id.{SpiffeId};

let id = SpiffeId.parse(&"spiffe://prod.example.com/ns/billing/sa/api")?;
assert_eq(id.trust_domain(), &"prod.example.com");
assert_eq(id.path(), &"/ns/billing/sa/api");
assert(id.is_member_of(&"prod.example.com"));
```

---

## SVID — クレデンシャル {#svids-credentials}

2 種類の形式があり、それぞれに対応する*トラストバンドル*型が用意されています。

### `X509Svid` — 証明書ベース {#x509svid-certificate-based}

```verum
// svid.vr は独自の DER ブロブバリアントを定義せず、X.509 スタックの
// 証明書型と鍵型を再利用します — 単一のパーサー、単一の監査。
mount core.security.x509.credential.{Certificate, PrivateKey};

public type X509Svid is {
    /// リーフ証明書の URI SAN にバインドされた SPIFFE ID。
    id: SpiffeId,
    /// リーフ証明書が先頭で、その後に中間証明書チェーンが続く。
    cert_chain: List<Certificate>,
    /// リーフ証明書の秘密鍵（通常は ECDSA-P256 または Ed25519）。
    /// 機密情報 — 解放前に消去すること。
    private_key: PrivateKey,
    /// リーフ証明書の NotAfter。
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
    /// このトラストドメインのピア SVID への署名が認可された CA 証明書。
    cas: List<Certificate>,
};

implement X509Bundle {
    public fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    public fn trust_domain(&self) -> &Text;
    public fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// トラストドメインごとに 1 エントリ — フェデレーション環境では複数を保持し、
    /// 単一ドメイン環境では 1 つだけを保持する。
    bundles: List<X509Bundle>,
};
```

ユースケース — **証明書 SAN に SPIFFE ID を含む相互 TLS**。TLS ハンドシェイクのクライアント証明書が `X509Svid` であり、サーバーは自身の `X509BundleSet` に対してそれを検証します。ピアのアイデンティティ = 検証済み証明書内の SPIFFE URI SAN です。

#### SPIFFE 検証用の X.509 証明書ヘルパー（`core.security.x509`） {#x-509-certificate-helpers-for-spiffe-verification-core-security-x509}

`core.security.x509.certificate` の `X509Certificate`（`core.security.x509` から再エクスポート）は、SPIFFE X.509-SVID 検証時に `is_ca()` および RFC 5280 §6.1 パス検証と併用される 2 つの高水準アクセサを公開しています：

| メソッド | シグネチャ | セマンティクス |
| --- | --- | --- |
| `allows_client_auth` | `public fn allows_client_auth(&self) -> Bool` | `extendedKeyUsage` 拡張が存在しない（許容的）か、`ExtKeyUsagePurpose.ClientAuth` / `ExtKeyUsagePurpose.AnyPurpose` を含む場合に `true` を返します。 |
| `uri_sans` | `public fn uri_sans(&self) -> List<Text>` | すべての `uniformResourceIdentifier`（`GeneralName.Uri`）サブジェクト代替名（RFC 5280 §4.2.1.6）を返します。SPIFFE X.509-SVID リーフ証明書は、有効な `SpiffeId` を符号化した URI SAN を厳密に 1 つだけ含まなければなりません。 |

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

`allows_client_auth()`、`uri_sans()`、トラストドメインのバインディング、および RFC 5280 §6.1 の `build_paths` / `validate_path` を組み合わせた完全なトラストバンドル検証については、[`core.net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe) を参照してください。

### `JwtSvid` — トークンベース {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// サブジェクト SPIFFE ID（JWT の "sub" クレームのコピー）。
    id: SpiffeId,
    /// オーディエンスリスト — JWT の "aud" クレーム。
    audiences: List<Text>,
    /// コンパクトシリアライズされた JWT（"header.payload.signature"）。
    token: Text,
    /// パース済みの "exp" クレーム。
    expires_at: Instant,
    /// パース済みの "iat" クレーム（存在する場合）。
    issued_at: Maybe<Instant>,
    /// 残りのクレームを不透明な JSON としてパススルー保持。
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
    /// 信頼された署名鍵の JWKS 形式 JSON（RFC 7517）。
    jwks: Text,
};

implement JwtBundle {
    public fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    public fn trust_domain(&self) -> &Text;
    public fn jwks(&self) -> &Text;
}
```

ユースケース — mTLS が不便な場合（プロキシがクライアント証明書を除去する、ブラウザクライアントなど）における**サービス間認証のための HTTP `Authorization: Bearer ...`**。JWT は `sub` クレームに SPIFFE ID を保持します。

### バンドルセットとレスポンス {#bundle-sets}

`X509BundleSet` および `JwtBundleSet` はトラストドメインごとに 1 つのバンドルを保持します（`empty()`、`insert(bundle)`、`get(trust_domain)`、`all()`） — ワークロードは通常、自身のトラストドメインのピアだけでなく、相互運用するすべてのフェデレーション済みドメインのピアも検証する必要があるためです。Workload API はバッチを `X509SvidResponse`（`public svids`、`public bundles`、`new(...)`）、`JwtSvidResponse`（`public svids`、`new(...)`）、および `JwtBundlesResponse`（`public bundles`、`new(...)`）にラップします。

---

## Workload API クライアント — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API はローカルエージェントとして動作し、Unix ドメインソケット（デフォルトは `unix:///tmp/spire-agent/public/api.sock` または `unix:///run/spire/sockets/agent.sock`）で待ち受けます。プロセスが接続すると SVID とバンドルを受け取り、自動的にローテーションされます。

### ソケット検出 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

ソケットパスを解決します。

1. 環境変数 `SPIFFE_ENDPOINT_SOCKET`（先頭の `"unix://"` プレフィックスを除去し、`""` または `"unix://"` が設定されている場合は `NoEndpointConfigured` を返します）。
2. それ以外の場合は `DEFAULT_SOCKET`（`"/tmp/spire-agent/public/api.sock"`）にフォールバックします。

### クライアント {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    // および不透明な内部 HTTP/2-over-UDS セッション状態
};

implement WorkloadApiClient {
    /// 環境変数またはデフォルトのソケットパスを使用して接続します。
    public async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// 明示的な UDS パスに接続します（テスト / 非標準デプロイ向け）。
    public async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    public fn socket_path(&self) -> &Text;

    /// 単発の X.509-SVID 取得。ローテーション対応アプリでは、
    /// ローテーションごとに更新を yield する `x509_svid_stream` を使用してください。
    public async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// ストリーミングによる X.509-SVID 更新。ローテーションおよび
    /// トラストバンドルの変更ごとに yield します。キャンセルには `token` を尊重します。
    public fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// 指定したオーディエンス向けの署名付き JWT-SVID を取得します。`subject`
    /// は省略可能であり、省略時はエージェントがこのワークロードのデフォルト
    /// アイデンティティを選択します。
    public async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// JWT トラストバンドルの更新をストリームで取得します。
    public fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// エージェント自身のバンドルを使用して、指定されたオーディエンスに対して JWT-SVID を検証します —
    /// バンドルを自前で管理したくない場合に便利です。
    public async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    public async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` と `JwtBundlesStream` はいずれも [`Stream`](/ja/docs/stdlib/async#stream) および [`AsyncIterator`](/ja/docs/stdlib/async#stream) を実装しています — `.poll_next(cx)` または `for await item in stream { ... }` のいずれかを使用してください。

### エラー {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET が "" / "unix://" に設定されたか、connect_to("") が呼ばれた
    | ConnectFailed(UnixError)          // ソケット接続に失敗
    | HandshakeFailed(Text)             // gRPC ハンドシェイク / TLS エラー
    | RpcError { public code: Int, public message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // 返された SVID 内の不正な SPIFFE ID
    | NoIdentityAvailable               // エージェントにこのワークロード用の SVID がない
    | Cancelled                          // キャンセルトークンが発火した
    | Closed;                            // クライアントはすでに閉じられている
```

### クイック例 — SVID を 1 回取得する {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn get_my_identity() -> Result<(), WorkloadApiError> {
    // connect() は環境変数 SPIFFE_ENDPOINT_SOCKET を自動解決するか、
    // デフォルトパスにフォールバックします。
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Result.Ok(())
}
```

### クイック例 — 自動ローテーション {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};
mount core.security.spiffe.workload_api.{WorkloadApiClient, WorkloadApiError};

async fn run_with_rotation(mut app_tls_config: TlsConfig) -> Result<(), WorkloadApiError> {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await?;

    // ストリームは SPIRE が SVID をローテーションするたびに新しい SVID を yield します。
    let mut stream = client.x509_svid_stream(&token);

    // 新しい SVID が届くたびに TLS 設定をリロードするバックグラウンドタスク。
    // ストリームをクリーンに終了するには `token` をキャンセルします。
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

受信リクエストが継続的に更新される JWT および X.509 トラストバンドルに対して検証されるよう、このローテーションストリームを [`core.net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe) の `SpiffeAuthLayer` 用 `TrustBundleProvider` 実装と組み合わせてください。

---

## デプロイパターン {#deployment-patterns}

### SPIFFE を用いた mTLS（サービス間） {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │ エージェント│   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid       （30分ごとに          X509Svid
      （バンドル）       ローテーション）   （バンドル）

       A が B と TLS で通信:
         ハンドシェイク: A が自身の X509Svid（クライアント証明書）を提示
                        B が自身のバンドルで検証
                        A が B の証明書を自身のバンドルで検証
         認可:          A が B の証明書の SAN 内にある SPIFFE ID を
                        許可リストと照合し、B も相互に検証
```

### JWT-SVID ベアラートークン {#jwt-svid-bearer-token}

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
           │                                     │ バンドルで署名を検証
           │                                     │ sub が ACL に一致するか確認
           │                                     │ aud に "gw" が含まれるか確認
           │                                     │ 処理を続行
```

---

## セキュリティ上の考慮事項 {#security-considerations}

### トラストドメインの規律 {#trust-domain-discipline}

同一のトラストドメイン内のワークロードは、SPIRE が発行したお互いの SVID を暗黙的に信頼します。トラストドメインをまたいでフェデレーションするには*バンドル*を交換する必要があります — トラストドメインの管理者がバンドルを公開し、ピアがそれをインポートして相手の SVID を信頼します。

トラストドメインを安易に混在させないでください。`spiffe://staging/` と `spiffe://prod/` に共有バンドルを設定することは、ステージングのワークロードに本番のアイデンティティを付与するのと同義です。

### SVID ローテーション {#svid-rotation}

バンドルのローテーションを受け取らないワークロードは、SVID の有効期限が切れたときに障害を起こします。1 回だけ `fetch_*` して永続的にキャッシュするのではなく、必ずストリームを購読してください。

### 秘密鍵の保護 {#private-key-protection}

`X509Svid.private_key` は機密情報です。次のことは決して行わないでください。

- ログに出力すること。
- ワークロードの外部へ送信すること。
- 暗号化せずにディスクへ書き込むこと。

ローカルの Unix ドメインソケット経由での SPIRE の配信は、鍵をプロセスメモリ上に留め、ディスクに一切触れさせないよう設計されています。

秘密鍵のバイト列は解放する前に [`core.subtle.zeroize.secure_zero`](/ja/docs/stdlib/subtle#zeroise-clearing-secrets-from-memory) を使用して消去してください。

### クロックスキュー {#clock-skew}

SVID の有効期限は絶対時刻です。時計が大きくずれたワークロードは、期限切れの証明書を過度に受け入れてしまう（攻撃者の勝利）か、有効な SVID を拒否してしまう（自身のサービス拒否）のいずれかを引き起こします。NTP を稼働させてください。時計のずれが 5 分を超える場合は起動を拒否してください。

### このモジュールが行わないこと {#what-this-module-doesn-t-do}

- SPIRE 自体は実行しません。SPIRE のデプロイが必要です — サーバー（SVID の発行）、エージェント（このモジュールが通信するローカルソケット）、およびアテスター（エージェントが接続元プロセスを検証するための仕組み）。
- トラストバンドルの配布管理は行いません。バンドルは SPIRE エージェント（同じ Workload API）から取得され、バンドルフェデレーションはサーバー側で処理されます。
- `core.security.spiffe` はアイデンティティ、SVID、トラストバンドル、および Workload API クライアント型を提供します。HTTP および mTLS ワークロード向けの暗号学的 SVID 検証は、`core.security.jwt` および `core.security.x509` 上に構築された [`core.net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe)（`validate_jwt_svid` / `validate_jwt_svid_at` および `validate_x509_svid` / `validate_x509_svid_at`）に置かれています。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 型 — パース + 検証 |
| `core/security/spiffe/svid.vr` | `X509Svid`、`JwtSvid`、バンドル、レスポンス |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API クライアント |
| `core/security/spiffe/mod.vr` | 公開再エクスポート |

## 関連モジュール {#related-modules}

- [`core.net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe) — Weft HTTP ミドルウェア（`SpiffeAuthLayer`）、ならびに Ring 5 純粋 Verum 製 JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）および X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）暗号検証器。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — アイデンティティ証明書として `X509Svid` を、トラストルートとして `X509BundleSet` を消費します。
- [`core.security.secrets`](/ja/docs/stdlib/security/secrets) — アイデンティティに加えてシークレット（例: DB パスワード）が必要な場合は、シークレットストアから取得してください。

## 参考文献 {#references}

- [SPIFFE 仕様](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID 仕様](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID 仕様](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID 仕様](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE プロジェクト](https://spiffe.io/docs/latest/spire-about/)
