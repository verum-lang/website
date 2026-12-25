---
sidebar_position: 12
title: "Mạng định kiểu tinh chỉnh — V1–V10"
description: "Cách ngăn xếp warp TLS 1.3 + QUIC + X.509 giải trừ mười nghĩa vụ kiểm chứng thông qua tầng SMT."
locale: "vi"
canonicalId: "verification/networking"
canonicalSha256: "e31a8992e63afe61"
slug: "/vi/docs/verification/networking"
---

# Mạng định kiểu tinh chỉnh — V1–V10 {#refinement-typed-networking-v1-v10}

Ngăn xếp thuần Verum cho TLS 1.3 + QUIC + X.509 (tên mã **warp**) đi kèm với
**mười** nghĩa vụ kiểm chứng mà thiết kế của nó đòi hỏi phải luôn đúng.
Mỗi nghĩa vụ đều được gắn kiểu tinh chỉnh tại điểm gọi, nhờ đó tầng SMT giải trừ
chúng ngay tại thời điểm biên dịch — chúng không phải là khẳng định lúc chạy
(runtime assert), cũng không phải là kiểm thử đơn vị.

Mười nghĩa vụ này bắt nguồn từ hợp đồng tính đúng đắn giao thức mà ngăn xếp
phải duy trì đối với mạng xung quanh: tính hợp lệ cấu trúc của máy trạng thái
bắt tay TLS 1.3, tính đơn điệu số thứ tự gói tin QUIC, cận cửa sổ không suy biến
của cơ chế kiểm soát tắc nghẽn, sổ kế toán chống khuếch đại, tính đơn điệu ngặt
của chuỗi AEAD, các cận tham số truyền tải và xác thực chuỗi X.509. Bảng ma
trận dưới đây nêu tên từng nghĩa vụ và liên kết tới chứng minh tương ứng.

Trang này ánh xạ mỗi nghĩa vụ tới tệp định lý, kiểu mang hợp đồng, và chiến
thuật chứng minh mà bộ giải sử dụng.

## Ma trận giải trừ {#discharge-matrix}

| Định lý | Chủ đề | Tệp | Thời gian chứng minh |
|:------:|---------|------|:----------:|
| V1 | Tính phân biệt nhãn `derive_secret` trong TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | Tính đơn điệu thế hệ KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Bảo toàn bất biến của `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | `next_pn > largest_acked` theo từng không gian PN | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | `cwnd ≥ MIN_WINDOW` của NewReno | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Số lượng CID hoạt động ≤ giới hạn | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Khuếch đại đường dẫn ≤ 3× số byte đã nhận | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | `seq` của AEAD đơn điệu ngặt | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Cận các tham số truyền tải | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | Xác thực chuỗi X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Cách một định lý được giải trừ {#how-a-theorem-is-discharged}

Hãy lấy **V3** — bất biến khoảng ACK — làm mẫu chuẩn mực.

Kiểu `AckRanges` mang bất biến của nó trong một biểu thức tinh chỉnh:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // giảm ngặt, khoảng trống ≥ 2
```

:::note{title="Cú pháp lượng từ `forall` so với giải trừ theo từng cặp"}

Lượng từ phổ quát sử dụng cú pháp không tiền tố `forall i in 0..n. p` bên trong
`requires`, `ensures`, các mệnh đề `where` của kiểu, và các khối `@verify(...)`
(không bao giờ dùng `@forall`). Mặc dù dạng lượng từ phân tích cú pháp và kiểm
tra kiểu trực tiếp, `vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr`
phát biểu bước bất biến theo từng cặp `(i, i + 1)` một cách tường minh trên
các khoảng kề nhau cụ thể để bộ kiểm chứng hình thức giải trừ nghĩa vụ một cách
ổn định mà không bị quá thời gian khởi tạo lượng từ.

:::

`AckRanges.insert(pn)` mang một hậu điều kiện:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` khai báo nghĩa vụ:

```verum
@verify(formal)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` chính là vị từ `forall` mà kiểu mang theo. Bộ kiểm chứng lấy AST
của `insert` (nằm trong `core/net/quic/ack_ranges.vr`), mã hóa nó thông qua
`verum_smt::backend`, và phát sinh điều kiện kiểm chứng trên `(ranges, pn)`.
Trình biên dịch định tuyến qua chiến lược `refinement_reflection` từ
[`verification/smt-routing`](/vi/docs/verification/smt-routing) và trả về
`unsat` (phủ định của hậu điều kiện là không thỏa được), đó chính là chứng
minh cho tính hợp lệ.

## Chi tiết V7 — chống khuếch đại {#v7-in-detail-anti-amplification}

`Path` theo dõi `bytes_sent` và `bytes_received` đồng thời kiểm soát việc phát
gói ra ngoài:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 phát biểu rằng: khi đường dẫn chưa được xác thực, không lời gọi `can_send`
nào có thể trả về `Ok(_)` nếu nó đẩy `bytes_sent` vượt quá trần 3×. Bộ giải
giải trừ điều này bằng cách chứng minh phép kéo theo:
`requested ≤ 3*bytes_received - bytes_sent` (nhánh duy nhất trả về Ok).

Tệp đồng hành lúc chạy: `path_anti_amp.vr` thực thi cùng tính chất này qua hàng
chục chuỗi chèn nhằm phòng vệ theo chiều sâu để kiểm tra chéo bằng mắt thường.

## V10 — chuỗi X.509 {#v10-x-509-chain}

Đây là định lý mang tính cấu trúc nhất trong mười định lý. `VerifiedChain` mang:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Ba điều kiện con: không rỗng, mọi cạnh kề nhau có chữ ký hợp lệ, và neo nằm
trong kho tin cậy. `chain.validate(chain, &trust)` là hàm kiến thiết có kiểu
trả về là kiểu tinh chỉnh `VerifiedChain` — do đó việc gọi nó và mở gói kết quả
chính là tạo tác chứng minh.

## Các phụ thuộc {#dependencies}

Mỗi lời gọi kiểm chứng được định tuyến qua tầng SMT trên QF_AUFLIA modulo mã hóa
AST đã định kiểu của ngôn ngữ. Kiến thức nền tảng:

- [Đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)
- [Định tuyến SMT](/vi/docs/verification/smt-routing) — khi nào nên dùng SMT so
  với phản xạ tinh chỉnh hay trình thông dịch trừu tượng dự phòng.
- [Phản ví dụ](/vi/docs/verification/counterexamples) — cách đọc một lỗi `unsat`
  khi một trong các định lý này không giải trừ được sau khi thay đổi mã.

## Tái lập tại máy cục bộ {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Nếu bất kỳ định lý nào trong mười định lý chuyển sang `verify-fail` sau một
thay đổi ở mô-đun nền, thay đổi đó sẽ bị từ chối tại thời điểm biên dịch —
cùng kỷ luật như một lỗi kiểu. Cổng CI chạy từng nghĩa vụ đối chiếu với kho
mạng `warp` trên mỗi commit.

## Xem thêm {#see-also}

- [Tham chiếu QUIC](/vi/docs/stdlib/net/quic/) — cấu trúc mô-đun mà từng định lý
  áp dụng.
- [Tham chiếu TLS 1.3](/vi/docs/stdlib/net/tls/) — phía bắt tay (handshake).
