---
sidebar_position: 9
title: cog
description: 用于清单元数据、已编译归档检查、签名与依赖解析的 Verum 库 API。
status: regression-only
locale: "zh"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/zh/docs/stdlib/cog"
---

# `core.cog` — Cog 工具链子系统 {#core-cog-cog-tooling-subsystem}

`core.cog` 提供了用于解析清单元数据、检查已编译的 `.vbca` 归档、对清单与源码字节签名以及解析依赖关系的 Verum 库 API。

宿主包管理 CLI 使用位于 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 中的 Rust 实现，并通过[包管理工作流](/zh/docs/tooling/cog-packages)发布源码 tar 包。这些库 API 拥有独立的模式定义与集成边界；它们的存在并不表明 CLI 命令或注册表服务使用了它们。

## 模块布局 {#layout}

| 文件 | 内容说明 |
|---|---|
| `mod.vr` | 重导出 |
| `manifest.vr` | `CogManifest` 解析器与格式化器 |
| `archive.vr` | `.vbca` 文件头、模块索引与载荷检查 |
| `sign.vr` | 对清单与源码哈希进行的 Ed25519 签名 |
| `resolve.vr` | Pubgrub 风格的依赖解析 |

## 清单 {#manifest}

标识表名为 `[cog]` 而非 `[package]`，并且依赖项是从名称到规范的映射（MAP），而不是各自携带名称的列表。不存在 `build`、`publish` 或 `workspace` 字段。

```verum
public type CogManifest is {
    cog:                CogIdentity,               // `[cog]` 表
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // 自由格式的 `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX 表达式
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // 例如 "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// 名称作为 MAP 的键，因此规范不再重复该名称；
// 版本约束为可选项，因为 path/git/workspace 来源会隐式携带版本。
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` 将 TOML 解析为 `Result<CogManifest, ManifestError>`；`parse_value(&value)` 接收现有的 `ConfigValue`。`format_text(&manifest)` 返回 `Result<Text, ManifestError>`，`format_value(&manifest)` 生成 `ConfigValue`。缺少必填字段会返回 `ManifestError.MissingField`。`default_features` 由 `[features]` 内的 `"default"` 键填充，省略或未识别的 `[language].profile` 值会默认回退为 `LanguageProfile.Application`，而 `is_valid_cog_name(&name)` 用于显式检查 `CogName` 语法（`parse_text` 不会对解析出的名称执行该检查）。

本库读取 `[dev-dependencies]` 和 `[build-dependencies]`，而[宿主 CLI 清单](/zh/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)使用下划线命名。此外，本库还表示 CLI 依赖解析器会拒绝的按依赖配置的注册表来源与工作区来源。构建工具时请将它们视为不同的模式；在两者之间转换需要对每个字段进行显式校验。

源码：[`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## 归档格式（`.vbca`） {#archive-format-vbca}

32 字节的小端序文件头包含 `VBCA` 魔数、主版本号和次版本号、标志位、模块数量、索引偏移量以及索引大小。1.0 版本将模块载荷存储在文件头与索引之间。较早的 1.0 写入器会将索引大小留为零；读取器可根据文件长度推算其范围。

每个索引条目包含一个以 32 位字节长度为前缀的 UTF-8 名称、三个无符号 64 位字段（载荷偏移量、存储大小与内容哈希），以及一个 32 位依赖计数后跟若干 32 位模块索引。写入器取原始模块 BLAKE3 摘要的前 8 个字节，按小端序解释为 `UInt64` 作为模块哈希。

| 文件头标志 | 值 |
| --- | --- |
| 标准库 | 0x01 |
| 压缩载荷 | 0x02 |
| 调试信息 | 0x04 |
| 源码映射 | 0x08 |
| 已剥离字段名 | 0x10 |
| 已剥离变体名 | 0x20 |
| 已剥离约束 | 0x40 |
| 已剥离协议细节 | 0x80 |

`read_header(&bytes)` 返回 `Result<ArchiveHeader, ArchiveError>`。`read_archive_bytes(&bytes)` 校验索引（包括 UTF-8 名称、重复名称、依赖索引以及载荷边界），并返回 `Result<CogArchive, ArchiveError>`。生成的 `CogArchive` 暴露了 `header()` 与 `sha256()`（整个输入的小写十六进制 SHA-256）。`find_module` 返回 `Maybe<&ModuleEntry>`，`module_bytes` 返回借用存储字节的 `Maybe<&List<Byte>>`（在压缩归档中包括压缩前缀）。`total_payload_size` 对存储大小求和。文件头标志辅助函数 `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map` 和 `is_stripped` 用于检查 `ArchiveHeader.flags`。

`dependency_graph` 将模块名称映射到其依赖项的名称。`topological_order` 按依赖优先顺序返回 `Result<List<Text>, Text>` 并报告循环依赖。异步的 `read_archive(&path)` 通过 `core.io.file.read_async` 进行读取。文件错误会在 `ArchiveError.IoFailure` 中保留原始 `StreamError`，以便调用方检查其 `kind()`。

[Verum 读取器](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)与[归档写入器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 签名 {#ed25519-signing}

签名模块分别接收规范清单 JSON 字节和源码归档字节：

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` 携带 `public_key`、`signature`、`manifest_sha256`、`source_sha256` 与 `signed_at`。被签名的消息是两个原始 SHA-256 摘要的拼接，其中清单摘要在前。调用方需自行提供规范 JSON 表示；签名函数不会对 JSON 进行规范化。时间戳记录在信封中，不是被签名消息的一部分。

`verify_cog` 会重新计算两个摘要，与信封中的值比较，并使用其中的公钥验证签名。调用方必须单独确认该公钥属于授权发布者。`verify_cog_precomputed_hashes` 接收两个现有的 `&[Byte; 32]` 摘要并跳过对输入字节的哈希计算；调用方需自行保证这些摘要的来源可信。`signing_message` 计算并返回 `sign_cog` 所签名的 64 字节拼接摘要载荷。

这些库级签名不被[源码发布协议](/zh/docs/tooling/cog-packages#source-archive)接受。

源码：[`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 依赖解析 {#dependency-resolution}

解析过程是异步的，并从 `DependencyProvider` 获取包信息：

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

提供方实现 `list_versions` 和 `get_dependencies`。它还可以控制包优先级与版本选择。求解器使用版本范围、约束传播与冲突解释来选择具体版本。它不会拉取或认证归档字节。

`range_from_constraint(&requirement, available)` 按值接收提供方的目录。对于 `matches_default` 接受的每一个不同版本优先级，它都会返回一个单点区间。该目录可以未排序且包含重复项。对于诸如 `1.2.*` 的要求，仅包含 `1.2.1` 和 `1.2.3` 的目录会生成这两个点。当调用方针对更新后的目录重新评估该要求时，后续发布的 `1.2.2` 才会成为可选项。预发布版本的准入遵循已解析要求中的各个备选项。

其中的 `Dependency` 记录仅包含包名和版本范围。特性激活与开发依赖策略必须在生成这些依赖边之前处理；它们不会体现在返回的 `Lockfile` 中。该库级值也与宿主 CLI 的磁盘锁文件模式不同。

源码：[`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## 状态 {#status}

| 文件 | 状态 |
|---|---|
| `mod.vr` | **未文档化 (undocumented)** —— 重导出 —— 尚无一致性测试套件 |
| `manifest.vr` | **仅回归测试 (regression-only)** —— 清单解析与格式化 —— [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **未验证 (unverified)** —— 归档读取 —— [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **未验证 (unverified)** —— Ed25519 签名 + 验证 —— [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **未验证 (unverified)** —— 提供方驱动的解析；特性与开发依赖边策略由调用方负责 —— [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## 集成边界 {#integration-boundaries}

使用 CLI 时，请参阅[宿主清单参考](/zh/docs/reference/verum-toml)与[包管理命令](/zh/docs/tooling/cog-packages)。实现 Verum 工具时，请使用本库的类型与源码声明。解析器、归档读取器、解析求解器或签名辅助函数通过各自测试，并不代表建立了完整的发布、安装与构建工作流。
