---
sidebar_position: 19
title: "Bộ máy lint"
description: "Cách verum lint kết hợp bộ máy quét văn bản chịu lỗi cú pháp và bộ máy duyệt AST verum_fast_parser với quy tắc tùy chỉnh khai báo và bộ nhớ đệm mã băm theo từng tệp."
locale: "vi"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/vi/docs/architecture/lint-engine"
---

# Kiến trúc bộ máy lint {#lint-engine-architecture}

`verum lint` tích hợp **hai bộ máy phối hợp với nhau** trong cùng một tệp
nhị phân, cả hai đều được gọi từ `commands::lint::lint_file`:

1. **Bộ máy quét văn bản** — nhanh, dựa trên từng dòng, chi phí thấp. Bắt
   nhóm lỗi "theo thói quen Rust" (`Box::new`, `Vec`, `String`, …) và mọi quy
   tắc mà bằng chứng có dạng biểu thức chính quy. Được triển khai trực tiếp
   trong mô-đun `lint`.
2. **Bộ máy AST** — phân tích cú pháp tệp trực tiếp thành AST của trình biên
   dịch (`verum_ast::Module`) thông qua `verum_lexer` + `verum_fast_parser`
   (`verum_fast_parser::VerumParser`), sau đó duyệt `Module` kết quả bằng
   giao diện `verum_ast::Visitor` dùng trong sản xuất. Được sử dụng bởi mọi
   quy tắc cần hiểu biết về cấu trúc: vị từ tinh chế, danh sách thuộc tính,
   mệnh đề `using [...]`, đường dẫn `mount` và chữ ký kiểu. Được triển khai
   trong mô-đun `lint_engine`.

   Cây cú pháp xanh-đỏ bảo toàn toàn vẹn (`verum_parser` / `verum_syntax`) chỉ
   dùng cho IDE/LSP (`verum_lsp`) và không được `verum lint` hay quy trình
   biên dịch sử dụng.

Hai bộ máy trực giao với nhau — các quy tắc quét văn bản không có AST, các quy
tắc AST không có góc nhìn chuỗi ký tự. Mỗi bộ máy chạy độc lập trên từng tệp
và gộp các chẩn đoán thành một danh sách vấn đề duy nhất được lọc bởi
`LintConfig::effective_level`.

## Bắt đầu nhanh {#quick-start}

Chạy một hàm tinh chỉnh gọn gàng vượt qua cả lượt lint cú pháp nhanh lẫn lượt lint tinh chỉnh/CBGR ngữ nghĩa:

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## Vì sao lại có hai bộ máy {#why-two-engines}

Quét văn bản mạnh ở:

- khớp mẫu với biểu thức chính quy (`\.unwrap\(\)`),
- tốc độ (không phân tích cú pháp — một lượt duy nhất, theo từng dòng),
- hoạt động được trên các tệp chưa phân tích cú pháp được (trạng thái đang gõ dở trên IDE).

AST mạnh ở:

- nội quan thuộc tính (có `@verify` hay không? có `@hot` hay không?),
- kiểm tra hình dạng kiểu (`TypeKind::Refined { predicate, .. }`),
- biết *phạm vi ràng buộc* của một tên (lệnh nhập đã dùng so với chưa dùng, phát hiện che khuất tên, phân giải `it` trong vị từ tinh chế),
- miễn nhiễm dương tính giả (một `TODO` trong chuỗi ký tự nguyên bản *không phải* là chú thích TODO trong AST).

Một bộ máy hợp nhất làm được cả hai ở mức tối đa sẽ hoặc phải xây lại một
trình quét văn bản chịu lỗi cú pháp (lựa chọn của clippy — và clippy sống bên
trong rustc) hoặc đánh mất khả năng chịu lỗi của quét văn bản. Việc tách đôi
bộ máy của Verum giữ cho mỗi bên phát huy đúng sở trường của mình.

## Giao diện lượt lint {#the-lint-pass-interface}

Mỗi quy tắc AST là một *lượt (pass)*. Một lượt là một đơn vị nhỏ công bố năm
thông tin về bản thân cùng một điểm vào duy nhất để thực thi nó:

| Thành phần      | Vai trò |
|-----------------|------|
| `name`          | Định danh ổn định được tham chiếu bởi cấu hình `[lint]`. |
| `description`   | Tóm tắt một dòng hướng tới người dùng hiển thị qua `verum lint --explain`. |
| `default_level` | Mức độ nghiêm trọng mà lượt phát ra khi người dùng chưa ghi đè. |
| `category`      | Nhóm được dùng bởi các bộ thiết lập sẵn (`naming`, `architecture`, `refinement-policy`, `cbgr-budget`, `capability`, `style`, …). |
| `check(ctx)`    | Chạy lượt trên ngữ cảnh theo tệp và trả về các phát hiện thô. |

Tập hợp các lượt là một **sổ đăng ký tĩnh**: bộ máy đóng gói mọi lượt khả dụng
tại thời điểm biên dịch và không có bộ nạp plugin. Thêm một quy tắc đồng nghĩa
với việc nối thêm một mục vào sổ đăng ký và một mô tả vào bảng quy tắc — không
cần build-script và không cần macro đăng ký.

Các lượt thường phi trạng thái — trạng thái theo từng lần gọi nằm bên trong
một visitor mới mà lượt khởi tạo bên trong `check`. Visitor này là AST visitor
chính thức được xuất từ `verum_ast`; bộ máy lint không duy trì một trình duyệt
song song. Các lượt mới chỉ ghi đè các phương thức `visit` liên quan đến mối
quan tâm của chúng; mọi nút khác đều tự động được duyệt theo mặc định.

## Ngữ cảnh lint {#the-lint-context}

Mỗi lượt nhận một ngữ cảnh theo tệp gồm ba trường:

| Trường   | Vai trò |
|----------|------|
| `file`   | Đường dẫn đang được kiểm tra, dùng cho vị trí chẩn đoán. |
| `source` | Văn bản mã nguồn gốc, dùng bởi các lượt cần tra cứu ở mức byte. |
| `module` | AST đã được phân tích cú pháp sẵn. |

Các lượt luôn thấy mô-đun **đã được phân tích cú pháp sẵn** — I/O tệp và phân
tích cú pháp chỉ diễn ra một lần trên mỗi tệp, không phải một lần trên mỗi
lượt. Việc thêm các lượt mới về cơ bản là miễn phí.

## Span → (dòng, cột) {#span-line-column}

Các span của Verum là khoảng byte. Chẩn đoán lint cần `(line, column)` cho
trình soạn thảo, vì vậy bộ máy tích hợp một hàm hỗ trợ duyệt mã nguồn một lần
cho mỗi lần gọi (tuyến tính theo kích thước tệp). Với số lượng vấn đề lint
thông thường — vài chục vấn đề mỗi tệp — chi phí này là không đáng kể.

## Tích hợp bộ máy {#engine-integration}

`lint_file` chạy hai bộ máy theo tuần tự:

1. **Đọc** tệp một lần.
2. **Các quy tắc quét văn bản** chạy trên văn bản thô, sử dụng một bộ mô tả
   theo dòng gọn nhẹ được tạo ra bởi một lượt duyệt mã nguồn duy nhất. Giai
   đoạn này chịu lỗi cú pháp và luôn kích hoạt.
3. **Các lượt AST** chỉ chạy nếu tệp phân tích cú pháp sạch. Mô-đun đã phân
   tích cú pháp được chia sẻ với mọi lượt thông qua ngữ cảnh lint.
4. **Tổng hợp** danh sách vấn đề kết quả và trả về cho bên gọi.

Nếu phân tích cú pháp thất bại, các lượt AST đơn giản không kích hoạt — các
phát hiện từ quét văn bản vẫn được báo cáo. Điều này mang lại cho trình lint độ
bền vững tương tự điều mà IDE kỳ vọng từ một tệp đang được gõ dở.

## Phân giải mức độ nghiêm trọng {#severity-resolution}

Cả hai bộ máy đều phát vấn đề ở mức *mặc định* của từng quy tắc. Việc lọc diễn
ra **sau khi** thu thập: với mọi vấn đề thô, mức hiệu lực được tính bằng cách
duyệt ngăn xếp ưu tiên rồi hoặc phát vấn đề ở mức đã phân giải hoặc loại bỏ nó
khi quy tắc được cấu hình tắt.

Ngăn xếp ưu tiên được tài liệu hóa trong
[cấu hình lint → ngăn xếp ưu tiên](/vi/docs/reference/lint-configuration#precedence-stack):
`severity_map` → bộ thiết lập sẵn → disabled / denied / allowed / warned →
mặc định.

## Những bài học kế thừa {#lessons-borrowed}

| Nguồn | Điều chúng tôi kế thừa |
|--------|--------------|
| **rustc / clippy** (LateLintPass) | Thành ngữ "lượt duyệt AST" và mẫu mặc-định-duyệt của visitor. Chúng tôi khác biệt ở chỗ không có tầng tương đương MIR — mọi lượt đều là AST một giai đoạn. |
| **scalafix** (khám phá quy tắc) | Mô hình sổ đăng ký tĩnh thay cho bộ nạp plugin. Thêm quy tắc = nối vào lát cắt; không build-script, không macro đăng ký. |
| **biome / oxc** (JS/TS) | Tổng hợp kết quả — các lượt phát thô, bộ máy lọc theo mức độ nghiêm trọng ở hạ lưu. Nhất quán với cơ chế rẽ tắt `LintLevel::Off` của chúng tôi. |
| **golangci-lint** | Khái niệm *chạy nhiều trình lint với trạng thái tệp dùng chung*. Thiết kế tách đôi bộ máy của chúng tôi phản ánh điều này; mỗi lượt dùng chung `Module` đã phân tích cú pháp thay vì phân tích lại theo từng quy tắc. |

## Thêm quy tắc mới {#adding-a-new-rule}

1. Thêm một struct với một triển khai `LintPass` trong mô-đun `lint_engine`.
2. Thêm một mục `LintRule { name, level, description, category }` vào hằng số
   `LINT_RULES` trong `lint.rs` để `--list-rules`, `--explain`, và
   `--validate-config` nhìn thấy nó.
3. Thêm struct đó vào lát cắt `PASSES` trong `lint_engine::passes()`.
4. Tài liệu hóa nó dưới [quy tắc lint → danh mục](/vi/docs/reference/lint-rules).

Chỉ có vậy — không cần chạm vào tệp nào khác. CLI, các trình định dạng JSON /
GitHub Actions, hạ tầng ánh xạ mức độ nghiêm trọng / bộ thiết lập sẵn /
`--validate-config` đều tự động hoạt động.

## Quy tắc AST do người dùng tự viết {#user-authored-ast-rules}

Các lượt tích hợp sẵn không phải là cách duy nhất để thêm kiểm tra cấu trúc —
`[[lint.custom]]` chấp nhận khối `[lint.custom.ast_match]` mô tả một hình
dạng AST theo cách khai báo. `CustomAstRulesPass` đọc từng quy tắc người dùng
từ `LintConfig` đã nạp và chạy một `Visitor` nhỏ trên mô-đun đã phân tích cú
pháp của từng tệp.

Vì sao dùng một lượt duy nhất cho *tất cả* quy tắc AST của người dùng thay vì
một lượt cho mỗi quy tắc:

- Tên các quy tắc người dùng nằm trong `LintConfig`, không nằm trong sổ đăng
  ký tĩnh `PASSES` — chúng được phát hiện ở thời gian chạy, không phải thời
  gian biên dịch.
- Bộ khớp của mỗi quy tắc người dùng thuộc một trong bốn hình dạng cố định —
  không có logic do người dùng cung cấp, chỉ có dữ liệu. Vì vậy một lượt + một
  nhánh `match` trên `spec.kind` bao phủ tất cả chúng.
- Một visitor cho mỗi tệp, gộp toàn bộ quy tắc vào trong, giữ cho AST chỉ bị
  duyệt đúng một lần bất kể có bao nhiêu quy tắc người dùng được định nghĩa.

Các quy tắc AST của người dùng hỗ trợ chính xác bốn giá trị `kind`, mỗi giá trị
khớp với một hình dạng AST được định nghĩa rõ ràng:

| `kind`         | Khớp với |
|----------------|-----------------|
| `method_call`  | Biểu thức gọi phương thức (`receiver.name(args)`). |
| `call`         | Biểu thức gọi hàm. |
| `attribute`    | Thuộc tính gắn vào các mục cấp mô-đun. |
| `unsafe_block` | Khối biểu thức `unsafe { ... }`. |

Quy tắc người dùng là dữ liệu, không phải mã: bộ khớp là một trong bốn hình
dạng trên và bộ máy điều phối thuần túy dựa trên trường `kind`. Chẩn đoán của
mỗi quy tắc người dùng được gắn thẻ với `name` đã cấu hình của quy tắc đó, và
được mọi trình định dạng hạ lưu tự động tiếp nhận.

Các quy tắc người dùng tham gia miễn phí vào mọi tính năng hạ lưu:
`[lint.severity]`, ghi đè theo tệp, thuộc tính `@allow(...)`, lọc theo
`--severity`, `--format sarif|tap|json|github-actions`.

## Bộ nhớ đệm mã băm theo từng tệp {#per-file-digest-cache}

Vì các chẩn đoán lint mang tính tất định đối với một bộ ba `(source, LintConfig,
verum_cli version)`, trình lint lưu bền vững kết quả theo từng tệp trong
`target/lint-cache/<config-hash>/<source-hash>.json` cùng với tệp `index.json`
ở cấp cao nhất (được triển khai trong `commands::lint_cache`). Bất kỳ thay đổi
nào đối với thiết lập `[lint]`, bộ thiết lập sẵn, quy tắc tùy chỉnh hoặc phiên
bản `verum_cli` đều tạo ra một thư mục `<config-hash>` mới; khóa theo tệp gộp
cả đường dẫn tệp và các byte mã nguồn để các quy tắc nhạy theo đường dẫn được
vô hiệu hóa chính xác.

Xem **[biên dịch tăng dần](/vi/docs/architecture/incremental-compilation)** để
biết các thư mục bộ nhớ đệm biên dịch và kiểm chứng riêng biệt.

## Cam kết hiệu năng {#performance-contract}

Trình lint được thiết kế xoay quanh các ngân sách độ trễ có thể dự đoán trước cho cả lượt chạy tương tác trên từng tệp đơn lẻ lẫn quét kho mã nguồn song song:

| Kịch bản | Mục tiêu | Hồ sơ chi phí |
|----------|----------|---------------|
| Tệp đơn lẻ (~1.000 dòng, bật mọi quy tắc) | `< 5 ms` | Đọc mã nguồn một lần, duyệt qua các dòng một lượt và duyệt AST dùng chung một lần cho tất cả các lượt đã đăng ký |
| Quét nguội kho mã nguồn 100 tệp (8 luồng) | `< 500 ms` | Công việc theo từng tệp được phân phối qua các luồng công nhân mà không dùng chung trạng thái AST khả biến |
| Quét bộ nhớ đệm ấm kho mã nguồn 100 tệp (8 luồng) | `< 50 ms` | Phục vụ từ `target/lint-cache/` sau khi kiểm tra mã băm cấu hình và mã nguồn |
| Mở rộng song song đa tệp (200 tệp) | Tăng tốc `>= 1.5x` so với tuần tự | Mở rộng tuyến tính theo số lượng tệp, ngăn ngừa các lượt quét bậc hai ngoài ý muốn |

CI liên tục kiểm thử hồi quy các ngân sách này trên cả tải công việc đơn tệp lẫn đa tệp để các lỗi thoái lui `O(n²)` vô tình xuất hiện bị chặn lại trước khi phát hành.

## Xem thêm {#see-also}

- **[Tài liệu tham khảo → Quy tắc lint](/vi/docs/reference/lint-rules)** — mọi quy tắc mà trình lint hiện đang kiểm tra.
- **[Tài liệu tham khảo → Cấu hình lint](/vi/docs/reference/lint-configuration)** — lược đồ `[lint]`.
- Mô-đun `lint_engine` — mã nguồn bộ máy AST.
- Mô-đun `lint` — bộ máy quét văn bản + `LintConfig` + các bộ thiết lập sẵn.
