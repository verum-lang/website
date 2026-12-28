---
sidebar_position: 4
title: 可信内核
description: "Verum 文档：可信内核。"
locale: "zh"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/zh/docs/verification/trusted-kernel"
---

# 可信内核 {#the-trusted-kernel}

Verum 在同一个 crate 中包含一个精简的证明项检查器以及一套更广泛的验证基础设施。
本页介绍最小证书演算及其周边的审计机制。一份被接受的证书在受制于该入口点自身
实现及其执行环境的前提下，确立了该入口点所检查的形式化判断。

| 界面 | 职责 |
|---|---|
| `proof_checker` | 直接检查封闭的依赖类型与普通归纳证书 |
| `proof_checker_nbe` | 针对同一片段的替代转换与检查算法 |
| `kernel_v0` 与 `KernelRuleId` | 引导描述、规则清单与声明的元理论需求 |

[架构边界](../architecture/trusted-kernel.md)将这些机制与更广泛的 `CoreTerm` 演算
及 SMT 认证区分开来。[知识系统配置文件](./knowledge-systems.md)则描述了在 Noesis 中
可复现的准入与使用方式。

---

## 快速开始 {#quick-start}

通过证明义务流水线运行一个有界中点引理及对应的可执行函数：

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. 为何采用 LCF，且为何保持精简 {#1-why-lcf-and-why-so-small}

证明项路线遵循“小型可信检查器”原则，这也是 LCF 风格系统与现代证明辅助工具的核心。
证明构造过程可以很复杂，但是否接受则由显式的检查规则决定。

1. 一个固定的演算系统规定了项、判断以及转换规则。
2. 策略（tactics）或其他生成器在该演算中提出证明项。
3. 检查器根据完整的声明类型来验证每一个证明项。

其条件论证十分明确：只要这些检查规则本身是可靠的，且其实现与执行能够保持这些规则，
那么一个被接受的项就在所声明的假设下确立了它的形式化判断。该论证并不保证源码转译
的正确性，也不会用原生推导替代求解器见证。更广泛的 SMT 与注册表路线具有额外的
信任依赖，详见[内核边界参考](../architecture/trusted-kernel.md)。

最小检查器有意支持比更广泛编译器更小的语言子集。这使得它的契约更易于审计，但并不
意味着它相比其他证明辅助工具具有规模或可靠性上的天然优势。精化类型、立方（cubical）、
模态（modal）及 SMT 公理项并不会仅仅因为其实现共享了 `verum_kernel` crate 而
自动获得可准入性。

---

## 2. A 层 —— `kernel_v0`（Verum 侧引导，10 条规则） {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` 是可信基础检查器的 **Verum 语言**镜像。它位于
`core/verify/kernel_v0/`，并提供以下内容：

- 一份规范的 10 规则清单（`rules/` 目录下每条规则对应一个 `.vr`
  文件）。
- `lemmas/` 目录下的可靠性引理（每个派生结构引理对应一个文件：`beta.vr`、
  `eta.vr`、`sub.vr`、`subst.vr`、`cartesian.vr`）。
- `judgment.vr` 中的逐规则判断形式（与 `context.vr` 和 `core_term.vr`
  并列位于顶层）。

这十条规则如下：

| 文件 | 规则 | 作用 |
|------|------|------|
| `rules/k_var.vr` | `K-Var` | 变量查找 `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | 宇宙构造 `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Π-类型构造 `Γ ⊢ A : U`，`Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | λ-抽象引入 |
| `rules/k_app_elim.vr` | `K-App-Elim` | 应用消去 |
| `rules/k_sub.vr` | `K-Sub` | 宇宙累积性（cumulativity） |
| `rules/k_beta.vr` | `K-Beta` | β-转换 `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η-等价 `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | 严格正性（Berardi 1998） |
| `rules/k_fwax.vr` | `K-FwAx` | 框架公理准入 |

源码模型通过 `core_term` 暴露原始的对象语言项。`judgment` 模块拥有
`Derivation` 的私有载荷。规则函数在构造结果前，会检查前提的上下文与类型。
使用 `extend_context` 时需传入一个项本身为类型的推导。变量查找会将存储的
绑定器类型提升到当前上下文中。当下一个宇宙层级超过 `Int.MAX` 时，宇宙引入
会返回 `None`。应用规则会将余域（codomain）中的绑定器替换为参数，并拒绝
无法表示的索引。转换规则会针对原始推导所携带的类型回放有向见证步骤。

`term_of` 与 `type_of` 返回可选值。正性见证描述的是构造子声明，既没有项
也没有类型。前向公理具有声明的类型，并需要一个封装且绑定上下文的授权；
源码库并未为这类授权提供公开的签发接口。原生证明检查器与清单审计提供的是
独立于这些源码模块类型检查之外的证据。

审计门控 `verum audit --kernel-v0-roster` 会遍历清单并确认每条规则
都有对应的 `.vr` 文件。清单与文件系统之间的任何漂移都会导致构建失败。

`kernel_v0` 有意采用 Verum 源码而非宿主实现语言编写。编写于
`core/verify/kernel_v0/` 下的清单由 `KernelV0Kernel` 消费——它是
[差分内核门控](./two-kernel-architecture.md)中由清单支撑的包装槽位。
该槽位锚定了结构类型检查、清单审计洁净度、元可靠性足迹以及逐规则严格
内建函数分派；未来版本还可以进一步将该 Verum 清单本身编译为一个自举检查器。

---

## 3. B 层 —— `proof_checker`（可信基础） {#3-layer-b-proofchecker-the-trusted-base}

可信基础位于 `proof_checker` 模块中，实现了一个扩展的构造演算
（Calculus of Constructions）：包括依赖函数（Π）、依赖对（Σ）、内涵恒等类型
（Id）、一阶归纳类型与透明局部定义，以及支持宇宙多态的层级表达式。

其检查规则如下：

| # | 规则 | 签名（非形式化） |
|---|------|---------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | 索引域与构造子字段均良构；字段位于所声明的宇宙内；递归与结果索引均按索引望远镜（index telescope）检查 |
| 15 | T-Construct | 构造子属于完整声明；其实参按依赖字段检查并决定结果索引 |
| 16 | T-Induct | 动机（motive）涵盖所有索引及被索引值；每个分支均按其生成的望远镜检查，包括递归索引假设 |
| 17 | T-Let | 先检查值，再在作用域中引入该透明定义的情况下检查主体 |

定义等价（T-Conv）检查 `α + β + η + level-eq + ι`，其中 `ι` 指路径归纳的
β-规则 `J(_, h, refl) → h` 以及 β-投影 `fst(a, _) → a` / `snd(_, b) → b`。
普通归纳在构造子处归约，仅在声明的递归字段处插入递归调用。局部定义通过
避免捕获的替换展开。依赖对的 η-规则在已检查的公共类型下将 `(fst(p), snd(p))`
与 `p` 视为等价，但不会将交换或重复的分量视为等价。

`Term` 语言包含以下变体：

| 变体 | 携带内容 | 作用 |
|---|---|---|
| `Var(i)` | de-Bruijn 索引 `i` | 绑定变量查找 |
| `Universe(l)` | 层级表达式 `l` | 一个宇宙；位于 `Universe(succ l)` 中 |
| `Pi(A, B)` | 定义域 + 余域 | 依赖函数类型 `Π x:A. B` |
| `Lam(A, b)` | 带类型注解的主体 | 带类型 λ-抽象 |
| `App(f, x)` | 函数 + 实参 | 应用 |
| `Sigma(A, B)` | 定义域 + 余域 | 依赖对类型 `Σ x:A. B` |
| `Pair(a, b)` | 两个分量 | 对构造子 `(a, b)` |
| `Fst(p)` | 依赖对 | 第一投影 |
| `Snd(p)` | 依赖对 | 第二投影 |
| `Id { ty, lhs, rhs }` | 载体 + 端点 | 恒等类型 `Id(A, a, b)` |
| `Refl(value)` | 值 | 自反性证明 `refl a` |
| `J { motive, base, scrutinee }` | 谓词 + 基础情形 + 路径 | 端点依赖的相等性传输 |
| `IdElim { motive, base, scrutinee }` | 路径依赖动机 + 基础情形 + 路径 | 基于起点的恒等归纳（`motive(b, scrutinee)`） |
| `Data { name, level, indices, constructors }` | 完整声明与索引望远镜 | 索引数据类型标识 |
| `Construct { data, constructor, args }` | 声明 + 构造子索引 + 字段 | 所属构造子应用 |
| `Induct { scrutinee, motive, cases }` | 值 + 结果族 + 分支 | 普通依赖归纳 |
| `Let { value, body }` | 已检查值 + 绑定索引 0 的主体 | 透明局部定义 |

数据类型标识包含完整的声明，而不仅仅是它的名称。构造子字段可以是
`Value(type)`、`Dependent(type)`、`Recursive` 或 `RecursiveAt(indices)`。
`Value` 类型使用外围上下文；`Dependent` 类型还可以看到前面每个字段对应的
绑定器，其中最近的字段位于索引 0。`Recursive` 表示同一个无索引声明；
`RecursiveAt` 则在前面字段的上下文中将外围类型族应用于索引。每个构造子
还会在其全部字段的上下文中提供结果索引。索引域可以依赖于更早的索引。
构造规则会检查每个实参并从这些索引推导出结果，而不会盲信所声称的结果索引。
所有字段类型都必须在该声明的宇宙内良构。分支按声明顺序绑定每个字段，并在
字段为递归字段时紧接着绑定其归纳假设。后续的依赖字段引用的是字段值，而非
插入的归纳假设。这种表示方式通过构造即保证了正性检查，并且不允许前向名称别名。

透明局部定义会保留其已检查的类型。复用定义时，会先在考虑其主体之前检查与
该类型的转换；期望的依赖对类型族仍然可能要求检查原始引入。替换检查器将
无环定义及其类型共享在各自原始的绑定器帧中。弱首归约（weak-head reduction）
仅在需要值时才展开定义；转换检查会追踪每个额外的望远镜绑定器。这避免了在
每次使用时将整个证明库展开，同时保留了词法作用域与既有的归约预算。范式化
检查器仅捕获被引用的环境槽位，从而保留局部望远镜绑定器。Lambda 推导按顺序
检查每个定义域，并对最终的依赖签名执行一次范式化，避免在每个外围绑定器处
重复范式化。

原生准入会对输入规模、逻辑节点数和绑定器深度分别加以限制，独立于物理 JSON
嵌套深度。隔离工作进程还会强制执行 CPU 预算、挂钟时间预算以及内存终止阈值。
超出任何资源预算都将导致不可判定的拒绝，绝不会产生被接受的证明或反例。

### 3.0 宇宙多态性 —— 层级表达式 {#3-0-universe-polymorphism-level-expressions}

宇宙并非扁平的 32 位阶梯；其载体是支持宇宙多态模式的结构化 `Level`
表达式。层级具有以下形式：

- **`Concrete(n)`** —— 对于某个自然数 `n` 的封闭层级 `Type@n`。
- **`Var(u)`** —— 层级变量 `Type@u`，用于多态模式。
- **`Succ(l)`** —— 后继 `l + 1`。
- **`Max(a, b)`** —— 两个层级的并 `max(a, b)`。
- **`Offset(l, n)`** —— 精确加法 `l + n`，以紧凑方式存储，而无需为每个
  单位分配一个后继节点。

层级上的等价性采用后继与最大值运算的代数范式化。数值适合具体载体的封闭
表达式可以归约为 `Concrete` 层级。超出该载体范围的后继必须保留其精确的
符号结构；若将其饱和截断为最大具体层级，则会错误地将不同的宇宙视为同一宇宙。
直接检查器与 NbE 检查器共享这套层级代数，因此仅靠两者之间的比对无法发现
其中的所有缺陷。独立的 Lean 参考检查器同样会解码并范式化紧凑的 `Offset`
表达式，其回放控制用例涵盖了大偏移与嵌套偏移、公共前缀提取、具体值溢出
以及修改后的层级边界。两个传输线解码器都会拒绝越界整数域和存在歧义的构造子
对象。紧凑表示避免了与数值偏移量成正比的工作量；对于符号上不同的表达式，
等价判定仍保持保守策略。

具体宇宙推导仍可能拒绝无法由其有界 API 表示的后继层级。精确的符号范式化
既不能确立任意大层级的完备性，也不会消除资源限制。解码器接受旧版数值层级
以及受支持的结构化形式。未实现 `Offset` 的消费方必须拒绝该构造子，绝不能
将其重新解释为饱和后的具体层级。检查器标识与证书格式标识属于验证配置文件的一部分。

多态模式 `λ(A : Type@u). λ(x : A). x` 可以在无需内核实例化 `u` 的情况下，
对每个层级变量 `u` 类型检查为 `Π(A : Type@u). Π(_ : A). A`。

达到最大饱和值的 `Concrete(MAX)` 没有可表示的具体后继，因此
`Universe(Concrete(MAX))` 会以 `UniverseOverflow` 被拒绝，而不会回绕到
`Universe(Concrete(0))`，从而保持严格的宇宙分层。

内核暴露了一个双向 API：`infer` 在上下文中为项综合（synthesises）类型；
`check` 验证项是否具有给定类型。两者共同实现了这十七条规则的完整类型检查约束。

### 3.1 该层不负责的功能 {#3-1-what-this-layer-does-not-do}

这是一个刻意设定的范围限制。可信基础**不会**：

- 对精化类型进行类型检查（`Int { p }` 需要 SMT —— 由更广泛的基础设施
  而非可信基础处理）。
- 判定超出已实现转换规则的任意命题或等价关系。
- 对立方（cubical）原语（HComp / Transp / Glue）进行类型检查 —— 这些
  原语通过更广泛内核的规则集构建在可信基础之上。
- 检查 `@framework` 引用的公理（这些是由应用图审计处理的叶子节点）。
- 处理互递归数据类型，以及嵌套或函数值的递归字段。
  一阶数据类型和索引族（包括长度索引向量）则直接受支持。
  `kernel_v0` 公理不会扩展 `proof_checker::Term`。

这一权衡是有意为之的。更宽泛的内核可以直接接纳更多程序；而更窄小的内核则
缩小了*审查者必须审计的表面*。Verum 通过纳入 Π / Σ / Id 与一阶结构归纳来
平衡这一权衡。立方操作、精化类型以及更丰富的数据类型签名则与这一可移植证书
片段保持分离。无论是规则清单还是审计标签，都不能充当缺失证据的替代品。

### 3.1a 可信基础中的派生构造 {#3-1a-derived-constructions-in-the-trusted-base}

在 Π / Σ / Id 均可在内核中检查的前提下，无需增加任何额外规则即可派生出
以下构造：

- **合取**：表示为 `Σ x:A. B`（非依赖 Σ）
- **存在量词**：表示为 `Σ x:A. P x`（依赖 Σ）
- **相等性的对称性**：给定 `p : Id(A, a, b)`，则 `J(λx. Id(A, x, a), refl_a, p)`
  具有类型 `Id(A, b, a)`
- **传递性**：表示为嵌套的 `J`
- **沿路径的传输（Transport）**：`J(λx. P x, h, p)` 将 `h : P a` 传输为
  类型 `P b` 的值
- **`f` 的同余性（Congruence）**：动机 `λx. Id(B, f(a), f(x))` 通过 `J` 在
  `refl_(f(a))` 处消解

用户一旦命名这些派生构造，它们便会由内核进行检查；可信基础无需在语法层面
对其做专门识别。

函数外延性是一项独立且需要显式选用的基础选项。
[`verum-native-funext/1` 配置文件](/zh/docs/tooling/native-proof-replay#function-extensionality)
会在构造依赖函数的相等性之前检查一条全称逐点证明。默认的内涵配置文件与
`Certificate::verify` 会拒绝该附加规则。其证明项保持不透明，且不会引入相等性
反射或证明无关性。

### 3.2 该层中 `Certificate` 的生命周期 {#3-2-the-certificate-lifecycle-at-this-layer}

`Certificate` 是可信基础所消费的结构化见证 —— 即一个二元组
`(term, claimed_type)`，其中 `term` 为证明项，`claimed_type` 为声明该项
所属的类型。

`verum check-proof file.vproof` 会对封闭的 JSON 证书调用 `Certificate::verify`。
其中的 `metadata` 仅用于诊断，而非额外公理的来源。
`verum audit --proof-term-library` 会运行已签入的证书集合，其中包括拒绝控制用例。

源码繁饰（source elaboration）是一个更窄的接口。`from_theorem_decl` 会拒绝
泛型/值参数及 `requires` 子句；`from_fn_decl` 与 `from_refined_type` 会拒绝其
源码形式。这使得显式的形式化目标构造与证明项检查保持可用，同时不声称提供了
忠实的 AST 转译。请参阅[源码到目标边界](./knowledge-systems.md#source-to-goal-boundary)。

`verum audit --kernel-recheck` 则是另一条路径：它扫描项目模块，并针对选定的
精化类型、宇宙与一致性检查调用更广泛的 `KernelRecheck` 外观接口。这并不意味着
这些模块中的每条定理都已被转译为该最小演算。请核查被跳过的具体文件以及每份
报告中所列明的实际检查器。

---

## 4. C 层 —— `KernelRuleId` 审计注册表（7 条规则） {#4-layer-c-kernelruleid-audit-registry-7-rules}

第三层并*不是*一个检查器 —— 它是一个用于枚举元可靠性足迹的**审计注册表**，
位于 `zfc_self_recognition` 模块中。七条规范规则各自携带了显式的 ZFC +
不可达基数分解：

| 标签 | 用途 |
|---|---|
| `K-Refine` | 深度严格概括（depth-strict comprehension） |
| `K-Univ` | 宇宙一致性 |
| `K-Pos` | 严格正性（Berardi 1998） |
| `K-Norm` | 强范式化 |
| `K-FwAx` | 框架公理准入（仅限 Prop） |
| `K-Adj-Unit` | α ⊣ ε 单位恒等（Diakrisis 108.T） |
| `K-Adj-Counit` | α ⊣ ε 余单位恒等 |

每条规则的 `required_meta_theory()` 会返回该规则所依赖的已声明 ZFC 公理
（取自 `ZfcAxiom::full_list()` 中的 9 条）以及不可达基数（取自
`InaccessibleLevel = { Kappa1, Kappa2 }`）：

| 规则 | ZFC 公理 | 不可达基数 | 文献引用 |
|------|-----------|---------------|----------|
| K-Refine | 分离（Separation）、替换（Replacement）、基础（Foundation） | — | 基于概括公理的深度分层（Yanofsky 2003） |
| K-Univ | 替换（Replacement）、配对（Pairing）、并集（Union）、幂集（PowerSet） | κ_1 + κ_2 | Grothendieck 宇宙模型：κ_1 ⇒ Type_1，κ_2 ⇒ Type_2（∞-范畴分类器的宿主） |
| K-Pos | 基础（Foundation）、分离（Separation） | — | Berardi 1998：非正递归 ⇒ ⊥；阻塞证明使用 ∈-归纳（基础公理） |
| K-Norm | 基础（Foundation）、替换（Replacement）、分离（Separation） | κ_1 | Huber 2019 + K-FwAx 边条件；超限强范式化模型位于 U_κ_1 中 |
| K-FwAx | 配对（Pairing）、并集（Union）、分离（Separation） | — | 仅限 Prop 准入；配对+并集构造公理集合，分离公理门控主体类型 |
| K-Adj-Unit | 替换（Replacement）、配对（Pairing）、并集（Union） | κ_1 | α ⊣ ε 单位（Diakrisis 108.T）；(∞,1)-范畴伴随建模于 U_κ_1 |
| K-Adj-Counit | 替换（Replacement）、配对（Pairing）、并集（Union） | κ_1 | α ⊣ ε 余单位（Diakrisis 108.T）；与 Unit 相同的伴随形态 |

对这七条规则求并集后，内核触及 **9 条 ZFC 公理中的 6 条**——配对、并集、
分离、替换、基础、幂集——外加 **2 个强不可达基数**（κ_1 与 κ_2）。
外延公理、无穷公理和选择公理未被任何当前内核规则使用。因此，这七条规则的并集是
规范基准“ZFC + 2 个不可达基数”的真子集，这也使得元可靠性判定
（见 [§4.1](#4-1-the-kernel-meta-soundness-predicate)）得以成立。

### 4.1 内核元可靠性谓词 {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` 暴露了一个 `kernel_meta_soundness_holds()`
谓词，它会遍历每条内核规则的 `required_meta_theory()`，并确认每项需求均
**以 ZFC + 2 个不可达基数为上界**（集合包含关系，而非相等）。完整的 9 条公理 +
2 个不可达基数构成内核所承诺的裕度上限；而实际的 6 条公理 + 2 个不可达基数
足迹则是审计累加器所报告的结果。

这是对声明需求表的一项策略检查，并不会从该表推导出范式化、一致性或语义可靠性。
实现将其作为[反射塔](./reflection-tower.md) `REF^0` 阶段的基础审计条件；
[MSFS 定理 9.6 / 8.2 / 5.1](./reflection-tower.md) 层则将其扩展至更高阶段。

---

## 5. 多内核差分层 {#5-the-multi-kernel-differential-layer}

B 层在 `proof_checker_nbe` 中拥有一种替代算法，并在 `KernelV0Kernel` 中拥有
一个由清单支撑的包装器。后者首先调用 `Certificate::verify`，然后检查引导声明与策略。
因此它共享直接检查器的项判定结果，并非替换或转换的独立第三实现。直接检查器与
NbE 实现也共享 `Term`、`Level` 及错误表示；其独立性属于算法层面的独立性，且具有
明确的适用范围。

关于差分层的详细文档，请参阅[三内核架构](./two-kernel-architecture.md)。
概览如下：

- `verum audit --differential-kernel` —— 通过全部三个内核运行规范证书测试集
  （`verum_kernel::canonical_battery::canonical_battery()`，由
  `CanonicalCert::accept` / `CanonicalCert::reject` 条目构建）。
- `verum audit --differential-kernel-fuzz` —— 在模糊测试种子清单
  （规范测试集的接受路径证书 + 一个更深的 K-组合子种子；见
  `verum_kernel::differential_fuzz::seed_certificates`）上每次迭代串联
  1–3 次变异，通过贪心单元素移除将任何分歧自动缩减为最小失败用例，并展示
  按变异、按种子及按链长的覆盖度插桩。详见
  [属性模糊测试](../architecture/property-fuzz.md)。
- `verum audit --differential-lean-checker` —— 通过 Rust 内核与一个 Lean
  `ReferenceChecker` 可执行文件运行同一规范测试集；断言逐判定一致。
- 注册了一个*合成始终接受*槽位作为活性探针：由于该合成槽位在被拒绝的证书上
  *应当*与真实内核产生分歧，因此差分验证是非空洞的。

在已测试片段上达成一致是有价值的回归证据，但它不能排除共享缺陷，也不能确立在所有
输入上的完备性。

---

## 6. 内核注册表模式 {#6-the-kernel-registry-pattern}

三层规则 + 差分层 + 未来的 Verum 自举内核通过一个**内核注册表**
（`kernel_registry` 模块）进行协作。该注册表暴露了一个统一的 `KernelChecker`
trait（`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`），
使审计流水线能够查询每一个已注册的内核，而无需关心其具体实现。

每个内核的判定结果为 `Result<(), CheckError>`（接受 = `Ok`，拒绝 = `Err`
并附带带类型的 `CheckError`）。差分门控调用 `KernelRegistry::verify_all(cert)`，
该函数返回 `MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`，
其中 `AgreementVerdict` 包含四个变体：`Unanimous`（所有内核均接受）、
`UnanimousReject`（所有内核均拒绝）、`Disagreement { accepting, rejecting }`
（内核之间出现分歧），或 `Incomplete`（未达成完整的一致决议）。分歧是一个排查信号，它可能暴露了实现缺陷、策略不匹配或
不同的完成限制；报告必须保留具体原因，而不能把所有未接受的情形一概归结为命题为假。

因此，添加新内核是增量的——当（例如）Verum 自举内核变得可执行时，审计流水线
无需修改，只需更新注册表注册即可。

---

## 7. 框架公理层 {#7-the-framework-axiom-layer}

框架公理声明将假设与其来源关联起来。`verum audit --framework-axioms` 命令
会扫描项目声明并报告其框架归因。其覆盖范围仅限于所扫描的输入；完整的传递依赖
覆盖情况必须另行检查。

引用可以标明另一个语料库中的定理，但其本身并不提供该定理的形式化证明，也不提供
向 Verum 演算的解释。消费方应当同时保留引用信息与证据种类。最小证书语言没有
框架公理构造子；假设必须在形式化陈述中显式给出，或使用其他配置文件。

---

## 8. 代码生成认证层 {#8-the-codegen-attestation-layer}

关于源码级程序的证明与关于其编译后二进制文件保持相同行为的证明，是两种不同的
验证义务。`codegen_attestation` 记录编译器遍（passes）及其声明的模拟不变式。
其 `DischargeStatus` 区分了结构化证明、框架归因、已命名的未决义务以及无认证
四种状态。

提及 CompCert 或 Vellvm 并不意味着将它们的结果实例化到了 Verum 的实现上。
一项完整的保持性声明需要实际的源/目标语义、已实现的变换以及将两者关联起来的
已检查模拟定理。审计策略可以接受引用状态；知识系统消费方必须将其与本地回放的
证明严格区分开来。

---

## 9. 信任委托总结 {#9-the-trust-delegation-summary}

封闭最小证书依据已实现的演算、其解码器以及执行环境进行检查，且其形式化陈述也必须与
预期断言相匹配。这些就是该特定路径的依赖项；MSFS 分类结果与框架文献目录并不会
仅仅因为出现在同一 crate 的其他位置而成为额外的证明前提。

更广泛的验证路径保留各自的已注册假设以及求解器/转译依赖。其核心要求是显式的来源
溯源，而非所有路径共用的笼统“已验证”标签。相应的凭证契约请参阅
[Noesis 集成配置文件](./knowledge-systems.md)。

---

## 10. 交叉引用 {#10-cross-references}

- [三内核架构](./two-kernel-architecture.md) —— 将 B 层与
  `proof_checker_nbe` 对照运行的差分层。
- [反射塔](./reflection-tower.md) —— 位于 C 层之上、以 MSFS 为基础的
  元可靠性层。
- [框架公理](./framework-axioms.md) —— 引用清单。
- [可靠性门控](./soundness-gates.md) —— 每个审计门控的谓词级形式化。
- [审计协议](../architecture-types/audit-protocol.md) —— 完整的 52 个门控审计目录（外加 `--no-coord` 与 `--docker` 修饰符；在 `AuditGateRegistry::with_builtin_gates` 中注册了 28 个内置 `AuditGate` trait 实现）。
- [架构 → 可信内核](../architecture/trusted-kernel.md) —— 彼此区分的
  演算、求解器与假设边界。
- [架构 → SMT 集成](../architecture/smt-integration.md) —— 用于替换后端的
  集成点。
