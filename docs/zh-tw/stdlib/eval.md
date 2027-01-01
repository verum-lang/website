---
sidebar_position: 3
title: "eval（求值）"
description: "推值呼叫（Call-by-push-value）項代數 — 計算性質與求值策略的基礎。"
status: partial
status_detail: "core-tests/eval/cbpv 中的直譯器一致性測試涵蓋 CbpvTerm 代數、種類（kind）分類、正規值述詞、避免捕獲的替換、小步歸約、具預算上限的正規化與 α-等價判斷。原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/zh-tw/docs/stdlib/eval"
---

# `core.eval` — 推值呼叫（Call-by-Push-Value） {#core-eval-call-by-push-value}

**推值呼叫**（Call-by-Push-Value，簡稱 CBPV）的項代數與小步歸約器（small-step reducer）— Levy 提出並橫跨傳值呼叫（call-by-value）與傳名呼叫（call-by-name）之間的統一架構。本模組是 [`verum_types::cbpv`](/zh-tw/docs/architecture/crate-map) 中 CBPV 分析核心面向使用者的對應介面，以純 Verum 實作並提供語法代數、語法範疇分類、避免捕獲的替換（capture-avoiding substitution）、小步歸約、具預算上限的正規化，以及 α-等價判斷。

使用本模組以達成以下目的：

- 將 CBPV 作為一套演算（calculus）來研究。
- 在 CBV 與 CBN 程式之間進行轉譯。
- 建置需要嚴謹處理懸置計算（thunked）／強制求值（forced）計算的中間表示（IR）。
- 驗證求值策略轉譯的各項性質。

## 為何選擇 CBPV？ {#why-cbpv}

CBPV 將語法劃分為**值（values）**與**計算（computations）**：

- **值**是純粹、可複製且可抹除的 — 例如變數、lambda 與 thunk。
- **計算**是可能帶有副作用的動作。它**必須**經過序列化以產生一個值；不能隨意複製。

此區分使求值策略擁有一致的立足點。傳值呼叫與傳名呼叫皆可編碼於 CBPV 中：

- CBV = 先透過 `SeqTo` 對引數求值，再傳遞結果值。
- CBN = 將引數懸置為 `thunk (return V)` 值，並於每個使用點執行 `force`。

當需要同時推理惰性與嚴格求值時，CBPV 是首選的中間表示，這也是為何 Verum 編譯器使用它來分析 `pure` 函式、降階（lower）分階段元程式碼，以及檢查 `Async` / `IO` 分離。

## 選擇求值模型 {#choosing-an-evaluation-model}

| 模型 | 在 `core.eval.cbpv` 中的表示方式 | 典型用途 |
|---|---|---|
| **傳值呼叫（CBV）** | 透過 `SeqTo` 序列化引數，再傳遞 `CbpvKind.Value` 項 | 及早求值語意與嚴格 IR 降階 |
| **傳名呼叫（CBN）** | 以 `Thunk(Return(V))` 懸置引數，並於每個使用點執行 `Force` | 惰性求值語意與非嚴格轉譯證明 |
| **推值呼叫（CBPV）** | 明確分離 `CbpvKind.Value` 與 `CbpvKind.Computation` | 統一分析嚴格／惰性混合、純度與分階段執行 |
| **定界接續** | [`core.control.continuation`](./control.md)（`shift` / `reset`） | 對效應處理常式與高階控制流演算進行建模 |

## 模組結構 {#module-shape}

| 檔案 | 內容 |
|---|---|
| `cbpv.vr` | `CbpvKind`、`CbpvTerm`、`CbpvStep`、智慧建構子、`cbpv_kind_of`、`cbpv_is_canonical`、`cbpv_occurs_free`、`cbpv_substitute`、`cbpv_step`、`cbpv_normalise`、`cbpv_alpha_eq` |

## 快速入門 {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) 一步歸約為 return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. 循序繫結：(return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## 種類（Kinds） {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

每個 CBPV 項都有唯一的語法範疇（`CbpvKind.Value` 或 `CbpvKind.Computation`）。`CbpvKind` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

## 項（Terms） {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

在 `core.eval.cbpv` 的統一編碼中，兩種語法範疇共用單一 ADT，並由 `cbpv_kind_of` 加以分類：

- `Var` — 變數參考（**值**）。
- `Lam` — 其主體為計算的 lambda **值**。
- `Thunk` — 懸置的計算，封裝為**值**。
- `Return` — 將值提升為平凡的**計算**。
- `SeqTo` — 序列化**計算**：執行生產端（producer），將其回傳的值繫結至 `binder`，然後繼續執行 `body`。
- `Force` — 執行被懸置計算（thunk）的**計算**。
- `App` — 將函式項套用至值引數的**計算**。

`CbpvTerm` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。`PartialEq` / `Eq` 檢查語法相等性；若要判斷 α-等價，請使用 `cbpv_alpha_eq`。

## 智慧建構子 {#smart-constructors}

請優先使用這些函式而非原始變體建構子 — 它們會將子節點封裝於 `Heap<T>` 中：

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## 述詞 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

回傳 `t` 的語法範疇。絕對不會失敗 — 每個良構項（well-formed term）都有唯一的種類（`Var`、`Lam`、`Thunk` → `CbpvKind.Value`；`Return`、`SeqTo`、`Force`、`App` → `CbpvKind.Computation`）。

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

若 `t` 為**正規值（canonical value）**（即 `Lam` 或 `Thunk`，而非未具現化的 `Var`，亦非 `Return`、`SeqTo`、`Force` 或 `App` 等計算節點），則回傳 `true`。

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 歸約規則 {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

這三條規則對於純粹 CBPV 而言是完備的。`cbpv_step` 會在頂層及同餘脈絡（congruences）下（`Force` 內部、`SeqTo` 的生產端內部、`App` 的運算元內部，以及 `Return` 內部）套用這些規則。

## 替換與歸約介面 {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

- `cbpv_occurs_free` 檢查 `name` 是否在 `t` 中自由出現（未被外圍的 `Lam.param` 或 `SeqTo.binder` 所繫結）。
- `cbpv_substitute` 具備**避免捕獲（capture-avoiding）**特性：當往下進入會捕獲替換項中自由變數的繫結子時，該繫結子會被 α-重新命名為一個全新名稱。
- `cbpv_step` 會在兩個分支（`Stepped` / `Normal`）中都交還該項，因此疊代過程不需進行複製 — ADT 承載了 `Heap<CbpvTerm>` 子節點，所有權會貫穿整個迴圈傳遞。
- `cbpv_normalise(t, gas)` 會以嚴格的步數預算驅動小步歸約器直到抵達不動點。回傳 `(final_term, steps_used)`；`steps_used < gas` 表示已達成正規形式（normal form），`steps_used == gas` 表示預算已在不會終止的歸約（例如 `ω = thunk (force x)`）中耗盡。
- `cbpv_alpha_eq` 使用平行作用域堆疊，在繫結變數一致重新命名的意義下比較兩個項是否相等。

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 實作範例 — CBV 與 CBN 編碼比較 {#worked-example-cbv-vs-cbn-encoding}

考慮將函式 `f` 套用至引數計算 `arg`。

### CBV 編碼（透過 `SeqTo` 先對 `arg` 求值） {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

引數生產端會**優先**執行，將其回傳的值繫結至 `y`，接著再將 `y` 傳入 `fn_val`。

### CBN 編碼（將 `arg` 懸置為 `Thunk`） {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

在 CBN 下，引數會被懸置為一個 thunk；函式主體內每次對 `x` 執行 `cbpv_force`，都會重新執行該懸置計算。

CBPV 使這兩種形態在語法上清晰明確，讓分析工具能一致地檢視並轉換嚴格與惰性求值。

## Verum 編譯器的使用方式 {#use-by-the-verum-compiler}

編譯器會在 `verum_types::cbpv` 中將使用者層級的建構體映射至 CBPV，以進行求值順序分析：

- `pure fn` 主體 → 純粹的 CBPV 計算。
- `async fn` 主體 → 帶有 `IO`/`Async` 屬性的 CBPV 計算。
- `@const` 運算式 → 於編譯期求值的 CBPV 計算。
- `fn*` 產生器 yield → 帶有可恢復繫結子的 CBPV `SeqTo`。

編譯器內部的降階（lowering）不會作為使用者 API 公開 — 本模組提供的是與其對應的使用者空間項代數與歸約器。

## 限制 {#limitations}

本模組刻意保持專注精簡：

- 不包含靜態種類／型別判斷檢查器 — `cbpv_kind_of` 僅對個別節點分類，而完整的種類與型別驗證位於 `verum_types::cbpv`。
- 無代數效應層 — Verum 使用從程式碼推斷的**計算屬性**來追蹤副作用，而非透過 CBPV 效應運算子，亦非代數效應系統。

## 與 `core.control` 的關係 {#relationship-to-core-control}

兩個模組皆公開了用於控制流與求值研究的項代數與小步歸約器：

| 模組 | 演算 |
|---|---|
| `core.control` | 定界接續（Delimited continuations，`shift`/`reset`）。 |
| `core.eval` | 推值呼叫（Call-by-push-value，CBPV）。 |

兩者彼此**正交** — 各自適用於不同類型的語意研究。CBPV 是單子（monadic）語意與求值順序分析的標準歸宿；shift/reset 則是具表達力的定界控制（協程、回溯、處理常式）的標準歸宿。

## 狀態 {#status}

| 檔案 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（傘狀重新匯出） |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## 另請參閱 {#see-also}

- **[`stdlib/control`](/zh-tw/docs/stdlib/control)** — 定界接續。
- **[函式 → 修飾詞](/zh-tw/docs/language/functions#function-modifiers)** — `pure` 使用 CBPV 純粹片段。
- **[架構 → 編譯管線](/zh-tw/docs/architecture/compilation-pipeline)** — CBPV 在降階流程中的位置。
- 論文：*Call-by-Push-Value: A Subsuming Paradigm*（Paul Blain Levy，2003 年）。
