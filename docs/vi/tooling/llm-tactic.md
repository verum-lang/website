---
sidebar_position: 17
title: Giao thức chiến thuật LLM
description: "Tài liệu Verum: Giao thức chiến thuật LLM."
locale: "vi"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/vi/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Trình đề xuất chứng minh LLM fail-closed theo phong cách LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum là trình hỗ trợ chứng minh đầu tiên mà sự hỗ trợ của LLM được
đảm bảo đúng đắn *theo thiết kế* (sound *by construction*). Một LLM có thể đề xuất các chuỗi
chiến thuật cho bất kỳ mục tiêu nào, nhưng đề xuất đó **luôn được kiểm tra lại bởi
nhân chứng minh** trước khi được xác nhận. Nếu nhân chứng minh bác bỏ bất kỳ
bước nào, đề xuất bị hủy bỏ và nhật ký kiểm toán sẽ ghi nhận
sự bác bỏ đó.

LLM không bao giờ đi tắt qua nhân chứng minh. Đây là nguyên lý LCF
được tổng quát hóa: mọi biểu thức đều được nhân kiểm tra bất kể
ai hay thứ gì đã đề xuất nó.

## Bắt đầu nhanh {#quick-start}

Một mục tiêu số học đã được kiểm chứng mà bản ghi chứng minh của nó có thể được đề xuất, kiểm toán và phát lại thông qua `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Mô hình tư duy {#mental-model}

Giao thức gồm bốn thành phần:

1. **Tóm tắt mục tiêu** — một phép chiếu định kiểu của trạng thái chứng minh
   đang tập trung (tên định lý + mệnh đề + các giả thiết + các bổ đề trong
   phạm vi + lịch sử chiến thuật gần đây + các tiên đề khung trong phạm vi).
2. **Bộ điều hợp LLM** — đề xuất một chuỗi chiến thuật cho mục tiêu.
   Trả về mã mô hình + mã băm của prompt + mã băm của
   phần hoàn thành + chuỗi chiến thuật đã phân tích cú pháp.
3. **Trình kiểm tra nhân** — kiểm tra lại mọi bước được đề xuất đối với
   mục tiêu. Fail-closed: bất kỳ bước nào trình kiểm tra không thể *chứng minh* là
   đúng đắn đều bị bác bỏ.
4. **Nhật ký kiểm toán** — nhật ký sự kiện chỉ nối thêm (append-only) được khóa theo mã mô hình +
   mã băm prompt + mã băm phần hoàn thành để mọi chứng minh đều có thể tái lập
   từ nhật ký.

`verum llm-tactic propose` điều phối một vòng của giao thức
từ đầu đến cuối.

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Chạy một vòng: yêu cầu bộ điều hợp đã cấu hình đưa ra một chuỗi chiến thuật;
kiểm tra lại mọi bước qua cổng kiểm tra; xuất phán quyết. Việc truyền
`--hint <TEXT>` chạy bộ điều hợp `echo` (được gắn nhãn theo `--model`,
mặc định là `mock`); bỏ qua `--hint` sẽ chạy bộ điều hợp `mock`
với chuỗi mặc định của nó (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Một đề xuất rác:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Sự bác bỏ của nhân tạo ra mã thoát khác 0; CI tự động bắt được
điều này.)

### `audit-trail` {#audit-trail}

Đọc mọi sự kiện đã ghi từ đĩa:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Mỗi sự kiện mang **model_id + prompt_hash +
completion_hash** để chứng minh có thể tái lập được: việc chạy lại
bộ điều hợp với cùng prompt sẽ tạo ra cùng phần hoàn thành,
để nhân kiểm tra lại một cách đồng nhất.

### `models` {#models}

Liệt kê các bộ điều hợp khả dụng:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Bốn loại sự kiện {#the-four-event-kinds}

Mỗi vòng giao thức tạo ra 1–2 sự kiện kiểm toán:

| Sự kiện | Khi nào |
|---|---|
| `LlmInvoked` | Bộ điều hợp đã được truy vấn và trả về một đề xuất (bất kể kết quả của nhân). |
| `KernelAccepted` | Nhân đã kiểm tra lại thành công mọi bước. |
| `KernelRejected` | Nhân đã bác bỏ ít nhất một bước (mang theo `failed_step_index` + `reason`). |
| `ProtocolError` | Bản thân bộ điều hợp gặp lỗi (truyền tải / cấu hình / từ chối). |

Các vòng thành công phát sinh `LlmInvoked` + `KernelAccepted`. Các vòng
bị bác bỏ phát sinh `LlmInvoked` + `KernelRejected`. Lỗi từ bộ điều hợp chỉ phát sinh
`ProtocolError`.

## Hợp đồng xác thực — `verum llm-tactic propose` {#validation-contract}

| Quy tắc | Lỗi |
|---|---|
| `--theorem` rỗng | `--theorem must be non-empty` |
| `--goal` rỗng | `--goal must be non-empty` |
| `--format` không phải `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` sai định dạng (không có `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| Tên hoặc chữ ký `--lemma` rỗng | `--lemma name + signature must be non-empty` |
| `--hyp` sai định dạng (không có `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| Tên hoặc kiểu `--hyp` rỗng | `--hyp name + type must be non-empty` |
| Nhân bác bỏ đề xuất | mã thoát khác 0, `kernel rejected the LLM proposal` |

## Lưu trữ bền vững {#persistence}

Theo mặc định, nhật ký kiểm toán nằm trong bộ nhớ suốt thời gian thực thi của một
lệnh gọi `propose`. Truyền `--persist` để ghi các sự kiện xuống đĩa:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Nếu không có `--audit`, đường dẫn mặc định là
`target/.verum_cache/llm-proofs.jsonl` (tương đối so với thư mục
manifest của dự án).

## Hợp đồng fail-closed {#the-fail-closed-contract}

Bất biến định hình giao thức: **phán quyết của nhân là
có thẩm quyền tối cao**. Bất kể LLM đề xuất gì, bất kể
nhật ký kiểm toán nói gì, cách duy nhất để ghi một chuỗi chiến thuật vào
thân chứng minh của bạn là nhân phải chấp nhận mọi bước.

Điều này có nghĩa là:

- Một LLM gặp lỗi (ảo giác ra các chiến thuật không tồn tại) luôn
  tạo ra các sự kiện `KernelRejected`. Thân chứng minh không thay đổi.
- Một bộ điều hợp độc hại (cố gắng chèn `apply axiom_of_choice` để
  chứng minh `False`) không thể thành công trừ khi `axiom_of_choice` đã
  là một trích dẫn khung hợp lệ nằm trong phạm vi — và tại thời điểm đó
  người dùng chịu trách nhiệm cho sự tin cậy ấy.
- Lỗi mạng (không kết nối được LLM đám mây) tạo ra một
  sự kiện `ProtocolError`. Thân chứng minh không thay đổi; người dùng
  có thể thử lại hoặc chuyển sang bộ điều hợp khác.

Trong mọi chế độ lỗi, **nhân là nguồn chân lý duy nhất**.

### Ranh giới kiểm tra {#checking-boundary}

Trong CLI, `verum llm-tactic propose` chạy `PatternKernelChecker`
từ `verum_verification::llm_tactic`, bộ kiểm tra này xác thực phần đầu chiến thuật của từng bước
đối chiếu với danh sách chiến thuật chuẩn và xác minh rằng
mọi mục tiêu `apply NAME` đều xuất hiện trong danh sách `--lemma` được cung cấp.
Các bên tiêu thụ dạng thư viện và trình biên dịch đang giữ một
`verum_kernel::AxiomRegistry` trực tiếp có thể dùng `KernelInferChecker` để thực thi
việc phân giải `apply NAME` được nhân chứng thực đối chiếu với các tiên đề và định nghĩa đã đăng ký;
việc hoàn tất chứng minh ngữ nghĩa đầy đủ chạy thông qua
`verum verify` và `verum elaborate-proof`.

## Cục bộ so với đám mây {#local-vs-cloud}

CLI hiện cung cấp sẵn hai bộ điều hợp tham chiếu (`mock` cho
các lượt chạy kiểm thử tất định và `echo` cho các chuỗi nhập tay được truyền
qua `--hint`). Các bộ điều hợp cục bộ trên thiết bị hoặc HTTP từ xa bên ngoài
tích hợp qua cùng giao diện Rust `verum_verification::llm_tactic::LlmTacticAdapter`
và đi qua cùng bước kiểm tra lại `KernelGate` cùng việc ghi
`AuditTrail` JSONL (`model_id`, `prompt_hash`, và
`completion_hash`).

## Sử dụng trong CI {#ci-usage}

Ghim số lượng sự kiện nhật ký kiểm toán cho một kho ngữ liệu kiểm thử hồi quy để
bất kỳ suy giảm đề xuất nào trong tương lai đều lộ diện ngay lập tức:

```bash
# Sau khi ghi nhận các đề xuất bằng `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Nhật ký kiểm toán cũng là nền tảng cho **kiểm toán lịch sử
chứng minh**: người đánh giá có thể chạy `verum llm-tactic audit-trail` để
xem chính xác những bước nào đã được đề xuất bởi mô hình nào, qua đó đưa ra
các quyết định tin cậy có cơ sở về các chứng minh có sự hỗ trợ của LLM trong kho ngữ liệu.

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** — bề mặt
  bộ tổ hợp (combinator) mà mọi chiến thuật được đề xuất phải tuân thủ.
- **[Soạn thảo chứng minh](/vi/docs/tooling/proof-drafting)** — luồng gợi ý
  xếp hạng không dùng LLM; hữu ích cho bảng di chuột IDE nơi bạn
  không muốn có mô hình tham gia vào vòng lặp.
- **[Sửa chữa chứng minh](/vi/docs/tooling/proof-repair)** — khi nhân
  bác bỏ, hãy yêu cầu công cụ sửa chữa đưa ra các bản sửa có cấu trúc được xếp hạng.
- **[Kiểm chứng → phản ví dụ](/vi/docs/verification/counterexamples)**
  — khi SMT trả về SAT ở một bước bị nhân bác bỏ, mô hình chính là
  chi tiết lỗi.
