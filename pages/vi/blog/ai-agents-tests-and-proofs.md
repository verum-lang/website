---
id: "page:/vi/blog/ai-agents-tests-and-proofs"
slug: "/vi/blog/ai-agents-tests-and-proofs"
title: "Xem xét một bản vá AI vượt qua mọi trường hợp đầu vào"
description: "Cả tám câu lệnh khẳng định đều đạt sau một chỉnh sửa nhánh. Thử làm hỏng một câu lệnh khẳng định và chứng minh vẫn đạt. Tái hiện cả hai kết quả trong Verum."
publishedAt: "2026-10-28"
authors: ["Verum Team"]
cover: { src: "/img/blog/ai-agents-tests-and-proofs.svg", width: 960, height: 540 }
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "vi"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# Xem xét một bản vá AI vượt qua mọi trường hợp đầu vào {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Blog Kỹ thuật Verum](/vi/blog) · 3 / 3 · *Xuất bản 2026-10-28 · Verum Team*

Hãy thử bài tập xem xét mã nguồn này với một tác nhân lập trình. Hỏi xem liệu có an toàn khi đơn giản hóa `if ready && requested` thành `if requested` hay không. Lập luận hiển nhiên ủng hộ việc này là một hàm trợ giúp đã kiểm tra `ready` khi tính toán kết quả, và các bài kiểm thử đã bao phủ mọi tổ hợp của ba đầu vào Boolean.

Trong ví dụ bên dưới, chương trình sau khi chỉnh sửa thực sự vượt qua cả tám câu lệnh khẳng định. Trình kiểm chứng phát hiện một lời gọi vi phạm hợp đồng của hàm trợ giúp đối với hai trong số các đầu vào đó. Chúng ta có thể tái hiện cả hai kết quả, sau đó đảo ngược thí nghiệm bằng cách chỉ làm hỏng một câu lệnh khẳng định.

## Một bảng giá trị trả về đầy đủ {#the-feedback-loop-can-validate-its-own-misunderstanding}

Lưu [ví dụ Verum này](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr) dưới tên `contracted_transition.vr`. Điểm vào chương trình thực thi mỗi đầu vào của `publish` một lần. Việc xuất bản ở đây chỉ là một quyết định Boolean. Không có thông điệp nào rời khỏi tiến trình.

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

Chạy riêng lẻ ba lệnh sau để lỗi ở một lệnh không che khuất kết quả tiếp theo.

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

Chương trình in ra `contracted-transition: all input cases passed`. [Báo cáo kiểm chứng](/vi/docs/architecture/verification-pipeline) cho thấy ba hàm đã được chứng minh và `main: no obligations`. Hãy lưu ý dòng cuối cùng đó.

## Loại bỏ một điều kiện canh giữ {#more-execution-is-not-necessarily-more-discrimination}

Chỉ thực hiện thay đổi này trong `publish` và lặp lại cả ba lệnh.

```diff
-    if ready && requested {
+    if requested {
```

`check` thành công. Trình thông dịch in ra chính xác cùng một thông điệp. Trong báo cáo kiểm chứng, `finish` và `checked_finish` vẫn đạt. Lỗi nằm ở `publish`.

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

Tại sao `accepted` lại thiếu trong phản ví dụ của một hàm có ba tham số? Hãy thay thế hai giá trị mà trình kiểm chứng cung cấp cho chúng ta.

| `accepted` | Nhánh gốc | Nhánh đã sửa | Cả hai trả về |
|---|---|---|---|
| `false` | Bỏ qua lời gọi | `checked_finish(false, false)` | `false` |
| `true` | Bỏ qua lời gọi | `checked_finish(false, true)` | `false` |

Cả hai lời gọi đều vi phạm `requires ready` trước khi giá trị của `accepted` kịp phát huy tác dụng. Trong lần chạy của trình thông dịch, việc đánh giá `ready && accepted` trong `finish` vẫn tạo ra `false`. Đó chính xác là điều mà câu lệnh khẳng định thứ ba và thứ tư kỳ vọng. Việc thêm nhiều hàng hơn vào bảng này cũng không thể phân biệt hai nhánh.

Điều gì xảy ra nếu tác nhân xóa `requires ready` khỏi cả hai hàm trợ giúp? Việc đó làm thay đổi những gì mọi bên gọi có thể làm. Nó cũng tạo ra một nghĩa vụ mới. Đối với `finish(false, true)`, thân hàm trả về `false` trong khi `ensures result == accepted` đòi hỏi `true`. Mọi thay đổi đối với hợp đồng đều cần được xem xét riêng.

## Thay vào đó, làm hỏng bài kiểm thử {#the-evaluator-itself-can-be-wrong}

Khôi phục lại nhánh gốc. Chỉ thay đổi câu lệnh khẳng định cuối cùng trong `main`.

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

Lần này trình thông dịch dừng lại ở câu lệnh khẳng định đó. Trình kiểm chứng vẫn báo cáo ba hàm đã được chứng minh và `main: no obligations`. Câu lệnh khẳng định đang yêu cầu một đáp án sai. Không có hợp đồng nào trên ba hàm bị thay đổi.

Dưới đây là các kết quả đặt cạnh nhau. Mỗi chỉnh sửa đều bắt đầu từ tệp gốc.

| Mã nguồn | `check` | `run --interp` | `verify` |
|---|---|---|---|
| Bản gốc | Đạt | Cả tám đều đạt | Ba hàm được chứng minh |
| Xóa `ready &&` | Đạt | Cả tám đều đạt | Lỗi tiền điều kiện lời gọi trong `publish` |
| Đảo ngược câu lệnh khẳng định cuối | Đạt | Câu lệnh khẳng định thất bại trong `main` | Ba hàm được chứng minh |

Hai chỉnh sửa nhỏ này kiểm thử chính quy trình xem xét mã nguồn. Nếu hệ thống tự động hóa của bạn chấp nhận một trong hai chỉnh sửa đó, bạn có thể xác định được quan sát nào đã bị bỏ sót.

## Kiểm tra bằng chứng cho một khai báo đơn lẻ {#the-verum-workflow-we-want-to-make-ordinary}

Có một cách thứ hai để kiểm tra lời gọi này. Cách này cần `jq` và [trình xử lý phát lại mã nguồn gốc](/vi/docs/tooling/native-proof-replay) riêng biệt. Hãy chạy khối lệnh sau trong một thư mục riêng cho từng phiên bản của `contracted_transition.vr` để giữ lại cả ba báo cáo.

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

Đối với tệp gốc, kết quả là `verified` với `accepted` mang giá trị `true`. Hàm được chọn có tám trường hợp đầu vào. Báo cáo liệt kê năm nghĩa vụ. Ba trong số đó là các mục `function_contract`. Hai mục `body_call` mô tả các lời gọi từ `publish` đến `checked_finish` và từ `checked_finish` đến `finish`. Đây là hai vị trí gọi trong mã nguồn. Hai hàng trong bảng của chúng ta là các đầu vào khác nhau đi tới cùng một vị trí gọi.

Nhánh đã thay đổi trả về `rejected`, `accepted` mang giá trị `false` và mã chẩn đoán `type_mismatch`. Thông báo nêu tên nghĩa vụ `BodyCall` trong `publish`. Mã nguồn đã vượt qua `verum check` trước đó. Sự không khớp ở đây phát sinh trong khi trình kiểm tra gốc đang kiểm tra một chứng minh.

Tệp có câu lệnh khẳng định bị đảo ngược vẫn trả về `verified`. Hãy xem `source.sha256` và `source.span.sha256` trong các báo cáo đầy đủ. Mã băm của tệp đã thay đổi, trong khi mã băm của khai báo được chọn vẫn giữ nguyên. `main` gọi `publish`. Việc kiểm tra `publish` và các hàm trợ giúp mà nó chạm tới không kiểm tra các kỳ vọng của bên gọi nó.

## Cần yêu cầu gì từ một tác nhân {#what-exists-and-what-remains-to-build}

Cả ba tiến trình xử lý đều thoát với mã 0, bao gồm cả tiến trình đã từ chối chứng minh. Hãy lưu giữ yêu cầu và toàn bộ phản hồi cùng với mã nguồn chính xác, danh tính công cụ và trạng thái thoát. Kiểm tra khai báo được chọn và phán quyết. Nếu một bài kiểm thử phủ định nhằm mục đích phơi bày một lời gọi sai, hãy yêu cầu chẩn đoán cho chính lời gọi đó. Cú pháp không được hỗ trợ hoặc giới hạn tài nguyên sẽ khiến thí nghiệm chưa có lời giải.

Đối với bản vá này, hãy yêu cầu tác nhân chứng minh cách điều kiện canh giữ thiết lập `ready` tại vị trí gọi. Điều kiện canh giữ ban đầu làm được điều đó. Phương án thay thế được đề xuất thì không thể. Chỉ cần một trong hai hàng ở bảng trên là đủ để giải thích lý do tại sao bản vá phải bị từ chối mặc dù mọi giá trị trả về đều khớp.

[Ví dụ về cổng](/vi/blog/verum-examined) kiểm thử xem một hợp đồng có nắm bắt được toàn bộ yêu cầu hay không. [Ví dụ về khôi phục](/vi/blog/architecture-as-types) minh họa cách hai lần thử lại có thể tạo ra cùng một số phiên bản bằng cách thực hiện các công việc khác nhau.
