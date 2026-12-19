---
sidebar_position: 27
title: "storage"
description: "抽象オブジェクトストアサブシステム — ObjectStore プロトコル + 具象アダプタ（現在は S3 互換、将来的に GCS / Azure Blob / ローカルファイルシステムに対応予定）。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/storage"
canonicalSha256: "fa6f7ba4655c41ed"
slug: "/ja/docs/stdlib/storage"
---

# `core.storage` — 抽象オブジェクトストレージサブシステム {#core-storage-abstract-object-storage-subsystem}

`core.storage` は、バックエンド非依存のオブジェクトストアインターフェース（S3 スタイルの get / put / head / delete / list / presign）を提供します。利用者は `ObjectStore` プロトコルに対してプログラムを記述し、構築時に具象アダプタを選択します。

`core.cache` および `core.search` と同じ合成規律に従い、プロトコルレベルの関心事（オブジェクトメタデータ、エラー、オプション）は `types.vr` に配置され、アダプタはエンジン固有のコードへ委譲します（AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2 など任意の S3 互換バックエンド向けの `core.storage.s3`、および将来的な GCS、Azure Blob、ローカルファイルシステム向けアダプタ）。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート |
| `types.vr` | `ObjectStore` プロトコル + Metadata / Error / Options モデル |
| `s3/` | S3 互換アダプタ（AWS SigV4、MinIO、R2、Wasabi、B2） |

## オブジェクトメタデータとリクエストオプション {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)` は `Result<ObjectMetadata, StorageError>` を返します。バックエンドは 0 以上のバイト数と `Rfc3339Time` の更新時刻を提供します。呼び出し元は `content_length()` と `last_modified()` でこれらを読み取ります。その他のアクセサは `key()`、`content_type()`、`etag()`、および `user_metadata()` です。ETag はバックエンドが提供する不透明な値として扱ってください。

S3 の一覧取得（listing）はサービスからサイズと更新時刻を読み取ります。PUT、GET、および HEAD は現在、更新時刻としてクライアントクロックを報告します。レンジ指定の GET はレスポンスボディのバイト数を報告します。HEAD はサービスが Content-Length を省略した場合に 0 を報告します。

`UserMetadata` は ASCII 大文字・小文字を区別しない名前でテキスト値を格納します。`insert("Owner", "first")` と `insert("OWNER", "second")` は同じエントリを参照します。参照には `get(&name)` を、読み取り専用イテレーションには `as_map()` を使用してください。S3 アダプタはアップロード時に `x-amz-meta-` プレフィックスを付与します。

| リクエスト | 構築と制約 |
|---|---|
| PUT | `put_options_default()` は `application/octet-stream` を選択します。`content_type`、`user_metadata`、新規作成専用書き込み用の `if_none_match`、または条件付き上書き用の `if_match_etag` を設定します。 |
| GET | `get_options_default()` はオブジェクト全体を要求します。`with_range(start, end_inclusive)` は `0 <= start <= end_inclusive` を受け入れ、`Result` を返します。`byte_range()` で範囲を読み取り、ETag 条件には `if_none_match` を設定します。 |
| LIST | `ListOptions.new(max_keys)` は 1 から 1000 までを受け入れます。オプションフィールドは `prefix`、`delimiter`、および `continuation_token` です。`max_keys()` で上限を読み戻せます。 |
| Presign | `PresignOptions.new(method, expires_seconds)` は 1 から 604800 秒までを受け入れます。メソッドは `Get`、`Put`、`Head`、および `Delete` です。`presign_options_get(seconds)` は GET に対して同じ検証済み結果を返します。クエリ上書きは `extra_query` に指定します。 |

`ListPage.objects` にはオブジェクトメタデータが格納され、`ListPage.common_prefixes` には区切り文字によって選択されたグループが格納されます。次の呼び出しでは不透明な `next_token` を渡してください。`None` で一覧取得が終了します。

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## ストレージエラー {#storage-errors}

`StorageError.InvalidOptions` は無効な範囲、ページサイズ、または有効期限が拒否された理由を保持します。アダプタからの負のオブジェクト長は `StorageError.Backend` を生成します。その他のケースは `NotFound`、`AccessDenied`、`Network`、`InvalidKey`、`TooLarge { size, limit }`、`Conflict`、および `ChecksumMismatch { expected, computed }` です。S3 は条件付き PUT における HTTP 409 および 412 を `Conflict` にマッピングします。

## ObjectStore プロトコル {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` は単一のリクエスト内で `List<Byte>` をバッファリングします。`delete` は S3 上で冪等です。`head_bucket` はバケットレベルの準備状態確認リクエストを発行します。`presign` は SHA-256 と HMAC-SHA-256 を用いてローカルで期限付き URL を計算します。

`s3_config(endpoint, region, bucket, credentials)` と `s3_client(config, http)` で S3 クライアントを構築します。デフォルトではバケットがホスト名に配置されます。ゲートウェイ向けにバケットをパスに配置するには `config.with_path_style(true)` を使用してください。オブジェクトキーは生のテキストです。クライアントはその UTF-8 バイト列をエンコードし、スラッシュを保持したうえで、得られたパスとオーソリティを URL と署名の両方に使用します。キー内のリテラルなパーセント記号は `%25` としてエンコードされます。トランスポート設定は渡された `HttpClient` に属します。

カスタムリクエスト用には、`core.storage.s3.signing.sign_request` が `SignedHeaders` を返します。検査には `as_map()` を、付与には `apply_to(&mut headers)` を使用してください。小文字の `host` ヘッダーと `YYYYMMDDTHHMMSSZ` 形式の UTC タイムスタンプを指定してください。`AwsCredentials.new(id, secret)` が認証情報を構築します。`with_session_token(token)` は署名入力に STS トークンを追加します。ヘッダー署名およびクエリ署名は公開されている S3 サンプルに対して検証されています。[ヘッダーの例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) および [クエリの例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html)。

## ステータス {#status}

| ファイル | ステータス | 注記 |
|---|---|---|
| `types.vr` | **regression-only** | 公開構築、メタデータ検索、ページネーション、および無効入力を検証済み。 |
| `s3/signing.vr` | **regression-only** | ヘッダーおよび署名付き GET ベクタ、セッション署名付きバイナリ PUT、および無効な署名入力。 |

## 新規バックエンド向けアダプタ契約 {#adapter-contract-for-new-backends}

1. `mod.vr` を含む `core/storage/<backend>/` を追加する。
2. `<Backend>Adapter` に対して `ObjectStore` を実装する。
3. バックエンド固有のエラーを `StorageError` バリアントへマッピングする。マッピング不能なケースには `StorageError.Backend(msg)` を使用し、決して黙って握りつぶさない。
4. `ListPage.next_token` を通じて継続トークンベースのページネーションを提供する。`list()` 呼び出し 1 回につきバックエンドの list 呼び出しを 1 回だけ行う。キーセット全体をサーバー側でバッファリングしてはならない。
5. 成功レスポンスとサービスエラーの両方を返すバックエンドスタブに対してプロトコルサーフェス全体をテストする回帰テストを `core-tests/storage/<backend>/` 配下に追加する。
