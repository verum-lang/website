---
title: "OWL 2 推論 — 分類・整合性・包摂"
description: "Verum で記述する小規模な Pizza 風オントロジ。階層の分類、整合性チェック、包摂クエリまでを、信頼カーネルが再検証する同一のソースから実行します。"
locale: "ja"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/ja/docs/cookbook/owl2-reasoning"
---

# OWL 2 推論 — Pizza オントロジのエンドツーエンド {#owl-2-reasoning-pizza-ontology-end-to-end}

このレシピでは、小さな具体的なオントロジ（Protégé / Pellet / HermiT ユーザーが教材でお馴染みの Manchester Pizza Ontology の Verum 版）に対して、OWL 2 スタック全体を示します。このオントロジは 1 つのファイルに収まり、`verum audit --owl2-classify` を通してクラス階層を生成し、下流の推論では `@verify(formal)` によって利用されます。

基盤となるフレームワークについては
**[検証 → OWL 2 統合](/ja/docs/verification/owl2)** を、属性ファミリー全体については
**[stdlib → 理論間相互運用](/ja/docs/stdlib/theory-interop)** を参照してください。

## クイックスタート {#quick-start}

OWL 2 アノテーション付きのドメインクラス（`@owl2_class`、`@owl2_subclass_of`）を宣言し、`fn main()` 内で具体的なインスタンスに対してドメイン述語を実行します：

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## OWL 2 属性の概要 {#owl2-attribute-summary}

| 属性 | 対象 | 意味 |
|---|---|---|
| `@owl2_class` | `type` 宣言 | オントロジ内で OWL 2 の名前付きクラスを宣言します |
| `@owl2_subclass_of(Parent)` | `type` 宣言 | クラスの包摂関係（`SubClassOf(Child, Parent)`）を表明します |
| `@owl2_disjoint_with([Other, ...])` | `type` 宣言 | 相互に素であること（`DisjointClasses`）を表明します |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` 宣言 | 定義域（domain）、値域（range）、および代数的特性（`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …）を持つオブジェクト／データプロパティを宣言します |
| `@owl2_has_key([...])` | `type` 宣言 | プロパティ値によってインスタンスを識別する OWL 2 キー公理を宣言します |

## 1. オントロジ {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// クラス階層
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// 互いに素（Disjointness）
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// プロパティ
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// 識別キー
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. 分類器を実行する {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

`Margherita` の祖先閉包には `VegetarianPizza` *および* `CheesyPizza` の両方が含まれています。どちらも直接の親として宣言されたためです。分類器は推移閉包を決定論的に走査します（CI で差分が見やすいよう `BTreeMap` / `BTreeSet` 順）。機械可読な出力には `--format json` を指定してください。

## 3. 整合性チェック {#3-consistency-check}

互いに素／サブクラス違反やサブクラス循環があると、`verum audit --owl2-classify` は直接失敗します。たとえば、あるクラスが自身を `VegetarianPizza` のサブクラスであり、かつ `VegetarianPizza` と互いに素であると宣言した場合：

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

…分類器は不整合を報告し、非ゼロの終了コードで終了します：

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

同じグラフパスでは、推移的なサブクラス連鎖（たとえば `A` と `C` が互いに素なときの `A ⊑ B ⊑ C`）やサブクラス循環（`A ⊑* A`）も検出されます。実行時チェックは生成されません。

## 4. 包摂クエリ {#4-subsumption-query}

Verum では `x is Ident` がパターンマッチとして扱われるため（レコード型に対する非修飾識別子は、公称型の OWL 2 クラス所属をテストするのではなく変数を束縛します）、OWL 2 クラス判定は明示的な述語または直和型バリアントを通じて表現してください：

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

`@verify(formal)` による証明解消（discharge）は、OWL 2 フレームワーク公理（`subClassOf` / `disjointClasses` の SMT エンコーディング）と Verum の値レベル型チェッカーを参照します。

## 5. 有限ドメイン上の `count_o` {#5-counto-on-a-finite-domain}

宇宙が小さく明示的である場合、`count_o` は検証時に実行されます：

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int` は呼び出し箇所で有限ドメインの証人（`pizzas`）を要求します。OWL 2 Direct Semantics は W3C §5.6 に従いオープンワールドであるため、Verum は基数推論のために暗黙的に宇宙を閉じることはしません。証人が欠けている場合に `E_OWL2_UNBOUNDED_COUNT` で明示的に失敗させたいときは、同じモジュールの `assert_finite_domain` を使用してください。

非有界クエリに対して `count_o_unbounded` は診断 `E_OWL2_UNBOUNDED_COUNT` とともに `Maybe.None` を返します。ただし、周囲の篩型に明示的な基数上限（例：`{x : Int | x ≤ K ∧ x = count_o(_, P)}`）がある場合は例外で、検証器は SMT Finite Model Finding にディスパッチし、発見された有限モデルから個数を復元します。ディスパッチャの契約と 4 バリアントの結果（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`）については
[検証 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity) を参照してください。

## 6. Protégé / HermiT / Pellet との往復変換 {#6-round-trip-with-protégé-hermit-pellet}

プロジェクト内の `@owl2_*` 宣言は OWL 2 Functional-Style Syntax へエクスポートできます（デフォルト出力パスは `certificates/owl2-fs/export.ofn`。出力先を指定するには `-o` を渡します）：

```bash
verum export --to owl2-fs -o pizza.ofn
```

出力された `pizza.ofn` は、Protégé、HermiT、Pellet、ELK、FaCT++、Konclude など、OWL 2 FS をサポートするあらゆる推論器で利用できます。逆方向のインポートも対称です（デフォルトは `<input>.vr`、または `-o` で指定）：

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

再インポート後は、`verum audit --owl2-classify`（必要に応じて `--format json` を併用）で分類階層と整合性チェックが一致することを確認し、`verum audit --framework-axioms` でプロジェクトの `@framework(owl2_fs, ...)` 依存範囲を列挙します。

## 7. 相互参照 {#7-cross-references}

- **[検証 → OWL 2 統合](/ja/docs/verification/owl2)** —
  完全なフレームワーク公理パッケージ + DS2HOL-1 変換。
- **[検証 → フレームワーク公理](/ja/docs/verification/framework-axioms)**
  — `owl2_fs` が参加する `core/math/frameworks/` 配下の標準ライブラリ・フレームワーク公理インベントリ。
- **[stdlib → 理論間相互運用](/ja/docs/stdlib/theory-interop)** —
  `bridges/owl2_to_htt.vr` フレームワーク間変換。
- **[クックブック → CLI ツール](/ja/docs/cookbook/cli-tool)** — Verum アプリを CLI バイナリとしてパッケージングする。
