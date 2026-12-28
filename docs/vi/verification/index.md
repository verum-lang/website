---
sidebar_position: 0
title: Kiểm chứng
slug: "/vi/docs/category/verification"
description: "Tài liệu Verum: Kiểm chứng."
locale: "vi"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Kiểm chứng trong Verum {#verification-in-verum}

Verum kết nối các chương trình thực thi được, hợp đồng và các chứng minh tường minh.
Giao diện kiểm chứng phải làm cho mọi kết quả đều có thể thanh tra được: phát biểu
được kiểm tra, các giả định của nó, cơ chế quyết định và bất kỳ công việc nào còn dang dở.
Các tuyến xử lý khác nhau cung cấp các loại bằng chứng khác nhau. Hãy bắt đầu từ
[ranh giới của nhân](../architecture/trusted-kernel.md) khi một kết quả
sẽ cấp quyền cho các quyết định của một hệ thống khác.

Trang này là **điểm khởi đầu kiến trúc chuyên sâu**. Nó giải thích *bài toán mà
kiểm chứng giải quyết trong Verum*, *cách trình biên dịch mã hóa bài toán đó*,
và *vị trí của từng tính năng trong đường ống xử lý*. Các mục con tiếp theo
lần lượt là góc nhìn cận cảnh vào từng tầng; hãy đọc trang này trước,
rồi điều hướng tới tầng bạn cần.

:::note{title="Ai nên đọc trang này"}
Bất kỳ ai thiết kế chứng minh, mở rộng bộ giải, viết một tiên đề khung,
hoặc kiểm toán cơ sở tính toán tin cậy. Nếu bạn chỉ muốn thêm một
mệnh đề `requires`/`ensures` rồi tiếp tục công việc, hãy bắt đầu tại
[Hợp đồng](./contracts.md).
:::

---

## Bắt đầu nhanh {#quick-start}

Chạy một mô-đun Verum duy nhất kết hợp kiểu tinh chỉnh, hợp đồng hàm, định lý được giải tỏa bởi SMT và hàm `main` thực thi được:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. Luận điểm cốt lõi {#1-the-core-thesis}

Mục tiêu thiết kế là một ngôn ngữ nơi hợp đồng của chương trình, phần hiện thực hóa
và các nghĩa vụ chứng minh luôn giữ liên kết chặt chẽ xuyên suốt quá trình biên dịch.
Kiểu tinh chỉnh diễn đạt các giá trị hợp lệ, khai báo định lý diễn đạt các khẳng định
hình thức, và các chiến lược kiểm chứng lựa chọn cách thức khảo sát các khẳng định đó.

Mối liên kết này bao hàm nhiều nghĩa vụ độc lập: dịch trung thực
phát biểu nguồn, thu được một dẫn xuất hợp lệ, kiểm tra các giả định của nó,
và bảo toàn hành vi thời gian chạy trong quá trình biên dịch. Việc dùng chung
một AST hoặc một hàm băm nghĩa vụ giúp theo dõi các nghĩa vụ đó; bản thân nó không
chứng minh toàn bộ chúng.

Verum cung cấp các cơ chế cụ thể cho công việc này: một trình kiểm tra hạng thức
chứng minh tối thiểu, tích hợp bộ giải, danh mục trích dẫn khung, trình kiểm tra
đối chiếu và bản ghi chứng thực trình biên dịch. Bằng chứng của chúng cần kết hợp
mà không bị đánh đồng lẫn nhau. [Hồ sơ hệ thống tri thức](./knowledge-systems.md)
làm rõ kỷ luật đó cho Noesis và các hệ thống quản lý lý thuyết khác.

---

## 2. Mô hình điều phối hai tầng {#2-the-two-layer-dispatch-model}

Mọi nghĩa vụ chứng minh đều đi qua **hai tầng độc lập**. Tầng thứ nhất
chọn *loại bảo đảm bạn muốn*; tầng thứ hai chọn *bộ máy nào thực thi
bảo đảm đó*. Nhầm lẫn giữa hai tầng này là nguyên nhân phổ biến nhất
dẫn đến các báo cáo lỗi sai hướng — phần lớn vấn đề «chứng minh của tôi chạy chậm»
hoặc «chứng minh của tôi không chạy» là sự lệch pha giữa ý định và bộ máy.

### Tầng 1 — `VerificationLevel` {#layer-1-verificationlevel}

Kiểu liệt kê ba giá trị định nghĩa trong `verum_verification::level`:

| Cấp độ     | Ý định                                                 | Tác động lên đường ống                                                         |
|------------|--------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | Kiểm tra khi thực thi; không yêu cầu chứng minh.       | Biên dịch các kiểm tra tinh chỉnh thành chốt chặn bytecode. Không gọi SMT.     |
| `Static`   | Chứng minh ở thời gian biên dịch; lỗi dựng nếu chứng minh thất bại. | Gọi SMT; báo cáo thất bại qua đường ống chẩn đoán.                |
| `Proof`    | Chứng minh ở thời gian biên dịch VÀ phát sinh chứng chỉ. | Gọi SMT hoặc chứng minh chiến thuật; các hạng tử chứng minh gốc đóng (`.vproof` / `verum-native/1`) được nhân kiểm tra, còn các vết bộ giải SMT mờ đục bị `replay_smt_cert` từ chối với `KernelError::UnsupportedSmtCertificate`. |

Việc chọn cấp độ áp dụng theo từng khai báo, từng tệp, hoặc từng dự án.
Trình biên dịch mặc định dùng `Static` cho mã có kiểu tinh chỉnh và
`Runtime` cho mã còn lại; việc ghi đè nằm trong `verum.toml` (dự án),
`@verify(<strategy>)` (khai báo), hoặc `--mode` (CLI).

### Tầng 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Kiểu liệt kê mười ba chiến lược định nghĩa trong `verum_smt::verify_strategy`,
được sắp xếp dọc theo một bậc thang đơn điệu (với `Synthesize` trực giao):

| Chiến lược        | Ý nghĩa vận hành                                                                                 |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | Phát sinh khẳng định thời gian chạy; không giải tỏa bằng bộ giải lúc biên dịch.                  |
| `Static`          | Phân tích tĩnh bảo thủ (CBGR, luồng dữ liệu, gập hằng, rút gọn biên); không dùng SMT.          |
| `Fast`            | SMT đơn bộ giải với giới hạn thời gian ngắn có chặn (mặc định 100 ms).                           |
| `ComplexityTyped` | Kiểm chứng số học giới hạn trên các tầng thời gian đa thức.                                      |
| `Formal`          | Danh mục SMT với giới hạn thời gian mặc định cân bằng (mặc định 5 s).                            |
| `Proof`           | Khối chiến thuật `proof { … }` tường minh được nhân kiểm tra lại (hỗ trợ quy nạp).               |
| `Thorough`        | `Formal` cộng thêm các mệnh đề `decreases`, `invariant`, và `frame` bắt buộc.                    |
| `Reliable`        | `Thorough` cộng thêm kiểm chứng chéo hai bộ giải yêu cầu đồng thuận trên `unsat`.                |
| `Certified`       | `Reliable` cộng thêm kiểm chứng chéo và các kiểm tra của nhân (hạng tử chứng minh gốc dùng `.vproof` / `verum-native/1`; `verum export` hỗ trợ `typed-ir` và `owl2-fs` và từ chối các định dạng trợ lý chứng minh bên ngoài với mã thoát `106`). |
| `CoherentStatic`  | Kiểm tra khớp nối được chứng nhận đi kèm khẳng định mạch lạc tác động ký hiệu.                   |
| `CoherentRuntime` | Kiểm tra khớp nối được chứng nhận đi kèm bộ giám sát mạch lạc thời gian chạy.                   |
| `Coherent`        | Kiểm chứng khớp nối hai chiều và mạch lạc tác động ở thời gian biên dịch.                        |
| `Synthesize`      | Tìm kiếm nghịch đảo / tổng hợp SyGuS từ đặc tả `ensures` (trực giao với bậc thang).              |

### Ánh xạ sang `VerificationLevel` {#projection-to-verificationlevel}

Ở tầng đường ống thô (`VerificationLevel::from_annotation`),
`runtime` ánh xạ sang `Runtime`, `static` ánh xạ sang `Static`, và tất cả các chiến lược
chứng minh và SMT (`fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
`reliable`, `certified`, `coherent_static`, `coherent_runtime`,
`coherent`, `synthesize`) đều chiếu lên `Proof`, trong khi định tuyến chi tiết
và chính sách giới hạn thời gian/kiểm chứng chéo được điều phối bởi `VerifyStrategy`.
Các bộ chuyển đổi định kiểu ở hạ nguồn (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) và
các cờ CLI `--mode` / `--ladder` / `--coord` từ chối tên chiến lược không xác định
thay vì bỏ qua âm thầm (bộ phân tích cú pháp bề mặt và
`Manifest::validate()` thô chấp nhận các dạng thuộc tính/chuỗi tùy ý).

---

## 3. Đường ống kiểm chứng từ đầu đến cuối {#3-the-verification-pipeline-end-to-end}

Đường dẫn SMT hướng trình biên dịch tổ chức các nghĩa vụ IR thành các giai đoạn bên dưới.
Nó tách biệt với cầu nối mã nguồn `.vproof` tối thiểu. Việc dùng chung một kiểu
dữ liệu mục tiêu không chứng minh rằng mọi dạng mã nguồn đều có bản dịch trung thực;
xem [ranh giới mã nguồn-tới-mục tiêu](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A["AST đã định kiểu"] --> B["Sinh nghĩa vụ"]
    B --> C["Biên dịch sang SMT"]
    C --> D["Điều phối chiến lược"]
    D --> E["Giải / chứng minh"]
    E --> F["Kiểm tra bằng chứng<br/>tuyến đã chọn"]
    F --> G["Chứng chỉ"]
    B -.-> H["Giả thiết<br/>tiên đề<br/>bổ đề"]
    H -.-> C
    D -.-> I["Bộ nhớ đệm"]
    I -.-> D
```

### 3.1 Sinh nghĩa vụ {#3-1-obligation-generation}

Lượt duyệt AST đã định kiểu trong `verum_types` phát sinh **các nghĩa vụ chứng minh
cấp IR** khi kiểm tra từng khai báo. Các nguồn phát sinh:

- **Kiểu tinh chỉnh.** Mọi `Int { p }`, `List<T> { p }`, hoặc bí danh
  tinh chỉnh có tên đều hạ cấp thành một nghĩa vụ tại mỗi điểm gán kết:
  `p` phải thỏa mãn với mọi đầu vào, mọi phép gán, và tại mọi
  lệnh trả về.
- **Hợp đồng hàm.** `requires p` trở thành giả thiết tại đầu vào
  thân hàm; `ensures q` trở thành mục tiêu tại đầu ra thân hàm. Các mệnh đề
  có lượng từ (`forall i in 0..len(xs)`) khai triển thành công thức
  lượng từ hóa phổ quát.
- **Đặc tả vòng lặp.** `invariant p` phải thỏa mãn tại mọi điểm vào và
  điểm ra của thân vòng lặp; `decreases m` phải giảm chặt sau mỗi
  vòng lặp (kiểm tra tính lập cơ sở tốt).
- **Khai báo định lý.** Đường dẫn IR biểu diễn mệnh đề được phát biểu
  và các tiền đề của nó dưới dạng nghĩa vụ. Điều này không hàm ý hỗ trợ trong
  cầu nối mã nguồn tối thiểu: `from_theorem_decl` từ chối các tham số tổng quát/giá trị
  và các mệnh đề `requires` thay vì làm biến đổi mục tiêu hình thức.
- **Mã hóa kiểu dữ liệu đại số (ADT).** Các kiểu không tham số và kiểu biến thể phát sinh
  các tiên đề cấu trúc (rời nhau, vét cạn) — xem
  [Mã hóa ADT](./adt-encoding.md).

Mỗi nghĩa vụ mang theo **vị trí mã nguồn**, **nguồn gốc**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`),
và **ngữ cảnh giả thiết** sang giai đoạn kế tiếp. Không một nghĩa vụ nào
được phát sinh mà thiếu vị trí thực tế — chẩn đoán luôn trỏ về
đoạn mã người dùng đã viết.

### 3.2 Biên dịch sang SMT {#3-2-translation}

Mô-đun `verum_smt::translate` chuyển đổi một nghĩa vụ IR thành một
công thức SMT-LIB. Các trách nhiệm chính:

- **Lựa chọn lý thuyết.** Int / Real / Bool / Bitvector / Array / String
  / Sequence — mỗi hạng thức chọn sort SMT gốc tương ứng.
- **Ký hiệu chưa diễn giải (Uninterpreted symbols).** Một hàm do người dùng định nghĩa
  không đủ điều kiện phản xạ sẽ trở thành một ký hiệu hàm chưa diễn giải;
  hình dạng đối số của nó được bảo toàn nhưng thân hàm bị ẩn khỏi
  bộ giải.
- **Phản xạ tinh chỉnh.** Một hàm thuần túy, biểu thức đơn, có tham số hóa
  mà thân của nó nằm trong phân mảnh dịch được sẽ nhận được một
  tiên đề định nghĩa nhằm ràng buộc ký hiệu của nó, giúp các bộ giải có thể
  suy luận về hành vi của hàm. Xem
  [Phản xạ tinh chỉnh](./refinement-reflection.md).
- **Mã hóa biến thể.** Các ADT sử dụng lược đồ rời nhau/vét cạn
  được mô tả trong [Mã hóa ADT](./adt-encoding.md). Trình biên dịch
  duy trì một sổ đăng ký thẻ biến thể cho mỗi kiểu để các mẫu
  như `x is Cons(_, _)` trở thành các tiên đề đúng đắn.
- **Chọn bộ kích hoạt lượng từ.** Các mệnh đề `forall` / `exists` được
  trích xuất bộ kích hoạt tự động từ hình dạng hạng thức bởi
  `verum_smt::translate::PatternExtractor` và được xác thực về mặt cấu trúc
  với các chẩn đoán `W502` / `W503` / `W504` (bộ kích hoạt được suy diễn
  tự động; không có thuộc tính bộ kích hoạt thủ công).
- **Kênh tiên đề chờ.** Tính cộng độ dài khi nối chuỗi, phần tử đơn vị
  cho tập hợp rỗng, đọc xuyên mảng (`arr.update(i, v).at(i)
  == v`), và các luật đại số tổng quát tương tự chỉ được phát sinh lười
  khi nghĩa vụ có tham chiếu tới chúng.

### 3.3 Điều phối chiến lược {#3-3-strategy-dispatch}

Bộ định tuyến năng lực trong `verum_smt::capability_router` phân loại
công thức SMT theo **những lý thuyết và mẫu lượng từ nào nó chạm tới**,
sau đó tham chiếu `VerifyStrategy` để chọn một backend:

```text
Phân loại             → Backend ưu tiên      → Dự phòng
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Xem [Định tuyến SMT](./smt-routing.md) để biết bảng đầy đủ. Bộ định tuyến
**trong suốt đối với người dùng** — bạn yêu cầu một chiến lược, không phải một
bộ giải. Việc hoán đổi hoặc mở rộng các backend bộ giải không đòi hỏi bất kỳ
thay đổi nào trong mã người dùng.

### 3.4 Giải / chứng minh {#3-4-solve-prove}

Mỗi chiến lược chuyển thành một lời gọi bộ giải cụ thể:

- `Static` / `Formal`: một lệnh gọi `(check-sat)` duy nhất kèm giới hạn thời gian.
- `Thorough`: một **cuộc đua danh mục** — nhiều worker bộ giải được khởi chạy
  song song, bên nào trả về `unsat` đầu tiên sẽ thắng; khi có bất đồng,
  kết quả được ghi nhật ký là `Split` và nâng cấp xử lý.
- `Certified`: kiểm chứng danh mục được kiểm chứng chéo cộng với các kiểm tra
  hình thành nhân trên các nghĩa vụ chứng minh được hỗ trợ.
- `Synthesize`: tổng hợp hàm theo phong cách SyGuS từ mệnh đề `ensures`;
  trả về một thân hàm ứng viên + một chứng chỉ về tính đúng đắn
  của nó.

Mỗi lời gọi đều ghi dữ liệu đo lường (phân loại lý thuyết, backend, kết quả,
thời gian) vào bộ đệm thống kê phiên; xem `verum smt-stats`.

### 3.5 Kiểm tra qua nhân và chứng chỉ SMT {#3-5-kernel-checking-and-smt-certificates}

Có hai tuyến tạo tác kiểm chứng phân biệt:

- Một chứng chỉ `.vproof` đóng (hoặc phán đoán `verum-native/1` khả chuyển)
  mang một hạng tử chứng minh tường minh và kiểu khẳng định cho trình kiểm tra
  kiểu Π/Σ/đồng nhất tối thiểu. `verum check-proof` kiểm tra lại phán đoán đó
  trực tiếp bên trong `verum_kernel`.
- `SmtCertificate` mang một vết bộ giải mờ đục, tên backend, thẻ quy tắc
  và hàm băm nghĩa vụ. `replay_smt_cert` xác thực phiên bản lược đồ,
  backend đã biết, vết khác rỗng, thẻ quy tắc và hàm băm nghĩa vụ, rồi
  trả về `Err(KernelError.UnsupportedSmtCertificate)` — chứng chỉ SMT
  **không** được tin cậy hay phát lại như dẫn xuất của nhân. Lớp bọc
  `replay_smt_cert_with_obligation` kiểm tra thêm rằng hàm băm nghĩa vụ của
  chứng chỉ khớp với hàm băm kỳ vọng của bên gọi trước khi ủy quyền cho
  `replay_smt_cert`.

Việc liên kết hàm băm ngăn chặn việc đánh tráo tạo tác giữa các nghĩa vụ có tên,
nhưng nó không chứng minh một vết bộ giải là đúng đắn. Các nghĩa vụ được giải tỏa
bằng SMT vẫn giữ niềm tin vào bộ giải và tầng dịch mã vì các bước suy diễn của
bộ giải không được tái cấu trúc và kiểm tra độc lập trong `verum_kernel`.
Cả một chiến lược mang tên `Certified` lẫn một lượt kiểm toán thành công đều không
biến một kết quả SMT mờ đục thành một dẫn xuất hạng thức chứng minh tối thiểu.

Xem [ranh giới tin cậy của nhân](../architecture/trusted-kernel.md) để biết các
kiểm tra đã hiện thực hóa và [quy tắc hạng thức chứng minh](./trusted-kernel.md) cho
phép tính tối thiểu tách biệt.


---

## 4. Vị trí của từng tính năng trong ngăn xếp {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["Mã người dùng<br/>hợp đồng + chứng minh"] --> Types["verum_types<br/>phát sinh nghĩa vụ"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>phân loại lý thuyết"]
    Router --> Adapter1["bộ chuyển đổi chính"]
    Router --> Adapter2["bộ chuyển đổi dự phòng"]
    Router --> Portfolio["chạy đua danh mục"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>xác thực phong bì, trả về Err(UnsupportedSmtCertificate)"]

    TacticDSL["DSL chiến thuật<br/>verum_smt::proof_search"] --> NativeProof["Hạng tử chứng minh gốc<br/>verum_kernel::verify_full"]
    NativeProof --> Module["phán đoán đã kiểm tra"]
    Logic["vị từ thuần túy<br/>phản xạ tinh chỉnh"] --> Translate
    Framework["tiên đề khung"] --> Registry["Sổ đăng ký CoreTerm mở rộng"]
    Cubical["hạng thức lập phương/HoTT"] --> Registry
```

- **Kiểu tinh chỉnh & vị từ phản xạ** → được mã hóa thành tiên đề trong
  trình biên dịch sang SMT; vô hình đối với nhân (chúng ràng buộc
  các ký hiệu chưa diễn giải, không phải hạng thức lõi).
- **Khai báo `theorem`/`lemma`** → suy diễn kiểu và sinh nghĩa vụ.
  Các hạng tử chứng minh gốc được hỗ trợ sẽ được kiểm tra theo kiểu khẳng định
  hình thức của chúng; các bản xuất chưa hỗ trợ và sự tương ứng mã nguồn-tới-mục tiêu
  vẫn giữ tường minh. Các bộ chuyển đổi AST tối thiểu từ chối các định lý có tham số hóa
  hoặc mang tiền đề, hợp đồng hàm và kiểu tinh chỉnh; các mục tiêu hình thức tường minh
  và nghĩa vụ SMT của trình biên dịch vẫn là các giao diện tách biệt.
- **`@framework(id, "citation")`** → ghi nhận khung trong sổ đăng ký
  mở rộng. Lượt kiểm toán khung liệt kê các khai báo đó, chứ không liệt kê mọi
  thành phần trong ranh giới tin cậy thực thi hay dịch mã.
- **Lập phương / HoTT** → các hàm tạo và quy tắc kiểm tra trong hạ tầng
  `CoreTerm` mở rộng. Chúng nằm ngoài phép tính `.vproof` tối thiểu;
  việc bảo toàn khi sinh mã là một nghĩa vụ tách biệt.
- **Chứng chỉ SMT** → Các phong bì `SmtCertificate` được `replay_smt_cert`
  xác thực về lược đồ, backend, thẻ quy tắc và tính toàn vẹn của hàm băm nghĩa vụ,
  rồi trả về `Err(KernelError.UnsupportedSmtCertificate)` thay vì tiếp nhận một
  vết bộ giải chưa kiểm tra vào nhân.

---

## 5. Các loại nghĩa vụ, các loại chứng minh {#5-kinds-of-obligation-kinds-of-proof}

Không phải mọi bảo đảm đều có hình thái giống nhau. Verum hỗ trợ **bốn họ
nghĩa vụ phân biệt**, mỗi họ có kỹ thuật chứng minh tự nhiên riêng:

### 5.1 Mệnh đề bậc nhất {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Thuần Boolean /
LIA / số học. Mọi bộ giải đều xử lý được; thường dưới một mili-giây.

### 5.2 Tinh chỉnh + phản xạ {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Vị từ tham chiếu tới
các hàm người dùng (ví dụ: `len`). Nếu hàm được phản xạ, bộ giải
suy luận theo ký hiệu; nếu không nó trở thành một UF mờ đục.

### 5.3 Quy nạp / cấu trúc {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Cần phép
quy nạp trên `xs`. Verum cung cấp ba cơ chế:
- `proof by induction(xs)` — chiến thuật tự sinh các nhánh và trường hợp cơ sở.
- Các tiên đề lượng từ từ vị từ được phản xạ — hoạt động với các luật
  đơn giản khi bộ xử lý lượng từ của bộ giải phối hợp tốt. Phản xạ
  tinh chỉnh là không đệ quy, nên một vị từ tự gọi chính nó không trở thành
  một tiên đề.
- Chứng minh có cấu trúc thủ công (chuỗi `have` + chiến thuật `ind`) cho những trường hợp
  bộ giải không thể tự khép kín trực tiếp.

### 5.4 Đẳng thức / lập phương {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Đường dẫn HoTT,
tính đơn trị (univalence), kiểu Glue. Không được giải tỏa bởi SMT; nhân
có các quy tắc gốc (`Refl`, `HComp`, `Transp`, `Glue`). Xem
[Lập phương & HoTT](./cubical-hott.md).

### 5.5 Có điều kiện theo tiên đề khung {#5-5-framework-axiom-conditional}

`Chứng minh ổn định Arnold phụ thuộc vào nền tảng topos bậc cao của Lurie`.
Tiên đề không được kiểm tra — nó được **tin cậy tường minh** kèm theo một
trích dẫn. `verum audit` liệt kê mọi tiên đề khung trong
nón phụ thuộc, nhờ đó ranh giới tin cậy có thể liệt kê được và
kiểm toán được.

## 6. DSL chiến thuật {#6-the-tactic-dsl}

Một khối `proof { … }` là một chương trình nhỏ tạo ra một hạng thức nhân
theo từng bước. Các dạng chiến thuật dựng sẵn được nhận diện bởi `grammar/verum.ebnf`
và `verum_fast_parser` (tham chiếu đầy đủ tại [Chứng minh](./proofs.md)):

**Thủ tục quyết định**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Cấu trúc**: `assumption`, `intro` / `intros`, `split`, `left`,
`right`, `exists`, `witness`, `cases`, `induction`.

**Lập phương / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (cùng `refl` cho tính phản xạ).

**Bộ tổ hợp**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Dựng khung chứng minh**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (bổ ngữ `using` bị từ chối trên các chiến thuật chứng minh).

**Lối thoát**: `admit` (giả định mục tiêu, được đánh dấu trong chứng chỉ),
`sorry` (giả định mục tiêu). Sử dụng `verum audit --proof-honesty` và
`verum audit --framework-axioms` để liệt kê các nghĩa vụ được thừa nhận và
các phụ thuộc khung được tin cậy.

DSL chiến thuật có khả năng mở rộng — các chiến thuật tùy chỉnh được khai báo bằng
từ khóa `tactic` (`tactic name(...) { ... }`), kết hợp các chiến thuật tích hợp sẵn
và thư viện thông qua các bộ tổ hợp đại số, và nằm ngoài nhân tin cậy vì các
hạng tử chứng minh tạo ra đều được kiểm tra lại. Xem
[DSL chiến thuật](./tactic-dsl.md) để tự viết các chiến thuật tùy chỉnh.

## 7. Phân tầng tiên đề khung {#7-framework-axiom-stratification}

Các định lý trong thực tế phụ thuộc vào các khung toán học bên ngoài: một
chứng minh lý thuyết trường lượng tử dựa trên lý thuyết độ đo; một chứng minh
thống kê dựa trên các tiên đề Kolmogorov; một kết quả lý thuyết phạm trù có thể
trích dẫn HTT của Lurie. Verum làm cho sự phụ thuộc này **tường minh và
liệt kê được**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Chạy `verum audit --framework-axioms` sẽ liệt kê mọi tiên đề khung
có thể chạm tới từ API công khai của một mô-đun, kèm theo trích dẫn. Đầu ra
`--format json` có thể phân tích tự động để cưỡng chế trên CI
(ví dụ: «PR bị cấm nếu thêm một phụ thuộc khung mới»).

Thư viện chuẩn cung cấp các mô-đun tiên đề khung dưới
`core/math/frameworks/`, bao gồm `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic`, và `msfs`. Xem
[Tiên đề khung](./framework-axioms.md) để biết danh mục đầy đủ
và cách biên soạn các khung mới.

## 8. Chiến lược chuyển đổi tiệm tiến {#8-gradual-migration-strategy}

Một dự án thực tế không khởi đầu ở trạng thái kiểm chứng toàn phần. Dải chuyển tiếp
của Verum cho phép bạn nâng cấp dần:

1. **Nguyên mẫu** — không chú thích. Mọi thứ ở cấp `Runtime`;
   `check` và `run` hoạt động với không lần gọi SMT nào.
2. **Thêm tinh chỉnh** — `Int { > 0 }` trên một tham số then chốt.
   Mặc định nâng lên cấp `Static` với chiến lược `Formal`;
   các chứng minh thất bại hiển thị dưới dạng lỗi biên dịch. Việc đánh dấu từng
   khai báo bằng `@verify(runtime)` cho phép bạn trì hoãn lỗi trong khi lặp phát triển.
3. **Thêm hợp đồng** — `requires` / `ensures` trên chữ ký
   hàm. Các nghĩa vụ chứng minh mở rộng; một vị từ trợ giúp tự động phản xạ
   nếu nó thuần túy và chỉ gồm một biểu thức. Phản xạ có chi phí
   rất thấp.
4. **Viết định lý** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Lúc này bạn đang viết chứng minh, không chỉ viết chú thích.
5. **Chứng nhận** — `@verify(certified)` trên các định lý và hàm đòi hỏi
   kiểm tra được kiểm chứng chéo và xác minh hình thành nhân.
6. **Phát lại & kiểm toán** — `verum check-proof <file.vproof>` để kiểm chứng lại
   các chứng chỉ gốc qua nhân tin cậy, và
   `verum audit --external-prover-replay` cho các kiểm tra lược đồ được hỗ trợ trên
   các trình chứng minh bên ngoài. Lưu ý rằng `verum export` hỗ trợ `typed-ir` và
   `owl2-fs`, và từ chối các định dạng trợ lý chứng minh bên ngoài (`lean`, `coq`,
   `agda`, `dedukti`, `metamath`) với mã thoát `106` trước khi ghi bất kỳ
   tệp nào.

Xem [Quy trình CLI](./cli-workflow.md) để biết tập lệnh đầy đủ;
xem [Kho ngữ liệu chứng minh](./proof-corpora.md) để biết cách các
kho ngữ liệu chứng minh quy mô lớn được tổ chức trên Verum.

## 9. Những gì kiểm chứng KHÔNG làm {#9-what-verification-does-not-do}

Tính trung thực là một phần của thiết kế. Trình biên dịch **không**:

- **Loại bỏ mọi lỗi.** Kiểm chứng chứng minh *các thuộc tính bạn
  viết ra.* Tính đúng đắn của chính đặc tả nằm ngoài
  hệ thống.
- **Loại bỏ bộ giải khỏi TCB cho các nghĩa vụ SMT.**
  `Fast`, `Formal`, `Thorough`, `Reliable`, và `Certified` dựa vào
  bộ giải SMT và tầng dịch mã cho các nghĩa vụ được giải tỏa bằng SMT, vì
  `replay_smt_cert` trả về `Err(KernelError.UnsupportedSmtCertificate)`
  thay vì chấp nhận các vết bộ giải mờ đục làm dẫn xuất của nhân.
  Kiểm tra nhân độc lập áp dụng cho các hạng tử chứng minh gốc đóng
  (`.vproof` / `verum-native/1`).
- **Xử lý tính bất định đồng thời không giới hạn.** Suy luận bất đồng bộ
  mang tính tuần tự (happens-before + lập lịch lập cơ sở tốt);
  việc chiếm quyền tùy ý không phải là mục tiêu kiểm chứng bậc nhất.
  Hãy dùng `@lock_level(level: N)` và `@lock_order` để kiểm tra thứ tự
  giành khóa nhằm tránh bế tắc.
- **Thay thế kiểm thử.** Chứng minh bao phủ máy trừu tượng; kiểm thử
  bao phủ máy cụ thể (độ chính xác dấu phẩy động, đặc thù hệ điều hành, biên
  ABI). Hãy chạy cả hai.
- **Thay thế rà soát mã.** Một tiên đề `@framework` chỉ đáng tin cậy ngang với
  trích dẫn của nó. Nếu trích dẫn sai, chứng minh trở nên trống rỗng.
  Các tiên đề khung phải được người duy trì rà soát kỹ lưỡng.

## 10. Trình tự đọc {#10-reading-sequence}

Nếu bạn mới tiếp cận kiểm chứng trong Verum và muốn nắm bức tranh toàn cảnh,
hãy đọc các mục con theo thứ tự sau:

1. [Hợp đồng](./contracts.md) — ngôn ngữ chú thích.
2. [Phản xạ tinh chỉnh](./refinement-reflection.md) — cách
   kiểu tinh chỉnh mở rộng với logic do người dùng định nghĩa.
3. [Mã hóa ADT](./adt-encoding.md) — cách kiểu tổng được tiên đề hóa.
4. [Định tuyến SMT](./smt-routing.md) — cách nghĩa vụ đi tới
   bộ giải.
5. [Tinh chỉnh bộ giải](./solver-tuning.md) — mọi tham số cấu hình
   mà phân hệ bộ giải phơi bày, kèm các công thức sao chép-dán cho các
   quy trình phổ biến (nhạy độ trễ, CI, gỡ lỗi,
   nghiên cứu).
6. [Chứng minh](./proofs.md) — DSL chiến thuật.
7. [DSL chiến thuật](./tactic-dsl.md) — tự viết chiến thuật tùy chỉnh.
8. [Nhân tin cậy](./trusted-kernel.md) — lõi LCF.
9. [Phản ví dụ](./counterexamples.md) — những gì bộ giải
   trả về khi chứng minh thất bại.
10. [Xuất chứng minh](./proof-export.md) — định dạng phong bì,
    nhập chéo công cụ.
11. [Lập phương & HoTT](./cubical-hott.md) — suy luận đẳng thức
    vượt ra ngoài SMT.
12. [Tiên đề khung](./framework-axioms.md) — tin cậy phân tầng.
13. [Kiểm chứng tiệm tiến](./gradual-verification.md) — phổ
    chiến lược (tham chiếu đầy đủ).
14. [Quy trình CLI](./cli-workflow.md) — sử dụng lệnh đầu cuối trọn vẹn.
15. [Kho ngữ liệu chứng minh](./proof-corpora.md) — cách các
    kho ngữ liệu chứng minh quy mô lớn được tổ chức trên Verum.
16. [Kiểm toán trung thực chứng minh](./proof-honesty.md) — phân loại thân chứng minh,
    chẩn đoán mã nguồn và đầu ra JSON của `verum audit --proof-honesty`.
17. [Kiểm toán nhất quán tọa độ + đúng đắn khung](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (cổng cận trên của các tọa độ được trích dẫn)
    và `verum audit --framework-soundness` (bộ phân loại K-FwAx phía kho ngữ liệu),
    bắc cầu giữa kiểm tra đúng đắn tại thời điểm nhân và thời điểm kiểm toán.
18. [Tính mạch lạc vận hành](./coherence.md) —
    `core/verify/coherence.vr`: giao thức mang dữ liệu `CoherenceCert`,
    kiểu tổng 3 nhánh `CoherenceVerdict`, thực thể cụ thể `IdentityCoherenceCert`,
    và các bậc `VerifyStrategy` gồm `coherent_static` / `coherent_runtime` / `coherent`
    (ν = ω·2+3 / ω·2+4 / ω·2+5).

Nếu bạn chỉ có mười phút, hãy đọc
[Kiểm chứng tiệm tiến](./gradual-verification.md) và
[Nhân tin cậy](./trusted-kernel.md). Hai trang đó gộp lại bao quát 80%
thiết kế của hệ thống.

---

## 11. Kỷ luật đa nhân {#11-the-multi-kernel-discipline}

Verum đối chiếu việc kiểm tra hạng thức chứng minh trực tiếp với một hiện thực hóa
Chuẩn hóa-theo-Đánh-giá (Normalisation-by-Evaluation). Cả hai cùng tiêu thụ một
ngôn ngữ chứng chỉ và dùng chung các biểu diễn cú pháp và cấp độ vũ trụ.
Một khe cắm sổ đăng ký thứ ba, `KernelV0Kernel`, gọi trình kiểm tra trực tiếp trước
khi kiểm tra chính sách tệp kê khai khởi động (bootstrap manifest); nó không phải là một
thuật toán kiểm tra hạng thức độc lập thứ ba.

Lượt kiểm toán sai phân nội tiến trình, kiểm toán đột biến và kiểm toán trình
kiểm tra tham chiếu Lean kiểm thử các chế độ lỗi bổ trợ lẫn nhau. Các mẫu đối chứng dương
xác lập các trường hợp được hỗ trợ; các mẫu đối chứng bác bỏ và một đối tượng giả kiểm thử
luôn-chấp-nhận kiểm tra rằng các thất bại đều quan sát được. Sự đồng thuận trên các đầu vào này
là bằng chứng hồi quy, không phải một chứng minh đúng đắn tổng quát hay một tuyên bố về công nghệ độc nhất.

Xem [kiểm chứng sai phân](./two-kernel-architecture.md) để biết các
cơ chế và [hồ sơ Noesis](./knowledge-systems.md) để biết cách
ghi nhận các kết quả tách biệt của chúng.

---

## 12. Vượt ra ngoài nhân — các tầng siêu đúng đắn {#12-beyond-the-kernel-meta-soundness-layers}

Các mô-đun bổ sung mô tả sự phản xạ, các phụ thuộc lý thuyết, logic tách
và các nghĩa vụ bảo toàn của trình biên dịch. Đóng góp của chúng phải được
đọc đúng theo cấp độ mà chúng hiện thực hóa:

- **Danh mục phản xạ và nền tảng** ghi nhận các yêu cầu siêu lý thuyết
  được khai báo. Một phép nâng vũ trụ hay một kiểm tra bao hàm tập hợp trên
  các nhãn yêu cầu không phải là chứng minh về tính nhất quán của chính lý thuyết đó.
- **Suy luận tách** có các khẳng định heap tường minh và phân loại
  độ trung thực cầu nối. Việc bảo toàn xuyên qua cầu nối được chọn là một phần của
  khẳng định, không phải hệ quả tự nhiên từ tên gọi của nó.
- **Chứng thực sinh mã** ghi nhận các bất biến mô phỏng được đề xuất và
  trạng thái bằng chứng của chúng. Một định lý trình biên dịch được trích dẫn không tự động
  kiểm chứng các lượt hạ cấp của Verum.
- **Kho ngữ liệu `kernel_v0`** mô tả các phán đoán khởi động và tệp kê khai.
  Lớp bọc Rust của sổ đăng ký kiểm tra các khai báo này; nó không
  thực thi một trình kiểm tra Verum tự chủ.

Các bề mặt này phục vụ một mục tiêu đầy tham vọng: các phụ thuộc có thể thanh tra được
từ nền tảng xuyên qua chương trình và hành vi vận hành. Mỗi cơ chế bổ sung
đều cần hợp đồng thực thi và bằng chứng riêng trước khi các kết quả hạ nguồn có thể
dựa vào nó.

---

## 13. Danh mục đầy đủ các cổng kiểm toán {#13-the-full-audit-gate-catalog}

Mọi khẳng định kiểm chứng đều có thể thanh tra một cách cơ học. `verum audit`
phơi bày **51 cổng kiểm toán riêng lẻ** trên tám dải thanh tra cộng với
bộ tổng hợp `--bundle` (tổng cộng 52 cờ cổng), cùng bảy bộ bổ trợ đầu ra
và lựa chọn theo lệnh: `--backend`, `--details`, `--direct-only`, `--docker`
(bộ bổ trợ backend container cho `--cross-format-roundtrip`), `--format`,
`--no-coord` (bỏ qua lượt kiểm toán coord mặc định theo từng định lý khi chạy
`verum audit` trần), và `--strict`.

**Dải đúng đắn nhân** (12 cổng): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Dải ATS-V** (6 cổng): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Dải khung + trích dẫn** (10 cổng): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Dải vệ sinh + mạch lạc** (7 cổng): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Dải chéo định dạng + xuất** (3 cổng): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Dải cơ giới hóa + độ phủ** (6 cổng): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Dải công cụ** (2 cổng): `--proof-term-library` ·
`--signatures`.

**Dải thư viện chuẩn tiền biên dịch + sổ đăng ký** (5 cổng):
`--stdlib-layers` (phân loại tầng trên kho lưu trữ nhúng) ·
`--proof-archive` (giải mã bảng `theorems` của kho lưu trữ và
phân giải lại từng mục) · `--cross-format-roundtrip` (khứ hồi theo từng định lý
trên mọi `theorem` / `lemma` / `corollary`) ·
`--trust-extension-report` (ảnh chụp nhanh proved/admitted theo từng quy tắc) ·
`--attribute-registry` (xuất mọi thuộc tính trình biên dịch biết,
kèm đích áp dụng và số đối số).

**Bộ tổng hợp**: `--bundle` chạy các cổng kiểm toán đã cấu hình và công bố
biên nhận thực thi hiện tại trong `target/audit-reports/bundle.json`, kèm một ID lần chạy mới và
hàm băm tệp thực thi. `checks_passed` ghi nhận trạng thái thực thi; `l4_load_bearing` mang giá trị
false. Gói này không nạp các báo cáo theo từng cổng cũ hơn làm bằng chứng và không
chứng nhận mọi định lý hay tầng kiểm chứng. Hãy sử dụng [phát lại chứng minh gốc](../tooling/native-proof-replay.md)
để thu nhận chứng chỉ cho từng lần chạy chính xác.

Xem [Các cổng đúng đắn](./soundness-gates.md) để biết
hình thức hóa ở mức vị từ và
[ATS-V → giao thức kiểm toán](../architecture-types/audit-protocol.md)
để biết chi tiết theo từng dải và lược đồ JSON.

---

## Danh mục tính năng {#feature-inventory}

Tóm tắt các thành phần kiểm chứng xuyên suốt mục này:

**Lõi kiểm chứng**

- **Điều phối hai tầng** — `VerificationLevel` × `VerifyStrategy`
  với bảng chính sách kiểm tra bằng máy (`evaluate_attempt`). Mười ba
  chiến lược trong bậc thang tiệm tiến.
- **Kiểu tinh chỉnh + phản xạ** — các vị từ thuần túy của người dùng được nâng
  thành tiên đề bộ giải, bao gồm các phép chiếu trên trường bản ghi và
  phương thức giao thức.
- **Mã hóa ADT** — các kiểu dữ liệu SMT gốc cho từng biến thể với tái sử dụng
  sort đã lưu đệm.
- **Các nguyên thủy lập phương / HoTT** — `PathTy`, `HComp`, `Transp`,
  `Glue` dưới dạng quy tắc nhân bậc nhất kèm xác thực hạng thức con.
- **DSL chiến thuật** — các bộ tổ hợp dạng khối, siêu lập trình Quote/Unquote/GoalIntro,
  sổ đăng ký gói chiến thuật cấp cog (Project
  &gt; ImportedCog &gt; Stdlib shadowing), và các mô-đun chiến thuật thư viện chuẩn.
- **Vòng đời phản ví dụ** — trích xuất → tối thiểu hóa cú pháp
  (thuần túy, luôn bật) → tối thiểu hóa ngữ nghĩa
  (delta-debugging, Thorough/Certified) → gợi ý sửa lỗi.
- **Chẩn đoán bộ kích hoạt** — xác thực cấu trúc W502 / W503 / W504
  cho mọi bộ kích hoạt lượng từ.

**Ranh giới tin cậy**

- **Trình kiểm tra chứng chỉ tối thiểu** — các hạng thức kiểu Π/Σ/đồng nhất đóng;
  thẩm quyền của nó tách biệt với các cơ chế `CoreTerm` mở rộng.
- **Đối chiếu NbE** — một thuật toán thay thế dùng chung cú pháp và
  các hàm trợ giúp cấp độ vũ trụ.
- **Phong bì chứng chỉ SMT** — `replay_smt_cert` xác thực lược đồ phong bì,
  backend, thẻ quy tắc và hàm băm nghĩa vụ trước khi trả về
  `Err(KernelError.UnsupportedSmtCertificate)`; vết bộ giải không được phát lại
  hay tin cậy như dẫn xuất chứng minh của nhân.
- **Danh mục nền tảng và phản xạ** — các yêu cầu được khai báo và
  kiểm tra chính sách, tách biệt với chứng minh tính nhất quán.
- **Logic tách và chứng thực trình biên dịch** — các nghĩa vụ cầu nối và bảo toàn
  tường minh kèm trạng thái bằng chứng riêng của chúng.
- **Kho ngữ liệu khởi động `kernel_v0`** — các mô tả quy tắc phía Verum và
  một lớp bọc dựa trên tệp kê khai bao quanh trình kiểm tra trực tiếp.

**Đầu ra**

- **Xuất (`verum export`)** — hỗ trợ `typed-ir` (AST đã định kiểu có phiên bản
  cho một tệp) và `owl2-fs` (bản thể học OWL 2); từ chối các định dạng trợ lý
  chứng minh bên ngoài (`lean`, `coq`, `agda`, `dedukti`, `metamath`) với mã
  thoát `106` trước khi ghi bất kỳ đầu ra nào; xem [Xuất chứng minh](./proof-export.md).
- **Trích xuất chương trình** — nâng Curry-Howard các chứng minh kiến thiết
  thành mã chạy được (Verum / OCaml / Lean / Coq) thông qua
  `@extract` / `@extract_witness` / `@extract_contract` cộng với chỉ thị
  `realize="<fn>"` cho các lớp bọc liên kết gốc.

**Khả năng quan sát**

- **Phân tích hiệu năng mức nghĩa vụ** — phân rã `--profile-obligation`
  kèm thời gian đo cho từng nghĩa vụ.
- **Các kênh phụ chẩn đoán bộ giải** — `--dump-smt` /
  `--solver-protocol` / `--lsp-mode` được truyền xuyên suốt mọi bộ chuyển đổi bộ giải.
- **Thư viện chuẩn `core.verify`** — bề mặt hướng người dùng phản chiếu các kiểu
  `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / phong bì chứng chỉ của trình biên dịch.
- **Phong bì SmtCertificate (lược đồ v1)** — cổng `schema_version`,
  `verum_version` + `created_at` + `metadata` tự do,
  xác thực lược đồ bằng máy trước khi từ chối `UnsupportedSmtCertificate` khi phát lại.
- **Danh mục cổng kiểm toán** — 51 cổng thanh tra riêng lẻ trên tám dải cộng với
  bộ tổng hợp `--bundle` ghi nhận biên nhận thực thi theo từng lần chạy
  (`l4_load_bearing: false`) và bảy bộ bổ trợ theo lệnh.

## Xem thêm {#see-also}

- [Kiến trúc → nhân tin cậy](../architecture/trusted-kernel.md)
  (góc nhìn phần cứng/ABI trên chính nhân đó)
- [Kiến trúc → tích hợp SMT](../architecture/smt-integration.md)
  (các điểm tích hợp để thay thế backend)
- [Ngôn ngữ → kiểu tinh chỉnh](../language/refinement-types.md)
  (cú pháp bề mặt)
- [Công cụ → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
