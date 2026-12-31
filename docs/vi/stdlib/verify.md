---
sidebar_position: 32
title: "Kiểm chứng (verify)"
description: "Các mức độ kiểm chứng tiệm tiến, điều phối chính sách thử nghiệm chứng minh, kiểm tra phong bì chứng chỉ, chứng chỉ nhất quán AC/OC và danh mục tính đúng đắn của nhân."
status: partial
status_detail: "Các bài kiểm thử tuân thủ trên trình thông dịch đã đạt trên toàn bộ core-tests/verify/{level, attempt, certificate, coherence}, core-tests/verify/kernel_soundness/{judgment, model, rules, theorem, theorems} và core-tests/verify/kernel_v0/{context, core_term, judgment, soundness, rules/*, lemmas/*}, bao phủ cả mười hai biến thể VerificationLevel, điều phối chính sách ProofAttempt, thẩm định CertificateSummary, chứng chỉ nhất quán AC/OC, lược đồ tính đúng đắn nhân trừu tượng cùng các hạng từ, dẫn xuất, quy tắc định kiểu và hàm trợ giúp bổ đề giải trừ của kernel_v0 khởi thủy. Các mô-đun tiên đề giải trừ nhân và độ tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/verify"
canonicalSha256: "02c8947f3f10c25f"
slug: "/vi/docs/stdlib/verify"
---

# `core.verify` — Chính sách kiểm chứng, chứng chỉ và danh mục tính đúng đắn {#core-verify-verification-policy-certificates-and-soundness-inventories}

`core.verify` là mô-đun thư viện chuẩn ở Vành 4 (`language-services` trong
`core/rings.toml`) đồng hành cùng đường ống kiểm chứng do trình biên dịch Verum
sở hữu. Mô-đun này tách rạch ròi thành hai bề mặt:

1. **Bề mặt chính sách và chứng chỉ hướng tới người dùng** — được tái xuất tại
   gốc bao `core.verify.*`:
   - `core.verify.level`: thang kiểm chứng tiệm tiến 12 mức, phép chiếu
     thứ tự và các vị từ năng lực.
   - `core.verify.attempt`: điều phối chính sách `ProofAttempt` và
     `VerificationOutcome` khớp với bảng lược bỏ kiểm tra của trình biên dịch.
   - `core.verify.certificate`: kiểm tra phong bì `CertificateSummary` chỉ đọc
     và thẩm định lược đồ.
   - `core.verify.coherence`: các chứng chỉ nhất quán vận hành $\alpha$-cert $\iff$ $\varepsilon$-cert
     (`CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`,
     `IdentityCoherenceCert`).
2. **Bề mặt siêu lý thuyết và chứng thực tính đúng đắn** — được `mount` tường
   minh theo đường dẫn đầy đủ để không gian tên hướng người dùng luôn gọn gàng:
   - `core.verify.kernel_soundness`: danh mục lược đồ nhân trừu tượng 38 quy tắc.
   - `core.verify.kernel_v0`: mô hình Calculus of Constructions (CoC) khởi thủy
     và bảng kiểm toán 10 quy tắc.
   - `core.verify.kernel_self_soundness`: các tiên đề giải trừ tháp phản chiếu
     vị từ tính (predicative reflection-tower).
   - `core.verify.codegen_soundness`: sáu tiên đề giải trừ mô phỏng lượt sinh mã
     của trình biên dịch.
   - `core.verify.separation_soundness`: tiên đề giải trừ căn chỉnh bề mặt
     logic tách (separation logic).

## Chọn mô-đun kiểm chứng {#choosing-a-verification-module}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Phân tích cú pháp, so sánh và hiển thị 12 mức kiểm chứng tiệm tiến (`Runtime`..`Synthesize`) | `VerificationLevel`, `parse_level`, `nu_render`, `is_stricter_than` | `core.verify.level` (tái xuất tại `core.verify`) |
| Đánh giá chính sách lược bỏ kiểm tra cho một `ProofAttempt` đối chiếu với mức mục tiêu | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt`, `requires_runtime_check` | `core.verify.attempt` (tái xuất tại `core.verify`) |
| Kiểm tra và thẩm định lược đồ cho các phong bì chứng chỉ chứng minh được phát ra | `CertificateSummary`, `validate_schema`, `CERTIFICATE_SCHEMA_VERSION_MAX` | `core.verify.certificate` (tái xuất tại `core.verify`) |
| Xác minh các chứng nhân nhất quán vận hành α-cert ⟺ ε-cert | `CoherenceCert`, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` | `core.verify.coherence` (tái xuất tại `core.verify`) |
| Kiểm toán danh mục quy tắc nhân, hạng từ CoC khởi thủy hoặc các tiên đề giải trừ | `kernel_soundness`, `kernel_v0`, `kernel_self_soundness`, `codegen_soundness`, `separation_soundness` | Các mô-đun con `core.verify.*` theo đường dẫn đầy đủ |
| Trực tiếp soạn định lý hình thức, hạng từ chứng minh hoặc các bộ tổ hợp logic | [`core.proof`](./proof) hoặc [`core.logic`](./logic) | Các mô-đun phương pháp hình thức cùng cấp |

## Ánh xạ mức độ với thuộc tính và chế độ CLI {#level-attribute-mapping}

| Chú thích `@verify(...)` | `core.verify.level.VerificationLevel` | `verum verify --mode` | Đảm bảo |
|---|---|---|---|
| `@verify(runtime)` | `Runtime` | `runtime` | Chỉ kiểm tra khẳng định tại thời điểm chạy |
| `@verify(static)` | `Static` | `proof` | Giải trừ cú pháp / luồng dữ liệu nhanh không cần SMT nặng |
| `@verify(fast)` / `@verify(formal)` | `Fast` / `Formal` | `proof` (mặc định) | Kiểm chứng SMT tiêu chuẩn cho kiểu tinh chỉnh và hợp đồng |
| `@verify(proof)` / `@verify(thorough)` | `Proof` / `Thorough` | `proof` / `thorough` | Thời gian chờ mở rộng, chạy đua portfolio, kiểm chứng dừng & bất biến |
| `@verify(reliable)` / `@verify(certified)` | `Reliable` / `Certified` | `certified` | Nghĩa vụ kiểm chứng chéo + chứng chỉ chứng minh được nhân kiểm tra lại |
| `@verify(coherent_static)` / `@verify(coherent_runtime)` / `@verify(coherent)` | `CoherentStatic` / `CoherentRuntime` / `Coherent` | `proof` | Tính nhất quán vận hành AC/OC (α-cert ⟺ ε-cert ký hiệu/thời gian chạy/hai chiều) |
| `@verify(synthesize)` | `Synthesize` | `proof` | Tổng hợp chứng nhân (cận trên trực giao theo phương thức) |

:::note{title="Bề mặt chính sách và chứng thực, không phải bộ giải thời gian chạy"}
Trình biên dịch sở hữu việc giải SMT, trích xuất chứng minh, phát lại bằng nhân
và ký chứng chỉ. Các hàm trong `core.verify` thao tác trên các giá trị chính sách
và siêu dữ liệu thuần túy được trao cho mã thư viện: gọi `evaluate_attempt`,
`validate_schema` hay `verify_alpha_epsilon_correspondence` không gọi bộ giải
SMT hay tạo giả một vết chứng minh đã qua kiểm tra nhân.
:::

## Khởi đầu nhanh {#quick-start}

```verum
mount core.verify.{
    VerificationLevel, ProofAttempt, VerificationOutcome,
    CertificateSummary,
    parse_level, nu_render, is_stricter_than,
    evaluate_attempt, requires_runtime_check,
    validate_schema,
};
mount core.verify.certificate.CERTIFICATE_SCHEMA_VERSION_MAX;

fn main() {
    let level = parse_level("certified").unwrap();
    assert_eq(nu_render(level), "ω·2+2");
    assert(is_stricter_than(level, VerificationLevel.Formal));

    let outcome = evaluate_attempt(level, ProofAttempt.Proven);
    assert(outcome is VerificationOutcome.ElideCheck);
    assert(!requires_runtime_check(outcome));

    let failed = evaluate_attempt(
        VerificationLevel.Static,
        ProofAttempt.Failed("solver timeout"),
    );
    assert(requires_runtime_check(failed));

    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-1",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "certified"), ("timeout_ms", "30000")],
    };
    assert(validate_schema(cert));
    print(f"verify ok: {nu_render(level)}\n");
}
```

## Bản đồ mô-đun {#module-map}

| Mô-đun con | Tái xuất tại `core.verify`? | Vai trò |
|---|---|---|
| `core.verify.level` | Có | `VerificationLevel` 12 biến thể, phép chiếu thứ tự, phân tích cú pháp và vị từ năng lực |
| `core.verify.attempt` | Có | `ProofAttempt`, `VerificationOutcome`, `evaluate_attempt` và vị từ kết quả |
| `core.verify.certificate` | Có | `CERTIFICATE_SCHEMA_VERSION_MAX`, `CertificateSummary`, `validate_schema`, tra cứu siêu dữ liệu |
| `core.verify.coherence` | Có | Giao thức nhất quán $\alpha$-cert $\iff$ $\varepsilon$-cert, `CoherenceVerdict`, `RoundTripWitness`, `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | Không (mount đầy đủ) | Danh mục `KernelRule` 38 quy tắc, phân loại `LemmaStatus` và truy vấn thống kê |
| `core.verify.kernel_v0` | Không (mount đầy đủ) | Mô hình CoC khởi thủy 5 hàm tạo (`CoreTerm`, `Context`, `Derivation`, `DefinitionalEquality`) và `soundness_roster()` |
| `core.verify.kernel_self_soundness` | Không (mount đầy đủ) | Các tiên đề `@kernel_discharge` cho tháp phản chiếu vị từ tính |
| `core.verify.codegen_soundness` | Không (mount đầy đủ) | Sáu tiên đề `@kernel_discharge` cho mô phỏng lượt sinh mã |
| `core.verify.separation_soundness` | Không (mount đầy đủ) | Tiên đề `@kernel_discharge` căn chỉnh bề mặt logic tách `.vr` $\leftrightarrow$ nhân |

---

## Các mức độ kiểm chứng {#verification-levels}

`core.verify.level` định nghĩa mười hai chiến lược giải trừ được sắp xếp nghiêm
ngặt dọc theo thang thứ tự đếm được $\nu = \omega \cdot c + k$. Không có mức
`Off`: `Runtime` ($\nu = 0$) là mức sàn và vẫn giữ các kiểm tra động.
`Refinement` và `Termination` không phải các mức riêng biệt — kiểm tra tinh
chỉnh bắt đầu từ `Static`, còn các nghĩa vụ dừng / bất biến đi vào từ `Thorough`.

```verum
public type VerificationLevel is
    | Runtime          // ν = 0     — kiểm tra động
    | Static           // ν = 1     — luồng dữ liệu / CBGR / gập hằng
    | Fast             // ν = 2     — SMT đơn bộ giải có giới hạn
    | Formal           // ν = ω     — danh mục SMT đầy đủ
    | Proof            // ν = ω+1   — chứng minh chiến thuật + kiểm tra lại bằng nhân
    | Thorough         // ν = ω·2   — hình thức + các nghĩa vụ bất biến
    | Reliable         // ν = ω·2+1 — kỹ lưỡng + đồng thuận liên bộ giải
    | Certified        // ν = ω·2+2 — tin cậy + xuất chứng chỉ
    | CoherentStatic   // ν = ω·2+3 — chứng chỉ α + khẳng định ε ký hiệu
    | CoherentRuntime  // ν = ω·2+4 — chứng chỉ α + bộ giám sát ε thời gian chạy
    | Coherent         // ν = ω·2+5 — kiểm tra hai chiều α/ε
    | Synthesize;      // ν ≤ ω·3+1 — tìm kiếm nghịch đảo trên không gian tổng hợp
```

`VerificationLevel` triển khai `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`
(kết xuất chuỗi chú thích chuẩn tắc) và `Debug` (kết xuất tên biến thể).

### Thang thứ tự và ma trận năng lực {#ordinal-ladder-and-capability-matrix}

| Biến thể | `to_annotation` | `nu_omega_coeff` | `nu_finite_offset` | `nu_render` | `requires_smt` | `allows_runtime_fallback` | `emits_certificate` | `requires_coherence_checker` |
|---|---|---:|---:|---|---|---|---|---|
| `Runtime` | `"runtime"` | 0 | 0 | `"0"` | `false` | `true` | `false` | `false` |
| `Static` | `"static"` | 0 | 1 | `"1"` | `true` | `true` | `false` | `false` |
| `Fast` | `"fast"` | 0 | 2 | `"2"` | `true` | `false` | `false` | `false` |
| `Formal` | `"formal"` | 1 | 0 | `"ω"` | `true` | `false` | `false` | `false` |
| `Proof` | `"proof"` | 1 | 1 | `"ω+1"` | `true` | `false` | `true` | `false` |
| `Thorough` | `"thorough"` | 2 | 0 | `"ω·2"` | `true` | `false` | `false` | `false` |
| `Reliable` | `"reliable"` | 2 | 1 | `"ω·2+1"` | `true` | `false` | `true` | `false` |
| `Certified` | `"certified"` | 2 | 2 | `"ω·2+2"` | `true` | `false` | `true` | `false` |
| `CoherentStatic` | `"coherent_static"` | 2 | 3 | `"ω·2+3"` | `true` | `false` | `false` | `true` |
| `CoherentRuntime` | `"coherent_runtime"` | 2 | 4 | `"ω·2+4"` | `true` | `false` | `false` | `true` |
| `Coherent` | `"coherent"` | 2 | 5 | `"ω·2+5"` | `true` | `false` | `true` | `true` |
| `Synthesize` | `"synthesize"` | 3 | 1 | `"ω·3+1"` | `true` | `false` | `true` | `false` |

### Các hàm truy vấn mức độ {#level-query-functions}

Mức độ kiểm chứng của dự án được cấu hình trong `Verum.toml` hoặc thông qua
thuộc tính `@verify(<strategy>)` thay vì đọc từ trạng thái toàn cục ngầm định;
`core.verify.level` phơi bày các hàm thuần túy trên một giá trị `VerificationLevel`
được cung cấp:

```verum
public fn parse_level(annotation: Text) -> Maybe<VerificationLevel>;
public fn to_annotation(level: VerificationLevel) -> Text;
public fn nu_omega_coeff(level: VerificationLevel) -> Int;
public fn nu_finite_offset(level: VerificationLevel) -> Int;
public fn nu_render(level: VerificationLevel) -> Text;
public fn requires_smt(level: VerificationLevel) -> Bool;
public fn allows_runtime_fallback(level: VerificationLevel) -> Bool;
public fn emits_certificate(level: VerificationLevel) -> Bool;
public fn requires_coherence_checker(level: VerificationLevel) -> Bool;
public fn is_stricter_than(level: VerificationLevel, other: VerificationLevel) -> Bool;
```

- `parse_level` phân biệt chữ hoa chữ thường và trả về `Maybe.None` cho các chuỗi
  không nhận diện được.
- `is_stricter_than(a, b)` so sánh cặp số thứ tự theo thứ tự từ điển trên
  `(nu_omega_coeff, nu_finite_offset)`.
- `allows_runtime_fallback` chỉ trả về `true` cho `Runtime` và `Static`;
  `Fast` cùng mọi mức mạnh hơn đều yêu cầu chứng minh thành công.

---

## Điều phối thử nghiệm chứng minh (`core.verify.attempt`) {#proof-attempt-dispatch-core-verify-attempt}

`core.verify.attempt` phản chiếu `verum_verification::level` để công cụ và thư
viện người dùng áp dụng chính xác cùng chính sách lược bỏ kiểm tra và báo lỗi
như trình biên dịch.

```verum
public type ProofAttempt is
    | Proven
    | Failed(Text)
    | Unattempted;

public type VerificationOutcome is
    | ElideCheck
    | EmitRuntimeCheck
    | FallbackWithWarning(Text)
    | HardFail(Text);

public fn evaluate_attempt(
    level: VerificationLevel,
    attempt: ProofAttempt,
) -> VerificationOutcome;

public fn requires_runtime_check(outcome: VerificationOutcome) -> Bool;
public fn is_hard_failure(outcome: VerificationOutcome) -> Bool;
public fn is_warning(outcome: VerificationOutcome) -> Bool;
```

### Bảng quyết định chính sách {#policy-decision-table}

| `level` | `ProofAttempt.Proven` | `ProofAttempt.Failed(reason)` | `ProofAttempt.Unattempted` |
|---|---|---|---|
| `Runtime` | `EmitRuntimeCheck` | `EmitRuntimeCheck` | `EmitRuntimeCheck` |
| `Static` | `ElideCheck` | `FallbackWithWarning(reason)` | `FallbackWithWarning("SMT not attempted (e.g. --no-smt)")` |
| Từ `Fast` đến `Synthesize` (bao gồm các chiến lược nhất quán) | `ElideCheck` | `HardFail(reason)` | `HardFail("Proof-level obligation requires SMT; none was attempted (is the solver disabled?)")` |

- `requires_runtime_check` trả về `true` cho `EmitRuntimeCheck` và
  `FallbackWithWarning(_)`, và `false` cho `ElideCheck` và `HardFail(_)`.
- `is_hard_failure` chỉ trả về `true` cho `HardFail(_)`.
- `is_warning` chỉ trả về `true` cho `FallbackWithWarning(_)`.
- Cả `ProofAttempt` và `VerificationOutcome` đều triển khai `PartialEq`, `Eq`,
  `Clone` và `Debug`.

---

## Tóm tắt phong bì chứng chỉ (`core.verify.certificate`) {#certificate-envelope-summary-core-verify-certificate}

`core.verify.certificate` phơi bày một góc nhìn tối giản hướng đọc về phong bì
chứng chỉ SMT của nhân (`verum_kernel::SmtCertificate`). Việc khởi tạo một chứng
chỉ đầy đủ có thể phát lại kèm các byte vết chứng minh bị giới hạn trong nhân để
mã người dùng không thể làm giả vết.

```verum
public const CERTIFICATE_SCHEMA_VERSION_MAX: Int = 1;

public type CertificateSummary is {
    public schema_version: Int,
    public backend: Text,
    public backend_version: Text,
    public obligation_hash: Text,
    public verum_version: Text,
    public created_at: Text,
    public metadata: List<(Text, Text)>,
};

public fn validate_schema(cert: CertificateSummary) -> Bool;
public fn get_metadata(cert: CertificateSummary, key: Text) -> Maybe<Text>;
public fn metadata_count(cert: CertificateSummary) -> Int;
public fn has_metadata(cert: &CertificateSummary, key: &Text) -> Bool;
```

- `validate_schema` trả về `true` khi và chỉ khi
  `0 <= cert.schema_version && cert.schema_version <= CERTIFICATE_SCHEMA_VERSION_MAX`
  (phiên bản `0` được chấp nhận cho các phong bì cũ trước khi đánh phiên bản).
- `get_metadata` quét `cert.metadata` theo thứ tự chèn; nếu một khóa xuất hiện
  nhiều hơn một lần, giá trị khớp đầu tiên sẽ được chọn.
- `metadata_count` trả về `cert.metadata.len()`.
- `has_metadata` kiểm tra sự tồn tại của khóa theo tham chiếu mà không tiêu thụ
  `cert`.
- `CertificateSummary` triển khai `PartialEq`, `Eq`, `Clone` và `Debug`.
- Để lưu trữ bó đối tượng chứng minh định địa chỉ theo nội dung bên trong kho lưu
  trữ VBC, xem [`core.proof.pcc`](/vi/docs/stdlib/proof#proof-carrying-code-pcc-vr).

```verum
mount core.verify.certificate.{
    CertificateSummary, CERTIFICATE_SCHEMA_VERSION_MAX,
    get_metadata,
};

fn read_strategy_tag() {
    let cert = CertificateSummary {
        schema_version: CERTIFICATE_SCHEMA_VERSION_MAX,
        backend: "verum-native",
        backend_version: "1.0",
        obligation_hash: "sha256:goal-2",
        verum_version: "0.1.0",
        created_at: "2025-01-15T12:00:00Z",
        metadata: [("strategy", "reliable"), ("timeout_ms", "15000")],
    };
    assert_eq(get_metadata(cert, "strategy"), Maybe.Some("reliable"));
}
```

---

## Tính nhất quán vận hành (`core.verify.coherence`) {#operational-coherence-core-verify-coherence}

`core.verify.coherence` định nghĩa bề mặt chứng từ thư viện chuẩn cho
**tính nhất quán vận hành AC/OC** — kiểm tra sự tương ứng giữa một
chứng chỉ khớp nối ($\alpha$-cert, qua `core.action.articulation.Articulation`)
và một chứng chỉ thực thi ($\varepsilon$-cert, qua
`core.action.enactments.Enactment`) dưới các chiến lược `@verify(coherent)`.

```verum
@derive(Clone)
public type RoundTripWitness is
    | Identity
    | Explicit { alpha_tag: Text, epsilon_tag: Text };

public type CoherenceVerdict is
    | Decidable
    | SemiDecidable { public bound: Text }
    | Undecidable { public reason: Text };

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
```

### Các hàm và thực thể tham chiếu {#functions-and-reference-instance}

| Ký hiệu | Chữ ký / vai trò |
|---|---|
| `coherence_verdict_is_decidable` | `pure fn(v: CoherenceVerdict) -> Bool` — `true` chỉ với `CoherenceVerdict.Decidable` |
| `coherence_verdict_tag` | `pure fn(v: CoherenceVerdict) -> Text` — trả về `"Decidable"`, `"SemiDecidable"` hoặc `"Undecidable"` |
| `verify_alpha_epsilon_correspondence` | `pure fn<C: CoherenceCert>(cert: &C) -> CoherenceVerdict` — đọc phán quyết tính quyết định được của chứng chỉ |
| `cert_is_production_ready` | `pure fn<C: CoherenceCert>(cert: &C) -> Bool` — `true` khi và chỉ khi `cert.is_round_trip_id()` và `coherence_verdict_is_decidable(cert.verdict())` |
| `IdentityCoherenceCert` | Bản triển khai `@derive(Clone)` cụ thể của `CoherenceCert` cho các định lý nhất quán tầm thường có $\alpha$-cert và $\varepsilon$-cert trùng nhau (`round_trip_witness` trả về `Maybe.Some(RoundTripWitness.Identity)`, `verdict` trả về `CoherenceVerdict.Decidable`) |
| `identity_coherence_cert` | `fn(theorem_identifier: Text, articulation: Articulation, enactment: Enactment) -> IdentityCoherenceCert` |

`CoherenceVerdict` triển khai `PartialEq`, `Eq`, `Display` (`"decidable"`,
`"semi-decidable (<bound>)"`, `"undecidable: <reason>"`) và `Debug`.

```verum
mount core.verify.coherence.{
    CoherenceCert,
    coherence_verdict_is_decidable, coherence_verdict_tag,
    verify_alpha_epsilon_correspondence, cert_is_production_ready,
};

fn check_coherence<C: CoherenceCert>(cert: &C) -> Bool {
    let verdict = verify_alpha_epsilon_correspondence(cert);
    let tag = coherence_verdict_tag(verdict);
    if !coherence_verdict_is_decidable(verdict) {
        print(f"{cert.theorem_identifier()} requires review: {tag}");
        return false;
    }
    cert_is_production_ready(cert)
}
```

---

## Bề mặt siêu lý thuyết và chứng thực tính đúng đắn {#meta-theoretic-and-soundness-attestation-surface}

Năm mô-đun bên dưới **không** được tái xuất đại trà từ `core.verify`. Hãy `mount`
chúng theo đường dẫn đầy đủ khi viết các bộ duyệt kiểm toán, kiểm tra siêu lý
thuyết hoặc kho chứng minh có trích dẫn ranh giới giải trừ của nhân.

### Danh mục tính đúng đắn quy tắc nhân (`core.verify.kernel_soundness`) {#kernel-rule-soundness-inventory-core-verify-kernelsoundness}

`core.verify.kernel_soundness` phản chiếu 38 định danh quy tắc dùng chung với
`crates/verum_kernel/` (`KERNEL_RULE_COUNT = 38`) trên bảy phân mảnh `RuleCategory`
(`CatStructural`, `CatCubical`, `CatRefinement`, `CatQuotient`, `CatInductive`,
`CatSmtAxiom`, `CatDiakrisis`).

```verum
public type LemmaStatus is
    | Proved
    | Unsupported { public reason: Text }
    | ModelUnavailable { public reason: Text }
    | Admitted { public reason: Text }
    | UnverifiedFrameworkReference {
        public lemma_path: Text,
        public framework: Text,
        public citation: Text,
    };
```

#### Phân loại trung thực theo từng quy tắc {#honest-per-rule-classification}

Danh mục này chủ ý phân biệt giữa phân loại lược đồ trừu tượng, phán quyết
thiếu mô hình, từ chối thực thi và trích dẫn framework bên ngoài:

| Phân loại | Số lượng | Quy tắc | Ý nghĩa |
|---|---:|---|---|
| `Proved` | 21 | `KVar`, `KUniv`, `KQuotElim`, `KUniverseAscent`, `KRefine`, `KEpsilonOf`, `KAlphaOf`, `KModalBigAnd`, `KModalBox`, `KModalDiamond`, `KShape`, `KFlat`, `KSharp`, `KPathTyForm`, `KPathOverForm`, `KTransp`, `KReflIntro`, `KRefineErase`, `KRefineIntro`, `KQuotForm`, `KQuotIntro` | Được phân loại là đã chứng minh trong **lược đồ quy tắc trừu tượng**; vẫn cần một chứng minh tương ứng để gắn các quyết định của bộ kiểm tra thực thi với mô hình |
| `ModelUnavailable` | 5 | `KRefineOmega`, `KInductive`, `KPos`, `KElim`, `KFwAx` | Các phép kiểm tra nhân thực thi mà phán quyết của chúng (bất đẳng thức độ sâu hình thái, sổ đăng ký khai báo, tính dương nghiêm ngặt, định kiểu nhánh, tra cứu tiên đề chuẩn) không thể biểu diễn trong bản xuất trừu tượng |
| `Unsupported` | 5 | `KHComp`, `KGlue`, `KSmt`, `KEpsMu`, `KRoundTrip` | Bị **từ chối** tường minh bởi nhân thực thi (tách biệt với các giả định được thừa nhận) |
| `UnverifiedFrameworkReference` | 7 | `KPiForm`, `KLamIntro`, `KAppElim`, `KSigmaForm`, `KPairIntro`, `KFstElim`, `KSndElim` | Giữ các tham chiếu `mathlib4` hoặc `zfc` thượng nguồn chưa được xác minh được định tuyến qua `core.verify.kernel_v0.lemmas.*` |
| `Admitted` | 0 | (không có) | Không có thừa nhận tường minh nào trong danh mục |

#### API công khai {#public-api}

| Mô-đun / tái xuất | Ký hiệu |
|---|---|
| `core.verify.kernel_soundness.model` | `UniverseLevel` (`Concrete`, `Variable`, `Succ`, `Max`, `Prop`), `universe_is_prop`, `universe_concrete_level`, `FrameworkId`, `SmtCertificateRef`, `CoreTerm`, `CoreType`, `core_term_head`, `CORE_TERM_VARIANT_COUNT` (`31`), `CORE_TYPE_VARIANT_COUNT` (`8`) *(các trường bản ghi/biến thể là riêng tư)* |
| `core.verify.kernel_soundness.judgment` | `Context` (`new`, `bind`), `context_lookup`, `context_length`, `Judgment`, `SideCondition`, `Derivation`, `KernelRule`, `kernel_rule_name`, `KERNEL_RULE_COUNT` *(các trường bản ghi/biến thể là riêng tư)* |
| `core.verify.kernel_soundness.rules` | `RuleCategory`, `rule_category(r: KernelRule) -> RuleCategory` |
| `core.verify.kernel_soundness.theorems` | `LemmaStatus`, `lemma_status`, `lemma_is_proved`, `lemma_admit_reason`, `lemma_unsupported_reason`, `lemma_framework_reference`, `lemma_model_unavailable_reason`, `lemma_name` |
| `core.verify.kernel_soundness.theorem` | `Tuple2<A, B>`, `CorpusRow`, `corpus_row`, `corpus_rows`, `proved_rule_count`, `admitted_rule_count`, `admitted_lemma_iou_list`, `unverified_framework_rule_count`, `unsupported_rule_count`, `unsupported_lemma_list`, `model_unavailable_rule_count`, `corpus_has_only_structural_lemmas`, `corpus_admit_count` |

### Mô hình CoC khởi thủy (`core.verify.kernel_v0`) {#bootstrap-coc-model-core-verify-kernelv0}

`core.verify.kernel_v0` định nghĩa một ngôn ngữ hạng từ Calculus of Constructions
theo de Bruijn tối giản 5 hàm tạo và mô hình dẫn xuất 10 quy tắc. Lưu ý rằng
các tệp bao `mod.vr` dưới `kernel_v0`, `kernel_v0/lemmas`,
`kernel_self_soundness`, `codegen_soundness` và `separation_soundness` không tái
xuất công khai các mô-đun con của chúng; hãy `mount` trực tiếp các mô-đun con
lá (ví dụ `core.verify.kernel_v0.soundness.soundness_roster`). Các trường của
`RuleSoundnessRecord` và `LemmaStatus` trong `kernel_v0.soundness` là công khai
cho việc kiểm tra kiểm toán, trong khi các trường hạng từ/ngữ cảnh/dẫn xuất ở
tầng thấp hơn vẫn giữ riêng tư theo mô-đun (hãy dùng các hàm tạo và hàm truy
cập được cung cấp):

- **`CoreTerm`** (`core.verify.kernel_v0.core_term`): `Var`, `Universe`, `Pi`,
  `Lam`, `App`, với các hàm tạo `variable`, `universe`, `type_universe`,
  `product`, `abstraction`, `application`, cộng với `same_term`, `substitute`,
  `is_strictly_positive` và `occurs_in`.
- **`Context` và `Judgment`** (`core.verify.kernel_v0.{context, judgment}`):
  ngăn xếp kiểu de Bruijn (`empty`, `depth`, `extend_context`, `lookup`,
  `lookup_shifted`), `ForwardAxiomWitness` và phán quyết định kiểu `Judgment`.
- **`Derivation` và `DefinitionalEquality`**: `Derivation` 10 nhánh (`Var`,
  `Univ`, `FwAx`, `Pos`, `PiForm`, `LamIntro`, `AppElim`, `BetaConv`,
  `EtaConv`, `Sub`), `DefinitionalEquality` (`Refl`, `Beta`, `Eta`, `Trans`, với
  các hàm tạo `reflexivity`, `beta_step`, `eta_step`, `then_step`),
  `term_of`, `type_of` và các hàm tạo quy tắc dưới `core.verify.kernel_v0.rules.*`.
- **Bảng kiểm toán (`core.verify.kernel_v0.soundness.soundness_roster()`)**:
  trả về 10 mục `RuleSoundnessRecord` với
  `LemmaStatus.{Proved, Admitted, DischargedByFramework}` — 4 quy tắc
  (`T-Var`, `T-Univ`, `T-FwAx`, `T-Pos`) được đánh dấu `Proved`, còn 6 quy tắc
  (`T-Pi-Form`, `T-Lam-Intro`, `T-App-Elim`, `T-Beta`, `T-Eta`, `T-Sub`) trỏ tới
  năm khai báo bổ đề `@framework` trong các tệp lá dưới
  `core.verify.kernel_v0.lemmas.*` (`subst_preserves_typing`,
  `cartesian_closure_for_pi`, `church_rosser_confluence`,
  `function_extensionality`, `cumulative_universe_inclusion`).

:::warning{title="Mô hình khởi thủy so với nhân gốc sản xuất"}
`core.verify.kernel_v0` là một mô hình khởi thủy phía Verum và **tách biệt với
bộ kiểm tra gốc (native) sản xuất** trong `crates/verum_kernel/`. Năm khai báo
trong `core.verify.kernel_v0.lemmas/` là các tiên đề `@framework` trích dẫn tài
liệu bên ngoài (`mathlib4` / `zfc`), không phải các chứng minh Verum độc lập
đã kiểm chứng bằng máy. Không xem `kernel_v0` là một chứng minh tính đúng đắn
độc lập cho bộ kiểm tra thực thi.
:::

### Các mô-đun chứng thực tính đúng đắn (tiên đề `@kernel_discharge`) {#soundness-attestation-modules-kerneldischarge-axioms}

Ba mô-đun con chuyên biệt khai báo các tiên đề `@kernel_discharge(...)` đi kèm
trích dẫn `@framework(...)` để các kho chứng minh và lệnh con kiểm toán có thể
tham chiếu tường minh tới các ranh giới siêu lý thuyết và trình biên dịch:

| Mô-đun | Các tiên đề `@kernel_discharge` được khai báo | Phạm vi & lưu ý tin cậy |
|---|---|---|
| `core.verify.kernel_self_soundness` (`predicative_reflection`) | `kernel_reflection_tower_base`, `kernel_reflection_tower_stable`, `kernel_reflection_tower_omega_bounded`, `kernel_reflection_tower_absolute_boundary` | Ghi nhận ranh giới tháp phản chiếu siêu lý thuyết dưới `ZFC + 2-inacc` (thừa nhận rõ tính bất toàn Gödel thay vì khẳng định tính tự nhất quán nội tại) |
| `core.verify.codegen_soundness` | `kernel_vbc_lowering_preserves_semantics`, `kernel_ssa_construction_preserves_semantics`, `kernel_register_allocation_preserves_semantics`, `kernel_linear_scan_regalloc_preserves_semantics`, `kernel_llvm_emission_preserves_semantics`, `kernel_machine_code_emission_preserves_semantics` | Phản chiếu sáu lượt trình biên dịch được theo dõi bởi `verum audit --codegen-attestation`; hiện được thừa nhận kèm trích dẫn sơ đồ mô phỏng đã công bố thay vì chứng minh mô phỏng cơ giới hóa bằng Verum |
| `core.verify.separation_soundness` | `kernel_separation_logic_alignment_is_sound` | Chứng thực sự căn chỉnh cấu trúc giữa `core.logic.separation` (`HeapPredicate`, `HoareTriple`, `Capability`) và `crates/verum_kernel/` |

---

## Trạng thái tuân thủ {#conformance-status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ & ghi chú |
|---|---|---|
| `core.verify` (`mod.vr`) | **partial** | Tái xuất gốc bao của các mô-đun con chính sách và chứng chỉ đã xác minh |
| `core.verify.level` | **partial** | [core-tests/verify/level](https://github.com/verum-lang/verum/tree/main/core-tests/verify/level) — 12 mức, phân tích cú pháp, phép chiếu thứ tự, các vị từ năng lực |
| `core.verify.attempt` | **partial** | [core-tests/verify/attempt](https://github.com/verum-lang/verum/tree/main/core-tests/verify/attempt) — điều phối chính sách (`evaluate_attempt`), các vị từ kết quả và `Clone`/`Eq`/`Debug` |
| `core.verify.certificate` | **partial** | [core-tests/verify/certificate](https://github.com/verum-lang/verum/tree/main/core-tests/verify/certificate) — `CertificateSummary`, `validate_schema`, tra cứu siêu dữ liệu, `has_metadata` và `Clone`/`Eq`/`Debug` |
| `core.verify.coherence` | **partial** | [core-tests/verify/coherence](https://github.com/verum-lang/verum/tree/main/core-tests/verify/coherence) — giao thức nhất quán $\alpha$/$\varepsilon$ và `IdentityCoherenceCert` |
| `core.verify.kernel_soundness` | **partial** | [core-tests/verify/kernel_soundness](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_soundness) — lược đồ phán quyết trừu tượng, các cấp độ mô hình vũ trụ, phân loại quy tắc, danh mục kho định lý và phân lớp `LemmaStatus` (`judgment`, `model`, `rules`, `theorem`, `theorems`) |
| `core.verify.kernel_v0` | **partial** | [core-tests/verify/kernel_v0](https://github.com/verum-lang/verum/tree/main/core-tests/verify/kernel_v0) — cú pháp/thay thế `CoreTerm`, `Context` de Bruijn, `Derivation`/`DefinitionalEquality`, các quy tắc định kiểu thực thi được (`k_var`, `k_univ`, `k_pi_form`, `k_lam_intro`, `k_app_elim`, `k_beta`, `k_eta`, `k_sub`, `k_pos`), hàm trợ giúp bổ đề giải trừ (`beta`, `cartesian`, `eta`, `sub`, `subst`) và bảng `soundness_roster()` 10 quy tắc |
| `core.verify.kernel_self_soundness` | **undocumented** | Các tiên đề `@kernel_discharge` cho tháp phản chiếu |
| `core.verify.codegen_soundness` | **undocumented** | Các tiên đề `@kernel_discharge` cho mô phỏng lượt sinh mã |
| `core.verify.separation_soundness` | **undocumented** | Tiên đề `@kernel_discharge` cho căn chỉnh logic tách |

## Triển khai phía trình biên dịch {#compiler-side-implementation}

Đường ống kiểm chứng của trình biên dịch hỗ trợ các khai báo này nằm tại:

- `crates/verum_smt/` — điều phối kiểm chứng hình thức không phụ thuộc bộ giải
- `crates/verum_kernel/` — bộ kiểm tra chứng minh tin cậy và xác thực chứng chỉ
- `crates/verum_verification/` — sinh điều kiện kiểm chứng và phép chiếu mức độ
- `crates/verum_compiler/src/phases/verification_phase.rs` — tích hợp đường ống trình biên dịch

## Xem thêm {#see-also}

- **[Kiểm chứng → kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)** — cách các mức `@verify(...)` dẫn dắt biên dịch.
- **[Kiểm chứng → tính nhất quán](/vi/docs/verification/coherence)** — ngữ nghĩa nhất quán vận hành $\alpha$/$\varepsilon$.
- **[Kiểm chứng → nhân tin cậy](/vi/docs/verification/trusted-kernel)** — kiến trúc của bộ kiểm tra chứng minh gốc.
- **[Kiểm chứng → kernel v0](/vi/docs/verification/kernel-v0)** — đặc tả CoC khởi thủy.
- **[Kiểm chứng → chứng thực sinh mã](/vi/docs/verification/codegen-attestation)** — chứng thực mô phỏng lượt trình biên dịch.
- **[Kiểm chứng → tháp phản chiếu](/vi/docs/verification/reflection-tower)** — ranh giới phản chiếu vị từ tính.
- **[Stdlib → proof](/vi/docs/stdlib/proof)** — bó chứng minh, phản chiếu tinh chỉnh, hợp đồng, chiến thuật và cầu nối nhân.
- **[Stdlib → logic](/vi/docs/stdlib/logic)** — các đại số logic hình thái Kripke, logic tuyến tính và logic tách.
