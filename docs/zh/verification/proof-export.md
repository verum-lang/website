---
sidebar_position: 9
title: 证明导出
description: "verum export 支持的导出格式、外部证明目标拒绝行为、输出路径、溯源附属文件以及准入要求。"
locale: "zh"
canonicalId: "verification/proof-export"
canonicalSha256: "681cae3cb141cef7"
slug: "/zh/docs/verification/proof-export"
---

# 证明导出 {#proof-export}

`verum export`（及其别名 `verum export-proofs`）提供两个已启用的导出目标——**带版本的类型化 IR**（`typed-ir`）与 **OWL 2 函数式风格语法**（`owl2-fs`）——同时在发现或创建任何输出文件之前，以故障关闭（fail-closed）方式**拒绝**外部证明目标（`lean`、`coq`、`dedukti`、`agda` 与 `metamath`）。

:::warning{title="外部证明目标会在文件 I/O 之前被拒绝"}
项目导出器尚未将精确的带类型源语句一路保留到外部证明助手渲染器中。输出 `axiom name : Prop`、`sorry`、`Admitted`、`postulate` 或 `$= ? $.` 并不能确立源语句，源码引用或溯源附属文件（provenance sidecar）也无法修补缺失的翻译。请求 `lean`、`coq`、`dedukti`、`agda` 或 `metamath` 将以退出码 `106`（`FeatureNotImplemented`）退出，并保持任何现有的用户选定输出原封不动。
:::

## 快速开始 {#quick-start}

在使用 `verum export --to typed-ir`（或别名 `verum export-proofs`）导出类型化证明 IR 之前，先在本地验证一个简洁的算术定理：

```verum
/// Clean arithmetic theorem whose typed IR exports via `verum export --to typed-ir`.
theorem shift_preserves_order(x: Int, y: Int, k: Int)
    requires x <= y && x >= -10000 && y <= 10000 && k >= -10000 && k <= 10000
    ensures x + k <= y + k
{
    proof by auto
}

fn main() {
    let x = 10;
    let y = 25;
    let k = 7;
    assert(x + k <= y + k);
    print(f"proof-export verified: {x + k} <= {y + k}");
}
```

## 命令概要 {#command-synopsis}

`verum export` 与 `verum export-proofs` 均路由至 `crates/verum_cli/src/commands/export.rs` 中的同一实现：

```bash
verum export --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
verum export-proofs --to <FORMAT> [FILE] [-o <PATH>] [--with-provenance]
```

| 标志 / 参数 | 是否必需 | 行为 |
|---|---|---|
| `--to <FORMAT>` | 是 | 选择目标格式（见下方目标表）。 |
| `[FILE]` | 仅 `typed-ir` 需要 | 要进行类型检查并导出的单个 `.vr` 源文件。`owl2-fs` 不使用该参数，它会遍历以 `Verum.toml` 为根的项目。 |
| `-o`, `--output <PATH>` | 否 | 目标文件路径。`typed-ir` 默认为 `<source>.vtir`，`owl2-fs` 默认为 `certificates/owl2-fs/export.ofn`。父目录会自动创建。 |
| `--with-provenance` | 否 | 对于 `owl2-fs`，会在 `<output>.provenance.json` 写出归属溯源附属文件。`typed-ir` 会忽略该标志。它不会启用被拒绝的外部证明目标，且不具备任何证明权威性。 |

## 目标格式 {#target-formats}

| 目标（`--to`） | 接受的别名 | 扩展名 | 状态 | 默认输出路径 | 退出行为 |
|---|---|---|---|---|---|
| `typed-ir` | `typed_ir`, `vtir` | `.vtir` | 已启用 | `<source>.vtir` | 检查并导出成功时返回 `0`；类型检查失败或省略 `<FILE>` 时返回非零 |
| `owl2-fs` | `owl2_fs`, `ofn` | `.ofn` | 已启用 | `certificates/owl2-fs/export.ofn` | 导出成功时返回 `0`；未找到清单或文件 I/O 失败时返回非零 |
| `lean` | `lean4` | `.lean` | 已拒绝 | 不写出任何文件 | `106`（`FeatureNotImplemented`） |
| `coq` | `v` | `.v` | 已拒绝 | 不写出任何文件 | `106`（`FeatureNotImplemented`） |
| `dedukti` | `dk` | `.dk` | 已拒绝 | 不写出任何文件 | `106`（`FeatureNotImplemented`） |
| `agda` | — | `.agda` | 已拒绝 | 不写出任何文件 | `106`（`FeatureNotImplemented`） |
| `metamath` | `mm` | `.mm` | 已拒绝 | 不写出任何文件 | `106`（`FeatureNotImplemented`） |

任何未识别的格式名称（例如 `isabelle`）会在参数解析阶段因无效参数诊断而遭到拒绝，退出码为 `1`。

## 导出类型化 IR（`--to typed-ir`） {#exporting-typed-ir-to-typed-ir}

`typed-ir` 在前端类型检查之后、字节码或原生降级之前，针对单个通过检查的 Verum 模块输出规范、带版本且自描述的 JSON 序列化结果（`verum_compiler::typed_export`，模式 `verum-typed-ir` 版本 `2.0.0`）。

```bash
# 默认输出：src/main.vtir
verum export --to typed-ir src/main.vr

# 显式指定输出路径
verum export --to typed-ir src/main.vr -o build/main.vtir
```

### 契约与规范字节 {#contract-and-canonical-bytes}

1. **导出前先行检查。** 在构建产物前，前端会运行完整的解析、注册与类型推导（`check_only`）。存在任何类型错误的文件都会被拒绝，且不会写出 `.vtir` 文件。
2. **显式模式边界。** 线格式类型通过显式转换生成，而非直接从内部 AST 结构序列化。
3. **字节确定性。** 映射使用排序后的键，声明按名称排序，嵌套项保留源码顺序，且输出为带尾部换行符的美化格式化 JSON。文件中不会写入时间戳、绝对文件系统路径或环境变量值。
4. **结构化表达式与无损回退。** 契约（`requires`、`ensures`、`decreases`）、属性与函数体在已覆盖范围内以结构化形式输出；对于未覆盖的形式，则回退为由规范美化打印器渲染的显式 `Opaque { source }` 节点。
5. **逐字保留属性。** 属性连同其名称及按源码渲染的参数原样保留，以便外部后端据此索引。

代表性顶层信封如下：

```json
{
  "schema": "verum-typed-ir",
  "version": "2.0.0",
  "module": {
    "name": "app.billing",
    "types": [],
    "functions": []
  }
}
```

## 导出 OWL 2 本体（`--to owl2-fs`） {#exporting-owl-2-ontologies-to-owl2-fs}

`owl2-fs` 会遍历当前项目清单目录下的所有 `.vr` 文件（跳过隐藏目录、`target/` 与 `node_modules/`），构建与 `verum audit --owl2-classify` 共享的规范 `Owl2Graph`，并写出按确定性 CI 差异排序的 W3C OWL 2 函数式风格语法 `.ofn` 文档。

```bash
# 默认输出：certificates/owl2-fs/export.ofn
verum export --to owl2-fs

# 自定义输出路径并附带溯源附属文件 (build/domain.ofn.provenance.json)
verum export --to owl2-fs -o build/domain.ofn --with-provenance
```

有关精确的属性到公理映射、基准 IRI 规则以及与 `verum import --from owl2-fs` 配合的往返工作流，请参阅 [OWL 2 集成](./owl2.md#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)。

### 溯源附属文件（`--with-provenance`） {#provenance-sidecar-with-provenance}

当 `--with-provenance` 与 `--to owl2-fs` 一同传入时，Verum 会在 `.ofn` 文件旁写出 `<output>.provenance.json`。每条记录记载项目遍历期间发现的声明归属信息：

```json
{
  "schema_version": 1,
  "target_format": "owl2-fs",
  "declaration_count": 1,
  "declarations": [
    {
      "name": "person_is_animal",
      "kind": "theorem",
      "source_file": "src/ontology.vr",
      "framework_name": "owl2_fs",
      "framework_citation": "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf",
      "discharge_strategy": "statement_only",
      "obligation_hash": null,
      "proof_term": null
    }
  ]
}
```

附属文件涵盖在找到的源文件顶层声明的公理、定理、引理和推论。使用 `--with-provenance` 时，如果遍历或解析文件出错、上述任一声明中的 `@framework` 标记格式错误，或源代码范围不明确，导出就会中止，两个输出文件均不会写入。

| 附属文件字段 | 含义 |
|---|---|
| `schema_version` | 只要有一条声明包含多个 `@framework` 标记，整个文件就使用版本 `2`，否则使用版本 `1`。 |
| `target_format` | 规范目标字符串（`"owl2-fs"`）。 |
| `declaration_count` | 收集到的 `axiom`、`theorem`、`lemma` 与 `corollary` 声明总数。 |
| `declarations[].name`、`kind`、`source_file` | 声明的标识符、关键字种类以及相对于清单的路径。 |
| `declarations[].framework_name`、`framework_citation` | 只有一个标记时，这两个字段记录该标记的信息。没有标记或有多个标记时，两者均为 `null`。 |
| `declarations[].frameworks` | 仅版本 `2` 提供。每条声明都按源码顺序列出全部 `{name, citation}` 对，保留重复项和未知名称。没有标记时列表为 `[]`。 |
| `declarations[].discharge_strategy` | 始终为 `"statement_only"` —— 表示仅提供归属元数据，不含降低后的证明项。 |
| `declarations[].obligation_hash`、`proof_term` | 保留字段（`null`）；溯源信息不认证也不回放证明。 |

## 拒绝外部证明目标 {#refusal-of-foreign-proof-targets}

使用 `lean`、`coq`、`dedukti`、`agda` 或 `metamath` 调用 `verum export` 或 `verum export-proofs` 会在扫描项目文件或修改文件系统之前立即失败：

```bash
$ verum export --to lean -o existing.lean
'source-faithful lean proof certificate export' is not yet implemented (planned for unassigned)
  workaround: The legacy renderer does not preserve the exact source statement. No output was written. Use the explicit verum-source-pi-id/1 source replay profile for supported native judgments.
$ echo $?
106
```

重复执行该命令绝不会覆盖现有产物，也绝不会将其替换为带 admit 的脚手架。存储在别处的任何历史脚手架仍属于未验证的迁移输入，而非证明证书。

## 不同类型的工件 {#distinct-artifacts}

| 工件 | 含义 |
|---|---|
| `verum-native/1` 判断 | 由可移植检查器回放的精确原生语句与证书 |
| `verum-native-funext/1` 判断 | 在显式选择依赖函数外延性（dependent function extensionality）下的原生回放 |
| `verum-source-pi-id/1` 载体 | 实际源码加上选定声明，在显式逻辑配置文件下繁饰（elaborated）而成 |
| `verum-source-finite/1` 载体 | 实际有限函数体与契约，繁饰为全输入原生判断 |
| `.vproof` | 在其自身输入契约下被 `verum check-proof` 接受的最小封闭证书 |
| `SmtCertificate` | 携带不透明轨迹字节与义务哈希的不可信求解器信封；由 `replay_smt_cert` 以 `UnsupportedSmtCertificate` 拒绝 |
| 类型化 IR（`.vtir`） | 规范的已检查程序表示（`verum-typed-ir` v`2.0.0`），而非外部定理证明 |
| OWL 2 输出（`.ofn`） | 从 `@owl2_*` 属性生成的本体表示，而非源码契约的证明 |
| 溯源附属文件（`.provenance.json`） | 源码与 `@framework(...)` 归属元数据，而非定理证书 |

## 保留的外部渲染器与已启用的准入路径 {#retained-foreign-renderers-vs-enabled-admission-paths}

代码库中保留的内部外部渲染器属于供渲染回归对照测试使用的实现组件，而非已启用的项目证明准入路径。受支持的应用会保留每一个显式参数，且渲染器会拒绝无法忠实翻译的中间命题、作用域绑定或泛型实例化，而不会丢弃这些步骤仅去证明最终结论。

仅靠格式化检查无法确立目标检查器的接受性。一项有针对性的独立 Lean 对照检查会校验实际渲染出的应用，并拒绝参数被篡改后的同一应用，但并不声称一般性翻译的可靠性。

对于源码与原生证明检查，请使用[知识系统配置文件](./knowledge-systems.md)或显式的[有限源函数配置文件](../tooling/native-proof-replay.md#finite-source-function-contracts)。

## 启用证明目标的条件 {#conditions-for-enabling-a-proof-target}

将外部证明目标启用为项目证书导出器需要同时满足以下全部条件：

1. **完整的语句保留。** 绑定器（binders）、宇宙层级、依赖类型、前提、定义以及被承认的公理必须忠实翻译，而不得将语句坍缩为裸 `Prop` 占位符。
2. **有居留的证明项。** 证明项必须居留（inhabit）于其翻译后的语句；命题陈述本身并不是它的证明。
3. **目标检查器回放。** 目标检查器必须在不引入未声明假设或被承认空洞的情况下回放输出的证明项。
4. **保留溯源与结果。** 源码标识、目标标识以及检查器结果必须随证书一并记录。

证明保留弱于基础系统的保守性（conservativity）、忠实性（faithfulness）或等价性（equivalence）。这些更强的元理论性质各自都需要独立证明；仅靠框架标签无法确立其中任何一项。

## 实现与相关文档 {#implementation-and-related-documentation}

- 项目导出准入门禁：
  [`crates/verum_cli/src/commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs)
- 类型化 IR 序列化器：
  [`crates/verum_compiler/src/typed_export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/typed_export.rs)
- 独立源码繁饰器：
  [`crates/verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof)
- [CLI 验证工作流](./cli-workflow.md)：退出码（`101`、`105`、`106`）与命令契约。
- [知识系统配置文件](./knowledge-systems.md)：可复现的原生与源码关联回放。
- [OWL 2 集成](./owl2.md)：函数式风格语法的导出与导入工作流。
