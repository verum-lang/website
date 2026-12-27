---
sidebar_position: 5
title: "知识系统验证配置文件"
description: "面向 Noesis 及其他管理理论、假设与验证证据的系统的可复现证明项配置文件与显式集成契约。"
locale: "zh"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/zh/docs/verification/knowledge-systems"
---

# 知识系统验证配置文件 {#knowledge-system-verification-profile}

一个知识系统需要的不仅仅是一个布尔型的“verified”字段。它必须保留
检查了什么、在什么假设下检查、通过何种机制检查，以及该检查是否完成。
本页定义了一个紧凑、可复现的 Verum 配置文件，以及在 Noesis 中使用它的
接口要求。可移植原生检查器和作用域源码繁饰器均已可用。Noesis 通过
受限工作进程集成它们；已存储的成功标志绝不能替代对精确产物的证明回放。

## 快速开始 {#quick-start}

对校验封闭证明项陈述时返回的结构化 `Accepted` / `Rejected` 报告进行建模：

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## 最小证明项配置文件 {#the-minimal-proof-term-profile}

输入是一个包含 `term` 和 `claimed_type` 的封闭 `.vproof` JSON 证书。
其权威实现为 `verum_proof::proof_checker::Certificate::verify`（由
`verum_kernel` 重导出），并通过 `verum check-proof` 对外提供。其演算
涵盖依赖函数、依赖对以及带完整基于基点的恒等归纳（based identity
induction）的恒等类型。它不包含任意公理或求解器见证构造子。

在证明项层面，受支持的假设可以作为条件定理中的显式 Π 绑定器出现。
不受支持的基础或构造需要另外声明的检查器配置文件；基础标签不能扩展
当前配置文件的推理规则。

### 精确 Verum 源码配置文件 {#exact-verum-source-profile}

`verum_source_proof` 使用生产级 FastParser 与显式逻辑解释
`verum-source-pi-id/1`。在降级为原生 de Bruijn 项之前，它保留了
一个具有稳定标识的有序、有类型绑定器上下文。类型、值、显式前提与
宇宙名称保持相互区分。封闭陈述包含**全部**参数：接受 `Π(h : P). P`
并不意味着在没有 `h` 的情况下确立了 `P`。

其传输载体是一个严格的 JSON 封套，包含 `profile`、`source`（实际的
Verum UTF-8 文本）以及 `declaration`（选定的顶层声明）。这是源码
载体，而非第二种定理语言。一个简单示例：

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

在此**逻辑配置文件**中，函数类型表示全依赖函数。这并不认证任意可执行
函数的终止性或契约。受支持的片段包括显式类型/宇宙、依赖函数族、纯元参数二阶依值定律假设
（`fn<i: meta X>() -> E(...)`，无需占位运行时参数即可直接通过显式项应用
`law(j)` 实例化，并繁饰为与 `forall i: X. ...` 相同的依值积）、应用、
相等/恒等类型以及受支持的证明构造子。例如：

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

未知名称会被拒绝；导入和
无关的顶层公理不会被静默准入所选定理的上下文。库导入、副作用、递归
定义和不受支持的语法需要各自独立的受检扩展。

### 相等性迁移与作用域策略 {#equality-transport-and-scoped-tactics}

该配置文件支持 `intro`、`rewrite`、恒等 `cases` 与 `induction`、
`exact`、`assumption`、`reflexivity`，以及使用 `;` 的顺序组合。每份
成功的证明都会生成一个普通原生证书，并由基于替换和基于求值规范化（NbE）
的双重检查器共同验证。例如，两个索引的相等性会在依赖族的对应类型之间
迁移一个值：

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` 将目标中 `h` 左端点的出现替换为其右端点；`rewrite < h`
则反转该方向。匹配使用带有绑定器标识的作用域项结构，而非标识符文本。
`intro(name)` 引入一个依赖函数绑定器；`intro(x, y)` 引入两个。未命名
的 `intro` 创建一个可由 `assumption` 使用的匿名绑定器。嵌套序列保留
该作用域。证明必须闭合其剩余目标；未完成的序列以及在已完成证明之后的
策略都会被拒绝。

量词注解共享常规类型解析器，包括依赖族和恒等类型。这使得证明能够直接
从其量化陈述中引入相等性假设：

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

当绑定类型的表述中包含限定名称时请加上括号：在这些括号之外，第一个
点号会结束注解并开始量化主体。定界类型实参内部的点号仍属于其限定
名称的一部分。

重写构造一个类型族并通过原生恒等消去子迁移证据。反向路径使用同一条
规则推导，无需对称性公理。所构造的类型族本身必须是良类型的：改变一个
索引不能静默地重新赋予依赖于原索引的局部值以新类型。使用 `at` 重写
假设以及通过转换进行的隐式匹配超出本配置文件范围。最终的内核检查仍
使用定义相等性。

### 依赖证明的恒等归纳 {#proof-dependent-identity-induction}

相等性证明本身可以出现在待证性质中。对于路径 `path: Path<a>(x, y)`，
基于基点的恒等归纳会检查同时依赖于端点 `y` 和路径自身的族。在基点
处的自反性证据可扩展至每个端点和路径：

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` 在此逻辑配置文件中构造 `Path<a>(x, x)` 的自反性
证明。它不引入任何假设。`induction path` 从目标中抽象出路径及其右
端点，并将剩余义务归约到自反情形。此处由 `exact(base)` 提供该证据。
对于恒等证明而言，`cases path` 与之等价；两者均可与 `intro` 及其他
受支持的策略组合使用。同一规则支持处于不同显式宇宙中的族。

原生证书包含 `IdElim(motive, base, path)`。其动机（motive）类型为
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`，基（base）类型为
`motive(x, Refl(x))`，结果类型为 `motive(y, path)`。仅当路径归约至
自反性时，它才计算为基值。仅凭端点相等并不能使中性证明变为自反的，
该规则也不断言同一等式的所有证明彼此相等。现有的 `J` 证书构造子
保留其依赖端点的迁移语义。

### 依赖局部假设 {#dependent-local-hypotheses}

恒等归纳会自动泛化类型依赖于端点或相等性证明的局部假设，包括进一步
依赖于这些假设的更多局部变量。这适用于声明参数以及由 `intro` 引入
的局部变量，即使依赖值在参数列表中出现在路径之前也是如此：

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

归纳动机在每个端点处量化 `value`。在自反分支中，`value` 的类型为
`p(x)`，因此 `exact(value)` 闭合了该分支。生成的证书使用 lambda
抽象分支值，执行恒等归纳，并将得到的函数应用于原始的 `value: p(y)`。
该定理保留了其所有原始参数和假设；没有任何现有值被强制转换为其他类型。

泛化保留依赖顺序、词法遮蔽以及显式宇宙参数。它还能处理类型中提及
相等性证明本身的假设，并可与进一步的恒等归纳组合。局部名称指向它们
被重新引入后的分支值。端点和路径参数本身仍以原有类型保持可用；在分支
项中表达自反端点和证明时，请使用 `x` 和 `@builtin_refl(x)`。

路径的载体、固定起点以及它们所需的参数保持不变。目标抽象使用作用域
结构匹配，并且必须为任意端点和路径生成一个良类型的族。非良类型的族
会被拒绝；泛化既不证成固定环消去（fixed-loop elimination），也不将
任意证明等同。使用 `rewrite ... at ...` 重写具名假设在此配置文件中
仍是一项独立的、不受支持的操作。原生检查器和独立的 Lean 证书回放
都会使用各自的现有规则来验证生成的依赖函数和恒等消去子。

构建不依赖 LLVM 的独立宿主工作进程：

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

需要使用仓库配置的 Rust 工具链。可信宿主通过共享的
`verum_proof::process::run_worker` 监督器运行 `verum-source-replay --worker`，
并在 stdin 上传入源码封套。工作进程执行具有输入/输出、挂钟时间、
CPU、栈和内存限制。直接使用工作进程属于底层接口；挂钟时间上限由
宿主监督器提供。

成功的报告包含完整源码 SHA-256、声明字节跨度与摘要、繁饰器标识、
有序望远镜（ordered telescope）、作用域结论、宇宙对应关系和原生判断。
繁饰器标识涵盖解析器与翻译实现；原生检查器拥有独立标识。替换回放和
求值规范化（NbE）回放必须达成一致（在 `verum-native/1` 或显式选定的
`verum-native-funext/1` 下）。消费方通过 `SourceReport::decode_bounded` 或
`SourceReport::decode_for` 解码工作进程输出，它们结合 `AdmissionLimits`
结构边界执行 `O(1)` 栈空间的迭代式 JSON 容器信封检查（`REPORT_JSON_NESTING_LIMIT`），
从而使超过 128 层 JSON 容器的有效证明报告在普通线程栈上也能干净解码。源码哈希仅用于标识输入，并不证明
翻译本身正确。独立陈述/项预言机与对抗性作用域测试负责检验这一额外边界。

Noesis 将此载体准入为 `application/vnd.verum.source+json`。只有可信
启动配置才能选择 `--verum-source-checker /absolute/path`；语料库内容
和远程请求不能选择程序。引擎检查源码和跨度标识，从望远镜重建完整陈述，
检查其与证书声称类型的相等性，并使用自身安装的检查器重复执行原生证明
回放。繁饰器与原生检查器不一致则判定为无定论。

精确源码依赖关系保留论文引文与修订版本。它们**并不**认证散文叙述与
形式化之间的语义等价性。归档恢复会保留这些字节和链接，并重新运行验证。
某一修订版本的报告不能通过历史快照来认证已修改的证明或未来修订版本。

### 定位源码错误 {#locating-source-errors}

失败的源码报告可能包含 `diagnostic_span`：一个半开的 UTF-8 字节范围
以及该精确片段的 SHA-256。完整源码哈希和选定声明绑定其上下文。该范围
独立于选定的声明跨度；模块解析错误可能出现在该声明之外。空范围标示
插入点，包括输入末尾。

消费方在高亮显示前会检查边界、UTF-8 边界以及两项哈希值。文本编辑区
使用 UTF-16 坐标并可能将 CRLF 规范化为 LF：导航必须在不改变已存储
源码的前提下处理该投影。如果文本、声明或投影不再匹配，客户端会请求
新的检查，而不是在其他位置寻找相似词语。图谱检查器读取经过检查的精确
修订版本，绝不静默替换为最新版本。

报告保留主要解析器诊断信息或最内层已知繁饰范围。它并非详尽的错误列表。
不包含此可选字段的历史报告仍可读取；成功报告会省略该字段。坐标本身
不提供证明权威性。圆括号仅用于分组表达式，不添加任何逻辑规则：括起来
的项必须通过相同的原生检查。

### 源码到目标的边界 {#source-to-goal-boundary}

源码声明与正确类型的内核项是不同的输入。较早的编译器/策略桥接是与
上述作用域源码配置文件不同的 API。其准入限制依然存在：

| 入口点 | 接受的输入或显式拒绝 |
|---|---|
| `from_theorem_decl` | 受支持命题词汇表中的无参数、无前提定理/引理命题；泛型参数、值参数和 `requires` 子句返回 `UnsupportedExpression` |
| `elaborate_theorem` | 使用相同的目标转换，并要求受支持的证明体；不受支持的目标翻译不会生成证书 |
| `from_fn_decl` | 源码函数契约转换返回 `UnsupportedExpression`；该桥接不提供签名、结果、主体关系及联结词语义 |
| `from_refined_type` | 源码精化转换返回 `UnsupportedExpression`；其实际基类型和绑定器不会被替换为 `Universe(0)` |
| `VerificationGoal` / `from_refinement` | 显式形式化目标构造仍然可用；`from_refinement` 需要调用方为基类型提供内核 `Term` 以及受支持的谓词/上下文 |

底层 API 要求正确作用域的形式化输入。它们并不确立任意源码声明的翻译，
构造目标也不等于证明目标。面向编译器的运行时和 SMT 契约检查是具有
各自证据与信任边界的独立路径。

布尔字面量命题不在源码翻译器受支持的编码范围内。CLI 将不受支持的繁饰
报告为 `Skipped`；如果一次运行中所有定理都被跳过，则会失败，除非请求了
`--allow-empty`。准入配置文件绝不能使用该覆盖选项来宣称证明覆盖率。

自由命题原子可以被泛化为不透明的形式化参数；这不同于翻译已声明源码
参数的类型。Noesis 必须将精确的形式化 `claimed_type` 绑定到其预期陈述。
生成方的“verified”标签并不能确立这种对应关系。在能够保留精确的有类型
源码陈述之前，[外部证明导出器](./proof-export.md)会拒绝证明目标。

源码边界实现在
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
和 [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs) 中。

逻辑接受检查不会读取 `Certificate.metadata`。置于其中的定理名称、
源码路径、基础标签或声称的资源计数不得授予消费方任何权威性。

## 复现接受与拒绝 {#reproduce-acceptance-and-rejection}

在 Verum 语言检出目录中，显式选择二进制文件：

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

恒等证书应当被接受。自由变量证书应当被拒绝并给出未绑定变量诊断信息。
安装、解析或进程失败并非预期的负向结果。在评估新构建的检查器时，请将
`VERUM_BIN` 设为该精确的二进制文件；全局安装的可执行文件未必包含
源码变更。

对于随仓库签入的证书集合及比较机制：

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

这些是相互独立的检查。库审计检验已保留的证书。进程内比较包括直接算法、
NbE 算法以及围绕直接算法的清单支持包装器。Lean 比较执行用 Lean 编写的
Verum 参考检查器；它并不在 Lean 自身的对象逻辑中证明每条 Verum 定理。
缺失的外部工具、跳过的输入以及检查器之间的不一致必须保留在报告中。
Noesis 应要求其选定的检查全部完成后，再发布接受回执。

有关源码与测试归属，请参阅
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs)、
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
以及[规范示例](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples)。

## 从诊断信息重建的局限性 {#limits-of-reconstruction-from-diagnostics}

如果两段历史产生了完全相同的保留诊断信息，却要求对某个历史查询给出
不同答案，那么这些诊断信息的任何全解码器都无法对两者同时给出正确答案。
这要求**完整**保留表示的相等性；仅选定字段子集的相等性是不够的。该
一般性结果已在 `VerumExternalReplay.DiagnosticFactorization` 中得到
证明，并由 `verification/certificates/check_diagnostic_fibres.py` 作为
可移植证书进行检查。将其应用于存储或合并实现时，需要针对投影碰撞和
不同答案提供独立证据。它本身并不认证该实现。

## Noesis 必须保留的证据 {#evidence-that-noesis-must-retain}

以下是一份独立于当前 `.vproof` 线格式的消费方契约。它可以在不依赖
SYNARC 的情况下实现。

| 记录 | 所需含义 |
|---|---|
| 陈述（Statement） | 精确的形式化陈述、其编码，以及指向人类可读断言的稳定链接 |
| 环境（Environment） | 假设、定义、导入及其内容标识；所选的逻辑基础 |
| 产物（Artifact） | 精确的证书字节与内容哈希；生成方溯源信息 |
| 检查器配置文件（Checker profile） | 可执行文件标识、检查器/演算版本、解码策略及调用方式 |
| 资源策略（Resource policy） | 声明的限制、在可用情况下观测到的用量、超时或耗尽结果 |
| 结果（Result） | 被该配置文件接受、被拒绝的证书，或未完成/不可用的检查，附带诊断信息 |
| 翻译（Translation） | 源/目标陈述以及两者预期含义相对应的证据 |

被拒绝的证书并不证明其所声称定理的否定。未完成的检查既不证明该定理，
也不证明其否定。成功的检查证明了该配置文件假设下的形式化判断；它并
不验证自然语言释义或关于现实世界的经验断言。

每次依赖变更都会创建一个新的验证上下文。仅当完整陈述、环境与策略标识
依然匹配，或受检的迁移确立了所需的保持性时，结果才可复用。仅凭相同
的定理标题或引文字符串是不够的。请为旧上下文保留旧回执，而不要静默
改写其含义。

## 基础与翻译 {#foundations-and-translations}

`foundation_profile::FoundationDistribution` 对声明的框架引文进行分类，
报告未解析的名称，并检查有限集合中的已知不兼容性。特别是，UIP 与
单价性（univalence）的冲突必须在同一类型/宇宙作用域下解释：针对受限
集合族的 UIP 不同于在单价宇宙中对所有类型断言 UIP。仅凭类别标签无法
解决这种区分。

Noesis 应将理论环境彼此隔离，并使解释显式化。对于从理论 `A` 到
理论 `B` 的翻译 `T`，证明保持性要求建立一个有理据的映射，将每个准入
的源推导 `A ⊢ p : P` 映射到目标推导 `B ⊢ T(p) : T(P)`，并记录翻译后
的假设。忠实性、保守性与等价性是更强的性质，需要各自的论证。若目标
文件将 `T(P)` 作为公理引入，则它只是记录了一条假设，而非迁移了源证明。

因此，[证明导出](./proof-export.md)与
[外部证明器回放](../architecture/external-prover-verification.md)必须按其
实际检查的产物进行分类：陈述脚手架、形式化推导与条件元理论导出具有
不同的证据效力。

## 资源纪律 {#resource-discipline}

原生证书准入会在结构遍历期间检查绑定器作用域。超出作用域的变量会在
`admission` 阶段产生 `unbound_variable`，包括在被丢弃的实参、数据类型
字段和归纳分支中的出现。通过作用域验证并不意味着通过类型检查。

证明服务接收不受信任的产物。限制应覆盖解码、项大小与深度、转换、内存
分配以及外部进程。单个归约例程上的 fuel 计数器并不能限制整个验证事务
或其峰值内存。当所选检查器不提供这些保证时，请使用进程隔离与外部
资源限制。

预期契约在证据上具有单调性：耗尽预算不会授予新的逻辑权威。服务可以
在保留陈述和环境的前提下以更大的预算重试。其回执必须区分受限尝试与
已完成的拒绝，且不得将截断的范式当作已断言的范式。

## 这一架构使什么成为可能 {#what-this-architecture-makes-possible}

Verum 的有用方向是在可执行代码、证明项与理论依赖之间建立一个通用的、
可检查的接口。对于 Noesis，这支持了若干具体能力：

- **假设感知的知识复用：** 当基础、定义或导入定理发生变化时，保留
  哪些结果仍然有效。
- **受检的跨理论工作：** 将词汇翻译与保持证明的解释区分开来，并保留
  每座桥梁的义务。
- **多源证明生成器：** 人类、策略、求解器和认知代理均可通过同一准入
  接口提交产物。其身份不改变证明要求。
- **受限、可修订的验证：** 使未完成的工作保持可操作、可复现，并与
  已确立的断言清晰区分。

这些是具有可测试接口的架构需求。完成意味着一个实际的适配器在导入、
检查、存储和检索全过程中保留这些区分。该配置文件不假定存在通用的
一致性判定器、普适基础或自动证明翻译。
