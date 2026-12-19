---
sidebar_position: 27
title: "storage（存储）"
description: "抽象对象存储子系统 — ObjectStore 协议与具体适配器（当前支持 S3 兼容存储；未来将支持 GCS / Azure Blob / 本地文件系统）。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/zh/docs/stdlib/storage"
---

# `core.storage` — 抽象对象存储子系统 {#core-storage-abstract-object-storage-subsystem}

`core.storage` 提供与后端无关的对象存储接口（S3 风格的 get / put / head / delete / list / presign）。使用方针对 `ObjectStore` 协议编程，并在构造时选择具体的适配器。

与 `core.cache` 和 `core.search` 采用相同的组合规范：协议级关注点（对象元数据、错误、选项）位于 `types.vr`；适配器委托给引擎特定代码（`core.storage.s3` 适用于任何 S3 兼容后端：AWS S3、MinIO、Cloudflare R2、Wasabi、Backblaze B2；未来将提供 GCS、Azure Blob 与本地文件系统适配器）。

## 目录结构 {#layout}

| 文件 | 内容 |
|---|---|
| `mod.vr` | 重新导出 |
| `types.vr` | `ObjectStore` 协议 + 元数据 / 错误 / 选项模型 |
| `s3/` | S3 兼容适配器（AWS sigv4、MinIO、R2、Wasabi、B2） |

## 对象元数据与请求选项 {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)` 返回 `Result<ObjectMetadata, StorageError>`。后端提供大于等于零的字节计数以及 `Rfc3339Time` 修改时间。调用方通过 `content_length()` 和 `last_modified()` 读取它们。其他访问器包括 `key()`、`content_type()`、`etag()` 和 `user_metadata()`。请将 ETag 视为后端提供的不透明值。

S3 列表操作从服务端读取大小和修改时间。PUT、GET 和 HEAD 当前将客户端时钟报告为修改时间。范围 GET 报告响应体的字节计数。当服务端省略 Content-Length 时，HEAD 报告为零。

`UserMetadata` 按 ASCII 不区分大小写的名称存储文本值。`insert("Owner", "first")` 与 `insert("OWNER", "second")` 指向同一条目。使用 `get(&name)` 进行查找，或使用 `as_map()` 进行只读迭代。S3 适配器会在上传时添加 `x-amz-meta-` 前缀。

| 请求 | 构造与约束 |
|---|---|
| PUT | `put_options_default()` 选择 `application/octet-stream`。设置 `content_type`、`user_metadata`、`if_none_match`（用于仅创建写入）或 `if_match_etag`（用于条件覆盖）。 |
| GET | `get_options_default()` 请求整个对象。`with_range(start, end_inclusive)` 接受 `0 <= start <= end_inclusive` 并返回 `Result`。使用 `byte_range()` 读取范围，并设置 `if_none_match` 作为 ETag 条件。 |
| LIST | `ListOptions.new(max_keys)` 接受 1 到 1000。可选字段为 `prefix`、`delimiter` 和 `continuation_token`。`max_keys()` 读回该上限值。 |
| Presign | `PresignOptions.new(method, expires_seconds)` 接受 1 到 604800 秒。方法包括 `Get`、`Put`、`Head` 和 `Delete`。`presign_options_get(seconds)` 为 GET 返回相同的已检查结果。查询覆盖参数放入 `extra_query`。 |

`ListPage.objects` 包含对象元数据，`ListPage.common_prefixes` 包含由分隔符选出的分组。在后续调用中传回不透明的 `next_token`。返回 `None` 时列表结束。

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## 存储错误 {#storage-errors}

`StorageError.InvalidOptions` 携带无效范围、分页大小或过期时间被拒绝的原因。来自适配器的负对象长度会产生 `StorageError.Backend`。其他情况包括 `NotFound`、`AccessDenied`、`Network`、`InvalidKey`、`TooLarge { size, limit }`、`Conflict` 以及 `ChecksumMismatch { expected, computed }`。S3 会将条件 PUT 上的 HTTP 409 和 412 映射为 `Conflict`。

## `ObjectStore` 协议 {#objectstore-protocol}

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

`put` 在单次请求中缓冲一个 `List<Byte>`。`delete` 在 S3 上是幂等的。`head_bucket` 发起存储桶级别的就绪检查请求。`presign` 使用 SHA-256 和 HMAC-SHA-256 在本地计算有时限的 URL。

使用 `s3_config(endpoint, region, bucket, credentials)` 和 `s3_client(config, http)` 构建 S3 客户端。默认情况下将存储桶放在主机名中。对于网关，使用 `config.with_path_style(true)` 将存储桶放在路径中。对象键为原始文本。客户端对其 UTF-8 字节进行编码、保留斜杠，并将生成的路径和权限（authority）同时用于 URL 及其签名。键中的字面量百分号会编码为 `%25`。传输设置归属于传入的 `HttpClient`。

对于自定义请求，`core.storage.s3.signing.sign_request` 返回 `SignedHeaders`。使用 `as_map()` 查看它们，或使用 `apply_to(&mut headers)` 附加它们。提供小写的 `host` 请求头以及 `YYYYMMDDTHHMMSSZ` 格式的 UTC 时间戳。`AwsCredentials.new(id, secret)` 构造凭据。`with_session_token(token)` 将 STS 令牌添加到签名输入中。请求头和查询签名均已对照已发布的 S3 示例进行了检查。[请求头示例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)与[查询示例](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html)。

## 状态 {#status}

| 文件 | 状态 | 说明 |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — 已检查公开构造、元数据查找、分页及无效输入。 |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — 请求头与预签名 GET 向量、会话签名二进制 PUT 及无效签名输入；清单状态为 `unverified`。 |

## 新后端的适配器契约 {#adapter-contract-for-new-backends}

1. 添加 `core/storage/<backend>/` 及 `mod.vr`。
2. 为 `<Backend>Adapter` 实现 `ObjectStore`。
3. 将后端原生错误映射为 `StorageError` 变体。对于无法映射的情况使用 `StorageError.Backend(msg)` — 切勿静默吞掉错误。
4. 通过 `ListPage.next_token` 暴露基于延续令牌的分页；每次 `list()` 调用对应一次完整的后端列表请求。切勿在服务端缓冲完整键集合。
5. 在 `core-tests/storage/<backend>/` 下添加回归测试，针对同时返回成功响应和服务端错误的后端桩（stub）测试完整协议接口。
