---
sidebar_position: 7
title: Tiện ích mở rộng VS Code
description: "Verum cho VS Code — tô sáng cú pháp, LSP, gợi ý nội dòng, trình gỡ lỗi, bảng điều khiển hồ sơ hiệu năng."
locale: "vi"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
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
- Mở một workspace có chứa `verum.toml` hoặc bất kỳ tệp `.vr` nào.
- Bắt đầu một phiên gỡ lỗi có `type: verum`.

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
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` trong terminal của trình soạn thảo. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` tại vị trí con trỏ. |
| `Verum: Verify Function Contracts` | — | Kiểm chứng hợp đồng toàn hàm không được máy chủ ngôn ngữ phơi bày; hãy dùng quy trình chứng minh của trình biên dịch. |
| `Verum: Show Escape Analysis` | — | Hiển thị báo cáo phân tích thoát (escape analysis) CBGR cho ký hiệu `&` tại con trỏ. Chuyển tiếp lại tới `editor.action.showHover`; bong bóng hover đã chứa sẵn markdown có cấu trúc (tầng, tính khả biến, phán quyết thoát, khả năng thăng hạng). Được phát ra bởi hành động mã LSP "View escape analysis details". |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Yêu cầu máy chủ nâng cấp `&T` → `&checked T` kèm chú thích chứng minh. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Bọc trong nhánh dự phòng lúc chạy khi phân tích thoát (escape analysis) thất bại. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Yêu cầu máy chủ đề xuất kiểu tinh chỉnh cho ký hiệu tại con trỏ. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Xác thực SMT một lần đối với tinh chỉnh tại con trỏ. |
| `Verum: Profile Current File` | — | Chạy lập hồ sơ hiệu năng; kết quả đổ vào bảng điều khiển. |
| `Verum: Open Profile Dashboard` | — | Đưa tiêu điểm vào webview ở khung explorer. |
| `Verum: Restart Language Server` | — | Dừng và khởi chạy lại `verum lsp`. |
| `Verum: Show Language Server Status` | — | Trạng thái hiện tại + số lần sập. |
| `Verum: Format Document` | `Cmd+Shift+F` | Ủy quyền cho trình định dạng LSP. |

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
| `verum.lsp.enable` | `true` | Công tắc tổng. |
| `verum.lsp.serverPath` | `"verum"` | Đường dẫn tới tệp nhị phân `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (hạn chót 100 ms) / `thorough` (1 s) / `complete` (thời gian chờ đã cấu hình). |
| `verum.lsp.enableRefinementValidation` | `true` | Bật xác thực tinh chỉnh tường minh tại con trỏ; chẩn đoán trình biên dịch chuẩn vẫn độc lập. |
| `verum.lsp.showCounterexamples` | `true` | Đính kèm giá trị nhân chứng cụ thể vào lỗi tinh chỉnh. |
| `verum.lsp.showInlayHints` | `true` | Hiển thị nội dòng các kiểu được suy diễn và các tầng CBGR. |
| `verum.lsp.diagnosticDelay` | `200` ms | Khoảng trễ chống dội để làm mới khung nhìn kiến trúc sau khi chỉnh sửa. |
| `verum.lsp.verificationEngine` | `"auto"` | Chế độ kiểm chứng không phụ thuộc bộ giải (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Các bộ máy kiểm chứng bên dưới là chi tiết nội bộ của trình biên dịch. |
| `verum.lsp.verificationTimeout` | `50` ms | Thời gian chờ kiểm chứng cho mỗi nghĩa vụ khi xác thực trực tiếp tại con trỏ (thời gian chờ lúc dựng là riêng; xem `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Lưu đệm kết quả tại con trỏ theo nội dung nguồn, vị trí, chế độ và cấu hình. |
| `verum.lsp.cacheTtlSeconds` | `300` | Thời gian sống (TTL) của mục đệm. Máy chủ hoán đổi nóng dung lượng/TTL khi nhận `workspace/didChangeConfiguration` — không cần khởi động lại. |
| `verum.lsp.cacheMaxEntries` | `1000` | Sức chứa bộ đệm. Khi thu nhỏ, các mục cũ nhất sẽ bị loại bỏ. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Số bước dấu vết thực thi tối đa đính kèm với một phản ví dụ. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` xuất lưu lượng LSP ra kênh output. |

### CBGR {#cbgr}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.cbgr.enableProfiling` | `false` | Bật lập hồ sơ từng lần giải tham chiếu CBGR (mục tiêu `< 15 ns` mỗi lượt kiểm tra). |
| `verum.cbgr.showOptimizationHints` | `false` | Gợi ý nội dòng tự nguyện trên mọi tham chiếu `&` — các huy hiệu gọn (`0ns` cho tham chiếu thăng hạng được, `~1.5ns` cho CBGR tầng 0, không hiển thị trên `&checked` / `&unsafe`). Bỏ qua ở các vị trí kiểu (`fn f(p: &T)`). Mặc định tắt; bong bóng hover đã hiển thị thông tin này theo yêu cầu. |

### Kiểm chứng {#verification}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.verification.showCostWarnings` | `true` | Cảnh báo khi một nghĩa vụ đơn lẻ vượt quá ngưỡng chậm. |
| `verum.verification.slowThresholdMs` | `5000` | Ngưỡng kiểm chứng chậm. |

### Tích hợp lint và định dạng {#lint-and-formatting-integration}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.lint.enabled` | `true` | Chạy `verum lint` khi công bố chẩn đoán cho các bộ đệm đã lưu. |
| `verum.lint.profile` | `null` | Tham số tùy chọn `--profile NAME` chuyển tiếp tới `verum lint`. |
| `verum.lint.binary` | `null` | Đường dẫn tới tệp nhị phân `verum` dùng để lint (`null` phân giải từ `PATH`). |
| `verum.fmt.enabled` | `true` | Dùng `verum fmt` làm nguồn chân lý cho `textDocument/formatting` (`false` quay về trình định dạng tích hợp trong LSP). |
| `verum.fmt.binary` | `null` | Đường dẫn tới tệp nhị phân `verum` dùng để định dạng (`null` phân giải từ `PATH`). |

### Code lens / định dạng / gỡ lỗi {#code-lens-formatting-debug}

| Thiết lập | Mặc định | Ý nghĩa |
|-----------|----------|---------|
| `verum.codeLens.enable` | `true` | Bật/tắt toàn bộ code lens. |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" phía trên `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" phía trên `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Số lượng tham chiếu phía trên mỗi ký hiệu cấp cao nhất. |
| `verum.formatting.enable` | `true` | Định dạng khi lưu tệp. |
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
  minh — đều được khớp toàn diện. Các từ khóa kiểu Rust như `struct` / `enum` /
  `trait` / `impl` / `ref` / `move` / `drop` **không** phải cú pháp Verum và
  không được tô sáng.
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
| `sql` / `rx` / `json` / `html` / `url` / `date` | Khung mã hằng gắn thẻ |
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

Trình khớp lỗi `$verum` phân tích các đầu ra `error[V####]: …` /
`--> file.vr:L:C` và đưa chúng lên làm chẩn đoán trong bảng Problems.

## Khắc phục sự cố {#troubleshooting}

### Thanh trạng thái hiển thị `Verum: Error` {#status-bar-shows-verum-error}

Máy chủ LSP không khởi động được. Hãy kiểm tra kênh đầu ra *Verum Language
Server* để xem stderr thực tế. Các nguyên nhân khả dĩ nhất:

- Không có `verum` trên `$PATH` — hãy sửa `verum.lsp.serverPath`.
- Phiên bản `verum` quá cũ so với văn phạm trong tệp của bạn — hãy tải lại tệp
  nhị phân từ [GitHub Releases](https://github.com/verum-lang/verum/releases)
  và thay thế `/usr/local/bin/verum`.
- VPN công ty viết lại chứng chỉ — không liên quan; LSP dùng stdio.

### `verum.lsp.verificationEngine` đặt thành `fast` hoặc `disabled` sẽ bỏ qua các tinh chỉnh phức tạp {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Đây là hành vi đúng như thiết kế — `fast` dùng ngân sách kiểm chứng thu hẹp để
đảm bảo độ trễ tương tác, còn `disabled` tắt các truy vấn tinh chỉnh tại con
trỏ (trả về `unknown`). Hãy dùng `auto` hoặc `balanced` cho việc kiểm tra tinh
chỉnh hằng ngày, hoặc `thorough` khi đang tích cực chứng minh các nghĩa vụ
khó hơn. Xem [Kiểm chứng / Định tuyến SMT](/vi/docs/verification/smt-routing).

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
xếp, việc thăng hạng sẽ bị từ chối. Thay vào đó, hãy dùng
`Verum: Add Runtime Check (Result<T, E>)` để bọc thao tác giải tham chiếu
trong một kết quả có thể thất bại.

## Xem thêm {#see-also}

- **[LSP](/vi/docs/tooling/lsp)** — tập tính năng mức giao thức mà tiện ích
  mở rộng đưa lên bề mặt.
- **[CLI](/vi/docs/tooling/cli)** — các lệnh được gọi bởi hành động tác vụ /
  chạy / kiểm thử / gỡ lỗi.
- **[Cài đặt](/vi/docs/getting-started/installation)** — cài đặt tệp nhị phân
  `verum` mà tiện ích mở rộng điều khiển.
- **[Studio](/vi/docs/tooling/studio)** — không gian làm việc đồ họa sử dụng
  cùng dịch vụ ngôn ngữ dùng chung.
