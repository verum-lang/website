---
sidebar_position: 3
title: liên thông lý thuyết
description: "Sổ đăng ký lý thuyết, dịch mở rộng Kan, kiểm toán tính nhất quán hạ tầng, giao thức trao đổi JSON-RPC, tọa độ MSFS, bao đóng tương đẳng Nieuwenhuis-Oliveras và các cầu nối Morita liên khung."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên toàn bộ 5 mô-đun con trong core-tests/theory_interop: bridges ở trạng thái complete (với oc_dc_bridge mang bộ kiểm thử partial riêng), còn core, protocol, congruence_closure, coord và coord_ordinal mang độ bao phủ partial; tính tương đương AOT gốc và các bộ kiểm thử MsfsCoord/MsfsTheoremCoord được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/vi/docs/stdlib/theory-interop"
---

# `core.theory_interop` — các phần tử gốc trao đổi lý thuyết {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` tổ chức, chuyển dịch và kiểm toán **các lý thuyết được biểu diễn hình thức** như những đối tượng trong một ∞-topos. Mô-đun hướng tới hạ tầng chứng minh và các công cụ bên ngoài (cầu nối bộ chứng minh định lý, plugin IDE và trình dịch có LLM hỗ trợ) nhằm trao đổi hoặc so sánh các lý thuyết hình thức giữa các hệ thống.

- **Tầng vòng:** Vòng 5 (`domain`) trong `core/rings.toml`; mô-đun con nhẹ phụ thuộc `core.theory_interop.coord` nằm thấp hơn ở **Vòng 3 (`runtime`)** để `core.math.frameworks.registry` và các công cụ kiểm toán có thể phân giải tọa độ mà không phải kéo theo toàn bộ tầng ∞-topos hay JSON-RPC.
- **Đường dẫn gắn kết (mount):** `core.theory_interop` (các mô-đun con `core`, `protocol`, `coord`, `congruence_closure` và `bridges`).

:::caution{title="Đối tượng sử dụng"}
Nếu bạn đang viết mã ứng dụng thông thường, bạn không cần mô-đun này. Nếu bạn đang xây dựng công cụ kiểm chứng, cầu nối trợ lý chứng minh hoặc dịch vụ so sánh lý thuyết tự động trên nền Verum, hãy đọc tiếp.
:::

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Vòng | Phép toán |
| --- | --- | --- |
| `core.theory_interop.core` | Vòng 5 | Nạp lý thuyết, chuyển dịch khẳng định (thủ công hoặc có oracle hỗ trợ), kiểm tra tính nhất quán hạ tầng, kiểm toán đồ thị phụ thuộc và phân loại phán quyết |
| `core.theory_interop.protocol` | Vòng 5 | Kiểu dây JSON-RPC 2.0, trình phân tích tham số định kiểu, máy chủ có trạng thái và bộ điều phối phương thức |
| `core.theory_interop.coord` | Vòng 3 | Phân loại phán quyết cản trở (`TranslationVerdict`), đại số `Ordinal` đếm được và tọa độ MSFS `(framework, ν, τ)` |
| `core.theory_interop.congruence_closure` | Vòng 5 | Bao đóng tương đẳng Nieuwenhuis–Oliveras trên các DAG hạng nền hữu hạn |
| `core.theory_interop.bridges` | Vòng 5 | Sổ đăng ký cầu nối Morita liên khung (`MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`) và các dấu hiệu chuyển dịch có hướng |

## Ngăn xếp kiến trúc {#architecture-stack}

`core.theory_interop` là **tầng ứng dụng** phía trên nền tảng toán học thuộc [`core.math`](/vi/docs/stdlib/math). Các bên tiêu thụ khác của `core.math` — kiểm chứng, siêu định lý tính đúng đắn của nhân và logic phân tách — không phải gánh chi phí nhập khẩu một máy chủ JSON-RPC hay sổ đăng ký cầu nối.

```text
Tầng ứng dụng liên thông lý thuyết (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — Máy chủ JSON-RPC (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Vòng 3)
 ├── congruence_closure.vr — Bao đóng tương đẳng hạng nền Nieuwenhuis-Oliveras
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, sổ đăng ký MoritaBridgePair
        │
        ▼
Nền tảng toán học (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, lan truyền trạng thái
 ├── infinity_topos.vr  — ∞-topos, hạ tầng (descent), vi phạm tính nhất quán
 ├── kan_extension.vr   — Lan/Ran, phạm trù dấu phẩy, cản trở (obstruction)
 ├── quantum_logic.vr   — trạng thái nhận thức lượng tử, ma trận mật độ
 ├── giry.vr            — monad Giry, LlmOracle, sample_above
 ├── cohesive.vr        — các tình thái gắn kết (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, mở rộng nhận thức
 └── hott.vr            — HoTT lập phương, kiểu đường đi, phép tương đương
```

## Chọn mô-đun con liên thông lý thuyết {#choosing-a-theory-interop-submodule}

| Nhu cầu | Sử dụng | Bề mặt chính |
| --- | --- | --- |
| Nạp đồ thị khẳng định, chạy các bản dịch thủ công hoặc có oracle hỗ trợ, kiểm tra tính nhất quán hạ tầng và kiểm toán chu trình/liên kết treo | `core.theory_interop.core` | `TheoryRegistry`, `load_theory`, `translate`, `translate_with_oracle`, `check_coherence`, `audit_theory` |
| Phơi bày sổ đăng ký lý thuyết, chuyển dịch, kiểm toán và kiểm tra tính nhất quán qua ranh giới JSON-RPC 2.0 nghiêm ngặt | `core.theory_interop.protocol` | `TheoryInteropServer`, `JsonRpcRequest`, `handle_request`, `serve_request` |
| Phân giải tọa độ MSFS `(framework, ν, τ)`, so sánh số thứ tự đếm được hoặc phân loại phán quyết cản trở ở Vòng 3 | `core.theory_interop.coord` | `Ordinal`, `MsfsCoord`, `MsfsTheoremCoord`, `TranslationVerdict`, `verdict_of` |
| Quyết định tính bằng nhau hạng nền trên các DAG hữu hạn với bảo đảm dừng | `core.theory_interop.congruence_closure` | `Term`, `EquationSet`, `congruence_close`, `closure_merged`, `closure_representative` |
| Kiểm tra sổ đăng ký cầu nối Morita hai chiều (`OC ↔ DC`, `OWL 2 ↔ HTT`) hoặc chạy các quyết định chuẩn (gauge) kiến thiết | `core.theory_interop.bridges` | `MoritaBridgePair`, `registered_morita_pairs`, `owl2_to_htt`, `htt_to_owl2`, `oc_dc_bridge` |
| Sử dụng các phần tử gốc toán học bên dưới hoặc chứng giải chứng minh nhân độc lập mà không cần JSON-RPC hay cầu nối | [`core.math`](/vi/docs/stdlib/math), [`core.proof`](/vi/docs/stdlib/proof) | `epistemic`, `infinity_topos`, `kan_extension`, `ProofCertificate` |

## Bắt đầu nhanh {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Các phép toán cốt lõi (`core.theory_interop.core`) {#core-operations-core-theoryinterop-core}

### Sổ đăng ký và nạp lý thuyết {#registry-and-theory-loading}

`new_registry()` trả về một `TheoryRegistry` rỗng. `list_theories(&registry)` trả về các tên đã đăng ký theo thứ tự nạp. `find_theory(&registry, &name)` trả về `Maybe<&LoadedTheory>`. `load_theory(&mut registry, theory)` trả về `Maybe.None` đối với tên rỗng hoặc trùng lặp mà không tiêu thụ tay cầm; mỗi lý thuyết được chấp nhận nhận một tay cầm số nguyên tuần tự tiếp theo bắt đầu từ `1`.

`Theory.new(name)` tạo một đồ thị khẳng định rỗng có tên. `add_claim(claim)` chấp nhận mỗi định danh khẳng định khác rỗng đúng một lần theo thứ tự chèn (thứ tự này xác định các chỉ mục số nguyên dùng trong ánh xạ khẳng định). `add_dependency(source, target)` ghi nhận một cạnh tiên quyết từ một khẳng định đã biết, từ chối đích rỗng và cạnh trùng lặp trong khi vẫn giữ lại các đích bị thiếu để trình kiểm toán báo cáo chúng dưới dạng tham chiếu treo.

| Kiểu / Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | Sổ đăng ký trên bộ nhớ gồm các lý thuyết đã nạp và các bản dịch đã ghi nhận |
| `new_registry` | `fn() -> TheoryRegistry` | Tạo một sổ đăng ký rỗng (`next_handle: 1`) |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | Phương thức: `handle(&self) -> Int`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | Đăng ký một tên lý thuyết duy nhất, khác rỗng |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | Mượn một mục lý thuyết đã đăng ký theo tên |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | Các tên đã đăng ký theo thứ tự tiếp nhận |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | `true` khi và chỉ khi tồn tại một bản ghi dịch cho `(source, target)` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Xác thực và ghi nhận (hoặc thay thế nguyên tử) một ánh xạ khẳng định; ánh xạ không hợp lệ bảo toàn mọi bản ghi trước đó |

### Chuyển dịch và ánh xạ có oracle hỗ trợ {#translation-and-oracle-assisted-mapping}

Mỗi khẳng định đích nhận một khe trong `TranslationResult`. `optimistic_rank(index)` trả về hạng trạng thái nguồn mạnh nhất được ánh xạ tới đích đó, và `conservative_rank(index)` trả về hạng yếu nhất (cả hai đều trả về `Maybe.None` cho đích chưa được ánh xạ hoặc chỉ mục ngoài phạm vi). `target_count()` đếm tất cả các khẳng định đích, kể cả những khẳng định chưa được ánh xạ.

Đối với mỗi đích được ánh xạ, cản trở cục bộ là `min(|conservative - original| / max(original, 1), 1.0)`. Mỗi đích chưa ánh xạ đóng góp `1.0`. `quality()` bằng `1.0 - average_obstruction()`, và một lý thuyết đích rỗng có chất lượng `1.0`.

| Kiểu / Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | Tương ứng được lưu trữ giữa hai lý thuyết có tên |
| `TranslationResult` | Phương thức: `target_count(&self) -> Int`, `optimistic_rank(&self, index: Int) -> Maybe<Int>`, `conservative_rank(&self, index: Int) -> Maybe<Int>`, `average_obstruction(&self) -> Float`, `maximum_obstruction(&self) -> Float`, `quality(&self) -> Float` | Biên trạng thái theo từng đích và thống kê cản trở tổng hợp |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | Đánh giá một hàm bộ phận gồm các cặp `(source_idx, target_idx)`; trả về `Maybe.None` khi lặp lại chỉ mục nguồn hoặc chỉ mục ngoài phạm vi |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | Truy vấn `sample_above(oracle, &ctx, confidence)` cho từng khẳng định nguồn bằng một `ContextEmbedding` suy ra từ ID khẳng định, phân giải các ID khẳng định đích khớp, bỏ qua các mục ngoài từ vựng hoặc độ tin cậy thấp, và ủy quyền cho `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | Phân loại `result.average_obstruction()` qua `verdict_of` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | `true` đối với mọi phán quyết khác `TranslationVerdict.Untranslatable` |

### Kiểm tra tính nhất quán {#coherence-checking}

`check_coherence(&registry, &pairs)` kiểm tra các bản dịch đã ghi nhận đối với các cặp tên lý thuyết có thứ tự được cung cấp. Bản ghi bị thiếu sẽ tạo ra vi phạm; đối với các cặp có thể hợp thành, hàm kiểm tra xem các khẳng định đã ánh xạ có đi tiếp vào lý thuyết kế tiếp hay không và so sánh các bản dịch trực tiếp với các bản dịch hợp thành cùng độ lệch.

`CoherenceResult` triển khai `Display` và `Debug` (`Eq` cố ý được lược bỏ vì `Obstruction` mang theo `List<CoherenceViolation>`).

| Kiểu / Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | Phương thức: `violation_count(&self) -> Int`, `obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | Kiểm tra tính nhất quán hạ tầng trên các bản dịch đã ghi nhận |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `true` cho `Coherent`, `false` cho `Obstruction` (kể cả khi `severity == 0.0`) |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | Trả về `global_quality` khi `Coherent`, hoặc `max(0.0, 1.0 - severity)` khi `Obstruction` |

### Kiểm toán phụ thuộc (`AuditResult`) {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` lan truyền các trạng thái xuyên qua đồ thị khẳng định (hạ cấp các khẳng định có tiên quyết mang trạng thái yếu hơn) và duyệt đồ thị theo cách lặp để phát hiện chu trình và tham chiếu treo. Độ khỏe (health) được tính là `1.0 - min(total_issues / claim_count, 1.0)` (hoặc `1.0` khi `claim_count == 0`). `audit_meta()` kiểm toán siêu lý thuyết ba khẳng định dựng sẵn `T_meta`.

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

Các phương thức truy cập trên `AuditResult` (có các trường riêng tư theo mô-đun): `name(&self) -> Text`, `claim_count(&self) -> Int`, `dependency_count(&self) -> Int`, `status_change_count(&self) -> Int`, `cycle_count(&self) -> Int`, `dangling_count(&self) -> Int` và `health(&self) -> Float`.

Các định lý hình thức đã chứng minh nội bộ (`@verify(formal)`, `proof by auto`, riêng tư theo mô-đun trong `core.theory_interop.core`): `yoneda_fully_faithful`, `translation_quality_bounded`, `coherent_translations_compose`, `meta_audit_succeeds` và `zero_obstruction_exact`.

## Giao thức dây JSON-RPC (`core.theory_interop.protocol`) {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### Kiểu phong bì và trình trợ giúp phản hồi {#envelope-types-and-response-helpers}

| Kiểu / Hàm | Chữ ký / Trường | Ngữ nghĩa |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *(các trường riêng tư)* | Hàm tạo `JsonRpcRequest.new(id, method, params)`; `id = -1` đánh dấu thông báo |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *(các trường riêng tư)* | Bộ truy cập `id(&self) -> Int`, `result(&self) -> Maybe<Text>`; đúng một trong hai trường `result` hoặc `error` được điền |
| `JsonRpcError` | `{ code: Int, message: Text }` *(các trường riêng tư)* | Triển khai `Display`, `Debug`, `PartialEq`, `Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | Hàm tạo tiện lợi gán `id = 1` |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` khi và chỉ khi `resp.result` là `Maybe.Some(_)` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | `true` khi và chỉ khi `resp.error` là `Maybe.Some(_)` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | Trả về mã lỗi số học, hoặc `0` khi không có lỗi |

### Bản ghi tham số định kiểu và bộ phân tích {#typed-parameter-records-and-parsers}

Các bộ giải mã tham số phân tích một tài liệu JSON hoàn chỉnh thông qua phép phân tích JSON nghiêm ngặt (`core.encoding.json.parse_strict`) và từ chối khóa đối tượng trùng lặp, trường lạ bên trong thân lý thuyết, hoặc định danh rỗng. Một `body` khi nạp hoặc mảng cặp (`map` / `pairs`) có thể được truyền trực tiếp dưới dạng JSON hoặc lồng nhau dưới dạng chuỗi mã hóa JSON.

| Bản ghi | Trường | Hàm phân tích |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *(trường riêng tư)* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — kỳ vọng `name` và `body` (`claims` và/hoặc `dependencies`) |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *(các trường riêng tư)* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — kỳ vọng `source`, `target`, và `map` tùy chọn |
| `AuditParams` | `{ theory_name: Text }` *(trường riêng tư)* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — kỳ vọng `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *(trường riêng tư)* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — kỳ vọng `pairs` |

Mỗi đối tượng khẳng định trong `body.claims` phải mang chính xác bốn trường: `id`, `claim_type` (tên biến thể của `ClaimType`), `content` và `status` (tên biến thể của `EpistemicStatus`).

### Máy chủ và danh mục phương thức {#server-and-method-catalogue}

`new_server()` trả về một `TheoryInteropServer` rỗng. `handle_request(&mut server, req)` (được bọc bởi `serve_request`, hàm này được tái xuất tại gốc bao quát `core.theory_interop`) điều phối một yêu cầu và trả về phản hồi của nó.

| Phương thức | Tham số | Kết quả JSON thành công |
| --- | --- | --- |
| `theory/list` | Đối tượng JSON (`{}`) | Mảng các tên lý thuyết đã đăng ký theo thứ tự nạp |
| `theory/load` | `name`, `body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`, các số đếm (`claims`, `dependencies`, `status_changes`, `circular_dependencies`, `dangling_references`) và `health` (kiểm toán một bản chụp thuộc sở hữu) |
| `claim/translate` | `source`, `target`, `map` tùy chọn | `optimistic_count`, `conservative_count`, `obstruction_avg`, `obstruction_max`, `quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` hoặc `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | Đối tượng JSON (`{}`) | Kết quả kiểm toán `T_meta` dựng sẵn |

**Các mã lỗi do bộ điều phối trả về:**

| Mã | Ý nghĩa |
| --- | --- |
| `-32601` | Phương thức không xác định |
| `-32602` | Tham số không hợp lệ hoặc sai định dạng, tên lý thuyết trùng lặp, hoặc ánh xạ khẳng định ngoài phạm vi |
| `1001` | Không tìm thấy lý thuyết có tên tương ứng trong sổ đăng ký |
| `1002` | Cặp lý thuyết được yêu cầu không có bản dịch được ghi nhận trong quá trình `theory/coherence` |

Ví dụ payload tham số cho `theory/load`:

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Cầu nối liên khung (`core.theory_interop.bridges`) {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` đăng ký các gói dấu hiệu chuyển dịch có hướng thành các mục `MoritaBridgePair` thống nhất được kiểm toán bởi `verum audit --bridge-discharge`.

| Thành phần | Chữ ký / Giá trị | Ngữ nghĩa |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | Bản ghi siêu dữ liệu cho một cặp cầu nối hai chiều |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | `true` khi và chỉ khi `pair.verdict` là `TranslationVerdict.Morita` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | Ủy quyền cho `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | `true` khi và chỉ khi `pair.forward_markers == pair.inverse_markers` |
| `bridge_round_trip_property` | `axiom` gắn `@framework(diakrisis, ...)` | Khẳng định tính đúng đắn tổng quát khẳng định ghép cặp cân bằng và khứ hồi chấp nhận được |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`, `inverse: "dc_enactment"`, `1` / `1` dấu hiệu | Cặp Morita AC/OC đã đăng ký |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`, `inverse: "lurie_htt"`, `31` / `31` dấu hiệu | Cặp Morita OWL 2 ↔ HTT đã đăng ký cho phân mảnh DL khả quyết |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | Trả về `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` và `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

Cầu nối xuôi (`owl2_to_htt.vr`) ánh xạ các toán tử Ngữ nghĩa Trực tiếp OWL 2 (`core.math.frameworks.owl2_fs`) sang ảnh phạm trù HTT của Lurie (presheaf, đơn xạ, cặp liên hợp, giới hạn/đối giới hạn và hàm tử làm giàu), và cầu nối ngược (`htt_to_owl2.vr`) ánh xạ các ảnh HTT đó ngược về tiền ảnh OWL 2 cho phân mảnh DL khả quyết. Cả hai cầu nối đều khai báo **31 tiên đề chuyển dịch công khai theo cặp** khớp với `MORITA_PAIR_OWL2_HTT` (`forward_markers: 31`, `inverse_markers: 31`) trên sáu tầng: 5 tiên đề cấp lớp, 6 tiên đề thuộc tính đối tượng, 8 tiên đề cờ đặc trưng, 7 tiên đề biểu thức lớp, 2 tiên đề cá thể và 3 tiên đề thuộc tính dữ liệu (`DataProperty`, `DataSomeValuesFrom`, và `DataAllValuesFrom`).

Mọi tiên đề trong cả `owl2_to_htt.vr` lẫn `htt_to_owl2.vr` đều được tham số hóa bằng nhân chứng trên giao thức `Interpretation` của OWL 2 và các biểu thức nguồn với mệnh đề `ensures` có cổng kiểm soát `Interpretation` không tầm thường.

:::note{title="Phạm vi phân mảnh OWL 2 ↔ HTT"}
Tương đương Morita là trung thực đối với phân mảnh Ngữ nghĩa Trực tiếp OWL 2 DL mà không tiêm giả định thế giới đóng; các đối tượng HTT bậc cao hơn bên ngoài phân mảnh DL khả quyết chỉ được xấp xỉ.
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

Thao tác trên `Articulation` và `Enactment` từ `core.action`:

| Thành phần | Loại / Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | Liên hợp trái `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | Liên hợp phải `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | Đại diện chuẩn tắc đồng nhất trên phân mảnh hiện tại |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | Nhân chứng tương đương/phân tách kiến thiết |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | So sánh các phát biểu đã chuẩn hóa một cách kiến thiết |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | Phân loại tính khả quyết vận hành |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | Hiện trả về bảo thủ `GaugeVerdict.SemiDecidable` cho mọi cặp |
| `RoundTripCertificate`, `Sigma1Certificate`, `UndecidabilityReduction` | Bản ghi nhân chứng | Các nhân chứng có cấu trúc cho các tiên đề Chương 16 của Diakrisis (`round_trip_property`, `gauge_decidability_finite`, `gauge_semi_decidability_recursive`, `gauge_undecidable_general`) |

## Tọa độ MSFS và đại số thứ tự (`core.theory_interop.coord`) {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` mã hóa các số thứ tự đếm được dạng `ω · n + k` nhỏ hơn `ε_0` bằng `{ public omega_coefficient: Int, public finite_offset: Int }`, được sắp xếp theo thứ tự từ điển. Cả hai thành phần đều phải không âm; các hàm tạo bảo toàn đầu vào `Int` thô cho mục đích chẩn đoán, trong khi các cặp âm không hợp lệ không có thứ tự số thứ tự hay nhãn hợp lệ.

| Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0` (`omega_coefficient: 0, finite_offset: 0`) |
| `ord_finite` | `fn(n: Int) -> Ordinal` | Số thứ tự hữu hạn `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω` (`omega_coefficient: 1, finite_offset: 0`) |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Thứ tự nghiêm ngặt theo từ điển (`omega_coefficient` rồi `finite_offset`); `false` nếu một trong hai toán hạng có thành phần âm |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | Bằng nhau cấu trúc theo từng thành phần (bao gồm cả các cặp không hợp lệ) |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | Giá trị lớn nhất theo thứ tự từ điển; lan truyền toán hạng không hợp lệ nếu một bên không hợp lệ |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | `true` khi và chỉ khi `o` hợp lệ và `o.omega_coefficient == 0` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | `true` khi và chỉ khi `o` hợp lệ và `o.omega_coefficient > 0` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | Kết xuất `"0"`, `"2"`, `"12"`, `"ω"`, `"ω+1"`, `"ω·2+1"`, v.v., hoặc `"invalid"` khi một trong hai thành phần là số âm |

### `MsfsLabel`, `MsfsCoordOrigin`, `MsfsCoord` và `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

Các khai báo tọa độ phân biệt nguồn gốc nhãn `(ν, τ)` của một khung lý thuyết (`tau == true` là nội hàm/intensional, `false` là ngoại diên/extensional) thay vì tự tạo nhãn dự phòng cho các khung không xác định:

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — một nhãn tọa độ `(ν, τ)` hợp lệ.
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`.
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — ghép cặp tên khung với nguồn gốc của nó (`msfs_coord(framework, ordinal, tau)` tạo một mục `MsfsCoordOrigin.Supplied`; `coord_of(articulation)` tra cứu khung của phát biểu trong danh mục dựng sẵn).
- Hàm truy cập: `coord_framework(c) -> Text`,
  `coord_origin(c) -> MsfsCoordOrigin`,
  `coord_label(c) -> Maybe<MsfsLabel>` (trả về `Maybe.None` cho
  `Unregistered`, `MetaClassifier` hoặc các số thứ tự âm không hợp lệ được truyền vào), `coord_as_text(c) -> Text` và `coord_eq(a, b) -> Bool`.
- `auto_induced_epsilon_coord(c)` bảo toàn cùng `MsfsCoord`
  (được kiểm chứng bởi `auto_induced_epsilon_coord_preserves(c)`).

| Khung | Nguồn gốc / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier` (không áp dụng nhãn) | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | ngoại diên (`false`) |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | ngoại diên (`false`) |
| `owl2_fs` | `Catalogue(1)` | nội hàm (`true`) |
| `petz_classification` | `Catalogue(2)` | ngoại diên (`false`) |
| `arnold_catastrophe` | `Catalogue(2)` | nội hàm (`true`) |
| `lurie_htt` | `Catalogue(ω)` | nội hàm (`true`) |
| `connes_reconstruction` | `Catalogue(ω)` | ngoại diên (`false`) |
| `baez_dolan` | `Catalogue(ω + 1)` | nội hàm (`true`) |
| `schreiber_dcct` | `Catalogue(ω + 2)` | nội hàm (`true`) |
| Bất kỳ tên khung nào khác | `Unregistered` (`coord_label` trả về `Maybe.None`) | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }`
tổng hợp các phụ thuộc đa khung của một định lý thông qua
`theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` và kết xuất chúng qua
`theorem_coord_as_text(t)`:

- `dependency_coords(t) -> List<MsfsCoord>` trả về các tọa độ đầu vào theo thứ tự (bao gồm cả trùng lặp và nguồn gốc).
- `dependency_label(t) -> Maybe<MsfsLabel>` trả về `Maybe.Some` chứa giá trị lớn nhất theo thứ tự (`ord_max`) và phép hội `tau` trên mọi đầu vào khi `coords` khác rỗng và mọi phụ thuộc đều có `coord_label` hợp lệ; đầu vào rỗng hoặc bất kỳ phụ thuộc nào chưa có nhãn/không hợp lệ sẽ cho ra `Maybe.None`. Phép gập này tính một cận trên phụ thuộc và không bao giờ thiết lập một cận dưới phán đoán (`minimum_status=unproven`).

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict` (`Morita`, `Strong`, `Moderate`, `Weak`, `Untranslatable`; triển khai `PartialEq`, `Eq`, `Clone`, `Copy`, `Display`, `Debug`) phân loại điểm số cản trở thông qua `verdict_of(obstruction: Float)`. `verdict_as_text` kết xuất các thẻ chữ thường (`"morita"`, `"strong"`, `"moderate"`, `"weak"`, `"untranslatable"`), và `verdict_admits` trả về `true` cho mọi biến thể ngoại trừ `Untranslatable`.

| Cản trở | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## Bao đóng tương đẳng (`core.theory_interop.congruence_closure`) {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` triển khai thủ tục bao đóng tương đẳng hạng nền **Nieuwenhuis–Oliveras** trên `core.collections.union_find.UnionFindInt`. Phép hoàn thành Knuth–Bendix được tránh một cách có chủ đích vì nó có thể phân kỳ; bao đóng tương đẳng bảng chữ ký trên một DAG hạng nền hữu hạn luôn dừng trong tối đa `O(|terms|)` vòng (mỗi vòng băm các chữ ký hạng khác hằng `"symbol|c0,c1,..."` trong `O(|terms| · α(|terms|) · arity_avg · log|terms|)`).

### Tham chiếu API {#api-reference}

| Kiểu / Hàm | Chữ ký / Trường | Ngữ nghĩa |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *(các trường riêng tư)* | Nút trong DAG hạng nền đánh chỉ mục bằng số nguyên (`0..n`) |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | Khởi tạo một hạng và lưu đệm `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | `true` khi và chỉ khi `t.arity == 0` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | Bằng nhau cú pháp trước bao đóng trên `symbol`, `arity` và `args` |
| `Equation` | `{ lhs: Int, rhs: Int }` *(các trường riêng tư)* | Đẳng thức đầu vào `lhs ≡ rhs` trên các ID hạng |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | Khởi tạo một đẳng thức |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *(các trường riêng tư)* | Vũ trụ hạng hữu hạn hoàn chỉnh và các đẳng thức cần đóng |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | Khởi tạo một tập đẳng thức |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *(các trường riêng tư)* | Các lớp tương đương cuối cùng và số lần lặp hội tụ |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | Khởi gieo `UnionFindInt` bằng `eqs.equations` và lặp các phép hợp nhất bảng chữ ký tới điểm bất động |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | ID đại diện chuẩn tắc của lớp tương đương chứa `t_id` |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | `true` khi và chỉ khi `t1_id` và `t2_id` dùng chung một đại diện |

Các tiên đề `@framework(diakrisis, ...)` thuộc ranh giới tin cậy trong `congruence_closure.vr`: `congruence_close_terminates`, `congruence_close_sound`, `congruence_close_complete` và `gauge_decidability_via_congruence_closure`.

### Ví dụ: suy dẫn `f(a) ≡ f(b)` từ `a ≡ b` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) bao phủ `TheoryRegistry`, `load_theory`, `translate`, `check_coherence`, `audit_theory`, `audit_meta`, và các hàm trợ giúp phán quyết |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) bao phủ các bộ phân tích tham số JSON-RPC 2.0, cả sáu phương thức máy chủ, và các nhánh lỗi `-32601`/`-32602`/`1001`/`1002` |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) bao phủ các hàm tạo `Term`, tính bằng nhau cú pháp, lan truyền tương đẳng Nieuwenhuis–Oliveras, và hội tụ điểm bất động |
| `coord.vr` | **partial** | `TranslationVerdict` ([core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)) và `Ordinal` ([core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)) vượt qua dưới trình thông dịch; các bộ kiểm thử `MsfsCoord` / `MsfsTheoremCoord` được theo dõi riêng |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) bao phủ `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT`, và `registered_morita_pairs()`, còn [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) bao phủ `translate`, `inverse`, `canonicalize`, và `decide_gauge_on_fragment`; `htt_to_owl2` trung thực trên phân mảnh DL khả quyết với 31 dấu hiệu nghịch đảo tham số hóa theo nhân chứng ghép cặp 1-1 với `owl2_to_htt` |

## Xem thêm {#see-also}

- **[Stdlib → math](/vi/docs/stdlib/math)** — các cấu trúc ∞-topos, mở rộng Kan, nhận thức và Giry bên dưới.
- **[Stdlib → action](/vi/docs/stdlib/action)** — các kiểu `Articulation` và `Enactment` được tiêu thụ bởi `oc_dc_bridge` và `coord`.
- **[Stdlib → proof](/vi/docs/stdlib/proof)** — các chứng chỉ chứng minh cho các định lý đã chuyển dịch.
- **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)** — cách các định lý đã chuyển dịch xuất hiện dưới dạng khai báo `theorem` của Verum.
- **[Kiểm chứng → tọa độ MSFS](/vi/docs/verification/msfs-coord)** — kiểm toán nhất quán tọa độ vận hành.
- **[Kiểm chứng → OWL 2](/vi/docs/verification/owl2)** — phía OWL 2 của cầu nối `owl2_to_htt`.
- **[Kiểm chứng → tiên đề khung](/vi/docs/verification/framework-axioms)** — kiểm toán các ranh giới `@framework` và `@framework_translate`.
- **[Kiểm chứng → đối ngẫu actic](/vi/docs/verification/actic-dual)** — đối ngẫu AC/OC được hiện thực hóa bởi `oc_dc_bridge`.
- **[Sổ tay → suy luận OWL 2](/vi/docs/cookbook/owl2-reasoning)** — ví dụ suy luận bản thể học đầu-cuối.
