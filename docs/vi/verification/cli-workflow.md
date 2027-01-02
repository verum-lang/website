---
sidebar_position: 13
title: "Quy trình làm việc CLI"
description: "Kiểm tra hợp đồng Verum, chẩn đoán các chứng minh thất bại và sử dụng báo cáo JSON an toàn trong CI."
locale: "vi"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/vi/docs/verification/cli-workflow"
---

# Quy trình làm việc CLI {#cli-workflow}

Bắt đầu với `verum check` để phát hiện lỗi cú pháp và lỗi kiểu. Dùng
`verum verify` để kiểm tra chính hợp đồng. [Ví dụ minh họa](#4-typical-invocations)
lần lượt đi qua một hậu điều kiện hợp lệ, một hậu điều kiện sai và một
lỗi chia cho 0 trên cùng một CLI.

## Bắt đầu nhanh {#quick-start}

Lưu mô-đun độc lập này để lần lượt thử nghiệm `verum check`, `verum verify` và `verum run --interp`:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Tổng quan lệnh {#1-command-overview}

Dùng `check` và `verify` trong lúc chỉnh sửa mã. Để rà soát rộng hơn,
chạy `analyze` trên dự án và `audit` cho các giả định tin cậy.
`smt-info` mô tả các bộ giải hiện có và `smt-stats` đọc dữ liệu đo từ
xa. Xem [các lệnh CLI](../tooling/cli.md) để biết bộ công cụ đầy đủ.

## 2. `verum check` — Tệp và dự án {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Cờ lệnh {#flags}

Đối với một tệp, `--parse-only` dừng lại ngay sau bước phân tích cú
pháp. Dùng `--script` cho tệp cần cú pháp kịch bản (script syntax), hoặc
`--workspace` cho một không gian làm việc (workspace). Hai cờ này không
thể kết hợp với nhau.

### Mã thoát {#exit-codes}

Lần kiểm tra thành công trả về `0`. Lỗi biên dịch trong quá trình phân
tích cú pháp hoặc kiểm tra kiểu của một tệp trả về `101`. Xem mọi mã
thoát khác 0 khác là một lỗi riêng và đọc thông báo chẩn đoán.

## 3. `verum verify` — Hợp đồng và định lý {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Khi có `FILE`, trình kiểm chứng phân tích một tệp. Dùng `--function NAME`
để chọn một khai báo. Khi không có đường dẫn, chạy lệnh từ thư mục gốc
của dự án. Để có các báo cáo tách biệt, cấp cho mỗi tệp một lần gọi và
một đường dẫn đầu ra riêng.

### Chế độ kiểm chứng {#mode-flags-layer-1-verificationlevel}

Mặc định là `--mode proof`. Dùng `thorough` hoặc `certified` để chọn
chiến lược tương ứng. Đối với một tệp, `cubical` và `dependent` cũng chọn
đường dẫn chứng minh. Chế độ `runtime` của dự án chạy kiểm tra mà không
chứng minh các hợp đồng.

### Chọn chiến lược {#strategy-flags-layer-2-verifystrategy}

`verum verify` từ chối `--mode static` và không có tùy chọn `--strategy`.
Để kiểm tra các yêu cầu `@verify(...)` theo từng khai báo, dùng
[điều phối theo thang (ladder dispatch)](#ladder-dispatch-ladder).

### Chọn bộ giải {#solver-selection}

`--solver auto` là mặc định. Dùng `--solver capability` để định tuyến dựa
trên năng lực hoặc `--solver portfolio` để yêu cầu nhiều chiến lược.
Ghi lại lựa chọn này khi so sánh các lần chạy.

### Giới hạn thời gian và ngân sách {#timeout-and-budget}

`--timeout 60` đặt giới hạn thời gian cho bộ giải theo giây.
`--budget 5m` giới hạn một lần chạy dự án và một truy vấn đang diễn ra
vẫn có thể kết thúc muộn hơn. Khi truyền `FILE`, CLI sẽ cảnh báo và bỏ
qua `--budget`.

### Phản ví dụ {#counterexamples}

Kết quả `failed` có thể kèm theo một mô hình dạng văn bản trong
`counterexample`. Kiểm tra các giá trị đó đối chiếu với điều kiện bị
vi phạm. Việc thiếu mô hình hoặc gặp `timeout` không cấu thành một
[phản ví dụ](./counterexamples.md).

### Đo hiệu năng (Profiling) {#profiling}

`--profile` tách riêng thời gian phân tích, thiết lập chứng minh và kiểm
chứng. `--profile-obligation` còn liệt kê tối đa mười kiểm tra chậm
nhất. Cả `--profile-obligation` và `--export PATH` đều bật chế độ đo
hiệu năng. Thêm `--show-cost` để nhận gợi ý.

### Xuất báo cáo {#export}

`verum verify FILE --export report.json` ghi ra một báo cáo kiểm chứng.
Dùng một đường dẫn mới cho mỗi lần chạy, tách biệt khỏi tệp nguồn. Các
lỗi sớm có thể giữ nguyên báo cáo cũ không đổi.

Báo cáo dự án ghi kết quả của từng tệp trong `files[].status`. Chiến lược chứng minh nằm trong `mode`. Nếu `mode` là `compare`, chiến lược nằm trong `comparison_strategy`. Nếu hết thời gian khiến một tệp hoặc bước so sánh (`runtime_check`) bị bỏ qua với trạng thái `skipped_budget` thì `budget_status` là `exhausted`. Nếu mọi công việc hoàn tất sau thời hạn mà không bỏ qua bước nào thì giá trị này là `exceeded`. Cả hai trường hợp đều trả về mã `105`.

`verum export` và bí danh `verum export-proofs` hỗ trợ `typed-ir` và
`owl2-fs`. Các yêu cầu chứng chỉ chứng minh cho Lean, Coq, Agda, Dedukti
hoặc Metamath trả về `106` trước khi ghi đầu ra. Xem
[xuất chứng minh](./proof-export.md).

### Chế độ so sánh và tương tác {#comparison-and-interactive-modes}

Đối với một dự án, `--compare-modes` so sánh việc kiểm chứng chứng minh
với việc chỉ kiểm tra. `--interactive` và `--interactive-tactic` mở cùng
một phiên tương tác. Bỏ qua `FILE` khi dùng các tùy chọn này.

### Điều phối theo thang (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` chạy riêng bộ điều phối của
dự án. Đọc `theorems[].verdict`. `open` và `timeout` làm lần chạy thất
bại. `dispatch_pending` là lỗi đối với `thorough` và `certified`, và chỉ
mang tính tư vấn ở các chế độ khác. Chỉ `closed` mới có nghĩa là bộ điều
phối đã khép kín nghĩa vụ.

Mỗi định lý đang chờ chỉ được tính một lần vào `pending_strict` nếu có ít nhất một chiến lược đã khai báo là `thorough` hoặc `certified`. Trong `totals`, `dispatch_pending` bao gồm `pending_strict`. Nếu `hard_failures` dương, mã thoát là `105`. `hard_failures = open + timeout + pending_strict`.

### Kiểm chứng gia tăng với bộ đệm bao đóng (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

Ở chế độ dự án, `--closure-cache` yêu cầu lưu đệm định lý.
`--closure-cache-root PATH` chọn thư mục và cũng yêu cầu lưu đệm. Hãy
so sánh các lần chạy với cùng [đầu vào](../tooling/incremental-cache.md)
và kiểm tra số lần trúng bộ đệm thực tế trước khi quy kết mức tăng tốc
cho việc tái sử dụng.

### Cờ gỡ lỗi {#debug-flags}

`--dump-smt DIR` và `--solver-protocol` giúp kiểm tra các truy vấn gửi
tới bộ giải. `--check-smt-formula FILE` kiểm tra riêng một công thức SMT
thô. Chỉ dùng riêng `--smt-proof-preference` sẽ không tạo ra chứng chỉ.

Danh sách tệp thay đổi từ `--diff` không đảm bảo rằng chỉ những tệp đó
mới được kiểm chứng. Hãy truyền cho lệnh một đường dẫn cụ thể khi tính
cô lập là quan trọng.

### Mã thoát {#exit-codes-1}

Một lần chạy `verum verify FILE` bình thường trả về `0` khi thành công.
Các lỗi kiểm chứng, bao gồm nghĩa vụ thất bại và quá thời gian, trả về
`105`. CLI có thể ghi JSON trước khi trả về `105`. Các lỗi khác, chẳng
hạn tham số không hợp lệ, có thể có mã khác.

## 4. Đọc ba kết quả kiểm chứng {#4-typical-invocations}

Lưu đoạn mã sau thành `sample.vr` trong một thư mục mới. Cả ba hàm đều
qua bước kiểm tra kiểu. Chỉ hàm đầu tiên thỏa mãn mọi nghĩa vụ.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Kiểm tra đầu vào {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Bước này bắt các lỗi mã nguồn trước khi bạn chạy trình kiểm chứng.

### 4.2 Kiểm chứng giá trị không đổi {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Kỳ vọng mã `0` và một kết quả với `function` là `unchanged` và `status`
là `proved`. Thân hàm trả về chính xác giá trị đã cam kết.

### 4.3 Thử thách hậu điều kiện {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Kỳ vọng mã `105` và `failed` cho `broken`. Thân hàm vẫn trả về `x`. Bất
kỳ mô hình nào có `result = x` đều mâu thuẫn với bất đẳng thức nghiêm
ngặt. Kiểm tra mối quan hệ đó với bất kỳ số nguyên nào mà bộ giải chọn.

### 4.4 Tìm lỗi bên trong thân hàm {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Kỳ vọng mã `105` và `failed` cho `quotient`. Ngay cả khi không có hậu
điều kiện tường minh, phép chia vẫn phải an toàn. Mô hình cho `b = 0`.
Hãy quyết định xem nên yêu cầu số chia khác 0 hay xử lý trường hợp 0
trong thân hàm.

Các trường sau đây đến từ `results[0]` trong `quotient.json`. Mô hình
là dạng văn bản và định dạng của nó có thể thay đổi.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Kiểm tra một thay đổi trong CI {#4-5-migration-audit}

Chạy bản gốc và một bản sao chỉ sửa duy nhất một điều kiện. Yêu cầu một
đường cơ sở thành công, thất bại đúng như dự kiến trên khai báo bị sửa
và kết quả không đổi trên các khai báo còn lại. Lỗi phân tích cú pháp,
quá thời gian hoặc thất bại không liên quan sẽ làm vô hiệu phép thử này.

## 5. `verum analyze` — bộ phân tích tĩnh {#5-verum-analyze-static-analysis-suite}

Kiểm tra thoát tham chiếu, sử dụng ngữ cảnh và độ bao phủ tinh chỉnh với
`--escape`, `--context` hoặc `--refinement`. Dùng `--all` để yêu cầu cả
ba.

## 6. `verum smt-stats` — Thống kê bộ giải {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` đọc số liệu thống kê bộ giải đã ghi lại. Hãy
lưu chúng lại trước khi chạy `--reset`. Một bản tóm tắt phiên có thể bao
gồm nhiều hơn tệp bạn đang điều tra.

## 7. `verum smt-info` — chẩn đoán backend {#7-verum-smt-info-backend-diagnostics}

So sánh `verum smt-info --json` ở máy cục bộ và trong CI khi cùng một
đầu vào cho kết quả khác nhau.

## 8. `verum audit` — liệt kê biên tin cậy {#8-verum-audit-trusted-boundary-enumeration}

Dùng `verum audit --proof-honesty` để kiểm tra chất lượng chứng minh và
`--framework-axioms` để rà soát các giả định. Chọn `--format json` để có
đầu ra kiểm toán đọc được bằng máy.

## 9. Tham chiếu tệp cấu hình {#9-configuration-file-reference}

Trong `verum.toml` của dự án, đặt ngân sách mặc định và tùy chọn ghi đè
trong một hồ sơ đặt tên.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Chọn hồ sơ dự án này bằng `verum verify --verify-profile release`. Một
cờ `--budget` tường minh sẽ được ưu tiên cao hơn.

## 10. Khả năng tương tác {#10-interoperability}

### 10.1 Hợp đồng mã thoát {#10-1-exit-code-contract}

Trong CI, kiểm tra mã thoát của tiến trình, sau đó khớp từng khai báo kỳ
vọng theo `results[].function`. Kiểm tra `status` và xem `diagnostic` khi
có mặt. Từ chối các kết quả bị thiếu hoặc bị trùng lặp.

Đếm `proved` và `tactic_checked` riêng biệt. `no_obligations` có nghĩa
là không có gì để chứng minh. `assumed`, `admitted`, `skipped` và
`timeout` không thể minh chứng cho một chứng minh đã hoàn tất.

Một định lý có thể xuất hiện dạng `theorem workspace_window_fits` trong
trường `function`. Giữ nguyên tiền tố khi khớp tên. Đối với kiểm thử âm
tính, cũng kiểm tra rằng `counterexample` chứa chứng kiến như kỳ vọng.

Tổng số `failed` bao gồm ba kết quả. Kiểm tra `results[].status` cho
từng khai báo. Một hàng `failed` có thể kèm theo phản ví dụ. Kiểm tra
`interrupted` đã dừng sớm, và kiểm tra `inconclusive` không thể quyết
định mệnh đề. Cả hai đều để ngỏ mệnh đề.

### 10.2 Đọc đúng định dạng JSON {#10-2-json-schema-stability}

`verify FILE --export PATH` tạo ra `results` và các số đếm tổng hợp.
`verify --ladder --ladder-format json` tạo ra `theorems` và `totals`.
`audit --format json` có định dạng riêng. `verum verify` không có cờ
`--json` tổng quát.

### 10.3 LSP và Studio {#10-3-lsp}

`--lsp-mode` hoặc `VERUM_LSP_MODE` xuất mỗi chẩn đoán JSON trên một dòng. `--export` và các mã thoát thông thường vẫn có hiệu lực. Khi kiểm tra dự án bằng `--mode runtime` mà không so sánh, CLI xuất văn bản thuần và bỏ qua `--budget` và `--export`.

[Studio](../tooling/studio.md) sử dụng `verum-source-replay` cho từng
kiểm tra chứng minh riêng lẻ. Ghi lại khai báo và hồ sơ được chọn của nó
bên cạnh bất kỳ báo cáo CLI riêng biệt nào.

## 11. Bảng tra cứu khắc phục sự cố nhanh {#11-troubleshooting-quick-table}

| Triệu chứng | Hành động |
| --- | --- |
| Không có báo cáo | Kiểm tra thư mục đích, chẩn đoán mã nguồn và chế độ LSP. |
| Thành công bất ngờ | Kiểm tra tên khai báo và tìm `no_obligations` hoặc tập kết quả rỗng. |
| Kiểm chứng chậm | Dùng `--profile-obligation` để tách thời gian bộ giải khỏi phân tích và thiết lập. |
| Thiếu chứng chỉ | Kiểm tra định dạng đã yêu cầu và thông báo chẩn đoán cho mã `106`. |

## 12. Xem thêm {#12-see-also}

- [Kiểm chứng tiệm tiến](./gradual-verification.md)
- [Nhân tin cậy](./trusted-kernel.md)
- [Định tuyến SMT](./smt-routing.md)
- [Phản ví dụ](./counterexamples.md)
- [Công cụ → CLI](../tooling/cli.md)
