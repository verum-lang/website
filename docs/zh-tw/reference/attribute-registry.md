---
sidebar_position: 4
title: "屬性登錄表"
description: "Verum 宣告屬性、有效目標、引數與驗證規則的完整參考。"
locale: "zh-tw"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/zh-tw/docs/reference/attribute-registry"
---

# 屬性登錄表 {#attribute-registry}

依用途分類的所有標準宣告屬性。每張表格皆列出屬性拼寫、有效目標以及其語意。

宣告屬性由解析器的屬性驗證器（`crates/verum_fast_parser/src/attr_validation.rs`）與標準屬性登錄表（`crates/verum_types/src/attr/standard.rs`）共同驗證。`standard.rs` 中的每個屬性皆會被 `attr_validation.rs` 辨識，同時也包含編譯器取用的規格屬性以及 `@builtin_*` 前綴。

:::caution{title="屬性驗證診斷碼與未註冊名稱"}

解析器驗證器會針對宣告屬性發出四種診斷碼：

| 診斷碼 | 意義 |
|------|---------|
| `W0400` | 未知屬性（在預設模式下會視為無操作警告而接受）。 |
| `W0401` | 有效屬性置於不支援的目標上（例如將 `@inline` 置於欄位上，或將 `@value` 置於函式上）。 |
| `W0402` | 同一個項目上出現衝突的屬性配對（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`），或在嚴格模式（`allow_unknown = false`）下遭到拒絕的未知屬性。 |
| `W0403` | 重複的不可重複屬性（`@inline`、`@cold`、`@hot`、`@repr`、`@derive`、`@verify`、`@specialize`、`@align`、`@packed`、`@optimize`、`@test`、`@bench`、`@ignore`、`@profile`、`@feature`）。 |

此外，在管線目標驗證階段（`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`，從 `phase_type_check` 呼叫），置於函式上的 `@repr` 會無條件作為編譯錯誤遭到拒絕。

**目前未註冊的屬性（發出 `W0400`）：** 以下名稱僅作為設計層級或不支援的註記記載於文件中，**並未**註冊於 `attr_validation.rs`：

- `@cap` — 不支援作為內建授權註記（請參閱[權能](/zh-tw/docs/stdlib/security/capabilities)）。
- `@fuzz` — VCS 模糊測試架構（fuzz-harness）註記（不在編譯器的屬性表中）。
- `@requires_runtime` — 未註冊的執行期功能相依性標記（尚未實作；在原始碼中會發出 `W0400`）。
- `@tactic` — 證明策略是透過策略語法宣告，而非屬性。
- `@vbc_direct_lowering` — 內部降階（lowering）標記，並非已註冊的原始碼屬性。

**Verum 命名慣例：** Verum 使用 `meta fn`、`meta name(...) { ... }`、`@derive_macro("Name")`、`@tagged_literal("tag")` 與 `@interpolation_handler("name")` 來宣告巨集——這些皆已註冊。請使用規範拼寫 `@noreturn`、`@offset(N)` 與 `@ignore`。

:::

## 快速開始 {#quick-start}

在經由屬性登錄表檢查的記錄與輔助函式上，結合使用 `@derive(Clone, PartialEq, Eq)`、`@repr(C)` 與 `@inline(always)`：

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## 衍生 {#derive}

| 屬性 | 目標 | 結果 |
| --- | --- | --- |
| `@derive(Clone)` | 名義值型別 | 使用其組成部分所宣告的操作來重建該值。 |
| `@clone(copy)` | 衍生 `Clone` 之型別的具名欄位 | 精確複製所儲存的值。需要其載體具備 `Copy` 並保留欄位所宣告的精化。 |
| `@derive(PartialEq)` | 名義值型別 | 使用各欄位的實作產生結構化比較。 |
| `@derive(Eq)` | 名義值型別 | 產生結構化比較，並要求其組成部分皆實作 `Eq`。 |
| `@derive(Hash)` | 名義值型別 | 對各欄位與和型別的啟用判別子進行雜湊。 |
| `@derive(Ord)` | 非空專案記錄型別 | 產生字典序比較。標準程式庫透過針對 `Ord` 的覆蓋實作（blanket implementation）提供 `PartialOrd`。 |
| `@derive(Default)` | 非空專案記錄型別 | 由其欄位型別的預設值建構該記錄。 |

專案中若使用不支援的衍生屬性會產生 `W0507`。需要 `Copy`、序列化、顯示或建構器（builder）的型別，除非透過工具註冊的衍生產生器建構，否則必須明確實作對應的契約。請參閱[衍生協定實作](/zh-tw/docs/language/meta/derives)。

## 佈局 {#layout}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@repr(C)` | type | 相容於 C 的記憶體佈局，不重新排序欄位 |
| `@repr(transparent)` | type（單一欄位） | 與內部欄位完全相同的佈局 |
| `@repr(align(N))` | type | 強制對齊至 `N` 個位元組 |
| `@repr(packed)` | type | 移除欄位之間的填補位元組（padding） |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | sum type | 選擇判別子（discriminant）位元寬度（亦接受有號 `Int8`..`Int64`、`Byte`、`USize`/`ISize`，以及 `u8`..`u64` 等小寫別名） |
| `@align(N)` | type, field | 強制對齊至 `N` 個位元組 |
| `@packed` | type | 移除欄位之間的填補位元組（與 `@bitfield` 衝突） |
| `@bitfield` | type | 宣告緊密打包的位元欄位容器（與 `@repr` 及 `@packed` 衝突） |
| `@bits(N)` | field | 為 `@bitfield` 型別中的欄位指定位元寬度 `N` |
| `@offset(N)` | field | 在稀疏 `@bitfield` 佈局中指定明確的位元偏移量 `N` |
| `@endian(big \| little \| native)` | type, field | 為多位元組位元欄位與序列化指定位元組序（endianness） |
| `@register_block` | type | 標記記憶體映射硬體暫存器區塊 |
| `@used` | static, const | 防止符號遭死碼消除（dead-code elimination）移除 |

[型別佈局查詢](/zh-tw/docs/language/type-properties)可為每個變體都帶有資料、且使用單一無符號 8、16 或 32 位元表示法的和型別推導其大小與對齊方式。第一個欄位會從下一個 8 位元組邊界開始。

## 驗證 {#verification}

`@verify` 屬性接受一個**語意策略**——底層求解器（單一配接器、投資組合式……）屬於實作細節，由能力路由器（capability router）挑選。各策略依嚴格單調的 ν 序數階梯排列；完整階梯與操作語意請參閱**[驗證 → 漸進式驗證](../verification/gradual-verification.md)**。

語法所允許的完整集合如下：

| 屬性 | 目標 | ν 序數 | 語意 |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | 僅執行期斷言檢查；無形式化證明 |
| `@verify(static)` | fn, type | 1 | 僅靜態型別層級驗證 |
| `@verify(fast)` | fn, type | 2 | 針對快速驗證進行最佳化（具縮短逾時的能力路由器）；在困難目標上可能犧牲完備性 |
| `@verify(complexity_typed)` | fn, type | < ω (n) | 有界算術（bounded-arithmetic）驗證（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）；多項式時間；CI 預算 ≤ 30 s。適用於密碼學協定、即時系統、嵌入式系統 |
| `@verify(formal)` | fn, type | ω | 使用預設策略的完整 SMT 驗證（建議的正式環境預設值） |
| `@verify(proof)` | fn, type | ω + 1 | 使用者提供的策略區塊；由證明核心重新檢查。優於 SMT 並支援歸納法。適用於定理 / 基礎引理 |
| `@verify(thorough)` | fn, type | ω · 2 | 最大完備性；延長逾時的投資組合競速；強制要求 `decreases` / `invariant` / `frame` |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + 跨求解器一致性驗證：兩個獨立的求解器配接器必須同時傳回 UNSAT；任何分歧皆視為 UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + 憑證具象化、核心重新檢查、多格式匯出——匯出 `.verum-cert`（Coq / Lean / Dedukti / Metamath）時必須使用 |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | 弱操作一致性（weak operational coherence）——α 憑證 + 符號化 ε 宣告；複雜度為 `\|P\|·\|φ\|` 的多項式；CI ≤ 60 s |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | 混合操作一致性——α 憑證 + 執行期 ε 監控器；軌跡有界；CI ≤ 5 min |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | 嚴格操作一致性——α/ε 雙向檢查；單指數時間；CI ≤ 30 min。適用於需要完整操作一致性的關鍵安全程式碼 |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | 合成模式——產生滿足規格的項而非檢查它；能力路由器會派送至具備合成能力的配接器（基於 SyGuS） |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 將陳述標記為借用自外部框架的可信公理。透過 `verum audit --framework-axioms` 顯示。 |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | 跨框架轉譯橋接引文。 |

可串接多個策略（`@verify([proof, static, runtime])`）以表達驗證*後備鏈（fallback chain）*——最先成功的策略勝出；後續策略則作為先備策略無法解除之驗證義務的安全網。串接順序應由左至右、從最可信開始排列；核心端的策略階梯會強制執行嚴格單調性，因此 `@verify([runtime, proof])` 會被視為格式錯誤的鏈結而遭到拒絕。

## 安全性 {#safety}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@trusted` | fn | 標記函式雖包含不安全操作但已驗證為安全（受稽核追蹤） |
| `@unsafe_fn` | fn | 標記函式需要在 unsafe 上下文中呼叫 |
| `@must_use` / `@must_use("msg")` | fn, type | 若傳回值未被使用則發出警告 |
| `@must_consume` | type | `type linear` 的別名——值必須恰好被消耗一次 |
| `@must_handle` | type | 呼叫端必須處理的錯誤/結果型別 |
| `@noescape` | param | 將受管參數借用限制於同步呼叫之內 |
| `@unreachable` | match arm, expr | 記錄此程式碼路徑為不可達 |
| `@pure` | fn | 斷言無副作用的屬性別名（建議優先使用 `pure fn` 修飾詞） |
| `@deterministic_fp` | fn | 逐位元可重現的浮點數語意。鎖定捨入模式為向最近偶數捨入（round-to-nearest-even）；禁止 FMA 收縮；將 libm 呼叫限制為 `core.math.ieee754_deterministic`。預設對非決定性被呼叫端發出警告。 |
| `@deterministic_fp(strict)` | fn | 嚴格模式：任何對非決定性浮點被呼叫端的呼叫皆視為編譯期錯誤，而非警告。 |
| `@constant_time` | fn | 將密碼學程式碼路徑標記為常數時間（constant-time） |

注意：純函式狀態規範上應於函式簽章中使用 **`pure fn`** 關鍵字修飾詞（在編譯期由 `verum_types::computational_properties` 追蹤，且無執行期開銷），而非 `@pure`。請參閱**[語言 → 屬性](/zh-tw/docs/language/attributes)**。

## 程式擷取 {#program-extraction}

`@extract*` 屬性標記構造性證明與定理以供 `verum extract` 進行**程式擷取（program extraction）**：輸出的檔案會包含該函式在目標語言中的*計算內容*。這與 `verum export` 不同，後者輸出的是供外部證明器重新檢查的*證明憑證*。

### 引數語法 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` 關鍵字引數會短路主體合成路徑——輸出器會產生一個薄包裝函式，將呼叫委派給指定的原生函式。這能在將擷取出的骨架繫結至手寫執行期基元（密碼學 stub、內建函式包裝器、外部系統呼叫）的同時，保留已驗證的表面簽章。

### 屬性表 {#attribute-table}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | 擷取為預設目標（`verum`）中的可執行程式。 |
| `@extract(<target>)` | 同上 | 擷取至 `verum` \| `ocaml` \| `lean` \| `coq`。 |
| `@extract(realize="fn")` | 同上 | 將已驗證的表面繫結至原生函式 `fn` 而非進行合成。預設目標 = `verum`。 |
| `@extract(<target>, realize="fn")` | 同上 | 結合明確目標與原生繫結。 |
| `@extract_witness` | theorem | 僅從構造性存在證明中輸出存在見證（existential witness）；證明義務會在 Verum 驗證階梯中解除，不會重新輸出。 |
| `@extract_witness(<target>)` | theorem | 同上，搭配明確目標。 |
| `@extract_witness(realize="fn")` | theorem | 將見證繫結至原生函式。 |
| `@extract_witness(<target>, realize="fn")` | theorem | 完整組合。 |
| `@extract_contract` | 精化型別函式 | 在擷取出的程式碼中將精化保留為執行期契約檢查。 |
| `@extract_contract(<target>)` | 同上 | 搭配明確目標。 |
| `@extract_contract(realize="fn")` | 同上 | 繫結至原生基元的契約包裝器。 |
| `@extract_contract(<target>, realize="fn")` | 同上 | 完整組合。 |

單一宣告可攜帶多個 `@extract*` 屬性——每個屬性都會在其目標的目錄中輸出獨立的檔案。

### 輸出路徑 {#output-paths}

`verum extract` 會為每組（宣告, 目標）配對寫入一個檔案：

| 目標 | 路徑 | 重新檢查工具 |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

可使用 `verum extract --output <dir>` 覆寫父目錄。

### 範例 {#examples}

```verum
// 預設的 Verum 擷取 — 可透過 `verum check` 重新檢查。
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 含完整主體的 OCaml 擷取。
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 僅擷取見證（Coq）。
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// 跨 FFI 邊界保留契約的擷取。
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 將已驗證的規格繫結至執行期內建函式包裝器。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// 結合 Coq 目標與原生繫結。
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 單一已驗證定義的多目標部署。
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

如需完整指南——包含涵蓋矩陣、稽核軌跡、常見陷阱與建置管線整合——請參閱**[驗證 → 程式擷取](/zh-tw/docs/verification/program-extraction)**。

專案層級預設值與個別模組覆寫設定位於 `verum.toml` 的 `[verify]` 區段——請參閱**[參考 → verum.toml](/zh-tw/docs/reference/verum-toml#verify-formal-verification)**。

## FFI 與平台 {#ffi-and-platform}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C 連結慣例（linkage） |
| `@extern("C", calling_convention = "X")` | fn | 覆寫呼叫慣例 |
| `@export` / `@export("C")` | fn | 為 FFI 匯出符號 |
| `@import(from = "lib", name = "sym")` | fn | 匯入外部符號 |
| `@link(name = "lib", kind = static \| dylib)` | module | 連結外部程式庫 |
| `@calling_convention(C \| stdcall \| ...)` | fn | 指定函式呼叫慣例 |
| `@no_mangle` | fn, static | 保留符號名稱以供連結 |
| `@link_name("name")` | fn | 覆寫連結器符號名稱 |
| `@link_section("name")` | fn | 將符號置於具名的 ELF / Mach-O / PE 區段 |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | 邊界處的所有權轉移 |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | 跨邊界借用或共用所有權 |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE`（預設；於非 Windows 平台忽略） |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS`（無主控台視窗；於非 Windows 平台忽略） |

## 目標、派送與並行 {#target-dispatch-and-concurrency}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@device(cpu)` | fn | 於 CPU 上執行（預設） |
| `@device(gpu)` | fn | 透過 GPU 降階路徑路由 |
| `@kernel` | fn | 標記為具核心啟動語意的 GPU 核心 |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | 啟用自動微分（實驗性） |
| `@thread_local` | static, const | 每執行緒區域儲存（per-thread storage） |
| `@lock_level(level = N)` | type | 宣告鎖定順序層級以防止死鎖 |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | 啟用執行期死鎖偵測 |
| `@naked` | fn | 省略函式序言（prologue）與結語（epilogue）（僅限組合語言跳板） |
| `@interrupt` | fn | 標記中斷處理常式 |
| `@intrinsic("name")` | fn | 將宣告繫結至編譯器提供的 VBC（Verum 位元組碼）內建函式 |

## 最佳化 {#optimisation}

### 內聯 {#inlining}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@inline` | fn | 建議內聯（由編譯器決定——等同於 `@inline(suggest)`） |
| `@inline(always)` | fn | 在每個呼叫點強制內聯 |
| `@inline(never)` | fn | 禁止內聯（用於冷錯誤路徑） |
| `@inline(release)` | fn | 僅在 release 建置中內聯；在 debug 建置中視為 `suggest` |
| `@hot` | fn | 標記為熱路徑；偏向最佳化 / 佈局（與 `@cold` 衝突） |
| `@cold` | fn | 標記為冷路徑；反向偏向（與 `@hot` 及 `@inline` 衝突） |
| `@likely` | expr, match arm | 分支預測提示——傾向採納（與 `@unlikely` 衝突） |
| `@unlikely` | expr, match arm | 分支預測提示——傾向不採納（與 `@likely` 衝突） |

### 迴圈與向量化 {#loops-vectorisation}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@unroll(N)` | loop | 將迴圈展開 `N` 次迭代（與 `@no_unroll` 衝突） |
| `@unroll(full)` | loop | 完全展開迴圈 |
| `@no_unroll` | loop | 防止迴圈展開（與 `@unroll` 衝突） |
| `@vectorize` | loop, fn | 啟用自動向量化（預設——等同於 `@vectorize(auto)`） |
| `@vectorize(force)` | loop, fn | 強制向量化；若迴圈無法向量化則發出診斷訊息 |
| `@vectorize(width: N)` | loop, fn | 選用的 SIMD 寬度提示（例如 4、8、16）；與模式正交 |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | `@vectorize` 的 SIMD 向量化別名 |
| `@no_vectorize` | loop, fn | 完全停用向量化（與 `@vectorize` 衝突） |
| `@no_alias` | loop, fn, param | 斷言指標互不別名（do not alias） |
| `@ivdep` | loop | 斷言迭代之間不存在資料相依性 |
| `@parallel` | loop | 標記為可並行執行的迴圈 |
| `@reduce(op)` | loop | 宣告歸約運算子（`add`、`multiply`、`min`、`max`、`bitand`、`bitor`、`bitxor`、`and`、`or`，或對應的運算子語彙基元） |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | 快取預取提示；`locality` 為 0–3（0 = 串流存取；3 = 高時間局部性） |
| `@assume(expr)` | stmt, expr | 提供最佳化假設謂詞 |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | 為佈局 / 預取最佳化宣告存取模式 |

### 程式碼產生 {#code-generation}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | 覆寫最佳化等級 |
| `@multiversion` | fn | 為 CPU 功能派送產生多個版本 |
| `@cpu_dispatch(features)` | fn | 依目標功能區分的派送表 |
| `@target_cpu("name")` | fn, module | 指定特定目標 CPU（例如 `"native"`、`"znver3"`、`"apple-m1"`） |
| `@target_feature("+f1,-f2")` | fn | 啟用或停用特定 CPU 功能 |
| `@black_box` | expr | 防止透過基準測試值進行常數摺疊的最佳化屏障 |
| `@optimize_barrier` | stmt | 防止編譯器跨敘述重新排序 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | 強制執行編譯期求值 / 摺疊 / 傳播 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | 逐位元可重現的浮點數語意——請參閱[安全性](#safety) |

### LTO 與連結 {#lto-linkage}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@no_lto` | fn, module | 從連結期最佳化（LTO）中排除 |
| `@lto(always)` | fn, module | 即使在 debug 建置中也強制執行 LTO |
| `@lto(thin)` | fn, module | 對本編譯單元使用 Thin LTO |
| `@visibility(hidden \| default \| protected)` | fn | 符號可見性 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | 細粒度連結類型（`weak` / `linkonce*` / `common` 會合併重複項） |
| `@weak` | fn | `@linkage(weak)` 的簡寫 |
| `@noreturn` | fn | 函式永不返回（觸發 panic、中止或無限迴圈） |
| `@section("name")` | fn | 將符號置於具名的連結器區段 |

### PGO（設定檔導向最佳化）與模組控制 {#pgo-profile-guided-optimisation-and-module-control}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@profile(application \| systems \| research)` | module | 宣告模組的語言設定檔 |
| `@feature(enable: ["..."])` | module | 為模組啟用選擇加入（opt-in）的語言功能 |
| `@no_implicit_prelude` | module | 停用隱式前導匯入（prelude） |
| `@frequency(N)` | fn | 無 PGO 資料時手動提供的每秒預期呼叫次數 |
| `@branch_probability(P)` | expr, match arm | 手動提供的分支採納機率（`0.0`–`1.0`） |

### 層級紀律 {#tier-discipline}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | 函式無法在 Tier 0 VBC 直譯器中執行；`--tier=interpret` 會拒絕抵達該函式的呼叫 |
| `@vbc_direct_lowering` | fn（內建指令） | 未註冊的內部標記（非面向使用者的屬性；在原始碼中會發出 `W0400`） |
| `@requires_runtime` | fn | 未註冊的標記（尚未實作；在原始碼中會發出 `W0400`） |

## 測試 {#testing}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@test` | fn（無引數） | 註冊為單元測試；當且僅當未觸發 panic 即返回時通過 |
| `@property` | fn（具型別參數） | 性質測試（property-based test）——測試架構會餵入隨機輸入（預設 256 次）並在失敗時進行縮減（shrink）。請參閱**[工具鏈 → 性質測試](/zh-tw/docs/tooling/property-testing)**。 |
| `@property(runs = N)` | fn | 覆寫個別性質測試的迭代次數（正整數）。 |
| `@property(seed = 0x…)` | fn | 為 CI 或問題重現固定單一決定性種子。 |
| `@test_case(args…)` | fn（位置參數） | 參數化測試。重複套用此屬性會展開為接受 `Int`、`Bool`、`Text` 與 `Float` 字面值的獨立測試案例。 |
| `@ignore` / `@ignore("reason")` | fn | 在一般執行中略過；使用 `--include-ignored` 或 `--ignored` 重新啟用。 |
| `@should_panic` / `@should_panic(expected = "...")` | fn | 僅在觸發 panic 時測試通過（可選地比對訊息子字串）。 |
| `@bench` / `@bench(group)` | fn | 註冊為基準測試——請參閱**[工具鏈 → 基準測試](/zh-tw/docs/tooling/testing#benchmarking)**。 |
| `@fuzz` | fn | VCS 模糊測試架構標記（未註冊於解析器驗證器；發出 `W0400`）。 |

## 條件編譯 {#conditional-compilation}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | any | 若功能 `X` 已啟用則包含 |
| `@cfg(target_os = "X")` | any | 目標作業系統防護（`"linux"`、`"macos"`、`"windows"`……） |
| `@cfg(target_arch = "X")` | any | 目標架構防護（`"x86_64"`、`"aarch64"`……） |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | 除錯或測試建置防護 |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | 布林謂詞組合子 |

## 參數、序列化與驗證 {#parameters-serialization-and-validation}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@unused` | param, field, item | 消除未使用警告 |
| `@must_use` | fn, type | 若結果被捨棄則發出警告 |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | 驗證限制條件 |
| `@range(min = X, max = Y)` | field | 數值範圍限制條件 |
| `@length(min = N, max = N, exact = N)` | field | 文字或集合長度限制條件 |
| `@pattern("regex")` | field | 正規表示式限制條件 |
| `@custom(validator_path)` | type, field | 自訂驗證器函式 |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | 自訂序列化行為 |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | 自訂反序列化行為 |
| `@skip_serialize` | field | 在序列化時排除此欄位 |
| `@skip_deserialize` | field | 在反序列化時排除此欄位 |
| `@rename(name = "...")` | field, variant | 替代的序列化名稱 |
| `@flatten` | field | 在序列化期間內聯巢狀欄位 |
| `@default` / `@default(expr)` | field, variant | 反序列化時若缺漏所使用的預設值 |
| `@flag("-x")` / `@positional` | field | `ShellRender` 命令列引數標記 |

## 元系統註冊 {#meta-system-registration}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@derive_macro("Name")` | `meta fn` | 註冊自訂衍生巨集處理常式 |
| `@tagged_literal("tag")` | `meta fn` | 註冊編譯期標籤字面值處理常式（`tag#"..."`） |
| `@interpolation_handler("name")` | `meta fn` | 註冊安全字串內插處理常式（`name"..."`） |
| `@const_eval` | fn | 強制編譯期求值 |
| `@llvm_only` | fn | 無法在 VBC 直譯器中執行 |

## 文件 {#documentation}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@doc("...")` | any（可重複） | 文件註解（`///` 會脫糖為 `@doc`） |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | 將項目標記為已棄用 |
| `@experimental` | any | 將 API 標記為實驗性 / 不穩定 |
| `@todo` / `@todo("...")` | any（可重複） | 標記尚未完成的實作 |

## 協定與其他 {#protocols-and-miscellaneous}

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@std` / `@std(Group)` | fn | 自動佈建標準上下文 |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | 協定實作特化（specialization） |
| `@marker` | protocol | 將協定標記為標記協定（無方法） |
| `@auto` | protocol | 為符合資格的型別自動實作協定 |
| `@sealed` | protocol, type | 防止外部實作或擴充 |
| `@prototype` | fn, module | 啟用寬鬆型別推論以利快速原型開發 |
| `@internal` | any | 僅限內部使用（從產生的文件中排除） |
| `@universe_poly` | fn, type | 將宣告標記為宇宙多型（universe-polymorphic） |
| `@sync_cleanup` | type | 同步清理語意 |
| `@cap(name = "X", domain = "Y")` | fn | 未註冊 / 不支援作為內建授權註記；請參閱[權能限制](/zh-tw/docs/stdlib/security/capabilities)。 |

## Lint 抑制與升級 {#lint-suppression-promotion}

供 `verum lint` 使用的原始碼內嚴重度覆寫。第一個引數為規則名稱（對應 `[lint.severity]` 鍵）；`reason = "..."` 為選用但建議提供。

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | any（可重複） | 在該項目的原始碼範圍（span）內抑制指定規則的診斷訊息 |
| `@deny("rule")` | any（可重複） | 在該項目的原始碼範圍內強制將指定規則升級為**錯誤（error）** |
| `@warn("rule")` | any（可重複） | 強制將指定規則設為**警告（warning）** |

範例：

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

發生重疊時，最具體（原始碼範圍最小）的抑制規則勝出；原始碼內的屬性優先序永遠高於 `[lint.severity]` 與 CLI 旗標。請參閱**[參考 → Lint 設定 → 優先順序堆疊](/zh-tw/docs/reference/lint-configuration#precedence-stack)**。

## Diakrisis 建議性屬性 {#diakrisis-advisory-attributes}

這些屬性沿著 Diakrisis 基礎維度標註函式、定理與型別。它們屬於*建議性（advisory）*屬性——編譯器會在不進行硬編碼派送的情況下接受它們，而語意解析位於 `core/meta/diakrisis_attrs.vr`，讓下游工具（稽核、IDE、驗證階梯）得以檢視它們。

請注意，此處的 `@effect(<kind>)` 是 Diakrisis 的建議性分類器——它與 Verum 推論出的**計算屬性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）以及執行期**上下文**（`using [...]`）相互獨立。

| 屬性 | 目標 | 語意 |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Diakrisis 建議性分類器。種類：`pure` \| `io` \| `state` \| `async` \| `exception`（別名 `exn`） \| `nondet`（別名 `non_det`） \| `quantum`。 |
| `@infinity_category(<level>)` | type | (∞,∞)-範疇層級：整數 \| `omega` \| `omega_omega`。 |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε 不動點座標 + 有限深度近似預算。 |
| `@ludic_design` | type, value | 將值標記為 ludics 設計（延遲求值的證明樹）。 |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | 切消（cut-elimination）步數上限（預設為 1000）。 |

範例：

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### 讀取建議性屬性 {#reading-advisory-attributes}

透過 `Attribute.name()` 與 `Attribute.span()` 讀取名稱與原始碼範圍（span）。`first_arg()` 與 `get_arg(index)` 會依原始碼順序借用引數。缺少引數、負索引或超出結尾的索引皆會傳回 `Maybe.None`。`AttributeArg.is_named()` 用於區分具名引數與位置引數。`has_name(name)`、`as_ident()`、`as_string()` 與 `as_int()` 則檢查引數的名稱與值種類。

`get_named_arg(name)` 會借用第一個符合的引數。`named_args()` 與 `positional_args()` 會保留原始碼順序，包含重複項目。`as_key_values()` 傳回擁有所有權的名稱與借用的值；`into_key_values()` 會消耗該屬性以產生擁有所有權的鍵值對。兩者皆會保留重複名稱並省略位置項目。

`as_ident_list()` 會依原始碼順序從位置引數與具名引數複製識別字值，並略過字串字面值與數字。

`core.meta.diakrisis_attrs` 中的建議性解析器（`parse_effect_attr`、`parse_infinity_category`、`parse_autopoietic`、`parse_ludic_design`、`parse_cut_elimination`）會保留所提供的原始碼範圍。例如，傳入識別字 `ExN` 給 `parse_effect_attr` 會產生 `DiakrisisEffectKind.Exception`，而拼寫相同的字串字面值則會產生 `Maybe.None`。請使用 `kind()`、`level()`、`epsilon()` 與 `depth()`，或 `bound()` 來讀取已驗證的值。

## 自訂屬性 {#custom-attributes}

使用者自訂的編譯期處理常式使用 `meta fn` 撰寫，並透過 `@derive_macro("Name")`、`@tagged_literal("tag")` 或 `@interpolation_handler("name")` 註冊（請參閱**[語言 → 元程式設計](/zh-tw/docs/language/meta/overview)**）。建議性分類器亦可如同 `core.meta.diakrisis_attrs` 的做法，直接利用 `core.meta.attribute` 從 `Attribute` 值進行解析。

## 延伸閱讀 {#see-also}

- **[語言 → 屬性](/zh-tw/docs/language/attributes)** — 使用層級指南。
- **[語言 → 元程式設計](/zh-tw/docs/language/meta/overview)** — 撰寫元函式與處理常式。
- **[參考 → 元函式](/zh-tw/docs/reference/meta-functions)** — 運算式位置的 `@name(...)` 函式。
- **[參考 → 語法](/zh-tw/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — 屬性語法產生式。
