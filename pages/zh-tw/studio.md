---
id: "page:/zh-tw/studio"
slug: "/zh-tw/studio"
title: "Verum Studio"
description: "基於瀏覽器的圖形化工作區，支援本機與遠端節點的 Verum 編輯、即時 LSP 診斷、互動式 VBC 除錯、Proof Infoview、CBGR 升級、檢查點，以及經審查的代理協作。"
locale: "zh-tw"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** 是直接內建於 Verum 平台（`verum_workbench`）的瀏覽器圖形化工作區，同時適用於本機工作站與遠端開發或建置節點。它將多分頁原始碼編輯、即時語言伺服器診斷、專案範圍搜尋與 lint 檢查、檢查點、互動式 VBC Tier 0 除錯、原生測試執行、Proof Infoview 與 CBGR 升級、綁定原始碼的證明重播、ATS-V 架構檢視，以及經審查的代理工作階段整合至單一且連貫的介面中——完整支援**深色**與**淺色**主題，且零 CDN 相依性。

<StudioGallery hydrate="load" locale="zh-tw" />

## 為何需要 Studio {#why-studio-exists}

Verum 涵蓋系統程式設計、漸進式驗證、架構型別與本機代理工作流程。判讀編譯器錯誤、執行指令碼、透過 `verum-source-replay` 重播定理憑證，以及審查代理提出的差異，全都仰賴精確的原始碼修訂版本。

Studio 會將編輯器緩衝區、編譯器分析結果、執行收據與證明證據綁定至同一份 SHA-256 原始碼摘要與專案修訂版本。只要編輯任一行程式碼，系統就會使過時的計畫失效，並明確標記舊版收據，避免過期的檢查結果偽裝成目前的證據。

## 核心功能 {#core-capabilities}

| 工作區介面 | 檢視與執行內容 | 參考連結 |
| --- | --- | --- |
| **檔案總管、搜尋與 Git** | 延遲載入的目錄樹，支援檔案 CRUD、路徑篩選（`Cmd/Ctrl+P`）、可停靠的工作區搜尋（`Cmd/Ctrl+Shift+F`，支援正規表示式／全字拼寫須相符／區分大小寫／路徑篩選）、Git 狀態標記（`M`、`A`、`D`、`R`、`??`）、差異檢視、暫存、取消暫存與提交 | [瀏覽專案](/zh-tw/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **共享 LSP 編輯器** | 由 `verum lsp` 驅動的多分頁編輯器，具備優先權快／慢佇列、語意醒目提示（`&checked`／`&unsafe`／`deprecated`／`async`）、程式碼摺疊、內嵌提示、簽章輔助、呼叫／型別階層、符號、參考、快速修復（`Cmd/Ctrl+.`）與不可分割的多檔案重新命名（`F2`） | [語言分析](/zh-tw/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **檢查點與即時推送** | 工作區檢查點（`.verum-studio/checkpoints/`），支援差異預覽、多分頁還原與套用前自動快照，並搭配經驗證的 SSE（`GET /events`）即時更新 | [檢查點與工作區搜尋](/zh-tw/docs/tooling/studio#checkpoints-and-workspace-search) |
| **專案 Lint 與原生測試** | 工作區範圍的 linter，支援片語搜尋、嚴重性篩選與單步可復原的編輯預覽，並內建原生測試執行器 | [審查專案 Lint](/zh-tw/docs/tooling/studio#review-project-lint) |
| **Proof Infoview 與 CBGR 熱度圖** | 互動式 Proof Infoview（`Alt+Shift+P`），具備不限求解器的策略建議、內嵌策略 REPL 與公理／相依性警告；另附 CBGR 參考熱度圖（`Alt+Shift+E`），支援一鍵安全升級（`&T → &checked T`，`Alt+Shift+C`） | [Proof Infoview 與 CBGR 熱度圖](/zh-tw/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **互動式 VBC 除錯器** | Tier 0 除錯器，支援裝訂線中斷點（`F9`）、逐步執行（`F5`／`F10`／`F11`／`Shift+F11`）、即時呼叫堆疊、含 CBGR 參考膠囊標記的變數與暫存器、運算式求值器、擷取的主控台與 CBGR 遙測 | [互動式 VBC 除錯器](/zh-tw/docs/tooling/studio#interactive-vbc-debugger) |
| **綁定原始碼的證明重播** | 對邏輯定理（`verum-source-pi-id/1`）與有限函式契約執行 `verum-source-replay`，並顯示義務範圍與檢查器套件 | [檢視證明證據](/zh-tw/docs/tooling/studio#inspect-proof-evidence) |
| **結構與 ATS-V** | 具備 `using` 上下文、`requires`／`ensures` 子句的 AST 宣告樹、`@arch_module` 核心解譯與預設值、同步驗證閘道，以及機器可讀的文件證據封包 | [專案結構](/zh-tw/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **執行與執行期診斷** | 透過 CLI 執行指令碼與模組，支援可設定的壁鐘時間預算、權限模式、`verum.runtime-report/2` 方法分派／CBGR／任務快照，以及持久化的 `.verum-studio/runs/` 收據 | [執行期診斷](/zh-tw/docs/tooling/studio#inspect-runtime-diagnostics) |
| **經審查的代理協作夥伴** | 連線 Codex 或 Antigravity（`agy acp`）提供者，具備獨立的作者／審查者角色、同步提案驗證、分派前的明確計畫檢視、信箱交接與經驗證的動作順序追蹤 | [與代理協作](/zh-tw/docs/tooling/studio#work-with-an-agent) |
| **本機與遠端節點代管** | 安全的 `127.0.0.1` 迴路預設位址搭配 SSH 通道、直接 LAN／Tailscale／WireGuard 繫結（`--host`、`--port`）、HTTPS 反向代理來源固定（`--public-origin`），以及強制常數時間 Bearer Token 驗證（`--token`） | [本機與遠端節點代管](/zh-tw/docs/tooling/studio#local-and-remote-node-hosting) |
| **鍵盤優先與雙主題** | 命令面板（`Cmd/Ctrl+Shift+P`）、可重新對應的快速鍵登錄表（`F1`）、字型大小與連字控制、系統／淺色／深色主題，以及不遺失草稿的即時英文／俄文介面切換 | [鍵盤命令](/zh-tw/docs/tooling/studio#keyboard-commands) |

## 快速開始 {#quick-start}

從 Verum 儲存庫建置獨立版 Studio 主機與原生原始碼證明工作程式：

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

在瀏覽器中開啟印出的 URL。預設情況下，Studio 會繫結至 `127.0.0.1`，並使用全新產生的 256 位元 CSPRNG 工作階段憑證，對每一筆 `/api` 與 `/events` 請求進行驗證。包含 Studio 的 CLI 建置版本亦提供 `verum studio [WORKSPACE]`（別名為 `verum playground`）。

`verum studio` 與獨立版 `verum-studio` 皆支援透過 `--host`（`VERUM_STUDIO_HOST`）、`--port`、`--public-origin`（`VERUM_STUDIO_PUBLIC_ORIGIN`）與 `--token`（`VERUM_STUDIO_TOKEN`，至少 24 個字元）在遠端開發、建置或 GPU 節點上代管：

```bash
# Behind an HTTPS reverse proxy on a remote node
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

如需 SSH 連接埠轉發、WireGuard／Tailscale 直接繫結與反向代理設定，請參閱[本機與遠端節點代管](/zh-tw/docs/tooling/studio#local-and-remote-node-hosting)。

:::note{title="安全性與執行邊界"}
Verum Studio 預設繫結至 `127.0.0.1` 並具備嚴格的 DNS 重新繫結防護，且要求對每一筆 `/api` 與 `/events` 請求進行常數時間 Bearer Token 驗證，以拒絕跨來源 CSRF 攻擊。於遠端節點代管時，請透過 HTTPS 反向代理、WireGuard、Tailscale 或 SSH 通道終止 TLS。送出執行的 Verum 程式會以主機作業系統帳號的權限運行；壁鐘時間與串流預算僅為資源上限，而非作業系統層級的沙箱。請僅開啟與執行您信任的程式碼。
:::

## 淺色與深色主題一致性 {#light-and-dark-theme-parity}

Verum Studio 中的每一個面板——檔案總管、CodeMirror 編輯器、診斷、證明證據、結構、差異審查、命令面板與設定——皆建立在支援**系統**、**淺色**與**深色**模式的單一語意 CSS Token 表之上。請使用上方即時擷取畫面圖庫中的 **雙主題對照** 按鈕並排檢視淺色與深色模式的一致性，或點擊任一擷取畫面以全螢幕檢視。

## 延伸閱讀 {#continue-reading}

- [Verum Studio 完整參考手冊](/zh-tw/docs/tooling/studio) — 快速鍵、證明重播契約、執行期診斷、代理角色與標準程式庫建置比較
- [原生證明重播（`verum-native/1`）](/zh-tw/docs/tooling/native-proof-replay) — 證明工作程式所使用的精確雙重替換與 NbE 核心規則
- [語言伺服器協定（`verum lsp`）](/zh-tw/docs/tooling/lsp) — 共享編譯器分析服務
- [CLI 與工具鏈](/zh-tw/docs/tooling/cli) — 命令列建置、檢查、驗證與分層一致性工作流程
