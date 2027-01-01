---
sidebar_position: 13
title: "regions — Tofte-Talpin 區域演算"
description: "用於建立 Tofte-Talpin 生命週期、生命週期環境與區域集合模型的代數資料型別與逃逸檢查函式。"
status: partial
status_detail: "Ring 5（領域層）。core-tests/security/regions 已在直譯器下通過；執行期世代區域池位於 core.mem.arena，且原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/zh-tw/docs/stdlib/security/regions"
---

# `core.security.regions` — 區域演算 {#core-security-regions-region-calculus}

**Ring 5（`domain`）— 代數 Tofte-Talpin 區域演算模型**

## 這個模組究竟是什麼？ {#what-is-this-module-really}

本模組**不是**一個執行期區域配置器，也**不是**編譯器的自動分析階段（pass）。它是一個獨立的**代數工具組**，由普通的 Verum 資料型別與純函式所組成，讓您能夠以程式化方式建立 Tofte-Talpin 生命週期、區域集合、生命週期環境以及逃逸健全性檢查的*模型*。

真正的執行期碰撞指標配置器（bump-pointer allocator）位於 **[`core.mem.arena`](/zh-tw/docs/stdlib/mem)**（`GenerationalArena`），而 Weft 的每請求區域記憶體池則位於 [`core.net.weft.arena_pool`](/zh-tw/docs/stdlib/net/weft/overview)（`ArenaPool`）。`core.security.regions` 則是搭配使用的代數模型——適合用於靜態分析工具、測試、DSL 以及將區域集合視為顯式數值來推論的自訂驗證工具。

### 兩種都被稱為「區域」的事物 {#two-things-that-both-get-called-regions}

| 概念 | 位置 | 本質 |
|---|---|---|
| **執行期世代記憶體池** | `core.mem.arena.GenerationalArena`、`core.net.weft.arena_pool.ArenaPool` | 一種即時的碰撞指標配置器，透過遞增世代數實現 O(1) 批次失效。於執行期使用。 |
| **區域演算模型** | `core.security.regions`（本模組） | 以一般執行期資料型別呈現的 Tofte-Talpin 代數：`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict` 與 `check_no_escape`。 |

如果您正在撰寫一般的應用程式碼，並需要一個基於記憶體池配置的 scoped 空間，請使用 [`core.mem.arena`](/zh-tw/docs/stdlib/mem) 或 [Weft 的 `arena_pool`](/zh-tw/docs/stdlib/net/weft/overview) 中的執行期配置器。

如果您正在建構靜態分析器、DSL 或測試框架，需要為帶區域型別的數值建立模型並顯式檢查逃逸條件，本模組即提供了所需的資料結構。

## 快速入門 {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // 呼叫端環境初始包含區域 ρ 與 σ，接著進入內層區域 τ。
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // 複合值同時相依於 ρ 與 τ。
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // 在 inner_env 內安全（τ 仍存活），但作為回傳至 outer_env 的值時會被拒絕。
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin 演算——30 秒快速回顧 {#tofte-talpin-calculus-30-second-refresher}

在區域演算中，每一次配置都會被標記上一個*區域*（region）名稱，且參考永遠不能比其目標所屬的區域存活更久。此經典演算最初由 Tofte 與 Talpin（1997）為 ML 語言提出，核心圍繞三個概念：

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ is deallocated here
```

1. **生命週期（Lifetimes）** — 區域的符號名稱（`ρ`、`σ` 等）。
2. **區域集合（Region sets）** — 某個型別所相依的區域集合。
3. **逃逸檢查（Escape check）** — 若一個回傳值的型別相依於區域 `ρ`，則僅當呼叫端的環境包含 `ρ` 時，該回傳值才算有效。

`core.security.regions` 將上述每個概念表示為普通的 Verum 型別。Verum 語言本身並**不**提供 `letregion` 語法或由編譯器強制執行的 `@lifetime` 區域分析階段；對 `check_no_escape` 的呼叫皆是由您的分析程式碼主動發出的顯式程式庫呼叫。

---

## API {#api}

所有四個記錄型別（`Lifetime`、`LifetimeSet`、`LifetimeEnv` 與 `LifetimeType`）以及 `EscapeVerdict.Escape` 皆將其欄位公開為 `public`，並同時提供下方的建構函式與集合操作輔助函式。

### 生命週期與區域集合 {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// 抽象區域——具名的生命週期。
public type Lifetime is { public name: Text };

/// 從名稱建構生命週期。
public fn region(name: Text) -> Lifetime;

/// 由 List<Lifetime> 支撐的區域集合。
/// `region_set_union` 與 `region_env_push` 會保留插入順序並依名稱去重。
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### 生命週期環境——「目前作用域中有哪些區域」 {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 將新區域推入作用域——模擬進入一個區域作用域。
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### 附帶生命週期的型別值 {#lifetime-typed-values}

```verum
/// 與其所相依之區域集合配對的型別。
/// `payload` 為可列印的表示字串（如 "List<Int>"、"Tree"），
/// 保留為 Text 以便此模型與受分析的型別系統保持無關性。
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### 逃逸檢查——健全性閘門 {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// 僅當該型別所相依的每一個區域皆存在於呼叫端環境中時，回傳 Ok。
/// Escape 會回報違規的區域，以及會將其帶離作用域的型別。
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

結合 `region_env_push` 與 `region_set_union`（如[快速入門](#quick-start)所示），即可模擬進入與離開巢狀作用域的過程，或是將乘積型別的區域集合計算為其各組成元件區域集合的聯集。

---

## 何時應該直接使用這個模組？ {#when-do-i-use-this-directly}

應用程式碼很少會直接呼叫 `core.security.regions`。合理的直接使用情境包括：

- **撰寫為區域逃逸建立模型的分析或驗證工具**——計算 `LifetimeType` 數值並查詢 `check_no_escape`。
- **實作在使用者空間追蹤抽象區域作用域的 DSL**。
- **教學或形式化方法研究**——在 Verum 中實驗 Tofte-Talpin 逃逸述詞。

對於日常基於記憶體池的 scoped 記憶體配置，請使用 [`core.mem.arena`](/zh-tw/docs/stdlib/mem)（`GenerationalArena`）或 [`core.net.weft.arena_pool`](/zh-tw/docs/stdlib/net/weft/overview)（`ArenaPool`）。

---

## 與 CBGR 及記憶體區域池的關係 {#relationship-to-cbgr-and-memory-arenas}

Verum 實際執行的記憶體安全紀律為 CBGR（基於權能與世代的參考）的三層參考模型加上執行期世代記憶體池——與此代數模組各自獨立：

| 機制 | 每次解參考成本 | 保證 |
|---|---|---|
| 預設 [CBGR](/zh-tw/docs/language/cbgr)（`&T`） | 設計預算 < 15 ns（實務上通常為 1–2 ns） | 跨任意生命週期的執行期世代 + 紀元（epoch）安全檢查 |
| 升級後的 `&checked T` | 0 ns | 經逃逸分析於編譯期證明的非逃逸保證 |
| 原始 `&unsafe T` | 0 ns | 由呼叫端保證安全；顯式的逃逸出口 |
| `core.mem.arena.GenerationalArena` | O(1) 批次重置 | 執行期受世代檢查保護的碰撞指標記憶體池 |
| `core.security.regions`（本模組） | 顯式呼叫 | 程式庫層級的 Tofte-Talpin 資料模型；編譯器不會隱式強制執行 |

諸如 `'a` 這類的生命週期標記雖可為了可讀性或程式碼遷移而在函式簽章中通過語法解析，但編譯器會將其捨棄，且不會觸發區域檢查。切勿依賴生命週期語法或 `core.security.regions` 型別本身來防止懸置參考——請仰賴 `&T`、`&checked T` 與世代記憶體池。

---

## 安全性角度——為何區域模組位於 `core.security` {#security-angle-why-regions-live-in-core-security}

Scoped 記憶體池與逃逸推論能解決一類反覆出現的記憶體重用洩漏問題：

1. **作用域區域性清除。** 重置每請求的 `GenerationalArena` 會推進其世代數，使過時的控制代碼在世代檢查時失敗，而不會讀取到另一個請求的記憶體。
2. **顯式逃逸模型化。** 建基於 `core.security.regions` 的工具可以在允許資料流通過之前，先檢查帶有請求作用域區域標籤的值是否會跨越進入生命週期更長的環境中。
3. **清晰的職責分離。** 執行期記憶體池負責配置與失效管理；`core.security.regions` 則與 [`core.security.labels`](/zh-tw/docs/stdlib/security/labels) 並列，提供抽象的逃逸述詞。

---

## 檔案配置 {#file-layout}

| 檔案 | 職責 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 代數模型（`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict`、`check_no_escape`） |

## 相關模組 {#related-modules}

- [`core.mem.arena`](/zh-tw/docs/stdlib/mem) — 執行期碰撞指標配置器（`GenerationalArena`）。
- [`core.net.weft.arena_pool`](/zh-tw/docs/stdlib/net/weft/overview) — 建基於 `GenerationalArena` 之上的每請求記憶體池。
- [`labels`](/zh-tw/docs/stdlib/security/labels) — 執行期分類標籤與顯式資料流比較，與記憶體區域各自獨立。
- [`language/cbgr`](/zh-tw/docs/language/cbgr) — 三層參考安全模型。

## 參考資料 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — 原始論文。
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) — Cyclone 的區域系統。
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004).
