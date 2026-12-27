---
sidebar_position: 21
title: "原生證明重播"
description: "Verum 文件：原生證明重播。"
locale: "zh-tw"
canonicalId: "tooling/native-proof-replay"
canonicalSha256: "ef1fabdbd9761853"
slug: "/zh-tw/docs/tooling/native-proof-replay"
---

# 原生證明重播 {#native-proof-replay}

`verum_proof` 是 Verum 原生項檢查器（native term checker）的可攜式實作。
編譯器核心會重新匯出此實作，因此嵌入式整合與編譯器取用端都遵循相同的規則。
此套件不依賴編譯器、LLVM 或 SMT 求解器。

## 快速開始 {#quick-start}

執行與 `verum_proof` 在 `verum-native/1` 下所檢查的多型恆等判斷相對應的可執行 Verum 程式：

```verum
/// Polymorphic identity — the executable counterpart to the `verum-native/1`
/// judgment `Pi(Type_0, Pi(x: Var 0, Var 1))`.
fn identity<A>(x: A) -> A {
    x
}

theorem additive_identity_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn main() {
    assert_eq(identity(42), 42);
    assert_eq(identity("verum-native/1"), "verum-native/1");
    print(f"native proof term identity(42) = {identity(42)}");
}
```

## 精確判斷 {#exact-judgment}

`verum-native/1` 設定檔允許封閉判斷（closed judgment）`term : statement`。
其項（term）支援相依函式、相依對偶、宇宙層級（universe）以及附帶消去規則的恆等型別（identity type）。
變數使用 de Bruijn 索引。
具名宇宙變數為形式參數；不會從中繼資料匯入任何任意的項公理。

一項判斷包含獨立提供的 `statement`，以及帶有 `term`、`claimed_type` 與惰性 `metadata` 的 `certificate`。
該陳述必須與解碼後的宣告型別（claimed type）完全相符。
替代檢查器（substitution checker）與依求值正規化（normalization-by-evaluation）檢查器兩者都必須接受。
檢查過程包含驗證宣告型別的良構性（well-formedness），而不僅是與推導型別進行比對。

以下完整範例證明第一個宇宙層級中的每個型別都存在恆等函式：

```json
{
  "profile": "verum-native/1",
  "statement": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
  "certificate": {
    "term": {"Lam": [{"Universe": 0}, {"Lam": [{"Var": 0}, {"Var": 0}]}]},
    "claimed_type": {"Pi": [{"Universe": 0}, {"Pi": [{"Var": 0}, {"Var": 1}]}]},
    "metadata": {}
  }
}
```

將其儲存為 `identity.json`，接著從 Verum 原始碼樹根目錄執行：

```sh
cargo run -p verum_proof --features process --bin verum-proof < identity.json
```

該程序會輸出一份 JSON 報告。
成功的報告包含 `outcome: "accepted"`、`accepted: true`、`diagnostic: null`、邏輯設定檔，以及從確切檢查原始碼衍生出的識別碼。
報告亦會記錄所選用的准許限制（admission limit）；若為隔離重播，則會同時記錄所請求的程序原則與已安裝的作業系統上限。
失敗時會以非零結束碼退出。
檢查器識別碼用於支援可重現性；它並非數位簽章，也不是檢查器健全性（soundness）的證明。

## 定義等價 {#definitional-equality}

針對相依函式，轉換（conversion）會在同一個全新的綁定引數上比較兩側。
例如，若 `g c` 為函式，則 `λx. g ((λy. c) x) x` 與 `g c` 在定義上等價。
內層的應用會化簡為 `c`。
若將其替換為 `x` 則會保留真實的相依性，因此單靠自反性（reflexivity）無法對任意 `g` 建立該等價關係。
內涵設定檔（intensional profile）僅憑自反性即可接受第一種等價。

宇宙參數獨立地涵蓋自然數。
兩個層級運算式相等，若且唯若每個賦值都賦予它們相同的值。
例如，`max(u, u + 1)` 等於 `u + 1`。
當 `v > u` 時，運算式 `max(u, v)` 與 `u` 相異。
精簡偏移量（compact offset）在跨越傳輸整數邊界時仍保留其數學值。

## 函式外延性 {#function-extensionality}

獨立的 `verum-native-funext/1` 設定檔加入了相依函式外延性（dependent function extensionality）。
`FunExt` 項提供 `function_type`、`lhs`、`rhs` 與 `pointwise`。
針對函式型別 Π(x : A). B(x)，檢查器要求兩個函式皆具備該型別，並要求提供對每個 x 皆成立的 Id(B(x), lhs(x), rhs(x)) 證明。
接著它會產生 Id(Π(x : A). B(x), lhs, rhs)。
系統支援任意定義域與相依共域族；測試有限個輸入無法滿足此前提條件。

驗證器必須明確選取該基礎（foundation），且判斷必須指名該確切設定檔：

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --foundation function-extensionality < extensional-judgment.json
```

嵌入式呼叫端透過 `process::replay_with_foundation` 選取 `Foundation::FunctionExtensionality`。
預設的重播與憑證 API 仍維持內涵式（intensional）。
中繼資料與提交的設定檔名稱本身無法啟用額外原則。
成功的報告會記錄所選取的設定檔。

外延性證明維持不透明（opaque）：即使兩端點相同，它們也不會化簡為自反性。
此規則既不加入等價反射（equality reflection），也不加入證明無關性（proof irrelevance）。
兩種原生演算法與獨立的 Lean 檢查器都會驗證該相依前提。
直接的 Lean 表述使用了 `funext`，其基礎稽核會回報 `Quot.sound`。
這是一項明確的基礎假設，而非專案專屬公理或整個檢查器健全性的證明。
在 `verum-source-pi-id/1` 下的原始碼精化（source elaboration）仍維持內涵式；此原生能力並未新增原始碼層級的 `funext` 策略（tactic）。

## 有限原始碼函式契約 {#finite-source-function-contracts}

明確的 `verum-source-finite/1` 設定檔將一般函式主體連結至其 `requires` 與 `ensures` 子句。
它支援布林值以及封閉且無欄位的變體型別、不可變區域變數、完整且無防衛條件（unguarded）的匹配、條件運算式，以及對區域輔助函式（包含帶有契約的輔助函式）的無環呼叫。
建構子必須以其宣告型別進行限定（qualified）。
此設定檔中的等號運算子僅比較布林值；變體之間的關係可使用模式匹配。

例如，`publish` 中的分支確立了 `finish` 的前置需求：

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn publish(ready: Bool, accepted: Bool) -> Bool
    ensures result == (ready && accepted)
{
    if ready { finish(ready, accepted) } else { false }
}
```

產生器會轉譯每個實際函式主體，並將其計算結果綁定至後置條件中的 `result`。
針對每個帶有契約的函式，它會建構一份證明，指出對每一種輸入建構子的組合而言，前置條件的合取（conjunction）皆蘊含後置條件的合取。
每次呼叫帶有前置條件的輔助函式，都會貢獻一份獨立證明，確保該呼叫執行時前置需求成立。
這些義務涵蓋契約中的呼叫以及函式主體中的呼叫。

義務遵循求值順序：`if`、`match`、`&&` 與 `||` 會防衛其所選取的分支；函式引數與區域初始值設定式即使其值未被使用，仍維持及早求值（eager）。
契約子句構成有序的短路合取（short-circuit conjunction）。
用來求值前置條件的呼叫，不能假設該前置條件或更後面的子句已成立。
沒有 `requires` 的輔助函式必須針對所有輸入證明其自身的呼叫皆有效，即使呼叫端傳入的是常數引數亦然。

完整的相依歸納法提供所有輸入情況；兩種原生檢查器皆透過化簡來驗證葉節點。
輔助函式契約、呼叫需求與所選函式的契約共同組成一個平衡的相依對偶證明束（proof bundle）。
每個元件都必須通過檢查：`ensures true` 無法掩飾無效的呼叫或虛假的輔助函式承諾。
主機端的布林結果或義務狀態欄位皆不能替代證據。
獨立的 Lean 重播會檢查同一份憑證，而直接的 Lean 轉譯則會檢查所發出的證明項。

將完整範例作為 `source`，搭配 `"profile": "verum-source-finite/1"` 與 `"declaration": "publish"` 提交至請求中：

```sh
cargo build --locked -p verum_source_proof --bin verum-source-replay
target/debug/verum-source-replay --worker < request.json
```

若要檢查前置條件是否允許任何輸入，請使用支援此選項的 worker 執行 `verum-source-replay --check-requires < request.json`。
以上述範例中的 `finish` 為例，見證（witness）必須滿足 `ready = true`。
請將 `implementation.requires_evidence.status` 與契約判定結果分開判讀。
值 `inhabited` 會附帶一組經過檢查的引數元組，`empty` 證明沒有任何元組符合條件，而 `inconclusive` 則保留該問題不作定論。
選取 `publish` 會產生 `unconditional`，因為它沒有進入前置條件。

成功的報告包含封閉判斷、轉譯後的函式及其型別、精確的原始碼／宣告雜湊，以及證明所使用的輔助函式與型別宣告之雜湊。
其 `implementation.obligations` 條目會依擁有者、種類，以及針對呼叫義務的精確呼叫範圍與被呼叫端來定位每個證明束元件。
失敗的元件會在診斷原始碼範圍中標示該呼叫或函式契約。
所選函式必須具備明確的後置條件。
即使是不支援的建構出現在未使用的引數或不可達分支中，也會遭到拒絕。
耗盡輸入、證明、程序或輸出預算皆屬無定論（inconclusive）；它永遠不會確立證明或反例。

執行 `verum-source-replay --supervised < request.json` 可監控子行程的執行時間與常駐記憶體用量。若要一併檢查前置條件，請使用 `--supervised --check-requires`。在 `verum-source-supervised/1` 回執中，`worker.requested` 記錄要求的限制，`worker.installed` 記錄作業系統確認的限制。無法確認時，`worker.installed` 為 `null`。

請先查看整體結果 `outcome`。資源耗盡、拒絕和不支援分別對應 `resource_exhausted`、`rejected` 和 `unsupported`。即使已證明契約本身成立，只要前置條件檢查尚未完成，結果就不會是 `accepted`。若取得直接驗證的結果，`report` 會包含該結果。原生驗證在驗證原始碼的行程內執行，因此 `report.native.worker` 為 `null`。若要取得獨立的原生驗證回執，請將 `report.judgment` 傳給 `verum-proof`。

[轉移測試案例](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/finite_transition.vr)將不變量維持與逐點精化表達為一般的 Verum 函式。
[契約呼叫測試案例](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)則加入了巢狀輔助函式與受防衛的呼叫。
兩者皆包含針對所有滿足其進入點前置條件之輸入的可執行檢查。

此證明在明確前置條件下確立了轉譯後的原始碼契約。
它並不確立這些前置條件是否可滿足，亦不確立契約是否涵蓋每項預期需求。
輔助函式定義仍保留於轉譯後的計算中；這並非不透明模組的證明重用。
原始碼精化器（source elaborator）屬於可信邊界的一部分；編譯器降階（lowering）、可執行檔行為、堆積擁有權、排程與活性（liveness）則需要另外的對應性論證。
此設定檔拒絕算術、可變狀態（mutation）、遞迴、外部呼叫，以及帶有屬性或依賴上下文的宣告。
循環規格會連同遞迴主體一併遭到拒絕。
在 Studio 中，開啟 **Execution options**（執行選項），在 **Proof scope**（證明範圍）下選擇 **Finite function contract**（有限函式契約），並在 **Proof declaration**（證明宣告）下輸入函式名稱。
**Check a declaration**（檢查宣告）會使用該精確設定檔；**Logical theorem**（邏輯定理）則選擇獨立的內涵定理設定檔。
經過檢視的代理工具（agent tool）也接受相同的明確 `proof_profile` 選項。

## 可逆觀測與讀出 {#reversible-observations-and-readouts}

重播測試組 `verification/certificates/check_adaptive_observation.py` 檢查以下通用定律：在保留來源的同時加入 XOR 觀測、透過套用兩次提升（lift）來恢復原始狀態，以及透過已證明的精化傳遞讀出值（readout）。
部分讀出會保留完整的 Option 值，包含缺席狀態。
分離纖維定理（separated-fibre theorem）證明為何將不同目標合併的觀測無法同時重建兩者。

這些證明在具備獨立宇宙層級的條件下，對任意型別與函式進行全稱量化。
函式值的提升定律使用明確的外延性基礎；其餘定律則維持內涵式。
對照測試會拒絕抹除來源、透過常數讀出重建任意位元，以及省略必要證據的情況。
對應的 Lean 原始碼為 `VerumExternalReplay/AdaptiveObservation.lean`。
這兩種重播皆不確立執行期程式碼的轉譯、有限實體暫存器、執行成本或統計風險保證。

## 動作條件觀測因子 {#action-conditioned-observational-factors}

Lean 重播模組 [ActionQuotient](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionQuotient.lean) 檢查從具體狀態到抽象狀態的投影。
其 `Factor` 契約保留了每個動作與每個查詢的結果，包含語意未定義（semantic undefinedness）。
這些單步定律在每個有限動作序列下皆保留行為。
具體狀態可以是無窮的：經全稱證明的計數器投影仍可擁有有限抽象狀態空間。

`check_sound` 要求完整涵蓋具體狀態、動作與查詢。
對取樣列通過檢查並不能提供該涵蓋度。
針對無窮定義域，契約需要全稱證明或合理限制於封閉不變量上。
檢查器耗盡資源與暫停仍屬無定論；它們不能代表語意未定義。

有限狀態空間並不蘊含自主的有限時脈。
單一狀態轉換器（transducer）仍可回傳無界的外部年齡（external age）。
`Separating` 額外要求相異的抽象狀態必須具備可區分的未來行為；它識別投影影像中的行為等價類，但並不證明所有抽象狀態皆可達。
時脈可整除性（clock divisibility）需要可交換的相位動作以及經證明的封閉世界時脈。
將其週期關聯至單位群階數（unit-group order），則需要獨立的群論與實作對應論證。

[WorldDescent](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WorldDescent.lean) 將來源環境納入具體狀態之中。
見證要求涵蓋所宣告的世界、已完成的動作與其轉移一致，且保留每次讀取。
因此它會將所有世界動作關係（包含恆等動作）傳遞至觀測器。
當外部輸入遵守此契約時，對外部輸入的相依性即可成立。
若同一個重複相位下的兩個年齡具有不同的讀取值，則絕對年齡讀取無法降階至該重複相位。
時脈可整除性額外需要已證明的相位增量與實際的世界封閉性；僅憑內部程式循環無法提供這兩者。

這些皆為 Lean 模型證明。
它們並不認證任意可執行檔、學習表徵、在預算內的獲取行為，或與外部世界的對應關係。
它們既不是額外的原始碼證明策略，也不是自動化的 Rust 對 Verum 驗證通道。

## 重用執行證據 {#reusing-execution-evidence}

Lean 模組 [ReadEvidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadEvidence.lean) 針對現有的有限基本運算／呼叫執行模型，證明了完整報告的一致性。
在程式碼、基本運算語意、限制與初始用量完全相同的前提下，輸入僅需在模型的保守輸入足跡（input footprint）上達成一致。
該足跡涵蓋每道指令的輸入運算元，包含及早呼叫與結果未被使用的指令。
缺席的輸入仍與存在的值有所區別。
該定理保留停止狀態、所有保留的暫存器、用量與診斷資訊，而非僅保留所選取的輸出。

此模型使用其指定的有界計量器（bounded meter），且不涵蓋原生分支或摺疊（fold）指令。
若執行期追蹤記錄了整個輸入環境，則需要比此足跡更強的一致性條件。
原生重用亦需要不可變的語意擁有權、接收端專屬的介面與生命週期檢查，以及成功的根節點選取。
重用歷史執行證據並不等同於再次執行該程式：配接器（adapter）必須將實際的共享執行與接收端准許作業分開計算。
這些證明不會安裝執行期快取，也不會認證任意的外部配接器。

[ReadReuse](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ReadReuse.lean) 將此足跡連結至現有的輸入綁定語意。
僅當沒有任何及早執行的輸入運算元參照到狀態或所選外部埠時，其計算出的憑證才可將它們排除。
一個可能失敗的未使用指令仍會計入該足跡。
在固定切點（cut）與查詢下的讀取，可在被排除的已揭露前綴埠變更時維持其值；依賴前綴的讀取則不滿足該憑證。
符合建構子有效性的綁定槽位與經過檢查的輸入寬度，在純值模型中即蘊含綁定成功；無須另行假設綁定成功。
所有相關埠都必須一致，包含某個值是否存在。
在相等的輸入寬度、相同的介面與相同的起始預算下，此模型亦會保留完整的准許結果、執行報告與最終預算，包含拒絕情況。
成功完成與所選輸出接著便證明了在現有純型別降階中具有相同的值。

此綁定模型僅投影數值；它不執行外部複製程式碼（cloning code）。
原生實作可能會複製每個綁定槽位，包含未使用的埠。
任意的 Rust `Clone` 實作可能會發生 panic 或改變可觀測狀態，且單靠 `Copy` 約束並不能阻止自訂的 `Clone` 實作。
因此，指令層級的獨立性並不確立完整的原生呼叫獨立性。
複製、介面比對、配置與擷取的追蹤記錄皆需要各自獨立的實作對應性。

這使得我們能推理如何在不同的候選觀測器之間共享成功的讀取值。
每個候選者皆保留其自身的更新定義域、切點、名稱、價格與證據。
相等的讀取值不會在切點之間轉移 `Reading` 權能，且後續的更新失敗僅屬於該候選者本身。
資源拒絕無法作為語意未定義來快取。
此定理既不提供執行期快取，也不允許繞過接收端准許；實作重用仍需要原生的擁有權與帳務對應性。

## 定義域支撐集與保留掃描 {#domain-support-and-retained-scans}

[DomainSupport](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainSupport.lean) 將一般支撐集定律與有限的匯出記憶化轉移模型分開。
一般定律在逐點相等的輸出下保留支撐集、透過合取結合獨立的情況述詞，並將部分累積的掃描與其剩餘後綴組合。
重用需要精確的定義域鍵，以及其值等於相同不可變子輸出之支撐集的保留條目。

交集**情況支撐集（case support）**不同於交集定義域位元集（domain bitset）。
輸出位元集 `3` 同時與定義域 `1` 及定義域 `2` 相交，然而這兩個定義域的交集卻為空。
若將兩次支撐集檢查替換為單一交集定義域的檢查，將會丟棄一個有效情況。

凍結的 `synarc-domain-support-native-v1` 重播會檢查擷取的一元記憶化步驟、區域單元計數變化、計費拒絕與延續狀態。
它保留了該匯出格式的範疇；並不認證替代的產生器設計。
未記錄的產生器通道總計僅檢查算術一致性，而非從執行過程重建。
其外部擁有者對照測試關注的是現有的攤平（flatten）邊界。
這些有限觀測與一般代數定律並不確立排程、配置行為或對 Rust 程式碼的通用精化。

`synarc-domain-incidence-native-v2` 配接器檢查另一種表徵：依精確引數定義域為鍵、由原始建構子位置構成的不可變群組。
[DomainIncidence](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/DomainIncidence.lean) 證明分組保留每個帶有鍵的位置及其多重性。
所擷取的計畫必須等於被消耗原始位置的規範分組，包含其順序。
展開重播會檢查部分與完整的情況遮罩、空群組跳過、擁有的子延續、計費拒絕與區域保留單元變化。

此匯出描述一元建構子。
它記錄展開游標與單元計數，但不記錄 Rust 附加的 slab 內容。
因此這些觀測並不證明發佈寫入、更高元數（higher-arity）的行為或替代的產生器實作。
一般分組定律與有限原生觀測各自保留這些相異的範疇。

## 附加承諾與交接觀測 {#append-commitment-and-handoff-observations}

[附加交接配接器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_append_handoff_export.py)檢查明確的 `synarc-causal-constructor-native-v4` 與 `synarc-causal-constructor-native-v5` 觀測格式。
它驗證在運算式交出之前目錄索引已承諾（committed）、待處理交易保留其身分與一般排程游標，以及被拒絕的步驟保留所有記錄的快照欄位。
發出的擁有者與輸出必須符合索引器先前觀測到的同一筆到達項目。
快照等價使用的是精確資料比對，而非摘要（digest）等價或產生器提供的成功旗標。

[一般交接定律](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/AppendHandoff.lean)陳述了投影交接函式的條件。
較舊的格式記錄了 `append_ready` 旗標，但未記錄推導它所需的游標。
較新的格式則同時匯出原始喚醒游標與待處理目錄擁有者。
其[喚醒模型](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WakeHandoff.lean)從待處理索引、已承諾目錄長度與已完成的建構子走訪推導就緒狀態。
重播會檢查承諾時的游標重設、每次付費造訪與建構子更新，以及交接前完整有序的造訪序列。
歸納法證明完整的序列會依序精確造訪各建構子索引，既不跳過也不重複造訪。

待處理擁有者必須與同一個已索引到達項目及發出的擁有者一致。
在索引期間，建構子顯示的過帳（posting）可能會改變，因為它是對不斷增長的過帳庫進行的查詢。
重播會將該查詢與記錄的過帳庫分開檢查，獨立於保留的建構子欄位。

兩種格式皆描述有限的凍結觀測。
重播保留原始碼、二進位檔、匯出與收據識別碼，並檢查獨立的變異對照。
它既不產生原生 Verum 憑證，也不證明 Rust 的任意執行。
隱藏的執行期狀態、配置行為、運算式語意與通用的實作對應性皆需要額外證據。
此有界匯出通過驗證，並不蘊含同一產生器的其他測試皆通過。
變更後的產生器實作仍是獨立的驗證目標。

針對建構子實際的 `merge` 方法，[原始碼衍生合併證明](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/check_constructor_merge.py)更進一步超越了這些觀測。
它直接從保留的原生原始碼編譯未經修改的方法與型別宣告。
Rustdoc 中繼資料會與使用原生 MIR 設定編譯的窮舉欄位與變體見證進行核對：rustdoc 隱含的 `cfg(doc)` 不得改變所准許的配置（layout）。
當這些見證存在時，所選方法的 MIR 必須維持完全相同。
Lean 會針對任意輸入與保留欄位檢查全記錄等價性。
同一套喚醒模型接受任意保留框架（retained frame），因此當啟用條件成立時，該證明會將實作的重設連結至模型。
沒有任何前提假設未觸及的欄位獲得保留。

出生票券（birth-ticket）設定檔亦會擷取實際的共享 `idle` getter。
其結果為明確的睡眠旗標；單靠階段名稱不足以確立資格。
該證明將該 getter 與重設組合起來，並保留完整的建構票券（building-ticket）、准許票券（admitted-ticket）、活躍票券（active-ticket）、堆積與元組框架。
這是一項單次造訪的基本運算結果。
外圍 Rust 喚醒迴圈的完成性仍是一項獨立的對應義務。

帶有擁有權的欄位仍保留為任意值，而非以空容器替代。
前端會拒絕在未解譯欄位上的操作，並保留發生檢查算術 panic 之前的寫入。
經過編譯的語意變異必須產生反例。
此基本運算證明假設存在有效的獨佔參考，並信任經過檢視的原始碼選取、Rust 編譯器與 MIR 轉譯器，包含其中繼資料檢查。
此實驗性擷取配接器屬於外部驗證工具，而非 Verum 的證明核心或原生 Verum 憑證。
它尚未證明外圍的堆積索引、參考計數、喚醒迴圈、排程器或機器碼。
原生配置檢查屬於獨立的有限對照；它們並不確立那些全稱主張。

## 外部匯出中的共享值 {#shared-values-in-foreign-exports}

[已獲取觀測器編解碼器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/acquired_export_codec.py)接受歷史值樹（value tree）以及明確的 `synarc.value-dag.v1` 圖形格式。
`ValueDag` 具有根節點零與非空的節點表。
對偶子節點參照至區域整數節點索引；其他節點則使用現有的嚴格葉節點編解碼器。
每個節點都必須可達。
循環、外部索引、布林索引、巢狀圖節點與未預期欄位皆會遭到拒絕。
當圖形為無環時，前向與後向參照皆屬有效。

擷取作業採用疊代式走訪，並為每個節點發出一個共享的 Lean 綁定，避免展開成呈指數級膨脹的樹。
節點索引與配置共享並非語意等價性：共享一個葉節點與配置兩個相等的葉節點可以代表相同的值。
值等價性是在 Lean 模型中檢查，而非從 JSON 等價性推斷。
精簡擷取並不限制後續正規化或等價性證明的成本。
特別是，深層共享圖可能通過結構驗證，但其發出的 Lean 定義卻超出遞迴或記憶體預算。
此類重播結果屬無定論：結構接受、位元組完全一致的重新匯出以及較小的成功等價性證明，皆無法替代尚未完成的語意檢查。

週期性現任邊界檢查器（periodic incumbent boundary checker）在檢查邊界與擁有權投影的同時，會驗證每個切點的值編碼。
它並不重播 VM 的值轉移。
因此，成功的結構檢查並不提供這些轉移或完整原生實作的任何證明。

## 精確計數庫延續 {#exact-count-bank-continuation}

Lean 模組 [CountBank](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBank.lean) 證明附加已接受的資料列與將其帶標籤的計數庫相加是一致的。
它將這些計數庫連結至現有的類別評分器（categorical scorer），因此對合併計數評分與對串接後的資料列評分一致。
完整的單元普查（cell census）可以改變順序；標籤、多重性與所宣告的字母表必須維持精確。
相異單元支撐集是以集合聯集結合，而非將基數相加。

最終比率不足以用於延續：兩個具有相同分數的前綴在經歷相同的下一個觀測後，可能會得到不同的分數。
此模型包含針對遺失單元識別碼、重複證據與獨立重設預測器的反例。
其成功步驟對應定理接受任何證明了查詢更新定律（lookup-update law）的儲存表徵。

[CountBankOwnership](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/CountBankOwnership.lean) 為實體觀測區間的摘要新增了受檢查的合併（join）。
兩份摘要必須具有相同的擁有者，用以識別不可變的輸入帳本與相容的分割／分類器修訂版。
每個區間都必須互斥，包含任一輸入中已存在的區間。
兩個包含相同非空前綴的分支會遭到拒絕；位於不同實體位置的相等值仍分別貢獻。
受檢查的分割（split）會拒絕超出原始區間的切分，而合併有效的前綴／差量計數庫則能恢復未分割的計數庫。

當輸入摘要對應於該帳本與分類器時，已接受的合併定理會保留精確計數與實體觀測多重性。
該合併會保留所提供的區間順序；計數表等價性並不授權重新排序實體事件，也不允許將重播視為原始執行。
外部配接器必須確立實際的擁有者身分、輸入對應性、有限計數器溢位處理、配置與拒絕優先順序，以及證據生命週期。
待處理執行狀態仍是一項獨立義務。
這些皆為 Lean 重播定律，而非額外的 Verum 原始碼證明策略或執行期快取。

關於保留完整結果直方圖之分割上的精確最大值，請參閱[固定計數 KT 最大值](../architecture/verification-pipeline.md#fixed-count-kt-maximum)。
其通用的原生憑證與獨立 Lean 項重播，與有限凍結匯出檢查及外部實作證明有所區別。

## 線上精確分數更新 {#online-exact-score-updates}

[OnlineScore](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/OnlineScore.lean) 直接從現有的有限類別評分器證明增量更新。
對於大小為 `K` 的固定字母表、舊上下文總數 `N` 與舊選定符號計數 `n`，KT 乘數為 `(2n + 1) / (2N + K)`。
經驗父概似度乘數為 `((n + 1)^(n + 1) / n^n) × (N^N / (N + 1)^(N + 1))`，其中 `0^0 = 1`。
因此，第一次觀測的父概似度乘數為 1，KT 乘數為 `1 / K`。

同一乘數可分解為 `(n + 1) / (N + 1)` 乘以 `((n + 1) / n)^n` 再乘以 `(N / (N + 1))^N`。
其各階段的精確等式與嚴格正性（positivity）皆已證明。
指數為零時會在建構底數前跳過該階段：否則 `n = 0` 會產生零分母，而 `N = 0` 會產生正比率游標必須拒絕的零分子。
此分解指定了一個數值，而非算術工作量或儲存空間上界。

兩種分數皆在分子保留子項 KT。
壓縮將其乘以選定子項的 KT 因子並除以父項的 KT 因子；預測分數則改為除以父概似度因子。
選定的計數會在遞增前讀取。
全計數庫定理（full-bank theorem）保留其他所有單元，且新配置的空子項在第一次觀測前貢獻 1。
多列定律透過現有的已准許更新傳遞對應關係，同時保留正分母。
透過共享的延續語意，拒絕具有黏著性（sticky）；丟棄被拒絕的資料列無法產生成功的分數。

這些精確有理數定律使原生實作得以避免僅為了重新計算分數而複製整個計數庫。
它們並不消除所保留的計數、確立記憶體上界，或認證原生遷移。
配接器必須保留凍結的字母表、子項對父項的關聯、舊計數、樣本多重性與准許行為。
機器整數溢位、任意精度算術成本、暫停與配置仍是獨立義務。
有限比較器仍作為獨立的驗證預言機（oracle）。

[ExactPackets](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ExactPackets.lean) 證明完整的因子多重性可分組為精確有理數冪次。
重新分組必須保留每個原始因子及其多重性。
當共享因子嚴格為正時，可在商數中消去共同指數；絕對機率則保持獨立。
這些定律假設在整個計算過程中採用單一固定模型。
相等的機率因子並不使觀測位置可互換：計數庫更新必須保留其完整鍵值。
原生列舉、整數限制、執行成本與成功完成後的發佈，皆需要獨立的對應檢查。

## 程式轉譯與資源預算 {#program-translation-and-resource-budgets}

`verification/certificates/check_resource_transfer.py` 檢查部分程式語意之間的精確轉譯。
程式、輸入與輸出嵌入（embedding）各自具備獨立型別。
組合會保留語意缺席與成功結果；反映特定的成功值則需要單射（injective）輸出嵌入。
語意缺席與操作暫停有所區別。

單調預算映射（monotone budget map）會傳遞明確的成本上界。
純量預算映射僅在兩項契約使用相同的累積成本語意（包含所宣稱的轉譯、搜尋、程式庫獲取與執行費用）時才能組合。
收縮映射無法為丟棄已支付的工作提供正當理由。

獨立的已付工作（paid-work）模型攜帶一對數值 `(A, B)`：已支付的獲取工作與剩餘執行預算。
帶有額外開銷 `a`、`b` 與執行映射 `f`、`g` 的連續步驟會產生 `(A + a + b, g(f(B)))`。
已付工作絕不會減少，且在最終預算內執行會給出 `A + a + b + g(f(B))` 的生命週期上界。
此加法帳務並不描述峰值記憶體；每個資源維度都需要各自的組合定律。

兩種原生檢查器與獨立的 Lean 重播都會檢查這些項。
對應的原始碼為 `VerumExternalReplay/ResourceTransfer.lean`。
逐點損失傳遞要求在精確終止結果上具備相容的損失。
在明確的函式外延性基礎下，這些損失的固定聚合會獲得保留。
這些契約並不確立執行期成本量測、最佳搜尋、機率近似或統計有效性。
損毀對照測試會拒絕抹除開銷、丟棄已付工作，以及以成功取代缺席的情況。

## 共享配置擁有權 {#shared-allocation-ownership}

`VerumExternalReplay/ResourceLedger.lean` 是共享配置帳務的外部 Lean 模型。
一個槽位（slot）代表一次配置；別名（alias）會改變其參考計數，而不會重複計入其位元組費用。
最終釋放會移除該費用。
替代儲存空間在釋放前與舊配置共存，因此回復（rollback）會保留所記錄的峰值。
毒化（poison）會阻擋新的准許，同時保留現有的別名與釋放權限。
當帳戶與容量條件成立時，恢復（resumption）會保留所提供的計算身分。

`VerumExternalReplay/ResourceWake.lean` 針對在恢復工作前消耗符合資格的等待進行建模。
後續的容量變更無法重新啟用該已消耗的閘門（gate）。
仍被阻擋的配置等待與未變更的僅證據邊界（evidence-only boundary）仍維持阻擋。
就緒狀態並不保留容量或保證進度：另一個擁有者或恢復後的延續可能會消耗該容量，從而需要重新拒絕。

`VerumExternalReplay/AdmissionRound.lean` 將排隊造訪與活躍槽位分離。
其精確的數學債務（debt）可以超過機器字組上限 1，而不會使儲存的計數器溢位迴繞（wrap）。
這些證明確立了造訪帳務與受檢查的診斷總和；FIFO 擁有者涵蓋度仍是呼叫端的獨立義務。

`VerumExternalReplay/PaidPrefix.lean` 追蹤僅附加（append-only）成員之凍結前綴中的下一個精確身分。
完成蘊含對每個擷取的身分進行了一次正數付費造訪。
未付費、重複與失序的造訪無法解除未造訪身分的義務。
原生呼叫端必須保留這些身分並提供實際的付費分派；此證明並不蘊含語意進度或排程器最終會分派每個成員。

此模型明確保留可表示位元組的最大值。
原生匯出配接器 `verification/external/lean/check_resource_ledger_export.py` 將凍結的帳戶快照與經證明的保留、授權、別名及釋放操作進行比對。
它會檢查配額、持有位元組、峰值、類別費用與保留計數，並保留精確的無號 64 位元最大值。
迴歸閘門會隔離重新編譯該模型、稽核定理公理，並要求在語意上拒絕遭到竄改的觀測。
檢查器耗盡資源不計為已拒絕的錯誤宣稱。

這些是模型定律與有限對應性檢查，而非可攜式的原生 Verum 憑證或對整個外部實作的證明。
診斷拒絕計數器、配置器中繼資料、巢狀酬載儲存空間、總程序記憶體與排程器活性皆落在此帳務投影範圍之外。
拆箱（unboxing）描述的是其就緒述詞回傳後的酬載；它不假設回呼函式的純度。
新的執行期變更在宣稱對應性之前，需要新的原始碼綁定匯出。

## 有限二元分割的資訊上界 {#bounding-information-from-a-finite-binary-partition}

`VerumExternalReplay/BinaryPartitionKT.lean` 以精確有理數機率建立固定二元 Krichevsky–Trofimov 預測的模型。
對於任何有限的觀測分割，它證明條件概似度除以父概似度至多為二項式係數 `C(n, k)`，其中 `n` 計數所有觀測，`k` 計數正面結果。
將結果分離至純單元中即可達到該上界。
此模型亦證明了預測遞迴關係與父機率的嚴格正性。

單憑正面結果不足以限制資訊增益。
將四個正面與四個負面觀測分割為純單元會得到 70 的概似比；將相同的計數混入兩個平衡單元則得到 18/35。
命名成本仍屬於比較的一部分：將 20 的價格因子乘以八個名稱會使其超過 70。
精確的反例與語意拒絕對照測試在不使用浮點數對數的情況下檢查這些區別。

這些是由 Lean 檢查的有限數學模型證明。
它們並不證明任何時刻的統計保證、與原生評分器的對應關係，或從尚未匯出實際計數的執行期追蹤中成功獲取。
原生執行與可攜式 Verum 證明項各自具備獨立的證據需求。

## 不使用字面值建構數字 {#constructing-numbers-without-literals}

`verification/certificates/check_numeral_programs.py` 檢查部分疊代（partial iteration）：零次疊代保留初始結果，多一次疊代套用部分後繼（partial successor），且未定義結果仍維持未定義。
歸納法證明從零開始接續後繼可表達每一個數學自然數。
兩種原生檢查器與獨立 Lean 重播都會檢查此結構核心。

`VerumExternalReplay/NumeralPrograms.lean` 將結果連結至現有的本質型別化（intrinsically typed）暫存器程式及其組合定理。
封閉程式沒有輸入，且其字面值型別為空。
獨立的有界解譯僅當數字落入宣告範圍時才回傳該數字；在最大值處取後繼則為未定義。
對無號 64 位元範圍而言，這代表溢位會遭到拒絕，而非迴繞為零或產生無界值。
型別化程式連結與有界算術是 Lean 定理，而非額外的原生基本運算或執行期列舉器能在有限時間或記憶體內發出所有此類程式的證明。
`VerumExternalReplay/CheckedNumerals.lean` 將觀測器 VM 模型的受檢查後繼連結至該有界解譯，包含溢位分類、元數（arity）與型別錯誤。
擴充的執行期匯出解碼器明確允許此指令；舊版解碼器則保留其原始詞彙表。

`verification/external/lean/check_numeral_export.py` 將凍結的原生數字程式、巢狀呼叫與邊界執行報告與 VM 模型進行比對。
比對範圍涵蓋每個保留的暫存器、分派與呼叫計數器、完成或拒絕，以及精確的停機位置與原因。
它亦會檢查匯出的原始程式樹與解碼後的程式樹是否一致。
凍結範例涵蓋封閉數字、最大可表示後繼、溢位、錯誤元數與錯誤引數型別；遭到竄改的報告必須無法通過核心檢查。
這些屬於有限對應性檢查。
可攜式位元組解碼、綁定與語法單元帳務、配置行為與執行期列舉的完備性皆需要獨立證據。

## 實體歷史與排程 {#physical-histories-and-scheduling}

`verification/certificates/check_physical_transducers.py` 針對狀態機檢查通用定律，其中實體觀測會更新狀態，而服務事件則維持狀態不變。
抹除服務事件會保留完整的最終狀態。
因此，從相同狀態出發、具備相同有序實體觀測的兩段歷史會產生相同結果。
觀測酬載可保留來源識別碼與實體事件識別碼；順序與酬載身分皆不會被丟棄。

這些項在獨立宇宙層級上對任意狀態、觀測與服務型別進行全稱量化。
兩種原生檢查器與獨立 Lean 重播都會驗證這些歸納證明。
對照測試會拒絕在服務期間改變狀態、抹除觀測與交換觀測的情況。
對應的原始碼為 `VerumExternalReplay/PhysicalTransducers.lean`。
服務停頓（service stuttering）屬於此數學模型的一部分：將該定理套用至執行期需要為其實際轉移（包含容量、溢位與拒絕行為）提供獨立證據。
它並不認證校準演算法或統計保證。

## 受控實體時間與重啟 {#owned-physical-time-and-restart}

`VerumExternalReplay/PhysicalClock.lean` 為具備就緒（ready）、進行中（in-flight）與待終止（pending-terminal）階段的分派時脈建立模型。
收據（receipt）必須符合時脈的起源（origin）、回合（episode）與動作前年齡（pre-action age）。
一次觀測步驟或拒絕會將年齡推進一次；終止步驟會重設年齡，同時在終止關閉前保留舊回合。
未知的傳遞結果會使擁有權保持待決狀態。
發佈日誌條目不會使其未承諾的時間收據變成可丟棄的，且未追蹤的分派在待決期間仍會阻擋重啟。
被拒絕的重啟會保留時脈與呼叫端的回合區域狀態。
受檢查的回合耗盡絕不會迴繞為零。

`verification/external/lean/check_physical_clock_export.py` 將凍結的原生交接與這些操作進行比對。
它會檢查狀態連續性、保留的收據、消耗、全新的重啟起源，以及投影後的重啟狀態。
保留的語料庫涵蓋一般執行以及明確標記為在精確無號 64 位元上限處注入的算術邊界。
證明迴歸會稽核公理，並要求在語意上拒絕遭到竄改的觀測。

Lean 匯出器提供有限的原生對應性證據。
互補的原始碼綁定 Rust 檢查則透過 [Kani](https://model-checking.github.io/kani/usage.html)，使用符號全寬整數與實際標準程式庫 `Arc` 身分來執行正式環境時脈方法。
它們會在測試架構（harness）所允許的輸入範圍內，檢查基本運算擁有權、被拒絕重啟的保留、全新起源、保留被拒絕收據與終止溢位。
必要的可達性案例會演練算術邊界與拒絕分支；刻意破壞的防衛條件、起源檢查與溢位行為必須產生反例。

可執行的[原生時脈迴歸測試](https://github.com/verum-lang/verum/blob/main/verification/external/kani/check_native_clock.py)亦會檢查成功的消耗是否在 `Applied` 中保留精確的邊、終止證據無法產生滴答後繼（tick successor），以及已准許的重啟會使舊起源所保留的點失效。
其正式環境原始碼位元組會與追蹤語料庫所使用的同一份原生建置收據進行比對。

`verification/external/kani/rust_replay.py` 保留精確的原始碼位元組、明確的原始碼選取、測試架構、工具鏈識別碼與原始驗證結果。
它會拒絕遺漏義務、不可達契約斷言與未滿足的必要覆蓋條件。
這項外部符號執行結果獨立於 Verum 或 Lean 核心憑證之外。
原始碼選取與測試架構假設仍是契約中可檢視的部分；原始碼雜湊並不能證明規格本身是充分的。

這些基本運算檢查採用循序 Rust 語意，並信任編譯器、標準程式庫／配置器模型與求解器。
它們並不驗證並行交錯執行（concurrent interleaving）、完整的有機體呼叫端組合或擷取真實性。
私人收據 API 的仿射紀律（affine discipline）由 Rust 的型別檢查器強制執行。
宣告一個新的執行回合（run）並不認證外部世界已經重設，且這些定律既不確立該世界的有限週期，也不確立其有限因子表徵。

## 跨實體轉移的觀測器週期 {#observer-cycles-across-physical-transitions}

[SourceCycle](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/SourceCycle.lean) 將觀測器擁有權模型與實體時脈模型連結起來。
有限相位因子（finite phase factor）必須在其不變量內的每次已准許更新上推進，並決定每次查詢的讀取結果。
僅回傳外部查詢年齡並不滿足此自主性契約。
該因子無須具備最小週期，也無須接受所有可能的輸入。

成對步驟（paired step）將兩張收據綁定至同一個保留的分派身分、實際輸入、精確觀測器切點與已承諾的實體轉移。
滴答步驟（tick）會保留與錨點（anchor）所保留狀態及年齡之間的相對相位偏移。
實體年齡無須在模週期意義下等於觀測器相位。
終止步驟仍會承諾觀測器更新，接著使年齡錨點失效。
已准許的新執行回合會變更時脈起源並使該錨點失效，同時保留觀測器狀態；被拒絕的重啟則兩者皆保留。
重新錨定會使用保留狀態的實際相位，而無法憑空製造出零相位。

這些皆為全稱條件模型定律，並附帶針對偽造後繼、外部分派、過期配置與捏造重設的語意拒絕對照測試。
原生配接器必須確立私人分派身分驗證了兩張收據及其輸入，且實際的觀測器求值實作了該相位因子。
單靠凍結範例無法解除這些義務。
這些定律既不確立實體世界週期，也不提供適合因子的自動探索。

`verification/external/lean/check_source_cycle_export.py` 將原生 VM 準備與承諾收據，連同擷取的分派、已消耗的實體收據與套用的時脈轉移接合在一起。
它會檢查完整的載體（carrier）值與執行報告、精確的配置身分、公開檢視、待處理半部與重啟保留。
錯誤的動作無法僅因自主更新產生相同的後繼值而成為有效配對。

對於受支援的基本運算與詞法呼叫程式，此配接器會獨立檢查整個及早輸入足跡，並證明在被排除的外部輸入變更時執行結果仍一致。
未使用的外部讀取仍會阻止此憑證。
單靠匯出的自主性旗標無法提供任何證明。
該論證使用固定的基本運算語意與獨立有效的綁定；外部效應、擷取真實性與完整呼叫端涵蓋度仍是實作義務。

延遲成員資格重播（delayed membership replay）會從記錄的承諾鏈推導出經過的更新次數，並檢查其有界摘要與最終載體索引。
它不會從摘要逆推歷史。
原生工作收據必須守恆其授權額度；執行報告使用明確的驗證預算，而不宣稱重建原生資源扣款。
被省略的前綴與合成對照測試仍維持明確的證據範疇。

[BoundedLasso](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/BoundedLasso.lean) 證明延遲成員資格結果如何依循具備初始路徑與重複循環的封閉確定性轉移圖。
對於大小為 `N` 且最終狀態回到索引 `c` 的載體，它以 `min(k, N)` 與 `k mod (N - c)` 表示任意數量 `k` 次更新。
該傳遞定律在套用循環模數前保留初始路徑、適用於每個載體索引，並證明精確的增量組合。
受防衛的算術限制儲存的值，並避免將兩個全寬餘數相加。

此摘要代表一個轉移函式，而非唯一的歷史或承諾計數：完整的循環圈數可能擁有相同的摘要。
實際的擁有權與修訂版檢查仍須對每次已承諾更新強制執行一次遞增。
此證明為傳遞延遲分析提供算術契約；它並不確立原生排程進度、實作對應性或實體世界週期。

[編譯器支援的算術重播](https://github.com/verum-lang/verum/blob/main/verification/external/rust_mir/README.md)將凍結的原生傳遞實作連結至此模型。
它將實際選取的 Rust 原始碼編譯為 MIR、轉譯其受支援的無號運算與控制流，並以 Lean 檢查產生的算術。
該證明涵蓋滿足套索不變量（lasso invariant）的所有 64 位元狀態以及任意邏輯經過計數。
溢位防衛、除以零檢查與原始成員資格失敗仍維持明確。
原生邊界檢查與獨立編譯的語意變異測試補充了該全稱證明。

此配接器支援受限的無環純量（acyclic scalar）子集，並拒絕不支援的指令。
Rust 編譯器、經過檢視的原始碼選取與 MIR 轉譯器仍是受信任的前端元件；Lean 核心則檢查轉譯後的證明。
此補充結果目前尚未具備原生 Verum 憑證。
它並不認證 Rust 機器碼、一般外部程式，或推進並取用該摘要的呼叫端。
逾時與工具失敗仍屬無定論，且無法滿足語意拒絕對照測試。

## 規範建構分割 {#canonical-construction-partitions}

`VerumExternalReplay/ArrivalSlabs.lean` 依據最大 ID 以及首次達到該最大值的位置，將每一個非空有限的子到達 ID 元組進行分割。
位於錨點之前的位置嚴格小於該最大值；位於錨點之後的位置則可等於該最大值。
建構式選取器（constructive selector）針對任意元數（包含重複的最大值）證明了完整涵蓋性與互斥性。

精確的准許述詞（例如樹大小上界）會為已准許的元組保留此唯一分割。
這使得有限笛卡兒區域能夠以增量方式排程，而無須先取得完整的大小層。
這些定律涉及不可變 ID 與數學分割；它們並不確立原生溢位處理、排程器公平性、資源上界或所產生程式的正確性。
空元組需要獨立的零元建構子（nullary-constructor）情況。

[WeightedOrdinals](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/WeightedOrdinals.lean) 證明了有序替代區塊與笛卡兒指令字組（instruction word）的排名（rank）。
一個替代項佔用 `pool^arity × product(child cardinalities)` 個名稱。
基本運算與已擷取呼叫的替代項其子項權重為 1；空的子項族會使其整個替代區塊為空。
僅選取扁平子集時，仍保留原始目錄的完整加權基數（radix）。

這些定律確立了涵蓋性、單射性與排名上界、算術步驟 `rank′ = rank × radix + digit`，以及包含輸出選取在內的互斥累積長度區塊。
無須列舉先前的位址。
子項計數必須精確：飽和下界（saturated lower bound）無法決定序數。
將這些定律套用至執行期，還需要與其原生列舉與編碼具備相同的不可變目錄、因子擁有權與排序。

## 具備可恢復工作的 FIFO 服務 {#fifo-service-with-resumable-work}

`VerumExternalReplay/ResumableFifo.lean` 以持有隊首微步驟（held-head microstep）擴充共享的 FIFO 服務模型。
當所選擁有者仍停留在隊首時，到達項目會附加於隊尾；已完成的時間配額（quantum）會移除該擁有者，或將其重新排入已准許到達項目之後。
工作或儲存拒絕會保留佇列，且不計為已完成服務。

只要每個介入的時間配額皆具備有限完成見證，已在有限佇列中的擁有者將在每位初始前驅者各佔一個時間配額加上其自身一個時間配額內獲得已完成服務。
套用此前提需要保留儲存空間、最終可用的工作與儲存授權、有限凍結輸入以及會終止的基本運算回呼。
任意長度的暫停前綴不提供任何服務保證。
該上界計算的是已完成的時間配額；它既不提供固定延遲、保證候選項目被接受、固定記憶體中的無限期保留，也不提供 Rust 精化。

`VerumExternalReplay/WorkDrain.lean` 證明了外層服務造訪使用回呼既有工作授權時的帳務規則。
正數授權會原封不動傳遞給回呼；其剩餘工作量不得增加。
若回呼未消耗任何工作，交接會消耗 1 單位。
否則不會產生額外費用。
精確的造訪成本為 `max(1, native work spent)`，並留下嚴格更小且非負的餘數。
此項外層計費不會對回呼內部未計費的階段變更重複計費。

對於任何已准許的有限序列，造訪成本加上最終餘數等於原始授權。
兩者的總和與造訪次數皆受該授權所限制；相鄰回合保留此等式。
零授權不允許任何造訪。
管理開銷可能會隨授權分割方式而變化。
這些算術定律並不確立回呼終止性、擁有權保留或原生實作對應性。

## 在計算前保留證據 {#reserving-evidence-before-computation}

延遲計算必須保留決定其證據預算的宣告。
`verification/certificates/check_predeclared_evidence.py` 檢查以下模型定律：遞增且單射的保留索引、完成時保留維持不變，以及拒絕時不退還索引。
該宣告為不可變值：它可包含來源、起源、校準終點、簽章、族位址與準則。
以不同順序完成計算不會為其指派新的保留索引。

有序緩衝區會保留其保留索引與精確資料列序列。
附加批次透過串接進行組合；暫停使前綴維持不變，且移轉會保留該前綴。
獨立的驗證緩衝區會從所提供的選取邊界處以空狀態開始。
這些結構定律具備可攜式證明項，並由兩種原生檢查器與獨立 Lean 重播共同檢查。

`VerumExternalReplay/PredeclaredEvidence.lean` 亦證明了精確的准許與風險帳務定律。
其原始碼綁定轉移會拒絕外部來源、非遞增資料列序數與已耗盡的容量。
校準會記錄最後消耗的資料列，因此試驗資料列必須具備嚴格更大的序數。
選取會記錄下一個實體序數：驗證會准許該序數及之後的資料列，同時保留相同的來源、排序與容量檢查。
有理數配置 `1 / ((j + 1) * (j + 2))` 的總有限前綴質量（mass）至多為 1，包含帶有跳過保留的前綴。
這些算術與准許擴充屬於 Lean 證明；它們並非原生項檢查器中的額外算術基本運算。

`verification/external/lean/check_predeclared_export.py` 將凍結的宣告與選取快照與這些定律進行比對。
它會比對宣告身分、原生已付序數、保留的來源與起源、有序樣本前綴、容量、快取對比獨立推導的輸入，以及驗證准許。
針對被拒絕的預選資料列，它會檢查一般來源、順序與容量防衛原本會准許該列，但選取前沿（selection frontier）拒絕了它並保留緩衝區。
第一個全新資料列必須在強制執行前沿的情況下通過相同的防衛。
缺失的簽章仍維持缺失；相符的 null 欄位不能確立簽章。
報告列出未驗證的義務，包含拒絕診斷文字、跨時期（cross-epoch）替代來源、準則語意與精確語法基數。

將該模型套用至程式需要針對實際凍結宣告、資料列來源、資源拒絕與選取邊界提供匯出見證。
單靠此模型無法確立執行期資源的單次消耗、統計獨立性，或驗證確實是在實體選取之後開始。

## 不可信輸入與限制 {#untrusted-inputs-and-limits}

針對不可信的製品，請使用程序配接器（process adapter）。
它會在解析項之前啟動全新的子程序、清除繼承的環境變數，並在完成、發生錯誤或逾時時回收子程序。
父程序會驗證 worker 的邏輯設定檔、檢查器識別碼、資源原則與結果一致性。
證明中繼資料無法選取或放大驗證器的預算。

預設准許原則允許 1 MiB 輸入、65,536 個項與宇宙節點，以及 128 的邏輯結構深度。
疊代式 JSON 封套檢查（envelope check）會在解碼前限制實體巢狀深度；邏輯上界則另外檢查。
`verum_source_proof` 同時套用相同的疊代式 `O(1)` 堆疊 JSON 封套檢查（`REPORT_JSON_NESTING_LIMIT` / `RECEIPT_JSON_NESTING_LIMIT`）與 `SourceReport::decode_bounded` 及 `SourceReport::decode_for` 中的 `AdmissionLimits` 結構上界，因此深於 128 層 JSON 容器的有效序列化證明報告與持久化 Studio 收據也能在一般堆疊上乾淨解碼，不會觸及固定的 128 層容器剖析器上限。
預設的 worker 原則允許 5 秒掛鐘時間、3 秒 CPU 時間、16 MiB 堆疊、64 KiB 輸出以及 512 MiB 記憶體終止門檻。
這些屬於驗證器預設值，而非對數學定理大小的限制。

呼叫端會明確選取原則。
延續上述的恆等範例：

```sh
cargo run -p verum_proof --features process --bin verum-proof -- \
  --max-nodes 4096 --wall-ms 2000 < identity.json
```

CLI 亦接受 `--max-bytes`、`--max-depth`、`--cpu-seconds`、`--memory-bytes`、`--stack-bytes` 與 `--output-bytes`。
嵌入式整合使用 `process::replay_with_limits` 搭配 `limits::ReplayLimits` 值。
直接受信任重播則使用 `admission::replay_with_limits` 搭配 `limits::AdmissionLimits`。
明確指定的原則不會被靜默限縮為預設值。
繼承的作業系統限制可能會施加更嚴格的上限，worker 會將其記錄下來。
不支援的程序限制組態不會退回為無限制重播。

報告區分 `accepted`、`rejected`、`unsupported`、`resource_exhausted` 與 `inconclusive`。
結構或已知程序預算耗盡為 `resource_exhausted`；worker 無法使用、當機或無效的 worker 回應則為 `inconclusive`。
結束碼分別為：0 代表接受、1 代表拒絕、2 代表不支援的請求或用法錯誤、3 代表資源耗盡、4 代表無定論結果。
無論是資源耗盡或無定論結果，都不代表定理為假。
提高預算只是授權進行更多檢查工作；它無法補足缺失的證明證據。

支援位址空間限制的 Unix 系統會強制執行所選上界。
macOS 則使用取樣式常駐記憶體監控：在取樣間隔之間可能會超過門檻，並非即時的配置保證。
需要硬性總記憶體邊界的部署必須額外在作業系統或容器層級限制 worker 服務。

原生重播首先透過明確替代檢查判斷，接著再透過依求值正規化檢查。
兩種演算法都會在明確的工作堆疊上追蹤仍須建立的型別檢查前提。
若推導耗盡其前提預算，報告會帶有 `resource_exhausted` 及診斷碼 `derivation_limit`。
當弱頭歸約（weak-head reduction）用盡步數時，替代檢查器會另外回報 `normalization_limit`。
兩種結果皆使該判斷維持未定狀態。

獨立 Lean 重播執行其自身的型別檢查規則並回報自身的資源限制。
其遞迴深度預算與原生檢查器的前提及化簡預算計算的是不同的操作。
針對不可信輸入，請使用隔離重播以同時限制 CPU 時間與記憶體。

可攜式憑證對照測試要求來自原生檢查與獨立檢查的完整語意判定結果。
空的測試組、不支援的結果、耗盡資源的檢查與不一致的報告皆無法通過閘門。
差異化測試活動（differential campaign）亦要求非空的工作量以及至少兩個相異的已註冊檢查器。
演算法之間的一致性屬於迴歸證據，而非核心健全性的證明。

可攜式重播收據將全新的呼叫 UUID 綁定至確切的測試組、預期結果、基礎、產生器原始碼與檢查器可執行檔雜湊。
自動化工作流程請搭配呼叫端產生的全新 UUID 使用 `--run-id`；切勿在重試時重複使用。
發佈作業採用原子替換（atomic replacement）。
中斷的工作會維持在 `running` 或 `failed`，而每次執行的收據則位於報告旁的 `.runs` 目錄中。
取用端使用 `certificate_runner.require_replay_report` 並傳入預期的執行 ID、請求清單與程序結束碼。
請求比對會在每個深度保留精確的 JSON 值：`true`、`1` 與 `1.0` 不可彼此替代。
僅憑路徑、舊收據或結束碼，皆無法確立所請求的重播已完成。

舊版 CLI 稽核製品不具備此類輸入／執行綁定。
`verum audit --bundle` 記錄目前的閘門執行狀態與可執行檔識別碼，而不會將那些檔案載入為證據。
其 `checks_passed` 欄位描述已組態的閘門執行情況；`l4_load_bearing` 為 false。
獨立的證明准許仍需要精確的陳述、假設與經過檢查的憑證。

宇宙層級使用有界整數進行精簡序列化，並為較大數值使用結構化後繼。
整數寬度不會限制宇宙階層。
兩種原生演算法與獨立 Lean 重播都會在這些層級上檢查一般構成規則（formation），包含宣告型別的種類（kind），不設溢位豁免。
Lean 後繼定理證明了精確遞增與嚴格增長。
實際的精簡偏移量實作在結構上是全域的（total）；Lean 在宣告的線域（wire-domain）條件下證明了精確指稱（denotation）、有界傳輸字面值的保留，以及共同偏移量的消去。
前綴擷取與移除在結構上亦為全域的。
Lean 證明移除可用的前綴會精確減去該數量、保留有效的傳輸字面值，並在加回該前綴時恢復原始指稱。
可用性條件至關重要：過量移除無法透過截斷式自然數減法獲得正當化。
最大值攤平與重組在 Lean 檢查器中皆為全域函式。
其證明在有效輸入條件下保留完整的有限最大值（包含空輸入與零移除）並維持有效的傳輸語法。
這些定律並不確立整個層級正規化器或型別檢查器的健全性。

## 證據範圍 {#scope-of-the-evidence}

接受（acceptance）僅針對所提供的形式化判斷本身。
它並不認證散文敘述的定理是否獲得正確轉譯、執行期程式是否實作了數學模型，或外部引用與圖邊是否為有效前提。
原始碼精化與匯入的理論需要獨立的契約與證據。

知識系統應將重播結果綁定至確切的原始碼製品、修訂版與檢查器。
位元組有所變更便需要再次重播。
絕不可信任聲稱驗證成功的匯入 JSON 來取代執行檢查器。
相依性時效性（dependency currency）與證明有效性是彼此獨立的屬性：針對某個確切陳述的證明，不能為經過編輯的陳述提供正當性。
