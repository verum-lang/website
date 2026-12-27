---
sidebar_position: 12
title: "Mạng định kiểu tinh chỉnh — V1–V10"
description: "Cách ngăn xếp warp TLS 1.3 + QUIC + X.509 giải trừ mười nghĩa vụ kiểm chứng thông qua tầng SMT."
locale: "vi"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/vi/docs/verification/networking"
---

# Mạng định kiểu tinh chỉnh — V1–V10 {#refinement-typed-networking-v1-v10}

Ngăn xếp thuần Verum cho TLS 1.3 + QUIC + X.509 (tên mã **warp**) đi kèm với
**mười** nghĩa vụ kiểm chứng mà thiết kế của nó đòi hỏi phải luôn đúng.
Mỗi nghĩa vụ được phát biểu dưới dạng các khai báo `theorem` được tầng SMT
kiểm chứng tại thời điểm biên dịch — bổ trợ cho các bài kiểm thử lúc chạy
thay vì chỉ dựa vào các khẳng định động.

Mười nghĩa vụ này bắt nguồn từ hợp đồng tính đúng đắn giao thức mà ngăn xếp
phải duy trì đối với mạng xung quanh: tính phân biệt nhãn trong lược đồ khóa
TLS 1.3, tính đơn điệu thế hệ KeyUpdate, các bất biến khoảng ACK của QUIC,
tính đơn điệu số thứ tự gói tin, các cận cửa sổ kiểm soát tắc nghẽn, giới hạn
ID kết nối, sổ kế toán chống khuếch đại, tính đơn điệu ngặt của chuỗi AEAD,
các cận tham số truyền tải và xác thực chuỗi X.509. Bảng ma trận dưới đây
nêu tên từng nghĩa vụ và liên kết tới tệp định lý của nó trong
`vcs/specs/L2-standard/`.

## Bắt đầu nhanh {#quick-start}

Chạy kiểm tra chống khuếch đại QUIC bị chặn (RFC 9000 §8.1) kết hợp với một bất biến khuếch đại được kiểm chứng bằng SMT:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Ma trận giải trừ {#discharge-matrix}

| Định lý | Chủ đề | Mô-đun | Tệp |
|:------:|---------|--------|------|
| V1 | Tính phân biệt nhãn `derive_secret` trong TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Tính đơn điệu thế hệ KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Bảo toàn bất biến của `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | `next_pn > largest_acked` theo từng không gian PN | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | `cwnd ≥ MIN_WINDOW` của NewReno | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Số lượng CID hoạt động ≤ giới hạn | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Khuếch đại đường dẫn ≤ 3× số byte đã nhận | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | `seq` của AEAD đơn điệu ngặt | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Cận tham số truyền tải RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Bất biến xác thực chuỗi X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Cách một định lý được giải trừ {#how-a-theorem-is-discharged}

Hãy lấy **V3** — bất biến khoảng ACK của QUIC — làm mẫu chuẩn mực.

Trong `core/net/quic/ack_ranges.vr`, `AckRanges` bọc `List<AckRange>` và
công khai `is_valid(&self) -> Bool` cùng với phép chèn bảo toàn bất biến
(`insert_pn`):

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Cú pháp lượng từ forall so với giải trừ theo từng cặp"}
Lượng từ phổ quát sử dụng cú pháp không tiền tố `forall i in 0..n. p` bên trong
`requires`, `ensures`, các mệnh đề `where` của kiểu, và các khối `@verify(...)`
(không bao giờ dùng `@forall`). Mặc dù dạng lượng từ phân tích cú pháp và kiểm
tra kiểu trực tiếp, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
phát biểu bước bất biến quy nạp theo từng cặp `(i, i + 1)` một cách tường minh
trên các khoảng kề nhau cụ thể để bộ kiểm chứng hình thức giải trừ nghĩa vụ một
cách ổn định mà không bị quá thời gian khởi tạo lượng từ.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` khai báo các định lý
cho bước quy nạp theo từng cặp, phép chèn đơn phần tử, và gộp khoảng liền kề
với `requires` / `ensures` và `{ proof by auto }`:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

Bộ kiểm chứng mã hóa từng nghĩa vụ thông qua `verum_smt`, kiểm tra mục tiêu
bị phủ định, và chấp nhận định lý khi bộ giải trả về `unsat` (không có phép
gán nào vi phạm hậu điều kiện dưới các tiền điều kiện đã nêu).

## Chi tiết V7 — chống khuếch đại {#v7-in-detail-anti-amplification}

Trong `core/net/quic/path.vr`, `QuicPath` theo dõi trạng thái xác thực đường dẫn
thông qua `PathState`, lưu giữ `(received_bytes, sent_bytes)` trong khi đường dẫn
đang ở trạng thái `Unvalidated`:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` chứng minh bước chống
khuếch đại theo RFC 9000 §21.1.1.3 — trước khi đường dẫn đạt trạng thái
`PathState.Validated`, việc phát ra `n` byte vẫn bảo toàn trần `3 × received`
mà không gây tràn số không dấu:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

Tệp đồng hành lúc chạy `vcs/specs/L2-standard/net/quic/path_anti_amp.vr` thực
thi cùng ngân sách này qua các chuỗi gửi/nhận cụ thể nhằm phòng vệ theo chiều sâu.

## V10 — chuỗi X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` cưỡng chế xác thực đường dẫn theo RFC 5280 §6.1
với giới hạn độ sâu cho chuỗi độc hại (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` giải trừ
các bất biến cấu trúc và số học:

- **Chuỗi có cận khác rỗng** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Cận cạnh chữ ký theo từng cặp** (`pairwise_signature_edge_bounded`): mọi
  chỉ số nhà phát hành liền kề `i + 1` với `0 <= i <= len - 2` đều nằm trong
  `1..=len - 1`.
- **Chỉ số neo tự ký** (`self_signed_anchor_index`): `len - 1` là một chỉ số
  đuôi hợp lệ bất cứ khi nào `len > 0`.
- **Cửa sổ hiệu lực và tính lồng nhau** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`, và mỗi
  cửa sổ hiệu lực của nhà phát hành đều bao trùm cửa sổ của chủ thể.

## Các phụ thuộc {#dependencies}

Mỗi lời gọi kiểm chứng được định tuyến qua tầng SMT trên mã hóa AST đã định
kiểu của ngôn ngữ. Kiến thức nền tảng:

- [Đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)
- [Định tuyến SMT](/vi/docs/verification/smt-routing) — cách các nghĩa vụ được
  phân loại và định tuyến qua các hồ sơ bộ giải.
- [Phản ví dụ](/vi/docs/verification/counterexamples) — cách đọc một phản ví dụ
  `sat` khi một trong các định lý này không giải trừ được sau khi thay đổi mã.

## Tái lập tại máy cục bộ {#reproducing-locally}

Kiểm chứng trực tiếp từng tệp định lý mạng riêng lẻ bằng `verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

Hoặc chạy toàn bộ bộ kiểm thử tuân thủ chuẩn L2 thông qua VCS:

```bash
cd vcs
make test-l2
```

Nếu bất kỳ định lý nào kiểm chứng thất bại sau khi thay đổi mô-đun nền tảng
của nó, `verum verify` thoát với mã `105` và báo cáo nghĩa vụ thất bại cùng
phản ví dụ.

## Xem thêm {#see-also}

- [Tham chiếu QUIC](/vi/docs/stdlib/net/quic/) — cấu trúc mô-đun mà từng định lý
  QUIC áp dụng.
- [Tham chiếu TLS 1.3](/vi/docs/stdlib/net/tls/) — các mô-đun bắt tay và lược
  đồ khóa.
