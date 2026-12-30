---
sidebar_position: 6
title: "logic（邏輯）"
description: "模態邏輯（Kripke）、線性邏輯與分離邏輯 — 驅動會話型別、權能、仿射修飾詞與堆積形狀推論的後設理論。"
status: partial
status_detail: "core-tests/logic/linear 在直譯器下為穩定狀態；core-tests/logic/kripke 與 core-tests/logic/separation 具備 partial 直譯器涵蓋；原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/zh-tw/docs/stdlib/logic"
---

# `core.logic` — 模態、線性與分離邏輯 {#core-logic-modal-and-linear-logic}

作為 Verum 後設理論基礎的三套邏輯系統的項代數（term algebras）：

- **Kripke 模態邏輯**（`kripke.vr`）— 世界、可達性、`□ / ◇` 模態算子。用於推論相依於狀態的性質，並由安全性／權能驗證器使用。
- **線性邏輯**（`linear.vr`）— 乘法／加法／指數連接詞。用於線性分析、會話型別（session types），以及仿射（affine）／線性（linear）修飾詞。
- **分離邏輯**（`separation.vr`）— 堆積形狀命題、分離合取（separating conjunction）、Hoare 三元組，以及用於具狀態驗證的堆積權能層級。

大多數使用者程式碼不會直接匯入此模組。這些模組之所以存在，是為了讓 Verum 編譯器所依賴的*規格*本身能以 Verum 表達、由編譯器證明，並提供給需要對這些系統進行高度證明推論的使用者程式碼。

| 檔案            | 內容概覽                                                                                      |
|-----------------|---------------------------------------------------------------------------------------------------|
| `kripke.vr`     | `World`、`KripkeEdge`、`KripkeFrame`、`ModalForm`、`WorldFact`、`Valuation`、`evaluate`、框架述詞、圖檢視輔助函式 |
| `linear.vr`     | `LinForm`、智慧建構函式、結構述詞、NNF 正規化器、結構公用函式        |
| `separation.vr` | `HeapPredicate`、`HoareTriple`、`Capability`、智慧建構函式、分類述詞       |

### 選擇邏輯子模組 {#choosing-a-logic}

| 子模組 | 連接詞／核心物件 | 在 Verum 中的主要用途 |
|---|---|---|
| `core.logic.kripke` | `World`、`KripkeFrame`、`□`（`modal_box`）、`◇`（`modal_diamond`） | 相依於狀態的性質、權能可達性、模態框架公理 |
| `core.logic.linear` | `LinForm`（`⊗`、`⅋`、`&`、`⊕`、`!`、`?`、線性否定） | 資源消耗、`affine`/`linear` 推論、會話型別 |
| `core.logic.separation` | `HeapPredicate`（`emp`、`↦`、`∗`）、`HoareTriple`、`Capability` | 不相交堆積足跡、指標所有權、具狀態驗證 |

## 快速入門 {#quick-start}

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

## Kripke 語意 — `kripke.vr` {#kripke-semantics-kripke-vr}

### 框架 {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// 智慧建構函式
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke 框架**由一組世界加上二元可達性關係組成。`World`、`KripkeEdge` 與 `KripkeFrame` 皆實作 `Clone`。模態公式會在**某個特定世界**進行求值。此模組也提供圖檢視轉換輔助函式（`kripke_edge_to_graph`、`kripke_edges_as_graph` 與 `kripke_out_edges`），將 Kripke 邊投影至 `core.collections.graph.Edge<World, ()>`。

### 賦值 {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

使用 `world_fact` 在特定世界為原子命題指派真值。未出現的事實其求值結果為 `false`。

### 公式 {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { public name: Text }                               // 命題原子 p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — 必然（necessarily）
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — 可能（possibly）

// 智慧建構函式 — 將子公式包裝進 Heap<ModalForm>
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

- `□φ` 在 `w` 為真，若且唯若 φ 在從 `w` 可達的**每一個**世界皆為真。
- `◇φ` 在 `w` 為真，若且唯若 φ 在從 `w` 可達的**至少一個**世界為真。

### 框架類別 {#frame-classes}

| 類別 | 公理          | 可達性約束                |
|-------|----------------|------------------------------------------|
| K     | （無）         | 無約束 — 基礎模態邏輯。       |
| D     | □p → ◇p        | 序列性（Serial）— 每個世界至少看見一個世界。 |
| T     | □p → p         | 自反性（Reflexive）— 每個世界都看見自己。    |
| B     | p → □◇p        | 對稱性（Symmetric）。                              |
| 4     | □p → □□p       | 遞移性（Transitive）。S4 = T + 4。                 |
| 5     | ◇p → □◇p       | 歐幾里得性（Euclidean）。                              |
| S5    | (T + B + 4)    | 等價關係 — 通用。       |

Verum 的權能驗證器使用 **S4** 來推論單調增長的證據。

### 範例 {#example}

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

## 線性邏輯 — `linear.vr` {#linear-logic-linear-vr}

### 連接詞 {#connectives}

```verum
public type LinForm is
    | Atom     { name: Text }                                          // 命題原子
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — 乘法合取（命名為 "MTensor" 以避免與 `math.tensor.Tensor` 衝撞）
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — 乘法析取
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — 加法合取（「擇一」）
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — 加法析取（「其中之一」）
    | OfCourse { inner: Heap<LinForm> }                                // !A      — 指數模態（可重複使用）
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — 指數對偶
    | One                                                               // 1       — 乘法單位元
    | Bottom                                                            // ⊥       — ⅋ 單位元
    | Top                                                               // ⊤       — & 單位元
    | Zero                                                              // 0       — ⊕ 單位元
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — 對合否定
```

---

## 智慧建構函式 {#smart-constructors}

```verum
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// 衍生連接詞：A ⊸ B := A^⊥ ⅋ B（線性蘊含）
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## 述詞 {#predicates}

```verum
// 若且唯若 f 為 OfCourse (!A)、WhyNot (?A) 或 Top (⊤) 時為 true —
// 在古典線性邏輯中同時允許弱化（weakening）與縮約（contraction）。
public fn is_unrestricted(f: LinForm) -> Bool;

// 委派給 is_unrestricted(f)；分類相同的三種形式。
public fn is_weakenable(f: LinForm) -> Bool;
```

命題預設為**線性的（linear）**（必須恰好使用一次）。在 `core.logic.linear` 中，`is_unrestricted` 與 `is_weakenable` 皆對以下三種形式回傳 `true`：
- `!A`（`OfCourse`）— 允許弱化與縮約的指數模態。
- `?A`（`WhyNot`）— 允許弱化與縮約的對偶指數模態。
- `⊤`（`Top`）— 加法真值，可吸收任何周圍上下文。

`One`（`1`）、`Bottom`（`⊥`）、`Zero`（`0`）、裸原子以及所有其他連接詞皆回傳 `false`。

---

## 笛摩根對偶性 {#de-morgan-dualities}

線性邏輯透過 `(·)^⊥` 具備完美的對偶性：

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


## NNF 正規化器與結構公用函式 {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` 將每個公式重寫為**否定範式（negation-normal form）**— 每個 `Dual` 建構函式僅包覆 `Atom`；其他所有連接詞皆只出現正向（未經對偶化）的引數。此函式會套用上述的笛摩根與對合性重寫規則。具冪等性：`lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`。
- `lin_is_nnf` 為後置條件述詞。
- `lin_eq` 是建構函式樹上的**結構性**相等比較（`LinForm` 不含約束器）。若需判斷語意等價性，請先以 `lin_to_nnf` 正規化兩側。
- `lin_size` 計算非葉節點的連接詞數量（每個二元連接詞計為 1；每個單元模態計為 1；原子／單位元計為 0），可作為證明搜尋的終止度量（termination metric）。
- `lin_atom_count` — `Atom` 葉節點的數量。

```verum
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g 等同於 lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
    assert(lin_is_nnf(g));
}
```

## 框架有效性與公理對應述詞（Kripke） {#frame-validity-axiom-correspondence-predicates-kripke}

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

`evaluate`、`valid_in_frame` 與 `semantically_equivalent` 會借用公式與模型（`&KripkeFrame`、`&Valuation`、`&ModalForm`），因此同一公式可跨多個世界進行檢查，也能與其他公式比較。結構相等比較（`ModalForm` 上的 `PartialEq` / `Eq`）會比較運算子、原子與有序子節點；語意等價性則會在所提供的模型中檢查每一個世界的真值。

`valid_in_frame` 將逐世界的 `evaluate` 提升為框架層級的「在所有世界皆成立」判斷。框架性質述詞（`is_serial`、`is_reflexive`、`is_transitive`、`is_symmetric`、`is_euclidean` 與 `is_s5`）以傳值方式接收 `KripkeFrame`，並對應上表中的模態公理 — 檢查 `is_s5(f)`（具自反性、遞移性與對稱性）即可識別 S5 模型。

---

## 分離邏輯 — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` 公開了用於堆積形狀推論的命題介面：空堆積（`emp`）、單點指向（`addr ↦ value`）、分離合取（`P ∗ Q`）、堆積穩定合取（`P ∧ Q`）、純命題（pure propositions）、具名述詞（named predicates）、Hoare 三元組，以及堆積權能層級。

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

- `can_read` 對 `Read`、`Write` 與 `Own` 回傳 `true`，對 `NoCap` 回傳 `false`。`can_write` 僅對 `Write` 與 `Own` 回傳 `true`。
- `is_pure` 對 `HeapPredicate.Pure` 回傳 `true`，且在兩個合取項皆為純命題時，對 `HeapPredicate.And` 遞迴回傳 `true`。
- `linear_to_separation` 目前為虛設存根（stub），一律回傳 `Maybe.None`。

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

## 與 Verum 型別系統的連結 {#connection-to-verum-s-type-system}

- **仿射型別**（`type affine T is …`）對應於不含 `!` / `?` 模態但具弱化能力（可被捨棄）的命題。
- **線性型別**（`type linear T is …`）對應於嚴格線性命題（恰好使用一次）。
- **會話型別（Session types）** 編碼為線性邏輯命題 — `Send` 對應 `!`、`Recv` 對應 `?`、`Offer` 對應 `&`、`Select` 對應 `⊕`。
- **上下文權能**（`Database with [Read]`）使用線性邏輯中 `&` 所誘導的子集合偏序關係。

---

## 範例 {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // 一個可被讀取或寫入、但只能使用一次的資源。
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // 等價於 Verum 的：
    //   Database with [Read] & Database with [Write]

    // 其對偶：ReadDB^⊥ ⊕ WriteDB^⊥
    // （「承諾履行讀取請求或寫入請求其中之一」）
    let _req = lin_dual(read_or_write);
}
```

---

## 延伸閱讀 {#see-also}

- **[concurrency → session types](/zh-tw/docs/stdlib/concurrency#session-types-session-vr)** — 通道協定的線性邏輯詮釋。
- **[Language → types → affine](/zh-tw/docs/language/types#affine-types)** — 使用者層級的 `affine` / `linear` 修飾詞。
