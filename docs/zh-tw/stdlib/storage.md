---
sidebar_position: 27
title: "storage — 物件儲存"
description: "抽象物件儲存子系統 — ObjectStore 協定與具體轉接器（目前支援相容 S3 的後端；未來支援 GCS / Azure Blob / 本機檔案系統）。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/zh-tw/docs/stdlib/storage"
---

# `core.storage` — 抽象物件儲存子系統 {#core-storage-abstract-object-storage-subsystem}

`core.storage` 提供與後端無關的物件儲存介面（S3 風格的 get / put / head / delete / list / presign）。使用者針對 `ObjectStore` 協定進行開發，並在建構時期選擇具體的轉接器。

其組合規範與 `core.cache` 及 `core.search` 相同：協定層級的關注點（物件中繼資料、錯誤、選項）位於 `types.vr`；轉接器則委派給特定引擎的程式碼（`core.storage.s3` 適用於任何相容 S3 的後端：AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2；未來將提供 GCS、Azure Blob 與本機檔案系統的轉接器）。

## 結構配置 {#layout}

| 檔案 | 內容 |
|---|---|
| `mod.vr` | 重新匯出 |
| `types.vr` | `ObjectStore` 協定 + 中繼資料（Metadata）／錯誤（Error）／選項（Options）模型 |
| `s3/` | 相容 S3 的轉接器（AWS sigv4、MinIO、R2、Wasabi、B2） |

## 物件中繼資料與請求選項 {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)` 會回傳 `Result<ObjectMetadata, StorageError>`。後端會提供大於或等於零的位元組數以及 `Rfc3339Time` 修改時間。呼叫端可透過 `content_length()` 與 `last_modified()` 讀取它們。其他存取方法為 `key()`、`content_type()`、`etag()` 與 `user_metadata()`。請將 ETag 視為後端所提供的不透明值。

S3 列表查詢會從服務端讀取大小與修改時間。PUT、GET 與 HEAD 目前則以用戶端時鐘作為修改時間。範圍 GET（ranged GET）會回報回應主體的位元組數。當服務省略 Content-Length 時，HEAD 會回報為零。

`UserMetadata` 會以不分 ASCII 大小寫的名稱儲存文字值。`insert("Owner", "first")` 與 `insert("OWNER", "second")` 指向同一個項目。請使用 `get(&name)` 進行查詢，或使用 `as_map()` 進行唯讀疊代。S3 轉接器會在上傳時加上 `x-amz-meta-` 前綴。

| 請求 | 建構方式與限制條件 |
|---|---|
| PUT | `put_options_default()` 會選用 `application/octet-stream`。可設定 `content_type`、`user_metadata`、`if_none_match`（用於僅建立寫入），或設定 `if_match_etag`（用於條件式覆寫）。 |
| GET | `get_options_default()` 會請求完整物件。`with_range(start, end_inclusive)` 接受 `0 <= start <= end_inclusive` 並回傳 `Result`。可透過 `byte_range()` 讀取範圍，並設定 `if_none_match` 以指定 ETag 條件。 |
| LIST | `ListOptions.new(max_keys)` 接受 1 到 1000。選填欄位為 `prefix`、`delimiter` 與 `continuation_token`。`max_keys()` 可讀回此上限值。 |
| Presign | `PresignOptions.new(method, expires_seconds)` 接受 1 到 604800 秒。支援的方法為 `Get`、`Put`、`Head` 與 `Delete`。`presign_options_get(seconds)` 會對 GET 回傳相同的檢查結果。查詢參數覆寫則放入 `extra_query`。 |

`ListPage.objects` 包含物件中繼資料，而 `ListPage.common_prefixes` 包含由分隔符號（delimiter）選出的群組。在接續的呼叫中傳回不透明的 `next_token`，當值為 `None` 時即結束列表查詢。

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## 儲存錯誤 {#storage-errors}

`StorageError.InvalidOptions` 攜帶無效範圍、分頁大小或過期時間遭到拒絕的原因。轉接器回傳負的物件長度時會產生 `StorageError.Backend`。其餘變體為 `NotFound`、`AccessDenied`、`Network`、`InvalidKey`、`TooLarge { size, limit }`、`Conflict` 以及 `ChecksumMismatch { expected, computed }`。S3 會在條件式 PUT 發生 HTTP 409 與 412 時映射為 `Conflict`。

## ObjectStore 協定 {#objectstore-protocol}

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

`put` 會在單一請求中緩衝整個 `List<Byte>`。`delete` 在 S3 上具備冪等性。`head_bucket` 會發出儲存貯體層級的就緒檢查請求。`presign` 則在本地端使用 SHA-256 與 HMAC-SHA-256 計算具備時效性的 URL。

使用 `s3_config(endpoint, region, bucket, credentials)` 與 `s3_client(config, http)` 建構 S3 用戶端。預設會將儲存貯體置於主機名稱中。若要針對閘道器將儲存貯體置於路徑中，請使用 `config.with_path_style(true)`。物件鍵為原始文字。用戶端會編碼其 UTF-8 位元組、保留斜線，並將產生的路徑與權限主機（authority）同時用於 URL 及其簽章。鍵中的字面百分比符號會編碼為 `%25`。傳輸設定則由傳入的 `HttpClient` 負責。

對於自訂請求，`core.storage.s3.signing.sign_request` 會回傳 `SignedHeaders`。使用 `as_map()` 檢視標頭，或使用 `apply_to(&mut headers)` 將其附加至請求。請提供小寫的 `host` 標頭與格式為 `YYYYMMDDTHHMMSSZ` 的 UTC 時間戳記。`AwsCredentials.new(id, secret)` 用於建構憑證，`with_session_token(token)` 則可將 STS 權杖加入簽章輸入。標頭簽章與查詢字串簽章皆已對照公開的 S3 範例完成驗證：[標頭範例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)與[查詢字串範例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html)。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — 檢查公開建構函式、中繼資料查詢、分頁與無效輸入。 |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — 標頭與預簽章 GET 測試向量、工作階段簽章的二進位 PUT 與無效簽章輸入；清冊狀態為 `unverified`。 |

## 新增後端的轉接器契約 {#adapter-contract-for-new-backends}

1. 新增 `core/storage/<backend>/` 並包含 `mod.vr`。
2. 為 `<Backend>Adapter` 實作 `ObjectStore`。
3. 將後端原生錯誤映射為 `StorageError` 變體。對於無法映射的情況請使用 `StorageError.Backend(msg)` — 切勿靜默吞掉錯誤。
4. 透過 `ListPage.next_token` 暴露基於接續權杖的分頁；每次呼叫 `list()` 執行一次完整的後端列表請求。切勿在伺服器端緩衝完整鍵集。
5. 在 `core-tests/storage/<backend>/` 下新增迴歸測試，針對同時回傳成功回應與服務錯誤的後端測試替身（stub）驗證完整的協定介面。
