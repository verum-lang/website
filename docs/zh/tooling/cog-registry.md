---
sidebar_position: 21
title: 本地 Cog 清单注册表
description: "Verum 文档：本地 Cog 清单注册表。"
locale: "zh"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/zh/docs/tooling/cog-registry"
---

# 本地 Cog 清单注册表 {#local-cog-manifest-registry}

`verum cog-registry` 在本地目录中存储和检索面向已验证数学内容的 JSON 清单。每份清单描述一个 cog、其声明的依赖项、可复现性信封、证明声明（attestations）以及发现标签。

如需向网络注册表发布源码包并管理项目依赖，请使用 [Cog 包命令](/zh/docs/tooling/cog-packages)。本地清单目录拥有独立的 JSON 格式与存储结构，它不会上传源码归档、安装依赖或校验依赖闭包。

## 快速开始 {#quick-start}

使用 `core.base.semver.SemVer` 的序关系比较已发布的 cog 版本，以验证次版本升级间的兼容性：

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## 命令校验范围 {#what-the-commands-verify}

`publish` 和 `verify` 会检查信封中记录的链式哈希能否由其三个组件哈希字符串重新计算得出。它们不会从源文件、构建环境或编译产物重新计算这些组件哈希。因此，一致的信封仅确立了已存储值之间的内部关系，并不确立可复现性或数学正确性。

证明声明（attestations）按原样作为元数据存储。CLI 可以按声明类型进行报告或过滤，但不会认证签名者、验证 Ed25519 签名、运行证明检查或回放证书。即使清单没有任何证明声明，也可以通过 `publish` 和 `verify`。

## 命令与存储 {#commands-and-storage}

所有子命令均接受 `--output plain|json|markdown`，默认值为 `plain`。以下为命令语法，方括号内为可选参数：

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` 用于选择文件系统目录。省略时，CLI 会在当前目录及其祖先目录中查找 `Verum.toml`（同时接受旧版 `verum.toml`），并使用 `<project>/target/.verum_cache/cog-registry`。在项目外使用时请显式提供根目录。若根目录尚不存在，打开根目录时会自动创建它，包括 `lookup` 和 `mirror` 命令。

`--registry-id` 默认为 `local`。它仅用于标记本地注册表，既不选择网络服务，也不认证发布者或更改存储路径。清单文件保存在 `<root>/<sanitized-name>/<version>.json`，其中除 ASCII 字母数字、`.`、`-` 和 `_` 之外的字符都会被替换为 `_`。

`--version` 接受 `major.minor.patch` 及可选的非空 `-prerelease` 后缀。三个数值分量必须能放入无符号 32 位整数。这些命令接受精确版本号，而非依赖版本区间。

### `publish` {#publish}

读取 `CogManifest` JSON 文件并将其存储在所选根目录下：

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

该命令会拒绝不一致的信封。如果在同一存储路径下已存在清单，不同的链式哈希会产生 `VersionConflict` 并返回非零退出码；相同的链式哈希则作为空操作（no-op）被接受：已存储的清单保持不变，包括其描述、标签和证明声明。

此比对仅针对记录的信封哈希，不会比较源码归档或对整个清单计算哈希，且磁盘上的 JSON 文件依然是可编辑的普通文件。`publish` 不会解析或校验声明的依赖项。

### `lookup` {#lookup}

按精确名称和版本读取清单：

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

条目缺失、文件不可读或 JSON 无效均会返回非零退出码。成功的 JSON 输出是一个包含 `"kind": "Found"` 和嵌套 `"manifest"` 的查找结果，而不是可直接传给 `publish --manifest` 的裸清单。`lookup` 不要求信封有效，也不检查存储的名称和版本是否与请求路径一致。

### `search` {#search}

可任意组合以下可选过滤条件，所有指定的过滤条件必须同时满足：

| 选项 | 匹配规则 |
|---|---|
| `--name` | 清单名称的大小写敏感子串 |
| `--paper-doi` | `tags.paper_doi` 中的精确条目 |
| `--framework` | `tags.framework_lineage` 中的精确条目 |
| `--theorem` | `tags.theorem_catalogue` 中的精确条目 |
| `--require-attestation` | 存在指定的证明声明类型 |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

不传任何过滤条件时，`search` 会列出所有可读取的清单，不可读或格式错误的条目会被跳过。`search` 属于发现类操作：命中结果并不确立信封的有效性或证明声明的真实性。

### `verify` {#verify}

重新计算链式哈希并报告存在哪些证明声明类型：

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

如果查找失败或信封不一致，命令将失败；缺少证明声明不会导致失败。JSON 中的 `attestations` 值是表示是否存在的布尔值，而非签名验证或证明检查结果。

### `consensus` {#consensus}

比较多个本地目录根下记录的链式哈希。请至少提供一个 `--mirror`；每个参数都是文件系统路径，而非 URL：

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI 使用库的默认策略，仅比较返回为 `Found` 的清单。其结果具有以下边界：

| 镜像查找结果 | `consensus` | `agreed_chain_hash` |
|---|---|---|
| 所有找到的清单均携带相同的链式哈希 | `true` | 该哈希值 |
| 找到的清单携带不同的链式哈希 | `false` | `null` |
| 未找到任何清单 | `true` | `null` |

`NotFound` 与单个镜像的查找错误不会破坏已找到清单之间的一致性。若某个根目录无法打开，命令会在比较前直接失败。当 `consensus` 为 false 时命令返回非零退出码，但即便所有镜像都缺失该条目，命令仍可能成功退出。请检查 `per_mirror` 并确认存在预期的 `Found` 结果，切勿直接将其输出当作包可用性的证据。

该比较不检查信封有效性、存储的名称/版本标识、签名或最少成功镜像数。仅凭哈希一致并不能证明每个镜像都拥有该包，也不能证明其内容可信。CLI 没有提供法定人数（quorum）或受信任发布者密钥的标志。

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

在内存中创建一个示例并打印其查找结果，不会向本地注册表根目录写入任何内容。该示例使用合成内容和占位证明声明数据，仅用于演示元数据结构。与 `lookup` 一样，JSON 输出会将清单包裹在 `Found` 结果中。

## 可复现性信封 {#reproducibility-envelope}

生产方提供由 `input_hash`、`build_env_hash` 和 `output_hash` 表示的字节数据。这些字段分别用于描述输入、构建环境和输出。库中的辅助函数 `CogReproEnvelope::compute` 会使用 BLAKE3 对提供的每段字节序列计算哈希，并将结果编码为小写十六进制字符串；它不会自动发现文件或拼装工具链记录。

链式哈希基于三个 UTF-8 组件字符串计算，使用换行符分隔且末尾无换行符：

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

CLI 的信封检查会对清单中的字符串应用上述公式。它不会单独校验其十六进制格式或重新计算其底层字节。清单中的其他字段（包括依赖项和证明声明）不直接参与此公式计算。

## 清单 JSON {#manifest-json}

以下为清单结构，其中哈希与签名为示例占位符。在将该文件传给 `publish` 之前，请将其替换为针对你的实际内容计算出的值。

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

时间戳为清单中提供的 Unix 秒数。依赖约束为原样存储的字符串；本系列命令均不会解析它们、遍历依赖或检查依赖闭包。

### 证明声明类型 {#attestation-kinds}

受支持的类型名称用于描述发布者所声明的证据类别：

| 类型 | 声明的证据类别 |
|---|---|
| `verified_ci` | CI 中的验证 |
| `honesty` | 证明诚实性审计 |
| `coord` | 验证/框架注解一致性 |
| `cross_format` | 跨格式验证或导出检查 |
| `framework_soundness` | 框架可靠性审计 |

类型、签名者标签、签名和时间戳均作为普通值存储。发布此类记录并不会执行其名称对应的审计。`--require-attestation` 搜索过滤条件仅检查类型字段。

对于集成该 Rust 库的调用方，`sign_attestation` 和 `verify_attestation` 提供了基于显式传入密钥的 Ed25519 签名与验证操作；`MultiMirrorClient::lookup_with_consensus_policy` 也接受显式的法定人数、身份与证明声明密钥要求。这些属于独立的库 API，上述 CLI 命令不会启用这些检查。

## 相关工具与实现 {#related-tools-and-implementation}

- [Cog 包](/zh/docs/tooling/cog-packages)介绍了源码包命令和项目依赖管理。
- [SMT 证书检查](/zh/docs/tooling/cert-replay)文档说明了独立的证书检查工具；本地清单目录不会调用它们。
- [CLI 处理器](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)定义了命令校验、输出及退出行为。
- [注册表库](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)定义了 `CogManifest`、信封计算、本地存储与镜像策略。
