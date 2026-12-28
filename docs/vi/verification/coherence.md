---
title: "Tính nhất quán vận hành (bề mặt thư viện chuẩn VVA-6)"
sidebar_position: 20
description: "Vật mang thư viện chuẩn, phán quyết khả quyết ba giá trị và các mức kiểm chứng cho tính nhất quán vận hành alpha-cert / epsilon-cert."
locale: "vi"
canonicalId: "verification/coherence"
canonicalSha256: "907b665d379d99b5"
slug: "/vi/docs/verification/coherence"
---

# Tính nhất quán vận hành (bề mặt thư viện chuẩn VVA-6) {#operational-coherence-vva-6-stdlib-surface}

Chương **VVA-6** thuộc Phần B của VVA quy định một kỷ luật nhất quán vận
hành liên hệ giữa α-chứng chỉ và ε-chứng chỉ (tính đối ngẫu AC/OC từ MSFS §10
và Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Trong khi quy tắc quyết định đầy đủ ở
mức nhân vẫn đang chờ hoàn thiện, thư viện chuẩn cung cấp giao thức vật mang
định kiểu, biểu diễn chứng kiến khứ hồi, phán quyết khả quyết ba giá trị và
bề mặt mức kiểm chứng mà cả mã người dùng lẫn bộ duyệt kiểm toán cùng tiêu thụ.

## Bắt đầu nhanh {#quick-start}

Chứng minh một hậu điều kiện nhiều mệnh đề (`result >= a`, `result >= b`, `result >= 0`)
dưới `@verify(formal)` để cùng một hợp đồng được giải quyết nhất quán qua các chiến lược
kiểm chứng:

```verum
@verify(formal)
fn max_non_neg(a: Int, b: Int) -> Int
    where ensures result >= a,
          ensures result >= b,
          ensures result >= 0
{
    let m = if a >= b { a } else { b };
    if m < 0 { 0 } else { m }
}

fn main() {
    assert_eq(max_non_neg(-5, -2), 0);
    assert_eq(max_non_neg(3, 9), 9);
    print(f"coherence ok: {max_non_neg(3, 9)}");
}
```

## Các chiến lược nhất quán trên thang kiểm chứng {#coherent-strategies-on-the-verification-ladder}

Ba chiến lược nhất quán vận hành được dùng chung giữa AST của
trình biên dịch (`verum_ast::attr::VerificationMode`) và trong thư viện chuẩn
(`core.verify.level.VerificationLevel`):

| Chiến lược | ν | Hành vi |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + khẳng định ε ký hiệu. Thời gian đa thức; ngân sách CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + bộ giám sát ε lúc chạy. Giới hạn theo vết; ≤ 5 phút |
| `@verify(coherent)` | ω·2+5 | Kiểm tra hai chiều α/ε (nghiêm ngặt). Thời gian mũ đơn; ≤ 30 phút |

`core.verify.level.VerificationLevel` công khai 12 biến thể (`Runtime`, `Static`,
`Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`,
`CoherentStatic`, `CoherentRuntime`, `Coherent`, `Synthesize`), trong khi
`verum_ast::attr::VerificationMode` của AST trình biên dịch định nghĩa 14 biến thể
(12 biến thể trên cộng thêm `ComplexityTyped` cho `@verify(complexity_typed)` và `Assume` cho
`@verify(assume)`).

Vị từ `requires_coherence_checker(level)` trả về `true` khi và chỉ khi `level`
là một trong ba biến thể Coherent, cho phép bộ điều phối kiểm chứng phân biệt
các nghĩa vụ nhất quán vận hành khỏi danh mục (portfolio) SMT chuẩn.

## `core/verify/coherence.vr` — bề mặt thư viện chuẩn {#core-verify-coherence-vr-stdlib-surface}

Mô-đun `core.verify.coherence` xuất khẩu chứng kiến khứ hồi, bộ phân loại
phán quyết, giao thức vật mang hai chiều, các phép chiếu trợ giúp và thể hiện
tham chiếu đồng nhất:

```verum
mount core.verify.coherence;

// Chứng kiến kiến thiết cho đồng nhất thức khứ hồi Diakrisis 108.T
// α → ε(α) → α(ε(α)) ≃ α và đối ngẫu ε → α(ε) → ε(α(ε)) ≃ ε.
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

// Bộ phân loại ba giá trị cho tương ứng α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public pure fn coherence_verdict_is_decidable(v: CoherenceVerdict) -> Bool;
public pure fn coherence_verdict_tag(v: CoherenceVerdict) -> Text;

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn round_trip_witness(&self) -> Maybe<RoundTripWitness>;
    pure fn is_round_trip_id(&self) -> Bool {
        self.round_trip_witness() is Maybe.Some(_)
    }
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

`CoherenceVerdict` cũng triển khai `PartialEq`, `Eq`, `Display`, và `Debug`.

### Các biến thể của `RoundTripWitness` {#roundtripwitness-variants}

* **`RoundTripWitness.Identity`** — chứng kiến đồng nhất kiến thiết tầm
  thường khi α-cert và ε-cert trùng nhau theo cấu tạo (ví dụ, các thực thi
  `epsilon(α)` tự động cảm sinh).
* **`RoundTripWitness.Explicit { alpha_tag, epsilon_tag }`** — chứng kiến tường
  minh mang cặp thẻ biểu đạt và thực thi xác lập sự tương đương khứ hồi.

### Các biến thể của `CoherenceVerdict` {#coherenceverdict-variants}

* **`CoherenceVerdict.Decidable`** — định lý tiên đề hóa hữu hạn; cả α và ε đều
  dừng trong thời gian mũ đơn theo Diakrisis 18.T₂. Đây là phán quyết kỳ vọng
  cho một hàng nhất quán sẵn sàng đưa vào sản xuất.
* **`CoherenceVerdict.SemiDecidable { bound }`** — tồn tại thủ tục bán quyết
  định nhưng không có cận dừng đồng nhất (ví dụ, phép tiên đề hóa khung lý
  thuyết trải qua một bản số bất khả đạt như Lurie HTT hoặc Schreiber DCCT).
  `bound` mang văn bản trích dẫn mô tả hình dạng thủ tục bán quyết định.
* **`CoherenceVerdict.Undecidable { reason }`** — tương ứng α-cert / ε-cert là
  bất khả quyết trong trường hợp tổng quát (ví dụ, các định lý MSFS nhận thức
  chồng phân loại nơi bộ kiểm tra tương đương chuẩn là co-RE).

`coherence_verdict_is_decidable` chỉ trả về `true` cho
`CoherenceVerdict.Decidable`. `coherence_verdict_tag` kết xuất `"Decidable"`,
`"SemiDecidable"`, hoặc `"Undecidable"` cho đầu ra kiểm toán có cấu trúc.

### Các hàm truy cập của `CoherenceCert` {#coherencecert-accessors}

Mỗi hàm truy cập mượn chứng chỉ; các tham chiếu tới biểu đạt và thực thi của
nó vẫn gắn liền với lần mượn đó. Cả chứng chỉ cụ thể lẫn giá trị
`dyn CoherenceCert` được mượn đều hỗ trợ phân loại. Các triển khai phải giữ
cho `round_trip_witness`, `is_round_trip_id`, và `verdict` thuần túy (pure).

`verify_alpha_epsilon_correspondence` trả về phán quyết đã khai báo của chứng
chỉ, và `cert_is_production_ready` đòi hỏi cả một chứng kiến khứ hồi hiện diện
(`is_round_trip_id()`) lẫn một phán quyết `CoherenceVerdict.Decidable`.

| Hàm truy cập | Trả về | Chứng thực điều gì |
|---|---|---|
| `theorem_identifier()` | `Text` | Định danh ổn định cho định lý được chứng thực (được bộ duyệt kiểm toán dùng để đối chiếu chéo) |
| `articulation_witness()` | `&Articulation` | Phép chiếu α-cert phía AC (khung + trích dẫn) |
| `enactment_witness()` | `&Enactment` | Phép chiếu ε-cert phía DC (α được suy luận + ε) |
| `round_trip_witness()` | `Maybe<RoundTripWitness>` | Chứng kiến kiến thiết cho `α(ε(α)) ≃ α` và `ε(α(ε)) ≃ ε`; `Maybe.None` khi chưa xác lập chứng kiến khứ hồi |
| `is_round_trip_id()` | `Bool` | Truy vấn suy dẫn: `true` khi và chỉ khi `round_trip_witness()` là `Maybe.Some(_)` |
| `verdict()` | `CoherenceVerdict` | Phân loại tính khả quyết ba giá trị |

## Thể hiện tham chiếu cụ thể {#concrete-reference-instance}

`IdentityCoherenceCert` là thể hiện lắp vào dùng ngay cho trường hợp
đồng nhất nhất quán tầm thường — các định lý có α-cert và ε-cert trùng nhau
(ví dụ các định lý có ε là `epsilon(α)` tự động cảm sinh theo VVA §11.3, nơi
`α(epsilon(α)) = α` là vòng khép kín tự động cảm sinh Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

`IdentityCoherenceCert` trả về `Maybe.Some(RoundTripWitness.Identity)` từ
`round_trip_witness()`, `true` từ `is_round_trip_id()`, và
`CoherenceVerdict.Decidable` từ `verdict()`.

## Bộ duyệt kiểm toán và ranh giới quy tắc nhân {#audit-walker-and-kernel-rule-boundary}

`verum audit --coherent` (và `--format json`) quét các khai báo dự án để tìm
chú thích `@verify(coherent)`, `@verify(coherent_static)`, và
`@verify(coherent_runtime)`. Trong khi quy tắc tương ứng hai chiều ở mức nhân
vẫn đang chờ hoàn thiện, bộ duyệt kiểm toán liệt kê từng khai báo khớp với
`"status": "Pending"`:

```bash
verum audit --coherent
verum audit --coherent --format json
```

Mã người dùng có thể khởi tạo các thể hiện `CoherenceCert` cụ thể thông qua
`core.verify.coherence` ngay hôm nay, và `verify_alpha_epsilon_correspondence`
cung cấp chữ ký điểm gọi ổn định để bước kiểm tra tương ứng do nhân kiểm tra
lại gắn khớp vào.

## `core/verify/level.vr` — `VerificationLevel` {#core-verify-level-vr-verificationlevel}

`core.verify.level.VerificationLevel` cung cấp đầy đủ 12 chiến lược kiểm chứng
theo thứ tự số thứ tự ν đơn điệu:

```verum
public type VerificationLevel is
    | Runtime          // ν = 0
    | Static           // ν = 1
    | Fast             // ν = 2
    | Formal           // ν = ω
    | Proof            // ν = ω+1
    | Thorough         // ν = ω·2
    | Reliable         // ν = ω·2+1
    | Certified        // ν = ω·2+2
    | CoherentStatic   // ν = ω·2+3
    | CoherentRuntime  // ν = ω·2+4
    | Coherent         // ν = ω·2+5
    | Synthesize;      // ν ≤ ω·3+1
```

Mọi hàm trợ giúp phép chiếu trong `core/verify/level.vr` (`parse_level`,
`to_annotation`, `nu_omega_coeff`, `nu_finite_offset`, `nu_render`,
`requires_smt`, `allows_runtime_fallback`, `emits_certificate`,
`requires_coherence_checker`, và `is_stricter_than`) đều xử lý đầy đủ 12 biến
thể:

```verum
public fn requires_coherence_checker(level: VerificationLevel) -> Bool {
    match level {
        VerificationLevel.CoherentStatic  => true,
        VerificationLevel.CoherentRuntime => true,
        VerificationLevel.Coherent        => true,
        _                                 => false,
    }
}
```

Trong `emits_certificate`:

* `VerificationLevel.Coherent` trả về `true` (phát ra một chứng kiến hai chiều
  `CoherenceCert`).
* `VerificationLevel.CoherentStatic` và `VerificationLevel.CoherentRuntime` trả
  về `false` (chỉ có phán quyết SMT ký hiệu hoặc giám sát giới hạn theo vết lúc
  chạy).

## Các bề mặt liên quan {#related-surfaces}

* **[Kiểm chứng tiệm tiến](./gradual-verification.md)** — tài liệu tham chiếu
  thang chiến lược kiểm chứng đầy đủ bao gồm các biến thể Coherent.
* **[Giao thức kiểm toán](../architecture-types/audit-protocol.md)** — danh mục
  các cổng `verum audit` bao gồm `verum audit --coherent`.
* **[Lớp đối ngẫu AC/OC](./actic-dual.md)** — các vật mang `Articulation` /
  `Enactment` trong `core.action.*` làm nền tảng cho chứng kiến hai chiều.
* **[Tọa độ MSFS](./msfs-coord.md)** — phép chiếu `(Framework, ν, τ)` cho các
  định lý mang các mức kiểm chứng Coherent.
