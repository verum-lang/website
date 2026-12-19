---
sidebar_position: 10
title: "spiffe — ワークロードアイデンティティ（SPIFFE / SPIRE）"
description: "SPIFFE ワークロードアイデンティティ — X.509-SVID、JWT-SVID、トラストバンドル、および SPIRE Workload API クライアント。"
locale: "ja"
canonicalId: "stdlib/security/spiffe"
canonicalSha256: "370a0107f26d36be"
slug: "/ja/docs/stdlib/security/spiffe"
---

# `core.security.spiffe` — ワークロードアイデンティティ {#core-security-spiffe-workload-identity}

:::caution{title="このビルドでは Workload API クライアントにバックエンドがありません"}

`core.security.spiffe.workload_api` は、このビルドでは実装されていないランタイム組込み関数を通じて SPIFFE Workload API にアクセスします — `connect`、`fetch_jwt_svid`、`fetch_x509_svid` およびその兄弟関数はそれぞれ単一の `@intrinsic("verum.spiffe.…")` 呼び出しであり、これらのキーは凍結された未実装セットに含まれています。ソケットが開かれる前に、呼び出しはそこでそのキー名を伴うパニックで停止します。

実行ではなくコード読解としてお読みください。このクライアントは `async` でありランタイムを必要とするため、ここで検証されているのは各メソッド本体の形状であり、実行記録ではありません。パニックの形式は兄弟ファミリで計測されたものと同じです — [`pq`](/ja/docs/stdlib/security/pq) を参照してください。

**現在動作する機能:** SPIFFE ID およびトラストドメイン型、それらのパースおよび検証ルール、ならびに SVID の形状は通常の Verum コードであり、文書どおりに動作します。

この注記は、`verum.spiffe.*` 組込み関数が実装された時点で解消されます。

:::


## SPIFFE とは何か、なぜ重要なのか {#what-is-spiffe-and-why-does-it-matter}

**Secure Production Identity Framework For Everyone**（SPIFFE）は、「このワークロードのアイデンティティは何か？」という一見単純な問いに対する業界標準の答えです。

クラウドネイティブなデプロイ環境では、IP アドレスベースのファイアウォール、長寿命のサービスアカウント、手動管理証明書による相互 TLS といった従来のモデルは、大規模環境で破綻します：

- Pod は一時的であり、その IP は頻繁に入れ替わります。
- Kubernetes のサービスアカウントにはクラスタローカルのスコープしか付与できません。
- 手動での証明書ローテーションはミスが起きやすく、証明書の有効期限切れによる障害はよく知られています（Microsoft Azure、Slack、GitHub など）。
- マルチクラスタ、マルチクラウドのフリートには統一されたアイデンティティ名前空間が必要です。

SPIFFE はこれを次の要素で解決します：

1. **SPIFFE ID** — インフラストラクチャ全体でワークロードを一様に命名する URI：`spiffe://<trust-domain>/<path>`。
2. **SVID** — ID を証明する暗号学的クレデンシャル。X.509-SVID（証明書）と JWT-SVID（ベアラー・トークン）の 2 種類があります。
3. **Workload API** — 短寿命の SVID を配布し自動的にローテーションするローカルの Unix ドメインソケットエージェント（通常は [SPIRE](https://spiffe.io/docs/latest/spire-about/)）。
4. **トラストバンドル（Trust bundles）** — ピアワークロードからの SVID を検証するために使用する公開鍵群。

### 3 つの約束 {#the-three-part-promise}

1. **短寿命クレデンシャル** — SVID の有効期間は通常 1 時間で、30 分経過時点でローテーションされます。漏洩した鍵はすぐに無効化されます。
2. **アンビエント権限の排除（Zero ambient authority）** — アイデンティティを必要とするプロセスは、ローカルの Workload API ソケットに接続し、カーネルによって証明されたアイデンティティ（UID、実行ファイルパス、K8s Pod メタデータ）を提示しなければなりません。その上でエージェントが SVID を発行します。
3. **クロスプラットフォーム** — アイデンティティは K8s クラスタ、VM、ベアメタル、サーバーレス間でフェデレーションできます。プロトコルは 1 つであり、`spiffe://prod/service` はワークロードが AWS EKS、GKE、VM、あるいはベアメタルラックのどこで動作しているかに関わらず安定した意味を持ちます。

## Verum での統合 {#verum-s-integration}

`core/security/spiffe/` 配下の 3 つのファイルで構成されます：

| ファイル | 役割 |
|---|---|
| `id.vr` | `SpiffeId` 型 — `spiffe://...` URI のパース、検証、レンダリング |
| `svid.vr` | `X509Svid`、`JwtSvid`、トラストバンドル — 型付きクレデンシャル + 検証器状態 |
| `workload_api.vr` | SPIRE Workload API クライアント — SVID の取得、ローテーション更新のストリーム受信 |

さらに上位層の Weft ミドルウェア（[`net/weft/spiffe.vr`](/ja/docs/stdlib/net/weft/overview) — このサブツリー外）があり、これらを HTTP 認証レイヤーへとラップします。

---

## `SpiffeId` — アイデンティティ {#spiffeid-the-identity}

### 形状 {#shape}

```verum
mount core.security.spiffe.id.{SpiffeId, SpiffeIdError};

public type SpiffeId is {
    trust_domain: Text,        // DNS 風、例: "prod.example.com"
    path: Text,                 // パスコンポーネント、例: "/ns/team/sa/billing"
};
```

SPIFFE ID URI は次のようになります：

```
spiffe://prod.example.com/ns/billing/sa/api-gateway
       \__________________/\____________________/
          トラストドメイン           パス
```

### API {#api}

```verum
implement SpiffeId {
    // 構築
    pub fn new(trust_domain: Text, path: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn from_trust_domain(trust_domain: Text) -> Result<SpiffeId, SpiffeIdError>;
    pub fn parse(input: &Text) -> Result<SpiffeId, SpiffeIdError>;

    // アクセサ
    pub fn trust_domain(&self) -> &Text;
    pub fn path(&self) -> &Text;
    pub fn is_trust_domain_id(&self) -> Bool;   // パスコンポーネントがない場合のみ true

    // レンダリング
    pub fn to_uri(&self) -> Text;               // "spiffe://td/path"

    // クエリ
    pub fn is_member_of(&self, trust_domain: &Text) -> Bool;
}
```

### 検証ルール（SPIFFE 仕様より） {#validation-rules-from-the-spiffe-spec}

トラストドメイン：

- 1–255 バイト。
- `a-z`、`0-9`、`-`、`.`、`_` のみ使用可能。
- 大文字・小文字を区別しませんが、正規形式は小文字。
- 先頭 / 末尾のドット不可、連続する 2 つのドット不可。

パス：

- `/` で始まる（またはトラストドメインのみの ID の場合は空）。
- 各セグメントは URL セーフ：`a-z`、`A-Z`、`0-9`、`-`、`.`、`_`、`~`、sub-delims、`:`、`@`、`%`。
- 全長 ≤ 2048 バイト。

不正な入力は型付きエラーを返します：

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

2 種類あり、それぞれ対応する *トラストバンドル* 型を持ちます。

### `X509Svid` — 証明書ベース {#x509svid-certificate-based}

```verum
// svid.vr は独自の DER ブロブバリアントを定義するのではなく、TLS スタックの
// 証明書および鍵型を再利用します — 単一のパーサー、単一の監査。
mount core.net.tls.{Certificate, PrivateKey};

public type X509Svid is {
    /// リーフ証明書の URI SAN に束縛された SPIFFE ID。
    id: SpiffeId,
    /// リーフ証明書が先頭、続いて中間証明書チェーン。
    cert_chain: List<Certificate>,
    /// リーフ証明書の秘密鍵（通常は ECDSA-P256 または Ed25519）。
    /// 機密情報 — ドロップ時に消去すること。
    private_key: PrivateKey,
    /// リーフ証明書の NotAfter。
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
    /// このトラストドメインのピア SVID への署名を許可された CA 証明書。
    cas: List<Certificate>,
};

implement X509Bundle {
    pub fn new(trust_domain: Text, cas: List<Certificate>) -> X509Bundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn cas(&self) -> &List<Certificate>;
}

public type X509BundleSet is {
    /// トラストドメインごとに 1 エントリ — フェデレーション構成では複数、
    /// 単一ドメイン構成ではちょうど 1 つ保持します。
    bundles: List<X509Bundle>,
};
```

ユースケース — **証明書 SAN に SPIFFE ID を格納した相互 TLS**。TLS ハンドシェイクのクライアント証明書が `X509Svid` であり、サーバーは自身の `X509BundleSet` に対してそれを検証します。ピアのアイデンティティ = 検証済み証明書内の SPIFFE URI SAN です。

### `JwtSvid` — トークンベース {#jwtsvid-token-based}

```verum
public type JwtSvid is {
    /// サブジェクト SPIFFE ID（JWT の "sub" クレームのコピー）。
    id: SpiffeId,
    /// オーディエンスリスト — JWT の "aud" クレーム。
    audiences: List<Text>,
    /// コンパクトシリアライズ済み JWT（"header.payload.signature"）。
    token: Text,
    /// パース済みの "exp" クレーム。
    expires_at: Instant,
    /// 存在する場合、パース済みの "iat" クレーム。
    issued_at: Maybe<Instant>,
    /// 残りのクレーム（不透明 JSON パススルー）。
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
    /// 信頼された署名鍵の JWKS 形式 JSON（RFC 7517）。
    jwks: Text,
};

implement JwtBundle {
    pub fn new(trust_domain: Text, jwks: Text) -> JwtBundle;
    pub fn trust_domain(&self) -> &Text;
    pub fn jwks(&self) -> &Text;
}
```

ユースケース — mTLS が不便な場合（プロキシがクライアント証明書を取り除く場合やブラウザクライアントなど）における **サービス間認証用の HTTP `Authorization: Bearer ...`**。JWT は `sub` クレームに SPIFFE ID を運びます。

### バンドルセット {#bundle-sets}

`X509BundleSet` と `JwtBundleSet` はトラストドメインごとに 1 つのバンドルを保持します。通常、ワークロードは自身のトラストドメイン *および* 相互運用する任意のフェデレーション済みドメインのピアを検証する必要があります。

---

## Workload API クライアント — `core.security.spiffe.workload_api` {#workload-api-client-core-security-spiffe-workloadapi}

SPIRE Workload API はローカルエージェントとして動作し、Unix ドメインソケット（デフォルトでは `unix:/tmp/spire-agent/public/api.sock` または `unix:/run/spire/sockets/agent.sock`）上で待ち受けます。プロセスはこれに接続し、自動的にローテーションされる SVID とバンドルを受け取ります。

### ソケット検出 {#socket-discovery}

```verum
mount core.security.spiffe.workload_api.{
    endpoint_socket, WorkloadApiClient, WorkloadApiError,
    X509SvidStream, JwtBundlesStream,
};

public fn endpoint_socket() -> Result<Text, WorkloadApiError>;
```

SPIFFE 仕様に従ってソケットパスを解決します：

1. 環境変数 `SPIFFE_ENDPOINT_SOCKET`（最優先）。
2. デフォルトの OS パス（`/tmp/spire-agent/public/api.sock`）。
3. いずれも利用できない場合はエラー。

### クライアント {#client}

```verum
mount core.async.cancellation.{CancellationToken};

public type WorkloadApiClient is {
    socket_path: Text,
    handle: UInt64,
};

implement WorkloadApiClient {
    /// 環境変数またはデフォルトのソケットパスを使用して接続します。
    pub async fn connect() -> Result<WorkloadApiClient, WorkloadApiError>;

    /// 明示的な UDS パスへ接続します（テスト / 非標準デプロイ用）。
    pub async fn connect_to(socket_path: &Text)
        -> Result<WorkloadApiClient, WorkloadApiError>;

    pub fn socket_path(&self) -> &Text;

    /// 単発の X.509-SVID 取得。ローテーション対応アプリでは、ローテーションごとに
    /// 更新を生成する `x509_svid_stream` を使用してください。
    pub async fn fetch_x509_svid(&self)
        -> Result<X509SvidResponse, WorkloadApiError>;

    /// X.509-SVID のストリーミング更新。ローテーションおよびトラストバンドル変更のたびに
    /// 値を生成します。キャンセルには `token` に従います。
    pub fn x509_svid_stream(&self, token: &CancellationToken) -> X509SvidStream;

    /// 指定されたオーディエンス向けに署名済み JWT-SVID を取得します。`subject` は
    /// オプションであり、省略するとエージェントはこのワークロードのデフォルト
    /// アイデンティティを選択します。
    pub async fn fetch_jwt_svid(
        &self,
        audiences: &[Text],
        subject: Maybe<&SpiffeId>,
    ) -> Result<JwtSvidResponse, WorkloadApiError>;

    /// JWT トラストバンドルの更新をストリーム受信します。
    pub fn jwt_bundles_stream(&self, token: &CancellationToken) -> JwtBundlesStream;

    /// エージェント自身のバンドルを使用して指定されたオーディエンスに対する JWT-SVID を
    /// 検証します — 自前でバンドルを管理したくない場合に便利です。
    pub async fn validate_jwt_svid(
        &self,
        audience: &Text,
        token: &Text,
    ) -> Result<JwtSvid, WorkloadApiError>;

    pub async fn close(&self) -> Result<(), WorkloadApiError>;
}
```

`X509SvidStream` と `JwtBundlesStream` はどちらも [`Stream`](/ja/docs/stdlib/async#stream) および [`AsyncIterator`](/ja/docs/stdlib/async#stream) を実装しているため、`.poll_next(cx)` または `for await item in stream { ... }` のいずれでも使用できます。

### エラー {#errors}

```verum
public type WorkloadApiError is
    | NoEndpointConfigured              // SPIFFE_ENDPOINT_SOCKET 未設定・空、かつデフォルトなし
    | ConnectFailed(UnixError)          // ソケット接続失敗
    | HandshakeFailed(Text)             // gRPC ハンドシェイク / TLS エラー
    | RpcError { code: Int, message: Text }
    | ResponseMalformed(Text)
    | SvidParseError(SpiffeIdError)     // 返却された SVID 内の不正な SPIFFE ID
    | NoIdentityAvailable               // エージェントにこのワークロード用の SVID がない
    | Cancelled                          // キャンセルトークンが発火
    | Closed;                            // クライアントはすでにクローズ済み
```

### クイック例 — SVID を 1 回取得する {#quick-example-fetch-an-svid-once}

```verum
mount core.security.spiffe.workload_api.{WorkloadApiClient};

async fn get_my_identity() -> Result<(), Error> {
    // connect() は SPIFFE_ENDPOINT_SOCKET 環境変数を自動解決するか、
    // デフォルトパスへフォールバックします。
    let client = WorkloadApiClient.connect().await?;
    let resp = client.fetch_x509_svid().await?;

    let me = &resp.svids[0];
    print(f"I am: {me.id().to_uri()}");
    print(f"My cert expires at: {me.expires_at()}");
    Ok(())
}
```

### クイック例 — 自動ローテーション {#quick-example-rotate-automatically}

```verum
mount core.async.task;
mount core.async.cancellation.{CancellationToken};

async fn run_with_rotation(mut app_tls_config: TlsConfig) {
    let token = CancellationToken.new();
    let client = WorkloadApiClient.connect().await.unwrap();

    // ストリームは SPIRE がローテーションするたびに新しい SVID を生成します。
    let mut stream = client.x509_svid_stream(&token);

    // 新しい SVID が届くたびに TLS 設定をリロードするバックグラウンドタスク。
    // ストリームをクリーンに終了するには `token` をキャンセルします。
    task.spawn(async move {
        for await update in stream {
            match update {
                Ok(resp) => reload_tls(&mut app_tls_config, &resp.svids[0]),
                Err(e)   => log_error(&f"SVID stream error: {e}"),
            }
        }
    });

    // アプリケーション本体を実行...
}
```

これは [`net/weft/spiffe.vr`](/ja/docs/stdlib/net/weft/overview) の `SpiffeAuthLayer` および `SpiffeClientTransport` の背後にあるパターンです。これらはバックグラウンドで SVID ストリームを管理し、新しいクレデンシャルを TLS スタックへ渡します。

---

## デプロイパターン {#deployment-patterns}

### SPIFFE を用いた mTLS（サービス間通信） {#mtls-with-spiffe-service-to-service}

```
     ┌───────────┐   ┌────────────┐   ┌───────────┐
     │ Service A │   │   SPIRE    │   │ Service B │
     │           │   │ エージェント│   │           │
     └─────┬─────┘   └─────┬──────┘   └─────┬─────┘
           │ attach()       │                │ attach()
           ▼                ▼                ▼
       X509Svid       （30 分ごとに          X509Svid
      （バンドル）     ローテーション）     （バンドル）
                                          
       A が B と TLS で通信:
         ハンドシェイク: A は自身の X509Svid（クライアント証明書）を提示
                         B は自身のバンドルで検証
                         A は自身のバンドルで B の証明書を検証
         認可:           A は B の証明書 SAN 内の SPIFFE ID を許可リストと照合;
                         B も同様に相互検証
```

### JWT-SVID ベアラー・トークン {#jwt-svid-bearer-token}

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

1 つのトラストドメイン内のワークロードは、互いの SPIRE 発行済み SVID を暗黙的に信頼します。トラストドメインを跨いでフェデレーションするには *バンドル* を交換する必要があります。トラストドメイン管理者が自身のバンドルを公開し、ピアがそれをインポートすることでその SVID を信頼します。

無造作にトラストドメインを混在させないでください。`spiffe://staging/` と `spiffe://prod/` を作成してバンドルを共有することは、ステージングのワークロードに本番環境のアイデンティティを付与するのと同等です。

### SVID ローテーション {#svid-rotation}

バンドルのローテーションを取り込まないワークロードは、SVID の有効期限切れ時に障害を起こします。1 回だけ `fetch_*` して永久にキャッシュするのではなく、必ずストリームを購読してください。

### 秘密鍵の保護 {#private-key-protection}

`X509Svid.private_key` は機密情報です。決して次のことを行わないでください：

- ログに出力する。
- ワークロードの外部へ送信する。
- 暗号化せずにディスクへ書き込む。

ローカルの Unix ドメインソケット経由での SPIRE の配送は、鍵をプロセスメモリ内に留め、ディスクに一切触れないように設計されています。

ドロップ時のメモリ消去には [`zeroise`](/ja/docs/stdlib/subtle)（P1 計画中）を使用します。

### クロックスキュー {#clock-skew}

SVID の有効期限は絶対時刻です。時計が大きくずれたワークロードは、期限切れ証明書を過剰に使用し続ける（攻撃者の勝利）か、正当な SVID を拒否する（自身に対するサービス拒否）ことになります。NTP を運用し、5 分を超える時計のずれがある場合は起動を拒否してください。

### このモジュールが行わないこと {#what-this-module-doesn-t-do}

- SPIRE 自体は実行しません。SPIRE デプロイメント — サーバー（SVID を発行）、エージェント（このモジュールが通信するローカルソケット）、およびアテスタ（接続してきたプロセスをエージェントが検証する機構）が必要です。
- トラストバンドルの配布は管理しません。バンドルは SPIRE エージェント（同じ Workload API）から取得され、バンドルフェデレーションはサーバーレベルで処理されます。
- 上位層コードにおける標準 TLS 証明書検証の代替ではありません。独立した検証器としてではなく、`TlsConfig` の材料ソースとして使用してください。

---

## ファイルレイアウト {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/spiffe/id.vr` | `SpiffeId` 型 — パース + 検証 |
| `core/security/spiffe/svid.vr` | `X509Svid`、`JwtSvid`、バンドル、レスポンス |
| `core/security/spiffe/workload_api.vr` | SPIRE Workload API クライアント |
| `core/security/spiffe/mod.vr` | 公開再エクスポート |

## 関連モジュール {#related-modules}

- [`net.weft.spiffe`](/ja/docs/stdlib/net/weft/spiffe) — リクエストごとの SPIFFE 認証のためにこれらの型をラップする HTTP ミドルウェア。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — アイデンティティ証明書として `X509Svid`、トラストルートとして `X509BundleSet` を消費します。
- [`core.security.secrets`](/ja/docs/stdlib/security/secrets) — アイデンティティに加えてシークレット（DB パスワードなど）が必要な場合は、シークレットストアから取得してください。

## 参考文献 {#references}

- [SPIFFE specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE.md)
- [SPIFFE-ID specification](https://github.com/spiffe/spiffe/blob/main/standards/SPIFFE-ID.md)
- [X509-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/X509-SVID.md)
- [JWT-SVID specification](https://github.com/spiffe/spiffe/blob/main/standards/JWT-SVID.md)
- [SPIRE project](https://spiffe.io/docs/latest/spire-about/)
