---
sidebar_position: 4
title: "control（定界延續）"
description: "定界延續 — shift / reset 項代數。"
status: partial
status_detail: "core-tests/control/continuation 中的直譯器一致性測試涵蓋 CcTerm 建構、自由變數分析、避免捕捉的代換、小步歸約、受預算限制的正規化與 α-等價比較。跨越一般求值上下文的 shift 提升與原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/zh-tw/docs/stdlib/control"
---

# `core.control` — 定界延續 {#core-control-delimited-continuations}

透過 `shift` 與 `reset` 實作**定界延續（delimited continuations）**的項代數與小步歸約器。

此模組將延續演算（continuation calculus）公開為一種資料結構，並附帶自由變數分析、避免捕捉的代換、小步歸約、受預算限制的正規化，以及 α-等價比較。Verum 自身的並行原語——`async fn`、產生器函式（`fn*`）與 `Result` 錯誤階梯——並未使用一級延續（first-class continuations），而是直接編譯降階。此模組提供的能力，是讓您能夠為採用 `shift`/`reset` 的語言進行**建模**、**證明性質**或**轉譯**程式碼：包含 OCaml 的效應處理器（effect handlers）、Scheme 的定界 `call/cc`、Racket 的定界提示（delimited prompts）、F\# 的計算運算式（computation expressions）與代數效應系統。

當您想進行下列工作時，可使用此模組：

- 從操作語意角度研究定界延續演算。
- 在無需執行時期 `shift`/`reset` 的情況下，將效應處理器程式轉譯為 Verum 程式碼。
- 驗證高階控制流程式的性質。

## 選擇控制流機制 {#choosing-a-control-flow-mechanism}

| 需求 | 使用 | 原因 |
|---|---|---|
| 可復原錯誤與提早回傳 | `Result<T, E>` + `?`（[`core.base`](./base.md)） | 直接編譯，零延續配置 |
| 協作式並行與結構化取消 | `async fn` + `Nursery`（[`core.async`](./async.md)） | 與執行器整合的狀態機降階 |
| 惰性拉取串流與協程 | 產生器函式（`fn*`）+ `Iterator` | 直接狀態機降階，零堆積捕捉 |
| 對 `shift` / `reset` 演算進行建模、證明或轉譯 | `core.control.continuation` | 純 Verum `CcTerm` AST、避免捕捉的代換與受預算限制的小步歸約器 |

## 模組結構 {#module-shape}

| 檔案 | 內容 |
|---|---|
| `continuation.vr` | `CcTerm`、`CcStep`、智慧建構子、`cc_is_value`、`cc_occurs_free`、`cc_substitute`、`cc_step`、`cc_normalise`、`cc_alpha_eq` |

`core.control.continuation` 是編譯器 `verum_types::continuation_calculus` 分析核心的原始碼層級鏡像，以純 Verum 同時提供項代數與可執行的小步歸約器。

## 快速入門 {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. 在 reset 內部歸約 β-可歸約式：reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. 單次 shift 捕捉：reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## 項（Terms） {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // 原子值
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — 原子值酬載。`Text` 欄位是自由形式的標籤；此演算對於值域（value domain）具備多型性。
- `Var`、`Lam`、`App` — 一般的 λ-演算核心。
- `Reset` — **定界符（delimiter）**。求值 `reset M` 會將 `M` 完全求值，而 `M` 內部的任何 `shift` 皆會捕捉至這個邊界為止。
- `Shift` — **延續捕捉（continuation capture）**。在 `reset` 內部，`shift k. M` 會將周圍的計算捕捉為 `k`（一個延續值），並在繫結 `k` 的情況下求值 `M`。

`CcTerm` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。`PartialEq` / `Eq` 檢查語法相等性（`λx. x` 與 `λy. y` 會比較為不相等）；若需檢查 α-等價，請使用 `cc_alpha_eq`。

### 欄位結構 {#field-shape}

由於 `CcTerm` 具有遞迴性，`Lam`、`App`、`Reset` 與 `Shift` 的子項皆存放於 `Heap<T>` 中。此堆積間接層為無界限的語法樹提供了固定大小的表示法。

## 智慧建構子 {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // 原子常數
public fn cc_var(name: Text) -> CcTerm;                      // 自由變數
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-抽象
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // 函數應用
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

請使用智慧建構子而非原始變體字面值：`CcTerm` 各變體的所有欄位在 `core.control.continuation` 中皆為模組私有，且智慧建構子會負責處理 `Heap<T>` 包裝。

## 述詞 {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

若一個項無法自行進一步歸約，則為**值（value）**。在此演算中，僅 `Const` 與 `Lam` 為值；變數、函數應用、`reset` 與 `shift` 皆不屬於值。

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

若 `name` 在 `t` 中自由出現（亦即未被具相同名稱的外圍 `Lam` 或 `Shift` 所繫結），則回傳 `true`。內部供避免捕捉的代換用來判斷何時需要進行 α-重新命名。

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## 避免捕捉的代換 {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

將 `t` 中名為 `from` 的每個**自由**出現替換為 `to`。此函式遵守繫結詞的作用域規範——會略過在重新繫結 `from` 的 `Lam` 或 `Shift` 底下遭遮蔽的子項，並對任何會捕捉 `to` 中自由變數的繫結詞進行 α-重新命名。

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## 歸約規則 {#reduction-rules}

`shift`/`reset` 的三條操作語意規則：

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (當 V 為值時)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-歸約**是一般的函式應用。

**reset-value** 表示：一旦被定界的子計算抵達一個值，便移除定界符。

**shift-capture** 是最核心的區別規則。`E` 是求值上下文（evaluation context）——即嚴格位於 `shift` 之外但位於 `reset` 之內的所有部分。被捕捉的延續為 `λx. reset E[x]`：當以 `x` 呼叫此函式時，會將 `x` 填回 `E` 中的空洞並對產生的計算套用 `reset`，使 `E[x]` 內部任何進一步的 `shift` 繫結至*這個* `reset`，而非外層的 `reset`。在 `cc_step` 中，立即提示（immediate-prompt）規則會觸發為 `reset (shift k. M) ↦ reset (M[k := λx. reset x])`。

### 是什麼讓 `shift`/`reset` 如此強大 {#what-makes-shift-reset-powerful}

被捕捉的延續是一個**一級值（first-class value）**：

- 它可以被**呼叫零次**（中止該延續）。
- 它可以被**呼叫一次**（最常見的情況——類似 `yield` 的行為）。
- 它可以被**呼叫多次**（非確定性搜尋、回溯、協程）。

幾乎所有高階控制結構都可歸約為上述其中一種模式。

## 編碼控制運算子 {#encoding-control-operators}

下方三個模式說明了項代數中標準的 shift/reset 編碼方式。請注意，`cc_step` 的小步歸約器目前僅在直接位於 `Reset` 底下時觸發 shift-capture（`reset (shift k. M) ↦ reset (M[k := λx. reset x])`），並對 `App(Lam, arg)` 採用傳名呼叫（call-by-name）β-歸約，而非跨越任意周圍求值上下文 `E[...]` 提升 `shift`。

### `yield`（單次捕捉） {#yield-one-shot-capture}

直接在 `reset` 底下使用 `shift` 的項會呼叫 `k` 一次，以產出值恢復執行：

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

在 `cc_normalise(producer, 100)` 底下，`k` 會繫結至 `λx. reset x`，而該項會乾淨地歸約為 `cc_const("yield-value")`。

### 例外處理（零次捕捉） {#exception-handling-zero-shot-capture}

進行中止的 `shift` 會忽略被捕捉的延續 `k`：

```verum
// reset (shift k. "error!")   （主體忽略 k）
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

因為未使用 `k`，被捕捉的延續會被捨棄，且 `cc_normalise(with_exception, 100)` 會直接歸約為 `cc_const("error!")`。

### 非確定性選擇（多次捕捉） {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

延續 `k` 在 `shift` 主體中被呼叫兩次，將兩個分支（`k "left"` 與 `k "right"`）歸約為 `pair` 的引數。

## 為何 Verum 將其作為程式庫而非語言特性提供 {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum 的設計挑選了一組**精簡且專精化**的控制機制：

- `async fn` 用於暫停（去語法糖為狀態機，不使用延續）。
- `fn*` / `async fn*` 用於產生器（迭代器協定，不使用延續）。
- `Result<T, E>` + `?` 用於可恢復的錯誤（和型別，不使用堆疊展開）。
- `panic` + `recover` 用於堆疊展開（每個工作獨立；不使用延續捕捉）。

這套技術堆疊具備**零成本**、**可與 C 語言互通**且**可驗證**的特性。一級定界延續會增加執行時期成本——在捕捉時複製呼叫堆疊——並增加驗證負擔。透過將此演算公開為純粹的項代數與歸約器，Verum 讓您既能針對基於延續的程式進行推理，同時保有可預測的語言執行時期行為。

## 歸約引擎 {#reduction-engine}

這三條歸約規則與自由變數分析、代換及 α-等價一同作為小步歸約器提供：

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` 亦實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

- `cc_step` 會在 `App` 頂層觸發 β-歸約、在 `Reset` 內部觸發值規則與立即 `Shift` 規則，並在同餘結構底下進行歸約（於 `App` 的函式頭與引數底下，以及於 `Reset` 的主體底下）。任何位於 `Reset` 之外的 `Shift` 皆會卡住（stuck）——這符合定界控制的操作語意。
- 立即 shift 規則中被捕捉的延續會具現化（reify）為 `λx. reset x`，其中 `x` 為全新變數（選擇方式保證不會遮蔽 `body` 內的自由變數）。
- `cc_normalise(t, gas)` 會在硬性的步驟預算內執行歸約直到抵達固定點，並回傳 `(final, steps_used)`。`steps_used < gas` 保證已到達正規形式（若剛好在第 `gas` 步才到達正規形式，則會回傳 `steps_used == gas`）。
- `cc_alpha_eq` 透過追蹤作用域的並行走訪，在一致重新命名 `Lam` / `Shift` 繫結詞的意義下比較兩個項，作法類似 [`cbpv_alpha_eq`](/zh-tw/docs/stdlib/eval)。

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## 狀態 {#status}

| 檔案 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `mod.vr` | **partial** | —（傘狀重新匯出） |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## 延伸閱讀 {#see-also}

- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** — Verum 所採用的暫停機制說明。
- **[`stdlib/eval`](/zh-tw/docs/stdlib/eval)** — Call-by-Push-Value 項代數與小步歸約器。
- **[`stdlib/logic`](/zh-tw/docs/stdlib/logic)** — 型別層級邏輯，與此控制代數正交。
- 論文：*A Monadic Framework for Delimited Continuations*（Dybvig、Peyton Jones、Sabry）。
