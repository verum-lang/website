---
sidebar_position: 27
title: storage
description: 抽象オブジェクトストアサブシステム — ObjectStore プロトコルと具象アダプタ（現在は S3 互換、将来は GCS / Azure Blob / ローカルファイルシステムに対応予定）。
status: regression-only
locale: "ja"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/ja/docs/stdlib/storage"
---

# `core.storage` — 抽象オブジェクトストレージサブシステム {#core-storage-abstract-object-storage-subsystem}

`core.storage` はバックエンド非依存のオブジェクトストアインターフェース（S3 スタイルの get / put / head / delete / list / presign）を提供します。利用側は `ObjectStore` プロトコルに対してプログラミングし、構築時に具象アダプタを選択します。

`core.cache` や `core.search` と同じコンポジション規律に従っています。プロトコルレベルの関心事（オブジェクトメタデータ、エラー、オプション）は `types.vr` に配置され、アダプタはエンジン固有のコードに委譲します（`core.storage.s3` は AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2 などの任意の S3 互換バックエンド向け。将来的には GCS、Azure Blob、ローカルファイルシステム向けアダプタも予定）。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート |
| `types.vr` | `ObjectStore` プロトコル + メタデータ / エラー / オプションモデル |
| `s3/` | S3 互換アダプタ（AWS sigv4、MinIO、R2、Wasabi、B2） |

## オブジェクトメタデータとリクエストオプション {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)` は `Result<ObjectMetadata, StorageError>` を返します。バックエンドは 0 以上のバイト数と `Rfc3339Time` の更新時刻を提供します。呼び出し側は `content_length()` と `last_modified()` でそれらを読み取ります。その他のアクセサは `key()`、`content_type()`、`etag()`、および `user_metadata()` です。ETag はバックエンドから提供される不透明な値として扱ってください。

S3 の一覧取得（listing）はサービスからサイズと更新時刻を読み取ります。PUT、GET、および HEAD は現在、クライアントの時計を更新時刻として報告します。範囲指定の GET はレスポンスボディのバイト数を報告します。HEAD はサービスが Content-Length を省略した場合に 0 を報告します。

`UserMetadata` は ASCII の大文字・小文字を区別しない名前でテキスト値を格納します。`insert("Owner", "first")` と `insert("OWNER", "second")` は同じエントリを指します。検索には `get(&name)` を、読み取り専用の反復処理には `as_map()` を使用してください。S3 アダプタはアップロード時に `x-amz-meta-` プレフィックスを付与します。

| リクエスト | 構築と制約 |
|---|---|
| PUT | `put_options_default()` は `application/octet-stream` を選択します。`content_type`、`user_metadata`、新規作成専用書き込みのための `if_none_match`、または条件付き上書きのための `if_match_etag` を設定できます。 |
| GET | `get_options_default()` はオブジェクト全体を取得します。`with_range(start, end_inclusive)` は `0 <= start <= end_inclusive` を受け付け、`Result` を返します。`byte_range()` で範囲を読み取り、ETag 条件には `if_none_match` を設定します。 |
| LIST | `ListOptions.new(max_keys)` は 1 から 1000 までを受け付けます。オプションフィールドは `prefix`、`delimiter`、および `continuation_token` です。`max_keys()` で上限を読み戻します。 |
| Presign | `PresignOptions.new(method, expires_seconds)` は 1 から 604800 秒までを受け付けます。メソッドは `Get`、`Put`、`Head`、`Delete` です。`presign_options_get(seconds)` は GET に対して同じ検証済み結果を返します。クエリの上書きは `extra_query` に指定します。 |

`ListPage.objects` にはオブジェクトメタデータが含まれ、`ListPage.common_prefixes` には区切り文字（delimiter）でグループ化された結果が含まれます。次回の呼び出しには不透明な `next_token` をそのまま渡してください。`None` で一覧取得が終了します。

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## ストレージエラー {#storage-errors}

`StorageError.InvalidOptions` は不正な範囲、ページサイズ、または有効期限が拒否された理由を保持します。アダプタから負のオブジェクト長が返された場合は `StorageError.Backend` になります。その他のバリアントは `NotFound`、`AccessDenied`、`Network`、`InvalidKey`、`TooLarge { size, limit }`、`Conflict`、および `ChecksumMismatch { expected, computed }` です。S3 は条件付き PUT における HTTP 409 および 412 を `Conflict` にマッピングします。

## `ObjectStore` プロトコル {#objectstore-protocol}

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

`put` は単一のリクエストで `List<Byte>` をバッファリングします。`delete` は S3 上で冪等です。`head_bucket` はバケットレベルの準備完了確認リクエストを発行します。`presign` は SHA-256 と HMAC-SHA-256 を使用してローカルで期限付き URL を計算します。

`s3_config(endpoint, region, bucket, credentials)` と `s3_client(config, http)` で S3 クライアントを構築します。デフォルトではバケットをホスト名に配置します。ゲートウェイ向けにバケットをパスに配置する場合は `config.with_path_style(true)` を使用してください。オブジェクトキーは生のテキストです。クライアントはその UTF-8 バイト列をエンコードし、スラッシュを保持したまま、得られたパスとオーソリティを URL とその署名の両方に使用します。キー内のリテラルなパーセント記号は `%25` としてエンコードされます。トランスポート設定は渡された `HttpClient` に属します。

カスタムリクエスト用には、`core.storage.s3.signing.sign_request` が `SignedHeaders` を返します。検査には `as_map()` を、付与には `apply_to(&mut headers)` を使用してください。小文字の `host` ヘッダと `YYYYMMDDTHHMMSSZ` 形式の UTC タイムスタンプを指定します。`AwsCredentials.new(id, secret)` がクレデンシャルを構築します。`with_session_token(token)` は署名入力に STS トークンを追加します。ヘッダ署名およびクエリ署名は公開されている S3 の例に対して検証されています。[ヘッダの例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)および[クエリの例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html)を参照してください。

## ステータス {#status}

| ファイル | ステータス | 備考 |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — 公開構築 API、メタデータ検索、ページネーション、および不正入力を検証済み。 |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — ヘッダおよび事前署名 GET ベクタ、セッション署名付きバイナリ PUT、不正署名入力のテストあり。インベントリステータスは `unverified`。 |

## 新規バックエンド用アダプタ契約 {#adapter-contract-for-new-backends}

1. `core/storage/<backend>/` を作成し、`mod.vr` を配置します。
2. `<Backend>Adapter` に対して `ObjectStore` を実装します。
3. バックエンド固有のエラーを `StorageError` バリアントにマッピングします。マッピングできないケースには `StorageError.Backend(msg)` を使用し、決して黙って握りつぶさないでください。
4. `ListPage.next_token` を介して継続ベースのページネーションを公開し、`list()` 呼び出し 1 回につきバックエンドの list 呼び出しを 1 回だけ実行します。キーセット全体をサーバー側でバッファリングしては**なりません**。
5. `core-tests/storage/<backend>/` 配下にリグレッションテストを追加し、成功レスポンスとサービスエラーの両方を返すバックエンドスタブに対してプロトコルサーフェス全体を検証します。
