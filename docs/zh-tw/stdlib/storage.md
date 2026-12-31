---
sidebar_position: 27
title: "storage — 物件儲存"
description: "與後端無關的物件儲存子系統 — ObjectStore 協定、中繼資料與請求選項、StorageError 分類體系、執行緒安全的 MemoryObjectStore 轉接器，以及相容 S3 的 SigV4 用戶端。"
status: partial
status_detail: "ObjectStore 協定型別、MemoryObjectStore 記憶體內轉接器、S3 用戶端行為與 SigV4 簽署測試向量已在 core-tests/storage/{types,memory,s3/client,s3/signing} 下具備直譯器涵蓋；線上遠端 S3 整合與原生 AOT 一致性仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/zh-tw/docs/stdlib/storage"
---

# `core.storage` — 物件儲存 {#core-storage-object-storage}

`core.storage` 在 **Ring 5（domain）**提供與後端無關的物件儲存介面，涵蓋單次 `put`、`get`、`head`、`delete`、接續分頁 `list`、儲存貯體（bucket）就緒檢查 `head_bucket`，以及本機限時預簽章 `presign`。

應用程式碼針對 `ObjectStore` 協定進行組合，並在建構時期選擇具體轉接器 —— 零網路且執行緒安全的 `MemoryObjectStore`（`core.storage.memory`，已於根模組重新匯出），或是 `core.storage.s3` 中的 `S3Client<C>`，支援 AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2 與其他相容 S3 的閘道器。

從根模組掛載協定型別、選項建構子與 `MemoryObjectStore`（`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`），並從 `core.storage.s3` 或 `core.storage.s3.signing` 掛載 S3 用戶端與簽署原語。

## 快速入門 {#quick-start}

### 純物件選項與 S3 組態建構器（不需儲存貯體即可執行） {#pure-storage-options}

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

### 使用 `S3Client` 上傳、下載與產生預簽章 {#s3-client-upload}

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

    // 1. 於啟動時驗證儲存貯體可達性與憑證。
    store.head_bucket().await?;

    // 2. 以僅建立前置條件與不分大小寫的使用者中繼資料上傳。
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. 範圍下載（包含端點的位元組偏移量）。
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. 同步本機 SigV4 預簽章 GET URL（有效期間 15 分鐘）。
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### 使用 `list()` 進行分頁 {#paginating-list}

將 `page.next_token` 回填至 `ListOptions.continuation_token`，直到收到 `Maybe.None` 為止，即可走訪指定前綴下的每一頁：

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

## 選擇物件儲存 API {#choosing-an-object-storage-api}

| 需求 | API | 備註 |
| --- | --- | --- |
| 針對二進位物件與前綴的後端無關應用邏輯 | `ObjectStore` 協定（`put`、`get`、`head`、`delete`、`list`、`head_bucket`、`presign`） | 將商務邏輯與任何具體雲端或測試轉接器解耦 |
| 無網路 I/O 的快速確定性單元與整合測試 | `MemoryObjectStore`（`core.storage`） | 執行緒安全的記憶體內轉接器，實作完整的 `ObjectStore` 介面 |
| AWS S3、MinIO、Cloudflare R2、Backblaze B2 或 Wasabi 儲存貯體 | `S3Client<C>`（`core.storage.s3.{s3_config, s3_client}`） | 純 Verum HTTP + SigV4 簽署；支援路徑風格與虛擬主機端點 |
| 無需代理的瀏覽器或用戶端直連限時上傳／下載 | `store.presign(&key, &presign_options_get(ttl))` | 具明確 TTL 邊界的同步本機 SigV4 URL 產生 |
| 本機 POSIX／Windows 檔案或結構化關聯式資料表 | [`core.io`](/zh-tw/docs/stdlib/io) / [`core.database`](/zh-tw/docs/stdlib/database) | 本機磁碟優先使用檔案系統 I/O，交易性 SQL 資料優先使用 Spindle |

## 模組配置 {#module-layout}

| 模組 | 匯出項目 |
| --- | --- |
| `core.storage` | 根模組重新匯出 `ObjectStore`、`MemoryObjectStore`、`StorageError`、`ObjectMetadata`、`UserMetadata`、選項、`ListPage` 與預設建構子。 |
| `core.storage.types` | 協定定義、中繼資料載體、經驗證的選項建構器與 `StorageError`。 |
| `core.storage.memory` | `MemoryObjectStore` — 執行緒安全（`Mutex`、`Send`、`Sync`）且零網路的 `ObjectStore` 轉接器。 |
| `core.storage.s3` | 重新匯出 `S3Config`、`S3Client`、`s3_config`、`s3_client`、`sign_request`、`sigv4_presign` 與 `AwsCredentials`。 |
| `core.storage.s3.client` | `S3Config`、`S3Client<C: HttpClient>`、`s3_config`、`s3_client` 與 `ObjectStore` 實作。 |
| `core.storage.s3.signing` | `SignedHeaders`、`sign_request`、`presign` 以及重新匯出的 `AwsCredentials`（來自 `core.security.aws_credentials`）。 |

## `ObjectStore` 協定 {#objectstore-protocol}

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

:::note{title="presign 為同步函式"}
`ObjectStore` 有六個執行網路 I/O 的方法為 `async fn`，而 `presign` 則是**同步的** `fn`：它在本機使用 SHA-256 與 HMAC-SHA-256 計算限時簽章 URL，無需進行網路往返。
:::

- `put` 在單一請求中上傳已緩衝的 `List<Byte>`。
- `delete` 具冪等性，即使索引鍵不存在亦會成功。
- `head_bucket` 探測儲存貯體存在性與憑證（適用於啟動就緒檢查）。

## 中繼資料與請求選項 {#metadata-and-request-options}

### `UserMetadata` 與 `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` 衍生了 `Eq` 與 `Debug`（加上手動實作的 `Clone`），並以 ASCII 小寫查找正規化中繼資料鍵名：先呼叫 `insert("Owner", "a")` 再呼叫 `insert("OWNER", "b")` 會更新同一個項目。

| 型別 / 方法 | 簽章 | 說明 |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | 建立空的不分大小寫中繼資料映射。 |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | 將 `value` 儲存於 `name.to_ascii_lowercase()` 之下。 |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | 不分大小寫查找。 |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | 借用正規化後的鍵值映射。 |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | 驗證 `content_length >= 0`（負數值會以 `StorageError.Backend` 拒絕）。 |
| `ObjectMetadata` 存取子 | `key() -> &Text`、`content_length() -> Int`、`content_type() -> &Text`、`etag() -> &Text`、`last_modified() -> Maybe<Rfc3339Time>`、`user_metadata() -> &UserMetadata` | 借用或讀取儲存的中繼資料欄位（`@derive(Eq, Clone, Debug)`）。當服務回應未攜帶修改時間戳記時（例如僅寫入的 `put`），`last_modified()` 會回傳 `Maybe.None`。請將 `etag` 視為不透明的後端權杖。 |

### 選項型別與分頁 {#option-types-and-pagination}

| 型別 | 建構子 / 方法 | 欄位與限制 |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | 公開欄位 `content_type`（預設 `"application/octet-stream"`）、`user_metadata`、`if_none_match: Bool`（僅建立時套用 `If-None-Match: *`）、`if_match_etag: Maybe<Text>`（樂觀並行覆寫）。 |
| `GetOptions` | `get_options_default()`、`with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`、`byte_range(&self) -> Maybe<(Int, Int)>` | 私有欄位 `range`（要求 `0 <= start <= end_inclusive`，否則回傳 `InvalidOptions`）；公開欄位 `if_none_match: Maybe<Text>`。 |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`、`max_keys(&self) -> Int` | 公開欄位 `prefix: Maybe<Text>`、`delimiter: Maybe<Text>`、`continuation_token: Maybe<Text>`；私有欄位 `max_keys: Int { >= 1, <= 1000 }`（超出範圍回傳 `InvalidOptions`）。 |
| `ListPage` | *（記錄字面值）* | 公開欄位 `objects: List<ObjectMetadata>`、`common_prefixes: List<Text>`、`next_token: Maybe<Text>`（列表窮盡時為 `Maybe.None`）。 |
| `PresignMethod` | `Get`、`Put`、`Head`、`Delete` | `@derive(Eq, Clone, Debug)`。 |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`、`presign_options_get(expires_seconds: Int)`、`expires_seconds(&self) -> Int` | 公開欄位 `method: PresignMethod`、`extra_query: Map<Text, Text>`；私有欄位 `expires_seconds: Int { >= 1, <= 604800 }`（1 秒至 7 天）。 |

分頁時直接將 `previous.next_token` 轉發至下一個 `ListOptions`：

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## 錯誤分類體系 {#error-taxonomy}

`StorageError` 實作了 `Display`、`Debug`、`Clone`、`PartialEq` 與 `Eq`（跨變體與酬載的結構相等性）：

| 變體 | 酬載 | 意義 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 物件或儲存貯體不存在（`get`、`head`、`head_bucket` 上的 S3 HTTP 404）。 |
| `AccessDenied` | `(Text)` | 授權或憑證失敗（`put`、`head_bucket` 上的 S3 HTTP 403）。 |
| `Network` | `(Text)` | 傳輸層或 `HttpClient` 失敗。 |
| `InvalidKey` | `(Text)` | 索引鍵違反後端命名限制。 |
| `InvalidOptions` | `(Text)` | 無效的位元組範圍、`max_keys`、`expires_seconds`、端點 URL 或儲存貯體名稱。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 酬載超過後端單次請求上限。 |
| `Conflict` | `(Text)` | 前置條件失敗（條件式 `put` 上的 S3 HTTP 409 或 412）。 |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | 完整性摘要不符。 |
| `Backend` | `(Text)` | 未映射的 HTTP 錯誤、簽署失敗、負長度或格式錯誤的 XML 回應。 |

## 記憶體內轉接器（`core.storage.memory`） {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` 提供執行緒安全（`Mutex`、`Send`、`Sync`）、零網路的 `ObjectStore` 轉接器，適用於單一處理程序儲存、本機開發，以及泛型 `S: ObjectStore` 程式碼的決定性離線測試。

- **前置條件與 ETag：** `put` 會以 `StorageError.InvalidKey` 拒絕空索引鍵，以 `StorageError.Conflict` 強制檢查 `if_none_match`（僅建立）與 `if_match_etag`（樂觀並行），計算決定性的 SHA-256 十六進位 ETag，記錄 UTC `Rfc3339Time` `last_modified` 時間戳記，並保留不分大小寫的 `UserMetadata`。
- **範圍讀取與條件式 GET：** `get` 強制執行條件式 `if_none_match`（當 ETag 相符時回傳 `Conflict`）與 RFC 7233 包含端點的位元組範圍（`with_range(start, end_inclusive)`），並在 `ObjectMetadata.content_length()` 中回報完整的物件長度。
- **分頁與階層結構：** `list` 以字典順序回傳索引鍵，支援 `prefix`，將 `delimiter` 下的階層前綴收摺為去重複的 `common_prefixes`，並透過 `max_keys` 與 `continuation_token` / `next_token` 進行分頁。
- **預簽章與生命週期：** `presign` 會同步產生 `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>`（加上排序後的 `extra_query` 參數）。便利方法包含 `MemoryObjectStore.new()`（`Default`）、`MemoryObjectStore.with_bucket(name)`、`bucket(&self)`、`len(&self)`、`is_empty(&self)`、`total_bytes(&self)`、`clear(&self)` 與 `Debug`。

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

## 相容 S3 的轉接器與 SigV4（`core.storage.s3`） {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`、`S3Client` 與 `AwsCredentials` {#s3config-s3client-and-awscredentials}

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | 長效 IAM 憑證（`Debug` 顯示 `"AwsCredentials([redacted])"`）。 |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | 附加 STS / IRSA / IMDSv2 工作階段權杖（`x-amz-security-token`）。 |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | 借用存取金鑰 ID。 |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | 建立 S3 組態，預設採用虛擬託管定址（`<bucket>.<authority>`）。 |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | 針對 MinIO 或 S3 閘道器啟用路徑風格定址（`<endpoint>/<bucket>/<key>`）。 |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | 建構由 `http` 支援的 `ObjectStore` 轉接器。 |

物件索引鍵以原始文字傳遞：`S3Client` 會對 UTF-8 位元組執行一次百分比編碼、保留 `/` 分隔符號、將字面 `%` 編碼為 `%25`，並將完全相同的授權主機與標準路徑同時套用至外送請求 URL 及 SigV4 簽章。上傳時，`UserMetadata` 項目會加上 `x-amz-meta-` 標頭前綴送出；在 `get` 與 `head` 時，回應標頭中的 `x-amz-meta-*` 會被剝除前綴並還原至 `ObjectMetadata.user_metadata()`。

回應中繼資料會保留權威的服務數值：`Last-Modified` 標頭會嚴格依照 RFC 9110/7231 IMF-fixdate 時間戳記格式進行剖析（無效日期將以 `StorageError.Backend` 拒絕，而當標頭缺席時——例如僅寫入的 `put` 回應——則產出 `Maybe.None`，不會偽造本機掛鐘時間）。`head` 要求必須具備有效的 `Content-Length` 標頭，使缺漏的長度得以與零位元組物件區分開來；而範圍 `206 Partial Content` 的 `get` 回應則會剖析 `Content-Range`，以回報完整的物件長度而非切片長度。

### 低階 AWS Signature V4 簽署（`core.storage.s3.signing`） {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

針對 `ObjectStore` 以外的自訂 AWS REST 請求，請直接呼叫 SigV4 輔助函式（已對照 AWS [標頭驗證](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)與[查詢驗證](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)測試向量進行驗證）：

| 項目 | 簽章 | 備註 |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | 要求 `req_headers` 中包含小寫 `"host"` 項目與 UTC `YYYYMMDDTHHMMSSZ` 時間戳記。產生 `authorization`、`x-amz-date`、`x-amz-content-sha256` 及可選的 `x-amz-security-token`。 |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`、`fn apply_to(&self, target: &mut Map<Text, Text>)` | 檢視已簽署標頭或將其合併至外送標頭映射中。 |
| `presign` *（在 `core.storage.s3` 中重新匯出為 `sigv4_presign`）* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | 計算有效期為 `1..=604800` 秒的 SigV4 查詢參數（`UNSIGNED-PAYLOAD`、簽署 `host`）。 |

## 目前限制 {#current-limitations}

- **單次 `put`：** `S3Client.put` 會在單一 HTTP `PUT` 中緩衝整個 `List<Byte>`；尚未實作分段上傳（multipart upload）。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`、`PresignMethod`、`ObjectMetadata` 與選項驗證已在直譯器下獲得涵蓋。 |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — 執行緒安全的記憶體內 `ObjectStore` 轉接器在前置條件、SHA-256 ETag、位元組範圍、前綴／分隔符分頁與預簽章方面已在直譯器下獲得涵蓋。 |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — SigV4 標頭、預簽章 GET、STS 工作階段 PUT 與無效輸入向量已在直譯器下獲得涵蓋。 |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — S3 目標定址、索引鍵編碼、請求簽署與 `ObjectStore` 轉接器行為已在直譯器下獲得涵蓋。 |

## 新後端的轉接器契約 {#adapter-contract-for-new-backends}

1. 將轉接器置於 `core/storage/<backend>/` 下並附帶 `mod.vr`，同時實作 `ObjectStore`。
2. 將原生服務錯誤映射至 `StorageError` 變體，對於無法映射的錯誤使用 `StorageError.Backend(msg)`，切勿靜默吞掉錯誤。
3. 透過 `ListPage.next_token` 保留基於接續權杖的分頁（每次呼叫 `list()` 僅執行一次後端列舉請求 —— 切勿在記憶體中緩衝整個儲存貯體）。
4. 在 `core-tests/storage/<backend>/` 下新增迴歸測試套件，針對後端模擬（stub）驗證成功與錯誤回應。

## 另請參閱 {#see-also}

- [`core.net`](/zh-tw/docs/stdlib/net) — `HttpClient`、`Request`、`Response` 與 URL 百分比編碼。
- [`core.security`](/zh-tw/docs/stdlib/security) — `AwsCredentials` 與密碼學原語。
- [`core.time`](/zh-tw/docs/stdlib/time) — `Rfc3339Time` 剖析與 ISO 8601 基本格式化。
- [`core.cache`](/zh-tw/docs/stdlib/cache) — 共用相同轉接器規範的快取協定。
- [`core.search`](/zh-tw/docs/stdlib/search) — 共用相同轉接器規範的搜尋協定。
