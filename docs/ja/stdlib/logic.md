---
sidebar_position: 6
title: "logic — 様相論理・線形論理"
description: "様相論理（Kripke）と線形論理 — セッション型、ケイパビリティ、アフィン修飾子の基盤となるメタ理論です。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/logic"
canonicalSha256: "82bdd1dc9b4588ca"
slug: "/ja/docs/stdlib/logic"
---

# `core.logic` — 様相論理と線形論理 {#core-logic-modal-and-linear-logic}

Verum のメタ理論として用いられる 2 つの論理体系の項代数です。

- **Kripke 様相論理**（`kripke.vr`）— 可能世界、到達可能性、`□ / ◇` 様相。状態依存の性質に関する推論や、セキュリティ／ケイパビリティ検証器で使用されます。
- **線形論理**（`linear.vr`）— 乗法・加法・指数結合子。線形性解析、セッション型、アフィン／線形修飾子で使用されます。

ほとんどのユーザーコードがこのモジュールを直接インポートすることはありません。これらのモジュールが存在するのは、Verum のコンパイラが依拠する*仕様*そのものを Verum で表現してコンパイラで証明可能にし、さらにこれらの体系について推論したい証明重視のユーザーコードからも利用できるようにするためです。

| ファイル | 内容 |
|----------|------|
| `kripke.vr` | `World`、`KripkeEdge`、`KripkeFrame`、`ModalForm`、`WorldFact`、`Valuation`、`evaluate` |
| `linear.vr` | `LinForm` + スマートコンストラクタ + 双対性 + 述語 |

---

## Kripke 意味論 — `kripke.vr` {#kripke-semantics-kripke-vr}

### フレーム {#frames}

```verum
public type World       is { id: Text };
public type KripkeEdge  is { from: World, to: World };
public type KripkeFrame is { worlds: List<World>, edges: List<KripkeEdge> };

// スマートコンストラクタ
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke フレーム**は、可能世界の集合と二項の到達可能性関係の組です。様相論理式は**ある世界において**評価されます。

### 付値 {#valuations}

```verum
public type WorldFact  is { world_id: Text, atom: Text, truth: Bool };
public type Valuation  is { facts: List<WorldFact> };

public fn world_fact(w: &World, atom: Text, truth: Bool) -> WorldFact;
public fn valuation(facts: List<WorldFact>) -> Valuation;
public fn lookup(v: &Valuation, w: &World, atom: &Text) -> Bool;
```

特定の世界における原子命題に真理値を割り当てるには `world_fact` を使用します。存在しない事実は `false` として評価されます。

### 論理式 {#formulas}

```verum
public type ModalForm is
    | True
    | False
    | Atom    { name: Text }                               // 原子命題 p
    | Not     { inner: Heap<ModalForm> }                   // ¬φ
    | And     { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Or      { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Implies { left: Heap<ModalForm>, right: Heap<ModalForm> }
    | Box     { inner: Heap<ModalForm> }                   // □φ — 必然的に
    | Diamond { inner: Heap<ModalForm> };                  // ◇φ — 可能的に

// スマートコンストラクタ — 子要素を Heap<ModalForm> でラップ
public fn modal_atom(name: Text) -> ModalForm;
public fn modal_not(inner: ModalForm) -> ModalForm;
public fn modal_and(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_or(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_implies(a: ModalForm, b: ModalForm) -> ModalForm;
public fn modal_box(inner: ModalForm) -> ModalForm;
public fn modal_diamond(inner: ModalForm) -> ModalForm;
```

### 評価 {#evaluation}

```verum
public fn evaluate(
    formula: &ModalForm,
    f:       &KripkeFrame,
    v:       &Valuation,
    w:       &World,
) -> Bool;
```

- `□φ` は、`w` から到達可能な**すべての**世界で φ が真であるとき、かつそのときに限り `w` で真になります。
- `◇φ` は、`w` から到達可能な**いずれかの**世界で φ が真であるとき、かつそのときに限り `w` で真になります。

### フレームクラス {#frame-classes}

| クラス | 公理 | 到達可能性制約 |
|--------|------|----------------|
| K | （なし） | 制約なし — 基本様相論理。 |
| T | □p → p | 反射的 — すべての世界が自身に到達可能。 |
| B | p → □◇p | 対称的。 |
| 4 | □p → □□p | 推移的。S4 = T + 4。 |
| 5 | ◇p → □◇p | ユークリッド的。 |
| S5 | (T + B + 4) | 同値関係 — 普遍的。 |

Verum のケイパビリティ検証器は、単調に増加する証拠に関する推論に **S4** を使用します。

### 使用例 {#example}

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

## 線形論理 — `linear.vr` {#linear-logic-linear-vr}

### 結合子 {#connectives}

```verum
type LinForm is
    | Atom     { name: Text }                                          // 原子命題
    | MTensor  { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊗ B   — 乗法連言（`math.tensor.Tensor` との衝突を避けるため "MTensor"）
    | Par      { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⅋ B   — 乗法選言
    | With     { left: Heap<LinForm>, right: Heap<LinForm> }           // A & B   — 加法連言（「一方を選択」）
    | Plus     { left: Heap<LinForm>, right: Heap<LinForm> }           // A ⊕ B   — 加法選言（「いずれか一方」）
    | OfCourse { inner: Heap<LinForm> }                                // !A      — 指数様相（再利用可能）
    | WhyNot   { inner: Heap<LinForm> }                                // ?A      — 指数様相の双対
    | One                                                               // 1       — 乗法単位元
    | Bottom                                                            // ⊥       — ⅋ の単位元
    | Top                                                               // ⊤       — & の単位元
    | Zero                                                              // 0       — ⊕ の単位元
    | Dual     { inner: Heap<LinForm> };                               // A^⊥     — 対合的否定
```

---

## スマートコンストラクタ {#smart-constructors}

```verum
lin_atom(name: Text) -> LinForm

lin_tensor(a: LinForm, b: LinForm) -> LinForm
lin_par(a: LinForm, b: LinForm) -> LinForm
lin_with(a: LinForm, b: LinForm) -> LinForm
lin_plus(a: LinForm, b: LinForm) -> LinForm

lin_of_course(a: LinForm) -> LinForm
lin_why_not(a: LinForm) -> LinForm

lin_dual(a: LinForm) -> LinForm

// 導出結合子
lin_lolli(a: LinForm, b: LinForm) -> LinForm
    // A ⊸ B := A^⊥ ⅋ B  （線形含意）
```

---

## 述語 {#predicates}

```verum
public fn is_unrestricted(f: LinForm) -> Bool;
    // f が !A の形であるとき、かつそのときに限り true — 自由に複製可能

public fn is_weakenable(f: LinForm) -> Bool;
    // f が !A の形であるとき、かつそのときに限り true — 自由に破棄可能
```

命題はデフォルトで**線形**（ちょうど 1 回だけ使用しなければならない）です。`!` / `?` 様相はこの制約を緩和します。
- `!A` は常に再利用可能かつ破棄可能です。
- `?A` はその双対 —「約束（promise）」側を表します。

---

## ド・モルガンの双対性 {#de-morgan-dualities}

線形論理には `(·)^⊥` による完全な双対性があります。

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

## NNF 正規化器と構造ユーティリティ {#nnf-normaliser-structural-utilities}

```verum
public fn lin_to_nnf(f: LinForm) -> LinForm;
public fn lin_is_nnf(f: LinForm) -> Bool;
public fn lin_eq(a: LinForm, b: LinForm) -> Bool;
public fn lin_size(f: LinForm) -> Int;
public fn lin_atom_count(f: LinForm) -> Int;
```

- `lin_to_nnf` はすべての論理式を**否定標準形（negation-normal form）**へ書き換えます — すべての `Dual` コンストラクタは `Atom` のみをラップし、それ以外のすべての結合子は正（非双対化）の引数で現れます。この関数は上記のド・モルガン則／対合則の書き換えを適用します。べき等性を満たします：`lin_to_nnf(lin_to_nnf(g))` ≡ `lin_to_nnf(g)`。
- `lin_is_nnf` は事後条件述語です。
- `lin_eq` はコンストラクタ木上の**構造的**等価性です（`LinForm` には束縛子がありません）。意味的等価性を判定するには、先に両辺を `lin_to_nnf` で正規化してください。
- `lin_size` は非葉結合子の数を数えます（各二項結合子は 1、各単項様相は 1、原子命題／単位元は 0）。証明探索の停止性メトリックとして使用します。
- `lin_atom_count` — `Atom` の葉の数です。

```verum
let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
let g = lin_to_nnf(f);
// g ≡ lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B")))
assert(lin_is_nnf(g));
```

## フレーム妥当性と公理対応述語（Kripke） {#frame-validity-axiom-correspondence-predicates-kripke}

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

各呼び出しは論理式とモデルを借用するため、同じ論理式を複数の世界で検査したり、他の論理式と比較したりできます。構造的等価性は演算子、原子命題、順序付きの子要素を比較します。意味的等価性は、与えられたモデル内のすべての世界における真理値を検査します。

`valid_in_frame` は各世界ごとの `evaluate` を、フレームレベルの「すべての世界で成り立つ」という判断へ持ち上げます。5 つのフレーム性質述語は上の表の様相公理に対応しています — `is_reflexive(f) && is_transitive(f) && is_symmetric(f)` を検査することが、`evaluate` から「このフレームは S5 モデルである」ことへの橋渡しになります。

---

## Verum の型システムとの接続 {#connection-to-verum-s-type-system}

- **アフィン型**（`type affine T is …`）は、`!` / `?` 様相を持たないが弱化（破棄可能）を持つ命題に対応します。
- **線形型**（`type linear T is …`）は、厳密な線形命題（ちょうど 1 回）に対応します。
- **セッション型**は線形論理の命題として符号化されます — `Send` は `!`、`Recv` は `?`、`Offer` は `&`、`Select` は `⊕` になります。
- **コンテキストケイパビリティ**（`Database with [Read]`）は、線形論理の `&` が誘導する部分集合順序を使用します。

---

## 使用例 {#example-1}

```verum
// 読み取りまたは書き込みのいずれか一方のみ、1 回だけ行えるリソース
let read_or_write = lin_with(
    lin_atom("ReadDB"),
    lin_atom("WriteDB"),
);

// Verum における次の表現と等価:
//   Database with [Read] & Database with [Write]

// その双対:
let req = lin_dual(read_or_write);
// = ReadDB^⊥ ⊕ WriteDB^⊥  — 「読み取り要求または書き込み要求のいずれかに応じる約束」
```

---

## 関連項目 {#see-also}

- **[concurrency → セッション型](/ja/docs/stdlib/concurrency#session-types-session-vr)** — チャネルプロトコルの線形論理による解釈。
- **[言語仕様 → 型 → アフィン型](/ja/docs/language/types#affine-types)** — ユーザーレベルの `affine` / `linear` 修飾子。
