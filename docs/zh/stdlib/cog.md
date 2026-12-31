---
sidebar_position: 9
title: "cog（Cog 工具链）"
description: "用于 Cog 清单（verum.toml）、已编译 .vbca 归档检查、Ed25519 签名信封以及 PubGrub 依赖解析的 Verum 库 API。"
status: partial
status_detail: "解释器一致性测试已在 core.cog.{manifest,sign,resolve} 通过（涵盖清单解析与 TOML 往返、Ed25519 签名/验签及 CogSignature 访问器，以及配合 Dependency 的 PubGrub VersionRange/Term/PartialSolution 代数）。解释器上完整的 .vbca read_header 解码与异步 resolve() 循环仍另行跟踪，且这些库 API 仍独立于宿主 CLI 的 Rust 实现。"
locale: "zh"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/zh/docs/stdlib/cog"
---

# `core.cog` — Cog 工具链子系统 {#core-cog-cog-tooling-subsystem}

**层级：** Ring 4（`language-services`） · **挂载：** `mount core.cog.*;` 或按子模块 `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` 提供了用于解析与格式化 Cog 清单、检查已编译的 `.vbca` 字节码归档、对清单与源码归档创建和校验 Ed25519 签名信封以及运行 PubGrub 风格依赖解析器的纯 Verum 库 API。

宿主包管理 CLI 使用位于 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 中的 Rust 实现，并通过[包管理工作流](/zh/docs/tooling/cog-packages)发布源码 tar 包。这些库 API 拥有独立的模式定义与集成边界；它们的存在并不意味著 CLI 命令或注册表服务会直接调用它们。

## 选择 Cog API {#choosing-a-cog-api}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 在纯 Verum 中解析、校验并格式化 `verum.toml` `[cog]` 清单 | `CogManifest`、`parse_text`、`format_text`、`is_valid_cog_name` | `core.cog.manifest` |
| 检查已编译的 `.vbca` 归档文件头、模块表与依赖图 | `ArchiveHeader`、`ModuleEntry`、`.vbca` 读取器 | `core.cog.archive` |
| 对清单与源码归档的 SHA-256 摘要进行 Ed25519 信封签名或验签 | `CogSignature`、签名与验签辅助函数 | `core.cog.sign` |
| 使用 PubGrub 区间代数与冲突解释求解版本约束 | `VersionRange`、`Term`、`PartialSolution`、`Dependency` | `core.cog.resolve` |
| 通过命令行构建、测试并发布包 | 宿主 `verum` CLI（[包管理工作流](/zh/docs/tooling/cog-packages)） | 宿主工具链（`verum_cli`） |

## 快速开始 {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## 模块布局 {#module-layout}

| 子模块 | 用途 |
| --- | --- |
| `core.cog`（`mod.vr`） | `manifest`、`archive`、`sign` 与 `resolve` 的扁平重导出 |
| `core.cog.manifest` | `CogManifest` TOML/`ConfigValue` 解析器、校验器与格式化器 |
| `core.cog.archive` | `.vbca` 文件头、模块索引、载荷与依赖图检查 |
| `core.cog.sign` | 基于清单与源码归档 SHA-256 摘要的 Ed25519 签名信封 |
| `core.cog.resolve` | PubGrub 依赖求解器、版本区间集合代数与冲突解释 |

## 清单 {#manifest}

标识表名为 `[cog]`（而非 `[package]`），且依赖项是从包名到 `DependencySpec` 的映射。不存在 `build`、`publish` 或 `workspace` 顶层字段。

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### 清单函数与错误 {#manifest-functions-and-errors}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | 通过 `core.configuration.toml` 解析 TOML 文本并委托给 `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | 将已有的 `ConfigValue` 表解码为 `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | 将 `CogManifest` 格式化为美观打印的 TOML（不保留注释） |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | 将 `CogManifest` 序列化为 `ConfigValue`（规范注册表依赖使用简写字符串形式） |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | 显式校验 `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$`（`parse_text` 不会自动运行此校验） |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | 返回 `"application"`、`"systems"` 或 `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | 解析语言配置文件标签（`parse_value` 对缺失或未知标签默认取 `LanguageProfile.Application`） |

| `ManifestError` 变体 | 触发条件 |
| --- | --- |
| `InvalidToml(Text)` | TOML 语法或序列化失败 |
| `MissingField(Text)` | 缺少必需的表或字段（`cog`、`cog.name`、`cog.version`） |
| `TypeMismatch { public field, public expected, public found }` | 值的 `ConfigValue` 类型错误（`ManifestError` 实现了 `Display` 与 `Debug`） |
| `InvalidName(Text)` | 格式错误的 Cog 名称 |
| `InvalidVersion(Text)` | `cog.version` 上的 `SemVer.parse` 失败 |
| `InvalidConstraint(Text)` | 依赖上的 `SemVerConstraint` 无效 |
| `InvalidLanguageProfile(Text)` | 无效的语言配置文件 |
| `InvalidDependencySource(Text)` | 格式错误的依赖源 |
| `InvalidLicense(Text)` | 无效的 SPDX 许可证表达式 |

解析语义说明：

- `default_features` 从 `[features]` 内的 `"default"` 键提取。
- 在表形式的依赖规范中，源优先级为 `path` > `git`（`branch` > `tag` > `rev` > `Default`）> `workspace = true` > `registry`。
- 该库读取 `[dev-dependencies]` 与 `[build-dependencies]`（带连字符），而[宿主 CLI 清单](/zh/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)使用下划线且拒绝逐依赖的 registry/workspace 字段。在工具之间桥接时，请将两者视为不同的 schema。

源码：[`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## 归档格式（`.vbca`，`core.cog.archive`） {#archive-format-vbca-core-cog-archive}

VBCA v1.0 归档由 32 字节小端序文件头、存储的模块载荷以及末尾模块索引组成。每个索引条目存储一个 32 位 UTF-8 名称长度与名称字节、三个 64 位无符号字段（载荷偏移量、存储大小、内容哈希 —— 即 BLAKE3 摘要的前 8 个字节按小端序 `UInt64` 解释），以及一个 32 位依赖计数和随后的 32 位模块索引列表。较旧的 v1.0 写入器会将 `index_size` 留为 `0`，此时索引延伸至文件末尾（EOF）。

### 常量与标志 {#constants-and-flags}

| 常量 | 值 | 含义 |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | 支持的主格式版本 |
| `ARCHIVE_VERSION_MINOR` | `0` | 支持的次格式版本 |
| `ARCHIVE_HEADER_SIZE` | `32` | 固定文件头大小（字节） |
| `FLAG_IS_STDLIB` | `0x01` | 标准库归档 |
| `FLAG_COMPRESSED` | `0x02` | 载荷带有压缩帧封装 |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | 包含调试元数据 |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | 包含源码映射表 |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | 已剥离记录字段名 |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | 已剥离和类型变体名 |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | 已剥离约束 |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | 已剥离协议细节 |

### 类型与错误变体 {#types-and-error-variants}

| 类型 | 字段 / 方法 |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`、`public version_major: Int { >= 0, <= 65535 }`、`public version_minor: Int { >= 0, <= 65535 }`、`public flags: Int { >= 0, <= 4294967295 }`、`public module_count: Int { >= 0 }`、`public index_offset: Int { >= 0 }`、`public index_size: Int { >= 0 }`（`Debug`、`Eq`、`Clone`） |
| `ModuleEntry` | `public name: Text`、`public data_offset: Int { >= 0 }`、`public data_size: Int { >= 0 }`、`public content_hash: UInt64`、`public dependencies: List<Int>`（`Debug`、`Eq`、`Clone`） |
| `CogArchive` | `header(&self) -> &ArchiveHeader`、`sha256(&self) -> &Text`（整个归档的 64 字符小写十六进制 SHA-256）（`Debug`、`Clone`） |
| `ArchiveError` | `InvalidMagic { public expected, public found }`、`UnsupportedVersion { public major, public minor }`、`TruncatedHeader { public expected, public found }`、`TruncatedIndex { public offset, public size, public total }`、`TruncatedModule { public module, public offset, public size, public total }`、`InvalidIndexEncoding(Text)`、`IoFailure(StreamError)`（`Display`、`Debug`，方法 `io_error_kind(&self) -> Maybe<IoErrorKind>`） |

### 归档函数 {#archive-functions}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | 轻量级的仅文件头校验（魔数、版本、模块数量上限） |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | 校验完整索引（UTF-8、重复名称、依赖边界、载荷边界）、复制存储的载荷并计算归档 SHA-256 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | 通过 `core.io.file.read_async` 异步读取文件并解码；I/O 错误表现为 `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | 按全限定模块名线性查找 |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | 借用存储的载荷字节（若设置了 `FLAG_COMPRESSED` 则包含压缩前缀） |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | 汇总所有模块条目的 `data_size` |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | 将基于索引的依赖解析为模块名称 |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | 依赖优先的拓扑排序；存在环时返回点名环路的 `Result.Err` |
| 标志辅助函数 | `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map`、`is_stripped`（`(&ArchiveHeader) -> Bool`） | 对 `ArchiveHeader.flags` 执行位掩码检查 |

源码：[`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) 与 [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 签名（`core.cog.sign`） {#ed25519-signing-core-cog-sign}

`core.cog.sign` 使用单个 Ed25519 签名对 64 字节拼接摘要 `SHA-256(manifest_canonical_json) || SHA-256(source_archive)` 进行签名，从而将清单与源码归档绑定在一起。调用方需提供规范 JSON 表示；`sign_cog` 不会对 JSON 执行规范化处理。`signed_at` 时间戳作为元数据存储在信封中，不属于被签名消息的一部分。

### 类型 {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // 私有；Ed25519 公钥（十六进制）
    signature:       Text { self.len() == 128 },  // 私有；Ed25519 签名（十六进制）
    manifest_sha256: Text { self.len() == 64 },   // 私有；规范清单 JSON 的 SHA-256
    source_sha256:   Text { self.len() == 64 },   // 私有；源码归档的 SHA-256
    signed_at:       Rfc3339Time,                 // 私有
};
```

`CogSignature` 同时实现了 `Clone`，并公开只读访问器 `public_key(&self) -> &Text`、`signature(&self) -> &Text`、`manifest_sha256(&self) -> &Text`、`source_sha256(&self) -> &Text` 以及 `signed_at(&self) -> &Rfc3339Time`。`CogSignatureError` 实现了 `Display` 与 `Debug`。

| `CogSignatureError` 变体 | 含义 |
| --- | --- |
| `InvalidPublicKey(Text)` | 十六进制公钥长度错误或含非法十六进制字符 |
| `InvalidSignature(Text)` | 十六进制签名长度错误或含非法十六进制字符 |
| `InvalidManifestHash(Text)` | 格式错误的清单摘要 |
| `InvalidSourceHash(Text)` | 格式错误的源码摘要 |
| `HashMismatch { public expected, public computed }` | 重新计算或提供的摘要与信封不匹配 |
| `SignatureFailed(Ed25519Error)` | 底层 Ed25519 签名错误 |
| `VerificationFailed` | 密码学 Ed25519 验签失败 |
| `EncodingError(Text)` | 信封编码错误 |

### 函数 {#functions}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | 计算两份 SHA-256 摘要，对其 64 字节拼接结果签名，并打上 `now_utc()` 时间戳 |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | 独立重算两份摘要，检查 `HashMismatch`，解码十六进制公钥/签名并执行严格 Ed25519 验签 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | 针对调用方提供的 32 字节摘要直接验证信封，无需重新对输入字节哈希 |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | 返回 `sign_cog` 所签名的精确 64 字节拼接摘要载荷 |

调用方必须在进行密码学验签的同时，将 `sig.public_key()` 与固定或受信任的发布者公钥进行比对，以独立校验发布者信任状态。这些库级信封独立于[源码发布协议](/zh/docs/tooling/cog-packages#source-archive)。

源码：[`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 依赖解析（`core.cog.resolve`） {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` 实现了一个异步 PubGrub 约束求解器：规范版本范围集合代数、正/负项、带回跳（backjumping）的冲突驱动不相容性推导，以及结构化冲突解释。

### 核心类型与协议 {#core-types-and-protocol}

| 类型 | 形态 / 变体 | 职责 |
| --- | --- | --- |
| `PackageName` | `(Text)`（`Eq`、`Hash`、`Clone`、`Debug`、`Display`） | 不透明包标识符（裸名或 `@scope/name`） |
| `Bound` | `Included(SemVer)`、`Excluded(SemVer)`、`Unbounded` | 区间端点 |
| `Interval` | `{ lo: Bound, hi: Bound }` | 单个连续版本区间 |
| `VersionRange` | `{ public intervals: List<Interval> }` | 由不相交、非相邻区间构成的规范有序列表 |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *（私有字段）* | 正向（必须在 `range` 内）或反向（必须在 `range` 外）约束 |
| `Cause` | `Root`、`NoVersions { package, term }`、`DependencyOf { dependent, dependent_version }`、`Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *（私有变体字段）* | 用于生成可读冲突解释的推导树节点 |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *（私有字段）* | 冲突子句（不可同时满足的项之合取） |
| `Assignment` | `Decision { package, version, level }`、`Derivation { term, level, cause: Heap<Incompatibility> }` *（私有变体字段）* | 部分解栈中的条目 |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *（私有字段）* | 求解器决策与单元传播推导的运行记录 |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }`（`Clone`、`Eq`、`Debug`，构造函数 `Dependency.new(package, constraint)`） | 提供方返回的单个依赖边 |
| `Dependencies` | `Available(List<Dependency>)`、`Unknown`、`Unavailable(Text)` | 针对 `package@version` 的提供方响应 |
| `ProviderError` | `NetworkError(Text)`、`NotFound { package }`、`Internal(Text)`（`Display`、`Debug`） | 通过 `ResolveError.Provider` 暴露的提供方故障 |
| `DependencyProvider` | 协议：`async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`、`async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`、默认 `fn priority(&self, &PackageName, &VersionRange) -> Int`（`0`）、默认 `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>`（允许的最高版本） | 纯求解器逻辑与包索引/缓存之间的边界 |
| `Lockfile` | 访问器 `packages(&self) -> &Map<PackageName, SemVer>`、`version_of(&self, package: &PackageName) -> Maybe<SemVer>`、`len(&self) -> Int`、`is_empty(&self) -> Bool` | 解析后的传递包到版本映射（不含根包） |
| `ResolveError` | `NoSolution { explanation: List<Text> }`、`Provider(ProviderError)`（`Display`、`Debug`） | 不可满足的依赖图或提供方故障 |

### 代数运算与求解器函数 {#algebra-and-solver-functions}

| 分组 | 函数 |
| --- | --- |
| 范围构造器 | `range_empty()`、`range_full()`、`range_exact(v)`、`range_higher_than(v)`（`>= v`）、`range_strictly_higher(v)`（`> v`）、`range_lower_than(v)`（`< v`）、`range_at_most(v)`（`<= v`）、`range_between(lo, hi)`（`[lo, hi)`）、`range_from_constraint(&c, available: List<SemVer>)` |
| 范围谓词与运算 | `range_to_text(&r)`、`range_is_empty(&r)`、`range_is_full(&r)`、`range_contains(&r, &v)`、`range_intersect(&a, &b)`、`range_union(&a, &b)`、`range_complement(&r)`、`range_subtract(&a, &b)` |
| 项（Term） | `term_positive(pkg, r)`、`term_negative(pkg, r)`、`term_negate(&t)`、`term_satisfies(&a, &b)`、`term_intersect(&a, &b) -> Maybe<Term>`、`term_allowed(&t) -> VersionRange` |
| 不相容性 | `incompat_root(t)`、`incompat_no_versions(pkg, term)`、`incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| 部分解 | `partial_solution_empty()`、`partial_solution_decide(&mut sol, pkg, ver)`、`partial_solution_derive(&mut sol, term, cause)`、`partial_solution_backtrack(&mut sol, target_level)`、`partial_solution_term(&sol, &pkg) -> Maybe<Term>`、`partial_solution_satisfies(&sol, &t)`、`partial_solution_has_decision(&sol, &pkg)` |
| 顶层求解器 | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` 按值接收提供方的目录（未排序列表和重复项会被规范化），并为每个被 `matches_default` 接受的不同优先级生成单个单点区间，同时按分支保留预发布版本规则。

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` 仅携带包名与 `VersionRange`：特性统一（feature unification）与开发依赖过滤必须由调用方在生成边之前完成，且 `Lockfile` 不会拉取或校验归档字节。

源码：[`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.cog`（`mod.vr`） | **partial** | —（已验证子模块的伞形重导出） |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) 与 [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — 覆盖线格式常量、标志以及 `IoFailure`/`io_error_kind`；解释器上完整的 `.vbca` `read_header` 解码另行跟踪 |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — 覆盖 `Bound`、`VersionRange`、`Term`、`Incompatibility`、`PartialSolution` 与 `Dependency`；解释器上的异步 `resolve()` 循环另行跟踪 |

## 集成边界 {#integration-boundaries}

操作 `verum` CLI 时，请参阅[宿主清单参考](/zh/docs/reference/verum-toml)与[包管理命令](/zh/docs/tooling/cog-packages)。构建 Verum 原生工具链、注册表或校验器时，请使用 `core.cog`。单个解析器、归档读取器、签名辅助函数或求解器通过单元测试，并不等同于确立端到端的发布、安装与构建工作流。

## 另请参阅 {#see-also}

- [Cog 清单参考（`verum.toml`）](/zh/docs/reference/verum-toml) — 宿主 CLI 清单 schema。
- [Cog 包管理](/zh/docs/tooling/cog-packages) — CLI 发布与安装工作流。
- [`core.configuration`](/zh/docs/stdlib/configuration) — `core.cog.manifest` 所使用的 `ConfigValue` 与 TOML 适配器。
- [`core.security`](/zh/docs/stdlib/security) — `core.cog.sign` 所使用的 Ed25519 原语。
- [`core.hash`](/zh/docs/stdlib/hash) — `core.cog.archive` 与 `core.cog.sign` 所使用的 SHA-256 哈希。
