---
sidebar_position: 20
title: SMT 证书检查
description: "Verum 文档：SMT 证书检查 —— 格式、结构化回放流水线、后端、JSON 模式与权威边界。"
locale: "zh"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/zh/docs/tooling/cert-replay"
---

# `verum cert-replay` — SMT 证书检查 {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` 用于检查 SMT 证书信封（`SmtCertificate`）、运行 Verum 内置的结构检查器（`kernel_only`），并在已识别的验证器槽位之间汇总每个后端的回放裁决结果。

`kernel_only` 适配器会检查内容完整性（BLAKE3 `body_hash`）、SMT-LIB 理论成员资格、特定格式的步骤分解以及规范规则注册表中的规则名称成员资格。它**不会**验证每一步推理从前提到结论的逻辑有效性。因此其成功结果始终是 `StructuralOnly`，而非 `Accepted`。

一份证书完全可能包含一个错误的结论以及一个刚刚重新计算出来且完全匹配的 BLAKE3 哈希。同样地，识别出规则名 `refl` 也并不意味着该步骤结论中的两个项必然相等。完整性检查和规则名覆盖率固然是有用的诊断信息，可用于捕获损坏或格式错误的求解器输出，但二者都无法将 SMT 求解器移出可信计算基。

对于由 Verum 可信原生检查器对照精确陈述进行校验的原生证明项，请使用[原生证明回放](./native-proof-replay.md)。

## 快速开始 {#quick-start}

在调用外部回放后端之前，对 `verum cert-replay` 返回的 `StructuralOnly` 与 `Rejected` 信封裁决结果进行建模：

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## 子命令参考 {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### 输入模式（`--cert` 与内联标志） {#input-modes-cert-vs-inline-flags}

`replay` 与 `cross-check` 均接受以下两种互斥方式之一来提供证书：

- **文件输入（`--cert <FILE>`）**：从磁盘读取 JSON 序列化的 `SmtCertificate`，并对照 `body` 的 BLAKE3 摘要校验其中存储的 `body_hash`。持久化证书及篡改检测场景应优先使用此模式。
- **内联输入（`--format`、`--theory`、`--conclusion`、`--body`）**：在内存中构造一个 `SmtCertificate`，并自动根据 `--body` 计算 `body_hash`。`--format`、`--theory`、`--conclusion` 和 `--body` 必须全部提供且非空。

当传入 `--cert` 时，内联标志会被忽略。

### 通用选项 {#common-options}

| 标志 | 默认值 | 含义 |
| --- | --- | --- |
| `--backend <BACKEND>` | *（在 `replay` 上必填；在 `cross-check` 上可选且可重复）* | 要调用的后端槽位。在 `cross-check` 中省略 `--backend` 时，除始终运行的 `kernel_only` 基线外，还会运行所有外部后端槽位。 |
| `--cert <FILE>` | — | JSON 格式 `SmtCertificate` 文件的路径（例如 `proof.cert.json`）。 |
| `--format <FMT>` | `""` | 内联证书格式标签（省略 `--cert` 时必填）。 |
| `--theory <TH>` | `""` | 内联 SMT-LIB 理论名称（省略 `--cert` 时必填）。 |
| `--conclusion <C>` | `""` | 内联定理形态结论字符串（省略 `--cert` 时必填）。 |
| `--body <BODY>` | `""` | 内联原始证书主体文本（省略 `--cert` 时必填）。 |
| `--require-consensus` | `false` | 在 `cross-check` 中额外断言每个非 `ToolMissing` 的后端均返回 `Accepted`。 |
| `--output <FMT>` | `plain` | 报告格式：`plain`、`json` 或 `markdown`。 |

## 证书 JSON 模式（`proof.cert.json`） {#certificate-json-schema-proof-cert-json}

传入 `--cert` 的文件会直接反序列化为 `verum_verification::cert_replay::SmtCertificate`：

| 字段 | 类型 | 必填 | 描述 |
| --- | --- | --- | --- |
| `format` | string | 是 | 规范的 `snake_case` 格式标识符（参见 `verum cert-replay formats`）。 |
| `theory` | string | 是 | 声明的 SMT-LIB 理论标签（对照含 20 个条目的 `KNOWN_THEORIES` 白名单校验）。 |
| `conclusion` | string | 是 | 证书所声明的定理形态结论（必须非空）。 |
| `body` | string | 是 | 特定格式的原始证明轨迹载荷（必须非空）。 |
| `body_hash` | string | 是 | `body` 的小写 64 位十六进制 BLAKE3 摘要。由 `kernel_only` 检查以检测生成后的修改。 |
| `source_solver` | string \| `null` | 否 | 可选的自由格式溯源字符串，用于标识生成该证书的验证器构建版本。 |

使用后端无关 `verum_canonical` 格式的 `proof.cert.json` 示例：

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## 支持的证书格式（`verum cert-replay formats`） {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` 会列举结构分解器能够识别的 **6** 种证书格式：四种后端无关或跨求解器轨迹格式，加上主、次 SMT 后端各自的一种原生证明格式。

| 格式 / 别名 | `decompose_cert` 解析的轨迹语法 | 注释语法 |
| --- | --- | --- |
| `verum_canonical`（别名：`canonical`、`verum`） | 面向行：`step <id> <rule> [<premise>...] : <conclusion>` | `;` 至行尾 |
| `alethe` | 括号形式：`(assume <id> <expr>)`、`(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`、`(anchor ...)` | `;` 至行尾 |
| `lfsc_pattern`（别名：`lfsc`） | 嵌套 S-表达式，其列表头部原子需在规范规则注册表中可解析 | `;` 至行尾 |
| `open_smt`（别名：`opensmt`、`opensmt2`） | 面向行：`<id> := <rule> [<premise>...] : <conclusion>` | `;` 至行尾 |
| `mathsat`（别名：`mathsat5`） | 面向行：`<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` 至行尾 |
| 主求解器原生证明格式 | 深度优先遍历的嵌套 S-表达式树 `(rule_name <subproof>* <conclusion>)` | `;` 至行尾 |

运行 `verum cert-replay formats --output json` 可查看当前工具链构建中注册的精确 6 个格式标识符：

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

列出某种格式仅表示结构分解器能够解析其步骤语法并检查其规则名称——并**不**代表支持语义推理回放。

## 已识别的回放后端（`verum cert-replay backends`） {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` 会列举 **6** 个已识别的后端槽位：

- **`kernel_only`**（别名：`kernel`，`is_intrinsic: true`）：Verum 内置的结构检查基线。在 `replay` 与 `cross-check` 中始终最先运行。返回 `StructuralOnly` 或 `Rejected`（绝不返回 `Accepted`）。
- **外部适配器槽位**（`is_intrinsic: false`）：`verit`、`open_smt`（别名：`opensmt`、`opensmt2`）、`mathsat`（别名：`mathsat5`），以及 `verum cert-replay backends` 打印的主、次 SMT 求解器槽位。

:::warning{title="外部推理回放适配器尚未实现"}
选择任何外部后端都会产生带有消息 `certificate inference replay adapter for <backend> is not implemented` 的 `ReplayVerdict::Error`。在 `PATH` 上安装求解器可执行文件并**不会**使该适配器变为已实现。测试替身（`MockReplayEngine`）仅存在于 crate 单元测试中，无法通过 CLI 选择。
:::

`verum cert-replay backends --output json` 的输出形态示例：

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## 结构检查阶段与 `Rejected` 诊断信息 {#structural-inspection-stages-and-rejected-diagnostics}

每次运行 `replay` 和 `cross-check` 时，都会先让 `KernelOnlyReplayEngine` 依次通过六项连续检查。任意检查失败均返回 `ReplayVerdict::Rejected` 并附带对应阶段的 `reason`：

| 阶段 | 执行的检查 | 拒绝 `reason` |
| --- | --- | --- |
| 1. 主体存在性 | `body` 非空 | `empty body` |
| 2. 结论存在性 | `conclusion` 非空 | `empty conclusion` |
| 3. 理论白名单 | `theory` 位于 `KNOWN_THEORIES`（20 种 SMT-LIB 逻辑：`QF_BV`、`QF_LIA`、`QF_LRA`、`QF_NIA`、`QF_NRA`、`QF_UF`、`QF_UFLIA`、`QF_UFLRA`、`QF_UFNIA`、`QF_UFNRA`、`LIA`、`LRA`、`NIA`、`NRA`、`UF`、`UFLIA`、`UFLRA`、`UFNIA`、`UFNRA`、`ALL`） | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. BLAKE3 完整性 | 重新计算的 `body` BLAKE3 十六进制摘要等于 `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. 步骤分解 | `decompose_cert` 按 `format` 将 `body` 解析为一条或多条 `InferenceStep` 记录 | `cert body malformed (line N): <detail>` 或 `cert body decomposed to zero steps` |
| 6. 规则名称注册表 | 每个步骤的 `rule` 都映射到 `KERNEL_RULE_REGISTRY` 中的条目（命题/消解、德摩根/ITE/XOR、等式、肯定前件/假设、量词/绑定器、线性/非线性算术、数组、重写、定义与闭合标记） | `rules not in canonical kernel-rule registry: <sorted list>` |

当全部六项检查均通过时，`kernel_only` 发出 `StructuralOnly` 并附带 `detail`：

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## 实战示例 {#worked-examples}

### 内联结构检查（纯文本） {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

该命令会打印完整报告并以非零状态退出，因为仅凭结构检查并不能确立证明权威性。

### JSON 报告（`--output json`） {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Markdown 报告（`--output markdown`） {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### 被拒绝的证书（未注册规则） {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### 交叉检查报告（`verum cert-replay cross-check`） {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## 结果权威性与退出状态 {#result-authority-and-exit-status}

| 结果 | 含义 | 是否确立证明权威性？ |
| --- | --- | --- |
| `StructuralOnly` | 已检查完整性、理论、语法与规则名称；未检验逻辑推理有效性。 | 否 |
| `Accepted` | 所选适配器重新检查了证明步骤并接受该证书（需要已实现且具有显式信任边界的推理回放适配器）。 | 取决于适配器 |
| `Rejected` | 检查或回放拒绝了该产物；请查看 `reason` 定位失败阶段。 | 否 |
| `ToolMissing` | 所请求的外部回放可执行文件在 `PATH` 上不可用。 | 否 |
| `Error` | 回放适配器尚未实现，或因内部/传输错误而失败。 | 否 |

### 退出码契约 {#exit-code-contract}

- 当 `--output` 有效时，`verum cert-replay formats` 和 `verum cert-replay backends` 以退出码 `0` 退出。
- `verum cert-replay replay` 与 `verum cert-replay cross-check` 在返回状态前始终打印完整报告（`plain`、`json` 或 `markdown`）。只要缺少证明权威性——包括 `kernel_only` 返回 `StructuralOnly`、外部后端返回 `Error` 或 `ToolMissing`，或运行 `cross-check` 时未带 `--require-consensus`——二者均以**非零状态**退出。去掉 `--require-consensus` 绝不会把结构检查或缺失适配器变成通过的退出码。

原生定理认证要求结构良构的陈述、对照该陈述检查的证明项、显式假设以及从源码忠实繁饰的过程。跨格式认证还额外要求保持陈述语义的转换以及目标系统的校验。无论是证书文件名还是结构检查通过，都不能确立这些义务。

## 校验契约 {#validation-contract}

| 规则 | 错误信息 |
| --- | --- |
| `--output` 不是 `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| 未知的 `--format` | 无效参数错误，列出已识别的格式名称与别名 |
| 未知的 `--backend` | 无效参数错误，列出已识别的后端名称 |
| 内联 `--theory`、`--conclusion` 或 `--body` 为空 | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| `--cert` 文件不可读或为无效 JSON | I/O 失败或 `cert file <path> must be valid SmtCertificate JSON: ...` |

## 另请参阅 {#see-also}

- **[原生证明回放](./native-proof-replay.md)** —— 经内核检验的原生判断（`verum-native/1`）与源码证明载体。
- **[验证 → 证明导出](../verification/proof-export.md)** —— 产物区分表与当前导出边界。
- **[验证 → 可信内核](../verification/trusted-kernel.md)** —— 可移植的原生 `proof_checker` 与可信计算基。
- **[CLI 参考](./cli.md#smt-certificate-replay)** —— 顶层 CLI 摘要。
