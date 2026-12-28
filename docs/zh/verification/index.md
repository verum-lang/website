---
sidebar_position: 0
title: 验证
slug: "/zh/docs/category/verification"
description: "Verum 文档：验证。"
locale: "zh"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verum 中的验证 {#verification-in-verum}

Verum 将可执行程序、契约和显式证明连接在一起。
验证接口必须使每项结果都可检视：经过检查的陈述、其前提假设、判定机制以及任何未完成的工作。
不同的路径提供不同种类的证据。当某项结果将用于授权另一系统的决策时，
请先参阅[内核边界](../architecture/trusted-kernel.md)。

本页是**深度架构入口**。它阐述了*验证在 Verum 中解决什么问题*、*编译器如何编码该问题*，
以及*每个特性位于流水线的哪个环节*。随后的各小节分别是某一层级的特写；
请先阅读本页，然后进入你所需的层级。

:::note{title="本文面向的读者"}
任何正在设计证明、扩展求解器、编写框架公理或审计可信计算基的人。
如果你只想添加 `requires`/`ensures` 子句并继续开发，请从
[契约](./contracts.md) 开始。
:::

---

## 快速开始 {#quick-start}

运行单个将精化类型、函数契约、SMT 消解的定理与可执行 `main` 结合在一起的 Verum 模块：

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. 核心论题 {#1-the-core-thesis}

其设计目标是打造一门语言，使程序的契约、实现与证明义务在整个编译过程中始终保持关联。
精化类型表达合法的值域，定理声明表达形式化断言，而验证策略决定如何求证这些断言。

这种关联包含几项彼此独立的义务：忠实地翻译源程序陈述、获得有效推导、检查其前提假设，
以及在编译期间保持运行时行为不变。共享同一份 AST 或义务哈希有助于追踪这些义务；
但它本身并不自动证明所有这些义务。

Verum 为这项工作提供了具体的机制：最小证明项检查器、求解器集成、框架引文清单、
比对检查器以及编译器证明（attestation）记录。它们的证据应当在不混淆的前提下组合使用。
[知识系统规范](./knowledge-systems.md)针对 Noesis 及其他理论管理系统明确了这一准则。

---

## 2. 双层分发模型 {#2-the-two-layer-dispatch-model}

每一项证明义务都会流经**两个相互独立的层级**。
第一层选择*你想要什么样的保证*；第二层选择*由哪个引擎来交付它*。
混淆这两个层级是提交错误报告时最常见的误解来源——绝大多数“我的证明很慢”
或“我的证明没有运行”问题，本质上都是意图与引擎之间的不匹配。

### 第一层——`VerificationLevel` {#layer-1-verificationlevel}

定义在 `verum_verification::level` 中的三值枚举：

| 层级 | 意图 | 流水线效果 |
|------------|--------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | 在执行时检查；不要求证明。 | 将精化检查编译为字节码守卫。不调用 SMT。 |
| `Static`   | 在编译期证明；若证明失败则构建失败。 | 调用 SMT；通过诊断流水线报告失败。 |
| `Proof`    | 在编译期证明**并**生成证书。 | 调用 SMT 或策略证明；封闭的原生证明项（`.vproof` / `verum-native/1`）由内核检查，而不透明的 SMT 求解器轨迹则会被 `replay_smt_cert` 以 `KernelError::UnsupportedSmtCertificate` 拒绝。 |

层级选择支持按声明、按文件或按项目配置。
对于带有精化类型的代码，编译器默认为 `Static`，否则默认为 `Runtime`；
可通过 `verum.toml`（项目级）、`@verify(<strategy>)`（声明级）或 `--mode`（CLI）进行覆盖。

### 第二层——`VerifyStrategy` {#layer-2-verifystrategy}

定义在 `verum_smt::verify_strategy` 中的十三策略枚举，按单调阶梯排列（其中 `Synthesize` 正交于该阶梯）：

| 策略              | 运行语义 |
|-------------------|----------|
| `Runtime`         | 发射运行时断言；不进行编译期求解器消解。 |
| `Static`          | 保守静态分析（CBGR、数据流、常量折叠、边界化简）；不调用 SMT。 |
| `Fast`            | 带短有界超时（默认 100 ms）的单求解器 SMT。 |
| `ComplexityTyped` | 多项式时间分层上的有界算术验证。 |
| `Formal`          | 带均衡默认超时（默认 5 s）的组合 SMT。 |
| `Proof`           | 由内核复核的显式 `proof { … }` 策略块（支持归纳）。 |
| `Thorough`        | `Formal` 加上必需的 `decreases`、`invariant` 与 `frame` 子句。 |
| `Reliable`        | `Thorough` 加上要求在 `unsat` 上达成一致的双求解器交叉验证。 |
| `Certified`       | `Reliable` 加上交叉验证与内核检查（原生证明项使用 `.vproof` / `verum-native/1`；`verum export` 支持 `typed-ir` 与 `owl2-fs`，并以退出码 `106` 拒绝外部证明助手格式）。 |
| `CoherentStatic`  | 经认证的衔接（articulation）检查与符号化动作相干性声明配对。 |
| `CoherentRuntime` | 经认证的衔接检查与运行时相干性监视器配对。 |
| `Coherent`        | 编译期双向衔接与动作相干性验证。 |
| `Synthesize`      | 从 `ensures` 规约出发的逆向搜索 / SyGuS 合成（正交于该阶梯）。 |

### 向 `VerificationLevel` 的投影 {#projection-to-verificationlevel}

在粗粒度流水线层（`VerificationLevel::from_annotation`），`runtime` 映射到 `Runtime`，`static` 映射到 `Static`，而所有证明与 SMT 策略（`fast`、`complexity_typed`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、`coherent`、`synthesize`）均投影到 `Proof`；细粒度路由及超时/交叉验证策略则由 `VerifyStrategy` 分发。下游的类型化转换器（`VerifyStrategy::from_attribute_value`、`VerificationLevel::from_annotation`、`VerifyAttr::from_attribute`）与 CLI 的 `--mode` / `--ladder` / `--coord` 标志会拒绝未知策略名称，而非静默忽略（表层解析器与原始 `Manifest::validate()` 仍接受任意属性/字符串形式）。

---

## 3. 端到端验证流水线 {#3-the-verification-pipeline-end-to-end}

面向编译器的 SMT 路径将 IR 义务组织为以下阶段。
它独立于最小 `.vproof` 源码桥接路径。共享同一套目标数据类型并不意味着每种源语法形式
都存在忠实的翻译；参见[源码到目标边界](./knowledge-systems.md#source-to-goal-boundary)。

```mermaid
flowchart LR
    A[类型化 AST] --> B[义务生成]
    B --> C[翻译]
    C --> D[策略分发]
    D --> E[求解 / 证明]
    E --> F[证据检查<br/>所选路径]
    F --> G[证书]
    B -.-> H[假设<br/>公理<br/>引理]
    H -.-> C
    D -.-> I[缓存]
    I -.-> D
```

### 3.1 义务生成 {#3-1-obligation-generation}

`verum_types` 中的类型化 AST Pass 在检查每个声明时发射 **IR 级证明义务**。来源包括：

- **精化类型。** 每个 `Int { p }`、`List<T> { p }` 或具名精化别名都会在每个绑定点降低为一条义务：
  `p` 必须在每次输入、每次赋值和每次返回时成立。
- **函数契约。** `requires p` 在函数体入口成为假设；`ensures q` 在函数体出口成为目标。
  带量词的子句（`forall i in 0..len(xs)`）会展开为全称量化公式。
- **循环规约。** `invariant p` 必须在循环体的每次进入与退出时成立；
  `decreases m` 必须在每次迭代时严格递减（良基性检查）。
- **定理声明。** IR 路径将所陈述的命题及其前提表示为义务。
  这并不意味着最小源码桥也支持它们：`from_theorem_decl` 会直接拒绝泛型/值参数以及
  `requires` 子句，而不是擅自修改形式化目标。
- **代数数据类型编码。** 零元类型和变体类型会发射结构公理（互斥性、完备性）——
  参见 [ADT 编码](./adt-encoding.md)。

每条义务都会携带其**源码跨度（source span）**、**来源（provenance）**
（`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`）
以及**假设上下文**进入下一阶段。绝不会发射没有真实源码跨度的义务——诊断信息始终指向用户编写的代码。

### 3.2 翻译 {#3-2-translation}

`verum_smt::translate` 模块将 IR 义务转换为 SMT-LIB 公式。主要职责包括：

- **理论选择。** Int / Real / Bool / Bitvector / Array / String / Sequence——
  每一项都会选择其原生 SMT 类属（sort）。
- **未解释符号。** 不符合反射条件的用户定义函数会成为未解释函数符号；
  其参数形态得以保留，但函数体对求解器隐藏。
- **精化反射。** 其函数体位于可翻译片段内的纯单表达式参数化函数，
  会获得一条约束其符号的定义公理，从而使求解器能够推理其行为。
  参见[精化反射](./refinement-reflection.md)。
- **变体编码。** ADT 使用 [ADT 编码](./adt-encoding.md) 中描述的互斥性/完备性方案。
  翻译器为每个类型维护一个变体标签注册表，使诸如 `x is Cons(_, _)` 的模式成为可靠的公理。
- **量词触发词选择。** `forall` / `exists` 子句的触发词由
  `verum_smt::translate::PatternExtractor` 自动从项形态中提取，并对照
  `W502` / `W503` / `W504` 诊断信息执行结构校验（触发词为自动推断；不存在手动触发词属性）。
- **延迟公理通道。** 拼接的长度可加性、空集合的幺元律、数组写后读（`arr.update(i, v).at(i) == v`）
  以及类似的通用代数定律，仅当义务实际引用它们时才会被惰性发射。

### 3.3 策略分发 {#3-3-strategy-dispatch}

`verum_smt::capability_router` 中的能力路由器根据 SMT 公式**触及的理论与量词模式**进行分类，
然后结合 `VerifyStrategy` 选择后端：

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

完整表格参见 [SMT 路由](./smt-routing.md)。路由器对**用户是透明的**——
你请求的是策略，而非具体的求解器。替换或扩展求解器后端
不需要修改任何用户代码。

### 3.4 求解 / 证明 {#3-4-solve-prove}

每种策略都会翻译为具体的求解器调用：

- `Static` / `Formal`：带超时的单次 `(check-sat)` 调用。
- `Thorough`：**组合竞速（portfolio race）**——并行启动多个求解器工作线程，
  最先返回 `unsat` 者胜出；若出现分歧，结果记为 `Split` 并向上升级处理。
- `Certified`：在受支持的证明义务上执行交叉验证的组合求解与内核构造检查。
- `Synthesize`：根据 `ensures` 子句进行 SyGuS 风格的函数合成；
  返回候选函数体及其正确性证书。

每次调用都会将遥测数据（理论分类、后端、结果、耗时）写入会话统计缓存；参见 `verum smt-stats`。

### 3.5 内核检查与 SMT 证书 {#3-5-kernel-checking-and-smt-certificates}

存在两条截然不同的验证产物路径：

- 闭合的 `.vproof` 证书（或可移植的 `verum-native/1` 判断）携带供最小 Π/Σ/恒等类型检查器使用的显式证明项与声称类型。`verum check-proof` 直接在 `verum_kernel` 内部重新检查该判断。
- `SmtCertificate` 携带不透明的求解器轨迹、后端名称、规则标签与义务哈希。`replay_smt_cert` 会校验模式版本、已知后端、非空轨迹、规则标签以及义务哈希，随后返回 `Err(KernelError.UnsupportedSmtCertificate)`——SMT 证书**不会**被内核作为推导予以信任或回放。`replay_smt_cert_with_obligation` 包装函数在委托给 `replay_smt_cert` 之前，还会额外校验该证书的义务哈希是否与调用方期望的哈希一致。

哈希关联可防止在具名义务之间混用产物，但它并不能证明求解器轨迹本身的可靠性。由 SMT 消解的义务仍然信任求解器和翻译层，因为各条求解器推理步骤并未在 `verum_kernel` 中被独立重构并检查。无论是名为 `Certified` 的策略，还是通过的审计，都不会把不透明的 SMT 结果变成最小证明项推导。

关于已实现的检查，参见[内核信任边界](../architecture/trusted-kernel.md)；
关于独立的最小演算，参见[证明项规则](./trusted-kernel.md)。

---

## 4. 各特性在技术栈中的位置 {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[用户代码<br/>契约 + 证明] --> Types[verum_types<br/>义务发射]
    Types --> Translate[verum_smt::translate<br/>IR → SMT-LIB]
    Translate --> Router[capability_router<br/>理论分类]
    Router --> Adapter1[主适配器]
    Router --> Adapter2[回退适配器]
    Router --> Portfolio[组合竞速]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>校验信封，返回 Err(UnsupportedSmtCertificate)"]

    TacticDSL[策略 DSL<br/>verum_smt::proof_search] --> NativeProof[原生证明项<br/>verum_kernel::verify_full]
    NativeProof --> Module[已检查判断]
    Logic[纯谓词<br/>精化反射] --> Translate
    Framework[框架公理] --> Registry[更广泛的 CoreTerm 注册表]
    Cubical[立方 / HoTT 项] --> Registry
```

- **精化类型与反射谓词** → 在翻译器中编码为公理；对内核不可见（它们约束的是未解释符号，而非核心项）。
- **`theorem`/`lemma` 声明** → 繁饰与义务生成。受支持的原生证明项会针对其声称的形式化类型进行检查；
  不受支持的导出以及源码到目标的对应关系保持显式可见。最小 AST 转换器拒绝带参数或带前提的定理、
  函数契约以及精化类型；显式形式化目标与编译器的 SMT 义务仍是两个独立的接口。
- **`@framework(id, "citation")`** → 更广泛注册表中的框架归属。
  框架审计负责清单化这些声明，而非涵盖执行或翻译信任边界中的每一个组件。
- **立方 / HoTT** → 更广泛的 `CoreTerm` 基础设施中的构造子与检查规则。
  它们位于最小 `.vproof` 演算之外；代码生成保持性是一项独立的义务。
- **SMT 证书** → `SmtCertificate` 信封由 `replay_smt_cert` 校验模式、后端、规则标签与义务哈希完整性，随后返回 `Err(KernelError.UnsupportedSmtCertificate)`，而不会将未经检查的求解器轨迹准入内核。

---

## 5. 义务的种类与证明的种类 {#5-kinds-of-obligation-kinds-of-proof}

并非所有保证都长得一样。Verum 支持**四种截然不同的义务家族**，每种都有其自然的证明技术：

### 5.1 一阶命题 {#5-1-first-order-propositional}

`n > 0 && n < 100`、`xs.len() > 0`、`!(a && !a)`。纯布尔 / LIA / 算术。
任何求解器都能处理；通常在亚毫秒级完成。

### 5.2 精化 + 反射 {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`。谓词引用了用户函数（例如 `len`）。
如果该函数可反射，求解器就会进行符号推理；否则它将成为不透明的未解释函数（UF）。

### 5.3 归纳 / 结构化 {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`。需要对 `xs` 进行归纳。
Verum 提供三种机制：
- `proof by induction(xs)`——由策略生成归纳分支与基础情况。
- 来自反射谓词的量词公理——当求解器的量词处理机制配合良好时，适用于简单定律。
  精化反射是非递归的，因此自调用谓词不会成为公理。
- 手写结构化证明（`have` 链 + `ind` 策略），用于求解器无法直接闭合的分支。

### 5.4 等式 / 立方 {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`、`Path<A>(a, a) = a = a`。HoTT 路径、单值性（univalence）、Glue 类型。
不由 SMT 消解；内核拥有原生规则（`Refl`、`HComp`、`Transp`、`Glue`）。
参见[立方与 HoTT](./cubical-hott.md)。

### 5.5 框架公理条件性 {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`。
该公理不会被检查——它通过引文被**显式信任**。
`verum audit` 会列出依赖锥内的每一条框架公理，因此信任边界是可枚举且可审计的。


---

## 6. 策略 DSL {#6-the-tactic-dsl}

`proof { … }` 块是一个增量生成内核项的小型程序。由 `grammar/verum.ebnf` 和 `verum_fast_parser` 识别的内置策略形式
（完整参考参见[证明](./proofs.md)）：

**决策过程**：`auto`、`smt`、`omega`、`ring`、`field`、`simp`、`blast`、`trivial`、`contradiction`、`unfold`、`exact`。

**结构化**：`assumption`、`intro` / `intros`、`split`、`left`、`right`、`exists`、`witness`、`cases`、`induction`。

**立方 / HoTT**：`cubical`、`category_simp`、`category_law`、`descent_check`（以及用于自反性的 `refl`）。

**组合子**：`try` / `try ... else`、`first`、`repeat`、`all_goals`、`focus`、`fail`、`;`、`|`。

**脚手架**：`have`、`show`、`suffices`、`let`、`obtain`、`calc`、`apply`、`rewrite`（证明策略中禁止使用 `using` 修饰符）。

**逃生舱口**：`admit`（假定目标成立，并在证书中标记）、`sorry`（假定目标成立）。
使用 `verum audit --proof-honesty` 和 `verum audit --framework-axioms` 枚举已承认的义务和受信任的框架依赖。

策略 DSL 是可扩展的——自定义策略使用 `tactic` 关键字（`tactic name(...) { ... }`）声明，通过代数组合子组合内置策略与标准库策略，并且由于产出的证明项会经过内核重新检查，它们始终位于可信内核之外。关于编写自定义策略，参见[策略 DSL](./tactic-dsl.md)。

---

## 7. 框架公理分层 {#7-framework-axiom-stratification}

现实世界的定理依赖于外部数学框架：量子场论证明建立在测度论之上；
统计学证明建立在 Kolmogorov 公理之上；范畴论结论可能引用 Lurie 的 HTT。
Verum 让这种依赖关系**显式且可枚举**：

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

运行 `verum audit --framework-axioms` 会列出从模块公共 API 可达的每一条框架公理及其引文。
`--format json` 输出是机器可解析的，可用于 CI 强制门禁
（例如：“若 PR 新增了框架依赖，则禁止合入”）。

标准库在 `core/math/frameworks/` 下内置了框架公理模块，包括
`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、
`petz_classification`、`arnold_catastrophe`、`baez_dolan`、
`owl2_fs`、`diakrisis`、`diakrisis_acts`、
`diakrisis_biadjunction`、`diakrisis_extensions`、
`diakrisis_stack_model`、`bounded_arithmetic` 和 `msfs`。
完整清单与编写新公理的方法参见[框架公理](./framework-axioms.md)。

---

## 8. 渐进式迁移策略 {#8-gradual-migration-strategy}

现实项目不会一开始就达到完全验证。Verum 的梯度让你逐步攀升：

1. **原型阶段**——不写标注。一切处于 `Runtime` 级；`check` 和 `run` 在零 SMT 调用下工作。
2. **添加精化类型**——在关键参数上标注 `Int { > 0 }`。默认升级到带有 `Formal` 策略的 `Static` 级；
   失败的证明会暴露为构建错误。将个别声明标记为 `@verify(runtime)`，可在迭代期间暂时延后处理失败。
3. **添加契约**——在函数签名上添加 `requires` / `ensures`。证明义务随之扩展；
   如果辅助谓词是纯且单表达式的，它会自动反射。反射的开销很低。
4. **编写定理**——`theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`。此时你已在编写证明，而不仅是标注。
5. **认证**——在需要交叉验证检查与内核构造验证的定理和函数上使用 `@verify(certified)`。
6. **回放与审计**——使用 `verum check-proof <file.vproof>` 经由可信内核重新验证原生证书，
   并使用 `verum audit --external-prover-replay` 在外部证明器中运行受支持的模式检查。
   请注意，`verum export` 支持 `typed-ir` 和 `owl2-fs`，并在写出任何文件之前以退出码 `106` 拒绝外部证明助手格式（`lean`、`coq`、`agda`、`dedukti`、`metamath`）。

完整命令集参见 [CLI 工作流](./cli-workflow.md)；关于如何在 Verum 上组织大规模证明语料库，
参见[证明语料库](./proof-corpora.md)。

---

## 9. 验证不做什么 {#9-what-verification-does-not-do}

诚实是设计的一部分。编译器**不会**：

- **消除所有缺陷。** 验证证明的是*你写下的性质*。规约本身的正确性位于系统之外。
- **为 SMT 义务将求解器移出 TCB。** `Fast`、`Formal`、`Thorough`、`Reliable` 与 `Certified` 对于由 SMT 消解的义务均依赖 SMT 求解器与翻译层，因为 `replay_smt_cert` 会返回 `Err(KernelError.UnsupportedSmtCertificate)`，而不会将不透明的求解器轨迹接纳为内核推导。独立的内核检查仅适用于封闭的原生证明项（`.vproof` / `verum-native/1`）。
- **处理无界并发非确定性。** 异步推理是顺序化的（happens-before + 良基调度）；
  任意抢占并非一等验证目标。请使用 `@lock_level(level: N)` 与 `@lock_order` 检查锁获取顺序以保证无死锁性。
- **取代测试。** 证明覆盖抽象机器；测试覆盖具体机器（浮点精度、操作系统特性、ABI 边界）。
  两者都应当运行。
- **取代人工审阅。** `@framework` 公理的可信度取决于其引文。若引文有误，证明便是空洞的。
  框架公理必须由维护者审阅。

---

## 10. 阅读顺序 {#10-reading-sequence}

如果你刚接触 Verum 验证并希望了解全貌，请按以下顺序阅读各小节：

1. [契约](./contracts.md)——标注语言。
2. [精化反射](./refinement-reflection.md)——精化类型如何借助用户定义逻辑进行扩展。
3. [ADT 编码](./adt-encoding.md)——和类型如何被公理化。
4. [SMT 路由](./smt-routing.md)——义务如何送达求解器。
5. [求解器调优](./solver-tuning.md)——求解器子系统暴露的每一个配置旋钮，
   附带常见工作流（延迟敏感、CI、调试、研究）的可直接复制配方。
6. [证明](./proofs.md)——策略 DSL。
7. [策略 DSL](./tactic-dsl.md)——编写自定义策略。
8. [可信内核](./trusted-kernel.md)——LCF 核心。
9. [反例](./counterexamples.md)——当证明失败时求解器返回的内容。
10. [证明导出](./proof-export.md)——信封格式、跨工具导入。
11. [立方与 HoTT](./cubical-hott.md)——超越 SMT 的等式推理。
12. [框架公理](./framework-axioms.md)——分层信任。
13. [渐进式验证](./gradual-verification.md)——策略光谱（完整参考）。
14. [CLI 工作流](./cli-workflow.md)——端到端命令行用法。
15. [证明语料库](./proof-corpora.md)——大规模证明语料库在 Verum 上的组织方式。
16. [证明诚实性审计](./proof-honesty.md)——证明体分类、源码诊断以及
    `verum audit --proof-honesty` 的 JSON 输出。
17. [坐标一致性与框架可靠性审计](./coord-consistency-audit.md)——
    `verum audit --coord-consistency`（所引坐标上确界门禁）与
    `verum audit --framework-soundness`（语料库侧 K-FwAx 分类器），
    衔接内核期与审计期可靠性检查。
18. [操作一致性](./coherence.md)——
    `core/verify/coherence.vr`：`CoherenceCert` 载体协议、三值 `CoherenceVerdict`
    和类型、具体 `IdentityCoherenceCert` 实例，以及 `coherent_static` /
    `coherent_runtime` / `coherent` `VerifyStrategy` 阶梯（ν = ω·2+3 / ω·2+4 / ω·2+5）。

如果你只有十分钟时间，请阅读[渐进式验证](./gradual-verification.md)与
[可信内核](./trusted-kernel.md)。两者合计覆盖了 80% 的设计内容。

---

## 11. 多内核准则 {#11-the-multi-kernel-discipline}

Verum 将直接证明项检查与按值规范化（Normalisation-by-Evaluation，NbE）实现进行对比。
两者消费同一套证书语言，并共享语法与宇宙层级表示。
第三个注册表槽位 `KernelV0Kernel` 会在检查自举清单策略之前调用直接检查器；
它并不是一个独立的第三套项检查算法。

进程内差分审计、变异审计以及 Lean 参考检查器审计分别检验互补的失效模式。
正向对照确立受支持的用例；拒绝型对照与恒接受（always-accept）测试则双重检查失败是否可被观测。
在这些输入上达成一致属于回归证据，而非一般意义上的可靠性证明或独有技术声明。

机制详情参见[差分验证](./two-kernel-architecture.md)，关于如何分别记录它们的独立结果，
参见[Noesis 规范](./knowledge-systems.md)。

---

## 12. 超越内核——元可靠性层级 {#12-beyond-the-kernel-meta-soundness-layers}

其余模块描述了反射、理论依赖、分离逻辑以及编译器保持性义务。
必须在其实际实现的层面上解读它们的贡献：

- **反射与基础清单**记录已声明的元理论需求。宇宙提升或对需求标签集合的包含检查，
  并不构成对某套理论自身一致性的证明。
- **分离推理**具有显式的堆断言以及桥接保真度分类。
  经由所选桥接的保持性是声明的一部分，而非其名称所自动蕴含的性质。
- **代码生成证明（attestation）**记录所提议的模拟不变量及其证据状态。
  引用一条编译器定理并不会自动验证 Verum 自身的降级 Pass。
- **`kernel_v0` 语料库**描述自举判断与清单。注册表的 Rust 包装器检查这些声明；
  它并不执行自举的 Verum 检查器。

这些接口支撑着一个宏大的目标：从基础理论贯穿至程序及其运行行为的可检视依赖链。
每新增一项机制，都需要拥有自身的可执行契约与证据，下游结论方可依赖它。

---

## 13. 完整审计门禁目录 {#13-the-full-audit-gate-catalog}

每一项验证断言都可机械检视。`verum audit` 暴露了八个检视分组中的
**51 个独立审计门禁**，外加 `--bundle` 聚合器（共 52 个门禁标志），另有七个命令专属的输出与选择修饰符：`--backend`、`--details`、`--direct-only`、`--docker`（`--cross-format-roundtrip` 的容器后端修饰符）、`--format`、`--no-coord`（在裸调用 `verum audit` 时跳过默认启用的逐定理坐标审计）和 `--strict`。

**内核可靠性组**（12 个门禁）：`--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`。

**ATS-V 组**（6 个门禁）：`--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`。

**框架与引文组**（10 个门禁）：`--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`。

**规范性与一致性组**（7 个门禁）：`--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`。

**跨格式与导出组**（3 个门禁）：`--round-trip` ·
`--cross-format` · `--owl2-classify`。

**机械化与覆盖率组**（6 个门禁）：`--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`。

**工具链组**（2 个门禁）：`--proof-term-library` ·
`--signatures`。

**预编译标准库与注册表组**（5 个门禁）：
`--stdlib-layers`（针对嵌入式归档的层级分类）·
`--proof-archive`（解码归档的 `theorems` 表并逐一重新解析）·
`--cross-format-roundtrip`（对每个 `theorem` / `lemma` / `corollary` 执行逐定理往返检查）·
`--trust-extension-report`（按规则统计 proved/admitted 的快照）·
`--attribute-registry`（导出编译器已知的每一个属性，含作用目标与元数）。

**聚合器**：`--bundle` 运行已配置的审计门禁，并在 `target/audit-reports/bundle.json`
发布当前执行回执，附带全新的运行 ID 与可执行文件哈希。`checks_passed` 记录执行状态；
`l4_load_bearing` 为 false。该汇总包不会加载过往的单门禁报告作为证据，
也不会认证每一条定理或验证层级。精确运行的证书准入请使用[原生证明回放](../tooling/native-proof-replay.md)。

关于谓词级形式化定义参见[可靠性门禁](./soundness-gates.md)，关于各分组的详细说明与 JSON 模式，
参见[ATS-V → 审计协议](../architecture-types/audit-protocol.md)。

---

## 特性清单 {#feature-inventory}

本验证章节中的验证组件概要：

**验证核心**

- **双层分发**——`VerificationLevel` × `VerifyStrategy`，配有经机器检查的策略表
  （`evaluate_attempt`）。渐进阶梯中包含十三种策略。
- **精化类型 + 反射**——将纯用户谓词提升为求解器公理，包括对记录字段与协议方法的投影。
- **ADT 编码**——按变体映射为原生 SMT 数据类型，并支持缓存类属复用。
- **立方 / HoTT 原语**——`PathTy`、`HComp`、`Transp`、`Glue` 作为一等内核规则，带有子项校验。
- **策略 DSL**——块形式组合子、Quote/Unquote/GoalIntro 元编程、cog 级策略包注册表
  （Project &gt; ImportedCog &gt; Stdlib 遮蔽优先级）以及标准库策略模块。
- **反例生命周期**——提取 → 语法最小化（纯过程、始终开启）→ 语义最小化
  （差分调试，Thorough/Certified）→ 修复建议。
- **触发词诊断**——对每个量词触发词执行 W502 / W503 / W504 结构校验。

**信任边界**

- **最小证书检查器**——闭合的 Π/Σ/恒等类型项；其权威性独立于更广泛的 `CoreTerm` 机制。
- **NbE 对比**——共享语法与宇宙层级辅助函数的替代算法。
- **SMT 证书信封**——`replay_smt_cert` 在返回 `Err(KernelError.UnsupportedSmtCertificate)` 之前校验信封模式、后端、规则标签与义务哈希；求解器轨迹不会被回放或作为内核证明推导予以信任。
- **基础与反射清单**——已声明的需求与策略检查，区别于一致性证明。
- **分离逻辑与编译器证明（attestation）**——显式的桥接与保持性义务及其各自的证据状态。
- **`kernel_v0` 自举语料库**——Verum 侧规则描述以及围绕直接检查器的清单驱动包装器。

**输出**

- **导出（`verum export`）**——支持 `typed-ir`（单文件带版本的类型化 AST）与 `owl2-fs`（OWL 2 本体）；在写出任何输出之前以退出码 `106` 拒绝外部证明助手格式（`lean`、`coq`、`agda`、`dedukti`、`metamath`）；参见[证明导出](./proof-export.md)。
- **程序提取**——通过 `@extract` / `@extract_witness` / `@extract_contract` 以及用于原生绑定包装器的
  `realize="<fn>"` 指令，将构造性证明经由 Curry-Howard 同构提升为可运行代码（Verum / OCaml / Lean / Coq）。

**可观测性**

- **义务级性能剖析**——`--profile-obligation` 按义务细分耗时。
- **求解器诊断旁路通道**——贯穿所有求解器适配器的 `--dump-smt` / `--solver-protocol` / `--lsp-mode`。
- **`core.verify` 标准库**——镜像编译器 `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / 证书信封类型的用户侧接口。
- **SmtCertificate 信封（模式 v1）**——`schema_version` 门禁、`verum_version` + `created_at` +
  自由格式 `metadata`，在回放拒绝返回 `UnsupportedSmtCertificate` 之前执行机器检查的模式校验。
- **审计门禁目录**——八个分组中的 51 个独立检视门禁，外加记录每次运行执行回执（`l4_load_bearing: false`）的 `--bundle` 聚合器以及七个命令专属修饰符。

## 另请参阅 {#see-also}

- [架构 → 可信内核](../architecture/trusted-kernel.md)（同一内核的硬件/ABI 视角）
- [架构 → SMT 集成](../architecture/smt-integration.md)（替换后端的集成点）
- [语言 → 精化类型](../language/refinement-types.md)（表层语法）
- [工具链 → CLI](../tooling/cli.md)（`verum verify`、`verum audit`、`verum smt-stats`、`verum smt-info`）
