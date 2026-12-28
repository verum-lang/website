---
sidebar_position: 21
title: OWL 2 集成
description: "Verum 文档：OWL 2 集成。"
locale: "zh"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/zh/docs/verification/owl2"
---

# OWL 2 —— 直接语义与函数式语法 {#owl-2-direct-semantics-functional-style-syntax}

> Verum 将 OWL 2 直接语义（Direct Semantics）作为一等框架公理包内置提供。
> Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude 所暴露的 OWL 2 DL 接口
> 在 Verum 中是标准库的一等公民——W3C OWL 2 函数式语法推荐标准中的每一个算子，
> 都作为一个具名的 `@framework(owl2_fs, "Shkotin 2019. ...")` 公理存在，
> 可通过 `verum audit --framework-axioms` 在 `owl2_fs` 框架分组下枚举。

本页是对 OWL 2 技术栈的完整介绍。它将[框架公理系统](framework-axioms.md)
（提供可信边界约束）与 [MSFS 坐标投影](msfs-coord.md)
（将 OWL 2 定位在 Diakrisis 格中的 `ν=1, τ=intensional` 位置）结合在一起。

---

## 快速开始 {#quick-start}

在可执行的 Verum 代码中建立显式的 TBox 包含关系公理列表，并检查直接类层次成员关系：

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. 为何在 Verum 中引入 OWL 2？ {#1-why-owl-2-in-verum}

OWL 2 是本体工程的 W3C 标准——它是 SNOMED-CT（医学）、Gene Ontology（生物学）、
DBpedia（百科知识）、SUMO / Cyc（通用常识推理）、DOLCE / BFO（存在论哲学）
以及 FIBO（金融监管）的形式化支柱。几乎所有主流知识图谱要么原生采用 OWL 2，要么提供 OWL 2 导出。

在没有 Verum 的情况下将 OWL 2 语料库导入带类型验证器，往往迫使人在
*手工编写的翻译*（有损）与*与类型核心毫无形式化关联的黑盒 DL 推理机*（不可验证）之间做二选一。
Verum 的技术栈同时填补了这两处缺口：

- **忠实翻译** —— 依据 [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol)
  表 1–10 的逐行直接编码，每一条 W3C OWL 2 DS 推导都是 Verum 推导。
- **可信边界** —— 任何语料库的 OWL 2 依赖足迹都可以通过
  `verum audit --framework-axioms` 在 `owl2_fs` 下枚举，
  与任何其他 Verum 框架完全一致。
- **MSFS 坐标** —— OWL 2 定理落在 Diakrisis 格中的 `(owl2_fs, ν=1, τ=intensional)`；
  跨框架组合（例如医学 SNOMED-CT 包含关系证明调用 Lurie HTT ∞-范畴基础设施）
  只需一次 `core.theory_interop.translate` 调用即可完成。

两条互补的对应性声明同时成立：

| 声明 | 方向 | 建立方式 |
|------|------|----------|
| **忠实翻译（Faithful translation）** | 每条 OWL 2 DS 推导 ⇒ Verum 推导 | Shkotin 逐字编码（请注意，`core/theory_interop/bridges/mod.vr` 中的 `bridge_round_trip_property` 是一条假定的 `public axiom`，而非已证明的定理） |
| **Morita 等价性（Morita-equivalence）** | OWL 2 DS ↔ Verum 编码的 OWL 2 *双向* | 统一 Morita 桥接对 `(owl2_to_htt, htt_to_owl2)` |

忠实翻译满足绝大多数使用方的需求——在 Verum 中证明的每一条 OWL 2 事实都是 OWL 2 中的事实。
Morita 等价性则通过 `core.theory_interop.bridges` 中的统一 Morita 桥接对基础设施，
将这一声明提升为*“Verum 的 OWL 2 **在范畴等价意义下就是** OWL 2”*：
前向桥接（`owl2_to_htt.vr`）与逆向桥接（`htt_to_owl2.vr`）配对，
每个方向包含 31 个标记，注册为 `MORITA_PAIR_OWL2_HTT`，并通过每对 Morita 桥接共享的
单个通用 `bridge_round_trip_property` 公理进行审计。

---

## 2. 适用范围 —— 直接语义，而非基于 RDF 的语义 {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C 发布了两种 OWL 2 语义：

- **OWL 2 直接语义（DS，Direct Semantics）** —— 所有主流推理机
  （HermiT、Pellet、FaCT++、ELK、Konclude）使用的模型论语义。
  DS 是 SROIQ 描述逻辑的可判定片段，且针对不同 W3C 轮廓（profile）具有已知复杂度特征
  （EL：P，QL：NL，RL：P，完整 DL：2NEXPTIME）。
- **OWL 2 基于 RDF 的语义（RBS，RDF-Based Semantics）** —— 基于 RDF 三元组的图语义。
  不可判定；主要用于 SPARQL 互操作。

Verum **仅针对 DS**。原因有三：

- DS 提供可判定性，这与 Verum 期望每种策略具备可预测复杂度的验证阶梯相匹配。
- RBS 三元组若不引入会与 `core.collections.Map<Text, Set<Text>>` 重复的图建模层，
  就无法干净地映射到 Verum 的带类型精化结构上。
- Verum 所导入的形式化桥梁 Shkotin 2019 仅对 DS 进行了形式化；RBS 没有同等的内核内形式化工作。

需要 RBS（例如用于 SPARQL 互操作）的使用方可以在 DS 之上单独分层构建
`core.math.frameworks.owl2_rbs` 包；此处的编码并不妨碍这一点，
它只是将两种语义隔离在不同的模块入口之后。

---

## 3. 三层架构 {#3-three-layer-architecture}

OWL 2 集成拆解为三个清晰的层级，每一层都映射到 Verum 现有的架构槽位。
OWL 2 是**被提升到现有接口中**，而非引入全新的基础设施。

| 层级 | 模块 | 职责 |
|------|------|------|
| **L1 —— 语义框架** | `core.math.frameworks.owl2_fs` | 65 条受信任的 `@framework(owl2_fs, ...)` 公理（64 个覆盖 Shkotin 表 1–10 的 W3C OWL 2 FS 算子加上 `count_o_spec`），以及 `count_o` 数量量词原语 |
| **L2 —— 词汇属性** | 七个带类型的 `Owl2*Attr` 属性 | 在源码层保留 OWL 2 词汇，以便与外部推理机实现逐字节一致的往返 |
| **L3 —— 验证义务** | `theorem` 声明 + `@verify(...)` 阶梯 | 按规范路由表分派包含关系、分类、一致性检查 |

### 3.1 第 1 层 —— 语义框架包 {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` 将 W3C OWL 2 FS 推荐标准中的每一个算子都作为具名公理提供：

| 子模块 | Shkotin §X.Y / 表 | 算子 |
|--------|-------------------|------|
| `types` | §Notation | Individual（种类 `o`），Literal（种类 `d`），`count_o_spec` 公理（1） |
| `count` | §21.5 | `count_o` 函数 + `E_OWL2_UNBOUNDED_COUNT` 诊断 |
| `object_property` | §2.2.1 表 1 | `ObjectInverseOf`（1） |
| `data_range` | §2.2.2 表 3 | `DataIntersectionOf`、`DataUnionOf`、`DataComplementOf`、`DataOneOf`、`DatatypeRestriction`（5） |
| `class_expr` | §2.2.3 表 4 | `ObjectIntersectionOf`、`ObjectUnionOf`、`ObjectComplementOf`、`ObjectOneOf`；8 个对象属性约束；9 个数据属性约束；4 个否定值域约束（25） |
| `class_axiom` | §2.3.1 表 5 | `SubClassOf`、`EquivalentClasses`、`DisjointClasses`、`DisjointUnion`（4） |
| `object_property_axiom` | §2.3.2 表 6 | 层次结构 + 链（3）+ 等价性/不相交性（2）+ 定义域/值域（2）+ 7 个特征标志 = 14 |
| `data_property_axiom` | §2.3.3 表 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional（6） |
| `datatype_definition` | §2.3.4 表 8 | `DatatypeDefinition`（1） |
| `key` | §2.3.5 表 9 | 带 NAMED 约束的 `HasKey`（1） |
| `assertion` | §2.3.6 表 10 | Same / Different + 4 个 ABox + 2 个否定 ABox（7） |

每条公理都是一个**可信边界标记**：

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

公理体是一种引用纪律：`verum audit --framework-axioms`
会枚举任何语料库的 `owl2_fs` 足迹，并附上每条公理的 Shkotin 表引文
（传递 `--format json` 可输出供按框架名称过滤的结构化 JSON 报告）。
审计日志会精确记录语料库依赖了哪些 OWL 2 算子——没有任何隐藏依赖。

### 3.2 第 2 层 —— 类型化属性家族（`Owl2*Attr`） {#3-2-layer-2-typed-attribute-family-owl2attr}

七个带类型的属性在源码层保留 OWL 2 词汇，使 `verum export --to owl2-fs`
能够干净地往返于 Protégé / HermiT / Pellet：

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| 属性 | 用途 | 拒绝条件 |
|------|------|----------|
| `@owl2_class` | 将类型标记为 OWL 2 Class（依据 W3C §5.6 采用 OWA —— 不允许传入 semantics 参数） | 拒绝任何参数 |
| `@owl2_subclass_of(C)` | 子类关系 | 参数个数错误 |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | 不相交性 | 空列表 |
| `@owl2_characteristic(F)` | 七个标志之一 | 未知标志（如 `Idempotent`） |
| `@owl2_property(domain, range, …)` | 对象/数据属性 | 缺少 domain 或 range；未知命名参数键 |
| `@owl2_equivalent_class(C)` | 等价关系 | 参数个数错误 |
| `@owl2_has_key(p, …)` | 键约束（NAMED） | 空列表 |

每个属性解析器都会**拒绝**拼写错误，而不是静默丢弃它们——
`@owl2_property(domian = Person, ...)`（`domain` 拼写错误）会从属性解析器返回 `Maybe.None`。
繁饰（elaboration）阶段会将 `None` 作为解析期诊断呈报出来。
这一点不可妥协：静默接受拼写错误会让有缺陷的本体通过编译。

### 3.3 第 3 层 —— 验证义务 {#3-3-layer-3-verification-obligations}

`@verify` 阶梯将 OWL 2 推理任务映射到对应的策略：

| OWL 2 任务 | 策略 | ν-序数 | 依据 |
|------------|------|--------|------|
| 本体一致性 | `@verify(formal)` | ω | 联合精化上的 SMT 可满足性 |
| 分类（EL/QL/RL） | `@verify(fast)` | 2 | 多项式时间轮廓；有界 SMT 超时 |
| 分类（完整 DL） | `@verify(thorough)` | ω·2 | 2NEXPTIME；组合求解分派 |
| 包含关系 `C ⊑ D` | `@verify(formal)` | ω | 闭合目标 SMT 义务 |
| 实例检查 `a : C` | `@verify(fast)` 运行时 / `@verify(formal)` 编译期 | 视情况而定 | 普通精化检查 |
| 带 NAMED 约束的 HasKey | `@verify(proof)` | ω + 1 | 依据 Shkotin §2.3.5 的 DL 推理机情形 |
| 本体对齐 | `@verify(reliable)` | ω·2 + 1 | 需要多后端达成一致 |
| 联邦一致性（Noesis） | `@verify(certified)` | ω·2 + 2 | 证书物化 + 导出 |

这固定了分派语义，使用户代码拥有明确稳定的目标。

---

## 4. 开放世界假设 —— 唯一的语义 {#4-open-world-assumption-the-only-semantics}

根据定义，OWL 2 直接语义是**开放世界（open-world）**的（W3C OWL 2 直接语义 §5.6）：
一个解释 `I` 是模型当且仅当它满足所有已陈述的公理；它*不*被要求对未陈述的事实强制施加完备性。

`owl2_fs` 框架是 **仅 OWA（OWA-only）** 的：

- `@owl2_class` **不**接受 `semantics` 参数。该属性仅承载标记本身；
  任何 `semantics = ...` 参数都会导致解析错误。
- `@owl2_property` 同样不携带任何语义标志。
- 审计 JSON（`verum audit --owl2-classify --format json`）
  **不会**输出按类标注的 `"semantics"` 字段。

### 4.1 封闭世界推理的归属位置 {#4-1-where-closed-world-reasoning-lives-instead}

在有限、具名域上的封闭世界推理是 Verum 的常规能力——
但它位于**精化类型 / 值**层级，而不是 OWL 2 属性层级：

- **带有限见证的精化类型。** 用户可以声明
  `type FinitePerson is List<Person> { is_canonical_universe(self) }`，
  并通过该类型的精化来路由 OWA 查询。封闭性是显式的、带见证的，并且可通过审计检查。
- **`count_o` + `assert_finite_domain`。** `core.math.frameworks.owl2_fs.count` 模块
  为每次基数查询携带一个显式的有限域见证（`List<Individual>`）。
  HOL 概括 `|{y : I | P(y)}|` 良定义当且仅当提供了该见证；
  缺失见证会触发 `E_OWL2_UNBOUNDED_COUNT`，而非悄无声息地封闭世界。

这两种接口都在属性层保留了 OWL 2 的 OWA 立场，同时在用户显式声明有限论域时允许封闭域推理。

### 4.2 为何这一立场具有结构性支撑作用 {#4-2-why-this-stance-is-load-bearing}

三条独立原因共同固定了仅 OWA 立场：

1. **规范一致性。** `@verify(certified)` 声明要求定理的解释与所引用的语义框架一致。
   任何 CWA 默认值都会破坏这一点：在 CWA 下被接纳的 Verum 侧 `subClassOf(C, D)` 证明
   无法迁移到 Pellet/HermiT 的判定结果，因为 Pellet/HermiT 运行在 OWA 下。往返一致性会失效。
2. **健全性日志。** `verum audit --owl2-classify` 报告推理结果。
   若默认按 CWA 渲染，就会把无法迁移到任何外部 OWL 2 推理机的推理标记为正确——
   这是通过审计日志暴露出来的机械性虚假声明。
3. **架构分离。** 按属性设置的语义标志会与 Verum 现有的精化类型机制
   在相同的封闭域推理任务上发生竞争。将两者分离可以使这一层专注于其单一职责：
   做一个忠实的 OWL 2 DS 前端。

---

## 5. `count_o` 数量量词 {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 引入了数量量词 `#y:o P(y)` —— 即满足 P 的 OWL 2 个体数量。
Verum 在 `core.math.frameworks.owl2_fs.count` 中提供该量词：

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

该框架选择了构造性正确性（由用户提供封闭域），而非黑盒可判定性：

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count 是全函数——域在构造上即是有限的。
```

对于无界查询（无显式域见证），配套函数 `count_o_unbounded` 返回 `Maybe<Int>`：

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

`Maybe.None` 分支可以自动提升：当 `count_o_unbounded` 调用出现在携带显式基数上界的精化类型内部时，
验证器会分派给有限模型查找（Finite Model Finding），而不是返回 `Maybe.None`。

### 5.1 有限模型查找分派 —— `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

当 `count_o_unbounded` 以 `Maybe.None` *在携带显式基数上界的精化类型内部*被调用时——
规范形式为 `{ x : Int | x ≤ K ∧ x = count_o(_, P) }` ——
验证器会通过 SMT 层中的专用分派器分派给有限模型查找（Finite Model Finding）。

该分派器构造一个携带以下字段的 `CountOQuery`：

| 字段 | 含义 |
|------|------|
| `individual_sort` | 未解释种类名称（通常为 `Individual`） |
| `predicate_body` | 谓词 `pred(y)` 的 SMT-LIB 函数体 |
| `predicate_var` | 参数变量名（通常为 `y`） |
| `bound` | 基数上界 —— `LessEq` / `Equal` / `GreaterEq` / `Range` 之一 |
| `timeout_ms` | 求解器超时 |

它将查询转换为在基数 ≤ K 的未解释 `Individual` 种类上的有限模型查找查询：

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT 后端枚举满足条件的解释；分派器从模型的 `pred_o` 定义中提取计数
（统计 `(= y @Individual_<n>)` 析取项；处理 `true` / `false` 简写；在发现的域大小处截断）。

结果分为四种正交的结局：

| 结局 | 含义 |
|------|------|
| `Decided { count, model_smtlib, elapsed_ms }` | 找到一个有限解释；`count` 具有决定性意义。 |
| `BoundExceeded { bound, elapsed_ms }` | 没有任何模型满足该基数上界——精化类型的声明在结构上为假；升级为硬错误。 |
| `Unsupported { reason }` | FMF 后端不可用，或该谓词超出 FMF 的编码能力。调用方回退到 `Maybe.None` 语义。 |
| `Timeout { elapsed_ms }` | FMF 调用耗尽了时间预算。 |

能力路由器集成：目标特征上的一个标志会发出“需要有限模型查找”信号，
将查询路由到能力配置覆盖 FMF 的后端。该分派器复用了 SMT 基础设施的每一个现有组件——
用于实际求解器调用的 FMF 查询类型与 `find_finite_model`、用于桩模式回退的标准“backend not linked”错误，
以及用于路由的现有能力路由器。

### 5.2 识别器 + 验证器前置通道 {#5-2-recognizer-verifier-pre-pass}

该分派器通过一个纯 AST 遍历识别器接入精化类型验证器。
流经验证器的每一条精化谓词都会首先接受检查，看其是否符合规范合取形状
（精化变量上的基数比较 + `count_o_unbounded(_, |y| pred(y))` 调用）。
匹配时，识别器通过现有的表达式到 SMT-LIB 转换器翻译闭包体，并构造 `CountOQuery`；
分派器的判定结果映射到验证结果如下：

| 识别器 / 分派器结局 | `verify_refinement` 动作 |
|---------------------|--------------------------|
| 模式匹配 → `Decided { count, … }` | 返回 `Ok(ProofResult)`，附带 `count_o_fmf: count=N` 证明注记。 |
| 模式匹配 → `BoundExceeded` | 返回 `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`。 |
| 模式匹配 → `Unsupported` / `Timeout` | 回落到标准 SMT 路径（纯增量设计——绝不阻塞现有流程）。 |
| 模式不匹配 | 回落到标准 SMT 路径。 |

`@verify(runtime)` 会完全跳过该前置通道（保留“无 SMT，仅运行时检查”的语义）。

识别器的模式矩阵支持：

- 精化变量在任意比较形状 `it ≤ K`、`it < K`、`it ≥ K`、`it > K`、`it = K` 下的上界子句。
  `Lt` / `Gt` 上界会规范化为 `LessEq(K-1)` / `GreaterEq(K+1)`。
- 任意参数顺序：`it ≤ K` 与 `K ≥ it` 均会被识别。
- 未限定调用路径（在 `mount core.math.frameworks.owl2_fs.count` 之后的 `count_o_unbounded(...)`）
  与完全限定调用路径（`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`）。
- 嵌套合取 —— `(it ≤ K ∧ B) ∧ count_call`。

拒绝原因会按遥测分类：`NotCountOPredicate`（无 `count_o_unbounded` 调用）、
`NoBoundClause`（无约束精化变量的比较子句）、`UnsupportedClosure`
（第二个参数不是单标识符闭包），或 `UnsupportedPredicateBody`（函数体无法转换为 SMT-LIB）。

基数上界是 Verum 精化类型层面的声明，不同于任何 OWL 层面的 CWA 标志
（依据 [§4](#4-open-world-assumption-the-only-semantics)，本框架不接受此类标志）。
OWL 2 直接语义仍保持开放世界假设。

---

## 6. 实战示例 —— 一个小型本体 {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// 类层次结构：Animal > Mammal > Person。
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// 不相交性：Salad 既不是 Pizza 也不是 IceCream。
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// 对称 + 传递对象属性。
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// 函数式数据属性。
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey：Citizen 由 (ssn, birth_date) 唯一标识。
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// 等价关系。
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// 包含关系检查。
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

编译器会执行以下步骤：

1. 安装由类型化属性所引用的每一条 `@framework(owl2_fs, ...)` 公理。
2. 按验证阶梯发出包含关系 / 不相交性 / 特征标志义务。
3. 将每条义务路由到适当的 SMT 后端。
4. 在构建回执中记录框架公理集合，供 `verum audit --framework-axioms` 与 `verum audit --coord` 使用。

---

## 7. 图审计语义 —— `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` 是一种**图感知（graph-aware）**的审计，
而非扁平的标记枚举。它会遍历项目中的每一个 `Owl2*Attr`，构建规范的 OWL 2 分类图，
在其上运行四项图论算法，并在出现任何 DL 不可满足条件时以非零状态码退出。

该图类型是规范的 `Owl2Graph` —— 与 OWL 2 函数式语法导出器
（[§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)）共享的单一事实来源。
两个使用方仅解析项目一次，并读取同一个规范图。

### 7.1 图构建 {#7-1-graph-construction}

`Owl2Graph` 是一个包含四个字段的扁平记录：

| 字段 | 承载内容 |
|------|----------|
| `entities` | `Map<Text, Owl2Entity>` —— 每一个已声明的类 / 属性 |
| `subclass_edges` | `Set<(Text, Text)>` —— 直接子类关系 |
| `equivalence_pairs` | `Set<(Text, Text)>` —— 对称化后的等价对 |
| `disjoint_pairs` | `Set<(Text, Text)>` —— 对称化后的不相交对 |

等价对与不相交对均以**对称化**形式存储：当用户在 `Salad` 上编写
`@owl2_disjoint_with([Pizza, IceCream])` 时，图中会同时存储 `(Salad, Pizza)` 与 `(Pizza, Salad)`。
这使得闭包遍历器无需关心边的方向。

每个实体要么是类（Class），要么是属性（Property）。内置支持多属性合并：
当单个声明同时携带 `@owl2_class`、 `@owl2_subclass_of`、 `@owl2_disjoint_with`
以及 `@owl2_has_key` 时，这四者会全部合入同一个 `Owl2Entity` 记录，而不会覆盖先前的元数据。
属性上的标注同样会将仅含标志的 `@owl2_characteristic` 块中的特征标志
合并到同一 `fn` 上更完整的 `@owl2_property` 块中。

### 7.2 子类闭包 {#7-2-subclass-closure}

`subclass_closure()` 通过迭代不动点计算每个类的**自反-传递**祖先集合——
可能的祖先集合格是有限的（上界为实体数的平方），因此必然终止。

每一轮传播会向下推进一层；不动点最多在 `depth(graph)` 次迭代后达到。
对于标准的 Pizza 本体（约 200 个类，深度约 5），闭包会在微秒级时间内收敛。

### 7.3 环路检测 {#7-3-cycle-detection}

任何满足 `C ⊑* C`（传递地）的类 C 在 DL 中都是不可满足的。
`detect_cycles` 会遍历子类边，并同时标记每个环路的两端：

- 直接自环（`@owl2_subclass_of(self)`）通过对边端点进行简单相等性检查来检测。
- 传递环路通过闭包检测：如果 `parent` 在 `child` 的祖先闭包中，且 `child` 也在
  `parent` 的祖先闭包中，则两者都会被加入环路集合。

检测到传递环路时会同时加入 `child` 和 `parent`，使用户能看到完整的环，
而不仅仅是一条边。环的长度隐含在闭包中——环上的每个成员都会得到相同的闭包集合。

### 7.4 等价划分 {#7-4-equivalence-partition}

OWL 2 等价关系是成对声明的；其规范数学对象是*等价类划分*。
`equivalence_partition` 通过并查集（union-find）计算该划分：

1. 为等价对中提及的每个类初始化 `parent[c] = c`。
2. 对于 `equivalence_pairs` 中的每一对 `(a, b)`，合并两者的根节点。
3. 按最终根节点分组；输出大小 ≥ 2 的分组。

输出为 `List<Set<Text>>` —— 每个集合是一个等价类。
下游 OWL 2 FS 导出器使用这一投影为每个划分精确生成一条 `EquivalentClasses(...)` 公理，
而不是为每次声明生成冗余的成对边。

### 7.5 不相交/子类冲突检测 {#7-5-disjoint-subclass-conflict-detection}

经典的 DL 不一致性：某个类 C 被声明为与 D *不相交*，同时 C 又是 D 的*子类*
（直接或传递地）。这样的本体没有模型。

`detect_disjoint_violations` 会返回每一对违规组合——
与自身不相交以及子类冲突这两种形态都会被检出。
两个方向都会被检查（不相交性是对称的）；每处违规只报告一次。

### 7.6 不一致性策略 {#7-6-inconsistency-policy}

`audit --owl2-classify` 会将环路和不相交违规以**非零退出码**的形式向上传播。
CLI 是严格的：任何不一致性都会导致构建失败。消费 JSON 输出的 CI 仪表板
会看到相同的 `cycles[]` 与 `disjoint_violations[]` 数组，
从而无需重新运行审计即可让引入本体缺陷的 PR 失败。

---

## 8. OWL 2 函数式语法导出 —— `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` 遍历与审计共享的同一 `Owl2Graph`
（[§7](#7-graph-audit-semantics-verum-audit-owl2-classify)），
并依据 W3C OWL 2 函数式语法推荐标准（第二版，2012 年 12 月 11 日）
生成一个兼容 Pellet / HermiT / Protégé / FaCT++ / ELK / Konclude 的 `.ofn` 文件。

### 8.1 输出结构 {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

基础 IRI 派生自 `Verum.toml` 中的 `name = "..."` 字段
（通常位于 `[cog]` 下，未指定时回退为 `"verum-export"`）——
`http://verum-lang.org/ontology/<cog-name>`。 `:` 前缀声明将本地命名空间映射到该 IRI 基址，因此主体中的所有本地名称引用
（`:Animal`、`:knows`）都能正确解析，无需在每条公理中重复 IRI。

### 8.2 字节确定性 {#8-2-byte-determinism}

所有参与生成主体的集合都会按字母顺序排序。
同一项目在不同运行、文件系统和平台上都会产生逐字节相同的输出——
这使导出文件成为 CI 友好的产物。默认情况下，`verum export --to owl2-fs`
会写入 `certificates/owl2-fs/export.ofn`；传入 `-o <PATH>` 可指定显式文件路径：

```bash
verum export --to owl2-fs -o old.ofn
# ... 编辑本体声明 ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

这会生成最小化的 diff，精确高亮用户的修改。

`DisjointClasses` 生成中的去对称化步骤值得一提：
图中对称地同时存储了 `(Pizza, IceCream)` 与 `(IceCream, Pizza)`；
导出器仅保留字典序最小的排列（`(IceCream, Pizza)`，因为 `IceCream < Pizza`），
从而使每对已声明的组合在输出中只对应一条 `DisjointClasses(...)` 公理，而非两条。

### 8.3 按属性映射 {#8-3-per-attribute-mapping}

| Verum 属性 | OWL 2 FS 公理 |
|------------|---------------|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + 按标志生成的公理 |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | 每个划分生成一条 `EquivalentClasses(...)` |
| `@owl2_disjoint_with([...])` | 每对生成一条 `DisjointClasses(...)`，按字典序最小排序 |
| `@owl2_characteristic(F)` | 每个标志生成一条 `<F>ObjectProperty(:Name)` |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

特征标志直接映射到其规范的 W3C 公理名称：`Symmetric` → `SymmetricObjectProperty`、
`Transitive` → `TransitiveObjectProperty`、`Functional` → `FunctionalObjectProperty` 等
（依据 Shkotin 表 6 共计七种）。

### 8.4 与外部工具的往返 {#8-4-round-trip-with-external-tools}

`verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>` 配对可与所有主流 OWL 2 推理机往返互通。
往返一致性契约是：通过 `verum import` 读取兼容 Pellet 的 `foaf.owl`，
再通过 `verum export` 重新导出，会产生与输入逐字节一致的输出。
`verum audit --round-trip` 会在审计时与项目的 OWL 2 导出/导入检查一并审计语料库级的往返标记。

---

## 9. CLI 工作流 {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL 2 足迹（位于 owl2_fs 下）
verum audit --coord                                    # MSFS 坐标投影
verum audit --owl2-classify                            # 图感知分类（§7）
verum audit --hygiene                                  # 表达卫生（articulation hygiene）
verum audit --epsilon                                  # Actic ε-分布（含 ε_classify）
verum audit --hygiene-strict                           # 绑定卫生（CI）
verum verify --mode proof                              # 包含关系 / 分类
verum export --to owl2-fs                              # OWL 2 FS 生成器（§8）
verum import --from owl2-fs ontology.ofn               # OWL 2 FS 导入器
```

`verum audit --epsilon` 将 `ε_classify` 识别为第八个 Actic 原语——
被标注为 `@enact(epsilon: "ε_classify")` 的函数会被归类为本体分类工作，
并在 ε-分布中出现在独立的桶中。完整原语表请参阅
[OC/DC 对偶标准库](actic-dual.md#2-the-eight-ε-primitives)。

`verum audit --coord` 将每条 `owl2_fs` 定理投影到其 MSFS 坐标
`(owl2_fs, ν=1, τ=intensional)` —— 即 SROIQ DL 可判定片段。
完整格算术请参阅 [MSFS 坐标](msfs-coord.md)。

---

## 10. 跨框架组合 {#10-cross-framework-composition}

规范桥梁 `owl2_fs → lurie_htt` 通过 `@framework_translate` 公理家族
将 OWL 2 事实带入 ∞-拓扑斯 / 范畴论世界：

| OWL 2 算子 | HTT 映象 |
|------------|----------|
| Class | 个体离散范畴上的预层（HTT 1.2.1） |
| ObjectProperty | 类预层之间的函子 |
| SubClassOf | 预层拓扑斯中的单态射 |
| EquivalentClasses | 同构 |
| ObjectPropertyChain | 函子复合 |
| HasKey | 可表预层条件（HTT 5.1） |

相同的桥接模式也扩展到其余标准基础六件套
（`baez_dolan`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`）——
每座新桥梁贡献其 `@framework_translate` 公理，从而使 OWL 2 语料库可在目标框架中得到解释。

### Morita 配对 —— `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

前向桥梁 `owl2_to_htt.vr` 与 `htt_to_owl2.vr` 配对（每个方向各 31 个标记）。
该配对在 `core/theory_interop/bridges/mod.vr` 中注册为 `MORITA_PAIR_OWL2_HTT`，
并由支撑 Verum 所提供每一对 Morita 桥接的**单一、统一** `bridge_round_trip_property` 公理消费。
这里没有按桥梁划分的保真度分类器或按桥梁划分的往返模块——来自
`core.theory_interop.coord` 的规范 `TranslationVerdict` 枚举
（`Morita | Strong | Moderate | Weak | Untranslatable`）会统一地对每对桥梁进行分类。
新增一对 Morita 桥梁只需在 `registered_morita_pairs()` 中添加一条记录，
外加两个方向的翻译标记文件——没有任何样板代码。

---

## 11. 操作保证 {#11-operational-guarantees}

OWL 2 技术栈提供以下可观测契约：

1. **规范确定性导出。** `verum export --to owl2-fs` 会输出经过排序、字节确定的 OWL 2 函数式语法，
   包含 Verum 文件头注释、`Prefix(:=<http://verum-lang.org/ontology/<name>#>)`、
   `ObjectProperty` 声明以及规范化的 `HasKey(:C (:p) ())` 公理
   （对外部 OWL 文件进行规范化处理，而非按字节原样复现任意输入文件）。
2. **图级别分类检查。** `verum audit --owl2-classify` 直接在 `Owl2Graph` 上计算
   自反-传递 `SubClassOf` 闭包、等价划分（并查集）、子类环路检测以及不相交/子类不一致检测
   （它是一个快速的图分类器，而非针对复杂类表达式或角色链的诸如 HermiT 那样的完整 DL/EL 推理机）。
3. **审计日志完备性。** `verum audit --framework-axioms`（配合 `--format json` 按 `owl2_fs` 过滤）
   会枚举每一条使用的 OWL 2 算子，并附带 Shkotin 2019 表/行引文。
   （`verum audit --round-trip` 单独审计 Diakrisis AC/OC 对偶引文，而非 OWL 2 的导出/导入。）
4. **跨框架无干扰。** 同时混用 `@framework(lurie_htt, …)` 定理与
   `@framework(owl2_fs, …)` 本体的 Verum 语料库可正常编译与验证。
5. **跨理论翻译。** `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`
   （3 个参数：源理论、目标理论以及显式的 `List<(Int, Int)>` 部分映射）
   生成 `Maybe<TranslationResult>`。

---

## 12. 延伸阅读 {#12-further-reading}

- [框架公理](framework-axioms.md) —— 产生 OWL 2 所处可信边界的 `@framework(name, citation)` 系统。
- [MSFS 坐标](msfs-coord.md) —— 将 OWL 2 定位在 `ν=1, τ=intensional` 的格投影。
- [表达卫生（Articulation Hygiene）](articulation-hygiene.md) —— 与 OWL 2 自指类表达式交互的表层卫生规范。
- [可信内核](trusted-kernel.md) —— 消费 OWL 2 公理的内核规则（`K-FwAx`、`K-Refine`）。
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point of view* ——
  本模块编码所遵循的 OWL 2 直接语义与高阶逻辑之间的形式化桥梁。
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation,
  11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition)
  Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition).
  <https://www.w3.org/TR/owl2-primer/>
