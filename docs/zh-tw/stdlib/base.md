---
sidebar_position: 1
title: "base — 基礎模組"
description: "Verum 前導模組 — Maybe、Result、Iterator、運算子協定、panic、env、Cell。"
status: partial
status_detail: "直譯器一致性測試套件在 core.base 各子模組中通過（INVENTORY.md 中將 base/env 與 base/coercion 標記為 complete，核心型別標記為 partial）；原生 AOT 同等支援及殘餘的迭代器／資料／顯示邊界案例仍依各子模組追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/zh-tw/docs/stdlib/base"
---

# `core.base` — 基礎型別與協定 {#core-base-foundational-types-and-protocols}

`core.base` 提供基礎詞彙、運算子與權能協定、迭代模型、內部可變性儲存格（cell）、智慧指標、panic／斷言輔助函式、環境存取、動態 JSON 資料、序列化合約、日誌記錄、版本控制、模式比對、重試組合子以及字串距離演算法。

### 選擇核心原語 {#choosing-a-core-primitive}

| 需求 | 型別／子模組 | 原因 |
|---|---|---|
| 可選值 | `Maybe<T>`（`core.prelude`） | 無需空指標即可明確表達存在（`Some(v)`）或缺失（`None`） |
| 可復原錯誤 | `Result<T, E>`（`core.prelude`） | 使用 `?` 與 `try { ... } recover` 進行具型別錯誤傳播 |
| 單一所有權堆積裝箱或共用控點 | `Heap<T>`、`Shared<T>`、`Weak<T>`（`core.prelude`） | 確定性堆積所有權或參考計數共用 |
| 單執行緒內部可變性 | `Cell<T>`、`RefCell<T>`、`OnceCell<T>`、`LazyCell<T>`（`core.prelude`） | 受控的可變操作或惰性單次初始化 |
| 動態 JSON 數值樹 | `Data`、`parse_json`、`to_json`（`core.base.data`） | 無結構描述（schema-free）JSON 剖析、建構與路徑走訪 |
| 重試、日誌、語意化版本、glob、模糊比對 | `core.base.{retry, log, semver, glob, string_distance}` | 按需明確掛載的環層級 2 實用工具 |

## 快速開始 {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe、Result、Ordering、List 與 assert 皆位於 core.prelude 中；
    // 較高環層級的子模組（例如 core.base.semver）需明確掛載。
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### 多環層級配置與 `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` 橫跨 `core/rings.toml` 中的四個相依環層級：

| 環層級 | 層別 | `core.base` 成員 |
|---|---|---|
| **0** | `primitive` | `maybe`、`result`、`ordering`、`ops`、`protocols`、`iterator`、`cell`、`memory`、`panic`、`error`、`primitives`、`coercion` |
| **0.5** | `contract` | `base.serde`（無相依性的序列化協定） |
| **1** | `platform` | `base.env`（行程引數、環境變數、作業系統查詢） |
| **2** | `data` | `base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive` |

:::info{title="core.prelude 自動匯入的內容"}
`core.prelude`（內聯定義於 `core/mod.vr`）是依「語言納入法則（Language Inclusion Law）」**嚴格策展**的集合，它**並非**對 `core.base.*` 的目錄萬用匯入。它僅自動將文法、型別檢查器與 `@derive(...)` 所需的項目帶入作用域：`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、核心 `iterator` 協定／範圍／建構子（不包含所有轉接器結構名稱）、`panic`、`memory`、`cell`、`primitives`、`coercion`，外加來自環層級 0 定義模組的 `Text`、`List`、`Map` 與 `Set`。位於環層級 0 以外的子模組（`base.serde`、`base.env`、`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）則須於使用處明確掛載（`mount`）。
:::

### `Result` 與 `Maybe` 組合子速查表 {#result-maybe-cheat-sheet}

| 操作 | `Maybe<T>` | `Result<T, E>` | 用途 |
|---|---|---|---|
| 轉換內部值 | `m.map(f)` | `r.map(f)` | 對 `Some`/`Ok` 套用 `f`，保持 `None`/`Err` 不變 |
| 轉換錯誤值 | — | `r.map_err(f)` | 將錯誤型別 `E` 轉換為 `E2` |
| 串接可失敗步驟 | `m.and_then(f)` | `r.and_then(f)` | 扁平映射（flat-map）回傳另一個 `Maybe`/`Result` |
| 使用後備方案復原 | `m.or_else(f)` | `r.or_else(f)` | 在 `None`/`Err` 時計算替代的 `Maybe`/`Result` |
| 搭配預設值擷取 | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | 在不觸發 panic 的情況下產生 `T` |
| 橋接 `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | 在缺失值與具型別錯誤之間轉換 |
| 提早返回傳播 | `m?` | `r?` | 將 `None` 或 `Err(e)` 傳播至外層函式 |
| 作用域復原處理 | `match m { ... }` | `try { ... } recover \|e\| { ... }` | 跨區塊處理結構化錯誤 |

### 子模組索引 {#submodule-index}

| 檔案 | 環層級 | 內容 |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`、`MaybeIter<T>`、`collect_maybe`、`flatten_maybe`、`flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`、`ResultIter<T>`、`Error` |
| `ordering.vr` | 0 | `Ordering`（`Less`、`Equal`、`Greater`） |
| `ops.vr` | 0 | `ControlFlow<B, C>`、`Try`、`FromResidual`、`Never`、`Residual`、`Drop` |
| `protocols.vr` | 0 | 運算子、比較、格式化、數值、原子與權能協定（`Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Send`、`Sync`、`Add`..`Shr`、`From`/`Into`、`Deref`/`AsRef`、`Numeric`、`Atomic`、`Formatter` 等） |
| `iterator.vr` | 0 | `Iterator`、`DoubleEndedIterator`、`ExactSizeIterator`、`FusedIterator`、`IntoIterator`、`FromIterator`、`Extend`、惰性轉接器、範圍與轉接子（`Transducer`、`StatefulTransducer`、`Reducer`、`ReduceResult`） |
| `cell.vr` | 0 | `Cell`、`RefCell`、`OnceCell`、`LazyCell`、`Ref`、`RefMut`、`BorrowError`、`BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>`、`Pin<T>`、`ManuallyDrop<T>`、`MaybeUninit<T>`、原始指標與配置輔助函式 |
| `panic.vr` | 0 | `panic`、`abort`、`exit`、`assert*`、`debug_assert*`、`unreachable`、`todo`、`catch_unwind`、`catch_unwind_async`、`PanicInfo`、`Location` |
| `error.vr` | 0 | `StackFrame`、`Backtrace`、`ErrorProtocol`、`ErrorChain`、`format_error_chain` |
| `primitives.vr` | 0 | `Int`、`Float`、`Bool`、`Char`、`Byte` 及固定大小整數／浮點數原語的固有常數與方法 |
| `coercion.vr` | 0 | 型別合一器（unifier）強制轉型標記協定（`IntCoercible`、`TensorLike`、`Indexable`、`RangeLike`、`BytewiseFfi`、`SizedNumeric`、`ArrayCoercible`） |
| `serde.vr` | 0.5 | `Serialize`、`Deserialize`、`Serializer`、`Deserializer`、`SerdeError`、`SerdeResult<T>` |
| `env.vr` | 1 | 行程引數、環境變數（`var`、`set_var`、`VarError`）、結束狀態、平台查詢與標準目錄位置 |
| `data.vr` | 2 | `Data` 動態類 JSON 數值樹、`DataBuilder`、`DataError`、`parse_json`、`to_json` |
| `log.vr` | 2 | `LogLevel`、`Logger` 上下文協定、`LogRecord`、`LogRecordBuilder`、`NullLogger`、`trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`、`RetryOptions<E>`、`retry_with_strategy`、`retry`、`retry_linear`、`retry_immediate`、`retry_jittered` |
| `semver.vr` | 2 | 語意化版本 2.0.0 `SemVer` 剖析器與優先序比較器 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`、`parse_cargo`、`parse_extended`、`parse`、具預先發行版感知的範圍比對 |
| `glob.vr` | 2 | Shell 風格 glob 模式比對（`compile`、`compile_with`、`matches`、`GlobPattern`、`GlobError`） |
| `string_distance.vr` | 2 | `levenshtein`、`levenshtein_bounded`、`jaro`、`jaro_winkler`、`closest`、`closest_text`、`closest_n` |
| `coinductive.vr` | 2 | 共遞迴生產力與雙模擬分析（`CorecursiveCall`、`check_productivity`、`ObservationTrace`、`bisimilar_up_to`） |
| *（識別碼）* | 2 | 唯一識別碼產生器（`Uuid`、`Ulid`、`NanoId`、`Snowflake`）位於 [`core.id`](/zh-tw/docs/stdlib/id)。 |

## 模組狀態 {#module-status}

每個 `core.base.*` 模組都附有明確的一致性狀態，標明哪些部分已驗證、哪些仍屬部分支援。該狀態是針對模組公開 API 介面的真值表，由 `core-tests/base/<module>/` 在 `verum test --interp`（Tier 0 VBC（Verum 位元組碼）直譯器）與 `verum test --aot`（Tier 1 LLVM AOT）雙環境下執行驗證所得。同一份原始檔**必須**同時通過兩者——直譯器與 AOT 之間的行為歧異本身即視為測試失敗（探索規則請參閱 [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)）。

| 狀態 | 意義 |
|---|---|
| **complete** | 涵蓋 **stable** 的所有要求，再加上一致性清單為最高等級所設的覆蓋標準：代數定律由屬性測試釘選、跨標準程式庫整合已驗證，且模組的稽核發現均已落地或完成分流。**stable** 模組在滿足上述條件後會升級為 **complete**——兩者並非同義詞。 |
| **stable** | 每個公開方法皆在 `--interp` 與 `--aot` 下通過一致性測試。代數定律經窮舉或大範圍屬性測試驗證。跨標準程式庫整合已通過驗證。可安全用於正式環境。 |
| **partial** | 公開 API 的子集已通過一致性測試且穩定。其餘部分則在 `regression_test.vr` 中透過 `@ignore` 測試標記阻礙覆蓋的特定缺陷。未被忽略的 API 介面可安全使用；其餘部分均列於各模組的「待解決缺陷」中。 |
| **regression-only** | 模組受限於上游標準程式庫或語言層級的缺陷（函式 ID 重新對應、由封存檔驅動的預設方法分派、回傳 `&Text` 上的 CBGR（基於權能與世代的參考）世代追蹤等）。公開 API 測試尚未通過——僅存 `@ignore` 回歸測試用以鎖定錯誤型態。升級前請避免在正式環境中使用。 |
| **undocumented** | 本參考文件中的說明具有權威性，但該模組尚未納入 `core-tests/` 一致性測試套件。頁面內容為對原始碼的最佳快照，實際執行行為可能有所差異。 |
| **unverified** | 尚未針對此模組執行過一致性測試套件，因此本列內容並非實測結果。與 **undocumented** 不同的是：此模組**已**納入 `core-tests/`，但自要求活躍度檢查以來尚未記錄過任何測試結果。 |

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) —— 單元、屬性與整合測試套件皆在 `--interp` 下通過。`Maybe<T>` 實作了 `Deref`，且單獨的 `None` 會根據預期型別解析，而非依最先註冊的父型別解析。 |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) —— 單元、屬性、整合、try 區塊與 try 協定測試套件皆在 `--interp` 下通過。 |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) —— 分派器會內聯 `Int.cmp`、`Float.cmp`（`NaN` 比較結果為 `Equal`）、`Bool.cmp`（`false &lt; true`）與 `Text.cmp`。透過參考進行的比較（`xs[0].cmp(&xs[1])`、`a.cmp(&record.f)`）與對值進行比較走相同路徑。當使用者為 `T` 定義了 `implement Display for T` 時，`f"{x}"` 會經由該實作分派。 |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` 介面。 |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) —— 單元、屬性、整合與協定無關測試套件皆在 `--interp` 下通過，涵蓋 `Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`From`、`Into` 以及 `Add` 至 `Shr`。 |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) —— 基礎、屬性、整合、協定無關與回歸測試套件皆在 `--interp` 下通過；單元測試套件仍保留一份記錄在案的延後案例清單。**轉接子（Transducer）可端到端運作：**`Transducer.map`、`.filter`、`.filter_map`、`.take_while`、`.identity`、`.inspect` 與 `.compose2` 可透過 `.transduce(…)` 驅動，而 `.take`、`.drop`、`.drop_while` 與 `.dedupe` 可透過 `.transduce_stateful(…)` 驅動。`Range.reduce_with` 可直接使用；**限制：**跨模組 `Iterator` 接收器（`xs.iter()`、`xs.into_iter()`、`Deque.iter()`、`"ab".chars()`）上的 `reduce_with` 必須先經過一個中間轉接器（例如 `.map`、`.take`、`.rev` 或 `.filter`）。 |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) —— `Cell`、`RefCell`、`OnceCell` 與 `LazyCell` 皆在 `--interp` 下通過。對 `RefCell` 守衛（`*rc.borrow()`）與 `LazyCell`（`*cell`）解參考會直接產生內部值；透過 `Ref` / `RefMut` 守衛呼叫內部值的方法則必須使用明確的 `*` 解參考。 |
| `memory.vr`          | **partial** | 直譯器與原生後端皆驗證了 `Heap<T>` 建構、載荷借用與變動、原始擁有權轉移及解構。[Heap 生命週期測試](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [記憶體一致性測試套件](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `panic`、`abort`、`exit`、`unreachable`、`todo`、`assert*` 系列、`Location`、`PanicInfo`、`catch_unwind`、`CatchResult` 與 `PanicHook`。 |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋行程引數（`args`、`arg`、`args_count`）、環境變數（`var`、`var_opt`、`set_var`、`remove_var`、`VarError`）、結束狀態輔助函式與標準目錄存取器（`home_dir`、`user`、`path`、`temp_dir`、`shell`、`locale`）。 |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋七變體 `Data` 代數資料型別（`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`）、`DataBuilder`、`parse_json`、`to_json` 與路徑走訪。鏈式 `.new().set(...).build()` 回傳值上的方法解析仍屬部分支援；必要時請先將建構出的 `Data` 值綁定至具型別的區域變數。 |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `SerdeError` 工廠函式、`SerdeResult<T>` 以及 `Serialize` / `Deserialize` / `Serializer` / `Deserializer` 協定。線上格式往返測試則於 `core-tests/encoding/` 中驗證。 |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) —— `StackFrame.new`、相等性與格式化皆已通過；變體載荷格式化與經由 `f"{...}"` 進行的 `Display`/`Debug` 格式化器分派仍屬部分支援。 |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `LogLevel`（`Trace`..`Error`）、`level_*()` 建構子、`LogRecord`、`LogRecordBuilder` 與 `NullLogger`。直接存取鏈式 `LogRecordBuilder.new()...build()` 回傳值的欄位仍屬部分支援；請先將建構出的記錄綁定至具型別的區域變數。 |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `CorecursiveCall`、`ProductivityResult`、`Observation` 與 `ObservationTrace`。透過 `t.steps[i].payload` 直接存取巢狀欄位前，須先將 `t.steps[i]` 綁定至具型別的區域變數。 |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) —— `Int.checked_add` / `checked_sub`、`wrapping_*` 與 `saturating_*` 系列及數值常數（`Int.MAX`、`Int.BITS`、`Float.BITS`、`Float.NAN`、`Float.INFINITY`、`Float.PI`、`Float.MAX`、`Float.MIN`、`Float.EPSILON`、`Float.NEG_INFINITY`）皆已通過。在轉型後的接收器上呼叫方法，例如 `(n as Byte).count_ones()`，會保留轉型後型別的語意。**限制：**位元組序轉換的 AOT 對等性仍受限於[位元組轉換限制](/zh-tw/docs/stdlib/intrinsics#byte-conversion-limitations)；具固定寬度整數上經由 `saturating_add` 的寬度傳播，以及 `let` 綁定轉型的摺疊仍屬部分支援。 |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋 `compile`、`compile_with` 與 `GlobPattern.matches_path`，支援 `*`、`**`、`?`、字元類別（`[abc]`、`[a-z]`、`[!abc]`）、跳脫字元與區分大小寫模式。 |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) —— 單元、屬性與整合測試套件皆在 `--interp` 下通過，涵蓋 `IntCoercible`、`Indexable`、`RangeLike`、`TensorLike` 與 `BytewiseFfi` 標記協定以及數值／包裝器強制轉型格（lattice）。 |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) —— 單元、屬性、整合、前導模組與回歸測試套件皆在 `--interp` 下通過，涵蓋前導模組重新匯出（`Maybe`、`Result`、`Ordering`、`List`、`Map`、`Set`、`Heap`）、型別別名（`Byte`、`Bytes`、`TextResult`）、版本常數與 `Eq`/`Ord`/`Clone` 可存取性。已知限制：含端點範圍 `(1..=10).sum()` 與 `take(&mut x)` 重設語意仍屬部分支援。 |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) —— 單元、屬性、整合與回歸測試套件皆在 `--interp` 下通過，涵蓋完整與有界 Levenshtein 距離、Jaro 與 Jaro-Winkler 相似度，以及 `closest_text` / `closest_n`。直接透過 `List<(Text, Int)>[i].0` 存取元組分量前，須先透過具型別的區域變數解構。 |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) —— [版本優先序](#semver-semantic-versioning-2-0-0)與版本分量的唯讀存取。 |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) —— 用於發佈與擴充運算式的[版本需求](#version-requirements)。`SemVerConstraint.Comparator` 會記錄哪些分量被省略。 |
| `retry.vr`           | **partial** | [重試一致性測試](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry)。重試輔助函式會回傳第一次成功的結果，或是中止操作的該次嘗試所產生的錯誤。錯誤型別無須實作 `Clone` 即可使用。 |

狀態表反映的是執行期一致性覆蓋情形，而各模組原始碼中繼資料（`lifecycle: Lifecycle.Definition`）則記錄其在標準程式庫中的宣告生命週期。目前的後端覆蓋狀態請參閱上表。

## 退避重試（`core.base.retry`） {#retry-behavior}

環層級 2（`data`）。請以 `mount core.base.retry.{...};` 明確掛載。

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // 0-indexed attempt
}
```

| 變體 | 延遲公式（毫秒） |
|---|---|
| `None` / `Immediate` | `0`（各次嘗試之間不等待） |
| `Linear { delay_ms }` | 固定 `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | 以 `2.0^attempt` 指數退避搭配 `0.5` 抖動因子，上限為 `max_ms` |

### `RetryOptions<E>` 與組合子 {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

`max_attempts` 引數包含首次呼叫，且至少必須為 1（進入時進行斷言檢查）。當仍有下一次嘗試可用時，`retry_with_strategy` 會以目前錯誤的參考呼叫 `should_retry`。若結果為 `false`，則立即回傳該錯誤而不休眠；若結果為 `true`，則休眠 `delay_for_attempt(attempt)` 毫秒（嘗試索引從 `0` 開始）並再次呼叫該操作。在最後一次失敗的嘗試後，該輔助函式會直接回傳該次嘗試的錯誤；`E` 無須實作 `Clone`。

當編譯器在特化過程中遺失回呼的呼叫慣例時，重試操作的原生編譯可能會失敗。

## 觀察軌跡 {#observation-traces}

`ObservationTrace.prefix(n)` 會回傳一個具擁有權的軌跡，最多包含前 `n` 筆觀察。每筆選取的觀察都保有各自的標籤與載荷文字。當前綴仍在使用中時，來源軌跡可以再次被讀取或離開作用域。長度為零的前綴不包含任何觀察。

## 方法分派機制 {#method-dispatch-surface}

直譯器的方法分派流程結合了多項機制——每項機制各貢獻一類使用者程式碼所依賴的行為。了解特定呼叫點會觸發哪一種機制，有助於縮小執行期「method not found」診斷訊息的排查範圍。

| 層級 | 分派內容 | 範例 |
|---|---|---|
| **已宣告的數值本體** | 具備原始碼本體且經精確解析的數值方法，會在原語寬度分派之前保留其宣告的合約。 | `USize` 與 `UInt64` 可針對相同方法名稱宣告不同的回傳型別。 |
| **Tier-0 內聯** | 當沒有已選取的數值原始碼本體優先適用時，由直譯器直接處理的內建原語方法（`Int.cmp`、`Bool.lt`、`Float.partial_cmp`、`Text.eq`、`List.len`、`Map.get` 等）。 | `42.cmp(&43) == Less` |
| **接收器型別限定查詢** | 針對函式表查詢 `<TypeName>.<method>`；利用接收器堆積標頭的 `TypeId` 還原型別名稱。 | `MyError.message(&err)` |
| **內建 TypeId → 標準名稱備援** | 當接收器帶有寫死的內建 TypeId（`Range`/`List`/`Map`/`Set`/`Maybe`/`Result`/…），但 `self.types` 中不存在對應的 `TypeDescriptor` 時，分派器會將 TypeId 對應至標準名稱（例如 `TypeId(517)` 對應 `Range`）並重試查詢。 | `range` 具有範圍 `TypeId` 時的 `range.collect()` |
| **接收器型別覆寫（限定名稱不符）** | 當程式碼產生器發出 `T.method`，但執行期接收器實際為另一型別（因別名或型別推論偏移所致）時，分派器會改用 `<actual>.<bare>` 重試。 | 在 `Result` 接收器上被程式碼產生為 `Text.is_err` 的 `r.is_err()` |
| **協定預設方法備援** | 走訪接收器的 `TypeDescriptor.protocols`；針對每個實作嘗試協定的預設本體（`<ProtocolName>.<method>`）。 | 在未覆寫 `message` 卻 `implement ErrorProtocol` 的使用者型別 `MyError` 上呼叫 `err.message()` |
| **Deref 協定自動解參考** | 當堆積接收器上的方法分派失敗時，沿 `Deref` 鏈（深度上限 4）呼叫 `deref()` 展開內部值，再依限定名稱重試分派。 | 在 `RefMut<List<T>>` 上呼叫 `refmut.push(item)` |
| **感知目標型別的 `.into()` 改寫** | 在程式碼產生階段，若函式表中存在 `T.from`，則將 `let x: T = expr.into()` 改寫為 `T.from(expr)`。 | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **唯一純字尾比對** | 最後手段：當純方法名稱在整個函式表中唯一（僅有一個以 `.<name>` 結尾的函式）時採用；若有歧義則略過。 | 未限定的 `it.next()` 解析為唯一的 `*.next` |

數值型別的儲存寬度並不會決定其方法宣告。例如，`USize.to_be_bytes` 宣告回傳 `List<Byte>`，而 `UInt64.to_be_bytes` 宣告回傳 `[Byte; 8]`。沒有原始碼本體的前向宣告會保留既有的內建備援行為。這些宣告規則可保留每個選取呼叫的回傳合約。原始碼與已解碼位元組碼的 LLVM/JIT 控制同時涵蓋可擴展串列與緊湊固定陣列；一般 AOT 支援仍受限於[位元組轉換限制](/zh-tw/docs/stdlib/intrinsics#byte-conversion-limitations)。

上表摘要了各項分派機制；其套用順序亦取決於接收器以及編譯器所選取的呼叫。協定預設方法與 `Deref` 轉發負責處理未直接解析的呼叫。「method not found」診斷訊息可能代表所需的模組尚未載入、缺少協定實作，或呼叫名稱與封存檔中的宣告不一致。

---

## `Maybe<T>` — 可選值 {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Verum 中等同於 `Option` 的型別，用於值可能缺席的任何場合。

### 建構 {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // or "42".try_to_int()
```

### 檢查 {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // requires T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### 解包 {#unwrapping}

```verum
m.unwrap()                 // panics if None
m.expect("must exist")     // panics with message
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // requires T: Default
```

若 `Maybe<&T>` 包含一個參考，`expect` 會回傳該參考。其生命週期來自於所儲存的值；`expect` 將其訊息參數標記為 `@noescape msg: &Text`，因此區域的 `Text` 錯誤訊息可在呼叫端使用該回傳參考之前先離開作用域。

### 轉換 {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | 單子綁定（另提供 `flat_map` 作為別名） |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`。任一層缺席皆產生 `None`。 |

### 組合 {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusive: Some/None or None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### 與 Result 互通 {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### 變動 {#mutating}

```verum
m.take()                       // -> Maybe<T>, leaves *self = None
m.replace(value)               // -> Maybe<T>, sets *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

跨過 `take()` 後，已儲存的參考仍會保留其原始指涉對象。若將仿射（affine）資源放回該槽位，捨棄 `Maybe` 時只會執行一次該資源的解構子。

### 迭代 {#iteration}

```verum
for x in m.iter() { ... }       // 0 or 1 element
for x in m.iter_mut() { ... }
```

### 模組層級輔助函式 {#module-level-helpers}

`collect_maybe` 會消耗一個 `ConsumingIterator<Item = Maybe<T>>`。它在遇到第一個缺席項目時回傳 `None`；空游標則產生包著空串列的 `Some`。`flatten_maybe_iter` 會將同類游標消耗殆盡，略過缺席項目並保留現有值的順序。請傳入 `items.into_iter()` 以將串列轉移給任一輔助函式。

`flatten_maybe(&items)` 會借用 `List<Maybe<T>>`，並將每個存在的元素複製到輸出串列中。它要求 `T: Clone`。

### `?` 運算子 {#operator}

在區域 `try` 之外，`?` 會從最接近的回傳 `Maybe` 的函式或閉包提早傳播 `None`：

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // returns None early
    Maybe.Some(text.slice(0, space))
}
```

### 常見陷阱 — 意外吞沒缺失狀態 {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` 會捨棄「值曾缺席」這項資訊。當缺席可能代表程式錯誤時，請優先使用帶有明確訊息的 `expect`，使 panic 具備診斷價值。

---

## `Result<T, E>` — 可失敗的值 {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

標準的錯誤型別。依慣例，`E` 會是一個專用的錯誤和型別（`type ParseError is …`），或在快速撰寫的程式碼中採用 `Text`。

### 建構 {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### 檢查 {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### 轉換 {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### 解包 {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | `E: Debug`；若為 `Err` 則 panic |
| `r.unwrap_err()` | `T: Debug`；若為 `Ok` 則 panic |
| `r.expect("must succeed")` | `@noescape msg: &Text`；不會將回傳的借用綁定至 `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text`；不會將回傳的借用綁定至 `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | `T: Default` |

### 變換 {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap on Ok (alias: r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap on Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

巢狀 `Result` 的兩層必須使用相同的錯誤型別，才能呼叫 `flatten()`。來自任一層的錯誤都會原封不動地通過。

### 借用與檢視 {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // pass-through with side effect on Ok
r.inspect_err(|e| log(e))  // pass-through with side effect on Err
```

### 迭代 {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 elements on Err, 1 on Ok
for v in r.iter_mut() { ... }
```

### `Error`（輕量級通用錯誤） {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

實作了 `Debug + Display + Describable + Eq + Clone`。適用於尚未引入具型別錯誤階層前的過渡期。一旦失敗模式趨於穩定，請改用專用的錯誤和型別（`type MyError is | NotFound | Timeout(Duration)`）。

### `?` 運算子 {#operator-1}

在回傳 `Result<_, E>` 的函式或閉包中，`?` 會解包 `Ok`，或者在區域 `try` 之外提早回傳錯誤。當需要轉換且運算元的錯誤型別為 `F` 時，需要 `E: From<F>`；回傳的錯誤為 `E.from(error)`。記錄欄位與其他運算式的型別提示不會改變外圍可呼叫物件的回傳型別。

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### 常見陷阱 — 在程式庫中使用 `unwrap` {#pitfall-unwrap-in-libraries}

在測試與原型開發中使用 `unwrap` 無傷大雅。但在程式庫程式碼中，請優先使用 `?` 並交由呼叫端決定如何處理。僅在你能清楚說明為何 panic 是唯一合理回應時，才適合使用 `expect("invariant: …")`。

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp` 的結果。全序（total ordering）原語。

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // lexicographic chain
o.then_with(|| compute())   // lazy chain
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // parse from -1/0/1
```

字典序比較的慣用寫法：

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` 與 `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` 背後的協定。你很少會直接手寫它，但它為自訂提早回傳型別提供基礎支援：

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` 將成功輸出與失敗殘餘值（residual）分離。為了支援提早回傳，最接近的外圍函式或閉包的回傳型別必須提供相符的 `FromResidual` 轉換。僅為運算元實作 `Try` 並不會提供該轉換。

標準程式庫在 [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) 與 [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) 中宣告了下列失敗轉換：

| 運算元 | 可呼叫物件回傳型別 | 傳播的失敗 | 所需約束 |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`；錯誤會被捨棄 | — |

位於同一個可呼叫物件中的 `try` 會提供區域復原邊界。巢狀閉包保有各自的回傳型別與處理器，不會繼承外圍可呼叫物件的復原作用域。請參閱[巢狀可呼叫物件與復原](/zh-tw/docs/language/error-handling#nested-callables-and-recovery)。

`Never`（別名為 `!`）是底層型別（bottom type）；它可以強制轉型為任何型別。由 `panic`、`exit`、無窮迴圈等回傳。

---

## 運算子協定 {#operator-protocols}

實作這些協定即可讓你的型別搭配對應語法使用。定義於 `protocols.vr`：

| 協定 | 語法 | 方法 |
|---|---|---|
| `PartialEq` | `==`、`!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | （標記） | 擴充 `PartialEq` |
| `PartialOrd` | `<`、`<=`、`>`、`>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | （可排序） | `cmp(&self, other: &Self) -> Ordering`；`min`、`max`、`clamp` |
| `Hash` | 雜湊 | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | 隱式複製 | 擴充 `Clone`；僅為標記 |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | 離開作用域 | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`、`Mul`、`Div`、`Rem`、`Neg` | 算術 | 類似 |
| `BitAnd`、`BitOr`、`BitXor`、`Not`、`Shl`、`Shr` | 位元運算 | 類似 |
| `AddAssign`、`SubAssign`、`MulAssign`、`DivAssign`、`RemAssign`、`BitAndAssign`、`BitOrAssign`、`BitXorAssign`、`ShlAssign`、`ShrAssign` | `a += b`、`a -= b`、… | 就地複合指派 |
| `Length` | `len(x)`、`is_empty(x)` | 容器長度協定 + UFCS 輔助函式 |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | 自動解參考 | `deref(&self) -> &Self.Target` |
| `DerefMut` | 可變自動解參考 | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | 可失敗變體 | 附帶 `Error` 關聯型別 |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | 雜湊鍵借用 | `borrow(&self) -> &B` |

諸如 `target = source.clone()` 的指派會檢查先前的值是否可被捨棄。若要保留該值的擁有權，請呼叫 `core.base.memory.replace(&mut target, replacement)` 並使用其回傳結果；直接呼叫 `@intrinsic("replace", slot, replacement)` 會強制執行相同的檢查，包含受檢的槽位寫入來源（provenance）、獨佔可變槽位、替換值型別檢查、呼叫借出（call-loan）、仿射消耗以及舊載荷來源檢查。針對現有的 `Text` 緩衝區，當容量足夠時，`target.clone_from(&source)` 會重複使用其記憶體配置。

複製 `TypeId` 會保留完整的 64 位元識別碼，同時也滿足 `List<TypeId>` 的元素 `Clone` 約束。
元數為 2、3 與 4 的元組——`(A, B)`、`(A, B, C)` 與 `(A, B, C, D)`——只要所有組成型別皆有實作，便會實作 `PartialEq`、`Eq` 與 `Clone`。

### 數值協定 {#numeric-protocols}

| 協定 | 父協定 | 意義 |
|---|---|---|
| `Zero` | — | 加法單位元素：`zero()` 與 `is_zero()` |
| `One` | — | 乘法單位元素：`one()` 與 `is_one()` |
| `Numeric` | `Copy + Sized` | 原始整數與浮點數算術 |
| `SignedNumeric` | `Numeric` | 有號算術 |
| `Integer` | `Numeric` | 整數算術，包含 128 位元整數 |
| `SignedInteger` | `Integer` | 有號整數算術 |
| `Atomic` | `Copy + Sized` | 原子操作所允許的表示法 |

`Integer` 並不隱含 `Atomic`。泛型原子算術與位元運算需要同時具備這兩項約束：`T: Atomic + Integer`。目標平台支援仍需分開檢查：請針對所選執行目標使用 `target_has_atomic<T>()`。

### 權能協定 {#capability-protocols}

| 協定 | 意義 |
|---|---|
| `Sized` | 明確的固定佈局權能 |
| `Send` | 可安全跨執行緒移動 |
| `Sync` | 可安全跨執行緒共享 `&Self` |
| `Unpin` | 非結構性釘選（structurally pinned） |
| `Any` | 透過 `type_id(&self) -> TypeId` 取得執行期型別識別 |

`Send` 與 `Sync` 會自動衍生；可在泛型約束中透過 `!Send` / `!Sync` 選擇退出（`fn f<T: Send + !Sync>(x: T)`）。

`Sized` 實作會隨原始型別一同宣告。記錄型別不會僅因欄位大小已知而自動取得此協定。

### 錯誤協定 {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### 標準程式庫提供的實作 {#implementations-the-stdlib-provides}

| 協定 | 適用型別 |
|---|---|
| `Numeric` | 所有原始整數 + 所有 `Float*` |
| `Integer` | 所有原始整數 |
| `SignedInteger` | `Int8..Int128`、`Int`、`ISize` |
| `Atomic` | 8、16、32 與 64 位元原始整數、其別名以及 `Bool`；不包含 128 位元整數 |
| `Hasher` | `DefaultHasher`（基於 FxHash，核心為 `wrapping_mul`） |

自訂的 `Hasher` 需實作 `write_byte` 以更新其狀態，並實作 `finish` 以讀取雜湊值。預設的 `write` 會依序處理位元組切片。預設的 `write_int` 會以小端序（little-endian）依序寫入全部 8 個位元組。批次實作可以針對 `write` 特化，同時維持與連續呼叫 `write_byte` 相同的結果。

### `Display + Debug + Eq` 三元組 — 錯誤型別合約 {#the-display-debug-eq-triple-error-type-contract}

每個名稱以 `Error` 結尾的公開標準程式庫型別（以及每個值會跨越模組邊界的狀態機／狀態／結果型別）皆實作 `Display`、`Debug` 與 `Eq` **三者**。此合約已於約 280 個標準程式庫錯誤型別中強制落實，涵蓋 `async`、`base`、`collections`、`compress`、`database/{common,sqlite,mysql,postgres}`、`encoding`、`intrinsics`、`io`、`mem`、`mesh/{k8s,xds}`、`meta`、`net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}`、`runtime`、`security`、`sys/{common,linux,darwin,windows,signal}`、`text`、`time`。

為何需要這三者：

  * **`Display`** —— 面向使用者的訊息，經由 `print(...)`、`panic(...)`、錯誤轉譯器、日誌行與網路協定錯誤主體傳遞。採用小寫／句子大小寫訊息，不包含內部符號名稱，例如 `"connection refused: 127.0.0.1:5432"`。

  * **`Debug`** —— 結構化日誌載荷，經由 `core.base.log.{trace,debug,info,warn,error}`、`f"{:?}"`、快照序列化器與 gdb 友善傾印傳遞。採用可往返還原為原始碼字面建構子的符號形式表示法，例如 `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`。

  * **`Eq`** —— 模式測試紀律：在測試中使用 `assert_eq(err, ExpectedKind)`、在重試邏輯中使用 `if err == NetworkError.Timeout { … }`，以及在去重複工作流程中使用 `Set<MyError>`。

依錯誤型別形狀區分的實作配方（四種標準模式）：

```verum
// 模式 1 —— 全為單位（unit）變體。透過標籤整數輔助函式，避免在單變體型別上
// 使用成對形式 match 時產生的路徑型別混淆。
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// 模式 2 —— 混合單位與帶載荷變體。直接對成對模式進行 match，
// 在載荷分支重新命名欄位；跨變體則落入預設分支。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// 模式 3 —— 單變體單位型別。顯然成立的 Eq；刻意避免
// `(SoleVariant, SoleVariant) => true` 形式，因型別檢查器會將其解讀為
// 純變體名稱的路徑型別查詢。
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// 模式 4 —— 具多個欄位的記錄形式錯誤。比較每個欄位；結構相等性。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

**不應**加上 `Eq` 的時機：

  * 錯誤包裝了協定物件（`Heap<dyn Error>`、`List<Heap<dyn Error>>`）。`Error` 協定刻意不擴充 `Eq`——透過 `.message()` 文字比較兩個協定物件會形成偽裝成結構相等性的預言機洩漏（oracle leak）。請延後實作 `Eq` 並附上行內理由註解。

  * 錯誤帶有 `Span`（或任何 `Eq` 實作不穩定或依賴位置的型別）載荷，且結構化的 span 比較會在重新剖析時造成偽陰性。請僅比較有意義的欄位並記錄省略原因。

---

## `Iterator` 與轉接器 {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60+ default methods
}
```

### 消耗方法（終端操作） {#consuming-methods-terminal}

預設的 `collect<C>()` 會消耗游標並呼叫所選取的 `C.from_iter` 實作。雙端佇列（Deque）會保留游標產生項目的順序。例如，將 `12`、`40` 與 `21` 收集至 `Deque<Int>` 時，會依該順序產生這些值。當原始指涉對象仍然存活時，參考集合的生命週期可以超過其游標。保留項目的工廠函式不能回傳指向已消耗游標之欄位的參考；忽略游標的工廠函式則可以回傳自己的空集合。

`last()` 會消耗其游標。空游標會回傳 `Maybe.None`。對於例如 `[8, 13]` 的串列，`list.iter().last()` 會回傳指向最後一個元素 `13` 的參考，且在使用該參考期間串列必須保持存活。自訂游標同樣可以回傳從呼叫端接收到的參考，但指向已消耗游標所擁有之儲存空間的參考不可存活超過該次呼叫。泛型函式可以跨模組邊界轉發此操作，呼叫端必須確保提供最後一個元素的儲存空間保持存活。

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

預設的 `fold(initial, step)` 對空游標會回傳 `initial`。對於每個項目，它會以目前的累加器與該項目呼叫 `step`，再將回傳值帶入下一次呼叫。因此，`fold` 可以回傳來自初始累加器、某個項目或回呼所擷取之值的參考。在結果仍被使用期間，提供該參考的儲存空間必須保持存活。

對於產生由呼叫端提供之參考的 `OneItem` 型別游標，下列 `fold` 會選取最後一個項目。

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

預設的 `reduce(step)` 會呼叫一次 `next()`。若游標為空，結果為 `Maybe.None`；否則會將第一個項目與 `step` 傳給游標的 `fold`，並回傳包成 `Maybe.Some` 的結果。自行實作 `fold` 的游標會控制剩餘項目的合併方式。

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

預設的 `try_fold(initial, step)` 對空游標會回傳 `Result.Ok(initial)`。成功的步驟會提供下一個累加器。一旦遇到第一個 `Result.Err`，該方法會立即回傳該錯誤，不會再要求下一個項目。只要錯誤的指涉對象存活超過回傳結果，該錯誤便可以攜帶來自項目的參考。

預設的 `partition(predicate)` 會以 `Default.default()` 建立兩個累加器。第一個累加器接收滿足述詞的項目，第二個接收其餘項目。每個獲接受的項目皆透過 `extend_one` 加入。

預設的 `unzip()` 會以 `Default.default()` 建立兩個累加器。對於每個配對，它會以第一個值呼叫左側累加器的 `extend_one`，並以第二個值呼叫右側累加器的 `extend_one`。兩個累加器都會依游標順序接收各自的項目。

獨立函式 `unzip(cursor)` 會回傳兩個串列。它直接輪詢游標，並依輸入順序將每個分量移入對應串列。呼叫 `cursor.unzip()` 則會使用針對該游標選取的實作。對於元素為 `(Int, &Int)` 之具擁有權串列游標，第一個串列包含整數，第二個串列包含原始參考；在使用這些參考期間，其指涉對象必須保持存活。

預設的 `try_collect()` 會為每個 `Result.Ok` 項目呼叫 `extend_one`，並在游標耗盡時將累加器包在 `Result.Ok` 中回傳。收集會在遇到第一個錯誤時停止，並將該錯誤值包在 `Result.Err` 中回傳。

預設的 `sum()` 以 `Self.Item.zero()` 為起點依序加總每個項目；預設的 `product()` 以 `Self.Item.one()` 為起點依序相乘每個項目。空游標會回傳對應的單位元素。即使在覆寫了 `fold` 的游標上，這兩個方法也會直接呼叫 `next()`。

預設的 `sum_by(map)` 與 `product_by(map)` 會依游標順序，以每個項目的共享參考呼叫一次 `map`。它們從結果型別的加法或乘法單位元素開始計算。對於依序產生 `4`、`3`、`2`、`1` 的游標，下列映射函式產生的總和為 `14`，乘積為 `120`；空的整數游標則分別產生 `0` 與 `1`。

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

映射函式可以轉發已儲存於項目中的參考，前提是其指涉對象存活超過結果；指向暫時項目自身欄位的參考無法逃逸該次呼叫。攜帶共享參考的自訂累加器記錄在 `sum_by` 期間可能會於直譯器中引發具型別解構錯誤（typed destruction error）。

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> any C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (short-circuits on false)
.any(|x| pred(x))        // -> Bool (short-circuits on true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

傳給 `try_find` 的述詞會依輸入順序借用每個項目一次。回傳 `true` 時會回傳 `Result.Ok(Maybe.Some(item))`。游標耗盡時結果為 `Result.Ok(Maybe.None)`。第一個錯誤會中止搜尋。只要參考目標仍然存活，錯誤便可攜帶已儲存於項目中的參考。即使呼叫端立即讀取錯誤，編譯器仍會拒絕借用暫時項目行內欄位的錯誤。

單一結果的極值方法會回傳第一個達到勝出值或勝出鍵值的項目。空游標回傳 `Maybe.None`。單元素游標會直接回傳其項目而不呼叫比較器或鍵函式。對後續每個項目，`min_by` 與 `max_by` 會將候選項目作為第一個引數、目前勝出者作為第二個引數傳入。以鍵值比較的方法則會計算這兩個項目的鍵值以進行比較。

例如，考慮五筆記錄依序擁有鍵值 `2`、`1`、`4`、`1`、`4`。依這些鍵值的自然順序，`min()` 回傳第二筆記錄，而 `max()` 回傳第三筆記錄。若比較器改為由大到小排序鍵值，則結果相反。比較器在這五筆記錄上共執行四次。

游標可以產生包含指向外部資料之參考的記錄。當指涉對象存活超過結果時，極值方法可以回傳該記錄。型別檢查器會拒絕回傳借用了已消耗游標自身欄位的項目。

`List<Int>.iter()` 會產生 `&Int`，因此此游標的鍵函式接收的參數型別為 `&&Int`。須兩次解參考才能比較整數。在下方串列中，`low` 為 `1`，`high` 為 `3`。

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

同一個游標的比較器則接收兩個 `&&Int` 引數。例如，`l.iter().min_by(|a, b| (*(*a)).cmp(*b))` 會比較底層整數並回傳指向 `l` 的參考；`l` 的生命週期必須長於該參考。

在雙端迭代器上，`items.rev().fold(initial, combine)` 會呼叫 `items.rfold(initial, combine)`；反方向上，`items.rev().rfold(initial, combine)` 會呼叫 `items.fold(initial, combine)`。反向迭代器會將初始值與回呼傳遞給選定的方法。對於依序產生數字 `1`、`2`、`3` 的預設折疊迭代器，以初始值 `0` 與回呼 `|acc, digit| acc * 10 + digit` 折疊反向迭代器，會產生 `321`。

預設的 `is_sorted()`、`is_sorted_by(compare)` 與 `is_sorted_by_key(key)` 會在遇到第一對順序錯誤的元素時停止。空迭代器視為已排序。比較器會先收到較早的項目。鍵函式會在每個相鄰配對的兩個項目上各執行一次，因此對於輸入 `1, 3, 2`，它會依序見到 `1, 3, 3, 2`。預設的 `is_partitioned(predicate)` 會在遇到跟隨於不符合項目之後的第一個符合項目時停止。

預設的 `min_max_by_key(f)` 會透過快取鍵值的 `Ord.cmp` 方法進行比較。相同鍵值會保留輸入順序中較早的項目。對於非空游標，它會在第一個項目上呼叫兩次 `f`，在後續每個項目上各呼叫一次 `f`；空游標不會呼叫 `f`。快取鍵值中的任何參考都必須在游標推進期間保持有效。對於帶有 `score: &Int` 與 `serial: Int` 欄位的記錄，包含 `reading.score` 的鍵值會保留原始參考；但包含 `&reading.serial` 的鍵值會遭搜尋拒絕，因為搜尋可能會在項目被捨棄後仍保留該鍵值。

預設的 `min_max()` 會在單次走訪中同時找出最小與最大極值。對於整數 `7, 2, 6, 9, 1, 4`，它會回傳 `Maybe.Some((1, 9))`。僅含 `7` 的游標回傳 `Maybe.Some((7, 7))`，空游標則回傳 `Maybe.None`。

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### 轉接器方法（惰性求值 — 回傳新的迭代器） {#adapter-methods-lazy-return-new-iterators}

建構循環迭代器（cycle）會呼叫游標的 `clone()`，並將原始游標與複本一併儲存。游標可以複製指向外部資料的參考；若其 `clone` 取得原始游標行內欄位的位址，編譯器會拒絕建構。泛型重啟步驟在替換作用中游標時，無法通過嚴格型別檢查。

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — outer items implement IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — yields (Int, Item)
.peekable()                   // PeekableIter — adds .peek()
.dedup()                      // DedupIter — removes consecutive equals
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — pass-through with side effect
.fuse()                       // FuseIter — None stays None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — non-overlapping groups of up to n
.windows(n)                   // WindowsIter — sliding window
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — yields (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — stops on None
.by_ref()                     // ByRef — iterate without consuming
```

`take_while` 會在第一個不符合述詞的項目處捨棄該項目並在此結束；若來源回傳 `Maybe.None`，它也會結束。`skip_while` 會產生第一個不符合述詞的項目及其後的每個項目；在略過期間若出現暫時性的結束，述詞仍會維持作用。

`successors(first, f)` 會從 `first` 開始產生元素。在每一步中，它以目前元素的共享參考呼叫一次 `f`，儲存後繼元素，並以傳值方式產生目前元素。空的種子不會產生任何元素。對已耗盡的游標再次輪詢不會呼叫回呼。捨棄尚未消耗完畢的游標會一併捨棄其待產生的元素。只要目標仍然存活，後繼元素便可以攜帶已儲存於前驅元素中的參考。

`dedup()` 會產生每段連續相等序列中的第一個項目。它會儲存一份複本用於比較，並捨棄每個被略過的項目。一旦產生過一個項目，其下界大小便為零，因為剩餘的每個項目都可能與已儲存的項目相等。

`pairwise()` 會在建構時輪詢來源一次。每個配對都包含已儲存的前一個項目與來自來源的下一個項目。游標會儲存該下一個項目的複本供下一個配對使用。空來源與單元素來源不會產生任何配對。

`map_while(f)` 會在來源或回呼第一次回傳空結果時結束。之後的輪詢會維持空結果，且不再呼叫來源或回呼。

當 `chain` 向前移動並到達第一個游標的結尾時，它會捨棄該游標並接續第二個游標；從尾端讀取時則會先輪詢第二個游標。`fuse` 會在任一端第一次輪詢到空結果時捨棄其內部游標，之後的輪詢皆維持空結果。

`peekable().peek()` 會借用下一個項目，而 `peek_mut()` 允許呼叫端修改它。重複窺視會重用同一個項目。下一次呼叫 `next()` 會以目前值取出該快取項目。空輪詢同樣會被快取；當 `next()` 送出該空結果後，後續輪詢會恢復讀取底層游標。捨棄此轉接器時會同時捨棄快取中仍保留的任何項目。

`chunks(n)` 會將連續項目移入最多 `n` 個元素的串列中，並在結尾產生一次未滿群組。一旦來源首次回傳 `Maybe.None`，此游標便會保持耗盡狀態。區塊大小 `n` 必須為正整數。

若項目標型別實作了 `Clone`，可使用 `windows(n)` 讀取由 `n` 個項目組成的重疊視窗。每個完整視窗都會將其元素複製到新的串列中。自第一個視窗之後，來源每產出一個新項目便會將視窗向前推進一個位置。長度小於視窗大小的來源會回傳 `Maybe.None`。

`zip_longest(other)` 會獨立輪詢兩個游標。一旦其中一側結束，它在後續每個配對中的位置就會是 `Maybe.None`。當兩側皆結束時，組合游標才會結束。

`step_by(n)` 會產生第一個項目，並捨棄在各次產生之間跳過的項目。`inspect(f)` 會依呼叫端讀取的順序，將每個產生的項目借給回呼一次；在回呼返回後，呼叫端會收到同一個項目。

`cloned()` 會對從任一端產生的每個參考呼叫一次項目的 `Clone.clone`；空輪詢則不進行複製。`cycle()` 會儲存一份起始游標的複本。當目前游標結束時，它會捨棄該游標並對全新複本輪詢一次；若該次輪詢為空，呼叫便回傳 `Maybe.None`。

`enumerate().next_back()` 會在從尾端輪詢前先讀取內部游標的精確長度（包含空游標）。反向讀取保留與正向讀取相同的以零為起點索引。

`scan(state, f)` 會在內部游標產生項目時呼叫 `f`。回呼可以修改儲存的狀態並回傳 `Maybe.None`，後續輪詢會從更新後的狀態繼續。

`filter(predicate)` 會測試項目直到找到要產生的項目為止。述詞會收到每個走訪項目之共享參考。在雙端游標上，`next_back()` 會依反向順序測試項目。

當內部游標是雙端且具精確長度時，`take(n).next_back()` 會產生前 `n` 個項目中最後一個剩餘項目，並在回傳前捨棄超過該前綴的任何項目。若 `skip(n)` 在略過期間遇到 `Maybe.None`，該次輪詢會計入 `n`；後續呼叫會繼續扣除剩餘的略過次數。

`flat_map(f)` 會依序讀取 `f` 回傳的每個游標。每個觸及到的外層項目都會執行一次回呼，並在目前內層游標第一次回傳 `Maybe.None` 後讀取下一個外層項目。當外層游標已融合（fused）時，產生的游標也會是已融合的。

`flatten()` 會對每個外層項目呼叫 `into_iter()` 並依序產生內層項目。來自內層游標的第一個 `Maybe.None` 會結束該內層游標。即使內層游標在回傳 `Maybe.None` 後仍可恢復，已融合的外層游標也會讓展平後的游標維持已融合。

`intersperse(separator)` 回傳的游標會在每對連續項目之間複製一次儲存的分隔符號。`intersperse_with(make_separator)` 則在相同位置呼叫提供的工廠函式。空輸入與單元素輸入不使用分隔符號。兩個轉接器都會在產生分隔符號前先讀取下一個項目，並保留該項目供下次呼叫使用。

`interleave` 會先從第一個游標讀取，再從第二個游標讀取，在兩者皆有項目時交替進行。當其中一個游標耗盡時，另一側會提供剩餘項目。兩個具相同項目型別的已融合游標會產生已融合的游標。例如，將 `1, 2, 3` 與 `7` 交錯會產生 `1, 7, 2, 3`。

### 慣用鏈式呼叫 {#idiomatic-chains}

```verum
// sum of squares of odd numbers in 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// first prime > 1000
let p = count_from(1001).find(|n| is_prime(n));

// dedupe a sorted list and join with commas
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produce a Map<Int, List<Text>> grouped by length
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### 轉接子（`Transducer`、`StatefulTransducer`、`Reducer`、`ReduceResult`） {#transducers-transducer-statefultransducer-reducer-reduceresult}

轉接子將序列轉換與底層來源或累加器解耦組合，並透過二階多型（rank-2 polymorphic）步進函式（`fn<R>(...)`）在單次走訪中執行。這四個型別——加上 `Continue` 與 `Reduced` 建構子——皆由 `core.base` 重新匯出。

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// 方法：unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* rank-2 polymorphic step transformation */ };
public type StatefulTransducer<A, B, S> is { /* initial state + stateful rank-2 transform */ };
```

#### 無狀態與具狀態轉接子工廠（`Transducer` 模組） {#stateless-and-stateful-transducer-factories-transducer-module}

| 工廠函式 | 結果型別 | 行為 |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | 包裝自訂的二階步進轉換。 |
| `Transducer.identity()` | `Transducer<A, A>` | 原封不動傳遞所有元素。 |
| `Transducer.map(f)` | `Transducer<A, B>` | 對每個元素套用 `f: fn(A) -> B`。 |
| `Transducer.filter(pred)` | `Transducer<A, A>` | 保留滿足 `pred(&item)` 為 `true` 的元素。 |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | 以 `f: fn(A) -> Maybe<B>` 映射並捨棄 `Maybe.None`。 |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | 在 `pred(&item)` 成立時傳遞元素，之後發送 `ReduceResult.Reduced` 訊號。 |
| `Transducer.inspect(f)` | `Transducer<A, A>` | 在不改變串流的情況下呼叫 `f(&item)`。 |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | 先執行 `first: Transducer<A, B>` 再執行 `second: Transducer<B, C>`。 |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | 由左至右摺疊 `List<Transducer<A, A>>`。 |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | 最多產出 `n` 個元素後提早結束。 |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | 略過前 `n` 個元素。 |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | 略過開頭符合 `pred` 的元素。 |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | 捨棄連續重複的元素（`A: Eq + Clone`）。 |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | 將每個元素與其零基底索引配對。 |

可使用 `StatefulTransducer.new(initial, transform)` 建構自訂的具狀態轉接子，並以 `into_parts()` 拆解。透過 `Iterator` 驅動轉接子：

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R`（遇到 `ReduceResult.Reduced` 時短路返回；請注意跨模組 `Iterator` 接收器目前須先經過一個中間轉接器才能呼叫 `reduce_with`）

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### 常見陷阱 — 重複使用已消耗的迭代器 {#pitfall-re-using-a-consumed-iterator}

除非實作了 `Clone`，否則迭代器皆為單次使用。當你只想消耗迭代器的前半部並在之後繼續迭代時，請使用 `.by_ref()`。

### 迭代器建構子與反向配接器 {#iterator-constructors-and-reverse-adapter}

`core.base` 從 `core.base.iterator` 重新匯出獨立的迭代器建構子與型別：`range`、`range_inclusive`、`empty`、`once`、`once_with`（`OnceWith`）、`repeat`、`repeat_n`、`repeat_with`（`RepeatWith`）、`count_from`、`from_fn`、`unfold`、`successors`，以及雙端反向配接器 `Rev`。

---

## Cell（內部可變性） {#cells-interior-mutability}

### `Cell<T>` — 基於複製、`!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // requires T: Clone
c.replace(100);      // returns old value
c.take();            // returns value, leaves Default (T: Default)
c.update(|v| v + 1); // apply function in-place
```

### `RefCell<T>` — 執行期借用檢查、`!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panics if any borrow active
    w.push(1);
}
{
    let r = rc.borrow();           // panics if mutable borrow active
    print(f"{r.len()}");
}

// Non-panicking variants:
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — 單次寫入 {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — 惰性計算 {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // computes on first call, caches
```

### 協定實作 {#protocol-implementations}

| 型別 | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | —（內部可變性） | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | —（內部可變性） | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | 是 | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` 與 `RefCell` 刻意**省略 `Hash`**——內部可變性會讓所含的值（進而讓雜湊值）在插入與查詢 `Map<Cell<T>, V>` 之間發生變化，破壞映射的不變量。`OnceCell<T>` 則為單次寫入：一旦 `set()` 成功，`Eq` 與 `Hash` 看到的永遠會是同一個值，因此 `Hash`–`Eq` 不變量成立，`Map<OnceCell<T>, V>` 亦屬健全。

`Cell` / `OnceCell` 的 `Display` 會透明地委派給內部值的 `Display`；包裝器對面向使用者的輸出而言是不可見的。當沒有任何可變借用處於作用中時，`RefCell` 的 `Display` 也會採取同樣做法，否則會退回為哨兵字樣 `<borrowed>`（因為在存在可變借用的同時發放供 `fmt` 使用的共享借用會違反動態借用檢查；印出哨兵字樣比在格式化器機制內引發 panic 更為可取）。

執行緒安全的對應型別請參閱 [`core.sync`](/zh-tw/docs/stdlib/sync)（`AtomicInt`、`Mutex`、`RwLock`、`OnceLock`）。

---

## `Heap`、`Shared`、`Cow`、`Pin` {#heap-shared-cow-pin}

| 型別 | 語意 |
|---|---|
| `Heap<T>` | 唯一（unique）堆積配置；受 CBGR 追蹤 |
| `Shared<T>` | 原子參考計數；若 `T: Send + Sync` 則為 `Send + Sync` |
| `Weak<T>` | 指向 `Shared<T>` 的非擁有參考（用來打破循環參考） |
| `Cow<T>` | 寫時複製（clone-on-write）—— 在呼叫 `.to_mut()` 前皆為借用 `&T` |
| `Pin<T>` | 包裝一個值並提供對其的共享存取 |
| `ManuallyDrop<T>` | 包裝 `T` 以防止自動呼叫 `drop` |
| `MaybeUninit<T>` | 包裝可能未初始化的記憶體；提供安全的初始化介面 |

### `Heap<T>` {#heap}

`Heap<T>` 擁有一筆記憶體配置。以傳值方式傳遞擁有者會轉移擁有權。若要借用載荷，`as_ref()` 與 `as_mut()` 會將擁有者儲存的世代（generation）與紀元（epoch）與配置標頭比對；若不符則會引發 panic。

**建構**

```verum
Heap.new(value: T) -> Heap<T>                          // panics on OOM
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // bit-pattern 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // non-panicking
```

`Heap.new_default()` 與 `Heap<T>` 的 `Default` 實作會配置由 `T.default()` 回傳的值。記錄型別可透過自身的 `Default` 實作提供初始欄位值。

**解參考（受 CBGR 檢查）**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // implicit deref via Deref protocol — same CBGR check
```

**取出或轉移載荷**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` 會將值移出並釋放配置。`into_raw()` 會保留配置存活並將其管理責任轉移給呼叫端。若要取回擁有權，請在 `unsafe` 區塊中以 `into_raw()` 回傳的指標呼叫一次 `Heap.from_raw(p)`。`leak()` 會消耗擁有者並回傳一個可變參考；在擁有者離開作用域後，該配置仍會保持存活。

**CBGR 內省**

使用下列方法來檢視擁有者及其配置標頭。

```verum
h.generation()         -> UInt32     // cached value from construction
h.epoch()              -> UInt16     // cached value from construction
h.is_valid()           -> Bool       // both gen + epoch agree with header
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // re-read header atomically (Acquire)
h.current_epoch()      -> UInt16     // re-read epoch from header
h.header_epoch()       -> UInt32     // alias of current_epoch (UInt32 shape)
h.capabilities()       -> UInt16     // header capability bits
h.header_size()        -> Int        // CBGR header byte size (32)
```

`generation()` 與 `epoch()` 會讀取儲存在擁有者上的值。`header_generation()` 與 `current_epoch()` 則會以 Acquire 記憶體序從配置標頭讀取對應的值。

**協定實作**

| 協定 | 約束 | 行為 |
|---|---|---|
| `Deref` / `DerefMut` | 總是實作 | `*h` 呼叫 `as_ref` / `as_mut`（受 CBGR 檢查） |
| `Drop` | 總是實作 | 當沒有作用中的 hazard domain 時，直接走快速路徑執行載荷 `drop` 與 `cbgr_dealloc`；否則委派給 `core.mem.hazard.retire_cbgr_with_drop`，立即撤銷世代，並在任何 `HazardGuard` / `ThinRefGuard<T>` 釘選該區塊期間延後載荷 `drop` 與釋放。 |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` —— 獨立配置 |
| `Debug` | `T: Debug` | 包裝為 `Heap(<inner>)` |
| `Display` | `T: Display` | 透明 —— 委派給 `T.fmt`，包裝器不可見 |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` 與 `Weak<T>` {#shared-and-weak}

```verum
// `new` is the only associated function here; the rest are METHODS.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

對弱參考控制代碼（handle）進行傳值複製與明確呼叫 `clone()`，各自會增加一個弱觀察者；將控制代碼存入記錄中則會賦予該記錄自身的觀察者。在最後一個強擁有者被捨棄後，既有的觀察者仍可被複製，且其 `upgrade()` 呼叫會回傳 `Maybe.None`。

`Weak<T>` 具備基於身分的 **`Eq`** 與 **`Hash`** —— 兩個 `Weak<T>` 若且唯若源自同一個 `Shared<T>` 配置（`pointer + generation + epoch` 相符），才判定為相等。這是弱參考控制代碼唯一健全的相等性定義：若要比較內部值，就必須先升級再解參考，但若另一條執行緒在比較途中捨棄了最後一個 `Shared`，升級便會失敗，進而破壞遞移性。身分相等性讓 `Map<Weak<T>, V>` 得以運作（例如打破循環參考的快取、以弱參考為鍵的觀察者登錄表）。`Weak<T>` 的 `Debug` 會呈現為 `Weak { gen: N, epoch: M, alive }` 或 `… dropped }`，供事後傾印偵錯而不洩漏原始指標。

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clones if Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>`（`public type affine Pin<T> is { storage: Heap<T> }`）將其載荷擁有於一塊 `Heap<T>` 配置中，即使包裝器被移動，該記憶體位址依然保持穩定。對任意 `T`，透過 `get_ref()`／`as_ref()` 進行的共享存取皆會讓載荷維持在原位。

`pin.set(value)` 要求 `T: Unpin`。它會儲存替換值並回傳先前的值。呼叫端取得該先前值的擁有權，且當 `T` 為線性型別時必須將其消耗。呼叫 `pin.into_inner()` 會取出載荷（同樣要求 `T: Unpin`）。

### 原始指標與記憶體輔助函式 {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // mem leaks
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // 就地交換兩個值
copy(dst, src, count)                          // 重疊安全複製
copy_nonoverlapping(dst, src, count)           // 非重疊複製
memcmp(a, b, count)                            // 原始位元組比較
slice_from_raw_parts(ptr, len)                 // 不安全的 &[T]
slice_from_raw_parts_mut(ptr, len)             // 不安全的 &mut [T]
try_alloc(layout)  try_alloc_zeroed(layout)    // 可失敗配置
try_realloc(ptr, old_layout, new_size)
```

### 協定實作 — `Display` 為透明、`Debug` 為包裝 {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory` 中的智慧指標型別刻意在 **`Display`** 與 **`Debug`** 之間保持不對稱性：

| 型別 | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` —— 包裝器不可見 | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` —— 包裝器不可見 | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` —— 不可見 | `Borrowed(<inner>)` / `Owned(<inner>)` |

**設計理由**：

  * `Display` 用於**面向使用者的呈現** —— `print(x)`、`f"…{x}…"`、網路協定錯誤主體、日誌行。盒裝（box）類型的指標在這一層概念上應是不可見的：`print(Heap.new(42))` 應該輸出 `42`，而非 `Heap(42)`。

  * `Debug` 用於**結構化日誌載荷** —— `core.base.log.{trace,debug,info,warn,error}`、`f"…{x:?}…"`、gdb 風格傾印、快照序列化器。在這裡包裝器**本身就是資訊**：在事件分析時，知道這是 `Heap("hello")` 而非單純的 `"hello"`，能區分「堆積上擁有」與堆疊上的值。

此區分與上方的 [`Display + Debug + Eq` 三元組錯誤型別合約](#the-display-debug-eq-triple-error-type-contract) 一致 —— 每個公開的標準程式庫指標型別皆提供 `Display + Debug + Eq + Hash + Clone + Default + Ord`（依內部型別的約束而定）。

完整的記憶體原語請參閱 [`mem`](/zh-tw/docs/stdlib/mem)。

---

## `panic` 與斷言 {#panic-and-assertions}

### 觸發 panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immediate; no unwinding
exit(code) -> !
```

### 斷言 {#assertions}

核心斷言 —— 一律啟用，失敗時觸發 panic：

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

擴充斷言（為參考品質測試而新增 —— 請參閱 **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)**）：

```verum
// Float comparison with tolerance — use this INSTEAD of assert_eq
// on any Float-typed value; direct IEEE-754 equality is almost never
// what you want after arithmetic.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Inclusive-range check: fails if v < lo or v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Sorted-ascending check over &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Membership check. O(n) linear scan.
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Expects the closure to panic. Succeeds iff it does; fails the
// assertion if the closure returns normally. Implemented via
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

僅限除錯的變體 —— 在發行建置（release build）中會被移除：

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### 標記函式 {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### 攔截 panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

當回呼內部會 `await` 非同步作業時，請使用 `catch_unwind_async`。正常回傳會產生 `Result.Ok(value)`。透過該回呼展開（unwind）的 panic 會產生與同步操作相同的訊息與原始碼位置。

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### 編譯期輔助函式 {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

在啟用堆疊展開（unwinding）時，若回呼觸發 panic，`catch_unwind` 會回傳 `Result.Err(PanicInfo)`。對於由 `panic_at` 引發的 panic，`info.location()` 會以 `Maybe.Some` 回傳記錄的檔案、行號與欄號；對於 `panic(message)` 則回傳 `Maybe.None`。`resume_unwind` 會保留原始訊息與位置。

不安全函式 [`core.sys.init.set_panic_handler`](./sys.md#initialization) 可安裝一個在 panic 開始時執行一次的回呼。它會透過 `&SysInitPanicInfo` 接收訊息、檔案、行號與欄號。編譯器必須能證明該呼叫以及任何已擷取值的清理作業都能在不暫停（suspend）的情況下完成。預設處理器會將 panic 詳情寫入標準錯誤。

### `dbg` — 印出並穿透回傳 {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — 行程環境 {#env-process-environment}

### CLI 引數 {#cli-arguments}

`args()` 會以 `List<Text>` 回傳程式名稱及其後的引數。在直譯器中，索引 0 為輸入路徑；在原生可執行檔中，則為作業系統提供的程式名稱。傳給程式的空引數與字面 `--` 值各佔一個位置。

`args_count()` 回傳項目總數。`arg(i)` 以 `Maybe<Text>` 讀取單一項目，超出串列範圍的索引則回傳 `Maybe.None`。`args_os()` 會回傳迭代相同文字項目的 `Args` 迭代器。在作業系統邊界上，格式不正確的 UTF-8 會以標準替換字元解碼。

### 環境變數 {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // iterator over (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` 為 `NotPresent | NotUnicode(List<Byte>)`。

`vars()` 會取得行程環境的快照。每個配對包含變數名稱與其值（包含空值或值內的任何 `=` 字元）。呼叫之後所做的變更僅對新的迭代器可見。

### 標準位置 {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME or USERPROFILE
user() -> Maybe<Text>           // USER or USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL or COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP or /tmp
```

### 平台資訊 {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" or "windows"
```

### 結束程式 {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### 路徑公用函式 {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // splits PATH-style string
```

---

## `Data` — 動態型別值 {#data-dynamic-typed-value}

當你確實無法預知結構綱要時（例如讀取任意的 JSON 設定檔），`Data` 即是類 JSON 的動態值：

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### 建構與剖析 {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### 型別述詞與存取器 {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### 物件與陣列存取 {#object-and-array-access}

物件使用 `Text` 鍵，陣列使用 `Int` 索引。中括號會選取儲存的 `Data` 值，因此像 `root["items"][0]` 這樣的運算式可以追蹤巢狀值。遺漏的鍵、超出範圍的索引或容器種類不符都會觸發 panic。

在 macOS 上，當建構包含陣列與第二個欄位的 `Data` 物件時，原生程式碼可能會在第一次查詢之前就異常中止；直譯器則可正常建構並索引該物件。

| 操作 | 結果 |
|---|---|
| `value.get(key)`、`value.at(index)` | 當槽位存在時，於 `Maybe.Some` 中回傳共享參考。 |
| `value.get_mut(key)`、`value.at_mut(index)` | 於 `Maybe.Some` 中回傳可變參考。透過該參考寫入會更新容器。 |
| `value.keys()`、`value.values()` | 從物件取得可選的鍵串列或值串列。 |

若鍵不存在、索引為負數或超出範圍，或容器種類不符，可選查詢會回傳 `Maybe.None`。包含 `Data.Null` 的槽位仍會產生 `Maybe.Some`。

### 合併與文字輸出 {#merging-and-text-output}

`value.merge(&other)` 與 `value.deep_merge(&other)` 用於合併值。`value.to_json()` 輸出 JSON，而 `value.to_json_pretty()` 則加上縮排；物件鍵與文字值會加上引號並進行跳脫。`value.to_string()` 對文字值會回傳原始字元，對其他變體則採用緊湊的 JSON 形式。

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

對於具固定綱要的資料，請優先使用加上 `@derive(Serialize, Deserialize)` 的專用記錄型別 —— 請參閱下方的 [`serde.vr`](#serialisation-serialize-deserialize)。

---

## 序列化 — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

實際格式由對偶協定 `Serializer` / `Deserializer` 的實作提供（每種格式各一組實作：JSON、TOML、YAML 等）。大多數使用者型別只需加上 `@derive(Serialize, Deserialize)`，並交由 [`core.encoding`](/zh-tw/docs/stdlib/encoding) 或 [`core.configuration`](/zh-tw/docs/stdlib/configuration) 中的格式驅動程式負責序列化。

輔助建構器：

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | 格式驅動程式在開始記錄時借用其作用中的序列化器。 |
| `RecordSerializer.serialize_field(name, &value)` | 寫入欄位名稱，再要求該值將自身序列化至同一格式。 |
| `RecordSerializer.end()` | 消耗寫入器並回傳該格式之 `serialize_none()` 的輸出。 |

名稱錯誤會在格式收到欄位值之前中止欄位寫入。欄位值錯誤則會在名稱寫入之後回傳給呼叫端。僅儲存純量計數器的格式，可在成功寫入欄位或處理欄位錯誤後，以 `end()` 結束同一個寫入器。若格式保留指向欄位值的參考，該值必須在格式使用期間保持存活。

`SerdeError` 是通用錯誤型別，其建構子包含 `unexpected_type(expected, found)`、`missing_field(name)` 與 `unknown_field(name)`。

---

## `error` — 堆疊回溯與錯誤鏈 {#error-backtraces-and-chains}

`StackFrame` 公開其函式名稱、檔案名稱、行號與欄號。透過 `frames()` 可依由最內層至最外層的順序讀取 `Backtrace` 的訊框（frame）。

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| 方法 | 結果 |
|---|---|
| `Backtrace.capture()` | 在直譯器中擷取目前的 VBC 呼叫堆疊；原生程式碼回傳空回溯。 |
| `Backtrace.from_frames(frames)` | 依序保留提供的訊框。 |
| `bt.frames()` | 借用訊框串列。 |
| `bt.is_empty()`、`bt.len()` | 回報串列是否為空及包含多少個訊框。 |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### 錯誤鏈輸出 {#chain-rendering}

`format_error_chain(&error)` 會先回傳第一筆描述，接著針對每個來源錯誤附加一行以 `caused by: ` 開頭的說明。`ErrorChain.new(&error)` 同時實作了 `Iterator` 與 `IntoIterator`，並會依序產生相同的描述，因此可以直接在 `for cause in ErrorChain.new(&error)` 迴圈中消耗，或以 `next()` 手動推進。一旦迭代器回傳 `Maybe.None`，後續呼叫皆回傳 `Maybe.None`。

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — 結構化日誌協定 {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### 等級建構子（獨立函式） {#level-constructors-free-functions}

供偏好獨立函式風格而非 `LogLevel.Trace` 的 `mount` 匯入點使用：

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` 本身實作了 `Eq`、`Ord`、`Clone`、`Copy`、`Hash`、`Display`、`Debug`、`Default`（預設為 `Info`）；`severity()` → `0..4` 與 `name()` → `"TRACE".."ERROR"` 則是最常用的存取器。

### `LogRecord` 建構 {#logrecord-construction}

*可鏈式呼叫的建構方法（每次皆回傳新記錄）：*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 標準 3 引數形式 |
| `LogRecord.simple(level, message)` | 捷徑形式，`fields = []` |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — 命令式建構器 {#logrecordbuilder-imperative-builder}

適用於需跨越不同控制流程路徑組裝記錄的場合（例如在最終定案前依條件附加欄位）：

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

預設值：`Info`／空訊息／無欄位／無原始碼位置。

### 搭配提供者記錄日誌 {#logging-with-a-provider}

`trace`、`debug`、`info`、`warn` 與 `error` 會將其等級與訊息轉發給目前作用域中的日誌器。請在使用這些操作的函式上宣告 `using [Logger]`，並透過 `provide` 提供後端實作。

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` 會捨棄所有訊息。若要提供應用程式後端，請在其型別上實作 `Logger.log` 與 `Logger.is_enabled`。巢狀的 `provide Logger` 會在該區塊內選用內層後端，並在區塊結束時恢復外層後端。[上下文提供者](./context.md)

---

## `coinductive` — 生產力與雙模擬分析 {#coinductive-productivity-bisimulation-analysis}

使用 `corec_call` 記錄遞迴呼叫及其守衛深度（guard depth）。`check_productivity` 會回報未受守衛呼叫的名稱。針對可觀察行為，可用 `trace` 從帶標籤的觀察建構軌跡。

`bisimilar_up_to(left, right, depth)` 會依序比較標籤與載荷。`Distinct.divergence_at` 是第一個出現差異的觀察之以零為起點索引，包含僅存在於單側的觀察。`Bisimilar.observed_depth` 計算在指定界限內相符的觀察數量。界限為零時不會檢查任一軌跡。

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## 強制轉型標記協定（`core.base.coercion`） {#coercion-marker-protocols-core-base-coercion}

環層級 0（`primitive`，由 `core.prelude` 重新匯出）。`core.base.coercion` 以空標記協定取代型別檢查器中寫死的型別名稱清單，讓型別透過 `implement` 區塊選擇加入。

| 協定 | 型別合一器強制轉型規則 | 典型實作型別 |
|---|---|---|
| `IntCoercible` | 在算術、比較與索引上下文中進行雙向 `Self ↔ Int` 強制轉型（執行期轉換仍取決於 `Cast` / `From<Int>`）。 | FFI 控制代碼、`FileDesc`、`Duration`、位元旗標 |
| `TensorLike` | 在數學運算式中進行雙向 `Float ↔ Tensor<Float>` 強制轉型。 | `DynTensor<T>`、`Vector<T>`、`Tangent<T>`、`Cotangent<T>` |
| `Indexable` | **僅為宣告式標記**——不會被合一器讀取；為讀者記錄 `[i: Int]` 索引支援。 | `List<T>`、切片、`Range` |
| `RangeLike` | 在預期 `(Maybe<USize>, Maybe<USize>)` 切片範圍形狀處接受區間值。 | `Range`、`RangeInclusive`、`RangeFrom`、`RangeTo` |
| `BytewiseFfi` | 跨作業系統／ABI 邊界進行雙向 `[Byte]` ↔ 緊湊 FFI 記錄強制轉型。 | `Sockaddr`、`SockaddrIn`、各平台 `sockaddr` 記錄 |
| `SizedNumeric` | 具固定大小數值型別與純量包裝器之間的交叉強制轉型；**不同於 `Numeric`**（不要求算術方法）。 | `UInt8`..`Int128`、`Float32`/`Float64`、`Duration`、`Instant` |
| `ArrayCoercible` | 在預期單參數有序容器 `C<T>` 處允許固定大小陣列字面值 `[T; N]`。 | `List<T>`（請**勿**為無序集合或映射實作） |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## 原語方法（`primitives.vr`） {#primitive-methods-primitives-vr}

內建數值、布林與字元型別上的固有方法（`core/base/primitives.vr`）。此處精選重點項目——完整的固定大小整數（`Int8`..`Int128`、`UInt8`..`UInt128`、`ISize`、`USize`、`Float32`）矩陣請參閱原始碼。

對於有號與無號整數接收器，`x.min(y)` 與 `x.max(y)` 會依接收器的整數順序選取較小或較大的運算元。在滿足 `lo <= hi` 的情況下，`x.clamp(lo, hi)` 於低於區間時回傳 `lo`、高於區間時回傳 `hi`，位於區間內則回傳 `x`。這三個方法皆保留完整的整數寬度，包含 `Int128` 與 `UInt128`。

數值的 `value.format_width(width, fill)` 會輸出預設的十進位文字，並在左側填補字元。負號也計入寬度。例如，寬度為 4 且填充字元為 `.` 時，`-7` 會呈現為 `..-7`。寬度小於或等於數字長度時則保留所有位數。

數值方法 `to_ne_bytes` 與 `from_ne_bytes` 使用編譯目標的位元組序。每個值佔用其完整的儲存寬度。例如，`Int` 產生包含 8 個元素的 `List<Byte>`，而 `UInt128` 產生 16 個元素的 `List<Byte>`。這些串列具有獨立擁有權且可變。`Int32`、`UInt32` 與浮點數型別則使用固定長度位元組陣列。`ISize` 與 `USize` 使用長度等於目標指標位元組寬度的 `List<Byte>`。傳給 `from_ne_bytes` 的串列必須恰好包含接收器型別所需的位元組數。

### `Int`（64 位元有號整數） {#int-64-bit-signed}

```text
constants:    Int.MIN  Int.MAX  Int.BITS
predicates:   is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmetic:   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
              midpoint, abs_diff, ilog2, ilog10
checked:      checked_add, checked_sub, checked_mul, checked_div, checked_rem,
              checked_neg, checked_shl, checked_shr, checked_pow
wrapping:     wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
              wrapping_neg, wrapping_shl, wrapping_shr
saturating:   saturating_add, saturating_sub, saturating_mul, saturating_pow
overflowing:  overflowing_add, overflowing_sub, overflowing_mul,
              overflowing_shl, overflowing_shr (-> (Int, Bool))
bits:         leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
bytes:        to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
              to_ne_bytes, from_ne_bytes (List<Byte>)
euclidean:    div_euclid, rem_euclid
conversion:   to_float, to_binary, to_hex, to_octal, to_text, format_width,
              Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

當量值必須涵蓋所有 `Int`（包含最小負數）時，請使用 `n.unsigned_abs()`。其 `UInt64` 結果能精確表示 `Int.MIN` 的量值 `9223372036854775808_u64`。若要解析十進位文字，請使用 `text.parse_int()`（位於 `core.text`）或 `FromStr`。

### `Float`（64 位元 IEEE 754） {#float-64-bit-ieee-754}

```text
constants:    Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
              Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
              Float.PI  Float.E
constructors: Float.infinity(), Float.neg_infinity(), Float.nan()
classify:     is_nan, is_infinite, is_finite, is_normal, is_subnormal,
              is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmetic:   abs, signum, recip, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
              ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trig:         sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
              to_degrees, to_radians
hyper:        sinh, cosh, tanh, asinh, acosh, atanh
ops:          min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
bytes/bits:   to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
              from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion:   to_int, to_text, to_precision(n), format_width
```

若要將十進位文字解析為 `Float`，請使用 `text.parse_float()`（位於 `core.text`）或 `FromStr`。

`Float32` 採用 IEEE 754 binary32 精度。從 `Float` 轉型、`_f32` 字面值，以及指派給 `Float32` 綁定的字面值，全都會捨入至該精度。例如，`16777217.0 as Float32` 放大回 64 位元時會成為 `16777216.0`。`Float32.to_bits()` 回傳 `UInt32`。`1.0_f32` 的編碼為 `0x3f800000`，而 `1e-40` 在 binary32 中屬於次正規數（subnormal）。

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 or 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` 實作了 `Display`、`Debug` 與 `ToString`（輸出 `"true"` / `"false"`）。若要從文字解析布林值，請呼叫 `text.parse_bool()`（位於 `core.text`）。

### `Char` {#char}

```text
classify: is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
          is_control, is_digit(radix), is_uppercase, is_lowercase
case:     to_uppercase, to_lowercase
digits:   to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encoding: len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

其餘 Unicode 分類（`general_category`、`GeneralCategory`、`is_valid_unicode`、`encode_utf16`、`escape_unicode`、`escape_default`、ASCII 輔助函式與 `CharPattern`）位於 [`core.text`](/zh-tw/docs/stdlib/text#char)。

### `Byte`（`UInt8` 的別名） {#byte-alias-for-uint8}

```text
ascii:      is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
            is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmetic: checked_add, saturating_add, wrapping_add,
            checked_sub, saturating_sub, wrapping_sub
conversion: to_int (-> Int)
```

由於 `Byte` 是 `UInt8` 的型別別名，所有 `UInt8` 常數（`MIN = 0`、`MAX = 255`、`BITS = 8`）以及數值／位元方法（`min`、`max`、`clamp`、`checked_*`、`wrapping_*`、`saturating_*`、`overflowing_*`、`count_ones`、`leading_zeros`、`to_hex`、`UInt8.from_str_radix` 等）皆可使用。若要從 `Int` 轉換，請使用明確轉型（`n as Byte`）或受檢的 `TryFrom`。

---

## 版本控制、模式比對與字串距離 {#ids-and-versioning}

:::info{title="唯一識別碼位於 core.id"}
UUID（RFC 9562 v4/v7）、ULID、NanoID 與 Snowflake 識別碼產生器屬於環層級 2 [`core.id`](/zh-tw/docs/stdlib/id)（`mount core.id.{uuid, ulid, nanoid, snowflake};`）。
:::

### `semver` — 語意化版本 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` 公開了以下欄位（`major: UInt64`、`minor: UInt64`、`patch: UInt64`、`pre_release: List<Text>`、`build_meta: List<Text>`），並同時提供存取方法 `major()`、`minor()`、`patch()`（回傳 `UInt64`）以及 `prerelease_identifiers()`（回傳 `&List<Text>`，正式發行版本為空）。`SemVer.parse` 用於讀取完整的版本字串。`SemVer` 實作了 `Display`（包含建置中繼資料）、`Debug`（`SemVer(...)`）、`Eq`、`Ord`、`Clone` 與 `Hash`。

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` 依序比較主版本、次版本與修訂版本。相同版本號時，預先發行版本（prerelease）排在正式發行版本之前。比較預先發行識別碼時會依序進行，且純數字識別碼排在英數字識別碼之前；若具有共同前綴，則較短的串列排在前面。建置中繼資料不影響版本優先序。

`compare_prerelease` 僅將預先發行部分與已剖析的 `&List<Text>` 比較並回傳 `Ordering`，不進行識別碼驗證。純數字預先發行識別碼可超過 `UInt64` 範圍。

### 版本需求 {#version-requirements}

針對[已發佈的相依套件](/zh-tw/docs/reference/verum-toml#version-requirements)，請使用 `core.base.semver_constraint.parse_cargo`。`parse_extended` 與其別名 `parse` 亦支援以 `||` 分隔的替代條件，以及比較子之間使用空白或 Tab。每個替代條件最多允許 32 個比較子。不支援連字號範圍與括號。

兩個剖析器皆回傳 `Result<SemVerConstraint, SemVerConstraintError>`。數字版本分量必須能容納於 `UInt64`。這些分量與純數字預先發行識別碼皆不允許前導零。預先發行與建置後綴必須搭配完整的 `major.minor.patch` 版本。

`matches_default` 僅在相符的替代條件明確提及具有相同主、次與修訂版本的預先發行版本時，才會接受預先發行版本。`matches_allow_prerelease` 會移除此條件，但仍會檢查各比較運算。建置中繼資料對比對結果沒有影響。

### `glob` — Shell 風格模式比對 {#glob-shell-style-pattern-matching}

環層級 2（`data`）。透過 `mount core.base.glob;` 掛載。

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * does not cross /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| 函式／型別 | 簽章／變體 |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>`（區分大小寫） |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool`（單次編譯並比對；無效模式回傳 `false`） |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape`（`Display`、`Debug`、`Eq`） |

| 語法形式 | 比對對象 |
| ---- | ------- |
| `*` | 非分隔符號字元序列 |
| `**` | 任意數量的路徑區段 |
| `?` | 單一非分隔符號字元 |
| `[abc]` / `[a-z]` / `[!abc]` | 字元類別／範圍／否定類別（亦接受 `^`） |
| `\c` | 字面字元 `c` |

`**` 遵循 `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` —— 即標準的 `.gitignore` / 工作區資訊清單慣例。比對以單一布林列進行疊代運算，最壞情況時間複雜度為 `O(|pattern| * |path|)`，無遞迴回溯。

### `string_distance` — Levenshtein 與 Jaro-Winkler（`core.base.string_distance`） {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

環層級 2（`data`）。用於拼寫建議、模糊搜尋與記錄連結的位元組層級編輯距離與相似度輔助函式。透過 `mount core.base.string_distance;` 掛載。

| 函式 | 簽章 | 備註 |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | 精確編輯距離（插入／刪除／替換）；時間複雜度 `O(m * n)`，透過滾動列達成 `O(min(m, n))` 空間。 |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | 當一列中所有儲存格皆超過 `max` 時提早中止並回傳 `Maybe.None`。 |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 位於 `[0.0, 1.0]` 區間的 Jaro 相似度。 |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | 當基礎相似度至少為 `0.7` 時，加上最多 4 位元組共同前綴加成（`0.1 * prefix * (1 - jaro)`）的 Jaro 相似度。 |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | 回傳在 `max_distance` 範圍內的 `(best_index, distance)`。 |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | `levenshtein` 的 `Text` 便利包裝函式。 |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro` 的 `Text` 便利包裝函式。 |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | `jaro_winkler` 的 `Text` 便利包裝函式。 |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | 回傳在 `max_distance` 範圍內最接近候選項目的複本。 |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | 依距離升冪排序的前 `n` 組 `(candidate, distance)` 配對（同距離依輸入順序排列）。 |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## 根層級結果別名與版本常數 {#root-result-aliases-and-version-constants}

`core.base` 也匯出了便利結果別名 `TextResult<T>`（`Result<T, Text>`）與 `StdResult<T>`（`Result<T, Error>`），以及標準程式庫版本常數 `VERSION`（`&Text`）、`VERSION_MAJOR` / `MAJOR_VERSION`、`VERSION_MINOR` / `MINOR_VERSION` 與 `VERSION_PATCH` / `PATCH_VERSION`。

---

## 另請參閱 {#see-also}

- **[collections](/zh-tw/docs/stdlib/collections)** —— `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet`。
- **[text](/zh-tw/docs/stdlib/text)** —— `Text`（UTF-8 字串）、`Char`、格式化器、正規運算式、標籤字面值。
- **[mem](/zh-tw/docs/stdlib/mem)** —— CBGR 配置器與 `Heap` / `Shared` 底層實作。
- **[sync](/zh-tw/docs/stdlib/sync)** —— `Cell` 的執行緒安全對應型別、原子操作、`Mutex`、`RwLock`。
- **[語言規範 → 模式](/zh-tw/docs/language/patterns)** —— 搭配 `Maybe` / `Result` 使用的模式語法。
- **[語言規範 → 錯誤處理](/zh-tw/docs/language/error-handling)** —— `Result`/`Maybe`/`?`/`throws`/`try`/`recover`。
