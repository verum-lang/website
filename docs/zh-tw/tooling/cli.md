---
sidebar_position: 1
title: "命令列介面 (CLI)"
description: "Verum 文件：命令列介面 (CLI)。"
locale: "zh-tw"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/zh-tw/docs/tooling/cli"
---

# `verum` — 命令列介面 {#verum-command-line-interface}

`verum` 執行檔具備高度整合性：單一可執行檔內含編譯器、直譯器、連結器、套件管理器、LSP 伺服器與程式碼格式化工具，並提供以下子命令。

## 快速入門 — 從任務到命令 {#task-to-command}

| 目標 | 命令 |
|---|---|
| 建立新專案 | `verum new my_app`（或 `--template cli-app` / `web-api` / `library`） |
| 快速執行單一 `.vr` 檔案（Tier 0 直譯器） | `verum run --interp src/main.vr` |
| 不建置二進位檔直接進行型別檢查 | `verum check` |
| 使用 SMT 解除精化與契約義務 | `verum verify`（預設為 `--mode proof`） |
| 執行 `tests/` 下的單元測試與性質測試 | `verum test`（或 `verum test --interp --filter <substr>`） |
| 建置最佳化的原生 AOT 二進位檔（Tier 1） | `verum build --release` |
| 在 CI 中進行格式化檢查與 lint | `verum fmt --check && verum lint --deny-warnings` |
| 啟動視覺化 Studio IDE | `verum studio` |

### 可執行的 CLI 目標 {#runnable-cli-target}

將此檔案儲存為 `src/main.vr`（或直接傳給 `verum run --interp`），即可對 `verum check`、`verum run --interp`、`verum build` 與 `verum test` 進行冒煙測試：

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## 專案生命週期 {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## 建置、執行與測試 {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` 預設使用直譯器。若以 `verum run` 或 `verum run ./my-project` 執行專案，則會採用其資訊清單（manifest）中的 `[codegen].tier`，預設值為 `"aot"`。傳入 `--interp` 或 `--aot` 可明確指定後端；`--tier interpret` 與 `--tier aot` 為等效的具名選擇器。`--release` 會變更建置設定，但不會覆寫所選後端。關於優先順序與設定細節，請參閱[執行模式](/zh-tw/docs/architecture/runtime-tiers#selecting-the-execution-mode)。

明確指定的直譯檔案會選擇自身的進入點，即使在編譯器重複使用快取位元組碼時亦然。若專案中有多個模組宣告了 `main`，請指定包含欲執行 `main` 的檔案。請參閱[進入點](/zh-tw/docs/getting-started/project-structure#entry-points)。

### 指令碼呼叫 {#script-invocation}

**單一檔案指令碼**使用 `#!` shebang 列或內嵌 `// /// script` 中繼資料區塊，即可在無外層 `fn main()` 的情況下啟用頂層陳述式。單純的 `verum file.vr`（不含 `run` 子命令）與 `./file.vr` 直接執行時，皆要求位元組 0 為 `#!` shebang，且預設使用直譯器。若要將指令碼編譯為原生機器碼，請使用 `verum run --aot file.vr`（或在 `// /// script` 前置中繼資料（frontmatter）中設定 `[profile] tier = 1`）；指令碼標頭仍會啟用指令碼剖析。若需快速執行單行指令與 shell 管線，請使用 `verum -e '<code_or_expr>'`，或將原始碼透過管線輸入至 `verum -`。

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # 作業系統層級 shebang 執行（需先執行 chmod +x）
$ verum hello.vr                # 裸呼叫，不含 `run`（需要 #!）
$ verum -e '21 * 2'             # 內嵌運算式（自動輸出 42）
$ echo 'print(42);' | verum -   # 從標準輸入讀取指令碼
```

缺少 shebang 的 `.vr` 檔案必須採用明確的 `verum run` 形式——裸呼叫簡寫會顯示可操作的建議訊息，引導改用 `verum run`。完整合約、前置中繼資料結構定義與結束碼傳遞機制，請見 **[入門指南 → 指令碼模式](/zh-tw/docs/getting-started/script-mode)**。

#### 權限旗標 {#permission-flags}

請使用明確的 `verum run` 形式為指令碼設定權限旗標。這些旗標會擴充前置中繼資料的宣告：

```bash
verum run --allow=<scope>[=<target>] script.vr  # 新增單一授權
verum run --allow-all script.vr               # 全域授權集合
verum run --deny-all script.vr                # 空授權集合
```

`--allow` 可重複指定：`--allow=net=api.example.com:443 --allow=fs:read=./data` 會同時套用兩者。`--allow-all` 與 `--deny-all` 互斥，且會覆寫重複的 `--allow` 旗標。

在裸呼叫 `verum script.vr ...` 中，檔案名稱之後的引數會傳遞給指令碼。設定執行器旗標時請使用 `verum run`。

即使沒有前置中繼資料，明確的權限旗標仍會套用原則。明確的空權限陣列與 `--deny-all` 會選擇強制執行的空授權集合；若兩項宣告與旗標皆省略，則保留舊有的無限制執行行為。權限模式與授權內容皆會納入 VBC（Verum 位元組碼）與 AOT 快取識別。

檔案系統的 `fs:read` 與 `fs:write` 授權會透過詞法路徑正規化分別強制執行；`env` 授權會控管讀取、寫入與 `env.vars()` 列舉；`net` 授權支援 `*.domain` 萬用字元子網域。未在執行期邊界表中分類的原始 FFI 符號仍會繞過 FFI 閘門，且這些執行期控制項無法取代作業系統層級的隔離機制來執行不受信任的程式碼。請參閱[指令碼權限與強制執行限制](/zh-tw/docs/getting-started/script-mode#enforcement-limits)。

`verum test` 與 `verum bench` 構成面向開發者的測試介面——支援具備整合縮減（integrated shrinking）的性質測試、參數化測試、確定性種子重播、CI 輸出格式（JUnit / TAP / SARIF），以及 Criterion 風格的時間預算基準測試。完整指南請見 **[工具鏈 → 測試](/zh-tw/docs/tooling/testing)**；性質測試深入解析請見 **[工具鏈 → 性質測試](/zh-tw/docs/tooling/property-testing)**。

## 標準程式庫編譯 {#standard-library-compilation}

若要在開發期間檢查個別模組，請傳入其限定檔案模組名稱。編譯器會依據完整且依目標平台篩選的原始碼樹解析匯入，並對指定模組的主體進行型別檢查。

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

預設情況下，檢查會使用主機平台。使用 `--target` 可選取由 `@cfg` 為不同平台啟用的宣告與函式主體。例如，您可以在 macOS 上檢查 Linux 原始碼。

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

被目標平台排除的模組會導致檢查失敗。原始碼檢查不會發布封存檔或執行目標程式碼。

若要檢查所有模組並產生封存檔及其中繼資料，請執行完整建置。

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` 限制獨立原始碼准入（source-admission）工作執行緒的數量。傳入 `1` 可進行循序准入；省略此選項則會採用編譯器的可用並行數預設值。零與非整數數量會被拒絕。工作執行緒預算不會將每個編譯階段都並行化。每個工作執行緒擁有各自的推論狀態，而宣告則透過不可變的專案快照共享。原始碼診斷資訊會保留原本的順序，並指向所選原始碼樹中的檔案。當其中一個方法失敗時，編譯器會繼續檢查同一實作中的其他作用中方法。每則診斷資訊皆會指向引發該錯誤的方法。

當多個模組回報相同的相關原始碼範圍時，失敗摘要會列出其檔案、行號、診斷碼（若有），以及受影響的模組數量。例如，多處欄位存取錯誤可能皆源於同一個可見度宣告。每筆個別錯誤仍會標明被編譯器拒絕的具體使用處。

任何原始碼准入失敗都會阻止封存檔發布。成功的正式呼叫會寫出封存檔、型別中繼資料、符號圖以及其驗證收據。若指定 `--target`，其必須與封存檔產生器的建置目標一致。

`Modules with unavailable operations` 會統計編譯器在其中發現不可用內建函式（intrinsic）或元函式（meta-function）的不重複原始碼模組數量。單一封存檔成員可包含多個原始碼模組。即使此計數非零，建置仍可發布封存檔；但執行到達所回報的操作時會觸發 panic。

加上 `--verbose` 時，`verum stdlib precompile` 會在發布後將一行報告寫入標準錯誤輸出。移除前綴 `[stdlib-unavailable] `（包含尾端空格）後，即可將該列其餘內容剖析為 JSON。`affected_modules` 欄位提供上述計數。`operations` 中的每個項目皆標明原始碼 `module`、其原始碼檔案中從零開始的位元組 `offset`、外圍 `function`（或 `<top-level>`），以及 `operation`。空陣列表示編譯器在此次建置中未發現此類位置。請執行專案以驗證其實際使用的程式碼路徑。

建置 Rust 工具鏈時，可將 `VERUM_PRECOMPILE_THREADS` 設為相同的正整數工作執行緒數量，以控制自動標準程式庫編譯。此排程設定不會使過期的封存檔變為有效，也不會停用任何語意檢查。

## 架構查詢與層級一致性 {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # 這段程式碼被允許做什麼？
verum diff-tiers FILE [--json]        # 兩個執行層級對結果是否一致？
```

**`verum arch query`** 回答 ATS-V-2 推論優先（inference-first）規範中面向機器的核心問題：模組的*推論*權能介面（經列求解（row-solved）且具遞移性——輔助函式的 `Network` 會透過呼叫圖傳遞至模組介面，且已掛載的被呼叫端會跨模組邊界解析）、若已宣告則一併呈現在內的 `@arch_module` *釘選（pin）*，以及兩者之間的雙向判定——**權限提升（escalations）**（程式碼超出釘選範圍）與**無效權限（dead rights）**（已釘選但從未使用）。逐函式摘要會攜帶其開放列變數（具名之權能承載參數），且未解析的區域呼叫會被*明確揭露，絕不臆測*。`--json` 會輸出只增不減（append-only）的機器結構定義，供編碼代理在「查詢 → 修補 → 差異比對」的循環中取用；每個原子皆帶有其來源出處（`computed`，或外部釘選與協定 `@max_shape` 宣告的引用來源）。

**`verum diff-tiers`**會執行程式兩次。請使用相同的輸入，並隔離兩次執行的寫入操作。只有在兩條執行路徑皆已確認、兩個行程皆以 `0` 結束，且 `stdout` 逐位元組相同時，結果才是 `identical`。否則命令會回報 `DIVERGENT` 並以 `3` 結束。`--json` 報告中的 `reason` 說明原因，各次執行的 `route` 則顯示實際執行路徑。若輸出不同，報告還會列出最先出現差異的行號和位元組位移。

## 二進位形狀資訊清單 {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # 此二進位檔宣稱能執行哪些操作？
```

每個 AOT 二進位檔皆內嵌一份**形狀資訊清單（shape manifest）**：一個帶有魔數標籤（magic-tagged）的 JSON 區塊，記錄結構定義版本、建置工具鏈，以及編譯器判定之程式權能介面（包含釘選與推論結果）。`verum inspect` **無須編譯器**即可在任何地方從任意 Verum 二進位檔將其讀回——使已部署的構件在建置多年後，仍能回答「你被允許做什麼？」。非 Verum 二進位檔會被拒絕並輸出診斷訊息（結束碼 1），絕不臆測。

## 驗證與分析 {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` 執行兩個協同運作的引擎：快速文字掃描路徑（20 條規則——類 Rust 寫法、遺漏上下文宣告、CBGR（基於權能與世代的參考）熱路徑等）與 AST 驅動路徑（精化型別與其他需要結構性證據的 Verum 專屬規則）。內建規則集請見 **[參考資料 → Lint 規則](/zh-tw/docs/reference/lint-rules)**，設計原理請見 **[架構 → Lint 引擎](/zh-tw/docs/architecture/lint-engine)**，pre-commit / CI / 遷移實作範例請見 **[實作指南 → Linter 配方](/zh-tw/docs/cookbook/linter-recipes)**。

驗證模式對應至 **[驗證 → 漸進式驗證](/zh-tw/docs/verification/gradual-verification)** 中記錄的各項策略。

### 稽核子命令 — `verum audit` {#audit-subcommands}

`verum audit` 是全專案範圍的信任邊界工具。它提供九個區段共 **52 道閘門**（51 道個別閘門分佈於九個區段，外加 `--bundle` 彙總器），以及閘門修飾旗標（`--no-coord`、`--docker`、`--backend` 與 `--strict`）。每道閘門皆會輸出人類可讀與結構化 JSON 兩種結果（位於 `target/audit-reports/*.json`）；該 JSON 固定標註 `schema_version` 以利封存。述詞層級的形式化定義請見[驗證 → 健全性閘門](../verification/soundness-gates.md)；操作流程請見[ATS-V → 稽核協定](../architecture-types/audit-protocol.md)。

#### 核心健全性區段（13 道閘門） {#kernel-soundness-band-13-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--kernel-rules` | 可信基底推論規則清單（每條規則一列並附引用來源） |
| `--kernel-recheck` | 依據可信基底重新檢查專案中的每條定理 |
| `--kernel-soundness` | 檢查抽象規則清單並輸出 Lean 與 Coq 結構定義檔案。報告會列出不支援的操作與缺失的模型判定。外部工具執行與 Rust 對應關係另有獨立證據。 |
| `--trust-extension-report` | 列出每條規則的結構定義狀態、未驗證的架構參考、明確承認、可執行拒絕或缺失的模型判定。[架構公理](/zh-tw/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | 對各自的匯出檔執行 Lean、Coq 與 Isabelle。Lean 與 Coq 檢查受支援的規則結構定義；Isabelle 涵蓋結構片段。`SchemaElaborated` 結果表示該工具已接受其產生的結構定義。`--backend` 選取證明器，`--strict` 要求所選的每個證明器皆必須可用。[外部證明器驗證](/zh-tw/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | 透過 Rust 與 Lean 可執行檔執行標準憑證測試組，並比對每筆輸入的接受／拒絕決策。[差異化 Lean 檢查器](/zh-tw/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | `kernel_v0` Verum 自舉資訊清單與檔案系統之比對 |
| `--kernel-intrinsics` | 核心內建函式登錄檔——每筆 `kernel_*` 分派項目 |
| `--kernel-discharged-axioms` | 內建函式證據清單；`structural_only`，零筆證明消解（proof discharge），若有未驗證義務則回傳非零 |
| `--differential-kernel` | 針對標準 24 憑證測試組的 N 路一致性閘門。透過預設核心登錄檔執行每份憑證——Slot A（雙向推導 + WHNF）、Slot B（搭配閉包與層級索引引用之正規化求值 NbE）、Slot C（資訊清單驅動之中繼健全性驗證器）——並斷言全體一致接受或拒絕。與 `--differential-lean-checker` 互補：後者跨語言比對可信基底核心與獨立的 Lean 重新實作；此閘門則在同一行程內針對同一測試組比對三種結構截然不同的演算法。請參閱[三核心差異化比較](/zh-tw/docs/architecture/three-kernel-differential)。 |
| `--differential-kernel-fuzz` | 針對標準測試組種子清單的基於性質變異模糊測試。每次疊代挑選一個種子，從 11 種變體文法中抽樣一條長度 1–3 的變異鏈（宇宙層級提升、子項互換、繫結域重寫、套用注入、自由變數替換），套用後透過預設核心登錄檔（Slot A / B / C）執行變異體。若出現不一致，會透過貪婪單一元素移除自動縮減為最小失敗案例。稽核報告包含各變異命中次數、各種子命中次數與鏈長分佈，使閘門通過時的抽樣偏差可被觀測。請參閱[性質模糊測試](/zh-tw/docs/architecture/property-fuzz)。 |
| `--reflection-tower` | 宣告的足跡與有限反射樣本；屬於結構診斷，而非定理證明 |
| `--codegen-attestation` | 各階段程式碼產生的核心消解狀態 |

#### ATS-V（架構型別）區段（6 道閘門） {#ats-v-architectural-types-band-6-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--arch-discharges` | 46 種反模式目錄（`ATS-V-AP-001`..`ATS-V-AP-046`） |
| `--arch-coverage` | 註記密度與缺失 Shape 報告 |
| `--arch-corpus` | 已註記 cog 的各生命週期清單 |
| `--counterfactual` | 針對 Shape 的非破壞性情境測試組 |
| `--adjunctions` | 架構伴隨函子偵測（4 組標準配對） |
| `--yoneda` | 依據 ATS-V 規格 §20.7 的 Yoneda 等價檢查器 |

#### 架構與引用區段（10 道閘門） {#framework-citation-band-10-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--framework-axioms` | 依類別彙整的每個 `@framework(name, "citation")` 標記 |
| `--framework-conflicts` | 已知不相容的架構配對 |
| `--framework-soundness` | 各公理之 K-FwAx 分類（`sound` / `trivial-placeholder`） |
| `--foundation-profiles` | 依 cog 整理的基礎設定檔清單 |
| `--accessibility` | 缺乏 `@accessibility(λ)` 的 enact / EpsilonOf |
| `--soundness-iou` | 依類別列出未解析的規則，區分明確承認、未驗證參考、不支援的操作與模型外的原生檢查。 |
| `--dependent-theorems <axiom>` | 用於評估下游影響的 apply-graph 走訪器 |
| `--apply-graph` | 相依性解析與未驗證定理清單；解析本身並不證明套用有效 |
| `--bridge-discharge` | 走訪證明主體中的 `apply kernel_*_strict(args)` 呼叫，並透過 `verum_kernel::dispatch_intrinsic` 重播字面引數呼叫 |
| `--bridge-admits` | bridge-marker 承認項目及其引用欠條（citation IOU） |

#### 衛生與一致性區段（7 道閘門） {#hygiene-coherence-band-7-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--hygiene` | 自我指涉表層形式分類（因式分解報告） |
| `--hygiene-strict` | 拒絕自由函式中的原始 `self`（CI 閘門） |
| `--coord` | 各定理的 `(Framework, ν, τ)` MSFS 座標（僅計算座標模式，略過相依性稽核） |
| `--coord-consistency` | 各定理的引用座標上確界（supremum）閘門 |
| `--coherent` | 各定理的 `@verify(coherent*)` α-cert ⟺ ε-cert 狀態 |
| `--epsilon` | 依 ε 原語分組的每個 `@enact(epsilon = …)` 標記 |
| `--proof-honesty` | 各定理的證明主體形狀分類 |

#### 跨格式與匯出區段（3 道閘門） {#cross-format-export-band-3-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--round-trip` | 各定理的 108.T 往返轉換狀態（Decidable / SemiDecidable / Undecidable） |
| `--cross-format` | 跨格式涵蓋矩陣（Lean / Coq / Dedukti / Metamath / Isabelle） |
| `--owl2-classify` | OWL 2 子類別閉包與循環／互斥違規檢查 |

#### 機械化與涵蓋率區段（6 道閘門） {#mechanisation-coverage-band-6-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--htt-roadmap` | Lurie HTT 機械化涵蓋狀態 |
| `--ar-roadmap` | Adámek-Rosický 機械化涵蓋狀態 |
| `--manifest-coverage` | 稽核每個 `verum.toml` 資訊清單欄位並回報其編譯器接線狀態（`load-bearing` / `partial` / `forward-looking`） |
| `--mls-coverage` | 稽核 `.vr` 原始碼中的多層級安全性（Multi-Level Security）涵蓋率（`@declassify` 邊界、受分級的函式與參數，以及匯流槽上下文取用端） |
| `--verify-ladder` | 各 cog 的驗證策略階梯列舉 |
| `--ladder-monotonicity` | 驗證階梯上的 ν 序數單調性檢查 |

#### 工具區段（2 道閘門） {#tooling-band-2-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--proof-term-library` | 標準證明項範例清單 |
| `--signatures` | 跨格式往返簽章稽核 |

#### 閘門修飾旗標 {#gate-modifier-flags}

這些旗標用來修改特定稽核模式的行為，而非作為獨立的稽核閘門：

| 旗標 | 修飾對象 | 效果 |
|------|----------|------|
| `--no-coord` | 裸呼叫 `verum audit` | 略過裸呼叫 `verum audit` 預設與相依性稽核一併執行的逐定理座標傳遞；當指定任何特定稽核閘門旗標時會忽略此旗標。 |
| `--docker` | `--cross-format-roundtrip` | 在容器映像檔中而非主機 `PATH` 二進位檔中執行外部證明工具（等效於 `VERUM_FOREIGN_TOOL_BACKEND=docker`）。 |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | 選取要呼叫的證明器後端（可重複指定；預設為 `all`）。 |
| `--strict` | `--external-prover-replay` | 在證明器不可用以及發生嚴重錯誤時使閘門失敗。 |

#### 預編譯標準程式庫與登錄區段（4 道閘門） {#precompiled-stdlib-registry-band-4-gates}

| 旗標 | 驗證項目 |
|------|----------|
| `--stdlib-layers` | 內嵌標準程式庫封存檔的執行期／證明／元層分類 |
| `--proof-archive` | 解碼內嵌封存檔的 `theorems` 表並重新檢查每張消解收據 |
| `--cross-format-roundtrip` | 各定理的 Coq / Lean 4 匯出與外部工具往返檢查 |
| `--attribute-registry` | 匯出編譯器辨識的所有屬性及其目標與元數（arity） |

#### 領域專用分派器區段 {#domain-specific-dispatcher-band}

專注型分派器會透過現有的權能路由器基礎架構路由特定述詞形狀（不新增 FFI 介面），並產生對應至驗證判定的結構化結果。這些分派器會自動執行，而非透過獨立的 `verum audit` CLI 旗標觸發（`verum audit` 上沒有 `--count-o-dispatch` 選項）：

| 分派器 | 路由項目 |
|--------|----------|
| `verum_smt::count_o_dispatch` | 精化邊界上下文中的 OWL 2 `count_o_unbounded` 述詞 → SMT 有限模型尋求（請參閱[驗證 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)）。 |

#### 彙總器（1 道閘門） {#aggregator-1-gate}

| 旗標 | 驗證項目 |
|------|----------|
| `--bundle` | 彙總已設定的稽核項目；摘要並不代表整個語料庫每條定理的憑證 |

`--format plain`（預設）輸出人類可讀的結果。`--format json` 輸出穩定的機器可剖析結構定義，適用於 CI 儀表板與 `audit-reports/*.json` 封存。每個子命令皆可單獨傳入（例如 `verum audit --framework-axioms`）；請檢視彙總報告以確認實際包含的閘門。

內建函式、反射與 apply-graph 證明閘門會將結構證據與證明狀態分開回報。當仍有未驗證的義務時，它們會回傳非零值。正面的診斷訊息或書目項目皆不構成原生證明項。請參閱[證明誠實度稽核](../verification/proof-honesty.md)。

### 驗證效能剖析與預算 — `verum verify` {#verification-profiling--budgets}

預設模式為 `--mode proof`。使用 `thorough` 或 `certified` 可選取對應策略。針對單一檔案，`compare`、`cubical` 與 `dependent` 亦會選取證明路徑。專案的 `runtime` 模式會執行檢查但不證明合約。檔案報告與結束碼請參閱[驗證工作流程](../verification/cli-workflow.md)。

| 旗標 | 用途 |
|------|------|
| `--profile` | 顯示分析、證明準備與驗證各自耗費的時間。 |
| `--profile-obligation` | 啟用 `--profile` 並列出最多十項最慢的檢查，包含失敗的嘗試。 |
| `--budget DURATION` | 設定專案時間預算（`120s`、`2m`、`1h` 或秒數）。搭配 `FILE` 使用時，CLI 會發出警告並忽略該預算。驗證專案時若只使用 `--mode runtime` 且未進行比較，CLI 會輸出純文字並忽略 `--budget` 和 `--export`。 |
| `--export PATH` | 啟用 `--profile` 並儲存 JSON 報告。針對單一檔案，請使用 `verum verify src/main.vr --export report.json`。專案報告以 `files[].status` 記錄各檔案的結果。證明策略通常記錄於 `mode`。若 `mode` 為 `compare`，則證明策略記錄於 `comparison_strategy`。 |
| `--distributed-cache URL` | S3 / Redis 共享證明快取（例如 `s3://bucket/verify-cache`）。 |
| `--verify-profile NAME` | 針對專案，選取 `verum.toml` 中 `[verify.profiles]` 下的設定檔。 |
| `--diff GIT_REF` | 來自 `--diff` 的變更檔案清單並不保證只會驗證那些檔案。若需要隔離驗證，請對命令指定具體路徑。 |
| `--dump-smt DIR` | 將每筆 SMT-LIB 查詢傾印至 `DIR/<function>-<idx>.smt2`。 |
| `--check-smt-formula FILE` | 將原始 `.smt2` 檔案分派給已設定的求解器；輸出 `sat/unsat/unknown`。會忽略 `FILE` 引數。 |
| `--solver-protocol` | 在 stderr 上記錄每次求解器的傳送／接收內容，前綴為 `[→]` / `[←]`。 |
| `--lsp-mode` | `--lsp-mode` 或 `VERUM_LSP_MODE` 會以每行一筆 JSON 的形式輸出診斷資訊。`--export` 和一般結束代碼仍然有效。 |
| `--interactive-tactic` | 開啟與 `--interactive` 相同的專案工作階段。請省略 `FILE`。 |
| `--smt-proof-preference FORMAT` | 驗證所選格式（預設為 `verum-native`，亦可為 `canonical` 或 `alethe`）。此旗標不會寫出憑證。 |
| `--closure-cache` | 在專案模式下，`--closure-cache` 會請求定理快取。`--closure-cache-root PATH` 會指定目錄並同樣請求快取。請以相同的[輸入](../tooling/incremental-cache.md)比較執行結果，並在將加速歸因於快取重用前先確認實際的快取命中情況。 |
| `--closure-cache-root PATH` | 指定專案定理快取的目錄，並隱含啟用 `--closure-cache`。 |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) 會獨立執行專案分派器。請讀取 `theorems[].verdict`。`open` 與 `timeout` 會使執行失敗。`dispatch_pending` 在 `thorough` 與 `certified` 模式下視為失敗，其餘模式則為建議訊息。僅有 `closed` 代表分派器已關閉該義務。若宣告的策略包含 `thorough` 或 `certified`，每個待處理的定理只計入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 為正時結束代碼為 `105`。`hard_failures = open + timeout + pending_strict`。 |
| `--ladder-format plain\|json` | `--ladder` 的輸出格式。JSON 格式適合供 CI / IDE 取用。 |

`[verify]` 中的資訊清單對應項目為：`total_budget`、`slow_threshold`、`distributed_cache`、`cache_dir`、`cache_max_size`、`cache_ttl`、`profile_slow_functions`、`profile_threshold`、`profiles.<name>.*`。CLI 旗標永遠覆寫資訊清單設定。

## 策略目錄 {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

呈現標準的 15 組合子目錄與 12 條代數定律。供 IDE 自動完成、文件產生器與 CI 形狀釘選（shape-pinning）使用。完整指南請見 **[工具鏈 → 策略目錄](/zh-tw/docs/tooling/tactic-catalogue)**。

## 證明起草 {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

針對已聚焦的證明狀態提供排序後的下一步策略建議，驅動 LSP / REPL 的懸停面板（hover panels）。完整指南請見 **[工具鏈 → 證明起草](/zh-tw/docs/tooling/proof-drafting)**。

## 證明修復 {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

其中 `<K>` 為以下之一：`refine-depth`、`positivity`、`universe`、`fwax-not-prop`、`adjunction`、`type-mismatch`、`unbound-name`、`apply-mismatch`、`tactic-open`。

針對具型別之證明／核心失敗的結構化修復建議引擎。完整指南請見 **[工具鏈 → 證明修復](/zh-tw/docs/tooling/proof-repair)**。

## 閉包雜湊增量快取 {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

逐定理閉包雜湊快取（`target/.verum_cache/closure-hashes/`）的檢視與控制介面。`verum verify --closure-cache` 旗標是正式環境的讀寫端；此子命令則用於臨時檢視與 CI 指令碼。完整指南請見 **[工具鏈 → 增量快取](/zh-tw/docs/tooling/incremental-cache)**。

## 外部系統定理匯入 {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

讀取 Coq / Lean 4 / Mizar / Isabelle 原始碼檔案，並輸出一個 Verum `.vr` 骨架，為每條匯入的定理產生一筆以 `proof by axiom;` 承認（admitted）的宣告，並透過 `@framework(<system>, "<source>:<line>")` 標註回原始來源。請注意，`verum export` 目前拒絕外部證明目標（`coq`、`lean`、`dedukti`、`agda`、`metamath`）；完整工作流程與 `axiom` 骨架注意事項請見 **[工具鏈 → 外部系統匯入](/zh-tw/docs/tooling/foreign-import)**。

## LLM 策略協定 {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF 風格的失效關閉（fail-closed）LLM 證明提議器。LLM 可為已聚焦的目標提議策略序列，但核心會在提交前重新檢查每個步驟——任何拒絕都會捨棄該提議。每次呼叫皆會記錄於只增不減的稽核軌跡中，並以模型 ID + 提示雜湊 + 補全雜湊作為鍵值，使證明能從日誌重現。完整指南請見 **[工具鏈 → LLM 策略協定](/zh-tw/docs/tooling/llm-tactic)**。

## 證明 REPL {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

證明 REPL 狀態機的非互動式批次驅動器。可從 shell 套用策略、使用 `undo` / `redo` 導覽、請求提示，並將證明樹輸出為 Graphviz DOT——全程在每個步驟提供核心等級的回饋。任何核心拒絕皆會以非零狀態結束（利於 CI 整合）。完整指南請見 **[工具鏈 → 證明 REPL](/zh-tw/docs/tooling/proof-repl)**。

## Cog 發行登錄檔 {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

這些命令維護一份本機 JSON 驗證資訊清單目錄。`publish` 與 `verify` 會依據信封（envelope）中儲存的雜湊字串重新計算鏈雜湊（chain hash）。它們不會對原始碼檔案或建置輸出計算雜湊、不會驗證簽證（attestations），也不會確立可重現性。

對於既有的名稱與版本，若記錄的鏈雜湊不同則會遭到拒絕；相同的鏈雜湊則視為無操作（no-op）而接受，即使提交的描述、標籤或簽證有所差異，已儲存的資訊清單仍維持不變。`consensus` 會跨檔案系統根目錄比對已記錄的鏈雜湊。

關於這些命令及其限制，請參閱[本機 cog 資訊清單登錄檔](/zh-tw/docs/tooling/cog-registry)。原始碼封存發布則使用獨立的 [cog 套件工作流程](/zh-tw/docs/tooling/cog-packages)。

## SMT 憑證重播 {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT 憑證檢視與配接器報告。僅限核心的配接器會檢查完整性與結構；它不會確立邏輯有效性，也不會將求解器從可信運算基底（TCB）中移除。不支援外部推論重播配接器。兩個重播命令皆會輸出其報告，並在缺乏證明權威時失敗，包含未指定 `--require-consensus` 的交叉檢查。結果意義與限制請參閱 [SMT 憑證檢視](/zh-tw/docs/tooling/cert-replay)。

## 持續基準測試 {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

跨九項標準指標（核心 LOC、編譯速度、記憶體峰值、跨格式匯出涵蓋率、策略程式庫涵蓋率、信任多樣化、LLM 策略接受率等）與 Coq / Lean4 / Isabelle / Agda 進行正面對決比較的介面。Markdown 輸出會標示出每項指標的領先儲存格。完整指南請見 **[工具鏈 → 持續基準測試](/zh-tw/docs/tooling/benchmarking)**。

## 自動論文文件 {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

走訪專案中的每條 `theorem`、`lemma`、`corollary` 與 `axiom` 宣告（當傳入 `--public` 時僅走訪 `public` 宣告），並直接從語料庫呈現 Markdown / LaTeX / HTML，消除重複來源的問題（`paper.tex` + Verum 語料庫）：語料庫本身即為論文草稿。完整指南請見 **[工具鏈 → 自動論文產生器](/zh-tw/docs/tooling/auto-paper)**。

## 效能剖析 — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

第一個命令會測量檢查目前 cog 的耗時。第二個命令會檢查單一檔案，並將印出的同一份報告儲存下來。最後一個命令則將靜態成本模型限制於指定函式。專案報告會以所屬模組限定函式名稱，使兩個同名的函式仍可區分。

請利用編譯器計時來調查緩慢的檢查；利用 CBGR（基於權能與世代的參考）模型來檢視參考並挑選要進行基準測試的對象。執行期執行與證明驗證各有其獨立的量測方式。

## 文件與診斷 {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # 例如 verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # 驗證後端
verum smt-stats [--json] [--reset]     # 上次工作階段路由遙測資料
```

`verum explain` 接受與診斷訊息完全相同的代碼——例如 `error<E400>: type mismatch` 中的 `E400`。開頭的 `E` 為可選，因此 `verum explain 400` 同樣有效。代碼依錯誤類型分區如下：

| 區段 | 意義 | 範例 |
|------|------|------|
| `E0xx` | 剖析（parse） | `E001` 未預期的語彙基元 |
| `E1xx` | 名稱解析 | `E100` 未定義的變數、`E102` 引數數量錯誤 |
| `E2xx` | 模組 | `E201` 循環匯入 |
| `E3xx` | 記憶體與生命週期 | `E305` 未初始化的值、`E310` 移動後使用 |
| `E4xx` | 型別 | `E400` 型別不符、`E404` 未知成員、未解析的型別或缺少協定實作 |
| `E5xx` | 驗證 | `E502` 精化述詞為假 |
| `E6xx` | 上下文 | `E600` 未提供上下文 |
| `E8xx` | FFI | `E800` 外部呼叫慣例 |
| `E9xx` | 內部錯誤 | `E900` 編譯器內部錯誤 |

執行 `verum explain E404` 可檢視如何修正記錄型別欄位，以及如何為空清單指定元素型別。對於拼寫錯誤的記錄型別欄位，診斷訊息會指向該標籤；編譯器會考量所選型別上的可見欄位，並在有多個名稱距離相等時省略修改建議。

使用 `--stdin-filepath` 從標準輸入執行草稿時，診斷訊息會顯示編譯器實際檢查的文字，磁碟上的檔案則保持不變。若某個位置在同一工作階段中可能指向數個不同的修訂版，編譯器會印出該位置而不附帶原始碼摘錄。

專案檢查失敗時會印出一份摘要。不同行上的兩個錯誤即使訊息相同，仍會保有各自的位置。

諸如 `source dependencies changed while loading` 的訊息會點出某個宣告，其先前的型別檢查相依於不同的模組登錄檔；請在訊息中尋找變更的查閱、模組別名或目錄。宣告衝突表示在同一個限定名稱下出現了兩筆定義。在 `--interp`（Tier 0）與 `--aot`（Tier 1）中，無論是人類可讀（`pretty`）或結構化（`--format json`）診斷輸出，衝突的可呼叫宣告都會回報兩者的實體 `file:line:column` 原始碼位置，且僅引用衝突的可呼叫名稱一次，不暴露內部函式識別碼。編譯器會拒絕重複使用任何一方不一致的結果。若在乾淨的專案中發生此情況，請在錯誤回報中附上匯入項目、目標平台、CLI 版本與確切的診斷訊息。

請保留所有前導零。`verum explain E0801` 解釋原生建置期間特化泛型程式碼時發生的失敗；請檢查第一則訊息以確認具體型別及任何所需的協定。若訊息回報無效的位元組碼範圍，請使用目前的編譯器重新建置受影響的程式庫。`E801` 代表 ABI 不符，而 `E613` 則標示未宣告的上下文需求。

若原生編譯在檢查執行期型別或釋放（drop）值時失敗，訊息可能會指出函式、VBC（Verum 位元組碼）指令與暫存器。指令索引在該函式內從零開始計算。例如，`IsType` 會在執行期測試值的識別（identity）；缺失識別表示編譯器無法判斷如何在目標平台上執行該測試。回報時請附上完整訊息與目標平台；若有提供原始碼位置，請使用該位置進行導覽。

對於具型別回呼（typed callback），`CallClosureTyped` 會標明呼叫位置與持有該回呼的暫存器。若編譯器為該呼叫選取了特定函式，訊息也可能會將其列為產生者（producer）。未解析的簽章表示編譯器無法為原生程式碼確立該回呼的完整型別。回報此錯誤時，請附上回呼宣告以及呼叫位置所使用的型別。

## 當機報告 {#crash-reports}

工具鏈會將 panic 與致命訊號擷取為結構化報告，存放於 `~/.verum/crashes/`。完整工作流程請見 **[工具鏈 → 當機診斷](/zh-tw/docs/tooling/diagnostics)**；命令本身如下：

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## 互動式工具 {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio`（別名 `verum playground`）預設為 `--host 127.0.0.1` 與 `--port 0`（臨時連接埠）。若要用於遠端節點、LAN/VPN 或 HTTPS 反向代理託管，請設定 `--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`），以及可選的預先共用 `--token`（`VERUM_STUDIO_TOKEN`，至少 24 個可列印之非空白字元）。系統一律要求 Bearer 權杖驗證；綁定至迴環位址（loopback）以外的位址時，請透過 HTTPS 反向代理、WireGuard/Tailscale 或 SSH 連接埠轉送終止 TLS。請參閱 **[Verum Studio — 本機與遠端節點託管](./studio.md#local-and-remote-node-hosting)**。

## 套件封裝 {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog 預編譯與可重現性（`verum cog`） {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` 會將本地 cog 的原始碼樹（來自 `--cog-dir` 或目前目錄的 `Verum.toml`）編譯為位於 `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` 的 `.vbca` 封存檔（除非以 `--out` 覆寫輸出路徑）。

`verum cog reproduce` 驗證參考 `.vbca` 封存檔是否與本地預編譯其原始碼的結果逐位元組完全相同。它以三種模式運作：本地原始碼樹（`--source-dir` + `--reference-vbca`）、本地原始碼 tarball（`--source-tar` + `--reference-vbca`），或遠端登錄檔規格（`<name>@<version> [--registry URL]`）。傳入 `--keep-workdir` 可在比較完成後保留暫存建置目錄。

## 工作區 {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## 架構型別系統（`verum arch`） {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

這些命令為編碼代理提供結構化的機器可讀介面，同時兼顧對人類友善的 CLI 輸出（雙受眾設計）：

| 子命令 | 呈現內容 |
|---|---|
| `query`   | 「此路徑下的程式碼被允許做什麼？」——推論出的權能介面（經列求解且具遞移性）、`@arch_module` 釘選，以及兩者之間的判定。`--json` 為只增不減的機器合約。 |
| `explain` | cog 的結構化架構型別資訊：`Shape` + 反模式違規項目 + 建議。 |
| `catalog` | 帶有穩定代碼 `ATS-V-AP-NNN` 的反模式目錄，共 46 個項目（`ATS-V-AP-001`..`ATS-V-AP-046`）。相當於將 `verum audit --arch-discharges` 篩選至目錄表。 |
| `check`   | 檢查單一 `.vr` 檔案的 ATS-V 不變量：剖析檔案、走訪每個模組宣告、讀取 `@arch_module(...)`、執行目錄檢查並回報違規項目。沒有此註記的模組會空洞通過（passes vacuously）。 |

若要取得核心推論規則清單，請使用 `verum audit --kernel-rules`。目錄本身請見 **[架構即型別 → 反模式概覽](/zh-tw/docs/architecture-types/anti-patterns)**。

## 立方／同倫型別論原語（`verum cubical`） {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

列出具型別的立方／HoTT 原語清單（Path / Refl / J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence 以及另外 7 項）、計算規則登錄檔，以及面公式（face-formula）驗證器。為 Verum 中與基礎無關（foundation-neutral）的立方型別論提供架構基礎。請參閱 **[工具鏈 → 立方型別](/zh-tw/docs/tooling/cubical)**。

## 知識庫匯入（`verum import`） {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

`verum export` 的反向操作。讀取外部知識庫格式並輸出帶有對應具型別屬性的 `.vr` 檔案。支援 OWL 2 函式風格語法（Functional-Style Syntax）；可與 `verum export --to owl2-fs` 進行往返轉換。

若要匯入 Coq / Lean4 / Mizar / Isabelle 定理，請參閱上方的 `verum foreign-import`。

## 程式萃取（`verum extract`） {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

走訪專案中標記有 `@extract` / `@extract_witness` / `@extract_contract` 的宣告，依該屬性之 `ExtractTarget` 分派至程式萃取管線，並在 `<output>/<decl>.{vr,ml,lean,v}` 輸出各目標檔案。預設輸出目錄為 `extracted/`。請參閱 **[驗證 → 程式萃取](/zh-tw/docs/verification/program-extraction)**。

## 證明項驗證 {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` 透過可攜式原生檢查器（`proof_checker`）重新驗證 `.vproof` JSON 憑證（`{ term, claimed_type, metadata }`）。當且僅當該項具有所宣稱之型別時以結束碼 0 退出。該檢查器實作了 17 條型別檢查與轉換規則（`T-Var`..`T-Conv`，加上 `T-Data`、`T-Construct`、`T-Induct` 與 `T-Let`，涵蓋具宇宙多型的 Π、Σ、Id、一階歸納型別與透明區域定義）。傳入 `--meta-mode`（等效於 `--meta-lift 1`）或 `--meta-lift N` 可在將每個 `Universe(n)` 提升為 `Universe(n + N)` 後重新檢查憑證。

`elaborate-proof` 會走訪 `<FILE>` 中的每條 `theorem`、`lemma` 與 `corollary`，並在 `<output-dir>`（預設：`<source-dir>/elaborated/`）為每個已詳述（elaborated）的宣告輸出一個 `<theorem-name>.vproof` 檔案。該輸出可供 `check-proof` 取用。若未指定 `--allow-empty`，當所有宣告皆被略過而產出零張憑證時，該命令將以非零結束碼結束。

## 指令碼模式快取（`verum cache`） {#script-mode-cache-verum-cache}

```bash
verum cache path                 # 顯示快取根目錄
verum cache list                 # 依雜湊列出項目
verum cache show <ENTRY>         # 項目詳細資訊
verum cache gc [--max-size BYTES]  # 依 LRU 逐出直到低於指定大小
verum cache clear                # 清除所有內容
```

指令碼模式 VBC 快取位於 `~/.verum/script-cache/`。其鍵值包含原始碼位元組、可執行檔的內容摘要、標準程式庫識別、編譯器版本與執行旗標。快取查閱亦會驗證已記錄的原始碼相依性。即使版本、檔案大小與時間戳記維持不變，只要編譯器位元組變更就會使項目失效；複製完全相同的可執行檔則會保留其識別。可執行檔在執行期間必須保持不變；若無法讀取其內容識別，指令碼執行會回報錯誤，而不會重複使用僅含版本的鍵值。

`gc` 會依最近最少存取（LRU）順序逐出項目直到低於預算大小；`clear` 則會移除全部內容。

## 健康檢查與診斷（`verum doctor`） {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

對 Verum 安裝進行健康檢查調查。驗證家目錄可寫入、檢查指令碼快取與內容儲存區、剖析目前工作目錄中的任何 `verum.lock`，並探測權限文法介面。`--json` 會輸出供指令碼使用的 NDJSON；`--strict` 會在出現警告或失敗時以非零狀態退出。

若要檢視 panic／致命訊號的當機報告，請參閱上方的 [`verum diagnose`](#crash-reports) 命令族。

## VBC 封存檔檢視（`verum vbc-version`） {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

針對單一 `.vbc` 模組，預設命令會讀取固定標頭並回報魔數（magic）、版本、區段偏移量、雜湊以及與目前工具鏈的相容性。使用 `--raw` 可輸出一行 `key=value` 欄位。標頭檢查不會驗證函式主體。

針對 `.vbca` 封存檔，請擇一選取查詢。每種查詢皆會依封存順序讀取模組，並支援已壓縮與未壓縮的成員。

- `--dump-fn` 會印出所有名稱包含該子字串之函式的位元組與已解碼指令。沒有位元組碼的宣告會標記為 `EMPTY BODY`。
- `--string` 會在每個模組中查詢數值字串 ID。ID 為模組區域性；從反組譯結果讀取方法 ID 時，請使用包含該函式之模組所對應的那一列。
- `--find-strings` 會在每個字串表（包含字面值與診斷訊息）中搜尋區分大小寫的子字串。JSON 報告包含 `is_stdlib`、`module_count`、`modules_scanned`、`string_count`、`match_count` 與 `matches` 陣列。每個符合項目包含 `module`、`id` 與 `text`。若搜尋成功但無符合項目，`matches` 會回傳空陣列。
  `archive_blake3` 欄位識別整個封存檔（包含任何壓縮）的精確位元組；請將其與編譯器烘焙收據（bake receipt）中的 `archive=` 進行比對。

字串查詢會驗證所有位元組碼。`--dump-fn` 會檢查成員雜湊並僅解碼符合的函式主體。檢查失敗會使命令以錯誤結束；使用任何已印出的資料列前，請先確認結束狀態。JSON 報告只會在掃描完成後才寫出。

## Git 掛鉤（`verum hooks`） {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

管理目前專案的 Git 掛鉤。`install` 子命令會將 `verum lint --since HEAD --severity error` + `verum fmt --check` 接線至 `.git/hooks/pre-commit`。每個產生的掛鉤皆帶有標頭標記，使 `uninstall` 只會處理我們寫入的檔案，而 `status` 會回報掛鉤是否已安裝以及是否屬於本工具鏈所寫入。

## Shell 自動完成（`verum completions`） {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

輸出指定 shell 的自動完成指令碼。將其放置於 shell 的自動完成路徑（例如 `~/.zsh/completions/_verum`），即可為所有 `verum` 子命令與旗標啟用 Tab 自動完成。

## 服務 {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` 透過標準輸入輸出（stdio）以搭配 `Content-Length` 訊框的 JSON-RPC 提供面向機器的代理協定（Agent Protocol）服務（`stdout` 僅輸出協定訊框）。

## 組態設定 {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # 檢查 verum.toml 拼寫錯誤

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # 別名

verum clean [--all]
verum version [--verbose]
```

`config show` 會解析 `verum.toml` + CLI 覆寫值並印出有效組態——這是「實際編譯內容」的唯一事實來源。資訊清單結構定義請見 **[參考資料 → verum.toml](/zh-tw/docs/reference/verum-toml)**。

`typed-ir` 會為單一原始碼檔案匯出版本化的具型別 AST。`owl2-fs` 會匯出專案本體論；其可選的來源出處（provenance）附屬檔案記錄歸屬資訊，而非定理認證。

外部證明格式 `lean`、`coq`、`dedukti`、`agda` 與 `metamath` 雖可辨識，但會在建立或取代檔案之前遭到拒絕：其匯出器無法保留確切的原始陳述式與證明。`export-proofs` 亦適用相同限制。關於獨立的原生認證路徑，請參閱 **[驗證 → 證明匯出](/zh-tw/docs/verification/proof-export)**。

## 全域與共用編譯旗標 {#global-and-shared-compilation-flags}

```
--verbose / -v          # 詳細輸出（全域）
--quiet / -q            # 抑制非必要輸出（全域）
--color auto|always|never
--tier interpret|aot|check  # 覆寫執行層級
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # 資訊清單／語言特性覆寫
-D <lint>               # 拒絕 lint（`verum build`）
-W <lint>               # 對 lint 發出警告（`verum build`）
-A <lint>               # 允許 lint（`verum build`）
-F <lint>               # 禁止 lint（`verum build`）
```

編譯與組態子命令（`build`、`run`、`test`、`bench`、`check`、`fmt`、`lint`、`doc`、`repl`、`lsp`、`dap`、`config show`、`config validate`）皆接受 `--tier`、`--cbgr` 與 `-Z`。`-D`、`-W`、`-A` 與 `-F` 則用於控制 `verum build` 上的 lint 等級。

## 環境變數 {#environment-variables}

```
VERUM_HOME=~/.verum               # 工具鏈根目錄
VERUM_LOG=debug                   # 日誌等級
VERUM_REGISTRY_TOKEN=...          # 套件發布用 Bearer 權杖
```

SMT 路由統計資訊需透過 `verum build --smt-stats` 或 `verum.toml` 中的
`[verify].enable_telemetry` / `[verify].persist_stats` 啟用（會將資料持久化至
`.verum/state/smt-stats.json`），而非透過環境變數設定。

`verum package publish` 會優先讀取 `VERUM_REGISTRY_TOKEN`，其次才讀取憑證檔案。驗證與發布需求請參閱 [Cog 套件](/zh-tw/docs/tooling/cog-packages#publishing)。

## 組態檔案 {#configuration-files}

- **`verum.toml`** — 專案資訊清單（請參閱 [verum.toml](/zh-tw/docs/reference/verum-toml)）。
- **`target/.verum-cache/core/`** — 預編譯標準程式庫 core 快取。
- **`target/.verum-check-cache/v1.bin`** — 增量型別檢查快取。
- **`target/aot-object-cache/`** — AOT 目的檔快取。
- **`target/.verum_cache/closure-hashes/`** — 閉包雜湊驗證快取。
- **`.verum/verify-cache`** — 持久化 SMT 驗證快取。

## 延伸閱讀 {#see-also}

- **[建置系統](/zh-tw/docs/tooling/build-system)** — 呼叫如何進入編譯管線。
- **[Cog 套件](/zh-tw/docs/tooling/cog-packages)** — `verum package` 流程。
- **[參考資料 → CLI 命令](/zh-tw/docs/reference/cli-commands)** — 含所有旗標的完整逐命令參考手冊。
