---
sidebar_position: 21
title: 原生证明回放
description: "Verum 文档：原生证明回放。"
locale: "zh"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/zh/docs/tooling/native-proof-replay"
---

# 原生证明回放 {#native-proof-replay}

`verum_proof` 是 Verum 原生项检查器的可移植实现。
编译器内核会重新导出该实现，因此嵌入式集成与编译器使用方采用完全相同的规则。
该软件包不依赖编译器、LLVM 或 SMT 求解器。

## 快速开始 {#quick-start}

运行与 `verum_proof` 在 `verum-native/1` 下校验的多态恒等判断相对应的可执行 Verum 示例：

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## 精确判断 {#exact-judgment}

`verum-native/1` 配置规范（profile）接受闭合判断 `term : statement`。
其项（term）支持依赖函数、依赖对、宇宙（universe）以及带消去规则的恒等类型。
变量采用 de Bruijn 索引。具名宇宙变量作为形式参数处理；不会从元数据中导入任何任意的项公理。

一个判断包含独立提供的 `statement` 以及由 `term`、`claimed_type` 和惰性 `metadata` 组成的 `certificate`。
`statement` 必须与解码后的声明类型完全匹配。
替换检查器（substitution checker）与基于求值的规范化（normalization-by-evaluation）检查器必须同时接受该判断。
检查内容不仅包括与推断类型的比较，还涵盖声明类型本身的良构性（well-formedness）。

下面这个完整示例证明了第一宇宙中的每个类型都存在恒等函数：

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

将其保存为 `identity.json`，然后在 Verum 源码树中运行：

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

该进程会输出一份 JSON 报告。
成功报告包含 `outcome: "accepted"`、`accepted: true`、`diagnostic: null`、逻辑配置规范以及由精确检查源码派生出的标识。
报告还会记录所选的准入限制（admission limits），对于隔离回放，还会记录请求的进程策略及已安装的操作系统上限。
失败时进程以非零状态退出。检查器标识用于支持可复现性，它既不是数字签名，也不是检查器可靠性的证明。

## 定义相等性 {#definitional-equality}

对于依赖函数，转换检查（conversion）会在同一个全新的绑定参数下比较两侧。
例如，若 `g c` 是一个函数，则 `λx. g ((λy. c) x) x` 与 `g c` 在定义上相等。
内层应用会归约为 `c`。
若将其替换为 `x`，则会保留真实的依赖关系，因此对于任意 `g`，仅凭自反性无法确立该相等关系。
内涵（intensional）配置规范基于自反性接受第一条相等关系。

宇宙参数独立地在自然数范围内取值。
当且仅当每个赋值都赋予两个层级表达式相同的值时，它们才相等。
例如，`max(u, u + 1)` 等于 `u + 1`。
而当 `v > u` 时，表达式 `max(u, v)` 与 `u` 不同。
紧凑偏移量在跨传输整数边界时仍保留其数学值。

## 函数外延性 {#function-extensionality}

独立的 `verum-native-funext/1` 配置规范新增了依赖函数外延性。
`FunExt` 项提供 `function_type`、`lhs`、`rhs` 和 `pointwise`。
对于函数类型 Π(x : A). B(x)，检查器要求两个函数均具有该类型，并提供对任意 x 成立的 Id(B(x), lhs(x), rhs(x)) 证明。
随后检查器生成 Id(Π(x : A). B(x), lhs, rhs)。
该规则支持任意定义域和依赖陪域族；测试有限个输入无法提供此前提。

验证器必须显式选择该基础公理体系，且判断中必须指明该精确的配置规范：

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

嵌入式调用方通过 `process::replay_with_foundation` 选择 `Foundation::FunctionExtensionality`。
默认的回放与证书 API 保持内涵语义。
仅凭元数据和提交的配置规范名称本身无法启用该附加原则。成功报告会记录所选的配置规范。

外延性证明保持不透明：即使两端点完全相同，它们也不会归约为自反性。
该规则既不引入相等反射（equality reflection），也不引入证明无关性（proof irrelevance）。
两种原生算法和独立的 Lean 检查器都会验证该依赖前提。
直接的 Lean 形式化使用了 `funext`，其基础公理审计会报告 `Quot.sound`。
这是一项显式的基础公理假设，而非项目专属公理或整个检查器可靠性的证明。
`verum-source-pi-id/1` 下的源码详述（source elaboration）仍保持内涵语义；
此原生能力不会新增源码级 `funext` 策略。

## 有限源码函数契约 {#finite-source-function-contracts}

显式的 `verum-source-finite/1` 配置规范将普通函数体与其 `requires` 和 `ensures` 子句关联起来。
它接受布尔值和闭合的无字段变体类型、不可变局部变量、完备的无守卫匹配、条件分支，以及对局部辅助函数（包括带契约的辅助函数）的无环调用。
构造子必须由其声明类型进行限定。
此配置规范中的相等运算符用于比较布尔值；变体关系可通过模式匹配表达。

例如，`publish` 中的分支确立了 `finish` 的前置需求：

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

生成端会翻译每个实际函数体，并将计算结果绑定到其后置条件中的 `result`。
对于每个带契约的函数，生成端构造一个证明：对输入构造子的每一种组合，前置条件的合取都蕴含后置条件的合取。
每次调用带有前置条件的辅助函数时，都会贡献一条独立证明，表明每当该调用执行时其需求成立。
这些验证义务既包含函数体中的调用，也包含契约中的调用。

验证义务遵循求值顺序：`if`、`match`、`&&` 和 `||` 会为其选中的分支提供守卫条件；
函数参数与局部初始化表达式即使其值未被使用，也保持及早求值（eager）。
契约子句构成有序的短路合取。
用于求值某条前置条件的调用，不能假定该前置条件或其后的子句已成立。
不带 `requires` 的辅助函数必须对每个输入自行证明其内部调用，即使调用方传入了常量参数。

完备依赖归纳会提供所有输入情形；两个原生检查器都会通过归约来验证叶子节点。
辅助函数契约、调用需求以及所选函数的契约共同构成一个平衡的依赖对证明包（proof bundle）。
每个组件都必须通过检查：`ensures true` 无法掩盖无效的调用或虚假的辅助函数承诺。
宿主的布尔结果或义务状态字段均不能替代证明证据。
独立的 Lean 回放会检查同一份证书，而直接的 Lean 转换会检查发出的证明项。

将完整示例作为 `source` 提交到包含 `"profile": "verum-source-finite/1"` 和 `"declaration": "publish"` 的请求中：

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

要检查是否存在满足前置条件的输入，请使用支持此选项的版本运行 `verum-source-replay --check-requires < request.json`。选择上例中的 `finish` 时，任何合法参数组合都必须满足 `ready = true`。请在契约判定之外单独查看 `implementation.requires_evidence.status`。`inhabited` 提供一组已验证的参数，`empty` 证明不存在符合条件的参数组合，`inconclusive` 表示尚无结论。`publish` 没有前置条件，因此结果为 `unconditional`。

成功报告包括闭合判断、翻译后的函数及其类型、精确的源码/声明哈希，以及证明所使用的辅助函数和类型声明的哈希。
报告中的 `implementation.obligations` 条目按所属声明、类型以及（对于调用义务）精确调用范围和被调用方来定位每个证明包组件。
失败组件会在诊断源码范围中标出对应的调用或函数契约。所选函数必须具有显式的后置条件。
即使用于未使用的参数或不可达分支中，不受支持的构造也会被拒绝。
耗尽输入、证明、进程或输出预算属于不确定（inconclusive）结果，绝不构成证明或反例。

运行 `verum-source-replay --supervised < request.json` 可监控子进程的运行时间和常驻内存。要同时检查前置条件，请使用 `--supervised --check-requires`。在 `verum-source-supervised/1` 回执中，`worker.requested` 记录请求的限制，`worker.installed` 记录操作系统确认的限制。无法确认时，`worker.installed` 为 `null`。

请先查看总体结果 `outcome`。资源耗尽、拒绝和不支持分别对应 `resource_exhausted`、`rejected` 和 `unsupported`。即便契约本身已得到证明，只要前置条件检查尚未完成，结果就不会是 `accepted`。如果取得了直接验证结果，`report` 会包含该结果。原生验证在源代码验证进程内执行，因此 `report.native.worker` 为 `null`。要取得单独的原生验证回执，请将 `report.judgment` 传给 `verum-proof`。

[transition 测试夹具](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)将不变式保持与逐点精化表达为普通的 Verum 函数。
[contracted-call 测试夹具](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)在此基础上增加了嵌套辅助函数和带守卫调用。
两者均包含针对满足入口前置条件的所有输入的可执行检查。

该证明在显式前置条件下确立了所翻译源码契约的正确性，但它并不证明这些前置条件本身可满足，也不证明契约涵盖了全部预期需求。
辅助函数定义仍保留在翻译后的计算中；这并非不透明模块级的证明复用。
源码详述器属于可信边界的一部分；编译器降级（lowering）、可执行行为、堆所有权、调度与活性（liveness）需要单独的对应关系论证。
该配置规范拒绝算术运算、可变状态、递归、外部调用，以及带属性或依赖上下文的声明。
循环规范会与递归函数体一并被拒绝。
在 Verum Studio 中，打开 **执行选项（Execution options）**，在 **证明范围（Proof scope）** 下选择 **有限函数契约（Finite function contract）**，并在 **证明声明（Proof declaration）** 下输入函数名。
**检查声明（Check a declaration）** 使用的正是该配置规范；**逻辑定理（Logical theorem）** 则选择独立的内涵定理配置规范。
经过审查的智能体工具同样接受显式的 `proof_profile` 选择。

## 可逆观测与读出 {#reversible-observations-and-readouts}

回放测试集 `verification/certificates/check_adaptive_observation.py` 用于检查以下通用定律：在保留原始数据源的同时添加 XOR 观测、通过应用两次提升（lift）恢复原始状态，以及通过已证明的精化传输读出（readout）。
部分读出保留完整的 Option 值，包括缺失情形。
分离纤维（separated-fibre）定理证明了为什么合并不同目标的观测无法同时重构这两者。

这些证明在独立宇宙层级上对任意类型和函数进行全称量化。
以函数为值的提升定律使用显式外延性基础；其余定律保持内涵语义。
对照组测试会拒绝擦除源数据、通过常量读出重构任意比特以及省略必需证据的情况。
对应的 Lean 源码为 `VerumExternalReplay/AdaptiveObservation.lean`。
两类回放均不确立运行时代码的转换、有限物理寄存器、执行开销或统计风险保证。

## 动作条件观测因子 {#action-conditioned-observational-factors}

Lean 回放模块 [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean) 用于检查从具体状态到抽象状态的投影。
其 `Factor` 契约保留每个动作和每个查询的结果，包括语义未定义性（semantic undefinedness）。
这些单步定律会在任意有限动作序列下保持行为。
具体状态空间可以是无限的：经过全称证明的计数器投影依然可以拥有有限的抽象状态空间。

`check_sound` 要求完整覆盖具体状态、动作和查询。
仅在采样行上通过检查无法提供这种覆盖保证。
对于无限域，契约需要全称证明，或合理地限制到闭合不变式上。
检查器耗尽和资源挂起仍属于不确定结果；它们不能代表语义未定义性。

有限状态空间并不意味着存在自治的有限时钟。单状态转换器（transducer）也可以回显无界的外部年龄（age）。
`Separating` 进一步要求不同的抽象状态具有可区分的未来行为；
它在投影的像中识别行为等价类，但不证明所有抽象状态都可达。
时钟整除性需要一个可交换的相位动作以及一个已证明的闭合世界时钟。
将其周期与单位群阶数关联起来还需要额外的群论及实现对应关系论证。

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean) 将源环境纳入具体状态之中。
其见证（witness）要求覆盖所声明的世界、已完成的动作与其转换一致，并保留每一次读取。
因此，它将所有世界动作关系（包括恒等动作）传输至观测器。
当外部输入遵守该契约时，对其产生依赖是有效的。
如果同一相位对应的两个年龄具有不同的读取值，那么绝对年龄读取无法下降（descend）为重复相位。
时钟整除性还需要已证明的相位递增与实际世界闭合；
仅靠内部程序循环本身既无法提供相位递增，也无法提供世界闭合。

这些都是 Lean 模型证明。它们既不认证任意可执行程序、习得表示或预算内获取过程，也不确立与外部世界的对应关系。
它们既不是额外的源码证明策略，也不是自动化的 Rust 到 Verum 验证通道。

## 复用执行证据 {#reusing-execution-evidence}

Lean 模块 [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean) 为既有的有限原语/调用执行模型证明了完整报告的一致性。
在代码、原语语义、限制条件与初始用量相同的前提下，输入只需在模型保守的输入足迹（input footprint）上保持一致。
该足迹包括每条指令的输入操作数，涵盖及早求值调用以及结果未被使用的指令。
缺失的输入与存在的值保持区分。该定理保留的是终止状态、所有保留寄存器、用量及诊断信息，而不仅仅是选定的输出。

该模型使用其指定的有界计量器（bounded meter），不涵盖原生分支或折叠（fold）指令。
记录整个输入环境的运行时追踪需要比该足迹更强的一致性条件。
原生复用还需要不可变的语义所有权、针对接收方的接口与生命周期检查，以及成功的根节点选择。
复用历史执行证据并不等同于再次执行程序：适配器必须单独核算实际共享执行与接收方准入工作。
这些证明不会安装运行时缓存，也不认证任意外部适配器。

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean) 将该足迹与既有的输入绑定语义连接起来。
只有当没有任何及早执行的输入操作数引用某些状态或选定的外部端口时，计算出的证书才能排除它们。
一条可能失败的未使用指令仍会计入足迹。
在固定切面（cut）与查询下，当被排除的已揭示前缀（revealed-prefix）端口发生变化时，读取结果仍可保持不变；
而依赖前缀的读取则无法满足该证书。
在纯值模型中，符合构造子规范的绑定槽与经检查的输入宽度即蕴含绑定成功；无需额外假设绑定成功。
所有相关端口都必须一致，包括值是否存在。
在输入宽度相等、接口相同且起始预算一致的条件下，该模型还会保留完整的准入结果、执行报告和最终预算，包括拒绝结果。
成功完成与选定输出继而在既有的纯类型化降级（pure typed lowering）中证明得到相同的值。

该绑定模型仅对值进行投影；它并不执行外部克隆代码。
原生实现可能会克隆每一个绑定槽，包括未使用的端口。
任意 Rust `Clone` 实现都可能触发 panic 或改变可观测状态，且仅靠 `Copy` 约束无法阻止自定义的 `Clone` 实现。
因此，指令独立性并不能确立完整的原生调用独立性。
克隆、接口比较、内存分配以及捕获的追踪记录各自需要其独立的实现对应关系论证。

这使我们能够针对跨不同观测器候选者共享成功读取值进行推理。
每个候选者保留其自身的更新域、切面、名称、代价（price）和证据。
相等的读取值不会在切面之间转移 `Reading` 能力，且后续的更新失败归属于其自身候选者。
资源拒绝不能作为语义未定义性进行缓存。
该定理不提供运行时缓存，也不授予绕过接收方准入的权限；
实现复用仍需要原生所有权与记账对应关系。

## 域支持与保留扫描 {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean) 将通用支持（support）定律与有限的导出记忆化转换模型分离开来。
通用定律在逐点相等的输出下保持支持集，通过合取组合各分离的情形谓词，并将部分累积扫描与其剩余后缀组合起来。
复用需要精确的域键（domain key）以及一个保留条目，其值等于同一组不可变子输出的支持集。

对**情形支持集**求交集不同于对域位集（domain bitset）求交集。
输出位集 `3` 同时与域 `1` 和域 `2` 相交，而这两个域本身的交集为空。
若将两次支持检查替换为单次交集域检查，就会丢弃一个有效情形。

冻结的 `synarc-domain-support-native-v1` 回放用于检查捕获的一元记忆化步骤、局部单元计数变化、计费拒绝及续延状态。
它保留该导出格式的范围，不认证替代的生成端设计。
未记录生成端通道的总计值仅检查算术一致性，而非从执行中重构。
其外部属主控制涉及既有的展平（flatten）边界。
这些有限观测与通用代数定律并不确立调度策略、内存分配行为或对 Rust 代码的通用精化关系。

`synarc-domain-incidence-native-v2` 适配器检查另一种表示形式：原始构造子位置的不可变分组，按精确参数域建立索引。
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean) 证明分组会保留每个带键位置及其重数（multiplicity）。
捕获的计划必须等于所消耗原始位置的规范分组（canonical grouping），包括它们的顺序。
展开回放会检查部分和完整的情形掩码、空组跳过、属主子续延、计费拒绝以及局部保留单元变化。

该导出格式描述的是一元构造子。它记录了展开游标与单元计数，但不包含由 Rust 追加的 slab 内容。
因此，这些观测不能证明发布写入、更高元数行为或替代生成端实现。
通用分组定律与有限原生观测各自保持这些不同的适用范围。

## 追加提交与交接观测 {#append-commitment-and-handoff-observations}

[追加交接适配器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)负责检查显式的 `synarc-causal-constructor-native-v4` 和 `synarc-causal-constructor-native-v5` 观测格式。
它验证目录索引在表达式移交前已提交，待处理事务保留其身份与常规调度游标，并且被拒绝的步骤保留所有已记录的快照字段。
输出的属主与输出值必须与索引器先前观测到的同一次到达（arrival）相匹配。
快照相等性使用精确数据比较，而非摘要相等性或生成端提供的成功标志。

[通用交接定律](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)陈述了投影交接函数的条件。
旧格式记录了一个 `append_ready` 标志，但没有导出推导该标志所需的游标。
新格式同时导出了原始唤醒游标和待处理的目录属主。
其[唤醒模型](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)根据待处理索引、已提交目录长度以及已完成的构造子遍历来推导就绪状态。
回放会检查提交时的游标重置、每次付费访问与构造子更新，以及交接前完整的有序访问序列。
归纳法证明，一个已完成的序列会按顺序精确访问各构造子索引，既不跳过也不重复访问。

待处理属主必须与同一个已索引到达及输出属主一致。
在索引期间，构造子的显示条目（displayed posting）可能会发生变化，因为它是对不断增长的条目库（posting bank）的查找结果。
回放会独立于保留的构造子字段，对照已记录的条目库单独检查该查找过程。

两种格式均描述有限的冻结观测。回放会保留源码、二进制文件、导出件与回执标识，并检查独立的变异对照测试。
它既不生成原生 Verum 证书，也不证明 Rust 的任意执行过程。
隐藏的运行时状态、内存分配行为、表达式语义与通用实现对应关系需要额外证据。
这一有界导出件的成功并不意味着同一生成端的其他测试也通过。变更后的生成端实现仍是独立的验证目标。

对于构造子实际的 `merge` 方法，[基于源码的合并证明](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)超越了上述观测层面的检查。
它从保留的原生源码中编译未修改的方法与类型声明。
Rustdoc 元数据会与在原生 MIR 配置下编译的穷尽字段与变体见证进行核对：rustdoc 隐式的 `cfg(doc)` 不得改变所承认的布局。
当这些见证存在时，所选方法的 MIR 必须保持完全一致。Lean 会针对任意输入与保留字段检查全记录相等性。
同一唤醒模型接受任意保留帧，因此当启用条件成立时，该证明将实现中的重置操作与模型联系起来。
没有任何前提假设未触及的字段会被保留。

出生票据（birth-ticket）配置规范还会提取实际共享的 `idle` 获取器。
其返回值是显式的休眠标志；仅凭阶段名称不足以确立资格。
该证明将该获取器与重置操作组合起来，并完整保留构建票据（building-ticket）、准入票据（admitted-ticket）、活动票据（active-ticket）、堆与元组帧。
这是一个单次访问原语级的结果。外围 Rust 唤醒循环的完成性仍是一项独立的对应关系义务。

带有所有权的字段保持为任意值，而非空容器替代品。
前端会拒绝针对未解释字段的操作，并保留在检查算术 panic 之前发生的写入。
编译后的语义变异必须产生反例。
该原语级证明假定存在有效的独占引用，并信任经过审查的源码选择、Rust 编译器和 MIR 翻译器，包括其原生元数据检查。
该实验性提取适配器属于外部验证工具，并非 Verum 的证明内核或原生 Verum 证书。
它尚未证明外围的堆索引、引用计数、唤醒循环、调度器或机器码。
原生内存分配检查属于独立的有限对照测试，不能确立上述全称主张。

## 外部导出中的共享值 {#shared-values-in-foreign-exports}

[已获取观测器编解码器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)接受历史值树以及显式的 `synarc.value-dag.v1` 图格式。
一个 `ValueDag` 具有根节点 0 和一个非空节点表。
对偶（pair）子节点引用局部整数节点索引；其他节点则使用既有的严格叶子编解码器。
每个节点都必须可达。环路、外部索引、布尔索引、嵌套图节点以及非预期字段均会被拒绝。
当图无环时，前向与后向引用均有效。

提取过程采用迭代遍历，并为每个节点发出一个共享 Lean 绑定，从而避免展开为指数级更大的树。
节点索引与分配共享并不是语义恒等性：共享一个叶子与分配两个相等的叶子可以表示同一个值。
值相等性是在 Lean 模型中检查的，而不是从 JSON 相等性推断出来的。
紧凑提取并不界定后续规范化或相等性证明的开销。
特别是，一个深层共享图可能通过结构验证，而其发出的 Lean 定义却超出递归或内存预算。
此类回放属于不确定结果：结构验收、按字节一致的重新导出以及规模更小的成功相等性证明，均不能替代未完成的语义检查。

周期性现任边界检查器（periodic incumbent boundary checker）在检查边界与所有权投影的同时，会验证每个切面的值编码。
它并不回放虚拟机的值转换。因此，成功的结构检查既不提供这些转换的证明，也不证明完整原生实现的正确性。

## 精确计数库续延 {#exact-count-bank-continuation}

Lean 模块 [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean) 证明了追加已接受的行与将其带标签计数库相加的结果一致。
它将这些计数库与既有的分类评分器连接起来，因此对合并后的计数评分与对拼接后的行评分结果一致。
完整的单元普查（cell census）可以改变顺序；但标签、重数以及声明的字母表必须保持精确。
不同单元的支持集通过集合并集进行组合，而不是将基数相加。

最终比率不足以支撑续延计算：两个具有相同分数的前缀在遇到相同的下一次观测后，可能会得到不同的分数。
该模型包含针对丢失单元标识、重复证据以及独立重置预测器的反例。
其成功步骤对应定理接受任何证明了查找-更新（lookup-update）定律的存储表示。

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean) 为物理观测区间的摘要新增了经检查的连接（join）操作。
两个摘要必须具有相同的属主，以标识不可变的输入账本以及兼容的划分/分类器修订版。
每个区间必须互不相交，包括任一输入内部已存在的区间。
包含同一非空前缀的两个分支会被拒绝；位于不同物理位置的相等值仍会各自贡献计数。
经检查的拆分操作会拒绝超出原始区间的切分点，而连接有效的前缀/增量库会恢复未拆分的计数库。

当输入摘要对应于该账本和分类器时，已接受的连接定理会保留精确的计数和物理观测重数。
连接操作保留所提供的区间顺序；计数表等价性并不授权对物理事件重新排序，也不授权将回放视为原始执行。
外部适配器必须确立实际属主标识、输入对应关系、有限计数器溢出处理、内存分配与拒绝优先级，以及证据生命周期。
待处理的执行状态仍是独立义务。这些属于 Lean 回放定律，而非额外的 Verum 源码证明策略或运行时缓存。

关于保留完整结果直方图的划分上的精确最大值，请参阅[固定计数 KT 最大值](../architecture/verification-pipeline.md#fixed-count-kt-maximum)。
其通用的原生证书和独立的 Lean 项回放，与有限冻结导出检查以及针对外部实现的证明各不相同。

## 在线精确分数更新 {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean) 直接从既有的有限分类评分器证明增量更新。
对于大小为 `K` 的固定字母表、旧上下文总数 `N` 和旧选定符号计数 `n`，KT 乘数为 `(2n + 1) / (2N + K)`。
经验父似然乘数为 `((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`，其中 `0^0 = 1`。
因此，首次观测的父似然乘数为 1，KT 乘数为 `1 / K`。

同一乘数可以因式分解为 `(n + 1) / (N + 1)` 乘以 `((n + 1) / n)^n` 再乘以 `(N / (N + 1))^N`。
其精确相等性与各阶段的正定性均已获证明。
零指数会在构造底数前跳过对应阶段：否则 `n = 0` 会产生零分母，而 `N = 0` 会产生正比率游标必须拒绝的零分子。
该因式分解指定的是数值，而非算术工作量或存储上界。

两种分数均在分子中保留子节点的 KT 项。压缩分数乘以所选子节点的 KT 因子再除以其父节点的 KT 因子；而预测分数则改为除以父似然因子。
选定计数在递增之前读取。全库定理保留其余所有单元，且新分配的空节点在首次观测前贡献值为 1。
多行定律通过既有的已准入更新传输该对应关系，并保留正分母。
在共享续延语义下，拒绝状态具有粘性（sticky）：丢弃被拒绝的行无法产生成功分数。

这些精确有理数定律允许原生实现避免仅仅为了重新计算分数而复制整个计数库。
它们既不消除保留计数、不确立内存上界，也不认证原生迁移。
适配器必须保留冻结的字母表、子到父关联、旧计数、样本重数以及准入行为。
机器整数溢出、任意精度算术开销、挂起与内存分配仍是独立义务。有限比较器仍然是独立的验证预言机（oracle）。

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean) 证明了完整的因子重数可以归组为精确的有理数幂。
重新分组必须保留每一个原始因子及其重数。
当共享因子严格为正时，可以在商中消去公共指数；绝对概率则保持独立。
这些定律假设整个计算过程使用同一个固定模型。
相等的概率因子并不意味着观测位置可以互换：计数库更新必须保留其完整键。
原生枚举、整数限制、执行开销以及成功完成后的发布操作需要单独的对应关系检查。

## 程序转换与资源预算 {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` 检查部分程序语义之间的精确转换。
程序、输入与输出嵌入拥有各自独立的类型。组合运算保留语义缺失（semantic absence）和成功结果；
反射特定的成功值需要单射的输出嵌入。语义缺失与操作性挂起相互区分。

单调预算映射传输显式的代价上界。只有当两个契约使用相同的累计代价语义（包括所声明的转换、搜索、库获取与执行费用）时，标量预算映射才可组合。
收缩映射不能作为丢弃已支付工作的理由。

独立的已付工作模型携带二元组 `(A, B)`：已支付的获取工作量以及剩余执行预算。
开销分别为 `a`、`b` 且执行映射为 `f`、`g` 的连续步骤会生成 `(A + a + b, g(f(B)))`。
已付工作量永不减少，且在最终预算内的执行给出生命周期上界 `A + a + b + g(f(B))`。
这种可加性记账并不描述峰值内存；每个资源维度都需要各自的组合定律。

原生检查器与独立的 Lean 回放都会检查这些项。对应的源码为 `VerumExternalReplay/ResourceTransfer.lean`。
逐点损失传输要求在精确终止结果上具有兼容的损失。
这些损失的固定聚合在显式函数外延性基础下得到保留。
这些契约并不确立运行时开销测量、最优搜索、概率近似或统计有效性。
损坏对照测试会拒绝擦除开销、丢弃已付工作以及用成功替代缺失的情况。

## 共享分配所有权 {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` 是共享分配记账的外部 Lean 模型。
一个槽位表示一次分配；别名会改变其引用计数，而不会重复计算其字节费用。最终释放会移除该费用。
替换存储与旧分配共存直至释放，因此回滚会保留已记录的峰值。
投毒（poison）会阻止新的准入，同时保留既有的别名与释放权限。
当账户与容量条件满足时，恢复执行会保留所提供的计算标识。

`VerumExternalReplay/ResourceWake.lean` 对在恢复工作前消耗符合条件的等待（wait）进行建模。
随后的容量变化不能重新激活已被消耗的门控（gate）。
仍然阻塞的分配等待以及未改变的仅证据边界保持阻塞状态。
就绪状态既不预留容量，也不保证推进：另一个属主或恢复后的续延可能会消耗该容量，从而需要一次新的拒绝。

`VerumExternalReplay/AdmissionRound.lean` 将排队中的访问与活动槽位分离开来。
其精确的数学欠款可以比机器字长多 1，而不会使存储的计数器回绕。
这些证明确立了访问记账与经检查的诊断总和；FIFO 属主覆盖仍是调用方独立的义务。

`VerumExternalReplay/PaidPrefix.lean` 跟踪只追加成员冻结前缀中的下一个精确标识。
完成意味着对每一个捕获的标识都进行了一次正付费访问。
未付费、重复以及乱序的访问无法解除未访问标识的义务。
原生调用方必须保留这些标识并提供实际的付费派发；该证明并不蕴含语义推进，也不蕴含调度器最终会派发每个成员。

该模型显式保留了可表示字节的最大值。原生导出适配器 `verification/external/lean/check_resource_ledger_export.py` 将冻结的账户快照与已证明的预留、授予、别名和释放操作进行比较。
它检查配额、持有字节数、峰值、类别费用及预留计数，并保留精确的无符号 64 位最大值。
回归门控会在隔离环境中重新编译该模型、审计定理公理，并要求从语义上拒绝被篡改的观测。
检查器耗尽不算作被拒绝的虚假声明。

这些是模型定律与有限对应检查，并非可移植的原生 Verum 证书或对整个外部实现的证明。
诊断拒绝计数器、分配器元数据、嵌套载荷存储、进程总内存与调度器活性均不在该记账投影范围之内。
拆箱（unboxing）描述的是其就绪谓词返回后的载荷；它并不假设回调具有纯洁性。
新的运行时变更需要新的源码绑定导出件，之后才能主张对应关系。

## 从有限二元划分界定信息量 {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` 使用精确有理概率对固定二元 Krichevsky–Trofimov 预测进行建模。
对于观测的任意有限划分，它证明了条件似然除以父似然至多等于二项式系数 `C(n, k)`，其中 `n` 为总观测数，`k` 为正结果数。
将结果分离到纯单元中即可达到该上界。该模型还证明了预测递推关系以及父概率的正定性。

仅凭正结果数并不能界定信息增益。4 次正观测与 4 次负观测若拆分为纯单元，其似然比为 70；而将相同计数混合到两个均衡单元中，似然比仅为 18/35。
命名开销仍属于比较的一部分：将 20 的代价因子乘以 8 个名称会使其超过 70。
精确反例与语义拒绝对照测试在不使用浮点对数的情况下检查了这些区分。

这些是由 Lean 检查的有限数学模型证明。
它们既不证明任意时刻统计保证、与原生评分器的对应关系，也不证明能从实际计数尚未导出的运行时追踪中成功获取信息。
原生执行与可移植 Verum 证明项各自具有独立的证据要求。

## 不使用字面量构造数值 {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` 检查部分迭代（partial iteration）：
零次迭代保留初始结果，再迭代一次则应用部分后继操作，而未定义结果保持未定义。
归纳法证明，从零开始接续后继操作能够表达每一个数学自然数。原生检查器与独立的 Lean 回放都会检查这一结构核心。

`VerumExternalReplay/NumeralPrograms.lean` 将该结果与既有的内蕴类型化寄存器程序及其组合定理连接起来。
该闭合程序没有输入，且其字面量类型为空。独立的有界解释仅在结果适合所声明的范围时返回数值；
最大值处的后继是未定义的。对于无符号 64 位范围而言，这意味着溢出会直接拒绝，而非回绕为零或生成无界值。
类型化程序关联与有界算术属于 Lean 定理，既不是额外的原生原语，也不证明运行时枚举器能在有限时间或内存内发出每一个此类程序。
`VerumExternalReplay/CheckedNumerals.lean` 将观测器虚拟机模型中的经检查后继操作连接到该有界解释，包括溢出分类、元数错误及类型错误。
扩展的运行时导出解码器显式接纳该指令；旧版解码器保留其原有指令词汇表。

`verification/external/lean/check_numeral_export.py` 对照虚拟机模型检查冻结的原生数值程序、嵌套调用及边界执行报告。
比较内容涵盖每个保留寄存器、派发与调用计数器、完成或拒绝状态，以及精确的停机位置和原因。
它还检查导出的原始程序树与解码后的程序树是否一致。
冻结示例涵盖了闭合数值、最大可表示后继、溢出、错误元数与错误参数类型；
篡改后的报告必须无法通过内核检查。这些属于有限对应检查。
可移植字节解码、绑定与语法单元记账、内存分配行为以及运行时枚举的完备性需要独立证据。

## 物理历史与调度 {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` 检查一类状态机的通用定律：物理观测会更新其状态，而服务事件则保持状态不变。
擦除服务事件会保留完整的最终状态。因此，从同一状态出发、具有相同有序物理观测的两段历史会产生相同的结果。
观测载荷可以保留源标识与物理事件标识符；顺序和载荷标识均不会被丢弃。

这些项在独立宇宙层级上对任意状态、观测与服务类型进行全称量化。
原生检查器与独立的 Lean 回放都会验证这些归纳证明。
对照测试会拒绝在服务期间修改状态、擦除观测以及交换观测顺序的行为。
对应的源码为 `VerumExternalReplay/PhysicalTransducers.lean`。
服务口吃（service stuttering）是该数学模型的一部分：
将该定理应用于某个运行时需要为其实际转换提供独立证据，包括容量、溢出及拒绝行为。
它既不认证校准算法，也不提供统计保证。

## 属主物理时间与重启 {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` 对具有就绪（ready）、飞行中（in-flight）及待决终态（pending-terminal）阶段的派发时钟进行建模。
回执必须匹配时钟的起点（origin）、回合（episode）以及动作前年龄。
一次已观测步骤或拒绝会使年龄推进一次；终态操作会重置年龄，同时保留旧回合直至终态闭合。
未知的投递结果使所有权保持待决状态。
发布一条日志条目并不会使其未提交的时间回执变为可丢弃状态，而未跟踪的派发在待决期间仍会阻止重启。
被拒绝的重启会保留时钟以及调用方的回合局部状态。经检查的回合耗尽永不回绕为零。

`verification/external/lean/check_physical_clock_export.py` 将冻结的原生交接对照这些操作进行检查。
它核查状态连续性、保留的回执、消耗状态、新的重启起点以及投影后的重启状态。
保留的语料库包含常规执行，以及明确标注的、恰好处于无符号 64 位极限处的注入算术边界。
证明回归会审计公理，并要求在语义上拒绝被篡改的观测。

Lean 导出器提供有限原生对应证据。互补的源码绑定 Rust 检查通过 [Kani](https://model-checking.github.io/kani/usage.html) 执行生产环境时钟方法，采用符号全宽整数与实际标准库 `Arc` 标识。
它们在其测试框架（harness）所接纳的输入范围内检查原语所有权、被拒绝重启的保留性、新起点、保留的被拒绝回执以及终态溢出。
必需的可达性用例会演练算术边界和拒绝分支；故意破坏的守卫、起点检查与溢出行为必须产生反例。

可执行的[原生时钟回归测试](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)还会检查：成功消耗是否在 `Applied` 中保留精确边、终态证据是否无法生成节拍（tick）后继，以及已准入的重启是否使旧起点保留的点失效。
其生产源码字节与追踪语料库所使用的同一原生构建回执相匹配。

`verification/external/kani/rust_replay.py` 保留精确的源码字节、显式源码选择、测试框架、工具链标识以及原始验证结果。
它会拒绝缺失的义务、不可达的契约断言以及未满足的必需覆盖条件。
该外部符号验证结果独立于 Verum 或 Lean 内核证书。
源码选择与测试框架假设仍是契约中需要审查的部分；源码哈希并不证明规范本身充分。

这些原语检查采用顺序 Rust 语义，并信任编译器、标准库/分配器模型及求解器。
它们不验证并发交错、完整的有机体（organism）调用方组合或捕获真实性。
私有回执 API 的仿射规范由 Rust 类型检查器强制实施。
声明一次新运行并不认证外部世界已重置，且这些定律既不确立有限周期，也不确立该外部世界的有限因子表示。

## 跨物理转换的观测器周期 {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean) 将观测器所有权模型与物理时钟模型连接起来。
有限相位因子必须在每次已准入的更新上于其不变式内推进，并决定每次查询的读取结果。
回显外部查询年龄不满足这一自治性契约。该因子不必具有最小周期，也不必接受所有可能的输入。

配对步骤将两份回执绑定到一个保留的派发标识、实际输入、精确的观测器切面以及已提交的物理转换上。
一次节拍操作保留相对于锚点保留状态与年龄的相对相位偏移。物理年龄无需在模周期意义下等于观测器相位。
终态步骤仍会提交观测器更新，随后使年龄锚点失效。
已准入的新运行会更改时钟起点并使该锚点失效，同时保留观测器状态；被拒绝的重启则同时保留两者。
重新锚定使用保留状态的实际相位，不能凭空构造相位零。

这些都是通用条件模型定律，针对伪造后继、外部派发、陈旧分配及虚构重置配备了语义拒绝对照测试。
原生适配器必须确立私有派发标识同时认证两份回执及其输入，并且实际观测器求值实现了该相位因子。
仅靠冻结示例无法解除这些义务。这些定律既不确立物理世界周期，也不确立自动发现合适因子的能力。

`verification/external/lean/check_source_cycle_export.py` 将原生虚拟机准备与提交回执同捕获的派发、已消耗物理回执以及已应用的时钟转换连接起来。
它检查完整的载体（carrier）值与执行报告、精确分配标识、公开检查、待决半部以及重启保留性。
错误的动作不能仅仅因为自治更新产生了相同的后继值就成为有效配对。

对于受支持的原语及词法调用程序，该适配器会独立检查整个及早输入足迹，并在被排除的外部输入发生变化时证明执行一致性。
一条未使用的外部读取仍会阻止生成该证书。仅凭导出的自治标志本身不构成证明。
该论证采用固定原语语义与独立有效的绑定；外部副作用、捕获真实性与完整的调用方覆盖仍是实现义务。

延迟成员关系回放从已记录的提交链推导出流逝的更新次数，并检查其有界摘要与最终载体索引。
它不从摘要反向推断历史。原生工作回执必须守恒其授予量；执行报告采用显式验证预算，而不声称重构原生资源扣减。
省略的前缀与合成对照测试仍是显式的证据范围。

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean) 证明了延迟成员关系结果如何遵循具有初始路径和重复环路的闭合确定性转换图。
对于大小为 `N`、最终状态回到索引 `c` 的载体，它用 `min(k, N)` 和 `k mod (N - c)` 表示任意次数 `k` 的更新。
传输定律在应用环路取模之前保留初始路径，适用于每一个载体索引，并证明了精确的增量组合。
带守卫的算术限制了存储值，避免将两个全宽余数相加。

该摘要表示的是一个转换函数，而非唯一的历史或提交计数：完整的循环圈数可以对应相同的摘要。
实际的所有权与修订版检查仍必须强制每次已提交更新仅递增一次。
该证明为传输延迟分析提供了一条算术契约；它并不确立原生调度推进、实现对应关系或物理世界周期。

[编译器支持的算术回放](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)将冻结的原生传输实现连接到该模型。
它将实际选定的 Rust 源码编译为 MIR，翻译其受支持的无符号运算与控制流，并用 Lean 检查所得的算术性质。
该证明覆盖满足套索（lasso）不变式的所有 64 位状态以及任意逻辑流逝计数。
溢出守卫、除零检查以及原始成员关系失败均保持显式。原生边界检查与单独编译的语义变异补充了该全称证明。

该适配器支持受限的无环标量子集，并拒绝不受支持的指令。
Rust 编译器、经过审查的源码选择以及 MIR 翻译器仍属于可信前端组件；Lean 内核检查翻译后的证明。
该补充结果目前尚无原生 Verum 证书。它不认证 Rust 机器码、通用外部程序或推进并消耗该摘要的调用方。
超时与工具故障仍属于不确定结果，不能满足语义拒绝对照要求。

## 规范构造划分 {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` 按最大 ID 及首次达到该最大值的位置，对每个非空有限子到达 ID 元组进行划分。
锚点之前的位置严格小于该最大值；锚点之后的位置可以等于该最大值。
构造性选择器对任意元数（包括重复最大值的情况）证明了完备覆盖性与互不相交性。

精确的准入谓词（例如树大小上界）对已准入元组保留这种唯一划分。
这使得有限笛卡尔区域能够增量调度，而无需先构造完整的大小层。
这些定律涉及不可变 ID 与数学划分；它们并不确立原生溢出处理、调度器公平性、资源上界或生成程序的正确性。
空元组需要单独的零元构造子情形。

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean) 为有序备选块（alternative block）与笛卡尔指令字证明秩（rank）。
一个备选占用 `pool^arity × product(child cardinalities)` 个名称。
原语与已捕获调用备选的子权重为 1；空的子族使其整个备选块为空。
仅选择扁平子集时，会保留原始目录完整的加权基数（weighted radices）。

这些定律确立了覆盖性、单射性与秩上界、算术递推步骤 `rank′ = rank × radix + digit`，以及包含输出选择在内的互不相交累积长度块。
无需枚举前置地址。子计数必须精确：饱和下界无法确定序数。
将这些定律应用于运行时，还要求具有与其原生枚举和编码相同的不可变目录、因子所有权与顺序。

## 支持可恢复工作的 FIFO 服务 {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` 使用持有队头微步（held-head microstep）扩展了共享 FIFO 服务模型。
当选定属主仍停留在队头时，新到达项会追加到队尾；一个已完成的时间片（quantum）会移除该属主，或将其重新入队到已准入到达项之后。
工作或存储拒绝会保留队列状态，且不计入已完成服务。

有限队列中已存在的属主会在每个初始前驱各占一个时间片外加自身一个时间片内获得已完成服务，前提是每个介入的时间片都具有有限完成见证。
应用该前提需要保留存储、最终可用的工作与存储授予、有限冻结输入以及可终止的原语回调。
任意的暂停前缀不提供服务保证。该上界统计的是已完成的时间片；
它既不提供固定延迟、保证候选接纳、固定内存中的无限保留，也不构成 Rust 精化证明。

`VerumExternalReplay/WorkDrain.lean` 使用回调既有的工作授予，证明外层服务访问的记账规则。
正授予原封不动地传入回调；其剩余工作量不得增加。若回调未消耗任何工作，则交接消耗 1 个单位；
否则不收取额外费用。精确的访问代价为 `max(1, native work spent)`，并得到严格更小的非负余数。
该外层收费不会对回调内部未付费的阶段变更重复计费。

对于任意已准入的有限序列，访问代价加上最终余数等于原始授予量。
它们的总和以及访问次数均以该授予量为上界；相邻轮次保留该等式。零授予不允许任何访问。
管理开销可能随授予划分方式而变化。这些算术定律并不确立回调终止性、所有权保留或原生实现对应关系。

## 计算前预留证据 {#reserving-evidence-before-computation}

延迟计算必须保留决定其证据预算的声明。`verification/certificates/check_predeclared_evidence.py` 检查递增且单射的预留索引、完成时预留保持不变以及拒绝时不退还索引的模型定律。
该声明是一个不可变值：它可以包含源、起点、校准终点、签名、族地址与准则。
以不同顺序完成计算不会为其分配新的预留索引。

有序缓冲区保留其预留与精确行序列。追加批次通过拼接进行组合；
暂停使前缀保持不变，而转移则保留该前缀。独立的验证缓冲区在给定的选择边界处以空状态启动。
这些结构定律拥有可移植证明项，由原生检查器与独立的 Lean 回放共同检查。

`VerumExternalReplay/PredeclaredEvidence.lean` 还证明了精确的准入与风险记账定律。
其源码绑定转换会拒绝外部源、非递增行序数以及耗尽的容量。
校准阶段记录最后消耗的行，因此试验行必须具有严格更大的序数。
选择阶段记录下一个物理序数：验证阶段接纳该序数及之后的序数，同时保留相同的源、顺序与容量检查。
有理数分配 `1 / ((j + 1) * (j + 2))` 的总有限前缀质量至多为 1，包括含有跳过预留的前缀。
这些算术与准入扩展是 Lean 证明；它们不是原生项检查器中的额外算术原语。

`verification/external/lean/check_predeclared_export.py` 对照这些定律检查冻结的声明与选择快照。
它比较声明标识、原生付费序数、保留的源与起点、有序样本前缀、容量、缓存输入与独立推导输入，以及验证准入状态。
对于被拒绝的预选行，它会检查常规的源、顺序与容量守卫是否会接纳它，而选择前沿（selection frontier）是否会拒绝它并保留缓冲区。
第一条新行必须在强制执行前沿的前提下通过相同的守卫。缺失的签名保持缺失；匹配的空字段（null）不能确立签名。
报告会列出未验证的义务，包括拒绝诊断文本、跨纪元（cross-epoch）替换源、准则语义以及精确文法基数。

将该模型应用于程序需要针对实际冻结声明、行出处、资源拒绝与选择边界的导出见证。
仅靠模型本身并不确立运行时资源的单次消耗、统计独立性，或验证确实在物理选择之后才开始。

## 不受信任的输入与限制 {#untrusted-inputs-and-limits}

对于不受信任的制品，请使用进程适配器。它在解析项之前会启动一个全新的子进程，清除继承的环境变量，并在完成、出错或超时时回收子进程。
父进程会验证工作进程的逻辑配置规范、检查器标识、资源策略以及结果一致性。
证明元数据无法选择或扩大验证器的预算。

默认准入策略允许 1 MiB 输入、65,536 个项与宇宙节点以及 128 的逻辑结构深度。
迭代式 JSON 信封检查会在解码前限制物理嵌套深度；逻辑边界则单独检查。
`verum_source_proof` 在 `SourceReport::decode_bounded` 与 `SourceReport::decode_for` 中结合 `AdmissionLimits` 结构边界应用同样的 `O(1)` 栈空间迭代 JSON 信封检查（`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`），因此超过 128 层 JSON 容器的有效序列化证明报告和持久化 Studio 回执都能在普通栈上干净解码，不会触及解析器固定的 128 容器上限。
默认工作进程策略允许 5 秒挂钟时间、3 秒 CPU 时间、16 MiB 栈空间、64 KiB 输出以及 512 MiB 内存终止阈值。
这些是验证器的默认值，而非对数学定理大小的限制。

调用方可以显式选择策略。以上述恒等函数示例为例：

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI 还接受 `--max-bytes`、`--max-depth`、`--cpu-seconds`、`--memory-bytes`、`--stack-bytes` 和 `--output-bytes`。
嵌入式集成使用 `process::replay_with_limits` 并传入 `limits::ReplayLimits` 值。
直接受信任回放使用 `admission::replay_with_limits` 并传入 `limits::AdmissionLimits`。
显式策略不会被静默截断为默认值。继承的操作系统限制可能会施加更严格的上限，工作进程会对此予以记录。
不受支持的进程限制配置不会回退到无界回放。

报告区分 `accepted`、`rejected`、`unsupported`、`resource_exhausted` 和 `inconclusive`。
结构性或已知进程预算耗尽记为 `resource_exhausted`；
工作进程不可用、崩溃或返回无效响应记为 `inconclusive`。
退出码分别为：0 表示接受，1 表示拒绝，2 表示不受支持的请求或用法错误，3 表示资源耗尽，4 表示不确定结果。
耗尽或不确定结果均不代表定理为假。增大预算会授权执行更多检查工作；它不会凭空提供缺失的证明证据。

支持地址空间限制的 Unix 系统会强制执行所选上界。
macOS 使用采样常驻内存监控：两次采样之间可能会超过阈值，且不构成瞬时分配保证。
需要硬性总内存边界的部署必须在操作系统或容器层面额外约束工作进程服务。

原生回放首先通过显式替换检查判断，然后通过基于求值的规范化进行检查。
两种算法都在显式工作栈上跟踪仍需确立的类型前提。
如果推导耗尽其前提预算，报告会携带 `resource_exhausted` 并附带诊断码 `derivation_limit`。
当弱首范式归约（weak-head reduction）步数耗尽时，替换检查器会单独报告 `normalization_limit`。
这两种结果均使判断处于未决状态。

独立的 Lean 回放运行其自身的类型规则并报告其自身的资源限制。
其递归深度预算与原生检查器的前提预算及归约预算统计的是不同的操作。
对于不受信任的输入，请使用隔离回放，以同时限制 CPU 时间和内存。

可移植证书对照测试要求原生检查与独立检查均给出完整的语义判定。
空测试集、不受支持的结果、耗尽的检查以及不一致的报告均会导致门控失败。
差分测试活动还要求非空工作量以及至少两个不同的已注册检查器。
算法之间达成一致属于回归证据，而非内核可靠性的证明。

可移植回放回执将全新的调用 UUID 绑定到精确的测试集、预期结果、基础公理体系、生成端源码以及检查器可执行文件哈希。
对于自动化工作流，请使用 `--run-id` 并传入调用方新生成的 UUID；重试时切勿复用该 UUID。
发布采用原子替换。中断的任务保持为 `running` 或 `failed`，每次运行的回执存放在报告旁边的 `.runs` 目录中。
使用方调用 `certificate_runner.require_replay_report`，并传入预期的运行 ID、请求清单以及进程退出码。
请求比较会在每个深度保留精确的 JSON 值：`true`、`1` 和 `1.0` 不能互相替代。
仅凭路径、旧回执或退出码本身无法确立所请求的回放已完成。

旧版 CLI 审计制品不具备此类输入/运行绑定。
`verum audit --bundle` 记录的是当前门控执行状态与可执行文件标识，并不会将这些文件作为证据加载。
其 `checks_passed` 字段描述的是已配置门控的执行情况；`l4_load_bearing` 为 false。
独立的证明准入仍需要精确的陈述、假设以及经检查的证书。

宇宙层级使用有界整数进行紧凑序列化，对更大的值则使用结构化后继。
整数位宽不会封顶宇宙层级体系。
两种原生算法与独立的 Lean 回放都会在这些层级上检查常规形成规则（包括声明类型的种类），没有任何溢出豁免。
Lean 后继定理证明了精确递增与严格增长。
实际的紧凑偏移实现在结构上是全函数（total）；
Lean 证明了精确指称、有界传输字面量的保留性，以及在声明的传输域条件下公共偏移量的消去性。
前缀提取与移除在结构上同样是全函数。
Lean 证明了移除可用前缀会精确减去该数量、保留有效传输字面量，并在重新加上该前缀时恢复原始指称。
可用性条件至关重要：超额移除不能由截断自然数减法（truncated natural-number subtraction）来辩护。
最大值展平与重组在 Lean 检查器中也是全函数。
它们的证明保留了完整的有限最大值（包括空输入和零移除），并在有效输入条件下保留有效传输语法。
这些定律并不确立整个层级规范化器或类型检查器的可靠性。

## 证据的适用范围 {#scope-of-the-evidence}

接受（acceptance）仅针对所提供的精确形式判断本身。
它并不认证某条自然语言定理已被正确翻译、某个运行时程序实现了某数学模型，或者外部引用与图边是有效前提。
源码详述与导入理论需要独立的契约和证据。

知识系统应将回放结果绑定到精确的源码制品、修订版以及检查器。
任何字节更改都需要重新回放。决不能信任声称验证成功的导入 JSON 来代替运行检查器。
依赖时效性与证明有效性是两个相互独立的性质：对一条精确陈述的证明并不为修改后的陈述提供依据。
