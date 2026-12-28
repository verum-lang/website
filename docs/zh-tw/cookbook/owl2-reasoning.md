---
title: "OWL 2 推理 — 分類、一致性、包含關係"
description: "在 Verum 中建構一個小型 Pizza 風格本體論。對階層進行分類、檢查一致性、查詢包含關係 — 全數源自可信核心會重新驗證的同一份原始碼。"
locale: "zh-tw"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/zh-tw/docs/cookbook/owl2-reasoning"
---

# OWL 2 推理 — Pizza 本體論端對端範例 {#owl-2-reasoning-pizza-ontology-end-to-end}

本實戰範例將以一個具體的小型本體論展示完整的 OWL 2 堆疊 — 它是 Protégé / Pellet / HermiT 使用者從訓練教材中熟知的 Manchester Pizza Ontology 在 Verum 中的對應版本。整個本體論可放進單一檔案中，透過 `verum audit --owl2-classify` 執行後可產出類別階層，並由 `@verify(formal)` 用於下游推理。

關於底層框架請參閱 **[驗證 → OWL 2 整合](/zh-tw/docs/verification/owl2)**；關於完整的屬性家族請參閱 **[stdlib → 理論互通](/zh-tw/docs/stdlib/theory-interop)**。

## 快速入門 {#quick-start}

宣告帶有 OWL 2 註記的領域類別（`@owl2_class`、`@owl2_subclass_of`），並在 `fn main()` 中針對具體執行個體執行領域述詞：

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

## OWL 2 屬性摘要 {#owl2-attribute-summary}

| 屬性 | 目標 | 意義 |
|---|---|---|
| `@owl2_class` | `type` 宣告 | 在本體論中宣告具名 OWL 2 類別 |
| `@owl2_subclass_of(Parent)` | `type` 宣告 | 斷言類別包含關係（`SubClassOf(Child, Parent)`） |
| `@owl2_disjoint_with([Other, ...])` | `type` 宣告 | 斷言彼此互斥不相交（`DisjointClasses`） |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` 宣告 | 宣告具定義域、值域及代數特徵（`Functional`、`InverseFunctional`、`Transitive`、`Symmetric` 等）的物件／資料屬性 |
| `@owl2_has_key([...])` | `type` 宣告 | 宣告依據屬性值識別執行個體的 OWL 2 鍵值公理 |

## 1. 本體論定義 {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// 類別階層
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
// 不相交性（Disjointness）
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// 屬性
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
// 識別鍵
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. 執行分類器 {#2-run-the-classifier}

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

`Margherita` 的祖先閉包同時包含了 `VegetarianPizza` **與** `CheesyPizza`，因為兩者皆被宣告為直接父類別 — 分類器會以決定性順序（採用 `BTreeMap` / `BTreeSet` 排序，以利 CI 產生穩定差異）走訪遞移閉包。若要取得機器可讀的輸出，請傳入 `--format json`。

## 3. 一致性檢查 {#3-consistency-check}

若出現不相交／子類別違反或子類別循環，`verum audit --owl2-classify` 會直接失敗。例如，若某個類別同時宣告自己為 `VegetarianPizza` 的子類別，又宣告與其不相交：

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

⋯分類器會標記此不一致性並以非零代碼結束：

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

同一道圖遍歷 Pass 會同時檢查遞移子類別鏈（例如 `A ⊑ B ⊑ C` 且 `A` 與 `C` 不相交）以及子類別循環（`A ⊑* A`）。此過程不會產生任何執行期檢查程式碼。

## 4. 包含關係查詢 {#4-subsumption-query}

因為 Verum 中的 `x is Ident` 屬於模式比對（因此記錄型別上的未限定識別字會繫結變數，而非測試名目上的 OWL 2 類別成員資格），請透過明確述詞或和型別（sum-type）變體來表達 OWL 2 類別檢查：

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

`@verify(formal)` 的證畢（discharge）過程會參考 OWL 2 框架公理（即 `subClassOf` / `disjointClasses` 的 SMT 編碼）以及 Verum 的值層級型別檢查器。

## 5. 在有限領域上使用 count_o {#5-counto-on-a-finite-domain}

當論域（universe）規模小且明確已知時，`count_o` 會在驗證時期執行：

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2（margherita + four_cheese）
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int` 要求在呼叫點提供有限領域見證（`pizzas`）— 依據 W3C §5.6，OWL 2 直接語意（Direct Semantics）採用開放世界假設（open-world），因此 Verum 不會隱含地封閉論域來執行基數（cardinality）推理。當缺少見證應明確失敗並回報 `E_OWL2_UNBOUNDED_COUNT` 時，請使用同一模組中的 `assert_finite_domain`。

針對無界查詢，`count_o_unbounded` 會回傳 `Maybe.None` 並以 `E_OWL2_UNBOUNDED_COUNT` 作為診斷訊息 — **除非**外層的精化型別攜帶了明確的基數上界（例如 `{x : Int | x ≤ K ∧ x = count_o(_, P)}`），在該情況下，驗證器會分派給 SMT 有限模型搜尋（Finite Model Finding），並從找到的有限模型中還原出計數值。關於分派器契約與四種變體結果（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`），請參閱 [驗證 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)。

## 6. 與 Protégé / HermiT / Pellet 雙向轉換 {#6-round-trip-with-protégé-hermit-pellet}

專案的 `@owl2_*` 宣告可以匯出為 OWL 2 Functional-Style Syntax（預設輸出路徑為 `certificates/owl2-fs/export.ofn`；可傳入 `-o` 指定檔案路徑）：

```bash
verum export --to owl2-fs -o pizza.ofn
```

產出的 `pizza.ofn` 可直接由 Protégé、HermiT、Pellet、ELK、FaCT++、Konclude 等所有支援 OWL 2 FS 的推理器讀取。反向匯入同樣對稱（預設輸出為 `<input>.vr`，或可傳入 `-o`）：

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

重新匯入之後，請執行 `verum audit --owl2-classify`（可選擇加上 `--format json`）以驗證分類階層與一致性檢查皆相符，並執行 `verum audit --framework-axioms` 列出專案對 `@framework(owl2_fs, ...)` 的相依範圍。

## 7. 交叉參考 {#7-cross-references}

- **[驗證 → OWL 2 整合](/zh-tw/docs/verification/owl2)** — 完整的框架公理套件與 DS2HOL-1 轉譯。
- **[驗證 → 框架公理](/zh-tw/docs/verification/framework-axioms)** — `owl2_fs` 所參與之 `core/math/frameworks/` 下的標準程式庫框架公理清冊。
- **[stdlib → 理論互通](/zh-tw/docs/stdlib/theory-interop)** — `bridges/owl2_to_htt.vr` 跨框架轉譯。
- **[實戰範例 → CLI 工具](/zh-tw/docs/cookbook/cli-tool)** — 將 Verum 應用程式封裝為 CLI 執行檔。
