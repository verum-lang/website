---
sidebar_position: 4
title: architecture
description: "Thư viện Hệ thống Kiểu Kiến trúc ATS-V — các nguyên thủy chuẩn tắc, hàm tạo thông minh, các kiểu đặc tả CVE, danh mục 46 phản mẫu (anti-pattern), MTAC, phản thực tế (counterfactual), liên hợp (adjunction), Yoneda, phép hợp thành, kho ngữ liệu (corpus), bản thể học năng lực và điều phối pha."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ 11 bộ kiểm thử mô-đun con trong core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus và phase). Các cầu nối giải trừ nhân chứng minh và tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/vi/docs/stdlib/architecture"
---

# `core.architecture` — Hệ thống Kiểu Kiến trúc ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` là phía Verum thuần của **Hệ thống Kiểu Kiến trúc
(Architectural Type System — ATS-V)**. Mô-đun này phản ánh các nguyên thủy
của nhân chứng minh trong `crates/verum_kernel/src/arch*.rs`, được ghim chặt
chống sai lệch bởi bộ kiểm thử đối chiếu hai phía trong
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Tầng Ring:** Ring 5 (`domain`) trong `core/rings.toml`.
- **Đường dẫn mount:** `core.architecture` (xuất lại các kiểu, hàm trợ giúp thuần túy
  và các cầu nối giải trừ nhân chứng minh từ `types`, `capability_ontology`,
  `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`,
  `composition`, `corpus`, `phase` và `parse`).
- **Khi nào chọn `core.architecture` thay vì các giải pháp khác:** hãy dùng
  `@arch_module(...)` và `core.architecture` để khai báo và kiểm tra
  ranh giới kiến trúc ở cấp độ cog, các năng lực, nền tảng lý thuyết,
  vòng đời và các bất biến tái cấu trúc. Để chèn phụ thuộc lúc chạy, hãy dùng
  [`core.context`](./context.md); đối với chứng chỉ chứng minh và giải trừ bằng
  chiến thuật (tactic), hãy dùng [`core.proof`](./proof.md).

## Kỷ luật tái sử dụng thay vì phát minh mới {#reuse-over-invention-discipline}

ATS-V không đưa ra một hệ thống kiểu riêng biệt hay các quy tắc văn phạm mới.
Nó xây dựng trên ba cơ chế sẵn có của Verum:

1. **Một thuộc tính định kiểu duy nhất** — `@arch_module(...)` — được phân tích
   thông qua cú pháp đối số thuộc tính chuẩn trong `grammar/verum.ebnf`.
2. **Thư viện này** — các kiểu tổng, bản ghi và hàm thuần túy thông thường của
   Verum phản ánh các nguyên thủy phía nhân chứng minh.
3. **Các cầu nối giải trừ nhân chứng minh** — các tiên đề `@kernel_discharge("<intrinsic>")`
   ràng buộc các phép phân tích tĩnh không quyết định được với nhân chứng minh,
   tuân theo cùng mẫu thiết kế với `core.verify.separation_soundness`
   và `core.verify.codegen_soundness`.

Kỷ luật sử dụng cấu trúc con (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) gắn trực giao tại vị trí ràng buộc thông qua
`@quantity(...)` thay vì nhân bản các biến thể `Capability`.

## Chọn mô-đun con ATS-V {#choosing-an-atsv-submodule}

| Nhu cầu | Mô-đun nên dùng | Bề mặt chính |
| --- | --- | --- |
| Khai báo năng lực, ranh giới, tầng, địa tầng và vòng đời của mô-đun | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Đăng ký năng lực tùy chỉnh hoặc tra cứu danh mục 46 phản mẫu | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Mô hình hóa tiến hóa kiến trúc, đánh đổi phản thực tế và tái cấu trúc liên hợp | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Kiểm chứng tương đương Yoneda năm người quan sát, phép hợp thành định kiểu `A ⊗ B` và bất biến kho ngữ liệu | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Chèn phụ thuộc lúc chạy hoặc giải trừ chứng chỉ chứng minh hình thức | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Bắt đầu nhanh {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Khai báo mô-đun, cú pháp thuộc tính và phạm vi kiểm tra {#module-declarations-attribute-syntax-and-coverage}

### Phạm vi cưỡng chế {#enforcement-scope}

- **Cổng kiểm tra bao phủ thư viện chuẩn:** mức độ bao phủ chứng thực
  `@arch_module(...)` trên toàn `core/` đã hoàn chỉnh — mọi tệp `.vr` có phần
  đầu tệp `module core;` hoặc `module core.<path>;` đều khai báo một ranh giới
  mô-đun `@arch_module(...)` đơn lẻ hợp lệ sau khi phân tích cú pháp, được cưỡng
  chế liên tục bởi bài kiểm thử đối chiếu hai phía
  `pin_universal_arch_module_coverage_in_core` trong
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Những gì bị loại trừ hoặc từ chối:** các tệp không có phần đầu `module core...;`
  không bị cổng kiểm tra thư viện chuẩn đó kiểm tra. Các chú thích nhắc tới
  `@arch_module`, thuộc tính đặt trên hàm và thuộc tính đặt trên mô-đun con nội
  tuyến không được tính là khai báo cấp tệp. Việc lặp lại thuộc tính `@arch_module(...)`
  trên cùng ranh giới mô-đun hoặc lặp lại tên trường trong cùng một thuộc tính
  sẽ bị từ chối như khai báo trùng lặp.
- **Các mô-đun người dùng chưa chú thích:** trong quá trình biên dịch, các mô-đun
  không có khai báo `@arch_module(...)` sẽ nhận
  `shape_default_for_unannotated()` và vượt qua kiểm tra một cách rỗng ở chế độ mềm
  (`strict: false`).
- **Phạm vi kiểm tra:** cổng kiểm tra bao phủ xác thực sự hiện diện của thuộc tính
  và cú pháp đối số; nó không thiết lập tính đúng đắn chức năng hay tính đầy đủ
  của phép phân tích kiến trúc của mô-đun.

### Cú pháp đối số thuộc tính (`:` so với `=`) {#attribute-argument-syntax-vs}

Cú pháp `@arch_module(...)` chuẩn tắc sử dụng đối số có tên phân cách bằng dấu hai chấm
(`field: value`):

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

Trình phân tích thuộc tính của nhân (`crates/verum_kernel/src/arch_parse.rs`)
cũng chấp nhận đối số có tên phân cách bằng dấu bằng (`field = value`), chẳng hạn:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Cả hai dạng đều ánh xạ tới cùng bộ điều phối phân tích 13 trường. Các đối số
theo vị trí không có tên trường luôn bị từ chối với lỗi
`ArchParseError.InvalidValue`.

### Ý định tác giả và `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` xác định một định nghĩa thay vì một định lý đã được chứng minh.
Không được thêm nhãn định lý, bất biến bảo toàn hay chứng cứ chứng minh chỉ để
thỏa mãn độ bao phủ. Chỉ thêm những ràng buộc và bằng chứng mà mô-đun thực sự
cung cấp. Cụ thể, một trường `requires` hoặc `exposes` bị bỏ qua sẽ ghi nhận `false`
trong `ModuleShape.capability_fields` (`CapabilityFieldPresence`) và không áp đặt
ràng buộc nào từ tác giả, trong khi một danh sách rỗng tường minh (`requires: []`)
ghi nhận `true` và ràng buộc bề mặt đó phải rỗng.

Một khai báo vẫn phải được diễn giải song song với các thao tác đã được phân giải
của trình biên dịch, các đầu vào phân tích hiện có và bất kỳ bằng chứng nào được kiểm tra
độc lập. Xem [kiến trúc suy diễn và ghim cố định](../architecture-types/ats-v2-direction.md)
để biết vai trò tách biệt của khai báo, phụ thuộc suy diễn và nghĩa vụ chứng minh.

## Danh sách mô-đun {#module-roster}

| Tệp | Vai trò |
| --- | --- |
| `types.vr` | Các nguyên thủy chuẩn tắc (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), các hàm tạo thông minh `capability_*`, các kiểu đặc tả CVE và các hàm trợ giúp thuần túy |
| `parse.vr` | Kiểu lỗi phân tích `@arch_module(...)` (`ArchParseError`) và danh sách chuẩn tắc 13 trường (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Sổ đăng ký năng lực tùy chỉnh (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Danh mục 46 mẫu (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), các hàm trợ giúp danh sách thuần túy và các cầu nối giải trừ nhân |
| `mtac.vr` | Phép tính Kiến trúc Tình thái-Thời gian (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Lập luận phản thực tế không phá hủy (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Bộ phân tích liên hợp tái cấu trúc (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Bộ kiểm tra tương đương Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Phép hợp thành định kiểu `A ⊗ B` (`CompositionResult`) và cầu nối tính kết hợp |
| `corpus.vr` | Bất biến liên cog (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Bề mặt bộ điều phối pha biên dịch (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Mô-đun gốc bao trùm và xuất lại |

## Các trường `@arch_module` chuẩn tắc và lỗi phân tích (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` trả về chính xác 13 tên trường được chấp nhận
bên trong `@arch_module(...)`, được ghim bởi
`arch_module_field_count_invariant()`.

| Trường | Dạng giá trị được chấp nhận | Ý nghĩa |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Các năng lực được mô-đun công khai ra bên ngoài |
| `requires` | `List<Capability>` | Các năng lực được yêu cầu từ các mô-đun ngang hàng |
| `preserves` | `List<BoundaryInvariant>` | Các bất biến ranh giới được tôn trọng qua các lời gọi nội bộ |
| `consumes` | `List<Text>` | Ngân sách tài nguyên tuyến tính/affine theo định dạng `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms`, hoặc `ns`) |
| `at_tier` | `Tier` | Tầng thực thi được phép (`Interp`, `Aot`, `Gpu`, `Check`, hoặc `MultiTier([...])`) |
| `foundation` | `Foundation` | Hồ sơ nền tảng siêu lý thuyết (mặc định `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Vị trí trong không gian moduli MSFS (mặc định `MsfsStratum.LFnd`; `LAbs` bị cấm) |
| `lifecycle` | `Lifecycle` | Giai đoạn trưởng thành nhận thức luận |
| `cve_closure_C` | `Text` | Đường dẫn chứng cứ kiến thiết (trục K/C của `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Bước trong thang kiểm chứng (trục V của `CveClosure`) |
| `cve_closure_E` | `Text` | Điểm vào thực thi được hoặc lệnh kiểm toán (trục E của `CveClosure`) |
| `composes_with` | `List<Text>` | Các đường dẫn mô-đun ngang hàng hợp thành với cog này |
| `strict` | `Bool` | Công tắc chế độ nghiêm ngặt (`true` biến bao đóng CVE bị thiếu và cảnh báo mềm thành lỗi cứng) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` công khai kiểu liệt kê `ArchParseError` năm biến thể
— triển khai `Display`, `Debug`, `PartialEq`, và `Eq` —
cùng với `arch_parse_error_tag(e: ArchParseError) -> Text`:

| Biến thể | `arch_parse_error_tag` | Khi nào phát sinh |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Tên trường nằm ngoài danh sách 13 trường (bao gồm gợi ý chính tả gần đúng nếu có) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | Giá trị đối số có dạng AST sai hoặc được truyền theo vị trí |
| `MissingRequired { field: Text }` | `"missing_required"` | Thiếu một trường bắt buộc trong chế độ nghiêm ngặt |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Tên biến thể không nhận diện được cho `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, v.v. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | Biểu thức truyền cho trình phân tích không phải là lời gọi `@arch_module(...)` |

Ở phía nhân (`crates/verum_kernel/src/arch_parse.rs`), các thuộc tính
`@arch_module` trùng lặp hoặc tên trường trùng lặp trong một thuộc tính
cũng bị từ chối bổ sung với lỗi khai báo trùng lặp.

## Các nguyên thủy chuẩn tắc và hàm tạo thông minh (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Năng lực và các họ thẻ {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Các kiểu thẻ hỗ trợ:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)` (mili-giây), `OnEvent(Text)`, kèm hàm trợ giúp `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` và `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` với giá trị dự phòng bảo thủ `capability_schema_inferred_default()`.

#### Hàm tạo thông minh cho `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Hàm tạo | Chữ ký | Giá trị `Capability` tương đương |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Ranh giới, nền tảng, tầng, địa tầng và vòng đời {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **Các kiểu trợ giúp ranh giới:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`), và `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Bao hàm nền tảng (`foundation_directly_subsumed_by`):** phản xạ trên mọi biến thể không tùy chỉnh cộng với hai phép bao hàm chuẩn tắc không cần cầu nối — `Mltt` vào `Cic` và `Hott` vào `Cubical`. Các cặp liên hệ hình (như `ZfcTwoInacc` và `Hott`) đòi hỏi một `@framework(bridge_corpus, ...)` tường minh. Gắn thẻ `Foundation.Hott` hoặc `Foundation.Cubical` lên mã được hiện thực trong Verum chuẩn (`ZfcTwoInacc`) sẽ kích hoạt `FoundationForgery` (`ATS-V-AP-023`).
- **Tính tương thích tầng (`tier_compatible_with`):** phản xạ trên `Interp`, `Aot` và `Gpu`, và kiểm tra tư cách thành viên tập hợp đối với `MultiTier`. `Tier.Check` (chỉ kiểm tra kiểu) không tương thích với bất kỳ tầng thực thi được nào.
- **Tính hợp lệ của địa tầng (`stratum_is_admissible`):** `true` cho `LFnd`, `LCls` và `LClsTop`; `false` duy nhất cho `LAbs` (tuyên bố `LAbs` sẽ kích hoạt `ATS-V-AP-011`).
- **Tập thứ tự bộ phận bậc vòng đời (`lifecycle_rank` và `lifecycle_cve_glyph`):**
  `Theorem` (bậc 6, `"T"`) `>` `Definition` / `Conditional` (bậc 5, `"D"` / `"C"`) `>` `Postulate` (bậc 4, `"P"`) `>` `Plan` (bậc 3, `"Plan"`) `>` `Hypothesis` (bậc 2, `"H"`) `>` `Interpretation` (bậc 1, `"I"`, bị từ chối trong các kho ngữ liệu trưởng thành bởi `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (bậc 0, `"✗"` / `"O"`).
- **Bao đóng CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy` sắp xếp chín chiến lược từ `Runtime` (0) qua `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, đến `Synthesize` (8) thông qua `verify_strategy_rank`. `cve_closure_degree(cve)` đếm số trục đã được điền (`0..=3`), và `cve_closure_is_fully_closed(cve)` đúng khi và chỉ khi cả ba trục đều được thiết lập. `CveAxisMode` (`Positive`, `Partial`, `Absent`) và `seven_configurations_closure_witness(c, v, e)` ánh xạ mọi bộ ba trong không gian cấu hình 27 ô tới ký hiệu vòng đời hữu ích chuẩn tắc của nó (`"[T]"`, `"[C]"`, `"[H]"`, hoặc `"[I]"`).

### `ModuleShape` và các ghim tính đúng đắn thuần túy {#moduleshape-and-pure-soundness-pins}

`ModuleShape` là dấu vân tay tổng hợp được xây dựng từ `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict`, và
`declarations: Maybe<ShapeDeclarations>`). Các hàm trợ giúp thẻ thuần túy
(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) và
các ghim bất biến quyết định được (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
chạy trực tiếp trong Verum mà không cần đi vào nhân.

## Các kiểu đặc tả CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` vận hành hóa các nguyên thủy luật kiến trúc CVE
được đóng gói tùy chọn bên trong `ShapeDeclarations` (khởi tạo rỗng qua
`shape_declarations_empty()`).

| Kiểu | Biến thể / Trường | Hàm trợ giúp thuần túy & ngữ nghĩa |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Chỉ `StructuralReadiness` là nội dung chuẩn tắc của trục CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Các cog `[T]` ở chế độ nghiêm ngặt không công bố rõ ràng sẽ kích hoạt `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Các tuyên bố không phải CHL thiếu neo sẽ kích hoạt `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — ngưỡng trục kiến thiết đủ |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — ngưỡng trục kiểm chứng đủ |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — ngưỡng sẵn sàng cấu trúc đủ |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Kết thúc kiểm toán nghiêm ngặt khi đạt các ngưỡng; bỏ qua nó trong chế độ nghiêm ngặt sẽ kích hoạt `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` sửa đổi luật kiến trúc; `L2Refinement` tinh chỉnh phương pháp luận) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Bản ghi nguồn gốc có cấu trúc cho các khiếm khuyết được báo cáo đối với chính kiến trúc |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Bộ phân loại điểm bất động theo tính chất phổ dụng với các hàm tạo thông minh `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Diễn đạt lại các hình thái mô-đun tự quy chiếu thành `(T_X, Fix(T_X))`; vắng mặt trên các hình thái tự quy chiếu sẽ kích hoạt `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Chỗ giữ chỗ kiểm thử: `self_reference_witness_unspecified()`. |

`FixpointCategory` có các biến thể `CompleteMetricSpace`, `CompleteLattice`,
`CocompleteCategory` và `CustomCategory(Text)`; `EndomorphismClass`
có `Contracting`, `Monotone`, `ContinuousFunctor` và
`CustomEndomorphismClass(Text)`; `FixpointTheorem` có `Banach`,
`Tarski`, `Adamek` và `Custom(Text)`.

## Bản thể học năng lực tùy chỉnh (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Mọi `Capability.CustomCapability(name)` được dùng trong khai báo `@arch_module(...)`
phải xuất hiện trong `ATS_V_CANONICAL_CAPABILITIES` (hoặc một sổ đăng ký
được mở rộng theo kho ngữ liệu). Các tên tùy chỉnh chưa đăng ký sẽ thất bại ở
bước kiểm tra bản thể học năng lực để một cog không thể tự chế thẻ đặc quyền
ngay tại chỗ.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Mô tả |
| --- | --- | --- |
| `"logger"` | `false` | Đích ghi log có cấu trúc để phát ra các bản ghi log |
| `"metrics"` | `false` | Bộ phát số liệu (metrics) cho bộ đếm, đồng hồ đo (gauge) và biểu đồ tần suất |
| `"tracing"` | `false` | Bộ phát span truy vết phân tán |
| `"config_read"` | `false` | Quyền truy cập chỉ đọc vào kho cấu hình |
| `"config_admin"` | `true` | Biến đổi cấu hình cấp quản trị |
| `"supervisor_spawn"` | `false` | Khởi chạy tác vụ con trong cây giám sát có cấu trúc |
| `"kernel_intrinsic"` | `true` | Gọi một hàm nội tại của nhân qua `@kernel_discharge` |

Tất cả các mục chuẩn tắc hiện đều mang `deprecation: Maybe.None`.

## Danh mục phản mẫu (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` liệt kê 46 phản mẫu chuẩn tắc thuộc năm nhóm,
mỗi mẫu được ánh xạ tới một mã `ATS-V-AP-NNN` ổn định bởi
`anti_pattern_code_str` và một định danh ngắn bởi `anti_pattern_name`.
`anti_pattern_full_roster()` trả về tất cả 46 mục (được ghim bởi
`anti_pattern_roster_size_invariant()`), và
`anti_pattern_is_proof_honesty` nhận diện nhóm tính trung thực chứng minh.

| Nhóm | Mã | Các mẫu đại diện |
| --- | --- | --- |
| Cốt lõi năng lực & hợp thành | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Mở rộng ranh giới, vòng đời & bản thể học | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Các nhánh tình thái-thời gian MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Nhóm vệ sinh diễn đạt CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Nhóm trung thực chứng minh & chống gian lận phần thưởng | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Mỗi `AntiPatternViolation` mang `code`, `severity: Severity`
(`Error`, `Warning`, hoặc `Hint`, được gắn thẻ bởi `severity_tag`), `summary`,
`human_message` và `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` cung cấp `cog_name` và `parent_module: Maybe<Text>`
(mặc định qua `diagnostic_context_default()`).

## Phép tính Kiến trúc Tình thái-Thời gian (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC mô hình hóa kiến trúc như một hàm tử từ thời gian, quyết định và
người quan sát tới các hình thái mô-đun bằng `TimePoint` (`Past(Int)`, `Now`,
`Future(Int)`, `Counterfactual(Text)`), `Decision` / `DecisionOption`,
`Observer` (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`),
`ArchProposition` (`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution` (`ComplexityClass`, `Reversibility`),
`CounterfactualPair` và `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Các hàm trợ giúp thuần túy và ghim tính đúng đắn: `time_point_tag`,
`time_point_precedes` (dàn không tuyến tính; các nhánh phản thực tế phân biệt
không so sánh được), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (danh sách chính xác năm người quan sát, được ghim bởi
`observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) và `time_counterfactual_branches_isolated`.

## Lập luận phản thực tế (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

Đánh giá "giả sử nếu" không phá hủy so sánh các quyết định `ModuleShape` cơ sở
và thay thế trên 11 phép chiếu `ArchMetric` cơ sở cộng với
`CustomMetric(Text)` (`MetricValue`: `IntegerMetric`, `FloatMetric`,
`CategoricalMetric`, `UnknownMetric`) và đánh giá mỗi mệnh đề ổn định
thành một `InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`,
`HoldsAltOnly`, `HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Các hàm trợ giúp và ghim thuần túy: `arch_metric_tag`, `metric_value_tag`,
`invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (trả về `true` khi và chỉ khi
`invariant_evaluations` khác rỗng và mọi mục đều là
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` và `empty_invariants_unstable_pin`.

## Bộ phân tích liên hợp (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Mô hình hóa các phép tái cấu trúc dưới dạng cặp hàm tử liên hợp `F: Old → New ⊣ G: New → Old`
trên bốn bộ nhận diện chuẩn tắc (`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`) cộng với `CustomAdjunction(Text)`
với `RefactoringDirection` (`Forward` hoặc `Backward`). Phép phân tích trả về
một `AdjunctionAnalysis` mang `PreservedCoverage`, `GainedCoverage`
và `AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Các chuỗi tuần tự hợp thành
thông qua `RefactoringChain` và `ChainAnalysis`; chuỗi rỗng bị từ chối
bởi `chain_acceptance_predicate` (được ghim bởi `empty_chain_rejected_pin`
và `verdict_acceptance_uniqueness_pin`). Các hàm trợ giúp thuần túy:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` và `all_gain_holds`.

## Bộ kiểm tra tương đương Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` tổng hợp các bản ghi `ObserverAgreement`
(`AgreementStatus`: `Agree` hoặc `Disagree`) so sánh các phép chiếu
`ShapeObservation` (`EndUserView`, `PeerCogView`, `StakeholderView`,
`AuditorView`, `AdversaryView`) trên danh sách năm người quan sát chuẩn tắc:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` trả về `true` khi và chỉ khi `agreements`
khác rỗng và `all_agreements_agree` thỏa mãn; `count_disagreements`
kiểm đếm các mục `Disagree`, và cầu nối nhân
`kernel_arch_yoneda_canonical_roster_complete` đòi hỏi phải có đủ
danh sách năm người quan sát. Các hàm trợ giúp và ghim hỗ trợ:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` và
`agreement_status_disjoint_pin`.

## Hợp thành (`composition.vr`) {#composition-composition-vr}

Phép hợp thành định kiểu `A ⊗ B` trả về `CompositionResult`
(`Composed(ModuleShape)` hoặc `Rejected(List<AntiPatternViolation>)`)
cùng các hàm trợ giúp `composition_result_is_composed`, `composition_result_tag`
và `composition_result_violation_count`. Phép hợp thành hợp lệ kiểm tra
luồng năng lực (`B.requires ⊆ A.exposes`), tương thích nền tảng,
tương thích tầng, tính hợp lệ của địa tầng (không có `LAbs`) và tính không chu trình;
tính kết hợp `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` được hậu thuẫn bởi
`kernel_arch_composition_associative`.

## Bất biến kho ngữ liệu (`corpus.vr`) {#corpus-invariants-corpus-vr}

Kiểm chứng liên cog kiểm tra bốn quy tắc `CorpusInvariant` chuẩn tắc
trên đồ thị phụ thuộc đã mount (trả về bởi
`corpus_invariant_full_list`, được ghim bởi
`corpus_invariant_roster_size_invariant`):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — đồ thị hợp thành không có chu trình trên mọi cog.
- `FoundationConsistency` (`"foundation_consistency"`) — các cog dùng chung một nền tảng hoặc khai báo `@framework(bridge_corpus, ...)` tường minh.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — không có cog nào khai báo `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — mọi năng lực được yêu cầu đều được công khai bởi một cog sản xuất hoặc được đăng ký với `transfers_privilege: true` trong `capability_ontology`.

`CorpusReport` tổng hợp `total_cogs` và `violations: List<CorpusViolation>`
với các hàm trợ giúp `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` và `corpus_report_is_load_bearing`.

## Bộ điều phối pha (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` phản ánh trình điều khiển pha trong nhân ở
`crates/verum_kernel/src/arch_phase.rs` (được nối vào đường ống biên dịch
giữa suy diễn kiểu và sinh mã VBC trong
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). Pha này duyệt
mọi mô-đun mà không thoát sớm để tất cả lỗi phân tích cú pháp và vi phạm
phản mẫu cùng lộ diện trong một lượt duyệt.

Công khai `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`, cùng các hàm trợ giúp thuần túy
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
và `composition_verification_is_load_bearing`.

## Các cầu nối giải trừ nhân chứng minh (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Mọi phép kiểm tra kiến trúc không quyết định được trong `core.architecture` đều được
khai báo dưới dạng một tiên đề `@framework(ats_v, ...)` mang chú thích
`@kernel_discharge("<intrinsic>")` định tuyến trực tiếp tới nhân chứng minh:

| Mô-đun con | Các tiên đề `@kernel_discharge` | Mối quan tâm được giải trừ |
| --- | --- | --- |
| `anti_patterns.vr` (cốt lõi cơ sở) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Kỷ luật năng lực cốt lõi, ranh giới, hợp thành, vòng đời, nền tảng, bao đóng CVE, điều phối đầy đủ 46 mẫu và chứng cứ tính đúng đắn đầu-cuối |
| `anti_patterns.vr` (bao đóng gia cố) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Xác thực năng lực tùy chỉnh đã đăng ký, tính đầy đủ Yoneda năm người quan sát, bao đóng CVE vô điều kiện cho `Lifecycle.Theorem`, và xác thực văn phạm tài nguyên `consumes` |
| `anti_patterns.vr` (vệ sinh diễn đạt CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Giải trừ theo từng mẫu cho `ATS-V-AP-033` đến `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Bất biến cấu trúc tình thái-thời gian và `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Bộ máy bất biến và chỉ số phản thực tế không phá hủy |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Phân loại tái cấu trúc liên hợp và phân tích chuỗi |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Bộ kiểm tra tương đương Yoneda năm người quan sát |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Tính hợp lệ của `A ⊗ B` và ghim tính kết hợp |
| `corpus.vr` | `kernel_arch_corpus_verify` | Bộ duyệt bất biến kho ngữ liệu liên cog (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Trình điều khiển pha ATS-V của trình biên dịch (`run_arch_phase`) |

## Đối chiếu hai phía {#cross-side-alignment}

Các nguyên thủy phía nhân nằm trong `crates/verum_kernel/src/arch*.rs`,
và `crates/verum_kernel/tests/k_arch_v_alignment.rs` ghim chặt hai phía với nhau
để bất kỳ sai lệch nào về biến thể, trường, thẻ hay hàm trợ giúp đều đánh trượt CI
trước khi hợp nhất. Điều này tuân theo cùng kỷ luật một-nguồn-chân-lý duy nhất
như `crates/verum_common/src/well_known_types.rs` và
`core/base/primitives.vr`.

## Trạng thái {#status}

| Tệp | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `mod.vr` | **partial** | — (tổng hợp xuất lại các mô-đun con đã được xác minh) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Xem thêm {#see-also}

- [Kiến trúc suy diễn và ghim cố định](../architecture-types/ats-v2-direction.md) — vai trò tách biệt của khai báo tác giả, phụ thuộc suy diễn và nghĩa vụ chứng minh.
- [Stdlib → proof](./proof.md) — giải trừ nhân chứng minh và chứng chỉ.
- [Stdlib → math](./math.md) — các địa tầng MSFS và sổ đăng ký framework được tham chiếu bởi `@arch_module`.
- [Stdlib → action](./action.md) — các thực thi phía DC và kiểm chứng tính nhất quán.
