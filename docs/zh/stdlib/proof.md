---
sidebar_position: 2
title: proof
description: 携带证明的代码包与精化反射——所有公共类型。
status: regression-only
locale: "zh"
canonicalId: "stdlib/proof"
canonicalSha256: "dea312a186f00af0"
slug: "/zh/docs/stdlib/proof"
---

# `core.proof` — 证明基础设施 {#core-proof-proof-infrastructure}

用于证明包存储与反射的运行时支持。包含两个公共文件以及一个遗留文件。这些容器仅用于保留产物；构造一个证明包或附加 `@verify(certified)` 并不构成逻辑上的认可。可移植检查器与作用域源码繁化器（elaborator）独立于这些运行时载体之外；请参阅[验证配置文件](../verification/knowledge-systems.md)。

标准库中较早期的 `core.verify.kernel_v0` 模型同样独立于原生证明内核。其未完成的替换与归约例程不得被解读为经过验证的实现或生产内核的可靠性证明。

| 文件 | 内容 |
|---|---|
| `pcc.vr` | `GoalHash`、`ProofCertificate`、`ProofBundle`、`BundleMetadata`、`BundleCert` 及包操作 |
| `reflection.vr` | `ReflectedFunction`、`ReflectabilityVerdict`、反射的 SMT-LIB 渲染 |
| `contracts_old.vr` | 遗留契约机制（内部使用；已被 `verum_verification` 中的霍尔逻辑取代） |

---

## 携带证明的代码 — `pcc.vr` {#proof-carrying-code-pcc-vr}

Necula 风格的证明包（proof bundle）：VBC（Verum 字节码）模块可以携带其编译过程所消解的 SMT 目标的证明证书，从而使下游消费者无需调用整个编译器即可重新验证这些证明。

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SMT-LIB 目标的 SHA-256 摘要

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // 渲染后的 SMT-LIB 目标
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // 求解器原生证明项（base64 编码）
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601 格式
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type BundleCert is { hash: GoalHash, cert: ProofCertificate };

type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

// v0.1 公开接口（权威定义见 core/proof/pcc.vr）
public fn empty_bundle(compiler_version: Text, source_path: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
```

运行时统计信息直接通过证明包自身的 `b.metadata.certificate_count` 和 `b.metadata.total_duration_ms` 提供——构造函数 `empty_bundle` 会初始化这些字段，而 `bundle_add` 会在每次插入时递增它们，因此调用方无需单独的访问器。合并语义（将两个证明包合并为一个）留待未来版本实现——目前调用方只需遍历第二个证明包的 `certificates` 列表并折叠调用 `bundle_add` 即可。

### 示例 {#example}

```verum
let mut bundle = empty_bundle("verum-0.32", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    duration_ms = 3,
    timestamp = "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(bundle.clone(), "g/binary_search/postcond#1") {
    Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    None    => print("no certificate found"),
}
```

### 嵌入到 VBC 中 {#embedding-into-vbc}

当 `@verify(certified)` 生效时，`verum_vbc` 会将 `ProofBundle` 序列化至 VBC 归档文件的 `proof_certificates` 节中。消费者可以：

- **信任**该证书并跳过验证；
- **离线重验证**，通过将 `cert.goal_text` 与 `cert.proof_object` 回传给指定的 `solver` 进行校验；
- **拒绝**缺失或无效的证明包。

---

## 精化反射 — `reflection.vr` {#refinement-reflection-reflection-vr}

允许用户定义的纯谓词作为定义出现在 SMT 求解器中。**可靠性闸门（soundness gate）** 强制规定只有纯（pure）、单表达式（single-expression）且封闭（closed）的函数才可反射——其余函数在编译器中保持未解释（uninterpreted）状态。

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;
```

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

当且仅当上述三个条件同时满足时，函数才是可反射的。典型的失败原因包括：调用了 I/O、缺少递减度量（decreases measure）的非结构化递归，以及从环境中捕获了自由变量。

### SMT-LIB 渲染 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` 生成 `(declare-fun NAME (S₁ … Sₙ) S)` —— 一个未解释函数声明。
- `to_smtlib_axiom` 生成 `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))` —— 或者对于零元函数生成 `(assert (= (NAME) BODY))`。采用全称量化等式而非递归定义，可使求解器保持在一阶逻辑片段内，而无需依赖 `define-fun-rec` 支持。

### 示例 {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// 编译器生成等价的 ReflectedFunction：
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// 求解器所看到的是公理形式：
let ax = to_smtlib_axiom(r);
```

现在 `Sorted<Int> is List<Int> { is_sorted(self) }` 就是一个可用的精化类型，其中 `is_sorted` 作为一个具名谓词，SMT 求解器可以按需对其进行展开。

---

## 交叉引用 {#cross-references}

- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** — 用户侧接口。
- **[验证 → 证明](/zh/docs/verification/proofs)** — 生成这些证书的定理/引理 DSL。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** — 求解器如何消费这些类型。
- **[架构 → VBC 字节码](/zh/docs/architecture/vbc-bytecode)** — VBC 归档文件中的 `proof_certificates` 节。
