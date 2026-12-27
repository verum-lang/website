---
sidebar_position: 3
title: Cog 套件
description: "Verum 文件：Cog 套件。"
locale: "zh-tw"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/zh-tw/docs/tooling/cog-packages"
---

# Cog 套件 {#cog-packages}

**cog** 是 Verum 的套件散布單位。套件 CLI 會將原始碼封存檔與中繼資料發佈至
已設定的 HTTP 登錄庫（registry）。已編譯的 `.vbca` 封存檔另有獨立的
[預編譯工作流程](/zh-tw/docs/reference/cli-commands#verum-cog-precompile)。

參考登錄庫實作了 Bearer 驗證、封存檔准入檢查以及不可變的釋出紀錄。
維運者可使用預設的檔案系統儲存區，或選用 PostgreSQL。
若要在本機檢查您的 cog，請執行 `verum package publish --dry-run`。

以較舊的標準程式庫封存檔建置的 macOS 直譯器，可能會繫結其 TCP 連接埠
並接受連線，卻未傳回 HTTP 回應。將套件上傳至自託管執行個體之前，
請先發送未經驗證的 `GET /api/v1/cogs/publish`。正常運作的發佈路由會傳回
`405 Method Not Allowed` 並附帶 `Allow: POST`。這可用來檢查 HTTP 路由。
若要檢查持續性儲存，請發佈至測試登錄庫，使用相同儲存區重新啟動它，
並依名稱與版本擷取該釋出版本。

若使用 PostgreSQL，請依序套用兩個登錄庫結構描述遷移（migrations），
授予其執行時期角色對 `public.verum_publications` 的 `SELECT` 與 `INSERT` 權限，
並設定 `VERUM_REGISTRY_STORAGE=postgres`。投影遷移會拒絕已填入資料的舊版資料表；
它不會憑空捏造缺失的釋出中繼資料。

該配接器會在單一 INSERT 中儲存完整紀錄及其名稱、版本與索引投影。
完全相同的重試必須與原始位元組及投影相符；在相同座標上提交不同內容
會傳回衝突錯誤。PostgreSQL 層級的檢查會演練並行寫入、回復（rollback）以及
非正常重新啟動後的復原。重建後的 Verum 配接器與完整的「HTTP 發佈至安裝」工作流程
仍需進行端對端驗證。請參閱
[登錄庫設定與測試命令](https://github.com/verum-lang/registry/blob/main/README.md)。

## 快速開始 {#quick-start}

使用 `core.base.semver.SemVer` 剖析並檢視符合 `Verum.toml` 所宣告版本字串的語意化套件版本：

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## 設定登錄庫 {#configure-a-registry}

在專案的 `Verum.toml` 中明確設定登錄庫基底 URL：

```toml
[registry]
index = "https://registry.example.com"
```

將範例 URL 替換為您的登錄庫位址。儘管欄位名稱為 `index`，它實際上是
基底 URL：套件操作會附加 `/api/v1` 及其端點路徑。請勿在 `index` 中包含 `/api/v1`。

`verum package publish`、`search` 與 `install` 都會使用此設定。
無效的專案資訊清單會直接產生錯誤，而不會默默切換至另一個登錄庫。
若未明確設定，有資訊清單支援與無專案的操作都會使用相同的預設基底位址
`https://vcogs.io`。使用自託管登錄庫時請設定 URL。選用預設位址並不保證服務可用。

[本機 cog 登錄庫](/zh-tw/docs/tooling/cog-registry) 是另一個獨立的
驗證資訊清單目錄，擁有自己的 `verum cog-registry` 命令。

## 發佈 {#publishing}

在 cog 專案目錄下執行以下命令：

```bash
verum package publish --dry-run
verum package publish
```

模擬執行（dry run）會驗證資訊清單與發佈相依性、建立原始碼封存檔、計算其 SHA-256 摘要，
並檢查發佈中繼資料與大小限制。它不會進行上傳，也不需要驗證權杖。
驗證完成後會移除暫存封存檔。

封存檔建立過程會檢查 tar 串流、gzip 串流以及最終輸出排清（flush）是否完整完成。
這些階段中的任何錯誤都會使命令在上傳前失敗，包括在模擬執行期間。

實際上傳會讀取 `VERUM_REGISTRY_TOKEN` 或憑證檔案
（`<config_dir>/verum/credentials`，尋找 `token = "..."` 這一行），
並傳送經過 Bearer 驗證的請求。請透過您的 Shell 或 CI 密鑰組態提供權杖。
CLI 本身沒有 `login` 子命令。

從含有未提交變更的 Git 工作樹發佈將會被拒絕，除非提供 `--allow-dirty`。
模擬執行則允許髒工作樹（dirty tree）。編譯、測試、Lint 檢查以及與先前釋出版本的
相容性屬於獨立的檢查；`publish` 命令不會執行它們。

用戶端只有在登錄庫傳回 JSON 收據，且其名稱、版本與封存檔總和檢查碼皆與請求相符時，
才會認定成功。發佈過程中會拒絕重新導向。相符的收據僅確認已收到該組位元組與座標；
它不證明原始碼的正確性，也不保證永續儲存。

### 准入檢查與不可變釋出版本 {#admission-and-immutable-releases}

參考發佈實作在寫入釋出版本前，會檢查封存檔摘要、完整的 gzip 與 tar 串流、
資源限制、安全的相對路徑，以及根目錄 `Verum.toml` 與提交的原始碼中繼資料是否一致。
封存檔路徑在進行 ASCII 大小寫摺疊（case folding）後必須保持互異。例如，
`Verum.toml` 與 `verum.toml` 不能同時出現在同一個封存檔中。一般檔案與目錄
不能佔用相同路徑，包括當子項目隱含其父目錄的情況。登錄庫也會拒絕連結、
不完整的串流以及不相符的中繼資料。

單一不可變紀錄會儲存確切的封存檔、完整中繼資料、已驗證的發佈者與權限機關，
以及伺服器時間戳記。成功收據會在檔案與目錄同步（sync）完成後回傳。
由同一發佈者與權限機關發起的完全相同重試，會保留原始紀錄與時間戳記，
即使在憑證輪替或伺服器重新啟動之後亦然。在同一名稱與版本下，若再次進行
中繼資料、封存檔位元組、發佈者或權限機關不同的有效發佈，則會產生衝突。
無法讀取或損毀的已儲存紀錄會產生錯誤；它們絕不會被視為不存在的釋出版本。

### 原始碼封存檔 {#source-archive}

打包命令會建立一個以 gzip 壓縮的 tar 封存檔，內容包含：

```text
Verum.toml
src/               # files from the source directory, when present
README.md          # first available README variant, when present
LICENSE            # first available LICENSE variant, when present
```

資訊清單項目永遠是 `Verum.toml`，包括使用舊版小寫檔名的專案。
`src/` 中或封存檔根目錄項目中的符號連結與非一般檔案將會被拒絕。
此命令不會產生已編譯的位元組碼、產生的 API 文件或證明憑證。

發佈中繼資料攜帶識別資訊、描述欄位、相依性、功能旗標（features），
以及確切封存檔位元組的 SHA-256 總和檢查碼。預設用戶端限制為
256 KiB 的序列化中繼資料與 64 MiB 的封存檔資料。

原始碼發佈不接受簽章、證明、設定檔、IPFS 或衍生產物聲明。
打包命令仍會自動探索現有的簽署金鑰；若金鑰產生了簽章，
發佈與其模擬執行都會因不支援的聲明錯誤而失敗。簽署發佈尚待進一步整合。

## 相依性 {#dependencies}

`[dependencies]` 中的項目可使用版本需求或詳細宣告：

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

發佈中繼資料會投影一般的 `[dependencies]` 資料表；開發與建置相依性資料表
則保留在封存的資訊清單中。它們的發佈驗證與消費端處理尚未完成整合。
發佈會保留 `features`、`optional` 與 `default-features`，包含明確的空清單與
`false` 值。資訊清單中也接受 `default_features`。詳細的已發佈相依性必須包含
明確且有效的版本需求；允許使用明確的 `"*"`，但缺少版本則會報錯。

請使用 [`parse_cargo`](/zh-tw/docs/stdlib/base#version-requirements)
檢查[發佈需求](/zh-tw/docs/reference/verum-toml#version-requirements)。
`parse` 的擴充文法可接受額外的運算式。單純剖析不會解析或安裝相依性。

開發期間可宣告本機與 Git 來源：

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

原始碼發佈格式無法表示 `path`、`git`、`branch`、`tag` 或 `rev`。
發佈命令會拒絕包含其中任何一項的相依性，即使它同時提供了版本亦然。
發佈前請明確將開發來源替換為登錄庫相依性；系統不會自動將路徑改寫為版本。

載入資訊清單期間，未知的詳細相依性欄位會產生錯誤。CLI 相依性結構描述
不接受 `ipfs`、`registry`、`package` 與 `workspace` 等欄位。

在發佈中繼資料中保留功能旗標宣告，並不代表消費端已具備完整的功能啟用能力。
選用相依性、預設功能以及遞移功能統一（transitive feature unification）
仍需進行端對端整合。專案結構描述請參閱
[資訊清單參考](/zh-tw/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)。

## 搜尋與安裝 {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

請搭配 `--version` 使用確切版本。雖然該引數會被剖析為版本需求，
但此命令會將所提供的文字直接傳遞給版本端點；它不會從範圍中選取相符的釋出版本。
省略該旗標時則會使用登錄庫的最新版本端點。

安裝程序會從已設定的登錄庫取得中繼資料與封存檔、檢查封存檔總和檢查碼，
並在資訊清單中繼資料包含簽章時驗證該簽章。接著它會更新專案相依性與鎖定檔案。
封存檔快取位於作業系統快取目錄下的 `verum/cogs`。

安裝單一請求的套件並不代表已獲得經解析且驗證的遞移相依性閉包。
變更相依性後請執行專案的建置與測試；單純下載成功不代表建置通過。

## 信任模型 {#trust-model}

總和檢查碼比對僅能確認與擷取到的中繼資料一致，並不能獨立驗證發佈者的身分。
當資訊清單中繼資料包含簽章時，簽章驗證與決定要信任哪些發佈者金鑰是兩件不同的事。
目前沒有任何套件選項可以要求受信任的發佈者或指定的驗證層級。

在下載封存檔之前，安裝程序會向已設定的登錄庫請求所選 cog 與版本的弱點報告。
未成功的 HTTP 回應、傳輸失敗、格式錯誤的報告，或指向不同 cog 或版本的報告
都會中止安裝。這些失敗發生在下載或快取封存檔之前，也在修改專案資訊清單或鎖定檔案之前。

包含公告的有效報告會產生警告並繼續安裝。僅當收到成功的回應，
且附帶有效、相符且為空的報告時，才會印出「No known vulnerabilities」。
這僅代表登錄庫回報的內容；並不保證該套件絕對安全。

報告驗證請參閱
[`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)，
安裝順序請參閱
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)。

## 相依性管理 {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` 接受 `--version`（省略時預設為 `"*"`），以及 `--dev` 或 `--build`
以選取 `[dev_dependencies]` 或 `[build_dependencies]`，而非 `[dependencies]`。
當指定 `--dev` 或 `--build` 時，`deps remove` 僅從所選資料表移除；若兩者皆未指定，
則從三個資料表中一併移除。`deps list` 會印出 `[dependencies]` 與 `[dev_dependencies]`
（不含 `[build_dependencies]`）。`deps update` 操作於 `[dependencies]`，
並可選擇性地接受單一套件名稱。這些命令不提供 `--require-verification` 旗標。

`deps update` 需要成功的版本索引回應。網路與 HTTP 失敗、格式錯誤的回應，
以及缺少相符的未撤銷（non-yanked）版本皆視為錯誤，而非表示相依性已是最新。
登錄庫讀取與解析會在命令寫入資訊清單或鎖定檔案之前完成；此階段的任何失敗
都會讓兩個檔案保持原封不動。

用戶端會請求 `GET /api/v1/cogs/{name}/index`，保留任何已設定的基底路徑前綴，
並將 cog 名稱編碼為單一路徑區段。它要求 HTTP `200`、相符的套件識別資訊、
有效的確切版本與 SHA-256 總和檢查碼，以及完整的 `feature` 與 `yank` 欄位。
重複的版本或 JSON 鍵、部分回應以及重新導向皆視為錯誤。完整回應上限為
1 MiB 與 1024 個版本；超過任一限制將會失敗，而不會傳回遭截斷的版本集合。

參考伺服器尚未提供 `deps update` 所需的版本索引端點。
發佈不可變釋出版本本身並不代表即可進行相依性更新。

## 工作區發佈 {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

請從工作區根目錄執行這些命令。它們會優先選取 `Verum.toml`，
僅當標準檔案不存在時才退回使用舊版 `verum.toml`。即使存在有效的舊版檔案，
無效的標準資訊清單仍會導致錯誤。`workspace add` 會在加入路徑前驗證成員；
`workspace remove` 接受成員路徑或套件名稱。兩者都會將成員變更持久化至所選的工作區資訊清單。

`workspace exec` 會在每個已宣告成員的目錄中依序執行所提供的命令。
缺少或無效的成員資訊清單、無法啟動的命令，或子行程傳回非零結束狀態，
都會使整體命令失敗。不過系統仍會嘗試執行其他成員，因此失敗的呼叫可能已在部分成員完成作業。

每次呼叫 `package publish` 都會套用其自身的資訊清單與相依性檢查。
它不會改寫成員相依性，也不提供不可分割（atomic）的多套件釋出。

## 實作參考 {#implementation-references}

執行檔分派位於
[`PackageCommands` 與 `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs)。
[套件處理常式](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
負責封存檔建立與安裝；
[發佈相依性投影](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs)、
[請求編碼](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)
以及[收據檢查](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
則定義了用戶端的准入邊界。

## 延伸閱讀 {#see-also}

- [建置系統](/zh-tw/docs/tooling/build-system)
- [資訊清單參考](/zh-tw/docs/reference/verum-toml)
- [Cog 程式庫 API](/zh-tw/docs/stdlib/cog)
- [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)
