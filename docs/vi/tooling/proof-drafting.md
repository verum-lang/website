---
sidebar_position: 12
title: Soạn thảo chứng minh
description: "Tài liệu Verum: Soạn thảo chứng minh."
locale: "vi"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/vi/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Soạn thảo chứng minh không ma sát {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` là giao diện IDE / REPL / CI cho **động cơ gợi ý chiến thuật được xếp hạng** của Verum. Khi nhận một tên định lý + mô tả mục tiêu đang tập trung + danh sách các bổ đề khả dụng, công cụ phát ra danh sách các gợi ý chiến thuật cho bước tiếp theo được xếp hạng kèm lý giải, điểm số và phân loại — chính xác là dữ liệu mà IDE hiển thị khi bạn di chuột qua một mục tiêu chứng minh đang mở.

## Bắt đầu nhanh {#quick-start}

Một tệp chạy được với một bổ đề bị chặn và định lý có các mục tiêu đang mở có thể đưa trực tiếp vào `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Mô hình tư duy {#mental-model}

Một trạng thái chứng minh đang tập trung bao gồm:

- Một **mục tiêu** (`goal`) — mệnh đề bạn đang cố gắng chứng minh ngay lúc này.
- Một **tên định lý** (`theorem name`) — chủ sở hữu của phần thân chứng minh, được dùng để quy kết chẩn đoán.
- Một tập các **bổ đề khả dụng** trong phạm vi, mỗi bổ đề có tên, chữ ký và nguồn gốc (`core` / `corpus` / cục bộ dự án).

Động cơ gợi ý ánh xạ trạng thái này thành một danh sách **gợi ý** được xếp hạng. Mỗi gợi ý mang theo:

- `snippet` — đoạn lời gọi chiến thuật có thể chèn trực tiếp (ví dụ: `apply succ_pos`).
- `rationale` — lý giải ngắn gọn trên một dòng.
- `score` — độ khả dĩ trong khoảng `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI đóng vai trò là tầng truyền tải: trình soạn thảo / kịch bản build / shell của bạn gọi ra ngoài và đọc đầu ra có cấu trúc. Các gợi ý tương tự cũng xuất hiện trong bảng di chuột của IDE, danh sách hành động mã (code-action) và các mục tự động hoàn thành.

## Lệnh con {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Cờ `--lemma` có thể lặp lại và sử dụng `:::` làm dấu phân cách đa thành phần (được chọn để tránh xung đột với định danh, kiểu và mọi siêu ký tự shell phổ biến):

```text
--lemma name:::signature[:::lineage]

  name      — định danh ổn định (tên bạn sẽ trích dẫn qua `apply name`)
  signature — biểu diễn in đẹp của kiểu / mệnh đề
  lineage   — thẻ nguồn gốc, mặc định là "corpus" nếu vắng mặt
```

Ví dụ:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` cắt bớt danh sách đã xếp hạng (mặc định 5). `--format json` phát ra payload có cấu trúc phù hợp để tích hợp IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Giao ước xếp hạng {#ranking-contract}

Động cơ mặc định tuân theo ba quy tắc:

1. **Hợp nhất trực tiếp luôn thắng.** Một bổ đề có kết luận khớp cấu trúc với mục tiêu sẽ đạt điểm 1.0 và được xếp hạng đầu tiên.
2. **Mục tiêu dạng Π đề xuất `intro`.** Khi mục tiêu là một lượng từ hoặc phép kéo theo, động cơ đưa ra bước điều hướng tương ứng (`intro h`, `witness e`, v.v.) ở mức điểm ≥ 0.6.
3. **Luôn cung cấp phương án dự phòng.** Ngay cả khi không có khớp trực tiếp nào, động cơ vẫn phát ra các ứng viên chiến thuật dự phòng (`apply auto;` ở mức 0.20, `apply lia;` ở mức 0.18 và `apply decide;` ở mức 0.16) để người dùng không bao giờ nhận phải danh sách trống.

Các gợi ý có điểm bằng 0 được lọc bỏ: các bổ đề có chữ ký không chia sẻ bất kỳ phần tử cấu trúc nào với mục tiêu sẽ bị loại bỏ (không làm rối danh sách bằng `apply unrelated_lemma;`).

## Giao ước kiểm tra hợp lệ — `verum proof-draft` {#validation-contract}

Trình xử lý kiểm tra đầu vào ngay từ đầu và đưa ra các lỗi có thể hành động được:

| Quy tắc | Thông báo lỗi |
|---|---|
| `--theorem` rỗng | `--theorem must be non-empty` |
| `--goal` rỗng | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` không phải `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` sai định dạng (không có `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` có `name` rỗng | `--lemma name component must be non-empty` |
| `--lemma` có `signature` rỗng | `--lemma signature component must be non-empty` |

Mỗi quy tắc tạo ra mã thoát khác 0 để các pipeline CI có thể dựa vào giao ước này.

## Tích hợp IDE điển hình {#typical-ide-integration}

Một vòng lặp shell đơn giản được gọi từ hook "hiển thị gợi ý" của bất kỳ trình soạn thảo nào:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Việc lưu đệm theo từng IDE là trách nhiệm của phía sử dụng; bản thân CLI là phi trạng thái (stateless).

## Sử dụng gợi ý trong chứng minh của bạn {#using-suggestions-in-your-proofs}

Khi IDE trả về danh sách đã xếp hạng, quy trình làm việc tự nhiên là áp dụng gợi ý hàng đầu vào phần thân chứng minh đang mở và lặp lại:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // gợi ý #1: apply succ_pos;
        apply succ_pos
    };
```

Nếu gợi ý #1 chưa đóng được mục tiêu, động cơ đã chạy trên trạng thái **ban đầu** — hãy gọi lại `verum proof-draft` trên mục tiêu mới mà chứng minh bộ phận vừa tạo ra. Hầu hết các tích hợp IDE tự động làm mới sau mỗi lần nhấn phím.

## Kết hợp các động cơ gợi ý tùy chỉnh {#composing-custom-suggestion-engines}

CLI `verum proof-draft` chạy `DefaultSuggestionEngine`. Các tích hợp thư viện và IDE có thể triển khai và kết hợp thêm các backend `verum_verification::proof_drafting::SuggestionEngine` — chẳng hạn như bộ điều hợp đề xuất hoặc bộ khớp mờ tìm kiếm kho chứng minh — hợp nhất và xếp hạng lại các danh sách `Suggestion` theo điểm trước khi trình bày cho người dùng.

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** — bề mặt bộ tổ hợp nền tảng mà mọi gợi ý đều được xây dựng từ đó.
- **[Sửa chữa chứng minh](/vi/docs/tooling/proof-repair)** — khi một mục tiêu *thất bại*, hãy yêu cầu động cơ sửa chữa cung cấp các bản sửa có cấu trúc được xếp hạng.
- **[Kiểm chứng → DSL chiến thuật](/vi/docs/verification/tactic-dsl)** — cú pháp kịch bản chứng minh mà các gợi ý biên dịch thành.
- **[Kiểm chứng → Chứng minh](/vi/docs/verification/proofs)** — văn phạm đầy đủ của thân chứng minh và mô hình thực thi.
