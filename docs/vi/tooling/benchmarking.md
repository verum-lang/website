---
sidebar_position: 19
title: Đo hiệu năng liên tục
description: "Tài liệu Verum: Đo hiệu năng liên tục."
locale: "vi"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/vi/docs/tooling/benchmarking"
---

# `verum benchmark` — Đối đầu trực tiếp với Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` là bề mặt so sánh trực tiếp để
đánh giá bối cảnh các trình trợ giúp chứng minh. Chạy một bộ kiểm thử tham chiếu cố định
trên một hoặc nhiều hệ thống và xuất ra một ma trận so sánh có kiểu
trên các chiều hiệu năng / độ tin cậy / năng lực chuẩn tắc.

Mục đích là **khả năng tái lập**: bất kỳ ai cũng có thể chạy lại bộ kiểm thử và
kiểm chứng các con số. Không có tuyên bố tiếp thị — chỉ có các phép đo
có thể kiểm chứng được.

## Bắt đầu nhanh {#quick-start}

Đo trực tiếp một tác vụ với `core.time.Instant` trước khi nối các bộ khung thống kê
`@bench` dưới lệnh `verum bench`:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Mô hình tư duy {#mental-model}

Verum đo hiệu năng năm trình trợ giúp chứng minh:

- **Verum** — hệ thống chúng ta đang đo hiệu năng so với phần còn lại.
- **Coq** (cũng có thể gọi qua bí danh `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (bí danh: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (bí danh: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Đối với mỗi cặp (hệ thống, định lý), trình chạy xuất ra một
**BenchmarkResult** mang thẻ hệ thống, các định danh bộ kiểm thử + định lý,
chỉ số đo được, giá trị, dấu thời gian Unix, và
một phong bì tái lập tùy chọn (hàm băm của kho ngữ liệu đầu vào).
Các chỉ số theo từng định lý được tổng hợp thành bảng xếp hạng theo từng bộ kiểm thử thông qua
`ComparisonMatrix`.

## 9 chỉ số chuẩn tắc {#the-9-canonical-metrics}

| Chỉ số | Hướng tốt hơn | Ý nghĩa phép đo |
|---|---|---|
| `kernel_loc` | thấp hơn là tốt hơn | Kích thước Cơ sở Tính toán Tin cậy (TCB): LOC của nhân + các phụ thuộc tin cậy bắc cầu. |
| `lines_per_second` | cao hơn là tốt hơn | Tốc độ biên dịch / kiểm chứng (LOC/giây). |
| `theorems_per_second` | cao hơn là tốt hơn | Số định lý được kiểm chứng mỗi giây. |
| `peak_rss_bytes` | thấp hơn là tốt hơn | Kích thước tập thường trú đỉnh theo từng định lý (byte). |
| `elapsed_ms` | thấp hơn là tốt hơn | Thời gian đồng hồ thực theo từng định lý (mili-giây). |
| `cross_format_exports` | cao hơn là tốt hơn | Số định dạng nhân độc lập kiểm tra lại chứng minh. Mục tiêu của Verum: 4 (Coq + Lean + Isabelle + Dedukti); các hệ thống ngoài chỉ tự kiểm tra lại chính mình ⇒ 1. |
| `tactic_coverage_percent` | cao hơn là tốt hơn | Tỷ lệ (`[0, 100]`) các nghĩa vụ chuẩn mà thư viện chiến thuật đóng được chỉ qua lệnh gọi 1 dòng. |
| `trust_diversification_count` | cao hơn là tốt hơn | Số lượng nhân riêng biệt trong vòng tròn tin cậy đồng thuận trên mỗi định lý. |
| `llm_acceptance_percent` | cao hơn là tốt hơn | Tỷ lệ (`[0, 100]`) các chứng minh do LLM đề xuất vượt qua nhân. Verum hỗ trợ điều này qua vòng lặp fail-closed kiểu LCF (xem **[Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)**); các hệ thống tương đương có mức cơ sở là 0%. |

`verum benchmark metrics` in danh sách này kèm hướng
`higher_is_better`.

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Chạy bộ kiểm thử trên một hệ thống duy nhất. Xuất ra một
`BenchmarkResult` cho mỗi cặp (định lý, chỉ số) đối với các chỉ số theo định lý
cộng thêm một mục cho mỗi chỉ số cấp bộ kiểm thử (ví dụ `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Chạy bộ kiểm thử trên mọi hệ thống được yêu cầu (hoặc cả năm hệ thống khi
bỏ qua `--system`) và xuất ra ma trận so sánh.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

Trình định dạng Markdown gắn thêm dấu hiệu dẫn đầu vào ô thắng cuộc cho mỗi chỉ số.
Đầu ra Markdown có thể dán trực tiếp vào ghi chú phát hành hoặc các trang so sánh.
Đầu ra JSON phát ra đầy đủ ma trận có cấu trúc cùng phần tóm tắt `leaders`
phù hợp cho các cổng CI.

### `metrics` {#metrics}

In mọi chỉ số được hỗ trợ kèm hướng `higher_is_better` của nó
— hữu ích cho các kịch bản CI cần biết hướng nào mang nghĩa
"tốt hơn" đối với một chỉ số nhất định.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Trình chạy tham chiếu và các backend sản xuất {#reference-runners-and-production-backends}

CLI đi kèm các **trình chạy tham chiếu (`mock`) tất định** phát ra các con số
cơ sở cố định phản ánh các chiều bối cảnh đã được lập tài liệu:

- TCB của nhân Verum: được giữ trong ngân sách kiểm toán một người đánh giá / một phiên
  — tập con thuộc ranh giới tin cậy tạo ra các phán quyết.
  Hạ tầng nhân xung quanh (apply-graph, điều phối ATS-V, bridge-audit)
  nằm trong cùng crate nhưng tiêu thụ phán quyết của nhân chứ không tạo ra chúng,
  vì vậy nó nằm ngoài TCB được tuyên bố. Ngược lại, các trình trợ giúp chứng minh phổ biến
  đi kèm các cơ sở tin cậy lớn hơn khoảng hai bậc độ lớn:
  nhân của Coq có quy mô cỡ trăm nghìn dòng OCaml,
  nhân của Lean 4 ở mức hàng chục nghìn dòng, Isabelle ở mức vài chục nghìn dòng thấp,
  và Agda có quy mô tương tự. TCB nhỏ hơn của Verum chính là trọng tâm của
  thiết kế kiểu LCF — phép đo hiệu năng so sánh xem bề mặt nhỏ hơn đó
  có bắt được cùng các nghĩa vụ chứng minh như các bề mặt lớn hơn hay không.
- Tốc độ biên dịch: mục tiêu ≥ 50 KLOC/giây cho Verum; các trình biên dịch
  ahead-of-time phổ biến trong tập so sánh thường đo được trong khoảng 15–30 KLOC/giây.
- Tỷ lệ chấp nhận LLM: vòng lặp fail-closed kiểu LCF của Verum biến
  các chiến thuật suy đoán thành phán quyết chấp nhận hoặc từ chối;
  tập so sánh phổ biến không có tính năng tương đương.

Các giá trị cơ sở tất định này xác thực hình dạng giao thức,
phép tổng hợp ma trận, hợp đồng phát hiện người dẫn đầu, và các lược đồ đầu ra `plain` / `json` /
`markdown` / `csv` — chúng **không** phải là các lệnh gọi trực tiếp đo thời gian thực
của các tệp nhị phân `coqc`, `lean`, `isabelle`, hoặc `agda` bên ngoài.
Các trình chạy công cụ bên ngoài cắm vào cùng giao diện `BenchmarkRunner`
và phát ra chính xác cùng các lược đồ, do đó các quy trình CI tiêu thụ
`verum benchmark compare --format json` không cần thay đổi lược đồ.

## Phong bì tái lập {#reproducibility-envelope}

Mỗi kết quả mang một trường `repro_envelope` tùy chọn — một hàm băm
của kho ngữ liệu đầu vào + phiên bản công cụ. Khi được thiết lập, cùng hàm băm + cùng
phiên bản công cụ trên cùng phần cứng phải tái lập được cùng giá trị.
Phong bì là tuyên bố có thể kiểm toán:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Người đánh giá có thể lấy hàm băm phong bì, tải bản chụp kho ngữ liệu khớp,
cài đặt các phiên bản công cụ khớp, và chạy lại — thu được
cùng con số (trong phạm vi nhiễu phần cứng). Sự trôi dạt (drift) hiện ra như một bản diff CI
so với đường cơ sở.

## Sử dụng trong CI {#ci-usage}

Ghim bảng xếp hạng liên hệ thống để sự thoái lui ở bất kỳ hệ thống nào
đều lộ diện ngay lập tức:

```bash
# .github/workflows/bench.yml — chạy hàng tuần
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

Quy trình thông báo phát hành chuẩn:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Lược đồ đầu ra {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Một bảng xoay (pivot table) đánh dấu ô dẫn đầu cho mỗi chỉ số (xem ví dụ ở trên),
được định dạng sẵn cho ghi chú phát hành và các bảng so sánh.

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** —
  bề mặt tổ hợp tử điều khiển `tactic_coverage_percent`.
- **[Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)** —
  vòng lặp fail-closed kiểu LCF điều khiển
  `llm_acceptance_percent`.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — mọi
  bản thảo bài báo được xuất đều có thể bao gồm ma trận so sánh mới nhất
  bằng cách chuyển ống `verum benchmark compare --format markdown` vào
  mẫu bài báo.
- **[Nhập từ hệ thống ngoài](/vi/docs/tooling/foreign-import)** —
  chiều ngược lại của `cross_format_exports`: nhập một định lý từ hệ thống ngoài vào
  Verum.
- **[Bộ nhớ đệm tăng dần](/vi/docs/tooling/incremental-cache)** — một khi
  phép đo hiệu năng đã được kiểm chứng, bộ nhớ đệm bao đóng giúp các lần chạy sau
  trở nên rất nhẹ.
