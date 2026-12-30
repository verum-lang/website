---
sidebar_position: 6
title: "logic — 様相・線形・分離論理"
description: "様相論理（Kripke）、線形論理、および分離論理 — セッション型、ケイパビリティ、アフィン修飾子、およびヒープ形状推論の基盤となるメタ理論です。"
status: partial
status_detail: "core-tests/logic/linear はインタプリタ下で安定（stable）しています。core-tests/logic/kripke および core-tests/logic/separation は部分的なインタプリタカバレッジを持ちます。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/logic"
canonicalSha256: "9f6bde067f14e3fc"
slug: "/ja/docs/stdlib/logic"
---

# `core.logic` — 様相論理・線形論理・分離論理 {#core-logic-modal-and-linear-logic}

Verum のメタ理論として用いられる 3 つの論理体系の項代数です。

- **Kripke 様相論理**（`kripke.vr`）— 可能世界、到達可能性、`□ / ◇` 様相。状態依存の性質に関する推論や、セキュリティ／ケイパビリティ検証器で使用されます。
- **線形論理**（`linear.vr`）— 乗法・加法・指数結合子。線形性解析、セッション型、アフィン／線形修飾子で使用されます。
- **分離論理**（`separation.vr`）— ヒープ形状の命題、分離連言、ホーア三つ組、および状態を持つ検証向けのヒープケイパビリティ階層。

ほとんどのユーザーコードがこのモジュールを直接インポートすることはありません。これらのモジュールが存在するのは、Verum のコンパイラが依拠する*仕様*そのものを Verum で表現してコンパイラで証明可能にし、さらにこれらの体系について推論したい証明重視のユーザーコードからも利用できるようにするためです。

| ファイル | 内容 |
|----------|------|
| `kripke.vr` | `World`、`KripkeEdge`、`KripkeFrame`、`ModalForm`、`WorldFact`、`Valuation`、`evaluate`、フレーム述語、グラフビューヘルパー |
| `linear.vr` | `LinForm`、スマートコンストラクタ、構造述語、NNF 正規化器、構造ユーティリティ |
| `separation.vr` | `HeapPredicate`、`HoareTriple`、`Capability`、スマートコンストラクタ、分類述語 |

### ロジックサブモジュールの選択 {#choosing-a-logic}

| サブモジュール | 結合子／コアオブジェクト | Verum における主な用途 |
|---|---|---|
| `core.logic.kripke` | `World`, `KripkeFrame`, `□` (`modal_box`), `◇` (`modal_diamond`) | 状態依存の性質、ケイパビリティの到達可能性、様相フレーム公理 |
| `core.logic.linear` | `LinForm` (`⊗`, `⅋`, `&`, `⊕`, `!`, `?`, 線形否定) | リソース消費、`affine`/`linear` 推論、セッション型 |
| `core.logic.separation` | `HeapPredicate` (`emp`, `↦`, `∗`), `HoareTriple`, `Capability` | 非交なヒープフットプリント、ポインタ所有権、状態付き検証 |

## クイックスタート {#quick-start}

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

## Kripke 意味論 — `kripke.vr` {#kripke-semantics-kripke-vr}

### フレーム {#frames}

```verum
public type World       is { public id: Text };
public type KripkeEdge  is { public from: World, public to: World };
public type KripkeFrame is { public worlds: List<World>, public edges: List<KripkeEdge> };

// スマートコンストラクタ
public fn world(id: Text) -> World;
public fn edge(from: World, to: World) -> KripkeEdge;
public fn frame(worlds: List<World>, edges: List<KripkeEdge>) -> KripkeFrame;
public fn accessible(f: &KripkeFrame, w: &World) -> List<World>;
```

**Kripke フレーム**は、可能世界の集合と二項の到達可能性関係の組です。`World`、`KripkeEdge`、および `KripkeFrame` はいずれも `Clone` を実装します。様相論理式は**ある世界において**評価されます。このモジュールでは、Kripke エッジを `core.collections.graph.Edge<World, ()>` へ射影するグラフビュー変換ヘルパー（`kripke_edge_to_graph`、`kripke_edges_as_graph`、`kripke_out_edges`）も提供しています。

### 付値 {#valuations}

```verum
public type WorldFact  is { public world_id: Text, public atom: Text, public truth: Bool };
public type Valuation  is { public facts: List<WorldFact> };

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
    | Atom    { public name: Text }                               // 原子命題 p
    | Not     { public inner: Heap<ModalForm> }                   // ¬φ
    | And     { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Or      { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Implies { public left: Heap<ModalForm>, public right: Heap<ModalForm> }
    | Box     { public inner: Heap<ModalForm> }                   // □φ — 必然的に
    | Diamond { public inner: Heap<ModalForm> };                  // ◇φ — 可能的に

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
| D | □p → ◇p | 系列的（シリアル）— すべての世界が少なくとも 1 つの世界に到達可能。 |
| T | □p → p | 反射的 — すべての世界が自身に到達可能。 |
| B | p → □◇p | 対称的。 |
| 4 | □p → □□p | 推移的。S4 = T + 4。 |
| 5 | ◇p → □◇p | ユークリッド的。 |
| S5 | (T + B + 4) | 同値関係 — 普遍的。 |

Verum のケイパビリティ検証器は、単調に増加する証拠に関する推論に **S4** を使用します。

### 使用例 {#example}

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

## 線形論理 — `linear.vr` {#linear-logic-linear-vr}

### 結合子 {#connectives}

```verum
public type LinForm is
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
public fn lin_atom(name: Text) -> LinForm;

public fn lin_tensor(a: LinForm, b: LinForm) -> LinForm;
public fn lin_par(a: LinForm, b: LinForm) -> LinForm;
public fn lin_with(a: LinForm, b: LinForm) -> LinForm;
public fn lin_plus(a: LinForm, b: LinForm) -> LinForm;

public fn lin_of_course(a: LinForm) -> LinForm;
public fn lin_why_not(a: LinForm) -> LinForm;

public fn lin_dual(a: LinForm) -> LinForm;

// 導出結合子: A ⊸ B := A^⊥ ⅋ B（線形含意）
public fn lin_lolli(a: LinForm, b: LinForm) -> LinForm;
```

---

## 述語 {#predicates}

```verum
// f が OfCourse (!A)、WhyNot (?A)、または Top (⊤) のとき、かつそのときに限り true —
// 古典線形論理において弱化と縮約の両方を許容します。
public fn is_unrestricted(f: LinForm) -> Bool;

// is_unrestricted(f) に委譲し、同じ 3 つの形式を判定します。
public fn is_weakenable(f: LinForm) -> Bool;
```

命題はデフォルトで**線形**（ちょうど 1 回だけ使用しなければならない）です。`core.logic.linear` では、`is_unrestricted` と `is_weakenable` はともに次の 3 つの形式に対して `true` を返します。
- `!A`（`OfCourse`）— 弱化と縮約を許容する指数様相。
- `?A`（`WhyNot`）— 弱化と縮約を許容する双対指数様相。
- `⊤`（`Top`）— 周囲の任意のコンテキストを吸収する加法真理。

`One`（`1`）、`Bottom`（`⊥`）、`Zero`（`0`）、裸の原子命題、およびその他のすべての結合子は `false` を返します。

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
mount core.logic.linear.{
    lin_atom, lin_tensor, lin_dual, lin_to_nnf, lin_is_nnf,
};

fn main() {
    let f = lin_dual(lin_tensor(lin_atom("A"), lin_atom("B")));
    let g = lin_to_nnf(f);
    // g は lin_par(lin_dual(lin_atom("A")), lin_dual(lin_atom("B"))) と等しい
    assert(lin_is_nnf(g));
}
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

`evaluate`、`valid_in_frame`、`semantically_equivalent` は論理式とモデルを借用（`&KripkeFrame`、`&Valuation`、`&ModalForm`）するため、同じ論理式を複数の世界で検査したり、他の論理式と比較したりできます。構造的等価性（`ModalForm` 上の `PartialEq` / `Eq`）は演算子、原子命題、順序付きの子要素を比較します。意味的等価性は、与えられたモデル内のすべての世界における真理値を検査します。

`valid_in_frame` は各世界ごとの `evaluate` を、フレームレベルの「すべての世界で成り立つ」という判断へ持ち上げます。フレーム性質述語（`is_serial`、`is_reflexive`、`is_transitive`、`is_symmetric`、`is_euclidean`、`is_s5`）は `KripkeFrame` を値渡しで受け取り、上の表の様相公理に対応しています — `is_s5(f)`（反射的、推移的、かつ対称的）を検査することで S5 モデルを判定できます。

---

## 分離論理 — `separation.vr` {#separation-logic-separation-vr}

`core.logic.separation` は、ヒープ形状に関する推論のための命題サーフェスを提供します：空ヒープ（`emp`）、単一ポインタ参照（`addr ↦ value`）、分離連言（`P ∗ Q`）、ヒープ安定連言（`P ∧ Q`）、純粋命題、名前付き述語、ホーア三つ組、およびヒープケイパビリティ階層です。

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

- `can_read` は `Read`、`Write`、`Own` に対して `true` を返し、`NoCap` に対して `false` を返します。`can_write` は `Write` と `Own` に対してのみ `true` を返します。
- `is_pure` は `HeapPredicate.Pure` に対して `true` を返し、`HeapPredicate.And` に対しては両辺の連言項がともに純粋である場合に再帰的に `true` を返します。
- `linear_to_separation` は現在スタブであり、常に `Maybe.None` を返します。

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

## Verum の型システムとの接続 {#connection-to-verum-s-type-system}

- **アフィン型**（`type affine T is …`）は、`!` / `?` 様相を持たないが弱化（破棄可能）を持つ命題に対応します。
- **線形型**（`type linear T is …`）は、厳密な線形命題（ちょうど 1 回）に対応します。
- **セッション型**は線形論理の命題として符号化されます — `Send` は `!`、`Recv` は `?`、`Offer` は `&`、`Select` は `⊕` になります。
- **コンテキストケイパビリティ**（`Database with [Read]`）は、線形論理の `&` が誘導する部分集合順序を使用します。

---

## 使用例 {#example-1}

```verum
mount core.logic.linear.{lin_atom, lin_with, lin_dual};

fn main() {
    // 読み取りまたは書き込みのいずれか一方のみ、1 回だけ行えるリソース
    let read_or_write = lin_with(
        lin_atom("ReadDB"),
        lin_atom("WriteDB"),
    );

    // Verum における次の表現と等価:
    //   Database with [Read] & Database with [Write]

    // その双対: ReadDB^⊥ ⊕ WriteDB^⊥
    // （「読み取り要求または書き込み要求のいずれかに応じる約束」）
    let _req = lin_dual(read_or_write);
}
```

---

## 関連項目 {#see-also}

- **[concurrency → セッション型](/ja/docs/stdlib/concurrency#session-types-session-vr)** — チャネルプロトコルの線形論理による解釈。
- **[言語仕様 → 型 → アフィン型](/ja/docs/language/types#affine-types)** — ユーザーレベルの `affine` / `linear` 修飾子。
