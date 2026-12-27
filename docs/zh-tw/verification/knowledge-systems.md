---
sidebar_position: 5
title: "知識系統驗證設定檔"
description: "為 Noesis 及其他管理理論、假設與驗證證據的系統所設計的可重現證明項設定檔與明確整合契約。"
locale: "zh-tw"
canonicalId: "verification/knowledge-systems"
canonicalSha256: "15687d25f755d284"
slug: "/zh-tw/docs/verification/knowledge-systems"
---

# 知識系統驗證設定檔 {#knowledge-system-verification-profile}

知識系統所需的不只是一個布林值的「已驗證」欄位。它必須保留被檢查的內容、
是在哪些假設之下進行、採用何種機制，以及該次檢查是否完成。本頁定義了一個
精簡且可重現的 Verum 設定檔，以及在 Noesis 中使用它所需的介面要求。
可攜式原生檢查器與作用域原始碼詳述器（scoped source elaborator）目前皆可使用；
Noesis 透過受限的工作行程（bounded workers）整合它們，且儲存的成功旗標
永遠無法取代對精確產出物的證明重播。

## 快速開始 {#quick-start}

模擬驗證封閉證明項陳述時所回傳的結構化 `Accepted` / `Rejected` 報告：

```verum
/// Structured verdict envelope mirroring accepted vs rejected proof-term reports.
type KernelVerdict is Accepted | Rejected(Text);

fn check_nonempty(label: &Text) -> KernelVerdict {
    if label.is_empty() {
        KernelVerdict.Rejected("empty statement")
    } else {
        KernelVerdict.Accepted
    }
}

fn main() {
    let stmt = "Pi(Type_0, Pi(x: Var 0, Var 1))";
    let v = check_nonempty(&stmt);
    assert(v is KernelVerdict.Accepted);
    print("knowledge-systems verdict: Accepted");
}
```

## 最小證明項設定檔 {#the-minimal-proof-term-profile}

輸入為包含 `term` 與 `claimed_type` 的封閉 `.vproof` JSON 憑證。權威檢查器為
`verum_proof::proof_checker::Certificate::verify`（由 `verum_kernel` 重新匯出），
並透過 `verum check-proof` 公開。其演算包含相依函式、相依對以及支援完整
基準相等性歸納（based identity induction）的相等性型別（identity types），
且不包含任何任意公理或求解器見證建構子。

在證明項層級，支援的假設可以是條件定理中明確的 Π 繫結子（binders）。
若需要未受支援的基礎理論或建構方式，則必須採用另一個宣告的檢查器設定檔；
基礎理論標籤本身無法擴充此設定檔的推論規則。

### 精確的 Verum 原始碼設定檔 {#exact-verum-source-profile}

`verum_source_proof` 使用正式環境的 FastParser 與明確的邏輯詮釋
`verum-source-pi-id/1`。在降階為原生 de Bruijn 項之前，它會保留一個帶有穩定
識別符的有序、具型別繫結子環境。型別、值、明確前提與宇宙名稱之間皆保持區分。
封閉敘述包含**所有**參數：接受 `Π(h : P). P` 並不能在沒有 `h` 的情況下確立 `P`。

傳輸格式為嚴格的 JSON 封套，包含 `profile`、`source`（實際的 Verum UTF-8 文字）
以及 `declaration`（選定的頂層宣告）。這僅作為原始碼載體，而非第二套定理語言。
以下是一個簡短範例：

```verum
public theorem composition(a: Type, b: Type, c: Type,
    f: fn(a) -> b, g: fn(b) -> c, x: a): c proof = g(f(x));
```

在此**邏輯設定檔**中，函式型別表示全相依函式（total dependent functions）。
這並不代表對任意可執行函式的終止性或契約進行認證。支援的片段包含明確型別／宇宙、
相依函式家族、僅限後設的二階相依定律假設（`fn<i: meta X>() -> E(...)`，
透過明確項應用 `law(j)` 直接具現化而無需虛擬執行期引數，並詳述為與
`forall i: X. ...` 相同的相依積）、函式應用、相等／相等性型別以及受支援的
證明建構子。例如：

```verum
theorem apply_even(
    X: Type,
    Y: Type,
    r: fn(X) -> X,
    w: fn(X) -> Y,
    E: fn(Y, Y) -> Type,
    even: fn<i: meta X>() -> E(w(r(i)), w(i)),
    j: X
): E(w(r(j)), w(j))
proof = even(j);
```

未知名稱會遭到拒絕；匯入與無關的頂層公理不會被靜默准入選定定理的環境中。
程式庫匯入、效應、遞迴定義與未受支援的語法皆需要各自經過檢查的擴充功能。

### 相等性傳輸與作用域策略 {#equality-transport-and-scoped-tactics}

此設定檔支援 `intro`、`rewrite`、相等性 `cases` 與 `induction`、`exact`、
`assumption`、`reflexivity`，以及使用 `;` 的循序組合。每個成功的證明都會產生
一個普通的原生憑證，並同時由替換檢查器與依求值正規化檢查器驗證。舉例來說，
兩個索引的相等性可在相依家族中於對應型別之間傳輸一個值：

```verum
public theorem transport(a: Type, p: fn(a) -> Type,
    x: a, y: a, equality: Path<a>(x, y), value: p(x)): p(y)
proof by rewrite < equality; exact(value);
```

`rewrite(h)` 會將目標中出現的 `h` 左端點替換為其右端點；`rewrite < h` 則反轉此方向。
比對時使用的是包含繫結子識別符在內的作用域項結構，而非識別符文字本身。
`intro(name)` 引入一個相依函式繫結子；`intro(x, y)` 則引入兩個。不具名的 `intro`
會建立一個可由 `assumption` 使用的匿名繫結子。巢狀序列會保留此作用域。證明必須
關閉其剩餘目標；未完成的序列以及在已完成證明之後出現的策略皆會遭到拒絕。

量詞註記共用一般型別剖析器，包含相依家族與相等性型別。這使得證明可以直接從其
量化敘述中引入相等性假設：

```verum
public theorem symmetry(a: Type, x: a):
    forall y: a. forall equality: Path<a>(x, y). y == x
proof by intro(y, equality); rewrite(equality); reflexivity;
```

當繫結的型別包含限定名稱（qualified name）時，請以括號括住該型別：在括號之外，
第一個點號會結束該註記並開始量化主體；位於定界型別引數內部的點號則維持為
限定名稱的一部分。

改寫會建構一個型別家族，並透過原生的相等性消去子（identity eliminator）傳輸證據。
反向路徑則是使用同一條規則推導出來，無須對稱性公理。所建構的家族本身必須是
良型別的：變更索引不能靜默地重新賦予依賴於原始索引的區域值之型別。使用 `at`
改寫假設以及透過轉換（conversion）進行隱式比對皆不屬於此設定檔的範圍。最終的
核心檢查仍使用定義相等性。

### 依賴證明的相等性歸納 {#proof-dependent-identity-induction}

相等性證明本身可能會出現在待證的性質中。針對路徑 `path: Path<a>(x, y)`，
基準相等性歸納會檢查一個同時依賴端點 `y` 與路徑本身的家族。於基準點結合
自反性所提供的證據，可延伸至每一個端點與路徑：

```verum
public theorem identity_induction(a: Type, x: a,
    family: fn<y: meta a>(Path<a>(x, y)) -> Type,
    base: family(x, @builtin_refl(x)),
    y: a, path: Path<a>(x, y)): family(y, path)
proof by induction path; exact(base);
```

`@builtin_refl(x)` 在此邏輯設定檔中建構 `Path<a>(x, x)` 的自反性證明，且不引入
任何假設。`induction path` 會將路徑及其右端點從目標中抽象出來，並將剩餘義務簡化為
自反情況；此處由 `exact(base)` 提供該證據。對於相等性證明而言，`cases path`
與此等價；兩者皆可與 `intro` 及其他受支援的策略組合使用。同一條規則也支援位於
不同明確宇宙中的家族。

原生憑證包含 `IdElim(motive, base, path)`。其動機（motive）的型別為
`Π(y : A). Π(p : Id(A, x, y)). Type(v)`，基準項的型別為 `motive(x, Refl(x))`，
結果的型別則為 `motive(y, path)`。僅當路徑歸約為自反性時，它才會計算為基準項。
僅僅擁有相等的端點並不會使一個中性證明（neutral proof）變成自反證明，且此規則
並不斷言同一等式的所有證明皆彼此相同。現有的 `J` 憑證建構子則保留其依賴端點的
傳輸語意。

### 相依區域假設 {#dependent-local-hypotheses}

相等性歸納會自動推廣（generalize）型別依賴於端點或相等性證明的區域假設，
包含進一步依賴於這些假設的其他區域變數。這適用於宣告參數以及由 `intro`
引入的區域變數，即使相依值在參數列表中出現於路徑之前亦然：

```verum
public theorem transport_local(a: Type, p: fn(a) -> Type,
    x: a, y: a, value: p(y), path: Path<a>(x, y)): p(x)
proof by induction path; exact(value);
```

歸納動機在每個端點上都會量化 `value`。在自反分支中，`value` 的型別為 `p(x)`，
因此 `exact(value)` 便完成了該分支。產生的憑證會以 lambda 抽象化該分支值、
執行相等性歸納，並將結果函式應用於原始的 `value: p(y)`。該定理保留其所有的
原始參數與假設；既有的值不會被轉型為不同型別。

推廣過程會保留相依順序、詞法遮蔽（lexical shadowing）與明確宇宙參數。它也能處理
型別提及相等性證明本身的假設，並可與後續的相等性歸納組合使用。區域名稱指向其
重新引入的分支值。端點與路徑參數本身仍維持其原始型別可用；在分支項中表達
自反端點與證明時，請使用 `x` 與 `@builtin_refl(x)`。

路徑的載體（carrier）、固定起點及它們所需的參數保持不變。目標抽象化使用作用域
結構比對，且必須針對任意端點與路徑產生良型別的家族。非良型別的家族會遭到拒絕；
推廣並不證成固定迴圈消去（fixed-loop elimination）或將任意證明視為相等。使用
`rewrite ... at ...` 改寫具名假設在此設定檔中仍是另一項未受支援的操作。原生檢查器
與獨立的 Lean 憑證重播皆使用各自既有的規則來驗證所產生的相依函式與相等性消去子。

不使用 LLVM 建置獨立的主機工作行程：

```sh
VERUM_NO_AUTO_PRECOMPILE=1 cargo build -p verum_source_proof --bin verum-source-replay
```

需要儲存庫所組態的 Rust 工具鏈。受信任的主機會透過共用的
`verum_proof::process::run_worker` 監督器執行 `verum-source-replay --worker`，
並將原始碼封套傳入 stdin。工作行程的執行具有輸入／輸出、掛鐘時間（wall time）、
CPU、堆疊與記憶體限制。直接使用工作行程屬於低階介面；主機監督器會提供掛鐘時間上限。

成功的報告包含完整的原始碼 SHA-256、宣告的位元組範圍（byte span）與摘要、
詳述器識別（elaborator identity）、有序的望遠鏡（telescope）、作用域結論、
宇宙對應關係以及原生判斷。詳述器識別涵蓋剖析器與轉譯實作；原生檢查器則擁有
獨立的識別。替換檢查與依求值正規化重播兩者必須達成一致（在 `verum-native/1`
或明確選定的 `verum-native-funext/1` 之下）。取用者透過
`SourceReport::decode_bounded` 或 `SourceReport::decode_for` 解碼工作行程輸出，
這些函式會連同 `AdmissionLimits` 結構邊界一併套用迭代式 `O(1)` 堆疊的 JSON
容器封套檢查（`REPORT_JSON_NESTING_LIMIT`），使超過 128 層 JSON 容器的合法
證明報告也能在一般執行緒堆疊上順利解碼。原始碼雜湊用於識別輸入，並不證明轉譯
過程正確無誤；獨立的敘述／項預言機（oracles）與對抗式作用域測試會驗證該額外邊界。

Noesis 將此載體作為 `application/vnd.verum.source+json` 准入。唯有受信任的
啟動組態才能指定 `--verum-source-checker /absolute/path`；語料庫內容與遠端請求
無法選擇執行程式。引擎會檢查原始碼與範圍識別、從 telescope 重建完整敘述、檢查
其是否與憑證宣告的型別相等，並使用自身安裝的檢查器重複進行原生重播。詳述器與
原生檢查器之間的不一致將視為無定論（inconclusive）。

精確的原始碼相依性保留了論文引文與修訂版本，但它們**並不**認證散文敘述與
形式化之間的語意等價性。封存還原會保留這些位元組與連結，並重新執行驗證。
某個修訂版本的報告無法透過歷史快照來認證已變更的證明或未來的修訂版本。

### 定位原始碼錯誤 {#locating-source-errors}

失敗的原始碼報告可能包含 `diagnostic_span`：一個半開的 UTF-8 位元組範圍及該
精確片段的 SHA-256。完整的原始碼雜湊與選定的宣告共同繫結其上下文。該範圍獨立於
選定宣告的範圍；模組剖析錯誤可能發生在該宣告之外。空範圍標記了一個插入點，
包含輸入結尾。

取用者在反白顯示之前會檢查邊界、UTF-8 邊界與兩個雜湊值。文字區域（Textareas）
使用 UTF-16 座標，且可能會將 CRLF 正規化為 LF：導覽定位必須在不改變儲存之
原始碼的前提下考量該投影轉換。若文字、宣告或投影不再相符，用戶端會要求重新檢查，
而非在其他位置尋找類似字詞。圖表檢視器會讀取經過檢查的精確修訂版本，絕不靜默
替換為最新版本。

報告會保留主要剖析器診斷或最內層已知的詳述範圍，而非詳盡的錯誤清單。不含此
選用欄位的歷史報告仍可讀取；成功的報告則省略此欄位。座標本身不提供證明權威。
括號僅用於將運算式分組，不會新增邏輯規則：括號內的項必須通過相同的原生檢查。

### 原始碼到目標的邊界 {#source-to-goal-boundary}

原始碼宣告與具正確型別的核心項是兩種不同的輸入。較舊的編譯器／策略橋接是不同於
上述作用域原始碼設定檔的另一組 API，其准入限制依然存在：

| 進入點 | 接受的輸入或明確拒絕 |
|---|---|
| `from_theorem_decl` | 支援的命題詞彙中無參數、無前提的定理／引理命題；泛型參數、值參數與 `requires` 子句會傳回 `UnsupportedExpression` |
| `elaborate_theorem` | 使用相同的目標轉換並需要受支援的證明主體；不支援的目標轉譯不會產生憑證 |
| `from_fn_decl` | 原始碼函式契約轉換會傳回 `UnsupportedExpression`；此橋接不提供簽章、結果、主體關係與連接詞語意 |
| `from_refined_type` | 原始碼精化轉換會傳回 `UnsupportedExpression`；其實際基底型別與繫結子不會被替換為 `Universe(0)` |
| `VerificationGoal` / `from_refinement` | 明確的形式目標建構仍可使用；`from_refinement` 需要呼叫端為基底型別提供核心 `Term` 以及受支援的述詞／環境 |

低階 API 需要具備正確作用域的形式輸入。它們既不確立任意原始碼宣告的轉譯，
建構一個目標也並不代表證明了它。面向編譯器的執行期與 SMT 契約檢查則是另一條
具備自身證據與信任邊界的路徑。

布林字面值命題不在原始碼轉譯器支援的編碼範圍內。CLI 會將未受支援的詳述回報為
`Skipped`；若一次執行中所有定理皆被略過，除非指定 `--allow-empty`，否則該次執行
將會失敗。准入設定檔不得利用該覆寫旗標來宣稱證明覆蓋率。

自由命題原子可能會被推廣為不透明的形式參數；這與轉譯已宣告之原始碼參數的型別
不同。Noesis 必須將精確的形式 `claimed_type` 繫結至其預期敘述。產出者的
「已驗證」標籤並不確立該對應關係。[外部證明匯出器](./proof-export.md)在能夠
保留精確的具型別原始碼敘述之前，會拒絕證明目標。

原始碼邊界實作於
[`verification_goal.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/verification_goal.rs)
與 [`tactic_elaborator.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/tactic_elaborator.rs)。

邏輯接受過程中不會檢視 `Certificate.metadata`。置於其中的定理名稱、原始碼路徑、
基礎理論標籤或宣稱的資源數量，皆不得授予取用者任何權威。

## 重現接受與拒絕 {#reproduce-acceptance-and-rejection}

在 Verum 語言簽出目錄中，明確指定二進位執行檔：

```bash
VERUM_BIN="$(command -v verum)"
"$VERUM_BIN" --version
shasum -a 256 "$VERUM_BIN"
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/identity_at_universe_0.vproof
"$VERUM_BIN" check-proof \
  core/verify/proof_term_examples/adversarial/reject_free_variable.vproof
```

恆等憑證應會被接受，而自由變數憑證應會遭到拒絕並顯示未繫結變數的診斷訊息。
安裝、剖析或行程失敗並不是預期的負面測試結果。評估新建置的檢查器時，請將
`VERUM_BIN` 設為該精確的二進位執行檔；全域安裝的可執行檔未必包含最新的
原始碼變更。

關於已納入版控的憑證集合與比較機制：

```bash
"$VERUM_BIN" audit --proof-term-library --format json
"$VERUM_BIN" audit --differential-kernel --format json
"$VERUM_BIN" audit --differential-lean-checker --format json
```

這些屬於不同的檢查項目。程式庫稽核會執行保留的憑證。同行程比較包含直接演算法、
NbE 演算法以及圍繞直接演算法的清單支援包裝器。Lean 比較會執行以 Lean 撰寫的
Verum 參考檢查器；它並不在 Lean 自身的物件邏輯中證明每一條 Verum 定理。
遺漏的外部工具、被略過的輸入與檢查器之間的不一致必須在報告中維持可見。
Noesis 應要求其選定的檢查全部完成後，才發布接受收據（acceptance receipt）。

關於原始碼與測試歸屬，請參閱
[`check_proof.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/check_proof.rs)、
[`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs)
與[標準範例](https://github.com/verum-lang/verum/tree/main/core/verify/proof_term_examples)。

## 從診斷資訊重建的極限 {#limits-of-reconstruction-from-diagnostics}

若兩個歷史紀錄產生了完全相同的保留診斷資訊，卻要求對某一歷史查詢給出不同的答案，
則沒有任何針對這些診斷資訊的全域解碼器能對兩者都給出正確答案。這要求**完整**保留
表示法的相等；僅僅選定欄位子集的相等並不足夠。該一般性結果已在
`VerumExternalReplay.DiagnosticFactorization` 中獲得證明，並由
`verification/certificates/check_diagnostic_fibres.py` 作為可攜式憑證進行檢查。
將其套用至儲存或合併實作時，需要針對投影碰撞與不同答案提供獨立證據；它並不直接
認證該實作本身。

## Noesis 必須保留的證據 {#evidence-that-noesis-must-retain}

以下是一份獨立於現行 `.vproof` 傳輸格式的取用者契約，可不依賴 SYNARC 直接實作：

| 紀錄 | 必要意義 |
|---|---|
| 敘述（Statement） | 精確的形式敘述、其編碼，以及連向人類可讀宣稱的穩定連結 |
| 環境（Environment） | 假設、定義、匯入及其內容識別；所選定的邏輯基礎理論 |
| 產出物（Artifact） | 精確的憑證位元組與內容雜湊；產出者的出處溯源 |
| 檢查器設定檔（Checker profile） | 可執行檔識別、檢查器／演算版本、解碼政策與呼叫方式 |
| 資源政策（Resource policy） | 宣告的限制、可取得時的實測用量、逾時或耗盡結果 |
| 結果（Result） | 獲此設定檔接受、憑證遭拒絕，或檢查未完成／無法使用，並附帶診斷資訊 |
| 轉譯（Translation） | 來源／目標敘述，以及兩者預期意義相互對應的證據 |

遭拒絕的憑證並不證明其宣稱定理的否定命題。未完成的檢查既不證明該定理，也不證明其
否定命題。成功的檢查證明了在該設定檔假設下的形式判斷；它並不驗證自然語言的註解或
關於現實世界的經驗性宣稱。

每一次相依性變更都會建立一個新的驗證環境。唯有當完整的敘述、環境與政策識別仍然
相符，或者經過檢查的傳輸確立了所需的保持性時，才能重用先前的結果。僅憑相同的定理
標題或引用字串並不足夠；請保留舊環境的舊收據，而非靜默改寫其意義。

## 基礎理論與轉譯 {#foundations-and-translations}

`foundation_profile::FoundationDistribution` 會將宣告的框架引用進行分類、
回報未解析的名稱，並檢查有限集合內的已知不相容性。特別是，UIP／單值性
（univalence）衝突必須在相同的型別／宇宙作用域內解讀：針對受限集合家族的 UIP，
與在單值宇宙中對所有型別斷言 UIP 是截然不同的。單憑一個類別標籤無法釐清這項區別。

Noesis 應將理論環境分開保存，並使詮釋保持明確。對於從理論 `A` 到理論 `B` 的
轉譯 `T`，證明保持性要求從每一個准入的來源推導 `A ⊢ p : P` 到目標推導
`B ⊢ T(p) : T(P)` 之間存在有依據的映射，並記錄轉譯後的假設。忠實性（faithfulness）、
保守性（conservativity）與等價性則是更強的性質，需要各自獨立的論證。一個將 `T(P)`
作為公理引入的目標檔案，僅是記錄了一項假設，而非傳輸了其來源證明。

因此，[證明匯出](./proof-export.md)與
[外部證明器重播](../architecture/external-prover-verification.md)
必須依其實際檢查的產出物進行分類：敘述骨架、形式推導與條件後設理論匯出具有
不同的證據效力。

## 資源紀律 {#resource-discipline}

原生憑證准入會在結構走訪期間檢查繫結子作用域。超出作用域的變數會在 `admission`
階段產生 `unbound_variable`，包含出現在已捨棄引數、資料型別欄位與歸納分支中的情況。
作用域驗證成功並不代表型別檢查也會成功。

證明服務會接受未受信任的產出物。資源限制應涵蓋解碼、項大小與深度、轉換、記憶體配置
以及外層行程。單一歸約常式上的燃料計數器（fuel counter）並不能限制整個驗證交易或
其尖峰 RAM 使用量；當所選檢查器未提供這些保證時，請使用行程隔離與外部資源限制。

預期契約在證據上是單調的：耗盡預算不會授予任何新的邏輯權威。服務可在保留敘述與
環境的前提下，以較大的預算重試。其收據必須區分「受限嘗試」與「已完成的拒絕」，
且不得將截斷的正規形式轉變為斷言的正規形式。

## 此架構所帶來的能力 {#what-this-architecture-makes-possible}

Verum 的實用方向在於為可執行程式碼、證明項與理論相依性提供一套共通且可檢視的介面。
對 Noesis 而言，這支援了幾項具體能力：

- **感知假設的知識重用：** 當基礎理論、定義或匯入的定理發生變更時，
  保留哪些結果仍然可用的資訊。
- **經過檢查的跨理論工作：** 將詞彙轉譯與保持證明的詮釋分開，
  並保留每座橋接的義務。
- **多元證明產出者：** 人類、策略、求解器與認知代理皆可透過同一套准入介面
  提出產出物；產出者的身分不會改變證明要求。
- **受限且可修訂的驗證：** 讓未完成的工作保持可操作性、可重現性，
  並與已確立的宣稱區分開來。

這些是具備可測試介面的架構要求。所謂完成，意味著實際的配接器在匯入、檢查、儲存與
擷取的整個過程中都能保持這些區分。此設定檔並不假定存在通用的一致性判定器、萬用的
基礎理論或自動證明轉譯。
