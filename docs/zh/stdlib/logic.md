---
sidebar_position: 6
title: "logic — 模态、线性与分离逻辑"
description: "模态逻辑（Kripke）、线性逻辑与分离逻辑——会话类型、能力、仿射修饰符与堆形状推理背后的元理论。"
status: partial
status_detail: "core-tests/logic/linear 在解释器下已达到 stable；core-tests/logic/kripke 与 core-tests/logic/separation 在 INVENTORY.md 中仍处于 unverified 状态。"
locale: "zh"
canonicalId: "stdlib/logic"
canonicalSha256: "db27716d284249c8"
slug: "/zh/docs/stdlib/logic"
---

# `core.logic` — 模态、线性与分离逻辑 {#core-logic-modal-and-linear-logic}

作为 Verum 元理论的三个逻辑系统的项代数（term algebra）：

- **Kripke 模态逻辑**（`kripke.vr`）——世界、可达关系、`□ / ◇` 模态算子。用于对状态相关属性进行推理，并由安全/能力验证器使用。
- **线性逻辑**（`linear.vr`）——乘性 / 加性 / 指数连接词。用于线性分析、会话类型以及仿射 / 线性修饰符。
- **分离逻辑**（`separation.vr`）——堆形状命题、分离合取、Hoare 三元组以及面向有状态验证的堆能力层级。

大多数用户代码从不直接导入此模块。这些模块的存在是为了让 Verum 编译器所依赖的*规范*本身能够用 Verum 表达、可由编译器证明，并可供希望推理这些系统的重度证明型用户代码使用。

| 文件            | 内容概要                                                                                                    |
|-----------------|-------------------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`、`KripkeEdge`、`KripkeFrame`、`ModalForm`、`WorldFact`、`Valuation`、`evaluate`、框架谓词、图视图辅助函数 |
| `linear.vr`     | `LinForm`、智能构造器、结构谓词、NNF 规范化器、结构化工具                                                     |
| `separation.vr` | `HeapPredicate`、`HoareTriple`、`Capability`、智能构造器、分类谓词                                            |

### 选择逻辑子模块 {#choosing-a-logic}

| 子模块 | 连接词 / 核心对象 | 在 Verum 中的主要用途 |
|---|---|---|
| `core.logic.kripke` | `World`、`KripkeFrame`、`□`（`modal_box`）、`◇`（`modal_diamond`） | 状态相关属性、能力可达性、模态框架公理 |
| `core.logic.linear` | `LinForm`（`⊗`、`⅋`、`&`、`⊕`、`!`、`?`、线性否定） | 资源消耗、`affine`/`linear` 推理、会话类型 |
| `core.logic.separation` | `HeapPredicate`（`emp`、`↦`、`∗`）、`HoareTriple`、`Capability` | 不相交堆足迹、指针所有权、有状态验证 |

## 快速开始 {#quick-start}

```verum
mount core.logic.kripke.{
    world, edge, frame, world_fact, valuation,
    modal_atom, modal_box, modal_diamond, evaluate,
};

fn main() {
    let w0 = world("w0");
    let w1 = world("w1");
    let f = frame([w0.clone(), w1.clone()], [edge(w0.clone(), w1.clone())]);
    let v = valuation([world_fact(&w1, "p", true)]);

    assert(evaluate(&modal_diamond(modal_atom("p")), &f, &v, &w0));
    assert(evaluate(&modal_box(modal_atom("p")), &f, &v, &w0));
}
```

---

## Kripke 语义 — `kripke.vr` {#kripke-semantics-kripke-vr}

### 框架 {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// 智能构造器
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke 框架**是一组世界加上一个二元可达关系。`World`、`KripkeEdge` 与 `KripkeFrame` 均实现了 `Clone`。模态公式**在某个世界中**求值。该模块还提供图视图转换辅助函数（`kripke_edge_to_graph`、`kripke_edges_as_graph` 和 `kripke_out_edges`），可将 Kripke 边投影为 `core.collections.graph.Edge<World, ()>`。

### 赋值 {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

使用 `world_fact` 在特定世界中为原子命题分配真值。
缺省的事实求值为 `false`。

### 公式 {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // 命题原子 p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — 必然
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — 可能

// 智能构造器 — 将子公式包装在 Heap<ModalForm> 中
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### 求值 {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` 在 `w` 为真，当且仅当 φ 在从 `w` 可达的**每一个**世界中都为真。
- `◇φ` 在 `w` 为真，当且仅当 φ 在从 `w` 可达的**某个**世界中为真。

### 框架类 {#frame-classes}

| 类    | 公理           | 可达关系约束                               |
|-------|----------------|--------------------------------------------|
| K     | （无）         | 无约束——基础模态逻辑。                     |
| D     | □p → ◇p        | 串行（Serial）——每个世界至少能看到一个世界。 |
| T     | □p → p         | 自反——每个世界都能看到自身。               |
| B     | p → □◇p        | 对称。                                     |
| 4     | □p → □□p       | 传递。S4 = T + 4。                         |
| 5     | ◇p → □◇p       | 欧几里得。                                 |
| S5    | (T + B + 4)    | 等价关系——全局通用。                       |

Verum 的能力验证器使用 **S4** 来推理单调增长的证据。

### 示例 {#example}

```verum
mount core.logic.kripke.{
    world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate,
};

fn main() {
    let source = world("w0");
    let target = world("w1");
    let model = frame(
        [source.clone(), target.clone()],
        [edge(source.clone(), target.clone())],
    );
    let v = valuation([world_fact(&target, "p", true)]);
    let atom = modal_atom("p");
    let necessary = modal_box(modal_atom("p"));

    assert(evaluate(&necessary, &model, &v, &source));
    assert(!evaluate(&atom, &model, &v, &source));
    assert(evaluate(&atom, &model, &v, &target));
}
```

---

## 线性逻辑 — `linear.vr` {#linear-logic-linear-vr}

### 连接词 {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // 命题原子
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — 乘性合取（命名 "MTensor" 以避免与 `math.tensor.Tensor` 冲突）
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — 乘性析取
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — 加性合取（“任选其一”）
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — 加性析取（“其中之一”）
    | OfCourse { inner: Heap<LinForm> }                                // !A      — 指数模态（可重复使用）
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — 指数对偶
    | One                                                               // 1       — 乘性单位元
    | Bottom                                                            // ⊥       — ⅋ 单位元
    | Top                                                               // ⊤       — & 单位元
    | Zero                                                              // 0       — ⊕ 单位元
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — 对合否定
```

---

## 智能构造器 {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// 派生连接词：A ⊸ B := A^⊥ ⅋ B（线性蕴含）
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## 谓词 {#predicates}

```verum
// 当且仅当 f 为 OfCourse (!A)、WhyNot (?A) 或 Top (⊤) 时为 true——
// 在经典线性逻辑中同时允许弱化与紧缩。
public fn is_unrestricted(f: LinForm) -> Bool;

// 委托给 is_unrestricted(f)；分类相同的三种形式。
public fn is_weakenable(f: LinForm) -> Bool;
```

命题默认是**线性的**（必须恰好使用一次）。在 `core.logic.linear` 中，`is_unrestricted` 和 `is_weakenable` 对相同的三种形式返回 `true`：
- `!A`（`OfCourse`）——允许弱化与紧缩的指数模态。
- `?A`（`WhyNot`）——允许弱化与紧缩的对偶指数模态。
- `⊤`（`Top`）——加性真值，可吸收任意周围上下文。

`One`（`1`）、`Bottom`（`⊥`）、`Zero`（`0`）、裸原子及所有其他连接词均返回 `false`。

---

## De Morgan 对偶性 {#de-morgan-dualities}

线性逻辑通过 `(·)^⊥` 拥有完美的对偶性：

```
(A ⊗ B)^⊥  =  A^⊥ ⅋ B^⊥
(A ⅋ B)^⊥  =  A^⊥ ⊗ B^⊥
(A & B)^⊥  =  A^⊥ ⊕ B^⊥
(A ⊕ B)^⊥  =  A^⊥ & B^⊥
(!A)^⊥     =  ?(A^⊥)
(?A)^⊥     =  !(A^⊥)
1^⊥        =  ⊥
⊥^⊥        =  1
⊤^⊥        =  0
0^⊥        =  ⊤
A^⊥⊥       =  A
```

## NNF 规范化器 + 结构化工具 {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` 将每个公式重写为**否定范式**（NNF）——每个 `Dual` 构造器仅包装一个 `Atom`；其他所有连接词均以正（未对偶化）参数出现。该函数应用上述 De Morgan 与对合重写规则。具备幂等性：`lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`。
- `lin_is_nnf` 是后置条件谓词。
- `lin_eq` 是构造器树上的**结构**相等性（`LinForm` 不含绑定器）。如需语义等价性，请先使用 `lin_to_nnf` 对两侧进行规范化。
- `lin_size` 统计非叶子连接词数量（每个二元连接词计 1；每个一元模态计 1；原子 / 单位元计 0）。可用作证明搜索的终止度量。
- `lin_atom_count` —— `Atom` 叶子节点的数量。

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g 等于 lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## 框架有效性 + 公理对应谓词（Kripke） {#frame-validity-axiom-correspondence-predicates-kripke}

```verum
public fn valid_in_frame(
    f: &KripkeFrame, v: &Valuation, formula: &ModalForm
) -> Bool;
public fn semantically_equivalent(
    f: &KripkeFrame, v: &Valuation, a: &ModalForm, b: &ModalForm
) -> Bool;

public fn is_serial(f: KripkeFrame) -> Bool;       // 公理 D
public fn is_reflexive(f: KripkeFrame) -> Bool;    // 公理 T
public fn is_transitive(f: KripkeFrame) -> Bool;   // 公理 4
public fn is_symmetric(f: KripkeFrame) -> Bool;    // 公理 B
public fn is_euclidean(f: KripkeFrame) -> Bool;    // 公理 5
public fn is_s5(f: KripkeFrame) -> Bool;           // T + 4 + B
```

`evaluate`、`valid_in_frame` 和 `semantically_equivalent` 借用公式和模型（`&KripkeFrame`、`&Valuation`、`&ModalForm`），因此同一个公式可以跨世界检查并与其他公式比较。结构相等性（`ModalForm` 上的 `PartialEq` / `Eq`）比较运算符、原子及有序子节点。语义等价性检查所提供模型中每个世界处的真值。

`valid_in_frame` 将按世界的 `evaluate` 提升为框架级别的“在每个世界中均成立”的判断。框架属性谓词（`is_serial`、`is_reflexive`、`is_transitive`、`is_symmetric`、`is_euclidean` 和 `is_s5`）按值接收 `KripkeFrame`，并对应上表中的模态公理——检查 `is_s5(f)`（自反、传递且对称）即可识别 S5 模型。

---

## 分离逻辑 — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` 暴露面向堆形状推理的命题接口：空堆（`emp`）、单点指向（`addr ↦ value`）、分离合取（`P ∗ Q`）、堆稳定合取（`P ∧ Q`）、纯命题、命名谓词、Hoare 三元组以及堆能力层级。

```verum
public type HeapPredicate is
    | Emp
    | PointsTo { public addr: Text, public value: Text }
    | Sep { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | And { public lhs: Heap<HeapPredicate>, public rhs: Heap<HeapPredicate> }
    | Pure { public prop: Text }
    | Named { public name: Text, public args: Text };

public type HoareTriple is {
    public pre: HeapPredicate,
    public command: Text,
    public post: HeapPredicate,
};

public type Capability is
    | Read
    | Write
    | Own
    | NoCap;

public fn emp() -> HeapPredicate;
public fn points_to(addr: Text, value: Text) -> HeapPredicate;
public fn sep_conj(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn heap_and(lhs: HeapPredicate, rhs: HeapPredicate) -> HeapPredicate;
public fn pure(prop: Text) -> HeapPredicate;
public fn named(name: Text, args: Text) -> HeapPredicate;

public fn is_emp(p: HeapPredicate) -> Bool;
public fn is_pure(p: HeapPredicate) -> Bool;
public fn is_separating_conjunction(p: HeapPredicate) -> Bool;

public fn hoare(pre: HeapPredicate, command: Text, post: HeapPredicate) -> HoareTriple;
public fn can_read(c: Capability) -> Bool;
public fn can_write(c: Capability) -> Bool;
public fn linear_to_separation(f: LinForm) -> Maybe<HeapPredicate>;
```

- `can_read` 对 `Read`、`Write` 和 `Own` 返回 `true`，对 `NoCap` 返回 `false`。`can_write` 仅对 `Write` 和 `Own` 返回 `true`。
- `is_pure` 对 `HeapPredicate.Pure` 返回 `true`，并对 `HeapPredicate.And` 在两个合取项均为纯命题时递归返回 `true`。
- `linear_to_separation` 目前为占位存根，始终返回 `Maybe.None`。

```verum
mount core.logic.separation.{
    emp, points_to, sep_conj, hoare, is_emp, is_separating_conjunction,
};

fn main() {
    let pre = sep_conj(points_to("a", "av"), points_to("b", "bv"));
    let post = sep_conj(points_to("a", "bv"), points_to("b", "av"));
    let _spec = hoare(pre, "swap(a, b)", post);
    assert(is_emp(emp()));
    assert(is_separating_conjunction(sep_conj(points_to("a", "1"), points_to("b", "2"))));
}
```

---

## 与 Verum 类型系统的联系 {#connection-to-verum-s-type-system}

- **仿射类型**（`type affine T is …`）对应不带 `!`/`?` 模态但允许弱化（可被丢弃）的命题。
- **线性类型**（`type linear T is …`）对应严格的线性命题（恰好使用一次）。
- **会话类型**编码为线性逻辑命题——`Send` 变为 `!`，`Recv` 变为 `?`，`Offer` 变为 `&`，`Select` 变为 `⊕`。
- **上下文能力**（`Database with [Read]`）使用由线性逻辑 `&` 所诱导的子集序。

---

## 示例 {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // 一种可以读或写、但只能使用一次的资源。
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // 等价于 Verum 的：
    //   Database with [Read] & Database with [Write]

    // 其对偶：ReadDB^⊥ ⊕ WriteDB^⊥
    // （“承诺响应读请求或写请求之一”）
    let _req = lin_dual(read_or_write);
}
```

---

## 另请参阅 {#see-also}

- **[concurrency → 会话类型](/zh/docs/stdlib/concurrency#session-types-session-vr)** —— 通道协议的线性逻辑解读。
- **[语言 → 类型 → 仿射](/zh/docs/language/types#affine-types)** —— 用户级 `affine` / `linear` 修饰符。
