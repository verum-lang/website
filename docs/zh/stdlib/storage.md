---
sidebar_position: 27
title: "storage（对象存储）"
description: "后端无关的对象存储子系统 —— ObjectStore 协议、元数据与请求选项、StorageError 错误分类、线程安全的 MemoryObjectStore 适配器以及 S3 兼容 SigV4 客户端。"
status: partial
status_detail: "ObjectStore 协议类型、MemoryObjectStore 内存适配器、S3 客户端行为与 SigV4 签名向量已在 core-tests/storage/{types,memory,s3/client,s3/signing} 下获得解释器覆盖；在线远程 S3 集成与原生 AOT 一致性仍在跟踪中。"
locale: "zh"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/zh/docs/stdlib/storage"
---

# `core.storage` — 对象存储 {#core-storage-object-storage}

`core.storage` 在 **Ring 5（domain）** 提供了与后端无关的对象存储接口，涵盖单次 `put`、`get`、`head`、`delete`、基于继续令牌（continuation）分页的 `list`、存储桶就绪检查 `head_bucket` 以及本地限时 `presign`。

应用代码针对 `ObjectStore` 协议进行组合编程，并在构造时选择具体的适配器 —— 既可选用零网络、线程安全的 `MemoryObjectStore`（`core.storage.memory`，已在根模块重导出），也可选用 `core.storage.s3` 中的 `S3Client<C>`，适用于 AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2 及其他兼容 S3 的网关。

协议类型、选项构造函数以及 `MemoryObjectStore` 可从根模块挂载（`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`），S3 客户端与签名原语则从 `core.storage.s3` 或 `core.storage.s3.signing` 挂载。

## 快速开始 {#quick-start}

### 纯对象选项与 S3 配置构建器（无需存储桶即可运行） {#pure-storage-options}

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

### 使用 `S3Client` 上传、下载与预签名 {#s3-client-upload}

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

    // 1. 启动时验证存储桶可达性与凭据。
    store.head_bucket().await?;

    // 2. 使用仅创建前置条件与大小写不敏感的用户元数据上传。
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. 分片范围下载（闭区间字节偏移）。
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. 同步本地 SigV4 预签名 GET URL（有效期 15 分钟）。
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### 使用 `list()` 分页 {#paginating-list}

通过将 `page.next_token` 回传给 `ListOptions.continuation_token` 直至其为 `Maybe.None`，即可遍历前缀下的所有分页：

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

## 选择对象存储 API {#choosing-an-object-storage-api}

| 需求 | API | 说明 |
| --- | --- | --- |
| 面向二进制对象与前缀的后端无关应用逻辑 | `ObjectStore` 协议（`put`、`get`、`head`、`delete`、`list`、`head_bucket`、`presign`） | 将业务代码与具体的云端或测试适配器解耦 |
| 无网络 I/O 的快速确定性单元测试与集成测试 | `MemoryObjectStore`（`core.storage`） | 线程安全的内存适配器，实现完整的 `ObjectStore` 接口 |
| AWS S3、MinIO、Cloudflare R2、Backblaze B2 或 Wasabi 存储桶 | `S3Client<C>`（`core.storage.s3.{s3_config, s3_client}`） | 纯 Verum HTTP + SigV4 签名；支持路径风格与虚拟主机端点 |
| 无需代理的浏览器或客户端直连限时上传 / 下载 | `store.presign(&key, &presign_options_get(ttl))` | 带有显式 TTL 上界的同步本地 SigV4 URL 生成 |
| 本地 POSIX/Windows 文件或结构化关系表 | [`core.io`](/zh/docs/stdlib/io) / [`core.database`](/zh/docs/stdlib/database) | 本地磁盘优先使用文件系统 I/O，事务性 SQL 数据优先使用 Spindle |

## 模块布局 {#module-layout}

| 模块 | 导出项 |
| --- | --- |
| `core.storage` | 根重导出：`ObjectStore`、`MemoryObjectStore`、`StorageError`、`ObjectMetadata`、`UserMetadata`、各类选项、`ListPage` 及默认构造函数。 |
| `core.storage.types` | 协议定义、元数据载体、带校验的选项构建器以及 `StorageError`。 |
| `core.storage.memory` | `MemoryObjectStore` —— 线程安全（`Mutex`、`Send`、`Sync`）的零网络 `ObjectStore` 适配器。 |
| `core.storage.s3` | 重导出 `S3Config`、`S3Client`、`s3_config`、`s3_client`、`sign_request`、`sigv4_presign` 与 `AwsCredentials`。 |
| `core.storage.s3.client` | `S3Config`、`S3Client<C: HttpClient>`、`s3_config`、`s3_client` 以及 `ObjectStore` 实现。 |
| `core.storage.s3.signing` | `SignedHeaders`、`sign_request`、`presign` 以及重导出的 `AwsCredentials`（来自 `core.security.aws_credentials`）。 |

## `ObjectStore` 协议 {#objectstore-protocol}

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

:::note{title="presign 是同步方法"}
`ObjectStore` 中有六个方法执行网络 I/O 并声明为 `async fn`，而 `presign` 是**同步** `fn`：它在本地使用 SHA-256 与 HMAC-SHA-256 计算有时限的签名 URL，不产生网络往返。
:::

- `put` 在单次请求中上传已缓冲的 `List<Byte>`。
- `delete` 具有幂等性，即使键不存在也会成功返回。
- `head_bucket` 探测存储桶是否存在及凭据是否有效（适合启动就绪性检查）。

## 元数据与请求选项 {#metadata-and-request-options}

### `UserMetadata` 与 `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` 派生了 `Eq` 和 `Debug`（另加手动 `Clone`），并通过 ASCII 小写化规范键名：`insert("Owner", "a")` 之后调用 `insert("OWNER", "b")` 会更新同一条目。

| 类型 / 方法 | 签名 | 说明 |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | 创建一个空的大小写不敏感元数据映射。 |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | 将 `value` 存储在 `name.to_ascii_lowercase()` 下。 |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | 大小写不敏感查找。 |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | 借用规范化后的键值映射。 |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | 校验 `content_length >= 0`（负数将以 `StorageError.Backend` 拒绝）。 |
| `ObjectMetadata` 访问器 | `key() -> &Text`、`content_length() -> Int`、`content_type() -> &Text`、`etag() -> &Text`、`last_modified() -> Maybe<Rfc3339Time>`、`user_metadata() -> &UserMetadata` | 借用或读取已存储的元数据字段（`@derive(Eq, Clone, Debug)`）。当服务响应未携带修改时间戳时（例如只写的 `put`），`last_modified()` 返回 `Maybe.None`。请将 `etag` 视为后端提供的不透明令牌。 |

### 选项类型与分页 {#option-types-and-pagination}

| 类型 | 构造函数 / 方法 | 字段与约束 |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | 公开字段 `content_type`（默认 `"application/octet-stream"`）、`user_metadata`、`if_none_match: Bool`（仅创建 `If-None-Match: *`）、`if_match_etag: Maybe<Text>`（乐观并发覆盖）。 |
| `GetOptions` | `get_options_default()`、`with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`、`byte_range(&self) -> Maybe<(Int, Int)>` | 私有字段 `range`（要求 `0 <= start <= end_inclusive`，否则返回 `InvalidOptions`）；公开字段 `if_none_match: Maybe<Text>`。 |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`、`max_keys(&self) -> Int` | 公开字段 `prefix: Maybe<Text>`、`delimiter: Maybe<Text>`、`continuation_token: Maybe<Text>`；私有字段 `max_keys: Int { >= 1, <= 1000 }`（越界返回 `InvalidOptions`）。 |
| `ListPage` | *(记录字面量)* | 公开字段 `objects: List<ObjectMetadata>`、`common_prefixes: List<Text>`、`next_token: Maybe<Text>`（列举完毕时为 `Maybe.None`）。 |
| `PresignMethod` | `Get`、`Put`、`Head`、`Delete` | `@derive(Eq, Clone, Debug)`。 |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`、`presign_options_get(expires_seconds: Int)`、`expires_seconds(&self) -> Int` | 公开字段 `method: PresignMethod`、`extra_query: Map<Text, Text>`；私有字段 `expires_seconds: Int { >= 1, <= 604800 }`（1 秒至 7 天）。 |

分页时将 `previous.next_token` 直接传入下一个 `ListOptions`：

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## 错误分类 {#error-taxonomy}

`StorageError` 实现了 `Display`、`Debug`、`Clone`、`PartialEq` 与 `Eq`（跨变体与载荷的结构相等性）：

| 变体 | 载荷 | 含义 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 对象或存储桶不存在（`get`、`head`、`head_bucket` 上的 S3 HTTP 404）。 |
| `AccessDenied` | `(Text)` | 授权或凭据失败（`put`、`head_bucket` 上的 S3 HTTP 403）。 |
| `Network` | `(Text)` | 传输层或 `HttpClient` 故障。 |
| `InvalidKey` | `(Text)` | 对象键违反后端命名约束。 |
| `InvalidOptions` | `(Text)` | 无效的字节范围、`max_keys`、`expires_seconds`、端点 URL 或存储桶名称。 |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 载荷超出后端单次请求限制。 |
| `Conflict` | `(Text)` | 前置条件失败（条件 `put` 上的 S3 HTTP 409 或 412）。 |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | 完整性摘要不匹配。 |
| `Backend` | `(Text)` | 未映射的 HTTP 错误、签名失败、负长度或格式错误的 XML 响应。 |

## 内存适配器（`core.storage.memory`） {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` 提供了线程安全（`Mutex`、`Send`、`Sync`）、零网络的 `ObjectStore` 适配器，适用于单进程存储、本地开发以及泛型 `S: ObjectStore` 代码的确定性离线测试。

- **前置条件与 ETag：** `put` 会以 `StorageError.InvalidKey` 拒绝空键，以 `StorageError.Conflict` 强制执行 `if_none_match`（仅创建）和 `if_match_etag`（乐观并发），计算确定性的 SHA-256 十六进制 ETag，记录 UTC `Rfc3339Time` `last_modified` 时间戳，并保留大小写不敏感的 `UserMetadata`。
- **范围读取与条件 GET：** `get` 强制执行条件 `if_none_match`（ETag 匹配时返回 `Conflict`）以及 RFC 7233 闭区间字节范围（`with_range(start, end_inclusive)`），并在 `ObjectMetadata.content_length()` 中报告完整对象长度。
- **分页与层级目录：** `list` 按字典序返回键，支持 `prefix`，将 `delimiter` 下的层级前缀折叠并去重为 `common_prefixes`，并通过 `max_keys` 与 `continuation_token` / `next_token` 实现分页。
- **预签名与生命周期：** `presign` 同步生成 `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>`（以及排序后的 `extra_query` 参数）。便捷方法包括 `MemoryObjectStore.new()`（`Default`）、`MemoryObjectStore.with_bucket(name)`、`bucket(&self)`、`len(&self)`、`is_empty(&self)`、`total_bytes(&self)`、`clear(&self)` 与 `Debug`。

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

## S3 兼容适配器与 SigV4（`core.storage.s3`） {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`、`S3Client` 与 `AwsCredentials` {#s3config-s3client-and-awscredentials}

| 条目 | 签名 | 说明 |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | 长期 IAM 凭据（`Debug` 渲染为 `"AwsCredentials([redacted])"`）。 |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | 附加 STS / IRSA / IMDSv2 会话令牌（`x-amz-security-token`）。 |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | 借用访问密钥 ID。 |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | 构建默认使用虚拟托管寻址（`<bucket>.<authority>`）的 S3 配置。 |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | 为 MinIO 或 S3 网关启用路径风格寻址（`<endpoint>/<bucket>/<key>`）。 |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | 构造由 `http` 驱动的 `ObjectStore` 适配器。 |

对象键以原始文本传入：`S3Client` 会对 UTF-8 字节执行一次百分号编码、保留 `/` 分隔符、将字面量 `%` 编码为 `%25`，并将完全相同的权威域与规范路径同时应用于传出请求 URL 和 SigV4 签名。上传时，`UserMetadata` 条目会附带 `x-amz-meta-` 请求头前缀发送；执行 `get` 和 `head` 时，`x-amz-meta-*` 响应头会被剥离前缀并恢复至 `ObjectMetadata.user_metadata()`。

响应元数据会保留权威的服务端值：`Last-Modified` 响应头严格按 RFC 9110/7231 IMF-fixdate 时间戳解析（无效日期将以 `StorageError.Backend` 拒绝；缺失时——例如在只写的 `put` 响应中——返回 `Maybe.None`，而不会伪造本地挂钟时间）。`head` 要求有效的 `Content-Length` 响应头，从而将缺失的长度与零字节对象区分开；而带范围的 `206 Partial Content` `get` 响应会解析 `Content-Range`，以报告完整对象长度而非分片长度。

### 底层 AWS Signature V4 签名（`core.storage.s3.signing`） {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

对于 `ObjectStore` 之外的自定义 AWS REST 请求，可直接调用 SigV4 辅助函数（已对照 AWS [请求头认证](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)与[查询字符串认证](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)测试向量完成验证）：

| 条目 | 签名 | 说明 |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | 要求 `req_headers` 中包含小写的 `"host"` 条目以及 UTC `YYYYMMDDTHHMMSSZ` 时间戳。生成 `authorization`、`x-amz-date`、`x-amz-content-sha256` 及可选的 `x-amz-security-token`。 |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`、`fn apply_to(&self, target: &mut Map<Text, Text>)` | 检查签名请求头或将其合并到传出请求头映射上。 |
| `presign` *（在 `core.storage.s3` 中重导出为 `sigv4_presign`）* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | 计算有效期为 `1..=604800` 秒的 SigV4 查询参数（`UNSIGNED-PAYLOAD`、签名 `host`）。 |

## 当前限制 {#current-limitations}

- **单次 `put`：** `S3Client.put` 在单次 HTTP `PUT` 中缓冲完整的 `List<Byte>`；分片上传（multipart upload）尚未实现。

## 状态 {#status}

| 文件 | 状态 | 说明 |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) —— `StorageError`、`PresignMethod`、`ObjectMetadata` 与选项校验已在解释器下获得覆盖。 |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) —— 线程安全的内存 `ObjectStore` 适配器在前置条件、SHA-256 ETag、字节范围、前缀/分隔符分页与预签名方面已在解释器下获得覆盖。 |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) —— SigV4 请求头、预签名 GET、STS 会话 PUT 与无效输入向量已在解释器下获得覆盖。 |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) —— S3 目标寻址、键编码、请求签名与 `ObjectStore` 适配器行为已在解释器下获得覆盖。 |

## 新后端的适配器契约 {#adapter-contract-for-new-backends}

1. 将适配器置于 `core/storage/<backend>/` 下并包含 `mod.vr`，同时实现 `ObjectStore`。
2. 将原生服务错误映射到 `StorageError` 变体，对于无法映射的错误使用 `StorageError.Backend(msg)`，切勿静默吞掉错误。
3. 通过 `ListPage.next_token` 保持基于继续令牌的分页（每次 `list()` 调用仅执行一次后端列表请求 —— 切勿在内存中缓冲整个存储桶）。
4. 在 `core-tests/storage/<backend>/` 下添加回归测试套件，针对后端桩演练成功与错误响应。

## 另请参阅 {#see-also}

- [`core.net`](/zh/docs/stdlib/net) — `HttpClient`、`Request`、`Response` 与 URL 百分号编码。
- [`core.security`](/zh/docs/stdlib/security) — `AwsCredentials` 与密码学原语。
- [`core.time`](/zh/docs/stdlib/time) — `Rfc3339Time` 解析与 ISO 8601 基本格式化。
- [`core.cache`](/zh/docs/stdlib/cache) — 共用同一套适配器规范的缓存协议。
- [`core.search`](/zh/docs/stdlib/search) — 共用同一套适配器规范的搜索协议。
