---
sidebar_position: 4
title: LSP
description: Giao thức Máy chủ Ngôn ngữ 3.17 — chẩn đoán, hoàn thành mã, hiển thị thông tin khi di chuột, phản ví dụ kiểu tinh chỉnh, gợi ý CBGR.
locale: "vi"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/vi/docs/tooling/lsp"
---

# Máy chủ Ngôn ngữ {#language-server}

`verum lsp` chạy một máy chủ **Language Server Protocol 3.17** qua
stdin/stdout theo mặc định, đồng thời hỗ trợ `--transport socket --port <PORT>`
(TCP trên `127.0.0.1`) và `--transport pipe` (Unix domain socket
`/tmp/verum-lsp.sock` hoặc Windows named pipe `\\.\pipe\verum-lsp`). Mọi trình soạn thảo
lớn đều có thể kết nối. Máy chủ chia sẻ hạ tầng lập chỉ mục với
[Studio](/vi/docs/tooling/studio) và REPL.

## Bắt đầu nhanh {#quick-start}

Mở tệp tự khép kín này trong bất kỳ trình soạn thảo nào hỗ trợ LSP để kiểm tra chữ ký tinh chỉnh khi di chuột, tầng mượn CBGR và chẩn đoán trực tiếp từ `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Xác minh thiết lập LSP trong 60 giây {#verify-lsp-in-60-seconds}

1. **Xác nhận tệp nhị phân máy chủ khởi động được:** chạy `verum lsp --help` và kiểm tra xem trình soạn thảo của bạn có trỏ tới đúng tệp thực thi `verum` trên `PATH` hay không (dùng `verum doctor` để kiểm tra tính khả dụng của siêu dữ liệu thư viện chuẩn).
2. **Kiểm tra chế độ truyền tải:** hầu hết trình soạn thảo khởi chạy `verum lsp` qua stdio; để gỡ lỗi từ xa hoặc kiểm tra thủ công, truyền `--transport socket --port 9257` hoặc `--transport pipe`.
3. **Kiểm tra phạm vi phân tích trực tiếp:** di chuột qua một ký hiệu trong prelude (`List`, `Maybe`) hoặc một lệnh nhập `mount core.*`. Nếu chẩn đoán báo thiếu siêu dữ liệu thư viện chuẩn trong một máy chủ độc lập, hãy xác minh tạo tác `.core_metadata` được nhúng trong tệp nhị phân phát hành vẫn còn nguyên vẹn.
4. **Khớp chế độ script so với mô-đun:** các tệp không có `#!` hoặc phần đầu `// /// script` sử dụng cú pháp mô-đun theo mặc định; mở các tệp kịch bản nháp cấp cao nhất với `languageId: "verum-script"` hoặc thêm phần đầu script.
5. **Xác nhận kiểm tra toàn dự án:** LSP kiểm tra các bộ đệm đang mở và khai báo phụ thuộc được tham chiếu để phản hồi với độ trễ thấp; hãy chạy `verum check` hoặc `verum verify` từ CLI để kiểm tra dựng toàn dự án và nghiệm thu hợp đồng.

## Tính năng {#features}

### Chẩn đoán {#diagnostics}

Các tài liệu đang mở được phân tích cú pháp và kiểm tra kiểu dựa trên một thế hệ nguồn
dự án được chụp lại. Dịch vụ chia sẻ bộ phân giải ứng viên mô-đun, khả năng hiển thị xuất khẩu,
phân giải nhập khẩu và chuẩn bị khai báo với trình biên dịch. Các kiểu, hàm,
bí danh và mục tái xuất của dự án vì thế cung cấp dữ liệu cho chẩn đoán, hoàn thành tên đã nhập,
hiển thị thông tin khi di chuột (hover) và điều hướng định nghĩa từ cùng một sổ đăng ký nguồn.

Các tệp nguồn bắt đầu bằng `#!` (chấp nhận UTF-8 BOM) hoặc một khối frontmatter nội tuyến
`// /// script` được phân tích như script. Các câu lệnh cấp cao nhất của chúng
sử dụng phạm vi script của trình biên dịch, và chẩn đoán giữ nguyên vị trí
nguồn ban đầu. Khi một khối frontmatter `// /// script` ... `// ///`
khai báo các phần phụ thuộc `path` cục bộ — theo dạng mảng bảng
(`dependencies = [{ name = "helper", path = "./helper" }]`) hoặc dạng bảng
(`[dependencies]` / `helper = { path = "./helper" }`) — máy chủ ngôn ngữ
tự động trích xuất và phân giải các mô-đun cục bộ đó cho chẩn đoán, hover,
hoàn thành mã và đi tới định nghĩa mà không cần tệp `verum.toml`. Các tệp
không có phần đầu script sử dụng cú pháp mô-đun theo mặc định. Máy khách có thể mở tường minh
một mục với `languageId: "verum-script"` để cho phép câu lệnh cấp cao nhất,
hoặc `"verum"` để giữ các khai báo nguồn. Chế độ này gắn với tài liệu đó,
tham gia vào bản sửa đổi dự án và được bảo toàn qua các lần chỉnh sửa gia tăng.
Nó không cấp phép cú pháp script trong các tệp được nhập. Để thay đổi chế độ,
hãy đóng và mở lại tài liệu với mã ngôn ngữ tương ứng. Studio
hiển thị chính sách dùng chung này trong các tùy chọn thực thi của nó.

Tệp kê khai `Verum.toml` hoặc `verum.toml` cung cấp tên cog và các phần phụ thuộc
đường dẫn cục bộ, đồng thời chọn `src/` làm gốc nguồn khi thư mục đó tồn tại.
Khi không có tệp kê khai, thư mục workspace vẫn là gốc nguồn. Các bộ đệm đang mở
ghi đè nội dung đĩa đã chụp. Thay đổi đối với nội dung phụ thuộc hiệu lực sẽ kích hoạt kiểm tra lại các bên tiêu thụ đang mở,
kể cả các bên tiêu thụ có phiên bản tài liệu chưa thay đổi. Việc mở hoặc đóng
một tệp nguồn đã lưu không thay đổi sẽ tái sử dụng kết quả phân tích của các tài liệu khác. Đóng một
phần phụ thuộc đã chỉnh sửa trong bố cục nguồn sẽ khôi phục nội dung trên đĩa của nó và vô hiệu hóa
các bên tiêu thụ khi nội dung đó khác biệt. Đóng một tệp chưa từng lưu sẽ loại bỏ các
khai báo của nó khỏi thế hệ nguồn. Việc tái sử dụng dựa trên dữ liệu mô-đun thực tế mà trình kiểm tra đã đọc,
bao gồm các lần tra cứu thất bại và bí danh. Các chỉnh sửa không liên quan có thể giữ lại một
lượt kiểm tra đã hoàn tất trong khi nâng biên nhận thế hệ dự án của nó. Các mục tái xuất,
thay đổi khai báo được quan sát và các lệnh nhập mới phân giải được sẽ vô hiệu hóa việc tái sử dụng đó;
việc quét danh mục một cách thận trọng phụ thuộc vào toàn bộ danh mục. Thông báo từ trình theo dõi tệp và các yêu cầu phân tích cũng
phát hiện các tệp nguồn và tệp kê khai đã thay đổi trên đĩa.

Các mục đang mở nằm bên trong dự án nhưng ở ngoài gốc nguồn được cấu hình cũng
tham gia vào phân tích. Quyền sở hữu mô-đun tương đối với dự án và từng byte
bộ đệm chính xác của chúng đi vào cùng thế hệ nguồn; dịch vụ không cần phải
lưu chúng trước hoặc tìm kiếm các thư mục bổ sung. Các mục này tham gia
trong khi đang mở. Nhập khẩu, kiểu và điều hướng sử dụng cùng sổ đăng ký như các
tệp nguồn dự án thông thường. Hai tệp nguồn cùng nhận sở hữu một mô-đun sẽ bị bác bỏ do
mơ hồ; không tệp nào ghi đè tệp kia. Chế độ script tường minh không
bỏ qua quy tắc này hay cho phép một mục thay thế một mô-đun thư viện đã cài đặt.
Quyền sở hữu mô-đun được bảo toàn khi không gian tên dự án được cấu hình. Các mô-đun
cục bộ và mô-đun phụ thuộc có cùng hậu tố vẫn giữ danh tính tách biệt; một
yêu cầu tương đối mơ hồ phải được chỉ định đầy đủ thay vì chọn một mục theo
thứ tự đăng ký.

Mỗi tập chẩn đoán được phát hành đều kèm phiên bản tài liệu của nó; các yêu cầu chụp nhanh
cũng trả về mã băm thế hệ dự án được tính từ các nguồn hiệu lực, cấu hình
dự án và danh tính thư viện. Phiên bản tài liệu và các lần mở lại
vẫn là những chốt bảo vệ phát hành tách biệt. Các thế hệ chẩn đoán cũ không thể thay thế
kết quả hiện tại. `verum/getProfile` báo cáo các lượt kiểm tra dự án đã hoàn tất trong
`compilationMetrics.projectChecks`, nhờ đó việc tái sử dụng tài liệu không đổi có thể quan sát được. Vị trí sử dụng cột UTF-16 theo chuẩn LSP, bao gồm cả ký tự ngoài BMP
và kết thúc dòng CRLF. Khi không có gốc workspace, việc phân tích chỉ giới hạn ở phạm vi mô-đun cục bộ.

CLI phát hành cung cấp siêu dữ liệu kiểu của thư viện chuẩn nhúng cho dịch vụ
này. Các lệnh nhập thư viện sử dụng phép chiếu xuất mô-đun và trình kiểm tra kiểu của
trình biên dịch, bao gồm quyền sở hữu khai báo, khả năng hiển thị công khai, hằng số và giá trị
tĩnh. Các bản chụp bao gồm `library_metadata.sha256`; danh tính tạo tác cũng
tham gia vào mã băm thế hệ dự án. Các ký hiệu thư viện không có văn bản nguồn
cung cấp thông tin kiểu mà không bịa đặt vị trí điều hướng.

Các máy chủ độc lập có thể cung cấp tạo tác `.core_metadata` phát hành tương ứng.
Khi không có tệp đó, `analysis_scope` báo cáo phân tích với các phần tử dựng sẵn (builtins). Các cog nhị phân
cài từ registry không được dịch vụ trình soạn thảo nạp. Việc gieo hạt giao thức bao phủ (blanket protocol) chỉ từ nguồn vẫn là trách nhiệm của trình biên dịch. Danh sách chẩn đoán rỗng chỉ bao phủ
thân các mô-đun đang mở và các khai báo phụ thuộc khả dụng,
không bao phủ toàn bộ thân mọi phần phụ thuộc hay hợp đồng toàn dự án. Hãy dùng trình
kiểm tra dự án của CLI để nghiệm thu bản dựng. Trình kiểm tra lint trên đĩa tùy chọn chỉ chạy khi mã nguồn
đã lưu khớp với bộ đệm; xác thực kiểu tinh chỉnh tại con trỏ là một yêu cầu riêng biệt.

Các khoảng chẩn đoán thuộc về tệp và bản sửa đổi nguồn đã sinh ra chúng.
Các lỗi được phát hiện khi nhập một phần phụ thuộc được phát hành cho phần phụ thuộc đó,
kể cả các tệp đang đóng; phản hồi kéo chẩn đoán (diagnostic pull) đính kèm chúng dưới dạng báo cáo tài liệu
liên quan. Bản chụp tài liệu trình bày chúng trong `dependency_diagnostics`, kèm
URI nguồn và SHA-256, tách biệt với chẩn đoán cho bộ đệm hiện tại.
Cột Unicode sử dụng tọa độ UTF-16 của LSP.

Các yêu cầu `verum/documentSnapshot` và `verum/projectSnapshot` cung cấp chính
các khai báo, liên kết đã phân giải, mã băm nguồn, bản sửa đổi dự án và sự cố thu thập này
cho Studio, khung nhìn Architecture của VS Code và các công cụ agent được duyệt. Việc thu thập nguồn
bị giới hạn tối đa 4.096 tệp, 512 KiB mỗi tệp và tổng cộng 64 MiB; vượt quá một
giới hạn sẽ báo cáo phân tích không khả dụng thay vì giữ lại một thế hệ cũ hơn.
Các thư mục thư viện nguồn tường minh có thể được cung cấp qua bản đồ
`initializationOptions.libraryRoots` lúc khởi động ánh xạ từ tên cog tới gốc nguồn tuyệt đối.
Lựa chọn tính năng dựng tùy chỉnh, lệnh `mount` tương đối theo tệp và nạp kho lưu trữ nhị phân
vẫn là trách nhiệm dựng của trình biên dịch.

### Cây cú pháp IDE không mất dữ liệu {#lossless-ide-syntax-tree}

Các tài liệu đang mở được phân tích cú pháp qua pipeline cây cú pháp gia tăng không mất dữ liệu
(`LosslessParser` / `EventBasedParser` với `AstSink`), bảo toàn nguyên văn
văn bản nguồn khứ hồi song song với AST ngữ nghĩa dùng cho chẩn đoán,
điều hướng và tái cấu trúc.

Các khai báo giao thức trên mọi cách viết bề mặt — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol`, và
`unsafe type ... is protocol` — ủy thác trực tiếp cho văn phạm chuẩn của
trình biên dịch thay vì một trình phân tích cú pháp rút gọn riêng biệt. Cả cây cú pháp cụ thể
không mất dữ liệu lẫn vật mang giao thức `TypeDecl` chuẩn được hạ tầng đều giữ nguyên
danh tính `FileId` chính xác, khoảng byte chuẩn xác, các thuộc tính ngoài liền kề phía trước
(như `@cfg` và `@deprecated`), bổ từ hiển thị (bao gồm `public(in ...)` bị giới hạn), tham số tổng quát, giới hạn `extends`, mệnh đề `where` và
`where meta`, các kiểu và hằng số liên kết, cùng chữ ký phương thức ngữ cảnh. Khi cơ chế phục hồi cú pháp chạy bên trong một khai báo giao thức sai định dạng,
mọi chẩn đoán phục hồi của trình phân tích cú pháp được phát ra tại đúng khoảng token gây lỗi.

### Điều hướng mã nguồn {#code-navigation}

- **Đi tới định nghĩa / khai báo / định nghĩa kiểu / triển khai.**
- **Tìm tham chiếu** — bao gồm cả điều phối phương thức giao thức.
  Đối với một hàm được `mount`, máy chủ theo dõi khai báo xuyên suốt các tệp
  đang mở, bao gồm cả lời gọi thông qua bí danh nhập. Một liên kết cục bộ có
  cùng tên thuộc về một khai báo khác.
- **Ký hiệu tài liệu** — cây thu gọn được của các mục cấp cao nhất.
- **Ký hiệu workspace** — tìm kiếm mờ xuyên suốt các cog.
- **Làm nổi bật tài liệu & liên kết** — tô sáng cùng ký hiệu và các liên kết
  `mount` có thể nhấp.
- **Phạm vi chọn & gập mã** — mở rộng/thu hẹp vùng chọn theo cú pháp và
  gập khối mã.
- **Hệ phân cấp lời gọi** — ai gọi hàm này, hàm này gọi những ai.
- **Hệ phân cấp kiểu** — ai triển khai giao thức này, ai mở rộng cái kia.
- **Code lens & giá trị gỡ lỗi nội tuyến** — các điểm vào chạy được và kiểm tra giá trị
  trình gỡ lỗi.

### Chỉnh sửa {#editing}

- **Hoàn thành mã** — nhận biết ngữ cảnh, các phương thức giao thức sau dấu `.`,
  hoàn thành mẫu trong `match`, các mục mô-đun sau `mount`.
  Các đối số thuộc tính có tập giá trị cho phép hữu hạn phát sinh đoạn mã chọn
  của LSP: gõ `@inline(` gợi ý trực tiếp `always | never | hint
  | release`; `@repr(` gợi ý `C | packed | transparent |
  cache_optimal`; `@optimize(` gợi ý `none | size | speed |
  balanced`; `@device(` gợi ý `cpu | gpu`.
- **Trợ giúp chữ ký** — gợi ý đối số trực tiếp khi bạn gõ lời gọi.
- **Di chuột (Hover)** — đầy đủ kiểu, các tinh chỉnh, hợp đồng, thuộc tính, chú thích tài liệu,
  và các thuộc tính **hiệu lực** đã tính toán (ví dụ: "được thăng hạng lên
  `&checked`").
- **Gợi ý nội tuyến (Inlay hints)**:
  - Kiểu được suy luận trên các liên kết `let`.
  - Tầng CBGR (`&T` → `&checked T` sau khi thăng hạng).
  - Các bit quyền năng (`Database with [Read]`).
  - Mệnh đề ngữ cảnh `using [...]` (khi ngầm định).
  - Vị từ tinh chỉnh (khi được suy luận).
- **Đổi tên** — nhận biết ký hiệu, tôn trọng phạm vi hiển thị.
  Đối với các hàm được `mount`, hãy mở các tệp đang nhập trước khi đổi tên
  khai báo. Nếu đồ thị dự án xác định có một bên nhập đang đóng,
  máy chủ từ chối đổi tên để tránh chỉnh sửa thiếu sót. Nó cũng từ chối
  các chỉnh sửa mơ hồ và các thay đổi có thể ghi đè một bí danh nhập cục bộ.
- **Hành động mã (Code actions)**:
  - Tự động nhập.
  - Suy dẫn các phương thức giao thức còn thiếu.
  - Thêm chú thích `@verify(...)`.
  - Tách / gộp các nhánh `match`.
  - Thăng hạng lên `&checked` ở những nơi chứng minh thành công.
  - Chuyển đổi `if let` sang `match`.
  - Khai triển macro nội tuyến.
  - "Trích xuất hàm" kèm tự động lan truyền `using [...]`.

### Định dạng {#formatting}

- **Định dạng toàn tệp, vùng chọn, và khi đang gõ** (kích hoạt khi gõ `}`, `;`, `\n`, và
  `>` cho pipeline `|>`) thông qua `verum fmt` (với cơ chế dự phòng trong LSP khi
  `fmt.enabled` là `false`).
- Cấu hình được qua `[fmt]` (hoặc `[format]`) trong `verum.toml` hoặc `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Tái cấu trúc (Refactoring) {#refactoring}

- **Trích xuất hàm / biến.**
- **Nội tuyến hóa hàm / biến.**
- **Chuyển đổi dạng tinh chỉnh** — nội tuyến ↔ mức kiểu ↔
  mệnh đề `requires` trần.
- **Nâng / hạ (Lift / sink)** — di chuyển một liên kết lên hoặc xuống trong cấu trúc khối.
- **Khử đường cú pháp (Desugar)** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Token ngữ nghĩa {#semantic-tokens}

Tô sáng cú pháp chi tiết dựa trên phân tích tĩnh:

- Phân biệt các biến **không dùng** / bị đột biến / đã bị di chuyển.
- Tô màu khác biệt cho **các tham chiếu mang quyền năng**.
- Chỉ báo các nhánh mã **đã kiểm chứng** so với chưa kiểm chứng.
- Sắc thái khác nhau cho hàm **thuần túy** so với hàm sử dụng ngữ cảnh hoặc có tác dụng phụ.

## Cấu hình {#configuration}

Máy chủ tuân thủ mọi tham số cấu hình mà máy khách gửi qua
`initializationOptions` (lúc khởi động) **và** qua
`workspace/didChangeConfiguration` (trực tiếp, không cần khởi động lại). Các
đối tượng lồng nhau
`{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
được đẩy qua `workspace/didChangeConfiguration` được làm phẳng vào cùng các
khóa `LspConfig` trình bày bên dưới.

### Các khóa `initializationOptions` {#initializationoptions-keys}

| Khóa | Kiểu | Mặc định | Mục đích |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | Công tắc tổng cho chẩn đoán kiểu tinh chỉnh. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Thời hạn mỗi lần gọi: 100 ms, 1 s, hoặc `verificationTimeout` đã cấu hình. |
| `showCounterexamples` | bool | `true` | Bao gồm phản ví dụ cụ thể trong chẩn đoán. |
| `maxCounterexampleTraces` | int | `5` | Giới hạn số bước vết thực thi trong một phản ví dụ. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Chiến lược kiểm chứng độc lập với bộ giải cho xác thực kiểu tinh chỉnh tại con trỏ (`"disabled"` tắt các truy vấn worker và trả về `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Thời gian chờ kiểm chứng cho mỗi truy vấn khi xác thực trực tiếp tại con trỏ (cũng chấp nhận bí danh `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Lưu đệm các truy vấn kiểm chứng để các kiểu tinh chỉnh không đổi không chạy lại. |
| `cacheTtlSeconds` | int | `300` | Thời gian sống (TTL) của mục trong bộ nhớ đệm. |
| `cacheMaxEntries` | int | `1000` | Dung lượng bộ nhớ đệm. Khi thu nhỏ kích thước, các mục cũ nhất bị đẩy ra. |
| `cbgrEnableProfiling` | bool | `false` | Bật đo đạc hồ sơ hiệu năng thời gian chạy CBGR. |
| `cbgrShowOptimizationHints` | bool | `false` | Gợi ý nội tuyến CBGR tùy chọn bật (nhãn `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Phát hành chẩn đoán khi một hàm kiểm chứng chậm. |
| `verificationSlowThresholdMs` | int | `5000` | Ngưỡng mà vượt qua đó một hàm được tính là "chậm". |
| `lint.enabled` | bool | `true` | Chạy `verum lint` trên các tài liệu đã lưu trong quá trình phát hành chẩn đoán (bí danh phẳng: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Tùy chọn `--profile NAME` được chuyển tiếp tới `verum lint` (bí danh phẳng: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Đường dẫn tường minh tới tệp nhị phân `verum` để chạy lint (`null` dùng `PATH`; bí danh phẳng: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Định tuyến `textDocument/formatting` qua `verum fmt` (`false` quay về trình định dạng trong LSP; bí danh phẳng: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Đường dẫn tường minh tới tệp nhị phân `verum` để định dạng (`null` dùng `PATH`; bí danh phẳng: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Bản đồ khởi động tùy chọn từ tên cog tới thư mục gốc nguồn tuyệt đối cho các thư viện nguồn. |

Máy chủ áp dụng các khóa này một lần vào thời điểm `initialize` và áp dụng lại
mỗi khi thấy `workspace/didChangeConfiguration`. Bộ nhớ đệm
được `resize` tại chỗ — các mục ấm vẫn được giữ lại khi dung lượng mới
cho phép. Lưu ý rằng `verum_lsp` đọc cấu hình từ LSP
`initializationOptions` và `workspace/didChangeConfiguration`, chứ không đọc từ mục
`[lsp]` trong `verum.toml`.

### Ghi đè phía trình soạn thảo (VS Code) {#editor-side-overrides-vs-code}

Tiện ích mở rộng VS Code đóng góp các thiết lập `verum.*` này trong `settings.json`
và chuyển tiếp các khóa hướng tới máy chủ khi khởi động cũng như khi cấu hình
thay đổi trực tiếp:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Lược đồ VS Code so với đầy đủ tùy chọn khởi tạo LSP"}
`verum.lsp.smtTimeout` được chuyển tiếp dưới dạng `smtTimeout` (mà `verum lsp`
chấp nhận song song với `verificationTimeout`). Các khóa phía máy chủ bổ sung
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*`, và
`libraryRoots` được `verum lsp` tiếp nhận trực tiếp qua LSP
`initializationOptions` (ví dụ trong Neovim hoặc các máy khách LSP tùy chỉnh)
thay vì được khai báo làm thiết lập trong tệp kê khai của tiện ích mở rộng VS Code.
:::

### Các phương thức JSON-RPC `verum/*` tùy chỉnh — kiến trúc {#custom-verum-json-rpc-methods-architecture}

Các phương thức `verum/*` được hỗ trợ được liệt kê tại [Các phần mở rộng LSP tùy chỉnh](#custom-lsp-extensions). Đường dẫn gọi của chúng là:

1. Máy khách gửi `verum/validateRefinement` (hoặc tương tự) qua
   phương thức truyền tải stdio / TCP / pipe.
2. Bộ định tuyến LSP điều phối tới phương thức bất đồng bộ `handle_*` tương ứng,
   được đăng ký thông qua chuỗi phương thức tùy chỉnh chuẩn.
3. Các trình xử lý kiểu tinh chỉnh chụp tài liệu đang mở và phân tích chính xác mã nguồn đó.
   Quá trình xác thực gửi tác vụ SMT tới một luồng `verum-smt-worker` chuyên biệt. Phản hồi
   bị từ chối nếu tài liệu đã bị thay đổi, đóng hoặc mở lại trong lúc phân tích.
4. Luồng worker độc quyền sở hữu ngữ cảnh bộ điều hợp bộ giải; nó trả về
   `SmtCheckResult` thông qua một `tokio.sync.oneshot`. Chỉ các kiểu `Send`
   mới đi qua ranh giới `await`.
5. `getEscapeAnalysis` và `getProfile` không chạm tới tầng SMT — chúng chạy
   trực tiếp trong ngữ cảnh bất đồng bộ của trình xử lý.

Các bề mặt bổ trợ phía máy khách:

- `verum.showEscapeAnalysis` (lệnh VS Code) định vị lại con trỏ
  và gọi `editor.action.showHover` — khung hover vốn đã
  chứa đầy đủ markdown CBGR mà máy chủ trả về.
- Sửa lỗi nhanh / thăng hạng lên `&checked` cũng khả dụng qua
  `textDocument/codeAction` chuẩn mà LSP đã định tuyến sẵn.
- Các lệnh CLI `verum profile` / `verum verify --profile` vẫn là
  các điểm vào phi tương tác.

## Tích hợp trình soạn thảo {#editor-integration}

### VS Code {#vs-code}

Cài đặt [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) từ Marketplace hoặc chạy lệnh sau trong terminal. Tiện ích mở rộng yêu cầu VS Code 1.150 trở lên.

```bash
code --install-extension MaximSereda.verum-vscode
```

Các tính năng dành riêng cho tiện ích mở rộng VS Code:

- Trình khám phá phản ví dụ nội tuyến.
- Code lens "Chạy kiểm thử tại con trỏ".
- Xác thực kiểu tinh chỉnh tường minh tại con trỏ với các kết quả chưa kết luận được phân biệt rõ.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDEs {#jetbrains-ides}

Cài đặt plugin **Verum** từ marketplace. Nó đăng ký một
máy khách LSP gốc và đưa các bản sửa nhanh đặc thù của Verum vào
trình đơn intention của IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / bất kỳ trình soạn thảo nào hỗ trợ LSP {#kate-sublime-any-lsp-capable-editor}

Thiết lập LSP tổng quát: lệnh `verum lsp`, dấu mốc gốc `verum.toml`,
kiểu tệp `.vr`.

## Các phần mở rộng LSP tùy chỉnh {#custom-lsp-extensions}

Ngoài chuẩn LSP 3.17, máy chủ Verum định tuyến các phương thức JSON-RPC sau:

| Phương thức | Mục đích |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | Trả về mã nguồn thư viện chuẩn nhúng cho một URI mô-đun `core.*` (dùng cho đi-tới-định-nghĩa vào thư viện chuẩn). |
| `verum/validateRefinement`   | Xác thực kiểu tinh chỉnh tại vị trí con trỏ; trả về `{ status, valid, diagnostics, performance_ms }` kèm phản ví dụ và các chỉnh sửa sửa nhanh. |
| `verum/promoteToChecked`     | Nâng cấp `&T` → `&checked T` kèm chú thích chứng minh; trả về các `TextEdit` cần áp dụng. |
| `verum/inferRefinement`      | Suy luận kiểu tinh chỉnh chặt nhất cho một ký hiệu từ các lần sử dụng; trả về `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis`    | Báo cáo phân tích thoát (escape analysis) CBGR cho ký hiệu tham chiếu dưới con trỏ; trả về `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile`           | Trả về bản tóm tắt hồ sơ biên dịch / CBGR theo từng tài liệu đã lưu đệm được dùng bởi webview bảng điều khiển. |
| `verum/documentSnapshot`     | Trả về `verum-document-analysis/1` cho một tài liệu đang mở (mã băm nguồn, phiên bản, chẩn đoán, khai báo, ngữ cảnh, lệnh `mount`, chẩn đoán phần phụ thuộc). |
| `verum/documentEvidence`     | Trả về bằng chứng kiểm chứng và phân tích có cấu trúc cho một bản chụp tài liệu đang mở. |
| `verum/projectSnapshot`      | Trả về `verum-project-analysis/1` trên các tài liệu đang mở và các phần phụ thuộc nguồn (`coverage: "open-documents-and-source-dependencies"`), bao gồm tô-pô nhập khẩu và siêu dữ liệu thư viện. |
| `verum/checkSnapshot`        | Kiểm tra một tài liệu đang mở (luồng ấm) hoặc một mã nguồn nháp thay thế tạm thời trong khi khôi phục bộ đệm đang mở khi trả về. |

Các phương thức này được đăng ký thông qua chuỗi phương thức tùy chỉnh của
dịch vụ LSP. Phiên bộ điều hợp SMT điều khiển các phương thức
tinh chỉnh chạy trên một luồng OS chuyên biệt (`verum-smt-worker`)
được cô lập khỏi runtime bất đồng bộ, nhờ đó các future vượt qua ranh giới
`Send` không bao giờ nắm giữ các kiểu liên kết bộ điều hợp không phải `Send`.

## Phiên bản phân tích và kết quả kiểm chứng {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` nhận `{ textDocument: { uri }, version }` và trả về
`verum-document-analysis/1`: mã băm nguồn chính xác, phiên bản, chẩn đoán trình biên dịch,
phạm vi khai báo, yêu cầu ngữ cảnh và lệnh `mount`. Phiên bản không khớp bị
từ chối với `ContentModified`. `verum/documentEvidence` kiểm tra bằng chứng có cấu trúc
cho một bản chụp tài liệu đang mở, và `verum/checkSnapshot` kiểm tra
bộ đệm đang mở ấm hoặc một mã nguồn nháp tạm thời trong khi khôi phục bộ đệm đang
mở lúc thoát. `verum/projectSnapshot` trả về `verum-project-analysis/1`
trên các tài liệu đang mở và các phần phụ thuộc nguồn với
`coverage: "open-documents-and-source-dependencies"`; nó không phải là chứng minh toàn bộ
dự án. [Studio](./studio.md) và [tiện ích mở rộng VS Code](./vscode-extension.md)
tiêu thụ các phép chiếu dùng chung này.

Các phương thức tinh chỉnh sử dụng tên trường snake_case: `text_document`, `include_proof`,
`inferred_type` và `performance_ms`. Tài liệu phải đang mở trong phiên LSP.
`verum/validateRefinement` báo cáo một trong các trạng thái:

| Trạng thái | Ý nghĩa |
|--------|---------|
| `valid` | Nghĩa vụ tinh chỉnh được chọn đã được chứng minh hoàn tất. |
| `invalid` | Đã tìm thấy một phản ví dụ cho nghĩa vụ đó. |
| `unknown` | Quá trình xác thực bị tắt, không được worker đã chọn hỗ trợ, hết thời gian chờ, hoặc chưa thể kết luận. |
| `not_applicable` | Không tìm thấy nghĩa vụ tinh chỉnh được hỗ trợ tại vị trí con trỏ. |

Trường tương thích `valid` chỉ là true đối với trạng thái `valid`. Một nghĩa vụ
vắng mặt, kết quả bị thiếu hoặc hết thời gian chờ tuyệt đối không bao giờ được trình bày như một chứng minh.
Bộ nhớ đệm xác thực gắn chặt với nội dung nguồn, vị trí con trỏ, chế độ và
cấu hình. Các kết quả chưa thể kết luận không được lưu đệm. Đặt
`verificationEngine` thành `"disabled"` trả về `unknown` thay vì khẳng định
tính hợp lệ. Thao tác tại con trỏ này không thiết lập tính đúng đắn toàn hàm hay
toàn dự án; hãy dùng các lệnh kiểm chứng cho các nghĩa vụ đó.

## Hiệu năng {#performance}

Máy chủ ngôn ngữ kết hợp ba cơ chế gia tăng để giữ cho việc chỉnh sửa
phản hồi nhanh trên các workspace lớn:

- **Lấy dấu vân tay giao diện tách biệt khai báo với thân**: Mỗi mô-đun tính một
  mã băm không nhạy cảm với vị trí (span-insensitive) cho các khai báo được xuất khẩu tách biệt khỏi thân
  hàm. Các chỉnh sửa chỉ ở phần thân trong một phần phụ thuộc sẽ tái sử dụng kết quả kiểm tra kiểu đã lưu đệm cho
  các bên tiêu thụ không đổi và làm mới phạm vi định nghĩa tại chỗ mà không
  kiểm tra kiểu lại các mô-đun phụ thuộc; thay đổi chữ ký hoặc phần xuất khẩu sẽ kiểm tra lại
  các bên tiêu thụ bị ảnh hưởng.
- **Worker kiểm chứng khởi tạo lười**: Luồng worker kiểm chứng chuyên biệt chạy nền
  được khởi tạo lười ở yêu cầu xác thực tinh chỉnh đầu tiên thay vì
  lúc máy chủ khởi động, giữ thời gian khởi động nguội thấp cho việc chỉnh sửa thông thường.
  Các truy vấn tinh chỉnh tuân thủ thời hạn mỗi lần gọi và tái sử dụng kết quả đã lưu đệm khi
  mã nguồn và thiết lập giống hệt; hết thời gian chờ không bao giờ được tính là một
  lần kiểm chứng thành công.
- **`CoreMetadataIndex` `VRMETA2` phân mảnh**: Siêu dữ liệu kiểu thư viện chuẩn được
  nạp từ một tệp phụ trợ `VRMETA2` phân mảnh chỉ giải mã thư mục mô-đun
  lúc đầu (zero-copy đối với siêu dữ liệu phát hành nhúng) và giải mã
  từng phân mảnh mô-đun thư viện chuẩn theo nhu cầu khi các lệnh nhập tham chiếu tới chúng.

## Nhật ký và chẩn đoán {#logging-and-diagnostics}

Vì `stdout` và `stderr` chuyên chở luồng JSON-RPC của LSP trong chế độ stdio,
`verum lsp` nối thêm nhật ký theo dõi của máy chủ vào `/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

Bạn cũng có thể đặt mức theo dõi LSP của trình soạn thảo thành `"verbose"` để kiểm tra các
thông điệp JSON-RPC, thời gian yêu cầu, tỷ lệ trúng bộ nhớ đệm và các quyết định của worker
kiểm chứng ngay trong bảng đầu ra của trình soạn thảo.

## Độ bền vững trước đầu vào đối nghịch {#robustness-against-adversarial-input}

LSP chạy trong tiến trình của trình soạn thảo hoặc như một tiến trình con máy chủ
tồn tại lâu dài; một panic ở bất kỳ trình xử lý yêu cầu nào cũng làm ngắt kết nối máy chủ
ngôn ngữ và buộc phải khởi động lại thủ công. LSP của Verum giữ một hợp đồng cứng
**không panic với mọi đầu vào**: mọi điểm vào tiếp nhận
văn bản tài liệu tùy ý và vị trí con trỏ đều phải kết thúc
mà không sập, ngay cả với:

- **Con trỏ UTF-8 đa byte** — dấu phụ kết hợp (`U+0301`),
  điểm mã 4 byte ở mặt phẳng bổ sung (`U+1F980`), định danh CJK
  (`测试`, `函数`), chữ cái Hy Lạp / Cyrillic / Hebrew / Ả Rập ở vị trí định danh hoặc
  chú thích. Vị trí con trỏ được truyền qua LSP có thể rơi
  vào giữa một chuỗi đa byte (làm tròn cột UTF-16 ↔ UTF-8);
  máy chủ kẹp về ranh giới ký tự đứng trước gần nhất
  thay vì panic khi cắt lát (slice).
- **Dấu phân cách mất cân bằng** (ví dụ: `((((((`, `}}}}}}`,
  xen kẽ `({[<({[<({[<`).
- **Token bị cắt cụt** — mọi từ khóa và dạng cấu trúc bị cắt
  giữa từ.
- **Đầu vào cấu trúc bệnh lý** — kiểu tổng quát lồng sâu 256 tầng,
  `match` 1000 nhánh, chuỗi lời gọi phương thức 1000 bước, 256 thuộc tính `@inline`
  xếp chồng, tài liệu một dòng 64 KB, tài liệu 100K dòng trống.
- **Chuỗi thoát sai định dạng** trong hằng chuỗi và ký tự,
  bao gồm cả các dạng chưa kết thúc.
- **Byte NUL** giữa mã nguồn.

Các phần tử cơ bản xử lý văn bản an toàn UTF-8 của máy chủ nằm trong
`verum_common::text_utf8` và được dùng chung trên LSP, REPL,
chẩn đoán, và trình dịch ngược mã byte:

- `clamp_to_char_boundary(text, byte_offset)` — làm tròn một độ dời byte
  XUỐNG tới ranh giới ký tự đứng trước gần nhất.
- `safe_prefix(text, byte_offset)` — hàm thay thế an toàn UTF-8 cho `&text[..n]`.
- `truncate_chars(text, max_chars)` — cắt ngắn theo số lượng ký tự
  (cho đoạn xem trước chẩn đoán).
- `find_word_bounds(text, byte_offset, is_word_char)` — trả về
  biên byte đầu/cuối của từ tại các ranh giới ký tự; được dùng bởi
  `prepare_rename`, `word_at_position`, `complete_at_position`.

Các phần tử cơ bản này không cấp phát trên đường nóng (hot path), chỉ dùng thư viện chuẩn
(`is_char_boundary` / `char_indices`), và chạy trong
`O(prefix-length)` — cùng cận độ phức tạp với mã ứng biến lỗi thời
mà chúng thay thế.

## Xem thêm {#see-also}

- **[CLI](/vi/docs/tooling/cli)** — lệnh con `verum lsp`.
- **[Studio](/vi/docs/tooling/studio)** — workspace đồ họa sử dụng cùng dịch vụ ngôn ngữ.
- **[REPL](/vi/docs/tooling/repl)** — chế độ tương tác theo dòng.
- **[Cài đặt](/vi/docs/getting-started/installation)** — thiết lập
  trình soạn thảo.
