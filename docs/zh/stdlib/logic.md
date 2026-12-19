---
sidebar_position: 6
title: "logic — 模态逻辑与线性逻辑"
description: "模态逻辑（Kripke）与线性逻辑——会话类型、能力与仿射修饰符背后的元理论。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/zh/docs/stdlib/logic"
---

# `core.logic` — 模态逻辑与线性逻辑 {#core-logic-modal-and-linear-logic}

作为 Verum 元理论的两个逻辑系统的项代数（term algebra）：

- **Kripke 模态逻辑**（`kripke.vr`）——世界、可达关系、`□ / ◇` 模态算子。用于对状态相关属性进行推理，并由安全/能力验证器使用。
- **线性逻辑**（`linear.vr`）——乘性 / 加性 / 指数连接词。用于线性分析、会话类型以及仿射 / 线性修饰符。

大多数用户代码从不直接导入此模块。这些模块的存在是为了让 Verum 编译器所依赖的*规范*本身能够用 Verum 表达、可由编译器证明，并可供希望推理这些系统的重度证明型用户代码使用。

| 文件        | 内容概要                                                            |
|-------------|---------------------------------------------------------------------|
| `kripke.vr` | `World`、`KripkeEdge`、`KripkeFrame`、`ModalForm`、`WorldFact`、`Valuation`、`evaluate` |
| `linear.vr` | `LinForm` + 智能构造器 + 对偶性 + 谓词                                |

---

## Kripke 语义 — `kripke.vr` {#kripke-semantics-kripke-vr}

### 框架 {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// 智能构造器
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke 框架**是一组世界加上一个二元可达关系。模态公式**在某个世界中**求值。

### 赋值 {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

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
    | Atom    { name: Text }                               // 命题原子 p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — 必然
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — 可能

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

| 类    | 公理           | 可达关系约束                             |
|-------|----------------|------------------------------------------|
| K     | （无）         | 无约束——基础模态逻辑。                   |
| T     | □p → p         | 自反——每个世界都能看到自身。             |
| B     | p → □◇p        | 对称。                                   |
| 4     | □p → □□p       | 传递。S4 = T + 4。                       |
| 5     | ◇p → □◇p       | 欧几里得。                               |
| S5    | (T + B + 4)    | 等价关系——全局通用。                     |

Verum 的能力验证器使用 **S4** 来推理单调增长的证据。

### 示例 {#example}

```verum
mount core.logic.kripke.{world, edge, frame, valuation, world_fact, modal_atom, modal_box, evaluate};

let source = world("w0");
let target = world("w1");
let model = frame([source.clone(), target.clone()], [edge(source.clone(), target.clone())]);
let v = valuation([world_fact(&target, "p", true)]);
let atom = modal_atom("p");
let necessary = modal_box(modal_atom("p"));

assert(evaluate(&necessary, &model, &v, &source));
assert(!evaluate(&atom, &model, &v, &source));
assert(evaluate(&atom, &model, &v, &target));
```

---

## 线性逻辑 — `linear.vr` {#linear-logic-linear-vr}

### 连接词 {#connectives}

```verum
type LinForm is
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
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// 派生连接词
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  （线性蕴含）
```

---

## 谓词 {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // 当且仅当 f 形如 !A 时为 true——可自由复制

public fn is_weakenable(f: LinForm) -> Bool;
    // 当且仅当 f 形如 !A 时为 true——可自由丢弃
```

命题默认是**线性的**（必须恰好使用一次）。
`!` / `?` 模态放宽了这一限制：
- `!A` 始终可重复使用且可丢弃。
- `?A` 是其对偶——“承诺”一侧。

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
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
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

每次调用都会借用公式和模型，因此同一个公式可以跨世界检查并与其他公式比较。结构相等性比较运算符、原子及有序子节点。语义等价性检查所提供模型中每个世界处的真值。

`valid_in_frame` 将按世界的 `evaluate` 提升为框架级别的“在每个世界中均成立”的判断。五个框架属性谓词对应上表中的模态公理——检查 `is_reflexive(f) && is_transitive(f) && is_symmetric(f)` 是从 `evaluate` 桥接到“该框架是一个 S5 模型”的关键。

---

## 与 Verum 类型系统的联系 {#connection-to-verum-s-type-system}

- **仿射类型**（`type affine T is …`）对应不带 `!`/`?` 模态但允许弱化（可被丢弃）的命题。
- **线性类型**（`type linear T is …`）对应严格的线性命题（恰好使用一次）。
- **会话类型**编码为线性逻辑命题——`Send` 变为 `!`，`Recv` 变为 `?`，`Offer` 变为 `&`，`Select` 变为 `⊕`。
- **上下文能力**（`Database with [Read]`）使用由线性逻辑 `&` 所诱导的子集序。

---

## 示例 {#example-1}

```verum
// 一种可以读或写、但只能使用一次的资源。
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// 等价于 Verum 的：
//   Database with [Read] & Database with [Write]

// 其对偶：
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — “承诺响应读请求或写请求之一”
```

---

## 另请参阅 {#see-also}

- **[concurrency → 会话类型](/zh/docs/stdlib/concurrency#session-types-session-vr)** —— 通道协议的线性逻辑解读。
- **[语言 → 类型 → 仿射](/zh/docs/language/types#affine-types)** —— 用户级 `affine` / `linear` 修饰符。
