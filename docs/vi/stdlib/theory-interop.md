---
sidebar_position: 3
title: liên thông lý thuyết
description: Sổ đăng ký lý thuyết, chuyển dịch, kiểm tra tính nhất quán và giao thức trao đổi JSON-RPC.
status: partial
locale: "vi"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/vi/docs/stdlib/theory-interop"
---

# `core.theory_interop` — các phần tử gốc trao đổi lý thuyết {#core-theoryinterop-theory-interchange-primitives}

Một mô-đun thư viện chuẩn hướng nghiên cứu dùng để tổ chức, chuyển dịch và
kiểm toán **các lý thuyết được biểu diễn hình thức** như những đối tượng trong một
∞-topos. Dành cho hạ tầng chứng minh và các công cụ bên ngoài
cần trao đổi hoặc so sánh lý thuyết giữa các công cụ
(cầu nối bộ chứng minh định lý, plugin IDE, trình dịch điều khiển bởi LLM).

:::note{title="Đường dẫn mô-đun chuẩn"}
Nhập các API liên thông lý thuyết từ `core.theory_interop` (hoặc các mô-đun con
`core.theory_interop.core`, `protocol`, `coord`,
`congruence_closure` và `bridges`).
:::

:::caution{title="Đối tượng sử dụng"}
Nếu bạn đang viết mã ứng dụng thông thường, bạn không cần mô-đun này.
Nếu bạn đang xây dựng một bộ chứng minh định lý trên nền Verum hoặc
tích hợp các bộ suy luận tự động bên ngoài, hãy đọc tiếp.
:::

## Bố cục mô-đun {#module-layout}

| Mô-đun | Thao tác |
|---|---|
| `core` | Nạp lý thuyết, chuyển dịch khẳng định, kiểm tra tính nhất quán và kiểm toán phụ thuộc |
| `protocol` | Điều phối yêu cầu và mã hóa kết quả JSON |
| `coord` | Phân giải các khung đã công bố thành tọa độ |
| `congruence_closure` | Quyết định đẳng thức giữa các hạng tử có ký hiệu hàm không diễn giải |
| `bridges` | Chuyển dịch giữa các biểu diễn lý thuyết được hỗ trợ |

## Ngăn xếp kiến trúc {#architecture-stack}

`core.theory_interop` là **tầng ứng dụng** của một ngăn xếp toán học lớn hơn nhiều
nằm dưới [`math`](/vi/docs/stdlib/math). Bên gọi chỉ nhận một
API một dòng; lý thuyết phạm trù được giữ tách biệt khỏi vị trí gọi.

Sự phân tách này là có chủ đích. `core/math/` là nơi đặt chuẩn mực của
các phần tử gốc toán học và có thể tái sử dụng từ bất cứ đâu; mô-đun này là
bề mặt hướng người dùng thu hẹp cho liên thông lý thuyết. Những thành phần khác
xây dựng trên `core/math/` — kiểm chứng, siêu định lý về tính đúng đắn của nhân,
logic tách biệt — không phải chịu chi phí nhập một máy chủ JSON-RPC hay một
sổ đăng ký cầu nối.

```
Tầng ứng dụng liên thông lý thuyết (mô-đun này)
 ├── core.vr      — load_theory, translate, check_coherence, audit
 └── protocol.vr  — máy chủ JSON-RPC (theory/list, claim/translate, …)
        │
        ▼
Nền tảng toán học (core/math/)
 ├── epistemic.vr       — EpistemicStatus, Theory và độ phủ khẳng định hữu hạn
 ├── infinity_topos.vr  — ∞-topos, descent, vi phạm tính nhất quán
 ├── kan_extension.vr   — Lan/Ran, phạm trù dấu phẩy, vật cản (obstruction)
 ├── quantum_logic.vr   — trạng thái nhận thức lượng tử, ma trận mật độ
 ├── giry.vr            — monad Giry, oracle LLM
 ├── cohesive.vr        — các dạng thức kết dính (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, mở rộng nhận thức
 └── hott.vr            — HoTT khối (cubical HoTT), kiểu đường đi, đẳng giá
```

## Bắt đầu nhanh {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## Các kiểu lõi {#core-types}

### Sổ đăng ký {#registry}

`new_registry()` trả về một sổ đăng ký trống. `list_theories(&registry)` trả về
các tên theo thứ tự nạp. `find_theory(&registry, &name)` trả về một mục được mượn
khi tên đó hiện diện. `load_theory` trả về `None` đối với tên rỗng hoặc
đã được đăng ký. Lần nạp thành công tiếp theo sẽ nhận được handle kế tiếp.

### `LoadedTheory` {#loadedtheory}

`handle()` định danh mục nhập. `claim_count()` đếm số phát biểu và
`dependency_count()` đếm từng cạnh có hướng riêng lẻ. `snapshot()` trả về
một đồ thị sở hữu cho các thao tác như lan truyền trạng thái.

### Nạp lý thuyết {#loading}

`Theory.new(name)` tạo một đồ thị khẳng định có tên trống. `add_claim(claim)`
chấp nhận mỗi mã định danh khẳng định khác rỗng một lần. Các mã định danh giữ nguyên thứ tự
chèn, qua đó xác định các chỉ số được dùng trong một ánh xạ khẳng định. `add_dependency(source,
target)` ghi lại một cạnh từ khẳng định đã biết tới một điều kiện tiên quyết. Nó từ chối
đích rỗng và các cạnh trùng lặp. Nó giữ lại đích bị thiếu cho trình kiểm toán xử lý.

## Chuyển dịch {#translation}

### `TranslationResult` {#translationresult}

Mỗi đích có một vị trí trong kết quả. `optimistic_rank(index)` trả về
trạng thái mạnh nhất trong số các khẳng định được ánh xạ tới đó. `conservative_rank(index)`
trả về trạng thái yếu nhất. Cả hai đều trả về `None` nếu đích không có đóng góp nào hoặc
chỉ số nằm ngoài phạm vi. `target_count()` bao gồm cả các đích chưa được ánh xạ.

Đối với một đích đã ánh xạ, vật cản (obstruction) là khoảng cách tuyệt đối giữa
hạng trạng thái bảo thủ và hạng trạng thái gốc, chia cho giá trị lớn hơn giữa một và
hạng gốc, giới hạn tối đa là một. Một đích chưa được ánh xạ đóng góp giá trị một.
`quality()` bằng một trừ đi trung bình vật cản. Một đích rỗng có
chất lượng bằng một.

### Các thao tác {#operations}

`translate(&source, &target, &mapping)` trả về `Some(result)` cho một hàm bộ phận
hợp lệ. Mỗi cặp nối một chỉ số nguồn với một chỉ số đích.
Nhiều nguồn có thể ánh xạ tới một đích. Một nguồn bị lặp lại hoặc chỉ số nằm ngoài phạm vi
sẽ trả về `None`.

`registry.translate_claims(&source_name, &target_name, &mapping)` cũng
ghi lại sự tương ứng để phục vụ kiểm tra tính nhất quán. Một lần gọi thành công sẽ thay thế
sự tương ứng trước đó cho cặp có thứ tự đó. Một ánh xạ không hợp lệ sẽ
giữ nguyên bản ghi trước đó.

## Tính nhất quán {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` báo cáo phán quyết. `coherence_quality(&result)`
báo cáo chất lượng toàn cục. Một kết quả bị cản trở cũng phơi bày
`violation_count()` và `obstruction_severity()`.

### Các thao tác {#operations-1}

`check_coherence(&registry, &pairs)` kiểm tra các phép chuyển dịch đã ghi nhận đối với
các cặp tên lý thuyết có thứ tự được cung cấp. Các bản ghi bị thiếu tạo ra vi phạm.
Với một cặp có thể hợp thành, nó kiểm tra xem các khẳng định đã ánh xạ có thể đi tiếp vào
lý thuyết tiếp theo hay không. Khi tồn tại phép chuyển dịch trực tiếp, nó so sánh các
đích khẳng định thực tế và độ lệch giữa phép chuyển dịch trực tiếp với phép chuyển dịch hợp thành.

## Kiểm toán {#auditing}

`audit_theory(&mut theory)` lan truyền các trạng thái xuyên suốt đồ thị khẳng định.
Một khẳng định có điều kiện tiên quyết yếu hơn có thể bị hạ bậc. Kết quả báo cáo
số lượng thay đổi trạng thái, các chu trình phụ thuộc và tham chiếu lơ lửng được phát hiện,
cũng như số lượng khẳng định và cạnh. Thao tác RPC kiểm toán trên một ảnh chụp sở hữu.
`audit_meta()` kiểm toán đồ thị ba khẳng định tích hợp sẵn.

## Giao thức JSON-RPC (`protocol.vr`) {#json-rpc-protocol-protocol-vr}

### Các kiểu phong bì {#envelope-types}

Khởi tạo một yêu cầu bằng `JsonRpcRequest.new(id, method, params)`. ID là
một số nguyên và các tham số là văn bản đối tượng JSON. Phản hồi giữ nguyên ID.
Các phản hồi thành công mang văn bản JSON trong `result()`. Khi thất bại,
`error_code(&response)` trả về mã lỗi dạng số.

### Bản ghi tham số định kiểu {#typed-parameter-records}

Bộ giải mã đọc toàn bộ một tài liệu JSON và từ chối các khóa đối tượng giải mã
trùng lặp. Phần thân nạp chứa các mảng tùy chọn `claims` và `dependencies`.
Một khẳng định cung cấp `id` duy nhất, `claim_type`, nội dung văn bản `content`
và `status` sử dụng tên các biến thể từ `core.math.epistemic`. Mỗi
phụ thuộc là một cặp mã định danh khẳng định. Một ánh xạ chuyển dịch chứa các cặp
chỉ số nguyên. Một yêu cầu nhất quán chứa các cặp tên lý thuyết.
Phần thân hoặc mảng cặp cũng có thể được cung cấp dưới dạng chuỗi mã hóa JSON.

### Máy chủ {#server}

`new_server()` trả về một máy chủ trống. `handle_request(&mut server, request)`
(cũng được tái xuất tại gốc mô-đun dưới tên `serve_request`)
tiêu thụ một yêu cầu và trả về phản hồi tương ứng. Một khẳng định, ánh xạ hoặc
phụ thuộc sai định dạng sẽ trả về lỗi `-32602` trước khi máy chủ công bố trạng thái mới.
Nạp một tên đã tồn tại cũng gây lỗi. Một lý thuyết không xác định trả về
`1001`. Một yêu cầu nhất quán không có phép chuyển dịch đã ghi nhận trả về
`1002`. Các phương thức không xác định trả về `-32601`.

### Danh mục phương thức {#method-catalogue}

| Phương thức | Tham số | Kết quả |
|---|---|---|
| `theory/list` | Đối tượng | Các tên lý thuyết đã đăng ký theo thứ tự nạp |
| `theory/load` | `name`, `body` | Tên đã đăng ký và handle |
| `theory/audit` | `theory` | Số lượng, thay đổi trạng thái, số chu trình và tham chiếu lơ lửng, tình trạng |
| `claim/translate` | `source`, `target`, tùy chọn `map` | Số lượng mở rộng, vật cản trung bình và tối đa, chất lượng |
| `theory/coherence` | `pairs` | Phán quyết nhất quán và chất lượng toàn cục hoặc mức độ nghiêm trọng |
| `meta/audit` | Đối tượng | Kết quả kiểm toán tích hợp sẵn |

## Ví dụ {#example}

Một yêu cầu nạp có thể mang một đối tượng JSON thông thường làm phần thân.

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## Cầu nối liên khung (`bridges/`) {#cross-framework-bridges-bridges}

Các phép chuyển dịch cụ thể giữa những khung bên ngoài có tên xác định. Mỗi
cầu nối là một tạo tác chịu tải được đăng ký với các dấu đánh dấu
`@framework(...)` và được kiểm toán bởi
`verum audit --bridge-discharge`.

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — cặp Morita {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

**Cặp tương đương Morita** giữa Ngữ nghĩa trực tiếp OWL 2 ↔ Lý thuyết Topos bậc cao (HTT).
Cầu nối thuận (`owl2_to_htt.vr`) ánh xạ
mọi toán tử OWL 2 sang ảnh phạm trù của nó trong HTT
(tiền bó / đơn cấu / cặp liên hợp / phạm trù hàm tử);
cầu nối nghịch (`htt_to_owl2.vr`) ánh xạ mọi ảnh HTT ngược lại
tiền ảnh OWL 2 của nó. **31 dấu đánh dấu theo mỗi chiều**, ghép cặp
1-1.

**Một mục đăng ký duy nhất.** Cặp này được đăng ký trong
`bridges/mod.vr` với tên `MORITA_PAIR_OWL2_HTT`, sử dụng
bản ghi thống nhất `MoritaBridgePair` biểu diễn mọi cặp cầu nối
mà Verum cung cấp. Không có bộ phân loại `Fidelity` riêng cho từng cầu nối
hay mô-đun khứ hồi riêng cho từng cầu nối: kiểu liệt kê chuẩn
`TranslationVerdict` từ `core.theory_interop.coord`
phân loại mọi cặp một cách đồng nhất, và một tiên đề duy nhất
`bridge_round_trip_property` bảo chứng cho khẳng định về tính đúng đắn
của mọi cặp.

**Khẳng định về tính đúng đắn.** Phép chuyển dịch trung thực theo W3C OWL 2 Direct
Semantics §5.6 — không ngầm chèn giả thiết thế giới đóng (closed-world assumption).
Tính tương đương Morita được cam kết về mặt cấu trúc thông qua
việc ghép cặp dấu đánh dấu thống nhất và tiên đề duy nhất
`bridge_round_trip_property` bảo chứng cho mọi cặp đã đăng ký.

**Tham chiếu chéo:**

- [Kiểm chứng → tích hợp OWL 2](/vi/docs/verification/owl2)
  — toàn bộ ngăn xếp OWL 2.
- [Sổ tay thực hành → suy luận OWL 2](/vi/docs/cookbook/owl2-reasoning)
  — minh họa đầu-cuối kiểu Pizza.
- [Gói khung `owl2_fs`](/vi/docs/verification/framework-axioms)
  — danh mục tiên đề khung.

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

Cầu nối thao tác trên các bản ghi `Articulation` và `Enactment` từ
`core.action`. `translate(articulation)` tạo một enactment chứa
articulation được cung cấp. `inverse(enactment)` trả về articulation
đã lưu đó, bảo toàn khung, trích dẫn và dòng lịch sử của nó.

`canonicalize(articulation)` trả về đầu vào của nó. `decide_gauge_on_fragment`
so sánh các articulation đã chuẩn hóa và trả về một `GaugeDecision` kiến thiết
(`Equivalent { canonical_rep }` hoặc
`Distinct { left_normal, right_normal }`). Vị từ gauge
`gauge_verdict_for(&left, &right)` nhận hai articulation và trả về
`GaugeVerdict.SemiDecidable` cho mọi cặp. Mô-đun cũng định nghĩa các
bản ghi chứng nhân `RoundTripCertificate`, `Sigma1Certificate`, và
`UndecidabilityReduction`, cùng với các tiên đề khung Diakrisis trên
các kiểu này. `bridges/mod.vr` đăng ký cả `MORITA_PAIR_OC_DC` và
`MORITA_PAIR_OWL2_HTT` trong `registered_morita_pairs()`.

---

## Tọa độ MSFS (`coord.vr`) {#msfs-coordinate-coord-vr}

`coord_of(articulation)` trả về một `MsfsCoord` chứa tên khung của nó,
một số thứ tự ν và giá trị Boolean τ. Giá trị τ đúng được biểu diễn là nội hàm (intensional)
và giá trị τ sai được biểu diễn là ngoại diên (extensional). Tên khung xác định
tọa độ. Hai articulation có cùng khung nhưng khác
trích dẫn sẽ có cùng tọa độ.

| Khung | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| Mọi tên khung khác | 0 | intensional |

`Ordinal` lưu một hệ số nguyên của ω và một phần bù hữu hạn.
`ord_omega_times_plus(n, k)` tạo ω·n + k. `ord_lt` so sánh
hệ số trước rồi mới đến phần bù. `theorem_coord` giữ nguyên các tên khung
theo thứ tự đầu vào và lấy số thứ tự lớn nhất. Giá trị τ của nó là intensional
khi mọi đầu vào đều là intensional. Một đầu vào rỗng có số thứ tự bằng không và τ là
intensional.

`verdict_of(obstruction)` phân loại phép chuyển dịch theo điểm vật cản của nó.
`verdict_admits` chấp nhận bốn phán quyết đầu tiên trong bảng.

| Vật cản | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| Trên 0 đến 0.05 | `Strong` |
| Trên 0.05 đến 0.20 | `Moderate` |
| Trên 0.20 đến 0.50 | `Weak` |
| Trên 0.50 | `Untranslatable` |

---

## Bao đóng tương đẳng (`congruence_closure.vr`) {#congruence-closure-congruenceclosure-vr}

Một cơ chế bao đóng tương đẳng dựa trên union-find cho mảnh đẳng thức
của các lý thuyết được nhập vào. Được dùng bởi luồng phát lại SMT (SMT-replay) khi
nền tảng tin cậy cần nhận diện các đẳng thức cấu trúc được nâng lên
từ đối tượng chứng minh của bộ chứng minh bên ngoài. Phần triển khai là
E-graph chuẩn theo kiểu Nelson-Oppen kết hợp với các đại diện thương.

---

## Trạng thái {#status}

| Tệp | Trạng thái | Ghi chú |
|---|---|---|
| `core.vr` | **undocumented** | đầy đủ load / translate / check_coherence / audit — chưa có bộ kiểm thử tuân thủ trong `core-tests/` |
| `protocol.vr` | **undocumented** | sáu phương thức JSON-RPC (`theory/list`, `theory/load`, `theory/audit`, `claim/translate`, `theory/coherence`, `meta/audit`) — chưa có bộ kiểm thử tuân thủ trong `core-tests/` |
| `congruence_closure.vr` | **undocumented** | union-find + quy tắc tương đẳng + bão hòa — chưa có bộ kiểm thử tuân thủ trong `core-tests/` |
| `coord.vr` | **unverified** | sổ đăng ký đầy đủ + bộ phân giải tọa độ số thứ tự — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / hỗn hợp | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) bao phủ `MORITA_PAIR_OC_DC`, `MORITA_PAIR_OWL2_HTT` và `registered_morita_pairs()`; `htt_to_owl2` bao phủ mảnh DL khả quyết không chứa ∞-nhóm phỏng |

## Xem thêm {#see-also}

- **[math → infinity_topos](/vi/docs/stdlib/math)** — các cấu trúc
  ∞-topos nền tảng.
- **[math → kan_extension](/vi/docs/stdlib/math)** — phép chuyển dịch hàm tử
  bảo toàn định lý.
- **[proof](/vi/docs/stdlib/proof)** — chứng chỉ chứng minh cho các định lý
  được chuyển dịch.
- **[Kiểm chứng → chứng minh](/vi/docs/verification/proofs)** — cách các định lý
  chuyển dịch qua liên thông trở thành khai báo `theorem` trong Verum.
- **[Kiểm chứng → tọa độ MSFS](/vi/docs/verification/msfs-coord)** —
  cơ chế nhất quán tọa độ khi vận hành.
- **[Kiểm chứng → OWL 2](/vi/docs/verification/owl2)** — phía OWL 2
  của cầu nối `owl2_to_htt`.
- **[Kiểm chứng → actic-dual](/vi/docs/verification/actic-dual)** —
  tính đối ngẫu AC/OC mà `oc_dc_bridge` hiện thực hóa.
