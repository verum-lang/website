---
sidebar_position: 20
title: SMT 证书检查
description: "Verum 文档：SMT 证书检查。"
locale: "zh"
canonicalId: "tooling/cert-replay"
canonicalSha256: "cf87163eeb12b70d"
slug: "/zh/docs/tooling/cert-replay"
---

# SMT 证书检查 {#smt-certificate-inspection}

`verum cert-replay` 用于检查 SMT 证书格式并汇总适配器结果。`kernel_only` 适配器仅检查主体哈希、可识别的理论、语法以及已注册的规则名称。它**不会**验证每一步推理从前提到结论的逻辑有效性。其成功结果是 `StructuralOnly`，而非 `Accepted`。

一份证书完全可能包含一个错误的结论以及一个刚刚重新计算出来且完全匹配的哈希。同样地，识别出规则名 `refl` 也并不意味着其结论中的两个项必然相等。完整性检查和规则名覆盖率固然是有用的诊断信息，但二者都无法将 SMT 求解器移出可信计算基。

对于原生证明项，请使用[原生判断回放](./native-proof-replay.md)，它会使用两个 Verum 原生检查器来检验精确陈述。

## 命令 {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` 和 `cross-check` 始终会保留内核检查结果。当仅存在结构性证据时，二者均返回非零退出状态，即便 `cross-check` 未传入 `--require-consensus` 也是如此。失败时仍可通过纯文本、JSON 和 Markdown 格式输出报告。缺少所请求的适配器或工具同样会阻止成功返回；去掉 `--require-consensus` 并不会绕过这些要求。

外部推理回放适配器尚未实现。选择 Z3、CVC5、veriT、OpenSMT 或 MathSAT 会产生指明缺失适配器的 `Error`。在本地安装对应求解器可执行文件并不会使该适配器变为已实现。测试替身（test doubles）仅存在于单元测试构建中，无法通过 CLI 选择。命令中列出某个后端或格式，并不代表支持语义回放。

## 结果权威性 {#result-authority}

| 结果 | 含义 |
| --- | --- |
| `StructuralOnly` | 已检查完整性与语法；尚未确立推理有效性。 |
| `Accepted` | 所选适配器报告回放成功。必须明确其实现方式与信任边界。 |
| `Rejected` | 检查或回放拒绝了该产物；请排查对应诊断阶段。 |
| `ToolMissing` | 所请求的适配器无法运行。 |
| `Error` | 回放未能产生可用结果。 |

原生定理认证需要良构的陈述、针对该陈述检验过的证明项、显式假设以及从源码忠实繁饰（elaboration）的结果。跨格式认证还额外需要保持陈述等价的翻译，以及由目标系统执行的真实检查。无论是证书文件名本身，还是成功执行导出命令，都不足以确立上述义务已获满足。
