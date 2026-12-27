---
sidebar_position: 13
title: Sửa chữa chứng minh
description: "Tài liệu Verum: Sửa chữa chứng minh."
locale: "vi"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/vi/docs/tooling/proof-repair"
---

# `verum proof-repair` — Gợi ý sửa chữa có cấu trúc {#verum-proof-repair-structured-repair-suggestions}

Khi nhân chứng minh từ chối một biểu thức hạng mục (term) hoặc trình kiểm tra kiểu thất bại trên một nghĩa vụ chứng minh, các công cụ hạ nguồn (IDE / REPL / CLI) cần nhiều hơn một thông báo lỗi đơn thuần — chúng cần **các gợi ý sửa chữa khả thi** được xếp hạng theo độ khả dĩ, kèm gợi ý định lý liên quan, liên kết sâu đến tài liệu và các trường có cấu trúc phù hợp cho hành động mã (code-action) trên IDE.

`verum proof-repair` là giao diện CLI cho động cơ đó.

## Bắt đầu nhanh {#quick-start}

Một hàm đã kiểm chứng cho thấy tiền điều kiện được làm mạnh mà `verum proof-repair` gợi ý khi hợp đồng phép trừ thất bại kiểm chứng:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Mô hình tư duy {#mental-model}

Một lỗi chứng minh / nhân chứng minh được phân loại thành một trong chín **loại lỗi** định kiểu (`failure kinds`):

| Loại | Nguyên nhân |
|---|---|
| `refine-depth`  | K-Refine từ chối: phép lọc theo độ sâu chặt (depth-strict comprehension) không thỏa `dp(P) < dp(A) + 1`. |
| `positivity`    | K-Pos từ chối: vi phạm tính dương chặt (strict-positivity) trong một kiểu quy nạp. |
| `universe`      | K-Univ từ chối: bất nhất về cấp vũ trụ (universe-level). |
| `fwax-not-prop` | K-FwAx từ chối: thân tiên đề khung (framework-axiom) không nằm trong `Prop`. |
| `adjunction`    | K-Adj-Unit / K-Adj-Counit từ chối: lỗi khứ hồi (round-trip). |
| `type-mismatch` | Hợp nhất kiểu thất bại. |
| `unbound-name`  | Tham chiếu tên chưa được ràng buộc. |
| `apply-mismatch`| Chữ ký của mục tiêu `apply` không khớp với mục tiêu chứng minh. |
| `tactic-open`   | Chiến thuật trả về `Open` — không thể đóng nghĩa vụ chứng minh. |

Với mỗi loại, động cơ phát ra 1–4 **gợi ý sửa chữa** được xếp hạng. Mỗi gợi ý mang theo:

- `snippet` — đoạn mã có thể chèn trực tiếp (IDE áp dụng như một hành động mã).
- `rationale` — lý giải ngắn gọn trên một dòng.
- `applicability` — `machine_applicable` / `maybe_incorrect` / `has_placeholders` / `speculative`.
- `score` — độ khả dĩ trong `[0, 1]`.
- `doc_link` — URI tham chiếu ký hiệu tùy chọn (`null` khi bỏ qua).

## Lệnh con {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

`--field` có thể lặp lại. Các trường bắt buộc theo từng loại được kiểm tra hợp lệ ngay từ đầu và thông báo lỗi sẽ nêu đích danh khóa bị thiếu.

### Lược đồ trường theo từng loại {#field-schema-per-kind}

| Loại | Các khóa `--field` bắt buộc |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (phải là `unit` hoặc `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Ví dụ {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Các URI doc_link giữ chỗ"}
Các chuỗi `doc_link` do `DefaultRepairEngine` phát ra (ví dụ
`https://docs.verum.lang/kernel/k-refine`) là các URI tham chiếu quy tắc mang
tính ký hiệu hơn là URL web trực tiếp trên trang này. Để xem tài liệu trực
tiếp về các quy tắc nhân của Verum, hãy xem
[Kiểm chứng → Nhân tin cậy](/vi/docs/verification/trusted-kernel).
:::

## Giao ước kiểm tra hợp lệ — `verum proof-repair` {#validation-contract}

| Quy tắc | Thông báo lỗi |
|---|---|
| `--kind` không xác định | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Thiếu `--field` bắt buộc | `--kind X requires --field <key>=<value>` |
| `--field` sai định dạng (không có `=`) | `--field must be 'key=value', got '...'` |
| `--field` có khóa rỗng | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` không phải `plain`/`json` | `--format must be 'plain' or 'json'` |

## Giao ước xếp hạng {#ranking-contract}

Các gợi ý được sắp xếp theo điểm số giảm dần; nếu hòa điểm sẽ xét theo thứ tự nguồn. Mọi loại lỗi đều tạo ra ≥ 1 gợi ý để phía tiêu thụ IDE không bao giờ gặp danh sách trống.

## Danh mục gợi ý theo từng loại {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

K-Refine từ chối tinh chỉnh theo độ sâu chặt khi độ sâu mô thái (modal depth) của vị từ không nhỏ hơn hẳn độ sâu của kiểu nền cộng 1. Động cơ sửa chữa đề xuất:

1. **Giảm độ sâu vị từ** (điểm 0.85, `has_placeholders`) — cách sửa chuẩn nguyên tắc; viết lại vị từ sao cho thỏa `dp(P) < dp(A) + 1`.
2. **Bật mở rộng K-Refine-omega** (điểm 0.45, `speculative`) — khi độ sâu hữu hạn thực sự quá gò bó, hãy yêu cầu quy tắc độ sâu giá trị thứ tự (ordinal-valued depth) thông qua `@require_extension(vfe_7)`.

### `positivity` {#positivity}

K-Pos từ chối đệ quy không dương chặt (Berardi 1998 suy ra `False` từ bất kỳ xuất hiện âm nào).

1. **Đặt lại vị trí tham chiếu đệ quy** (điểm 0.9, `has_placeholders`) — di chuyển kiểu đệ quy sang vị trí dương chặt (bên phải mọi mũi tên, không bao giờ nằm bên trong một tham số có kiểu hàm).
2. **Khai báo kiểu đồng quy nạp (coinductive)** (điểm 0.35, `speculative`) — nếu bạn muốn tự tham chiếu có tính sinh (productive) thay vì có cơ sở tốt (well-founded), hãy dùng từ khóa `coinductive` (`type T is coinductive { ... };`) thay cho khai báo quy nạp.

### `universe` {#universe}

K-Univ yêu cầu vũ trụ của nguồn phải ≤ vũ trụ kỳ vọng.

1. **Thêm bước nâng cấp vũ trụ tường minh** (điểm 0.8) — bọc trong `Lift<T>(_)` hoặc chú thích kiểu để nâng cấp vũ trụ.

### `fwax-not-prop` {#fwax-not-prop}

K-FwAx chỉ chấp nhận các thân tiên đề khung có kiểu `Prop`. Bất kỳ dạng nào khác sẽ cho phép người dùng đặt tiên đề cho các hàm tính toán tùy ý.

1. **Viết lại thành vị từ có giá trị `Prop`**, hoặc
2. **Dùng một ràng buộc mang tính định nghĩa thông thường** (`fn`, `const` hoặc `type`) thay cho khai báo `axiom` nếu bạn muốn một định nghĩa tính toán được. (Lưu ý: đoạn chú thích thô do `DefaultRepairEngine` phát ra dùng `@def` như cách viết tắt trong văn xuôi; Verum không có thuộc tính `@def`.)

### `adjunction` {#adjunction}

K-Adj-Unit / K-Adj-Counit thực thi đồng nhất thức khứ hồi α ⊣ ε.

1. **Kiểm tra đồng nhất thức khứ hồi** (điểm 0.7) — xác minh `alpha_of(epsilon(α)) ≡ α` (hoặc dạng đối ngẫu ở phía counit) sai khác tương đương chuẩn (gauge equivalence).

### `type-mismatch` {#type-mismatch}

Kiểu suy diễn được và kiểu kỳ vọng khác nhau.

1. **Thêm chuyển đổi / ép kiểu tường minh** (điểm 0.75) hoặc sửa biểu thức bao quanh.

### `unbound-name` {#unbound-name}

Định danh được trích dẫn không phân giải được trong phạm vi hiện tại.

1. **Thêm một `mount`** (điểm 0.8) — `mount <module>.{name};`.
2. **Truy vấn `verum proof-draft`** (điểm 0.5, `speculative`) để tìm các ứng viên bổ đề/chiến thuật được xếp hạng bằng lệnh `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>` (lưu ý: đoạn chú thích thô do `DefaultRepairEngine` phát ra in ra gợi ý giữ chỗ `verum proof-draft --suggest`, vốn không phải là một cờ CLI hợp lệ; xem [Phác thảo chứng minh](/vi/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Kết luận của bổ đề được áp dụng không hợp nhất với mục tiêu hiện tại.

1. **Khởi tạo bổ đề với các đối số tường minh** (điểm 0.78, `has_placeholders`) — xem `apply X with [a, b]`.
2. **Quay về `apply auto;`** (điểm 0.35, `maybe_incorrect`) — tìm kiếm SMT kết hợp (portfolio) có thể tự động giải tỏa mục tiêu.

### `tactic-open` {#tactic-open}

Chiến thuật không thể đóng mục tiêu; hãy nối chuỗi các phương án thay thế hoặc chuyển sang chứng minh thủ công.

1. **Nối chuỗi chiến lược chặt chẽ hơn** (điểm 0.55, `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Tích hợp IDE điển hình {#typical-ide-integration}

```bash
# Khi một lần chạy verify thất bại do quy tắc nhân chứng minh từ chối,
# IDE gọi ra ngoài với dữ liệu lỗi có cấu trúc và hiển thị các gợi ý
# hàng đầu dưới dạng hành động mã (code-action).
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Mỗi gợi ý mang theo một trường `doc_link` (`null` hoặc một URI tham chiếu quy tắc mang tính ký hiệu) cùng với `snippet`, `rationale`, `applicability` và `score` phục vụ việc hiển thị hành động mã trên IDE.

## Kết hợp các động cơ sửa chữa tùy chỉnh {#composing-custom-repair-engines}

Các động cơ cục bộ của dự án gắn vào song song với danh mục mặc định — bộ điều hợp sửa chữa bằng LLM, bộ điều hợp nhận thức kho MSFS, danh mục lối tắt cục bộ dự án. Bề mặt CLI giữ nguyên; các gợi ý được hợp nhất sẽ được xếp hạng lại theo điểm, nếu hòa điểm thì xét theo thứ tự nguồn.

## Phạm vi gọi lệnh {#future-integration}

`verum proof-repair` nhận tường minh `--kind` và các đầu vào có cấu trúc `--field key=value` trên dòng lệnh, đồng thời phát ra các gợi ý sửa chữa được xếp hạng ở dạng văn bản thuần hoặc JSON có phiên bản (`schema_version: 1`). Các tích hợp IDE và kịch bản tự động hóa gọi trực tiếp lệnh này bằng siêu dữ liệu lỗi trích xuất từ chẩn đoán của trình biên dịch hoặc trình kiểm chứng, thay vì chiếu tự động nội tuyến bên trong `verum verify`.

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → Phản ví dụ](/vi/docs/verification/counterexamples)** — khi SMT trả về SAT, mô hình là chi tiết lỗi; động cơ sửa chữa này là phần bổ sung *kiến thiết*.
- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** — nhiều đoạn mã sửa chữa trích dẫn lời gọi chiến thuật (`apply auto;`, `mount X;`); danh mục là nguồn chân lý cho hình dạng chiến thuật.
- **[Tham chiếu → Bảng thuật ngữ](/vi/docs/reference/glossary)** — liên kết chéo đến mô tả các mã lỗi.
