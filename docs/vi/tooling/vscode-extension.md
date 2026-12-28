---
sidebar_position: 7
title: Tiện ích mở rộng VS Code
description: "Verum cho VS Code — tô sáng cú pháp, LSP, gợi ý nội dòng, trình gỡ lỗi, bảng điều khiển hồ sơ hiệu năng."
locale: "vi"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/vi/docs/tooling/vscode-extension"
---

# Tiện ích mở rộng VS Code {#vs-code-extension}

Tiện ích mở rộng **Verum for VS Code** là tích hợp IDE chính cho Verum. Đây
là lớp bọc mỏng trên VS Code bao quanh `verum lsp` và `verum dap` — toàn bộ
phần việc nặng (phân tích cú pháp, kiểm tra kiểu, xác thực tinh chỉnh, phân
tích CBGR, kiểm chứng hậu thuẫn bởi SMT) đều diễn ra trong tệp nhị phân
`verum`. Tiện ích mở rộng cung cấp bề mặt trình soạn thảo: tô sáng cú pháp,
đoạn mã mẫu (snippet), lệnh, gợi ý nội dòng, hành động mã, bảng điều khiển hồ
sơ hiệu năng và tích hợp gỡ lỗi.

## Bắt đầu nhanh {#quick-start}

Tạo một tệp `.vr` duy nhất trong workspace VS Code của bạn để xác nhận tô sáng cú pháp, kiểu khi di chuột, gợi ý nội dòng và gỡ lỗi `verum run` / `verum dap` xuyên suốt từ đầu đến cuối:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## Cài đặt {#install}

### Từ Marketplace {#from-the-marketplace}

Cài đặt [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) từ Marketplace hoặc chạy lệnh sau trong terminal. Tiện ích mở rộng yêu cầu VS Code 1.150 trở lên.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Từ tệp `.vsix` {#from-a-vsix-file}

Trong khung nhìn Extensions, mở menu **…**, chọn **Install from VSIX…** và chọn tệp `verum-vscode-<version>.vsix` đã tải xuống.

Tiện ích mở rộng yêu cầu tệp nhị phân `verum` có trong `$PATH` (hoặc đặt
`verum.lsp.serverPath` trỏ tới đường dẫn tuyệt đối). Cài đặt chuỗi công cụ
theo hướng dẫn tại [Cài đặt](/vi/docs/getting-started/installation).

## Thành phần tích hợp {#what-ships-inside}

| Thành phần | Chức năng | Cơ chế vận hành |
|------------|-----------|------------------|
| **Ngữ pháp TextMate** | Tô sáng cú pháp ngoại tuyến đầy đủ ngữ pháp theo [đặc tả EBNF](../reference/grammar-ebnf.md) — từ khóa, vị từ tinh chỉnh, chuỗi thô nhiều dòng, hằng gắn thẻ, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Tô sáng ngữ nghĩa** | Phần bổ sung từ LSP lên trên TextMate: kiểu tinh chỉnh so với kiểu thường, các tầng tham chiếu CBGR (tham chiếu thế hệ dựa trên quyền năng), định danh chứng minh, bên cung cấp / tiêu thụ ngữ cảnh. | `verum lsp` → `textDocument/semanticTokens` |
| **Đoạn mã mẫu (Snippets)** | Khung mã dẫn hướng theo tiền tố cho `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, các dạng tinh chỉnh, hằng gắn thẻ, khối chứng minh. | `snippets/verum.json` |
| **Chẩn đoán** | Chẩn đoán trình biên dịch gắn phiên bản cho các bộ đệm đang mở; kết quả tinh chỉnh tường minh tại con trỏ có trạng thái chứng minh riêng. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Hành động mã** | Thăng hạng `&T` → `&checked T`, chèn nhánh dự phòng kiểm tra lúc chạy, làm yếu tinh chỉnh, chuyển đổi sang kiểu sigma. | `textDocument/codeAction` |
| **Gợi ý nội dòng** | Kiểu tinh chỉnh được suy diễn, tham số tổng quát được suy diễn, gợi ý tầng CBGR. | `textDocument/inlayHint` |
| **Bảng điều khiển hồ sơ** | Webview hiển thị các chỉ số kiểm chứng / CBGR / biên dịch và điều hướng điểm nóng. | yêu cầu tùy biến `verum/getProfile` |
| **Bộ điều hợp gỡ lỗi** | Khởi chạy / đi từng bước / điểm ngắt thông qua `verum dap` giao tiếp DAP qua stdio. | `verum dap --transport stdio` |
| **Trình cung cấp tác vụ** | `build` / `run` / `test` / `check` nối tới `verum` kèm trình khớp lỗi `$verum`. | VS Code task API |
| **Liên kết trong terminal** | `file.vr:42:10` ở bất kỳ terminal nào trở thành liên kết nhấp được. | VS Code terminal-link API |

## Kích hoạt {#activation}

Tiện ích mở rộng được kích hoạt khi xảy ra bất kỳ sự kiện nào sau đây:

- Mở một tệp `.vr` (`onLanguage:verum`).
- Bắt đầu hoặc phân giải một phiên gỡ lỗi có `type: verum` (`onDebugResolve:verum`).
- Chạy hoặc phân giải một tác vụ Verum (`onTaskType:verum`).

Khi kích hoạt, tiện ích mở rộng khởi chạy:

```
${verum.lsp.serverPath} lsp --transport stdio
```

và duy trì máy khách hoạt động suốt vòng đời của cửa sổ. Tệp `.vr` đầu tiên
bạn mở được phân tích như một mô-đun. Các chỉnh sửa sau đó tạo ra phân tích
gắn phiên bản; các kiểu được nhập và hợp đồng toàn dự án đòi hỏi một lượt kiểm
tra dự án.

## Khám phá kiến trúc {#explore-architecture}

Mở **Verum: Show Architecture** để kiểm tra các khai báo, yêu cầu ngữ cảnh
tường minh, lệnh nhập và chẩn đoán của tệp đang hoạt động. Cây hiển thị dùng
chung phản hồi `verum/documentSnapshot` như [Studio](./studio.md), không có
trình phân tích cú pháp thứ hai trong tiện ích mở rộng. Việc chọn một mục sẽ
điều hướng tới phạm vi mã nguồn tương ứng.

Một snapshot phải khớp với URI, phiên bản và hàm băm mã nguồn của bộ đệm đang
mở. Chỉnh sửa, đóng hoặc chuyển đổi tài liệu sẽ xóa các mục đã cũ; phản hồi
đến muộn không thể khôi phục chúng. Đây là góc nhìn mức mã nguồn của
Architecture as Type, không phải chứng minh hành vi lúc chạy hay phân tích
liên mô-đun hoàn chỉnh. Hãy cập nhật tệp nhị phân `verum` song song với tiện
ích mở rộng để cung cấp giao thức này.

Các hành động tinh chỉnh tại con trỏ là tường minh và yêu cầu mã nguồn đã lưu.
Kết quả và các chỉnh sửa đề xuất được đối chiếu với phiên bản sửa đổi tài liệu
trước khi hiển thị hoặc áp dụng. Bốn kết quả xác thực gồm **valid**,
**invalid**, **unknown** và **not applicable**; một danh sách chẩn đoán rỗng
không bao giờ được gắn nhãn là đã kiểm chứng. Xem
[kết quả kiểm chứng](./lsp.md#analysis-revisions-and-verification-outcomes) để
nắm ranh giới chính xác.

## Lệnh {#commands}

Mọi lệnh đều nằm trong danh mục **`Verum`** (Ctrl/Cmd-Shift-P):

| Lệnh | Phím tắt mặc định | Tác dụng |
|------|-------------------|----------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Chạy `verum run <file>` dưới dạng tác vụ VS Code (nối thêm `-- <args>` khi `verum.run.defaultArgs` không rỗng). |
| `Verum: Run Test` | — | Chạy `verum test --filter <fn>` khi con trỏ nằm trên một khai báo `fn`, hoặc `verum test` trên toàn dự án (`verum test` tự tìm kiểm thử dự án và không nhận đối số vị trí `<file>`). |
| `Verum: Show Architecture` | — | Đưa tiêu điểm vào khung nhìn explorer `Verum Architecture` được hậu thuẫn bởi `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Hiển thị báo cáo phân tích thoát (escape analysis) CBGR cho ký hiệu `&` tại con trỏ bằng cách điều phối `editor.action.showHover` (bong bóng hover kết xuất tầng, tính khả biến, phán quyết thoát và khả năng thăng hạng). Được phát ra bởi hành động mã LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Yêu cầu `verum/promoteToChecked` nâng cấp `&T` → `&checked T` kèm chú thích chứng minh. |
| `Verum: Show Quick Fixes` | — | Kích hoạt các hành động sửa lỗi nhanh trong trình soạn thảo (bao gồm nhánh dự phòng kiểm tra lúc chạy khi không thể thăng hạng qua phân tích thoát). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Yêu cầu `verum/inferRefinement` cho ký hiệu tại con trỏ. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Yêu cầu `verum/validateRefinement` để xác thực tường minh một lần đối với tinh chỉnh tại con trỏ. |
| `Verum: Profile Current File` | — | Yêu cầu `verum/getProfile` cho tệp đang mở và điền dữ liệu vào bảng điều khiển hồ sơ hiệu năng. |
| `Verum: Open Profile Dashboard` | — | Đưa tiêu điểm vào webview explorer `Verum Profile`. |
| `Verum: Show CBGR Performance Profile` | — | Hiển thị phân tích chi tiết CBGR từ hồ sơ của tệp đang mở. |
| `Verum: Show Verification Timing Availability` | — | Báo cáo liệu dữ liệu thời gian kiểm chứng theo từng hàm có khả dụng cho tệp đang mở hay không. |
| `Verum: Show Type Hierarchy` | — | Mở khung nhìn phân cấp kiểu LSP cho ký hiệu tại con trỏ. |
| `Verum: Find All References` | — | Mở khung nhìn danh sách tham chiếu LSP cho ký hiệu tại con trỏ. |
| `Verum: Show Implementations` | — | Mở khung nhìn các cài đặt (implementations) LSP cho ký hiệu tại con trỏ. |
| `Verum: Restart Language Server` | — | Dừng và khởi chạy lại `verum lsp`. |
| `Verum: Show Language Server Status` | — | Ghi trạng thái máy chủ hiện tại ra kênh đầu ra *Verum Language Server*. |
| `Verum: Format Document` | `Cmd+Shift+F` | Ủy quyền cho `editor.action.formatDocument` thông qua trình định dạng LSP. |

Kiểm chứng hợp đồng toàn hàm (`verum.verifyFunction`) không được máy chủ ngôn ngữ
phơi bày; hãy dùng `verum verify` từ CLI cho các nghĩa vụ chứng minh toàn hàm.

Các phương thức JSON-RPC `verum/*` được hỗ trợ làm nền cho việc kiểm tra ngôn
ngữ được dùng chung với Studio; máy chủ định tuyến chúng qua
`LspService.build(...).custom_method(...)`. Lớp SMT được cô lập phía sau một
luồng hệ điều hành `verum-smt-worker` chuyên biệt để các future của bộ xử lý
đạt chuẩn `Send` — xem
[LSP → Các phương thức JSON-RPC `verum/*` tùy biến — kiến trúc](/vi/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)
để biết đầy đủ đường dẫn gọi.

## Cấu hình {#configuration}

Tiện ích mở rộng đọc các thiết lập dưới `verum.*`. Các giá trị mặc định khớp
với khuyến nghị trong [CLI](/vi/docs/tooling/cli) và
[LSP](/vi/docs/tooling/lsp).

### LSP {#lsp}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.lsp.enable` | `true` | Công tắc tổng cho máy chủ ngôn ngữ Verum. |
| `verum.lsp.serverPath` | `"verum"` | Đường dẫn tới tệp thực thi CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (hạn chót < 100 ms) / `thorough` (< 1 s) / `complete` (dùng thời gian chờ đã cấu hình). |
| `verum.lsp.enableRefinementValidation` | `true` | Bật xác thực tinh chỉnh tường minh tại con trỏ; chẩn đoán trình biên dịch chuẩn vẫn độc lập. |
| `verum.lsp.showCounterexamples` | `true` | Đính kèm giá trị nhân chứng cụ thể vào lỗi tinh chỉnh. |
| `verum.lsp.showInlayHints` | `true` | Hiển thị nội dòng các kiểu được suy diễn và các gợi ý nội dòng LSP chuẩn. |
| `verum.lsp.diagnosticDelay` | `200` ms | Khoảng trễ chống dội (`0`–`2000` ms) trước khi làm mới khung nhìn Architecture sau khi chỉnh sửa. |
| `verum.lsp.smtTimeout` | `50` ms | Thời gian chờ kiểm chứng cho mỗi nghĩa vụ (`10`–`1000` ms) khi xác thực trực tiếp tại con trỏ, chuyển tiếp tới `verum lsp` (thời gian chờ lúc dựng là riêng; xem `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Lưu đệm kết quả tại con trỏ theo nội dung nguồn, vị trí, chế độ và cấu hình. |
| `verum.lsp.cacheTtlSeconds` | `300` | Thời gian sống (TTL) của mục đệm (`60`–`3600` s). Máy chủ hoán đổi nóng dung lượng/TTL khi nhận `workspace/didChangeConfiguration` — không cần khởi động lại. |
| `verum.lsp.cacheMaxEntries` | `1000` | Sức chứa bộ đệm (`100`–`10000`). Khi thu nhỏ, các mục cũ nhất sẽ bị loại bỏ. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Số bước dấu vết thực thi tối đa (`1`–`20`) đính kèm với một phản ví dụ. |
| `verum.lsp.showBreakingFixes` | `true` | Bao gồm các sửa lỗi nhanh có thể làm vỡ các nơi gọi hiện có. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` xuất lưu lượng LSP ra kênh output. |

:::note{title="Thiết lập tiện ích mở rộng so với tùy chọn khởi tạo máy chủ LSP"}
`verum lsp` chấp nhận các khóa bổ sung phía máy chủ trong `initializationOptions`
của LSP và `workspace/didChangeConfiguration` — bao gồm `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (chấp nhận `smtTimeout` làm bí danh),
`lint.{enabled, profile, binary}` và `fmt.{enabled, binary}` (xem
[LSP → Cấu hình](/vi/docs/tooling/lsp#configuration)). Lược đồ tiện ích mở rộng
VS Code hiện tại khai báo `verum.lsp.smtTimeout` ở trên và không khai báo các
thiết lập `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` hay `verum.fmt.*`; bên trong VS Code các tham số phía máy chủ đó
giữ nguyên giá trị mặc định của `verum lsp` (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.cbgr.enableProfiling` | `false` | Bật các ước tính CBGR chi tiết từ máy chủ ngôn ngữ (mục tiêu `< 15 ns` mỗi lượt kiểm tra). |
| `verum.cbgr.showOptimizationHints` | `false` | Gợi ý nội dòng tự nguyện trên mọi tham chiếu `&` đề xuất thăng hạng lên `&checked T`. Mặc định tắt; bong bóng hover đã hiển thị thông tin này theo yêu cầu. |

### Kiểm chứng {#verification}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.verification.showCostWarnings` | `true` | Cảnh báo khi một nghĩa vụ đơn lẻ vượt quá ngưỡng chậm. |
| `verum.verification.slowThresholdMs` | `5000` | Ngưỡng kiểm chứng chậm (`100`–`60000` ms). |

### Code lens, chạy lệnh, định dạng và gỡ lỗi {#code-lens-run-formatting-and-debug}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.codeLens.enable` | `true` | Bật/tắt toàn bộ code lens. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" phía trên `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" phía trên `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Số lượng tham chiếu phía trên các ký hiệu cấp cao nhất. |
| `verum.run.defaultArgs` | `[]` | Các đối số dòng lệnh mặc định được truyền sau `--` bởi `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Bật định dạng thông qua máy chủ ngôn ngữ Verum (dùng `editor.formatOnSave` để định dạng khi lưu tệp). |
| `verum.semanticHighlighting.enable` | `true` | Dùng token ngữ nghĩa của LSP chồng lên TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, hỗ trợ đầy đủ từng bước/điểm ngắt) hoặc `aot` (LLVM, rút gọn). |
| `verum.debug.dapServerPath` | `""` | Ghi đè đường dẫn máy chủ DAP; để trống sẽ quay về `verum.lsp.serverPath`. |

Mọi thay đổi thiết lập đều được chuyển tiếp trực tiếp qua
`workspace/didChangeConfiguration` — không cần khởi động lại cho bất kỳ thiết
lập nào.

## Mô hình tô sáng cú pháp {#syntax-highlighting-model}

Ngữ pháp được **dẫn hướng bởi văn phạm**: mọi từ khóa, dạng hằng và hình thái
thuộc tính trong [đặc tả EBNF](../reference/grammar-ebnf.md) đều có một mẫu
TextMate tương ứng. Các điểm chính:

- **Từ khóa**. Cả bốn tầng — từ khóa dành riêng (`let` / `fn` / `is`), từ khóa
  chính (`type` / `where` / `using`), luồng điều khiển, bất đồng bộ, chứng
  minh, và bổ từ quyền sở hữu (`ref` / `move`) — đều được khớp toàn diện.
  Các khai báo kiểu Rust như `struct` / `enum` / `trait` và macro `!`
  **không** phải cú pháp Verum và không được tô sáng như từ khóa Verum.
- **Chuỗi**. Chuỗi ba dấu ngoặc kép `"""..."""` (luôn là chuỗi thô, luôn nhiều
  dòng), chuỗi byte `b"..."`, chuỗi nội suy `f"..."` / `f"""..."""` (có phạm vi
  đặc tả định dạng `{expr:format}` bên trong), hằng ký tự `'x'`.
- **Hằng gắn thẻ**. `sql#"""..."""` và khoảng ~40 thẻ định dạng đi kèm (`json`,
  `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`, `d`, `dur`, `ip`,
  `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …) với các phạm vi nhúng chuyên biệt
  theo ngôn ngữ khi phù hợp, cộng với phép nội suy `${expr}`.
- **Vị từ tinh chỉnh**. Dạng `{ self > 0 && self <= 100 }` đứng sau một tham
  chiếu kiểu được phát hiện theo kinh nghiệm và gắn phạm vi
  `meta.refinement.verum`, trong đó `self` được tô sáng như một biến ngôn ngữ.
- **Thuộc tính**. `@derive(A, B)` tô sáng từng mục dẫn xuất; `@verify(formal)`
  kiểm tra hợp lệ đối chiếu với 13 chiến lược trong văn phạm; `@name(args)`
  nhận phạm vi tham số/giá trị tổng quát.
- **Không có `#[...]`**. Verum chỉ dùng `@`; không có thuộc tính dùng dấu
  thăng kiểu Rust.
- **Không có macro `name!`**. Verum không có cú pháp macro dấu chấm than —
  mọi cấu trúc thời điểm biên dịch đều dùng `@` (`@derive`, `@const`, `@cfg`,
  `@sql_query`, `@my_macro` do người dùng định nghĩa).

## Bảng tra cứu nhanh các đoạn mã mẫu {#snippets-cheatsheet}

Các tiền tố phổ biến nhất:

| Tiền tố | Mở rộng thành |
|---------|---------------|
| `fn` | Định nghĩa hàm |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Hàm có ranh giới lỗi định kiểu |
| `fn-using` | Hàm có mệnh đề `using [Context]` |
| `type` | Bí danh kiểu |
| `type-refined` | Kiểu tinh chỉnh (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Kiểu bản ghi / kiểu tổng |
| `type-newtype` | Lớp bọc mờ đục (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Các dạng `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Nhập mô-đun |
| `match-maybe` / `match-result` | Khớp mẫu trên `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Các khối xử lý lỗi |
| `defer` / `errdefer` | Dọn dẹp theo phạm vi |
| `async-fn` / `spawn` / `nursery` / `select` | Bất đồng bộ / đồng thời có cấu trúc |
| `ref-checked` / `ref-unsafe` | Ký hiệu tầng CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Cấu trúc chứng minh |
| `sql` / `regex` / `json` / `html` / `url` / `date` | Khung mã hằng gắn thẻ |
| `fstring` / `fstring-multi` / `raw-string` | Các dạng hằng chuỗi |

## Gỡ lỗi {#debugging}

Tiện ích mở rộng đi kèm loại cấu hình gỡ lỗi `verum` cho VS Code. Nhấn F5 bên
trong bất kỳ tệp `.vr` nào để khởi chạy cấu hình mặc định:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` chạy chương trình qua trình thông dịch VBC (mã byte
Verum) với đầy đủ hỗ trợ DAP (bước vào, bước qua, điểm ngắt, kiểm tra biến).
`tier: "aot"` liên kết mã gốc và cung cấp tập điểm ngắt rút gọn hơn. Bảng
chọn cấu hình ban đầu cung cấp ba mẫu khung: *Debug Current File*, *Debug with
Arguments*, *Debug (Stop on Entry)*.

## Tác vụ {#tasks}

Tiện ích mở rộng đăng ký loại tác vụ `verum`. Trong `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Trình khớp lỗi `$verum` khớp các tiêu đề chẩn đoán đặt trong ngoặc vuông có dạng
`(error|warning|info)[A-Z\d+]: …` theo sau bởi `--> file.vr:L:C`. Vì
CLI Verum hiện tại định dạng mã chẩn đoán trong ngoặc nhọn (ví dụ
`error<E400>: …`), cơ chế khớp đầu ra tác vụ chỉ bắt được các dòng đặt trong
ngoặc vuông; hãy dùng chẩn đoán LSP trực tiếp trong bảng Problems hoặc các
liên kết terminal nhấp được của tiện ích mở rộng (`file.vr:L:C`) để nhảy thẳng
tới các lỗi CLI.

## Khắc phục sự cố {#troubleshooting}

### Thanh trạng thái hiển thị `Verum: Error` {#status-bar-shows-verum-error}

Máy chủ LSP không khởi động được. Hãy kiểm tra kênh đầu ra *Verum Language
Server* để xem stderr thực tế. Các nguyên nhân khả dĩ nhất:

- Không có `verum` trên `$PATH` — hãy sửa `verum.lsp.serverPath`.
- Phiên bản `verum` quá cũ so với văn phạm trong tệp của bạn — hãy tải lại tệp
  nhị phân từ [GitHub Releases](https://github.com/verum-lang/verum/releases)
  và thay thế `/usr/local/bin/verum`.
- VPN công ty viết lại chứng chỉ — không liên quan; LSP dùng stdio.

### Xác thực tinh chỉnh tại con trỏ trả về `unknown` hoặc bỏ qua các tinh chỉnh phức tạp {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Khi xác thực trực tiếp tại con trỏ trả về `unknown` cho một tinh chỉnh phức tạp,
hãy nâng `verum.lsp.validationMode` từ `"quick"` (< 100 ms) lên `"thorough"` (< 1 s)
hoặc `"complete"`, và tăng `verum.lsp.smtTimeout` (mặc định `50` ms, tối đa
`1000` ms). Trong các máy khách LSP tùy biến cấu hình trực tiếp `verificationEngine`,
lưu ý rằng `"fast"` dùng ngân sách thu hẹp còn `"disabled"` tắt các truy vấn
worker (luôn trả về `unknown`). Để có ngân sách bộ giải đầy đủ, hãy chạy
`verum verify` từ CLI. Xem
[Kiểm chứng / Định tuyến SMT](/vi/docs/verification/smt-routing).

### Các nghĩa vụ `@verify(formal)` hết thời gian chờ khi đang gõ {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` mặc định là `quick` (ngân sách ≤ 100 ms). Đối với
những tệp đang được bạn tích cực chứng minh, hãy tăng lên `thorough` — chế độ
này chấp nhận trần 1 s và thử lại bằng một chiến thuật khác. Để có đầy đủ
ngân sách bộ giải, hãy kiểm chứng lúc dựng thông qua `verum check` thay vì
ngay khi đang gõ.

### Thông báo "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` yêu cầu trình biên dịch nâng cấp một
tham chiếu CBGR lên tầng chi phí bằng không. Nếu phân tích thoát (escape
analysis) không thể chứng minh rằng tham chiếu chỉ tồn tại cục bộ trên ngăn
xếp, việc thăng hạng sẽ bị từ chối. Thay vào đó, hãy dùng `Verum: Show Quick Fixes` để chèn nhánh dự phòng kiểm tra
lúc chạy khi tùy chọn đó được đề xuất cho tham chiếu ấy.

## Xem thêm {#see-also}

- **[LSP](/vi/docs/tooling/lsp)** — tập tính năng mức giao thức mà tiện ích
  mở rộng đưa lên bề mặt.
- **[CLI](/vi/docs/tooling/cli)** — các lệnh được gọi bởi hành động tác vụ /
  chạy / kiểm thử / gỡ lỗi.
- **[Cài đặt](/vi/docs/getting-started/installation)** — cài đặt tệp nhị phân
  `verum` mà tiện ích mở rộng điều khiển.
- **[Studio](/vi/docs/tooling/studio)** — không gian làm việc đồ họa sử dụng
  cùng dịch vụ ngôn ngữ dùng chung.
