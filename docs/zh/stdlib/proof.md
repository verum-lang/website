---
sidebar_position: 2
title: "proof（证明基础设施）"
description: "携带证明的代码包、精化反射、前状态契约快照、标准策略库与内核桥接声明。"
status: partial
status_detail: "在解释器下，core.proof.pcc 已稳定（stable），core.proof.{reflection, contracts_old, kernel_bridge} 具备部分解释器覆盖（精化可反射性、前状态 ContractsSnapshot 与框架义务分析，以及 K-Refine 载体别名）；core.proof.tactics 仍未经审计（unaudited）。运行时证明容器仅保存产物，其本身并不确立逻辑上的认可。"
locale: "zh"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/zh/docs/stdlib/proof"
---

# `core.proof` — 证明基础设施 {#core-proof-proof-infrastructure}

`core.proof` 位于 **Ring 4（`core/rings.toml` 中的 `language-services`）**，为 Verum 提供标准库级别的证明基础设施：携带证明的代码（Proof-Carrying Code）包、精化反射、前状态契约框架分析、标准策略（tactic）库以及内核桥接声明。

`core.proof` 声明了五个子模块，未在根模块重新导出，因此使用方只需挂载各自需要的子接口（例如 `mount core.proof.pcc.*;` 或 `mount core.proof.tactics.*;`）。

:::warning{title="容器与桥接并不确立逻辑认可"}
`core.proof` 中的运行时容器仅用于保存证明产物与元数据；构造 `ProofBundle`、附加 `@verify(certified)` 或引用 `kernel_bridge` 声明都**不**构成逻辑上的认可。可移植证明检查器与作用域源码繁化器（elaborator）独立于这些运行时载体；请参阅[验证配置文件](/zh/docs/verification/knowledge-systems)。

标准库中的 `core.verify.kernel_v0` 模型同样独立于原生检查器，不得被解读为生产内核的已验证实现或可靠性证明。
:::

## 选择证明子模块 {#choosing-a-proof-submodule}

| 需求 | 使用 | 模块 |
| --- | --- | --- |
| 在 VBC 模块中打包与查找内容寻址的 SMT 证明证书 | `ProofBundle`、`ProofCertificate`、`GoalHash`、`empty_bundle`、`bundle_add` | `core.proof.pcc` |
| 将纯 Verum 函数反射为 SMT-LIB 声明与定义公理 | `ReflectedFunction`、`is_reflectable`、`to_smtlib_decl`、`to_smtlib_axiom` | `core.proof.reflection` |
| 追踪前状态 `old(...)` 契约快照并计算框架义务 | `ContractsSnapshot`、`OldExpr`、`Postcondition`、`compute_frame_obligations` | `core.proof.contracts_old` |
| 组合标准证明策略（算术、逻辑、结构、重写、元策略） | `basic`、`arithmetic`、`logical`、`structural`、`rewrite`、`combinators`、`forward`、`meta` | `core.proof.tactics` |
| 引用 K-Refine 前置条件别名与 `@framework` 内核桥接类型 | `StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`、桥接声明 | `core.proof.kernel_bridge` |
| 配置渐进式验证级别/证书或模态/线性/分离逻辑 | [`core.verify`](./verify) 或 [`core.logic`](./logic) | 同级验证与逻辑模块 |

## 快速开始 {#quick-start}

使用 `core.proof.pcc`（在解释器下已验证为 **stable**）组装一个内容寻址的 `ProofBundle`：

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## 模块总览 {#module-map}

| 子模块 | 职责 | 关键条目 |
|---|---|---|
| `core.proof.pcc` | 内容寻址的 Necula 风格证明包 | `GoalHash`、`ProofCertificate`、`BundleMetadata`、`ProofBundle`、`empty_bundle`、`bundle_add`、`bundle_lookup`、`bundle_size`、`bundle_remove`、`bundle_clear` |
| `core.proof.reflection` | 纯函数向 SMT-LIB 声明与公理的反射 | `ReflectedFunction`、`ReflectabilityVerdict`、`reflected_fn`、`try_reflected_fn`、`is_smtlib_simple_symbol`、`is_smtlib_sort_safe`、`is_reflectable`、`to_smtlib_decl`、`to_smtlib_axiom` |
| `core.proof.contracts_old` | 前状态 `old(...)` 契约快照与框架分析 | `ContractsSnapshot`、`OldExpr`、`Postcondition`、`ContractsFrame`、`FrameAnalysis`、`compute_frame_obligations`、`analysis_is_clean` |
| `core.proof.tactics` | 标准策略库（8 个子模块，通过 `mount core.proof.tactics.*;` 重导出） | `basic`、`arithmetic`、`logical`、`structural`、`rewrite`、`combinators`、`forward`、`meta` |
| `core.proof.kernel_bridge` | K-Refine 前置条件别名与面向内核内建函数的 `@framework` 桥接 | `StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`、9 个严格参数化桥接、20 个零参数桥接 |

---

## 携带证明的代码 — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` 表示 Necula 风格的证明包（proof bundle）：VBC 模块可以携带其编译过程所消解的 SMT 目标的证明证书，从而使下游消费者无需调用完整编译器即可离线重新验证这些证明。

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // SMT-LIB 目标的确定性哈希

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // 渲染后的 SMT-LIB 目标
    public solver: Text,                 // 例如 "verum-native"、"smt"、"portfolio"、"manual"
    public proof_object: Text,           // 求解器原生证明项（base64）
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` 与 `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

证书以目标哈希摘要为键存储在 `Map<Text, ProofCertificate>` 中，提供 **O(1) 均摊**查找（`bundle_lookup`）与 **O(1)** 数量查询（`bundle_size`）。运行时统计信息保存在 `b.metadata` 上：

- `empty_bundle` 将 `certificate_count` 与 `total_duration_ms` 初始化为 `0`。
- `bundle_add` 在目标哈希冲突时具有幂等性：替换既有摘要会按耗时差值更新 `total_duration_ms`，而不会重复累加 `certificate_count`。
- `bundle_remove` 在摘要存在时移除过期条目并递减两个计数器（否则原样返回证明包）。
- `bundle_clear` 清空所有证书并将两个计数器重置为零，同时保留 `compiler_version` 与 `source_path`。

`GoalHash` 与 `ProofCertificate` 均实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`；`GoalHash` 还实现了 `Hash` 和 `Clone`。若需合并两个证明包，请对第二个证明包的 `certificates` 映射条目折叠应用 `bundle_add`。

### 示例 {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### 嵌入 VBC {#embedding-into-vbc}

当 `@verify(certified)` 生效时，`verum_vbc` 会将 `ProofBundle` 序列化到 VBC 归档的 `proof_certificates` 节中。消费者可以根据自身部署策略信任该证书、通过将 `cert.goal_text` 与 `cert.proof_object` 馈入检查器进行离线重验证，或拒绝缺少或携带无效证明包的归档。

---

## 精化反射 — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` 公开了用于让纯的、全的、封闭的用户谓词作为定义公理出现在 SMT 求解器中（而非保持为未解释符号）的数据模型与 SMT-LIB 渲染器。

### `ReflectedFunction` 与 SMT-LIB 注入防护 {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

由于被反射的公理会进入所有下游求解器查询，构造过程会执行严格的 SMT-LIB v2.6 校验以防止子句注入：

- `parameters.len()` 必须等于 `parameter_sorts.len()`。
- `name` 以及每个参数名都必须满足 `is_smtlib_simple_symbol`（非空 ASCII 字母或 SMT-LIB v2.6 简单符号标点，后接相同字符集或数字；带引号的 `|...|` 符号会被刻意拒绝）。
- `return_sort` 以及每个参数类别（sort）都必须满足 `is_smtlib_sort_safe`（非空、不超过 256 字节、括号配对平衡，且不含 `;`、`|`、`"`、`\`、DEL 或除空格与制表符以外的 C0 控制字节）。
- `reflected_fn` 在违反上述规则时触发 panic；针对不可信或反序列化输入，请使用返回 `Maybe.None` 的 `try_reflected_fn`。

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

当且仅当三个条件同时成立时，函数才能通过可靠性关卡：纯函数（不含 `Mutates` / `IO` / `Async` / `Fallible` 计算属性）、可证明全函数（total），以及封闭（仅引用自身参数和已被反射的符号）。`ReflectabilityVerdict` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

### SMT-LIB 渲染 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` 生成 `(declare-fun NAME (S1 ... Sn) S)`。
- `to_smtlib_axiom` 生成 `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`，对于零元函数则生成 `(assert (= (NAME) BODY))` —— 从而停留在无需 `define-fun-rec` 的一阶逻辑片段内。

### 示例 {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## 前状态契约快照 — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` 为通过 `old(expr)` 将执行后状态与执行前状态进行比较的后置条件（常见于 Eiffel、JML、Dafny 与 SPARK）提供标准库级别的数据结构与框架分析检查器。

:::note{title="为何模块命名为 contracts_old"}
`_old` 后缀指的是函数后置条件中的 **`old(expr)` 前状态快照运算符** —— 它**不是**弃用标记。对于在 `ensures` 子句中引用调用前值的可变函数，该模块是当前且承重的组件。
:::

### 类型与操作 {#types-and-operations}

快照基于 `Map<Text, Text>` 实现，后置条件和框架基于 `Set<Text>` 实现，因此查找与成员检查均为 **O(1) 均摊**时间复杂度，框架分析的运行时间为 **O(|old_refs| + |modifies|)**。

| 类型 | 构造函数与函数 | 语义 |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`、`snapshot_record(s, loc, value)`、`snapshot_lookup(&s, loc) -> Maybe<Text>`、`snapshot_size(&s) -> Int` | 以位置名称为键的前状态映射；后写入者覆盖；`Maybe.None`（未追踪）与 `Maybe.Some("")`（已追踪的空字符串）严格区分 |
| `OldExpr` | `OldExpr { location: Text }`、`old_expr(location: Text) -> OldExpr` | 对由 `old(...)` 捕获的位置的抽象引用 |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`、`postcondition_empty()`、`postcondition_with_old(p, loc)`、`postcondition_with_post(p, loc)` | 追踪通过 `old(...)` 读取的位置以及在后状态中受到约束的位置 |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`、`frame_empty()`、`frame_with(f, loc)`、`frame_contains(&f, loc) -> Bool` | 声明函数被允许修改的位置集合 |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`、`analysis_is_clean(a: &FrameAnalysis) -> Bool` | 报告 `locations_to_snapshot`、`unconstrained_modifications`（在框架内被修改但从未通过 `old(...)` 引用的位置）以及 `redundant_old_refs`（在框架外通过 `old(...)` 引用的位置，因而恒等于后状态） |

### 示例：检查可变契约的框架义务 {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // 建模：fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // 添加一个未受约束的可修改位置将触发警告
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## 标准策略库 — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` 将 Verum 的内置证明策略按主题组织为八个子模块，并公开重导出全部成员，因此只需一条 `mount core.proof.tactics.*;` 即可将整个策略库引入作用域。项目本地的策略定义会遮蔽导入的 cog，后者又会遮蔽标准库。

### 1. 基础策略（`core.proof.tactics.basic`） {#1-basic-core-proof-tactics-basic}

在证明消解阶梯中优先尝试的零 SMT 结构闭合器：

| 策略 | 行为 |
|---|---|
| `refl()` | 闭合语法自反性（`x == x`、`x <= x`、`x >= x`、`Path<A>(a, a)`）；不执行化简 |
| `assumption()` | 使用最近声明的匹配局部假设闭合目标 |
| `trivial()` | 按顺序执行 `first { refl; assumption; simp }` |
| `exact(term: Expr)` | 使用显式提供的、经内核结构校验的证明项闭合目标 |
| `by_axiom(name: Text)` | 按名称查找并应用已注册的公理，并保留其用于审计的框架归属 |

### 2. 算术策略（`core.proof.tactics.arithmetic`） {#2-arithmetic-core-proof-tactics-arithmetic}

在 `first { ... }` 块中按代价从低（`norm_num` / `omega`）到高（`nlinarith`）依次排列算术尝试：

| 策略 | 逻辑片段 |
|---|---|
| `norm_num()` | 常量字面量规范化（`2 + 3 == 5`、`3 < 5`） |
| `omega()` | 带常量缩放的 `Int` 上无量词线性整数算术（LIA） |
| `linarith()` | `Float` / `Real` 上的线性实数/有理数算术（LRA） |
| `nlinarith()` | 整数与实数上的非线性多项式算术 |
| `ring()` | 交换环多项式规范化（对于纯环恒等式比非线性 SMT 更快） |
| `field()` | 允许除法的域规范化；会生成 `denominator != 0` 附加条件 |

### 3. 逻辑策略（`core.proof.tactics.logical`） {#3-logical-core-proof-tactics-logical}

| 策略 | 行为 |
|---|---|
| `intro()` / `intro_as(name: Text)` | 引入蕴含前件（`P -> Q`）或全称绑定变量（`forall x: T. P(x)`） |
| `split()` | 将合取目标 `P && Q` 拆分为子目标 `P` 和 `Q` |
| `left()` / `right()` | 选择析取目标 `P \|\| Q` 的左分支或右分支 |
| `witness(term: Expr)` | 为存在量词目标 `exists x: T. P(x)` 提供见证 `t` |
| `auto()` | 默认主力策略：`trivial` → `simp` → `intro` → 结构联结词 → `smt` 回退 |
| `smt()` | 按能力路由的 SMT 求解器分发 |
| `blast()` | 跨多种策略的并行组合搜索（最先成功者胜出） |
| `by_contradiction()` | 经典反证法（否定目标并推导出 `False`） |

### 4. 结构策略（`core.proof.tactics.structural`） {#4-structural-core-proof-tactics-structural}

消费为 Verum 归纳和类型（`type T is A | B(...)`）派生的归纳与分情况讨论原理：

| 策略 | 行为 |
|---|---|
| `induction(var: Hypothesis)` | 对 `var` 执行结构归纳，为每个构造器打开一个子目标，并为递归位置提供归纳假设 |
| `induction_on(measure: Expr)` | 基于递减度量 `m: T -> Nat` 的良基归纳 |
| `destruct(var: Hypothesis)` | 对 `var` 的各个变体进行非归纳的分情况拆分，并赋予新的载荷名称 |
| `destruct_as(var: Hypothesis, names: List<Text>)` | 显式命名每个构造器载荷的分情况拆分 |
| `case(prop: Expr)` | 对命题进行经典二分情况拆分（`P` 与 `¬P`） |
| `cases(var: Hypothesis)` | `destruct` 后对每个分支使用 `trivial` / `auto` 闭合的简写形式 |

### 5. 重写策略（`core.proof.tactics.rewrite`） {#5-rewrite-core-proof-tactics-rewrite}

| 策略 | 行为 |
|---|---|
| `simp()` | 使用当前活跃的化简引理集规范化直至到达不动点 |
| `simp_with(lemmas: List<Expr>)` | 仅使用显式引理列表运行化简器 |
| `rewrite(eq: Expr)` | 给定 `eq: a == b`，将出现的 `a` 重写为 `b` |
| `rewrite_reverse(eq: Expr)` | 给定 `eq: a == b`，将出现的 `b` 重写为 `a` |
| `unfold(name: Text)` / `fold(name: Text)` | 展开或重新折叠带 `@logic` 注解的定义 |
| `change(new_goal: Expr)` | 将目标替换为定义上相等的表达式 |
| `symm()` | 将 `a == b` 翻转为 `b == a` |
| `trans(mid: Expr)` | 将 `a == c` 拆分为 `a == mid` 与 `mid == c` |
| `congr()` | 对匹配头符号应用同余律（`f(x, y) == f(a, b)` → `x == a`、`y == b`） |

### 6. 组合子（`core.proof.tactics.combinators`） {#6-combinators-core-proof-tactics-combinators}

| 策略 | 表面语法 / 编程语义 |
|---|---|
| `skip()` / `fail()` | 幺半群单位元：`skip` 不改变状态即成功；`fail` 总是失败 |
| `seq(first: Tactic, then: Tactic)` | 顺序组合（`first; then`），对 `first` 产出的每一个子目标运行 `then` |
| `orelse(primary: Tactic, fallback: Tactic)` | 尝试 `primary`；失败时运行 `fallback`（`primary \| fallback`） |
| `try_tactic(body: Tactic)` | 尽力尝试 `try { body }`（等价于 `body \| skip`） |
| `repeat_n(count: Int, body: Tactic)` | 至多重复 `count` 步的有界重复（失败或目标未变化时停止） |
| `repeat_until_done(body: Tactic)` | 无界重复，当目标不再变化时自动停止 |
| `first_of(alternatives: List<Tactic>)` | 按顺序尝试备选策略并采用首个成功结果 |
| `all_goals(body: Tactic)` | 对每个未闭合子目标独立应用 `body`；任一子目标失败则整体失败 |
| `focus(index: Int, body: Tactic)` | 将执行范围限制在第 `index` 个子目标上 |
| `case_focus(label: Text, body: Tactic)` | 聚焦于由 `intro_as` 或 `case` 引入的具名子目标 |
| `per_goal_split(branches: List<Tactic>)` | 将 `branches` 一一对应地分发到各个未闭合子目标（数量不匹配时失败） |
| `solve(body: Tactic)` | 完全消解守卫：运行 `body`，若仍有未闭合目标则失败 |

策略化简器强制执行的组合子代数定律：

- `skip ; t ≡ t` 与 `t ; skip ≡ t`（顺序组合的左右单位元）
- `(t ; u) ; v ≡ t ; (u ; v)`（结合律）
- `fail | t ≡ t` 与 `t | fail ≡ t`（备选组合的左右单位元）
- `repeat_n(0, t) ≡ skip` 与 `repeat_n(1, t) ≡ t`
- 只要仍有未闭合目标，`solve { skip } ≡ fail`

### 7. 前向推理（`core.proof.tactics.forward`） {#7-forward-reasoning-core-proof-tactics-forward}

| 策略 | 行为 |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | 通过 `proof` 证明中间结论 `ty`，并将其作为 `name` 绑定到局部假设上下文中 |
| `apply_with(lemma_name: Text, args: List<Expr>)` | 按声明顺序传入显式类型/项实例化参数来应用引理 |

### 8. 策略元原语（`core.proof.tactics.meta`） {#8-tactic-meta-primitives-core-proof-tactics-meta}

| 策略 | 行为 |
|---|---|
| `quote(body: Tactic)` | 将策略表达式延迟为可操作的句柄 |
| `unquote(handle: Tactic)` | 执行被引用的策略句柄（满足结构往返定律 `unquote(quote(t)) ≡ t`） |
| `goal_intro()` | 捕获当前目标表达式的不可变值快照，用于基于形态的分发 |
| `hypotheses_intro()` | 捕获当前局部假设列表的值快照 |

### 示例：组合前向链接与消解守卫 {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## 内核桥接 — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` 公开了与 `crates/verum_kernel/` 中的算法型内核分发器配对的 `@framework` 公理声明（可通过 `verum audit --kernel-intrinsics` 与 `verum audit --kernel-discharged-axioms` 检查）。

:::warning{title="信任边界"}
`core.proof.kernel_bridge` 中的每个声明都是 `@framework` 公理，而非独立的 Verum 证明体。引用桥接公理只会在审计图中记录对相应 Rust 内核模块的依赖；它既不构造具体的语义模型，也不消解独立的定理前提。
:::

### K-Refine 前置条件别名 {#k-refine-precondition-aliases}

四个精化类型别名将内核分发器的前置条件直接提升到参数类型中，从而在内核的 `K-Refine` 规则下，非法调用在类型构造阶段（到达分发器之前）即会失败：

| 别名 | 定义 | 作用 |
|---|---|---|
| `StrictPos` | `Int{> 0}` | 非空图大小、纤维数量与见证层级计数 |
| `NonNegInt` | `Int{>= 0}` | 非负序数层级、截断指标与宇宙指标 |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-范畴或更高层级（例如拉直、满-单分解） |
| `True` | `Bool{== true}` | 强制布尔前置条件见证（Giraud 公理、Pronk BF1–BF5、SAFT 条件） |

### 严格参数化桥接 {#strict-parameterised-bridges}

| 公理 | 参数 | 底层内核例程 |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` 内核规则 |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### 零参数内核桥接 {#zero-argument-kernel-bridges}

| 类别 | 公理 |
|---|---|
| Yoneda 与 Kan 扩张 | `kernel_yoneda_embedding`、`kernel_kan_extension` |
| 纤维化与拉直 | `kernel_straightening_equivalence`、`kernel_grothendieck_construction` |
| 伴随与反射子范畴 | `kernel_saft_adjunction`、`kernel_reflective_subcategory_aft` |
| 等价、极限与截断 | `kernel_whitehead_promote`、`kernel_compute_colimit`、`kernel_specialised_limits`、`kernel_truncate_to_level` |
| 分解、分式与拓扑斯 | `kernel_epi_mono_factorisation`、`kernel_n_truncation_factorisation`、`kernel_pronk_bicat_fractions`、`kernel_infinity_topos` |
| 基础、策略与审计门控 | `kernel_zfc_self_recognition`、`kernel_godel_coding`、`kernel_tactics_industrial`、`kernel_cross_format_gate`、`kernel_mechanisation_roadmap`、`kernel_msfs_self_contained` |

---

## 一致性状态 {#conformance-status}

| 子模块 | 状态 | 一致性套件与说明 |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) —— `GoalHash`、`ProofCertificate`、`ProofBundle` 的添加/查找/移除/清空/幂等性 |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) —— `ReflectabilityVerdict` 与 `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) —— 前状态 `ContractsSnapshot`（`None` 与 `Some("")`）、`old_expr`、`Postcondition`、`ContractsFrame` 以及 `compute_frame_obligations` / `analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | 八个标准策略子模块 |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) —— K-Refine 载体别名（`StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`）；`@framework` 内核桥接公理另行处理 |

## 另请参阅 {#see-also}

- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** —— `@logic` 反射用户指南。
- **[验证 → 证明](/zh/docs/verification/proofs)** —— 产出证明证书的定理与引理语法。
- **[验证 → 策略 DSL](/zh/docs/verification/tactic-dsl)** —— 编写自定义策略与组合子。
- **[验证 → 契约](/zh/docs/verification/contracts)** —— `requires`、`ensures` 与 `old(...)` 后置条件。
- **[验证 → 可信内核](/zh/docs/verification/trusted-kernel)** —— 原生证明检查器架构。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** —— 求解器如何使用反射公理与证书。
- **[架构 → VBC 字节码](/zh/docs/architecture/vbc-bytecode)** —— VBC 归档中的 `proof_certificates` 节。
- **[标准库 → verify](/zh/docs/stdlib/verify)** —— 验证级别、尝试策略、证书与可靠性清单。
- **[标准库 → meta](/zh/docs/stdlib/meta)** —— `core.meta.tactic` 与编译期元编程。
