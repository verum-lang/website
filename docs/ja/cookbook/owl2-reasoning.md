---
title: "OWL 2 推論 — 分類・整合性・包摂"
description: "Verum で記述する小規模な Pizza 風オントロジ。階層の分類、整合性チェック、包摂クエリまでを、信頼カーネルが再検証する同一のソースから実行します。"
locale: "ja"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
slug: "/ja/docs/cookbook/owl2-reasoning"
---

# OWL 2 推論 — Pizza オントロジのエンドツーエンド {#owl-2-reasoning-pizza-ontology-end-to-end}

このレシピでは、小さな具体的なオントロジ（Protégé / Pellet / HermiT ユーザーが教材でお馴染みの Manchester Pizza Ontology の Verum 版）に対して、OWL 2 スタック全体を示します。このオントロジは 1 つのファイルに収まり、`verum audit --owl2-classify` を通してクラス階層を生成し、下流の推論では `@verify(formal)` によって利用されます。

基盤となるフレームワークについては
**[検証 → OWL 2 統合](/ja/docs/verification/owl2)** を、属性ファミリー全体については
**[stdlib → 理論間相互運用](/ja/docs/stdlib/theory-interop)** を参照してください。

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
public fn has_topping(p: Pizza, t: Topping) -> Bool { ... }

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
$ verum audit --owl2-classify
        --> Computing OWL 2 classification hierarchy

  ▸ Classes (with full ancestor closure)
    · Food
    · Pizza            ⊑ Food
    · VegetarianPizza  ⊑ Pizza, Food
    · CheesyPizza      ⊑ Pizza, Food
    · Margherita       ⊑ VegetarianPizza, CheesyPizza, Pizza, Food
    · MeatPizza        ⊑ Pizza, Food
    · Topping
    · VegetarianTopping ⊑ Topping
    · MeatTopping      ⊑ Topping
    · NamedThing       (key: [name])

  ▸ Disjointness pairs
    · MeatPizza        ⊥ VegetarianPizza
    · MeatTopping      ⊥ VegetarianTopping

  ▸ Object properties
    · has_topping  Pizza → Topping  [InverseFunctional]

  10 classes  ·  1 property  ·  2 disjointness pairs
  graph audit: load-bearing
```

`Margherita` の祖先閉包には `VegetarianPizza` *および* `CheesyPizza` の両方が含まれています。どちらも直接の親として宣言されたためです。分類器は推移閉包を決定論的に走査します（CI で差分が見やすいよう BTreeSet 順）。

## 3. 整合性チェック {#3-consistency-check}

整合性違反はコンパイル時に検出されます。以下を追加すると：

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

…監査は次のエラーを報告します：

```text
error[ATS-V-AP-023]: framework-axiom collision
  --> Paradox.vr:1
   |
   | Paradox is declared as subclass of both MeatPizza and
   | VegetarianPizza, which are explicitly Disjoint.
   | The class extension would be empty under any model that
   | satisfies the disjointness assertion, contradicting the
   | implicit non-emptiness of any declared class.
   |
help: drop one of the parent declarations or remove the
      DisjointClasses assertion if both pizza kinds are
      meant to overlap.
```

この違反は [`AP-023 FoundationForgery`](/ja/docs/architecture-types/anti-patterns/articulation#ap-023) によって捕捉され、実行時チェックは生成されません。

## 4. 包摂クエリ {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

`@verify(formal)` による証明解消（discharge）は、OWL 2 フレームワーク公理（`subClassOf` / `disjointClasses` の SMT エンコーディング）と Verum の値レベル型チェッカーを参照します。事後条件 `result == true => p is VegetarianPizza` は、`VegetarianPizza ⊏ Pizza` がフレームワーク公理パッケージに含まれているため SMT 層によって受理されます。証明はわずか 2 行のクラス階層ルックアップです。

## 5. 有限ドメイン上の `count_o` {#5-counto-on-a-finite-domain}

宇宙が小さく明示的である場合、`count_o` は検証時に実行されます：

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

呼び出し箇所では証人（`pizzas`）が必須です。OWL 2 Direct Semantics は W3C §5.6 に従いオープンワールドであるため、Verum は基数推論のために暗黙的に宇宙を閉じることはしません。

非有界クエリに対して `count_o_unbounded` は診断 `E_OWL2_UNBOUNDED_COUNT` とともに `Maybe.None` を返します。ただし、周囲の篩型に明示的な基数上限（例：`{x : Int | x ≤ K ∧ x = count_o(_, P)}`）がある場合は例外で、検証器は SMT Finite Model Finding にディスパッチし、発見された有限モデルから個数を復元します。ディスパッチャの契約と 4 バリアントの結果（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`）については
[検証 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity) を参照してください。

## 6. Protégé / HermiT / Pellet との往復変換 {#6-round-trip-with-protégé-hermit-pellet}

同じソースから OWL 2 Functional-Style Syntax へエクスポートできます：

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

出力された `pizza.ofn` は、Protégé、HermiT、Pellet、ELK、FaCT++、Konclude など、OWL 2 FS をサポートするあらゆる推論器で利用できます。逆方向のインポートも対称です：

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

往復変換（ラウンドトリップ）の同一性は、監査時に `verum audit --round-trip --by-lineage owl2_fs` によって検証されます。忠実な往復変換はツール間の推論一致における健全性の前提であり、監査クロニクルがオントロジごとに判定を記録します。

## 7. 相互参照 {#7-cross-references}

- **[検証 → OWL 2 統合](/ja/docs/verification/owl2)** —
  完全なフレームワーク公理パッケージ + DS2HOL-1 変換。
- **[検証 → フレームワーク公理](/ja/docs/verification/framework-axioms)**
  — `owl2_fs` が参加する 11 パッケージ / 71 公理のインベントリ。
- **[stdlib → 理論間相互運用](/ja/docs/stdlib/theory-interop)** —
  `bridges/owl2_to_htt.vr` フレームワーク間変換。
- **[ATS-V → AP-023 FoundationForgery](/ja/docs/architecture-types/anti-patterns/articulation#ap-023)**
  — このレシピが実演する整合性違反。
- **[クックブック → CLI ツール](/ja/docs/cookbook/cli-tool)** — Verum アプリを CLI バイナリとしてパッケージングする。
