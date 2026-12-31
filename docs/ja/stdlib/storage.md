---
sidebar_position: 27
title: storage
description: "バックエンド非依存のオブジェクトストレージサブシステム — ObjectStore プロトコル、メタデータとリクエストオプション、StorageError 分類体系、スレッドセーフな MemoryObjectStore アダプタ、および S3 互換 SigV4 クライアント。"
status: partial
status_detail: "ObjectStore プロトコル型、MemoryObjectStore インメモリアダプタ、S3 クライアントの振る舞い、および SigV4 署名ベクトルは core-tests/storage/{types,memory,s3/client,s3/signing} にわたりインタプリタ下でカバーされています。ライブのリモート S3 統合およびネイティブ AOT パリティは引き続き追跡中です。"
locale: "ja"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/ja/docs/stdlib/storage"
---

# `core.storage` — オブジェクトストレージ {#core-storage-object-storage}

`core.storage` は **Ring 5（domain）** においてバックエンド非依存のオブジェクトストレージインターフェースを提供し、シングルショットの `put`、`get`、`head`、`delete`、継続トークンによるページネーション付き `list`、バケット準備状態確認 `head_bucket`、およびローカルの有効期限付き `presign` をカバーしています。

アプリケーションコードは `ObjectStore` プロトコルに対して構成し、構築時に具象アダプタを選択します — ネットワーク不要でスレッドセーフな `MemoryObjectStore`（`core.storage.memory`、ルートから再エクスポート）、または AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2 などの S3 互換ゲートウェイ向けの `core.storage.s3` 内 `S3Client<C>` のいずれかを選べます。

プロトコル型、オプションコンストラクタ、および `MemoryObjectStore` はルートからマウントし（`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`）、S3 クライアントおよび署名プリミティブは `core.storage.s3` または `core.storage.s3.signing` からマウントします。

## クイックスタート {#quick-start}

### 純粋なオブジェクトオプションと S3 設定ビルダー（バケットなしで実行可能） {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### `S3Client` を用いたアップロード、ダウンロード、および署名付き URL 生成 {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. 起動時にバケットへの到達性と認証情報を検証する。
    store.head_bucket().await?;

    // 2. 新規作成のみの事前条件と大文字・小文字を区別しないユーザーメタデータでアップロードする。
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. 範囲指定ダウンロード（両端を含むバイトオフセット）。
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. 同期的なローカル SigV4 署名付き GET URL（15 分間有効）。
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### `list()` によるページネーション {#paginating-list}

`Maybe.None` が返されるまで `page.next_token` を `ListOptions.continuation_token` に戻して、プレフィックス配下の全ページを走査します：

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## オブジェクトストレージ API の選択 {#choosing-an-object-storage-api}

| 用途 | API | 注記 |
| --- | --- | --- |
| BLOB やプレフィックスを扱うバックエンド非依存のアプリケーションロジック | `ObjectStore` プロトコル（`put`、`get`、`head`、`delete`、`list`、`head_bucket`、`presign`） | ビジネスロジックを具体的なクラウドやテスト用アダプタから分離 |
| ネットワーク I/O を伴わない高速かつ決定論的な単体・統合テスト | `MemoryObjectStore`（`core.storage`） | `ObjectStore` の全サーフェスを実装するスレッドセーフなインメモリアダプタ |
| AWS S3、MinIO、Cloudflare R2、Backblaze B2、または Wasabi のバケット | `S3Client<C>`（`core.storage.s3.{s3_config, s3_client}`） | 純粋 Verum の HTTP + SigV4 署名；パス形式および仮想ホスト形式のエンドポイントに対応 |
| プロキシを介さない、期限付きのブラウザ／クライアント直接アップロードおよびダウンロード | `store.presign(&key, &presign_options_get(ttl))` | 明示的な TTL 上限を備えた同期的なローカル SigV4 URL 生成 |
| ローカルの POSIX／Windows ファイルや構造化されたリレーショナルテーブル | [`core.io`](/ja/docs/stdlib/io) / [`core.database`](/ja/docs/stdlib/database) | ローカルディスクにはファイルシステム I/O、トランザクション SQL データには Spindle を推奨 |

## モジュール構成 {#module-layout}

| モジュール | エクスポート |
| --- | --- |
| `core.storage` | `ObjectStore`、`MemoryObjectStore`、`StorageError`、`ObjectMetadata`、`UserMetadata`、各種オプション、`ListPage`、およびデフォルトコンストラクタのルート再エクスポート。 |
| `core.storage.types` | プロトコル定義、メタデータキャリア、検証済みオプションビルダー、および `StorageError`。 |
| `core.storage.memory` | `MemoryObjectStore` — スレッドセーフ（`Mutex`、`Send`、`Sync`）かつネットワーク不要な `ObjectStore` アダプタ。 |
| `core.storage.s3` | `S3Config`、`S3Client`、`s3_config`、`s3_client`、`sign_request`、`sigv4_presign`、および `AwsCredentials` の再エクスポート。 |
| `core.storage.s3.client` | `S3Config`、`S3Client<C: HttpClient>`、`s3_config`、`s3_client`、および `ObjectStore` 実装。 |
| `core.storage.s3.signing` | `SignedHeaders`、`sign_request`、`presign`、および再エクスポートされた `AwsCredentials`（`core.security.aws_credentials` 由来）。 |

## `ObjectStore` プロトコル {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign は同期的"}
`ObjectStore` の 6 つのメソッドはネットワーク I/O を行うため `async fn` であるのに対し、`presign` は**同期的**な `fn` です。ネットワーク往復なしで SHA-256 と HMAC-SHA-256 を用いてローカルで期限付き署名 URL を計算します。
:::

- `put` はバッファリングされた `List<Byte>` を単一のリクエストでアップロードします。
- `delete` はべき等であり、キーが存在しない場合でも成功します。
- `head_bucket` はバケットの存在と認証情報をプローブします（起動時の準備状態確認に適しています）。

## メタデータとリクエストオプション {#metadata-and-request-options}

### `UserMetadata` と `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` は `Eq` と `Debug` を導出しており（加えて手動の `Clone`）、ASCII 小文字ルックアップによってメタデータキーを正規化します：`insert("Owner", "a")` の後に `insert("OWNER", "b")` を呼び出すと、同じエントリが更新されます。

| 型 / メソッド | シグネチャ | 説明 |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | 大文字・小文字を区別しない空のメタデータマップを作成します。 |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | `name.to_ascii_lowercase()` の下に `value` を格納します。 |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | 大文字・小文字を区別しないルックアップを行います。 |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | 正規化されたキー・値マップを借用します。 |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | `content_length >= 0` を検証します（負の値は `StorageError.Backend` で拒否）。 |
| `ObjectMetadata` アクセサ | `key() -> &Text`、`content_length() -> Int`、`content_type() -> &Text`、`etag() -> &Text`、`last_modified() -> Maybe<Rfc3339Time>`、`user_metadata() -> &UserMetadata` | 格納されたメタデータフィールドを借用または読み取ります（`@derive(Eq, Clone, Debug)`）。サービス応答に更新タイムスタンプが含まれない場合（例：書き込み専用の `put`）、`last_modified()` は `Maybe.None` を返します。`etag` は不透明なバックエンドトークンとして扱ってください。 |

### オプション型とページネーション {#option-types-and-pagination}

| 型 | コンストラクタ / メソッド | フィールドと制約 |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | 公開 `content_type`（デフォルト `"application/octet-stream"`）、`user_metadata`、`if_none_match: Bool`（新規作成のみ `If-None-Match: *`）、`if_match_etag: Maybe<Text>`（楽観的並行性上書き）。 |
| `GetOptions` | `get_options_default()`、`with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`、`byte_range(&self) -> Maybe<(Int, Int)>` | 非公開 `range`（`0 <= start <= end_inclusive` を要求、違反時は `InvalidOptions`）；公開 `if_none_match: Maybe<Text>`。 |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`、`max_keys(&self) -> Int` | 公開 `prefix: Maybe<Text>`、`delimiter: Maybe<Text>`、`continuation_token: Maybe<Text>`；非公開 `max_keys: Int { >= 1, <= 1000 }`（範囲外は `InvalidOptions` を返す）。 |
| `ListPage` | *（レコードリテラル）* | 公開 `objects: List<ObjectMetadata>`、`common_prefixes: List<Text>`、`next_token: Maybe<Text>`（一覧取得完了時は `Maybe.None`）。 |
| `PresignMethod` | `Get`、`Put`、`Head`、`Delete` | `@derive(Eq, Clone, Debug)`。 |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`、`presign_options_get(expires_seconds: Int)`、`expires_seconds(&self) -> Int` | 公開 `method: PresignMethod`、`extra_query: Map<Text, Text>`；非公開 `expires_seconds: Int { >= 1, <= 604800 }`（1 秒から 7 日間）。 |

ページネーションでは `previous.next_token` を次の `ListOptions` へ直接引き継ぎます：

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## エラー分類体系 {#error-taxonomy}

`StorageError` は `Display`、`Debug`、`Clone`、`PartialEq`、および `Eq`（バリアントとペイロードにわたる構造的等価性）を実装しています：

| バリアント | ペイロード | 意味 |
| --- | --- | --- |
| `NotFound` | `(Text)` | オブジェクトまたはバケットが存在しない（`get`、`head`、`head_bucket` における S3 HTTP 404）。 |
| `AccessDenied` | `(Text)` | 認可または認証情報の失敗（`put`、`head_bucket` における S3 HTTP 403）。 |
| `Network` | `(Text)` | トランスポートまたは `HttpClient` の失敗。 |
| `InvalidKey` | `(Text)` | キーがバックエンドの命名制約に違反している。 |
| `InvalidOptions` | `(Text)` | 無効なバイト範囲、`max_keys`、`expires_seconds`、エンドポイント URL、またはバケット名。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | ペイロードがバックエンドの単一リクエスト上限を超過。 |
| `Conflict` | `(Text)` | 事前条件の失敗（条件付き `put` における S3 HTTP 409 または 412）。 |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | 整合性ダイジェストの不一致。 |
| `Backend` | `(Text)` | マッピングされていない HTTP エラー、署名失敗、負の長さ、または不正な XML レスポンス。 |

## インメモリアダプタ（`core.storage.memory`） {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` は、単一プロセス内ストレージ、ローカル開発、およびジェネリックな `S: ObjectStore` コードの決定論的オフラインテスト向けに、スレッドセーフ（`Mutex`、`Send`、`Sync`）でネットワーク不要な `ObjectStore` アダプタを提供します。

- **事前条件と ETag:** `put` は空のキーを `StorageError.InvalidKey` で拒否し、`if_none_match`（新規作成のみ）および `if_match_etag`（楽観的並行性）を `StorageError.Conflict` で強制し、決定論的な SHA-256 16 進数 ETag を計算し、UTC の `Rfc3339Time` による `last_modified` タイムスタンプを記録し、大文字・小文字を区別しない `UserMetadata` を保持します。
- **範囲指定と条件付き GET:** `get` は条件付き `if_none_match`（ETag が一致する場合に `Conflict`）および RFC 7233 の両端を含むバイト範囲（`with_range(start, end_inclusive)`）を強制し、`ObjectMetadata.content_length()` にはオブジェクト全体の長さを報告します。
- **ページネーションと階層構造:** `list` は辞書順でキーを返し、`prefix` をサポートし、`delimiter` 配下の階層プレフィックスを重複排除した `common_prefixes` に集約し、`max_keys` および `continuation_token` / `next_token` でページネーションします。
- **署名付き URL とライフサイクル:** `presign` は `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>`（およびソート済み `extra_query` パラメータ）を同期的に生成します。便利なメソッドとして `MemoryObjectStore.new()`（`Default`）、`MemoryObjectStore.with_bucket(name)`、`bucket(&self)`、`len(&self)`、`is_empty(&self)`、`total_bytes(&self)`、`clear(&self)`、および `Debug` を備えています。

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## S3 互換アダプタと SigV4（`core.storage.s3`） {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`、`S3Client`、および `AwsCredentials` {#s3config-s3client-and-awscredentials}

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | 長期 IAM 認証情報（`Debug` は `"AwsCredentials([redacted])"` を出力）。 |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | STS / IRSA / IMDSv2 セッショントークン（`x-amz-security-token`）を付与。 |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | アクセスキー ID を借用。 |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | デフォルトで仮想ホスト形式のアドレッシング（`<bucket>.<authority>`）を用いる S3 設定を構築。 |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | MinIO や S3 ゲートウェイ向けのパス形式アドレッシング（`<endpoint>/<bucket>/<key>`）を有効化。 |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | `http` によって裏付けられた `ObjectStore` アダプタを構築。 |

オブジェクトキーは生のテキストとして渡されます：`S3Client` は UTF-8 バイト列を 1 回だけパーセントエンコードし、`/` セパレータを保持し、リテラルな `%` を `%25` としてエンコードし、送信リクエスト URL と SigV4 署名の双方にまったく同じオーソリティと正規パスを適用します。アップロード時には `UserMetadata` エントリが `x-amz-meta-` ヘッダプレフィックス付きで送信され、`get` と `head` の際には `x-amz-meta-*` レスポンスヘッダがプレフィックスを除去して `ObjectMetadata.user_metadata()` へ復元されます。

レスポンスメタデータは権威あるサービス側の値を保持します：`Last-Modified` ヘッダは RFC 9110/7231 IMF-fixdate タイムスタンプとして厳密にパースされます（不正な日付は `StorageError.Backend` で拒否され、書き込み専用の `put` レスポンスなどヘッダが存在しない場合はローカルの壁時計時刻を捏造することなく `Maybe.None` を返します）。`head` は有効な `Content-Length` ヘッダを必須とするため、長さの欠如は 0 バイトのオブジェクトと区別され、範囲指定の `206 Partial Content` `get` レスポンスは `Content-Range` をパースしてスライス長ではなくオブジェクト全体の長さを報告します。

### 低レベル AWS Signature V4 署名（`core.storage.s3.signing`） {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

`ObjectStore` 以外のカスタム AWS REST リクエストには、SigV4 ヘルパーを直接呼び出します（AWS の [ヘッダ認証](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) および [クエリ認証](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html) テストベクトルに対して検証済み）：

| 項目 | シグネチャ | 注記 |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | `req_headers` 内の小文字の `"host"` エントリと UTC `YYYYMMDDTHHMMSSZ` タイムスタンプが必要。`authorization`、`x-amz-date`、`x-amz-content-sha256`、および任意の `x-amz-security-token` を生成。 |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`、`fn apply_to(&self, target: &mut Map<Text, Text>)` | 署名済みヘッダを検査または送信ヘッダマップへマージ。 |
| `presign` *（`core.storage.s3` で `sigv4_presign` として再エクスポート）* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | `1..=604800` 秒間有効な SigV4 クエリパラメータ（`UNSIGNED-PAYLOAD`、署名 `host`）を計算。 |

## 現在の制限事項 {#current-limitations}

- **シングルショット `put`:** `S3Client.put` は `List<Byte>` 全体を単一の HTTP `PUT` でバッファリングします。マルチパートアップロードは実装されていません。

## ステータス {#status}

| ファイル | ステータス | 注記 |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`、`PresignMethod`、`ObjectMetadata`、およびオプション検証をインタプリタ下でカバー。 |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — 事前条件、SHA-256 ETag、バイト範囲、プレフィックス/デリミタによるページネーション、および署名付き URL 生成にわたり、スレッドセーフなインメモリ `ObjectStore` アダプタをインタプリタ下でカバー。 |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — SigV4 ヘッダ、署名付き GET、STS セッション PUT、および不正入力ベクトルをインタプリタ下でカバー。 |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — S3 ターゲットアドレッシング、キーエンコーディング、リクエスト署名、および `ObjectStore` アダプタの振る舞いをインタプリタ下でカバー。 |

## 新規バックエンド向けのアダプタ契約 {#adapter-contract-for-new-backends}

1. アダプタを `core/storage/<backend>/` 配下に `mod.vr` とともに配置し、`ObjectStore` を実装します。
2. ネイティブサービスのエラーを `StorageError` バリアントにマッピングし、マッピング不能なエラーは握りつぶさずに `StorageError.Backend(msg)` を使用します。
3. `ListPage.next_token` を介した継続ベースのページネーションを維持します（`list()` 呼び出しあたりバックエンドへの list 呼び出しは 1 回 — バケット全体をメモリにバッファリングしないでください）。
4. バックエンドスタブに対して成功応答とエラー応答の双方を検証する回帰スイートを `core-tests/storage/<backend>/` 配下に追加します。

## 関連項目 {#see-also}

- [`core.net`](/ja/docs/stdlib/net) — `HttpClient`、`Request`、`Response`、および URL パーセントエンコーディング。
- [`core.security`](/ja/docs/stdlib/security) — `AwsCredentials` および暗号プリミティブ。
- [`core.time`](/ja/docs/stdlib/time) — `Rfc3339Time` パースおよび ISO 8601 基本フォーマット。
- [`core.cache`](/ja/docs/stdlib/cache) — 同じアダプタ規律を共有するキャッシュプロトコル。
- [`core.search`](/ja/docs/stdlib/search) — 同じアダプタ規律を共有する検索プロトコル。
