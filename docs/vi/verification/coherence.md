---
title: "Tính nhất quán vận hành (bản xem trước thư viện chuẩn VVA-6)"
sidebar_position: 20
description: "Tài liệu Verum: Tính nhất quán vận hành (bản xem trước thư viện chuẩn VVA-6)."
locale: "vi"
canonicalId: "verification/coherence"
canonicalSha256: "26eb6cd71c3339b1"
slug: "/vi/docs/verification/coherence"
---

# Tính nhất quán vận hành (bản xem trước thư viện chuẩn VVA-6, M4.E) {#operational-coherence-vva-6-stdlib-preview-m4-e}

Chương **VVA-6** thuộc Phần B của VVA đòi hỏi một quy tắc nhân quyết
định tương ứng α-cert ⟺ ε-cert (tính đối ngẫu AC/OC từ MSFS §10 +
Diakrisis 18.T₁ / 18.T₂ / 18.T₃). Quy tắc nhân đầy đủ đang bị chặn bởi
bản tiền ấn ở lớp nhân; **M4.E** cung cấp bề mặt phía thư viện chuẩn để
quy tắc nhân sẽ gắn khớp vào khi nó hoàn tất.

## Thang kiểm chứng ba chiến lược {#three-strategy-verify-ladder}

Các chiến lược `@verify(...)` tương ứng đã có mặt ở phía Rust
(`verum_ast::attr::VerificationMode`) và nay được phản chiếu trong thư
viện chuẩn Verum (`core/verify/level.vr::VerificationLevel`):

| Chiến lược | ν | Hành vi |
|---|:-:|---|
| `@verify(coherent_static)` | ω·2+3 | α-cert + khẳng định ε ký hiệu. Thời gian đa thức; ngân sách CI ≤ 60 s |
| `@verify(coherent_runtime)` | ω·2+4 | α-cert + bộ giám sát ε lúc chạy. Giới hạn theo vết; ≤ 5 phút |
| `@verify(coherent)` | ω·2+5 | Kiểm tra hai chiều α/ε (nghiêm ngặt). Thời gian mũ đơn; ≤ 30 phút |

Trước M4.E, `VerificationLevel` của thư viện chuẩn chỉ có 9 chiến lược
cơ bản; bộ ba Coherent chỉ tồn tại ở phía Rust, tạo ra sự lệch pha giữa
thư viện chuẩn và Rust. Sau M4.E, cả hai phía cùng thống nhất trên 12
biến thể (Runtime / Static / Fast / Formal / Proof / Thorough / Reliable /
Certified / **CoherentStatic / CoherentRuntime / Coherent** /
Synthesize).

Vị từ mới `requires_coherence_checker(level)` trả về `true` khi và chỉ
khi mức độ là một trong ba biến thể Coherent — được nhánh điều phối SMT
`verum_smt::coherence` dùng để định tuyến sang bộ kiểm tra tính nhất
quán vận hành thay cho danh mục (portfolio) chuẩn.

## `core/verify/coherence.vr` — bề mặt thư viện chuẩn {#core-verify-coherence-vr-stdlib-surface}

Mô-đun cung cấp:

```verum
mount core.verify.coherence;

// Bộ phân loại ba giá trị cho tương ứng α-cert ⟺ ε-cert.
public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

public type CoherenceCert is protocol {
    fn theorem_identifier(&self) -> Text;
    fn articulation_witness(&self) -> &Articulation;
    fn enactment_witness(&self) -> &Enactment;
    pure fn is_round_trip_id(&self) -> Bool;
    pure fn verdict(&self) -> CoherenceVerdict;
};

public pure fn verify_alpha_epsilon_correspondence<C: CoherenceCert>(
    cert: &C,
) -> CoherenceVerdict;

public pure fn cert_is_production_ready<C: CoherenceCert>(cert: &C) -> Bool;
```

### Các biến thể của `CoherenceVerdict` {#coherenceverdict-variants}

* **`Decidable`** — định lý tiên đề hóa hữu hạn; cả α và ε đều dừng
  trong thời gian mũ đơn theo Diakrisis 18.T₂. Đây là phán quyết mà
  `audit-reports/round-trip.json` của kho ngữ liệu kỳ vọng cho một hàng
  "sẵn sàng đưa vào sản xuất".
* **`SemiDecidable { bound }`** — tồn tại thủ tục bán quyết định nhưng
  không có cận dừng đồng nhất. Trường hợp phổ biến: phép tiên đề hóa
  khung lý thuyết trải qua một bản số bất khả đạt (inaccessible cardinal —
  Lurie HTT, Schreiber DCCT). `bound` là một văn bản trích dẫn mô tả hình
  dạng của thủ tục bán quyết định.
* **`Undecidable { reason }`** — tương ứng α-cert / ε-cert là bất khả
  quyết trong trường hợp tổng quát. Trường hợp phổ biến: các định lý MSFS
  nhận thức chồng phân loại (classifying-stack-aware) nơi bộ kiểm tra
  tương đương chuẩn là đồng đệ quy đếm được (co-RE).

### Các hàm truy cập của `CoherenceCert` {#coherencecert-accessors}

Mỗi hàm truy cập mượn chứng chỉ. Các tham chiếu tới biểu đạt và thực
thi của nó vẫn gắn liền với lần mượn đó. Cả một chứng chỉ cụ thể lẫn
một `dyn CoherenceCert` được mượn đều hỗ trợ phân loại. Các hiện thực
hóa phải giữ cho `is_round_trip_id` và `verdict` thuần túy (pure). Hàm
kiểm chứng thứ nhất trả về phán quyết đã khai báo của chứng chỉ. Kiểm
tra tính sẵn sàng sản xuất đòi hỏi cả đồng nhất thức vòng khép kín lẫn
phán quyết khả quyết.

| Hàm truy cập | Trả về | Chứng thực điều gì |
|---|---|---|
| `theorem_identifier()` | `Text` | Định danh ổn định cho định lý được chứng thực (được bộ duyệt kiểm toán dùng để đối chiếu chéo) |
| `articulation_witness()` | `&Articulation` | Phép chiếu α-cert phía AC (khung + trích dẫn) |
| `enactment_witness()` | `&Enactment` | Phép chiếu ε-cert phía DC (α được suy luận + ε) |
| `is_round_trip_id()` | `Bool` | `true` khi và chỉ khi `α(ε(α)) ≃ α` VÀ `ε(α(ε)) ≃ ε` (Diakrisis 16.T₁₀ + 108.T) |
| `verdict()` | `CoherenceVerdict` | Phân loại tính khả quyết ba giá trị |

## Thể hiện tham chiếu cụ thể {#concrete-reference-instance}

`IdentityCoherenceCert` là thể hiện lắp vào dùng ngay cho trường hợp
đồng nhất nhất quán tầm thường — các định lý có α-cert và ε-cert giống
hệt nhau (ví dụ các định lý có ε là `epsilon(α)` tự động cảm sinh theo
VVA §11.3, nơi `α(epsilon(α)) = α` là vòng khép kín tự động cảm sinh
Diakrisis 108.T):

```verum
public fn identity_coherence_cert(
    theorem_identifier: Text,
    articulation: Articulation,
    enactment: Enactment,
) -> IdentityCoherenceCert;
```

Thể hiện này luôn báo cáo `is_round_trip_id() == true` và
`verdict() == Decidable` — các thực thi tự động cảm sinh được tiên đề
hóa hữu hạn theo Diakrisis 18.T₂.

## Ghi chú kiến trúc — gắn khớp quy tắc nhân {#architectural-note-kernel-rule-docking}

Trước M4.E, các đánh dấu `@verify(coherent)` tương ứng trong kho ngữ
liệu MSFS / Diakrisis được điều phối qua `verum audit --coherent` và báo
`Status::Pending` cho mọi hàng — bề mặt kiểm toán đã có mặt trước khi
vật mang ở thư viện chuẩn ra đời. Sau M4.E:

1. Giao thức mang đã nằm đúng vị trí.
2. Mã người dùng có thể khởi tạo các thể hiện cụ thể.
3. Bộ duyệt kiểm toán có thể phân loại tính khả quyết một cách chính xác
   khi quy tắc nhân hoàn tất.

Khi quy tắc nhân đầy đủ của VVA-6 hoàn tất (phụ thuộc bản tiền ấn), hàm
thuần túy `verify_alpha_epsilon_correspondence` sẽ trở thành một phán
đoán được nhân kiểm tra lại. Trước khi có quy tắc đó, nó là bề mặt dạng
thư viện chuẩn mà bộ duyệt kiểm toán điều phối vào; sau khi có quy tắc,
nó vẫn giữ nguyên là chính hàm đó nhưng được nhân kiểm tra lại tại mọi
điểm gọi.

## `core/verify/level.vr` — mở rộng VerificationLevel {#core-verify-level-vr-extended-verificationlevel}

Enum `VerificationLevel` của thư viện chuẩn Verum đã được mở rộng từ 9
lên 12 biến thể trong M4.E:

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
    | CoherentStatic   // ν = ω·2+3  (MỚI M4.E)
    | CoherentRuntime  // ν = ω·2+4  (MỚI M4.E)
    | Coherent         // ν = ω·2+5  (MỚI M4.E)
    | Synthesize;      // ν ≤ ω·3+1
```

Mọi khối `match` trong `level.vr` đã được rà soát lại cho đầy đủ
(`parse_level`, `to_annotation`, `nu_omega_coeff`, `nu_finite_offset`,
`emits_certificate`). Vị từ mới `requires_coherence_checker` trả về `true`
cho ba biến thể Coherent:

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

`emits_certificate` cũng được cập nhật — `Coherent` giờ trả về `true`
(nó phát ra một `CoherenceCert`); `CoherentStatic` / `CoherentRuntime`
trả về `false` (chỉ có phán quyết SMT / giới hạn theo vết).

## Các bề mặt liên quan {#related-surfaces}

* **[Kiểm chứng tiệm tiến](./gradual-verification.md)** — tài liệu tham
  chiếu đầy đủ về thang 9 chiến lược (nay đã mở rộng lên 12 với các biến
  thể Coherent).
* **[`verum audit --coherent`](./actic-dual)** — bộ duyệt kiểm toán
  tính nhất quán vận hành (bên tiêu thụ `CoherenceCert`).
* **[Lớp đối ngẫu AC/OC](./actic-dual)** — các vật mang `Articulation` /
  `Enactment` trong `core.action.*` làm nền tảng cho chứng kiến hai chiều.
* **[Tọa độ MSFS](./msfs-coord)** — phép chiếu `(Framework, ν, τ)` cho
  các định lý mang các mức kiểm chứng Coherent.
