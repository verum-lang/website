---
sidebar_position: 1
title: Kiểm chứng tiệm tiến
description: "Tài liệu Verum: Kiểm chứng tiệm tiến."
locale: "vi"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/vi/docs/verification/gradual-verification"
---

# Kiểm chứng tiệm tiến {#gradual-verification}

> Một chương trình duy nhất trải dài trên toàn bộ phổ kiểm chứng — kiểm tra thời gian chạy
> cho nguyên mẫu, phân tích tĩnh cho mã thông thường, chứng minh hình thức
> cho các bất biến quan trọng, và chứng minh được chứng nhận kiểm chứng chéo cho
> nhân.

Kiểm chứng trong Verum mang tính **ngữ nghĩa, không phụ thuộc backend**. Bạn chọn
mức độ bạn muốn được chứng minh (*ý định*); trình biên dịch chọn
kỹ thuật thực hiện (*hiện thực hóa*). Điều này cho phép bộ giải nội bộ
được cải thiện mà không làm thay đổi mã người dùng, đồng thời cho phép một dự án duy nhất
pha trộn các chiến lược theo từng tệp.

## Bắt đầu nhanh {#quick-start}

Kết hợp `@verify(static)` cho các hàm trợ giúp thông thường với `@verify(formal)` tại nơi
một hàm phải chứng minh hậu điều kiện (`ensures result >= 0`) qua SMT:

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## Chọn chiến lược khởi đầu {#choosing-a-starting-strategy}

Hầu hết các dự án leo dần qua bốn nấc thang khi mã nguồn trưởng thành hơn:

| Giai đoạn | Thuộc tính | Bạn nhận được gì | Cách dùng điển hình |
|---|---|---|---|
| 1. Nguyên mẫu | `@verify(runtime)` | Kiểm tra khẳng định động, không có chi phí biên dịch SMT | Kịch bản thăm dò và các nhánh thử nghiệm |
| 2. Mã thường nhật | `@verify(static)` | Kiểm tra kiểu, phân tích CBGR và kiểm tra cấu trúc nhanh | Mặc định cho logic ứng dụng |
| 3. Bất biến cốt lõi | `@verify(formal)` | Chứng minh SMT định tuyến theo năng lực cho `requires`/`ensures` và tinh chỉnh | Bất biến miền nghiệp vụ, bộ phân tích cú pháp, máy trạng thái |
| 4. Đảm bảo trọng yếu | `@verify(thorough)` / `reliable` / `certified` | Chạy đua danh mục bộ giải, đồng thuận chéo giữa các bộ giải và chứng chỉ được nhân kiểm tra lại | Nguyên thủy mật mã, bộ cấp phát, nhân an toàn |

## Kiến trúc hai tầng {#two-layer-architecture}

Ý định kiểm chứng trong Verum đi qua **hai tầng tách biệt**.
Việc hiểu rõ cả hai tầng là ranh giới giữa việc viết các chú thích chỉ
tình cờ biên dịch được và việc viết các chú thích định tuyến nghĩa vụ chứng minh
đến đúng nơi bạn mong muốn.

### Tầng 1 — dải chuyển tiếp thời gian biên dịch (`VerificationLevel`) {#layer-1-compile-time-gradient-verificationlevel}

Đây là công tắc thô ba trạng thái `Runtime | Static | Proof` dùng để
điều hướng các quyết định của *đường ống biên dịch*: có gọi tầng SMT hay không,
có phát sinh kiểm tra khẳng định thời gian chạy hay không, có tạo chứng chỉ
chứng minh hay không. Được định nghĩa trong `verum_verification::level`.

### Tầng 2 — chiến lược vận hành (`VerifyStrategy`) {#layer-2-operational-strategy-verifystrategy}

Đây là kiểu liệt kê theo từng nghĩa vụ gồm mười ba chiến lược
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`
dùng để điều hướng các quyết định của *bộ giải và kiểm chứng*: backend nào, giới hạn thời gian
mạnh đến đâu, có chạy đua danh mục bộ giải (portfolio) hay không, có yêu cầu kiểm chứng
chéo hay không, có cưỡng chế tính mạch lạc vận hành hay không, hoặc có coi mục tiêu là bài toán tổng hợp hay không. Được định nghĩa trong
`verum_smt::verify_strategy`; các hàm trợ giúp bộ chuyển đổi nhận biết chiến lược nằm trong
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`.

Mỗi thuộc tính `@verify(strategy)` bạn viết đều được chiếu lên
*cả hai* tầng — dải chuyển tiếp thô điều khiển đường ống, còn chiến lược tinh
điều khiển bộ giải.

## Mười ba chiến lược {#the-thirteen-strategies}

Sản xuất văn phạm `verify_strategy` (xem
[Tham chiếu văn phạm — Hàm](../reference/grammar-ebnf.md#2-5-functions))
chấp nhận mười ba từ khóa chuẩn tắc, bao gồm chín chiến lược cốt lõi, ba
chiến lược *mạch lạc* (*coherence*), và một chiến lược *định kiểu độ phức tạp* (*complexity-typed*). Mỗi chiến lược có một
hành vi vận hành **riêng biệt** (không gộp bí danh `proof` vào
`formal` hay `reliable` vào `thorough`):

| Chiến lược          | Số thứ tự ν    | Dải chuyển tiếp | Cơ chế hoạt động | Khi nào sử dụng |
|---------------------|:--------------:|-----------------|------------------|-----------------|
| `runtime`           | 0              | Runtime  | chỉ kiểm tra khẳng định thời gian chạy; không dùng SMT | dựng nguyên mẫu, bản dựng phát triển |
| `static`            | 1              | Static   | kiểm chứng tĩnh ở mức kiểu; không gọi bộ giải trên đường dẫn nhanh | đường dẫn nhanh mặc định |
| `fast`              | 2              | Proof    | bộ định tuyến năng lực với giới hạn thời gian 0.3×; kết quả unknown không chặn biên dịch | phát triển lặp nhanh |
| `complexity_typed`  | 3              | Proof    | kiểm chứng số học giới hạn (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0); thời gian đa thức; ngân sách CI ≤ 30 s | giao thức mật mã, thời gian thực, nhúng |
| `formal`            | ω              | Proof    | kiểm chứng SMT đầy đủ, bộ định tuyến năng lực chọn backend | mặc định khuyến nghị cho môi trường sản xuất |
| `proof`             | ω + 1          | Proof    | khối chiến thuật do người dùng cung cấp; nhân kiểm tra lại. Áp đảo SMT và cho phép quy nạp. | định lý, bổ đề nền tảng |
| `thorough`          | ω · 2          | Proof    | chạy đua danh mục với giới hạn thời gian 2× — thành công đầu tiên thắng; bắt buộc `decreases` / `invariant` / `frame` | các nghĩa vụ khó |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + hai bộ chuyển đổi bộ giải phải cùng trả về UNSAT; mọi bất đồng → UNKNOWN | mã trọng yếu, kiểm toán bảo mật |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + kiểm chứng chéo và các kiểm tra hình thành nhân (chứng chỉ gốc dùng `.vproof` / `verum-native/1`) | mã an toàn trọng yếu, kiểm toán có kiểm chứng chéo |
| `coherent_static`   | ω · 2 + 3      | Proof    | α-cert + khẳng định ε ký hiệu; đa thức theo `\|P\|·\|φ\|`; CI ≤ 60 s | mạch lạc yếu; phương án dự phòng sản xuất |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α-cert + bộ giám sát ε thời gian chạy; giới hạn vết thực thi; CI ≤ 5 min | mạch lạc lai; giám sát thời gian chạy |
| `coherent`          | ω · 2 + 5      | Proof    | kiểm tra α/ε hai chiều qua cầu nối 108.T; hàm mũ đơn; CI ≤ 30 min | mã an toàn trọng yếu đòi hỏi mạch lạc vận hành toàn phần |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | coi mục tiêu là bài toán tổng hợp; bộ định tuyến năng lực điều phối tới bộ chuyển đổi hỗ trợ tổng hợp (dựa trên SyGuS) | tổng hợp chương trình, điền lỗ hổng, sinh bất biến |

**Tính đơn điệu nghiêm ngặt.** Các số thứ tự ν được ghim cố định để bậc thang
đơn điệu nghiêm ngặt:

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**Bộ ba mạch lạc.** Họ `coherent_*` hiện thực hóa Định lý
18.T1 (tính mạch lạc vận hành): đối với một chương trình `P` với thuộc tính `φ`,
chiến lược `coherent` nghiêm ngặt kiểm chứng CẢ α-chứng chỉ tĩnh
LẪN bộ giám sát ε thời gian chạy cho đối ngẫu `T_108(φ)` và bác bỏ
phán quyết nếu và chỉ nếu một trong hai phía thất bại hoặc chúng bất đồng. Các biến thể
đa thức / giới hạn vết cung cấp các phương án dự phòng thực tế. Xem
[Tính mạch lạc vận hành](./coherence.md) để biết các kiểu mang của thư viện
chuẩn và ngữ nghĩa của chúng.

**Chiến lược `complexity_typed`.** Định tuyến mục tiêu qua
tầng số học giới hạn (V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0
theo `core.math.frameworks.bounded_arithmetic`). Quá trình kiểm chứng chạy trong
*thời gian đa thức* theo lớp độ phức tạp của hệ thống, và kết quả
weak-AFN-T (Định lý 137.T) bảo đảm rằng không có L_Abs nào có thể được
hiện thực hóa bên trong tầng yếu — kiểm chứng số học giới hạn
yếu hơn nghiêm ngặt so với kiểm chứng số học đầy đủ nhưng đi kèm
ngân sách hiệu năng khả thi.

Bất biến Diakrisis ν nằm ở cấp độ các số thứ tự đếm được;
kiểu liệt kê `verum_smt::verify_strategy::NuOrdinal` của Verum mã hóa chính xác
mười ba tầng để một phép kiểm tra CI có thể khẳng định thứ hạng phân biệt cho từng
chiến lược. Xem
[trang tọa độ MSFS](msfs-coord.md#2-the-ordinal-type) để biết
mã hóa dạng chuẩn Cantor đầy đủ dùng cho tọa độ cấp định lý.

**Tính trực giao của `synthesize`.** `synthesize` *trực giao về mặt hình thái*
với bậc thang tuyến tính: nó trả về một cặp `(GoalShape, WitnessShape)`
thay vì một phán quyết Bool, nên ν của nó là một **cận trên**,
chứ không phải giá trị cố định. Một phép tổng hợp thành công thu gọn về
ν của chiến lược chứng nhân (theo MSFS Thm 4.4).

`proof` là lựa chọn mà `verum verify` sử dụng khi không truyền `--mode`;
`@verify` không có đối số mặc định là `formal` (giải quyết SMT đầy đủ).

### Nơi diễn ra việc điều phối {#where-the-dispatch-lives}

Khi trình biên dịch gặp `@verify(thorough)` trên một hàm, chuỗi xử lý là:

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   (được gọi bởi `verum_verification::ladder_dispatch::dispatch_via_smt_solver`
   khi có cung cấp `ast_assertions` có cấu trúc; các pha kiểm chứng của
   trình biên dịch sản xuất hiện chưa khởi tạo trực tiếp `SmtBackendSwitcher`)
   tạm thời chuyển sang `BackendChoice::Portfolio`, chạy song song mọi
   backend đủ năng lực, chấp nhận thành công đầu tiên, và khôi phục lại
   backend của bên gọi.

`certified` còn kết hợp việc thực thi danh mục với
`verum_smt::portfolio_executor::solve_cross_validate`, hàm chạy hai kỹ thuật
kiểm chứng trực giao và phát sinh lỗi cứng nếu chúng bất đồng — bắt được
các sai lệch của bộ giải hoặc mã hóa thay vì gộp chúng vào một định lý đã
chấp nhận.

### Ánh xạ cấp dự án {#project-level-mapping}

Để xem cấu hình cấp dự án tương ứng và các ghi đè theo từng mô-đun,
hãy xem lược đồ `[verify]` / `[verify.modules."..."]` bên dưới.

## Yêu cầu một chiến lược {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

Các lệnh CLI tương ứng (bao gồm các chế độ điều khiển CLI `compare`, `cubical`, và
`dependent`):

```bash
verum verify --mode runtime      # chỉ dùng các khẳng định thời gian chạy
verum verify --mode proof        # SMT đầy đủ (mặc định)
verum verify --mode thorough     # chạy đua danh mục + bắt buộc chứng minh dừng/bất biến
verum verify --mode certified    # kiểm chứng chéo + chứng chỉ được nhân kiểm tra lại
verum verify --mode compare      # chạy song song thời gian chạy + chứng minh
verum verify --mode cubical      # chứng minh tập trung vào chiến thuật lập phương
verum verify --mode dependent    # chứng minh tập trung vào kiểu phụ thuộc
```

Ở cấp dự án, thiết lập các giá trị mặc định trong mục `[verify]` của tệp `verum.toml`
(lưu ý: các ghi đè theo mô-đun `[verify.modules."..."]` được lược đồ manifest phân tích dưới dạng khóa định hướng tương lai và hiện chưa được nối vào bộ điều phối kiểm chứng):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # write .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

Các hệ số nhân giới hạn thời gian theo từng chiến lược được áp dụng: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

## Cơ chế thực sự của từng chiến lược {#what-each-strategy-actually-does}

### `runtime` {#runtime}

Các tinh chỉnh trở thành các lời gọi `assert`. Mệnh đề `ensures` trở thành
kiểm tra sau khi trả về. Một thất bại sẽ gây panic cho tác vụ hiện tại. Hữu ích cho
việc lặp nhanh.

### `static` {#static}

- **Luồng dữ liệu**: thu hẹp kiểu theo luồng điều khiển. `if x > 0 { ... }`
  tăng cường thông tin của `x` bên trong nhánh.
- **CBGR**: lược bỏ kiểm tra thế hệ, phân tích thoát (escape analysis), nâng cấp
  tầng tham chiếu (được tài liệu hóa trong
  **[nội bộ cbgr](/vi/docs/architecture/cbgr-internals#compile-time-analysis-suite)**).
- **Định kiểu tinh chỉnh**: các vị từ được kiểm tra qua quy tắc kiểu con; không
  gọi bộ giải trên đường dẫn nhanh.

### `formal` {#formal}

Khi một tinh chỉnh hoặc hợp đồng không thể được giải tỏa về mặt cú pháp,
trình biên dịch dịch nó sang SMT-LIB và điều phối qua
**bộ định tuyến năng lực** (xem **[Định tuyến SMT](/vi/docs/verification/smt-routing)**).
Bộ định tuyến chọn một bộ chuyển đổi dựa trên tổ hợp lý thuyết của nghĩa vụ.

Kết quả được lưu đệm theo khóa dấu vân tay SMT-LIB — một chứng minh vẫn
còn hiệu lực cho đến khi hàm hoặc các phụ thuộc của nó thay đổi. Thời gian biên dịch
tăng tuyến tính theo số lượng nghĩa vụ *mới*.

### `proof` {#proof}

Sử dụng một khối chiến thuật `proof { … }` / `proof by …` tường minh do
người dùng cung cấp và được nhân chứng minh kiểm tra, hỗ trợ quy nạp và các
bước có cấu trúc vượt ra ngoài phạm vi giải tỏa hoàn toàn tự động bằng SMT.

### `fast` {#fast}

Giống như `formal` nhưng giới hạn thời gian của bộ giải giảm xuống còn 30 % mức cơ sở,
và các chiến lược không tầm thường (danh mục, trích xuất chứng minh) được bỏ qua.
Các mục tiêu cần nhiều hơn vài trăm mili-giây sẽ trả về là
"unknown" thay vì làm nghẽn quá trình biên dịch.

### `thorough` {#thorough}

Cho chạy đua song song các chiến lược hiện có — SMT trực tiếp, SMT với
gợi ý lượng từ, tìm kiếm chứng minh, bao đóng đồng dư — và chấp nhận
kết quả thành công đầu tiên, đồng thời cưỡng chế bắt buộc các đặc tả
`decreases`, `invariant`, và `frame`. Giới hạn thời gian bằng 2× mức cơ sở.

### `reliable` {#reliable}

Chạy `thorough` và yêu cầu các bộ chuyển đổi bộ giải độc lập phải đồng thuận
về `unsat`. Mọi bất đồng giữa các backend sẽ trở thành `unknown` thay vì
âm thầm chấp nhận một phía.

### `certified` {#certified}

Chạy `reliable` kèm kiểm chứng chéo thông qua một kỹ thuật kiểm chứng trực giao
(`solve_cross_validate`) và các kiểm tra hình thành nhân. Sự bất đồng giữa
hai đường ống là một lỗi biên dịch cứng. Các hạng tử chứng minh gốc đóng được
kiểm tra qua `verum check-proof` (`.vproof`) và trình kiểm tra khả chuyển
`verum-native/1`. Lưu ý rằng `verum export` hỗ trợ `typed-ir` và `owl2-fs` và
từ chối các định dạng trợ lý chứng minh bên ngoài (Lean, Coq, Agda, Dedukti,
Metamath) với mã thoát `106` trước khi ghi đầu ra — xem
[Xuất chứng minh](./proof-export.md).

### `synthesize` {#synthesize}

Coi mục tiêu là một *bài toán tổng hợp*: cho trước một đặc tả,
hãy sinh ra một hạng thức (thân hàm, chứng nhân, chiến thuật) thỏa mãn nó.
Hữu ích để điền các nghĩa vụ chứng minh hoặc tạo khung mã đáp ứng
một hợp đồng.

## Nghĩa vụ chứng minh {#proof-obligations}

Khi trình biên dịch không thể giải tỏa một nghĩa vụ về mặt cú pháp, nó
sinh ra một nghĩa vụ có dạng như sau:

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

Nghĩa vụ được điều phối qua bộ định tuyến năng lực và đưa tới
một bộ chuyển đổi đơn lẻ, trình thực thi danh mục, hoặc trình đánh giá chiến thuật
tùy theo chiến lược đã chọn.

## Đo lường từ xa và thống kê {#telemetry-and-stats}

Đo lường từ xa được bật mặc định và có thể tắt qua `[verify] enable_telemetry`. Sau một bản dựng
có chạm tới bất kỳ bước kiểm chứng nào:

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # định dạng máy đọc được
$ verum smt-stats --reset       # xóa sau khi in
```

Số liệu thống kê được lưu bền vững tại `.verum/state/smt-stats.json` khi
`[verify] persist_stats = true` (mặc định).

## Tiên đề khung — làm minh bạch ranh giới tin cậy {#framework-axioms-making-trusted-boundaries-visible}

Không phải mọi định lý đều có thể — hoặc nên — được chứng minh lại từ những nguyên lý
sơ khai nhất. Một số kết quả đến từ phần còn lại của toán học: Lý thuyết Topos
bậc cao của Lurie, Tính kết dính vi phân của Schreiber, định lý tái cấu trúc của
Connes, phân loại Petz về các metric lượng tử đơn điệu, các dạng chuẩn thảm họa
Arnold–Mather, tính mạch lạc ba-phạm trù Baez–Dolan, v.v. Verum cho phép bạn *giả định*
những kết quả này làm tiên đề trong khi vẫn giữ ranh giới hoàn toàn minh bạch.

### Khai báo một tiên đề khung {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` là một thuộc tính có kiểu.
Định danh là một tên khung ngắn gọn, máy đọc được (theo quy ước
khớp với một tệp tại `core/math/frameworks/<name>.vr`); trích dẫn
là một tham chiếu tự do cho con người đọc nhằm chỉ rõ kết quả cụ thể đang được
giả định.

### Liệt kê ranh giới tin cậy {#enumerating-the-trusted-boundary}

Trước khi chấp nhận một kho ngữ liệu chứng minh, mọi nhà thẩm định bên ngoài đều muốn xem
tập hợp chính xác các kết quả tin cậy mà kho đó dựa vào. Verum xuất tập hợp đó
theo yêu cầu:

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

Các thuộc tính `@framework(...)` sai định dạng (sai cấu trúc đối số) khiến
lệnh thoát với mã khác không, nhờ đó CI đặt cổng kiểm soát «không có tiên đề ẩn».

### Thẻ định lý phân tầng {#stratified-theorem-tags}

Đối với các kho ngữ liệu phân biệt định lý nghiêm ngặt, có điều kiện theo khung, và
phân tầng (hình thức hóa Unitary Holonomic Monism là ví dụ
chuẩn tắc), quy ước là ghi rõ lý do của từng tiên đề trên dòng
`@framework` và sử dụng đầu ra của `verum audit --framework-axioms`
làm dấu vết kiểm toán chuẩn tắc — cơ sở tin cậy của mọi định lý chỉ cách một
lệnh grep tệp đơn giản.

## Nhân tin cậy — `verum_kernel` {#the-trusted-kernel-verumkernel}

Toàn bộ bộ máy chứng minh ở trên (suy diễn kiểu trong `verum_types`, chiến thuật
trong `verum_verification`, điều phối SMT trong `verum_smt`, NbE lập phương,
sổ đăng ký tiên đề khung) sinh ra các hạng thức chứng minh trong một **phép tính
có kiểu tường minh**. Một crate tách biệt — `verum_kernel`, được giữ trong
ngân sách kiểm toán một người thẩm định / một phiên — là **trình kiểm tra
tin cậy duy nhất**. Nếu nhân chấp nhận một hạng thức, định lý
được coi là đã chứng minh; nếu nhân từ chối, không một bước xử lý hạ nguồn nào có thể
cứu vãn nó.

Nhân phơi bày ba điểm vào:

| Điểm vào            | Vai trò |
|---------------------|---------|
| `infer`             | Cho trước một `CoreTerm` và một sổ đăng ký tiên đề, trả về kiểu suy diễn của hạng thức hoặc một `KernelError` có kiểu. |
| `verify_full`       | Cho trước một `CoreTerm` và một kiểu *kỳ vọng*, xác nhận rằng `infer` đồng thuận với kiểu kỳ vọng đó. |
| `replay_smt_cert`   | Xác thực một phong bì `SmtCertificate` (phiên bản lược đồ, backend đã biết, vết khác rỗng, thẻ quy tắc, hàm băm nghĩa vụ) rồi trả về `Err(KernelError.UnsupportedSmtCertificate)` vì các vết bộ giải mờ đục không được tái cấu trúc độc lập hay tin cậy trong nhân. (`replay_smt_cert_with_obligation` còn xác minh thêm hàm băm nghĩa vụ kỳ vọng trước khi gọi `replay_smt_cert`.) |

Mỗi điểm vào nhận ngữ cảnh định kiểu và sổ đăng ký tiên đề dưới dạng
đầu vào chỉ đọc.

Hai tính chất ranh giới rút ra trực tiếp:

1. **Chứng chỉ SMT không được nhân tin cậy.** Vì `replay_smt_cert` bác bỏ
   vô điều kiện các vết bộ giải mờ đục bằng `Err(KernelError.UnsupportedSmtCertificate)`
   sau khi kiểm tra phong bì, một kết quả SMT không thể bị biến thành một
   hạng tử chứng minh được nhân kiểm tra một cách âm thầm. Các nghĩa vụ chỉ
   được giải tỏa bởi SMT (`fast`, `formal`, `thorough`, `reliable`, và các
   kiểm tra `certified` dựa trên SMT) giữ niềm tin vào bộ giải SMT và đường
   ống dịch mã; việc tiếp nhận độc lập vào nhân đòi hỏi một hạng tử chứng minh
   gốc đóng (`.vproof` / `verum-native/1`) được kiểm tra qua `infer` và
   `verify_full`.

2. **Chiến thuật nằm ngoài TCB.** Mọi chiến thuật dựng nên một `CoreTerm`
   đều gửi hạng tử đó tới nhân để kiểm tra kiểu. Một chiến thuật có lỗi có
   thể từ chối xây dựng, hoặc xây dựng một hạng tử sai kiểu, nhưng nó không
   bao giờ thuyết phục được `verum_kernel` chấp nhận một dẫn xuất sai kiểu.

Đối với việc kiểm chứng hạng tử chứng minh gốc, cơ sở tính toán tin cậy tường minh
do đó là:

- trình biên dịch máy chủ và các phụ thuộc liên kết của nó (bất khả kháng),
- vòng lặp `verum_kernel::{check, infer, verify_full}` cùng các
  hàm con của nó (`substitute`, `structural_eq`, các quy tắc vũ trụ), và
- các tiên đề được đăng ký qua `AxiomRegistry::register` (mỗi tiên đề
  mang theo ghi nhận `FrameworkId` của nó).

Đối với các nghĩa vụ được giải tỏa bởi SMT thay vì một `CoreTerm` gốc,
backend bộ giải SMT và lượt dịch `verum_smt::translate` nằm trong ranh giới
tin cậy của các nghĩa vụ đó. Xem
[Kiến trúc → nhân tin cậy](/vi/docs/architecture/trusted-kernel) để biết
bảng hạch toán ranh giới tin cậy đầy đủ.

## Leo lên bậc thang kiểm chứng {#moving-up-the-ladder}

Không có ngày chuyển đổi đồng loạt — các hàm được nâng cấp độc lập:

1. Viết mã ở mức `@verify(runtime)`.
2. Chú thích các bất biến; trình biên dịch báo cáo những gì đã chứng minh được ở
   `@verify(static)`.
3. Bổ sung `ensures` / kiểu tinh chỉnh cho các bất biến bạn quan tâm,
   và thêm `@verify(formal)`.
4. Đối với các bất biến khó chứng minh, nâng lên `@verify(thorough)` hoặc
   `@verify(reliable)`.
5. Đối với 0.01 % mã trọng yếu nhất, sử dụng `@verify(certified)` để kiểm tra
   có kiểm chứng chéo, kiểm tra lại các hạng tử chứng minh gốc đóng bằng
   `verum check-proof`, và kiểm toán các giả định bằng `verum audit`.

## Bề mặt thư viện chuẩn `core.verify` {#the-core-verify-stdlib-surface}

Mã thư viện cần suy luận về trạng thái kiểm chứng của chính nó
sử dụng bản phản chiếu hướng người dùng của các kiểu chính sách nội bộ
được phơi bày dưới `core.verify`:

| Mô-đun                      | Bề mặt API                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [Các chiến lược `VerificationLevel`](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + điều phối chính sách `evaluate_attempt` |
| `core.verify.certificate`   | `CertificateSummary` (góc nhìn chỉ đọc các trường phong bì `verum_kernel::SmtCertificate`) + `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | Giao thức `CoherenceCert`, `CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`, `RoundTripWitness`, `IdentityCoherenceCert`, và `verify_alpha_epsilon_correspondence` (xem [Tính mạch lạc vận hành](./coherence.md)) |

Các mô-đun kiểm chứng siêu lý thuyết dưới `core.verify`
(`kernel_soundness`, `kernel_v0`, `kernel_self_soundness`,
`codegen_soundness`, `separation_soundness`) được gắn kết theo đường dẫn
định danh đầy đủ thay vì tái xuất tại bao quát `core.verify.*`.

Các bên gọi muốn có cùng ngữ nghĩa «chứng minh hoặc dự phòng» mà
trình biên dịch thực thi đều đi qua `evaluate_attempt(level, attempt)
-> outcome`. Bảng kết quả:

| Cấp độ  | `Proven`     | `Failed(r)`                | `Unattempted`                |
|---------|--------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| Tất cả các chiến lược khác, bao gồm `Fast` và các chế độ mạch lạc | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

API mã nguồn và trình biên dịch dùng chung chính sách này cho mọi chiến lược.
`allows_runtime_fallback` chỉ đúng với `Runtime` và `Static`;
chỉ riêng thứ hạng số thứ tự không quyết định việc dự phòng. `Failed(r)` bảo toàn
lý do của nó, trong khi `Unattempted` tạo ra chẩn đoán thiếu nỗ lực chứng minh.
Việc gọi `evaluate_attempt` ánh xạ một kết quả được cung cấp sang một đầu ra; nó
không chạy bộ giải hay thiết lập một chứng minh.

Việc khởi tạo các chứng chỉ thực sự vẫn nằm ở phía nhân;
`CertificateSummary` là một góc nhìn chỉ dùng để kiểm tra, nên
mã người dùng không thể giả mạo các byte vết. Phong bì mang một
trường `schema_version` và một danh sách cặp khóa-giá trị `metadata` tự do
cho ngữ cảnh chẩn đoán; `validate_schema` từ chối mọi
chứng chỉ có phiên bản vượt quá `CERTIFICATE_SCHEMA_VERSION` hiện tại
của nhân.

## Xem thêm {#see-also}

- **[Phản xạ tinh chỉnh](/vi/docs/verification/refinement-reflection)**
  — làm cho các vị từ được phản xạ khả dụng đối với bộ giải.
- **[Định tuyến SMT](/vi/docs/verification/smt-routing)** — cách
  bộ định tuyến năng lực chọn giữa các backend SMT hiện có.
- **[Hợp đồng](/vi/docs/verification/contracts)** — `requires`,
  `ensures`, `invariant`.
- **[Chứng minh](/vi/docs/verification/proofs)** — DSL chiến thuật.
- **[Lập phương & HoTT](/vi/docs/verification/cubical-hott)** — suy luận
  đẳng thức bậc cao.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml#verify-formal-verification)**
  — lược đồ `[verify]` đầy đủ.
- **[Kiến trúc → đường ống kiểm chứng](/vi/docs/architecture/verification-pipeline)**
  — nội bộ phía bộ giải.
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/verification-pipeline#trusted-kernel)**
  — các đường dẫn kiểm tra có tên và khả chuyển, ranh giới tin cậy của chúng,
  và các giới hạn phạm vi hiện tại.
