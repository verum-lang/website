---
sidebar_position: 4
title: Nhân tin cậy
description: "Tài liệu Verum: Nhân tin cậy."
locale: "vi"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/vi/docs/verification/trusted-kernel"
---

# Nhân tin cậy {#the-trusted-kernel}

Verum sở hữu một bộ kiểm tra hạng tử chứng minh (proof-term checker) nhỏ gọn
cùng hạ tầng kiểm chứng rộng hơn trong cùng một crate. Trang này mô tả
phép tính chứng chỉ tối giản và các cơ chế kiểm toán xung quanh nó. Một
chứng chỉ được chấp nhận sẽ thiết lập phán đoán hình thức được kiểm tra bởi
điểm đầu vào đó, tùy thuộc vào cài đặt và môi trường thực thi của nó.

| Bề mặt | Vai trò |
|---|---|
| `proof_checker` | Kiểm tra trực tiếp các chứng chỉ đóng thuộc kiểu phụ thuộc và quy nạp thông thường |
| `proof_checker_nbe` | Thuật toán chuyển đổi và kiểm tra thay thế cho cùng phân mảnh đó |
| `kernel_v0` và `KernelRuleId` | Mô tả khởi tạo (bootstrap), bản kê khai quy tắc và các yêu cầu siêu lý thuyết được khai báo |

[Ranh giới kiến trúc](../architecture/trusted-kernel.md) phân biệt các
thành phần này với phép tính `CoreTerm` rộng hơn và các chứng thực SMT.
[Hồ sơ hệ thống tri thức](./knowledge-systems.md) mô tả việc tiếp nhận và
sử dụng có khả năng tái lập trong Noesis.

---

## Bắt đầu nhanh {#quick-start}

Chạy một bổ đề điểm giữa bị chặn cùng hàm thực thi tương ứng qua đường ống nghĩa vụ chứng minh:

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. Tại sao chọn LCF, và tại sao lại nhỏ như vậy {#1-why-lcf-and-why-so-small}

Hướng tiếp cận hạng tử chứng minh tuân theo nguyên lý bộ kiểm tra tin cậy
nhỏ gọn vốn cũng là trọng tâm của các hệ thống phong cách LCF và các trình
trợ lý chứng minh hiện đại. Quá trình xây dựng chứng minh có thể phức tạp;
việc chấp nhận được quyết định bởi các quy tắc kiểm tra tường minh.

1. Một phép tính cố định quy định các hạng tử, phán đoán và quy tắc chuyển đổi.
2. Các chiến thuật (tactic) hoặc bộ sinh khác đề xuất các hạng tử trong phép tính đó.
3. Bộ kiểm tra xác thực từng hạng tử dựa trên kiểu đầy đủ được tuyên bố của nó.

Lập luận điều kiện rất chính xác: nếu các quy tắc kiểm tra này đúng đắn và
cài đặt cũng như môi trường thực thi của chúng bảo toàn các quy tắc đó, thì
một hạng tử được chấp nhận sẽ thiết lập phán đoán hình thức của nó dưới các
giả định đã nêu. Lập luận này không chứng nhận một phép dịch mã nguồn hay
thay thế một nhân chứng của bộ giải bằng một dẫn xuất bản địa. Các luồng
SMT và bộ đăng ký rộng hơn có thêm các phụ thuộc tin cậy khác, được mô tả
trong [tài liệu tham chiếu ranh giới nhân](../architecture/trusted-kernel.md).

Bộ kiểm tra tối giản chủ ý hỗ trợ một ngôn ngữ nhỏ hơn so với trình biên
dịch tổng thể. Điều này giúp hợp đồng của nó dễ kiểm toán hơn, nhưng không
thiết lập lợi thế về kích thước hay tính đúng đắn so với các trình trợ lý
chứng minh khác. Các hạng tử tinh chỉnh, hình khối (cubical), phương thái
(modal) và tiên đề SMT không tự nhiên trở nên hợp lệ chỉ vì cài đặt của
chúng nằm chung trong crate `verum_kernel`.

---

## 2. Tầng A — `kernel_v0` (bộ khởi tạo phía Verum, 10 quy tắc) {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` là bản đối chiếu bằng **ngôn ngữ Verum** của bộ kiểm tra nền
tảng tin cậy. Nó nằm tại `core/verify/kernel_v0/` và cung cấp:

- Một bản kê khai chuẩn 10 quy tắc (mỗi quy tắc một tệp `.vr` dưới thư mục
  `rules/`).
- Các bổ đề về tính đúng đắn dưới thư mục `lemmas/` (mỗi bổ đề cấu trúc
  dẫn xuất một tệp: `beta.vr`, `eta.vr`, `sub.vr`, `subst.vr`, `cartesian.vr`).
- Các dạng phán đoán cho từng quy tắc trong `judgment.vr` (ở cấp cao nhất
  cùng với `context.vr` và `core_term.vr`).

Mười quy tắc:

| Tệp | Quy tắc | Chức năng |
|------|------|--------------|
| `rules/k_var.vr` | `K-Var` | Tra cứu biến `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | Hình thành vũ trụ `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Hình thành kiểu Π `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | Giới thiệu trừu tượng hóa λ |
| `rules/k_app_elim.vr` | `K-App-Elim` | Loại trừ áp dụng hàm |
| `rules/k_sub.vr` | `K-Sub` | Tính tích lũy vũ trụ |
| `rules/k_beta.vr` | `K-Beta` | Chuyển đổi β `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | Tương đương η `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | Tính dương nghiêm ngặt (Berardi 1998) |
| `rules/k_fwax.vr` | `K-FwAx` | Tiếp nhận tiên đề khung |

Mô hình mã nguồn phơi bày các hạng tử ngôn ngữ đối tượng thô thông qua
`core_term`. Mô-đun `judgment` sở hữu các dữ liệu riêng tư của `Derivation`.
Các hàm quy tắc kiểm tra ngữ cảnh và kiểu của các tiền đề trước khi xây
dựng kết quả. Hãy dùng `extend_context` với một dẫn xuất mà hạng tử của
nó là một kiểu. Phép tra cứu biến nâng kiểu bộ ràng buộc đã lưu vào ngữ
cảnh hiện tại. Phép giới thiệu vũ trụ trả về `None` khi cấp vũ trụ kế tiếp
vượt quá `Int.MAX`. Phép áp dụng thế đối số cho bộ ràng buộc trong đối miền
và từ chối chỉ số không thể biểu diễn. Phép chuyển đổi phát lại các bước
nhân chứng có hướng đối chiếu với kiểu mà dẫn xuất gốc mang theo.

`term_of` và `type_of` trả về các giá trị tùy chọn. Một nhân chứng tính
dương mô tả một khai báo hàm tạo và không có hạng tử lẫn kiểu. Một tiên đề
chuyển tiếp có một kiểu được khai báo và đòi hỏi một sự ủy quyền niêm phong
gắn với ngữ cảnh. Thư viện mã nguồn không có bộ cấp phát công khai cho các
ủy quyền như vậy. Bộ kiểm tra chứng minh bản địa và quy trình kiểm toán
bản kê khai cung cấp bằng chứng tách biệt với việc kiểm tra kiểu các mô-đun
mã nguồn này.

Cổng kiểm toán `verum audit --kernel-v0-roster` duyệt qua bản kê khai và
xác nhận mọi quy tắc đều có tệp `.vr` tương ứng. Sự sai lệch giữa bản kê
khai và hệ thống tệp sẽ làm quá trình dựng thất bại.

`kernel_v0` được viết chủ ý bằng mã nguồn Verum, không phải bằng ngôn ngữ
cài đặt máy chủ. Bản kê khai được soạn thảo dưới `core/verify/kernel_v0/`
được sử dụng bởi `KernelV0Kernel` — vị trí lớp bọc dựa trên bản kê khai
trong [cổng nhân đối chiếu](./two-kernel-architecture.md). Vị trí này neo
giữ kiểm tra kiểu cấu trúc, độ sạch kiểm toán bản kê khai, dấu vết tính
đúng đắn siêu lý thuyết và điều phối nội tại nghiêm ngặt (strict-intrinsic
dispatch) theo từng quy tắc; các phiên bản tương lai có thể biên dịch thêm
chính bản kê khai Verum này thành một bộ kiểm tra tự lưu chủ (self-hosted).

---

## 3. Tầng B — `proof_checker` (nền tảng tin cậy) {#3-layer-b-proofchecker-the-trusted-base}

Nền tảng tin cậy nằm trong mô-đun `proof_checker` và cài đặt một Phép tính
Các Cấu trúc (Calculus of Constructions) mở rộng: hàm phụ thuộc (Π), cặp
phụ thuộc (Σ), kiểu đồng nhất nội hàm (Id), kiểu quy nạp bậc nhất và định
nghĩa cục bộ trong suốt, cùng các biểu thức cấp độ đa hình vũ trụ.

Các quy tắc kiểm tra bao gồm:

| # | Quy tắc | Chữ ký (phi hình thức) |
|---|------|---------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | Miền chỉ số và các trường hàm tạo chuẩn dạng; các trường nằm trong vũ trụ đã khai báo; chỉ số đệ quy và kết quả kiểm tra khớp với telescope chỉ số |
| 15 | T-Construct | Hàm tạo thuộc về khai báo đầy đủ; các đối số kiểm tra khớp với các trường phụ thuộc và xác định các chỉ số kết quả |
| 16 | T-Induct | Động cơ (motive) trải trên mọi chỉ số và giá trị được đánh chỉ số; mọi nhánh kiểm tra khớp với telescope được sinh ra, bao gồm cả các giả thiết quy nạp được đánh chỉ số |
| 17 | T-Let | Kiểm tra giá trị, sau đó kiểm tra phần thân với định nghĩa trong suốt đó trong tầm vực |

Đẳng thức theo định nghĩa (T-Conv) kiểm tra `α + β + η + level-eq + ι`,
trong đó `ι` là quy tắc β của quy nạp đường đi `J(_, h, refl) → h` và phép
chiếu β `fst(a, _) → a` / `snd(_, b) → b`. Quy nạp thông thường rút gọn tại
một hàm tạo, chỉ chèn các lời gọi đệ quy tại những trường đệ quy đã khai báo.
Một định nghĩa cục bộ được bung ra bằng phép thế an toàn tránh bắt biến. Quy
tắc η cho cặp phụ thuộc đồng nhất `(fst(p), snd(p))` với `p` tại kiểu chung
đã kiểm tra của chúng; nó không đồng nhất các thành phần bị hoán đổi hay
trùng lặp.

Ngôn ngữ `Term` mang các biến thể sau:

| Biến thể | Dữ liệu mang theo | Vai trò |
|---|---|---|
| `Var(i)` | chỉ số de-Bruijn `i` | tra cứu biến bị ràng buộc |
| `Universe(l)` | biểu thức cấp độ `l` | một vũ trụ; nằm trong `Universe(succ l)` |
| `Pi(A, B)` | miền + đối miền | kiểu hàm phụ thuộc `Π x:A. B` |
| `Lam(A, b)` | thân được chú thích kiểu | trừu tượng hóa λ có kiểu |
| `App(f, x)` | hàm + đối số | áp dụng hàm |
| `Sigma(A, B)` | miền + đối miền | kiểu cặp phụ thuộc `Σ x:A. B` |
| `Pair(a, b)` | cả hai thành phần | hàm tạo cặp `(a, b)` |
| `Fst(p)` | cặp | phép chiếu thứ nhất |
| `Snd(p)` | cặp | phép chiếu thứ hai |
| `Id { ty, lhs, rhs }` | kiểu mang + hai đầu mút | kiểu đồng nhất `Id(A, a, b)` |
| `Refl(value)` | giá trị | chứng minh phản xạ `refl a` |
| `J { motive, base, scrutinee }` | vị từ + trường hợp cơ sở + đường đi | vận chuyển đẳng thức phụ thuộc đầu mút |
| `IdElim { motive, base, scrutinee }` | động cơ phụ thuộc đường đi + trường hợp cơ sở + đường đi | quy nạp đồng nhất dựa trên điểm gốc (`motive(b, scrutinee)`) |
| `Data { name, level, indices, constructors }` | khai báo đầy đủ và telescope chỉ số | danh tính kiểu dữ liệu được đánh chỉ số |
| `Construct { data, constructor, args }` | khai báo + chỉ số hàm tạo + các trường | áp dụng hàm tạo thuộc sở hữu |
| `Induct { scrutinee, motive, cases }` | giá trị + họ kết quả + các nhánh | quy nạp phụ thuộc thông thường |
| `Let { value, body }` | giá trị đã kiểm tra + phần thân ràng buộc chỉ số không | định nghĩa cục bộ trong suốt |

Danh tính kiểu dữ liệu bao gồm toàn bộ khai báo đầy đủ, không chỉ tên của
nó. Một trường hàm tạo là `Value(type)`, `Dependent(type)`, `Recursive` hoặc
`RecursiveAt(indices)`. Các kiểu `Value` sử dụng ngữ cảnh xung quanh; các
kiểu `Dependent` ngoài ra còn thấy một bộ ràng buộc cho mỗi trường đứng
trước, với trường gần nhất ở chỉ số không. `Recursive` biểu thị cùng khai
báo không đánh chỉ số đó; `RecursiveAt` áp dụng họ bao quanh lên các chỉ số
trong ngữ cảnh các trường đứng trước. Mỗi hàm tạo cũng cung cấp các chỉ số
kết quả của nó trong ngữ cảnh tất cả các trường của nó. Miền chỉ số có thể
phụ thuộc vào các chỉ số trước đó. Phép tạo kiểm tra từng đối số và suy ra
kết quả từ các chỉ số đó; nó không tin tưởng một chỉ số kết quả được tuyên
bố sẵn. Tất cả các kiểu trường phải chuẩn dạng trong vũ trụ của khai báo.
Các nhánh ràng buộc từng trường theo thứ tự khai báo, theo sau ngay lập tức
bởi giả thiết quy nạp của nó khi trường đó là đệ quy. Các trường phụ thuộc
về sau tham chiếu đến giá trị trường, không tham chiếu đến các giả thiết
được chèn vào. Biểu diễn này kiểm tra tính dương ngay từ cấu trúc và không
chấp nhận bí danh tên chuyển tiếp.

Các định nghĩa cục bộ trong suốt giữ lại kiểu đã kiểm tra của chúng. Việc
tái sử dụng một định nghĩa kiểm tra chuyển đổi đối chiếu với kiểu đó trước
khi xét phần thân của nó; các họ cặp phụ thuộc kỳ vọng vẫn có thể đòi hỏi
kiểm tra lại phép giới thiệu ban đầu. Bộ kiểm tra phép thế giữ các định
nghĩa không chu trình và kiểu của chúng được chia sẻ trong khung ràng buộc
gốc. Phép rút gọn đầu yếu (weak-head reduction) chỉ bung một định nghĩa khi
cần đến giá trị của nó; phép chuyển đổi theo dõi từng bộ ràng buộc telescope
bổ sung. Điều này tránh bung toàn bộ thư viện chứng minh vào mọi nơi sử
dụng, đồng thời bảo toàn tầm vực từ vựng và ngân sách rút gọn hiện có. Bộ
kiểm tra chuẩn hóa chỉ bắt giữ các khe môi trường được tham chiếu, bảo toàn
các bộ ràng buộc telescope cục bộ. Suy luận lambda kiểm tra lần lượt từng
miền và chuẩn hóa chữ ký phụ thuộc cuối cùng một lần, tránh chuẩn hóa lặp
lại tại mỗi bộ ràng buộc bao quanh.

Cổng tiếp nhận bản địa giới hạn kích thước đầu vào, số nút logic và độ sâu
bộ ràng buộc tách biệt với độ lồng JSON vật lý. Tiến trình thực thi cô lập
(isolated worker) cũng áp đặt ngân sách CPU, thời gian thực (wall-clock) và
ngưỡng ngắt bộ nhớ. Việc vượt quá bất kỳ ngân sách tài nguyên nào là một sự
từ chối chưa kết luận, không bao giờ là một chứng minh được chấp nhận hay
một phản ví dụ.

### 3.0 Đa hình vũ trụ — Biểu thức cấp độ {#3-0-universe-polymorphism-level-expressions}

Các vũ trụ không phải là một bậc thang 32-bit phẳng; cấu trúc mang là một
biểu thức `Level` có cấu trúc hỗ trợ các lược đồ đa hình vũ trụ. Một cấp độ
có các dạng sau:

- **`Concrete(n)`** — một cấp độ đóng `Type@n` với số tự nhiên `n` nào đó.
- **`Var(u)`** — một biến cấp độ `Type@u`, được dùng bởi các lược đồ đa hình.
- **`Succ(l)`** — số kế tiếp `l + 1`.
- **`Max(a, b)`** — cận trên nhỏ nhất `max(a, b)` của hai cấp độ.
- **`Offset(l, n)`** — phép cộng chính xác `l + n`, được lưu gọn thay vì
  cấp phát một nút kế tiếp cho mỗi đơn vị.

Đẳng thức trên các cấp độ sử dụng chuẩn hóa đại số của các phép kế tiếp và
cực đại. Các biểu thức đóng có giá trị vừa với phần mang cụ thể có thể rút
gọn về một cấp độ `Concrete`. Một số kế tiếp vượt ngoài phần mang đó phải
giữ nguyên cấu trúc ký hiệu chính xác của nó; việc bão hòa nó về cấp độ
cụ thể lớn nhất sẽ đồng nhất nhầm các vũ trụ khác nhau. Bộ kiểm tra trực
tiếp và NbE dùng chung đại số cấp độ này, nên chỉ riêng việc so sánh giữa
chúng không thể phát hiện mọi khiếm khuyết trong đó. Bộ kiểm tra tham chiếu
Lean độc lập cũng giải mã và chuẩn hóa các biểu thức `Offset` gọn. Các mẫu
đối chứng phát lại của nó bao phủ các phép dịch chuyển lớn và lồng nhau, đặt
nhân tử chung tiền tố, tràn cụ thể và các cận cấp độ bị thay đổi. Cả hai bộ
giải mã dây (wire decoder) đều từ chối các trường số nguyên ngoài phạm vi
và các đối tượng hàm tạo mơ hồ. Biểu diễn gọn tránh khối lượng công việc tỷ
lệ với độ dịch chuyển số; đẳng thức vẫn giữ tính bảo toàn đối với các biểu
thức khác nhau về mặt ký hiệu.

Suy luận vũ trụ cụ thể vẫn có thể từ chối một số kế tiếp không thể biểu diễn
bởi API bị chặn của nó. Chuẩn hóa ký hiệu chính xác không thiết lập tính đầy
đủ cho các cấp độ lớn tùy ý hoặc loại bỏ giới hạn tài nguyên. Bộ giải mã chấp
nhận các cấp độ số kế thừa và các dạng có cấu trúc được hỗ trợ. Một bên tiêu
thụ không cài đặt `Offset` phải từ chối hàm tạo đó; nó không được diễn giải
lại thành một cấp độ cụ thể đã bão hòa. Danh tính của bộ kiểm tra và định
dạng chứng chỉ thuộc về hồ sơ kiểm chứng.

Một lược đồ đa hình `λ(A : Type@u). λ(x : A). x` kiểm tra kiểu thành công
tại `Π(A : Type@u). Π(_ : A). A` cho mọi biến cấp độ `u` — nhân không bao
giờ cần khởi tạo `u`.

Một `Concrete(MAX)` bão hòa tối đa không có số kế tiếp cụ thể nào có thể
biểu diễn được, vì vậy `Universe(Concrete(MAX))` bị từ chối với
`UniverseOverflow` thay vì quay vòng về `Universe(Concrete(0))`, giúp bảo
toàn tính phân tầng vũ trụ nghiêm ngặt.

Nhân cung cấp một API hai chiều: `infer` tổng hợp kiểu cho một hạng tử trong
một ngữ cảnh; `check` xác minh rằng một hạng tử có kiểu cho trước. Cùng
nhau chúng cài đặt toàn bộ kỷ luật kiểm tra kiểu của mười bảy quy tắc.

### 3.1 Những gì tầng này KHÔNG làm {#3-1-what-this-layer-does-not-do}

Một giới hạn phạm vi có chủ đích. Nền tảng tin cậy KHÔNG:

- Kiểm tra kiểu cho các kiểu tinh chỉnh (`Int { p }` đòi hỏi SMT — được xử
  lý bởi hạ tầng rộng hơn, không phải nền tảng tin cậy).
- Quyết định các mệnh đề tùy ý hoặc đẳng thức vượt ngoài các quy tắc chuyển
  đổi đã cài đặt.
- Kiểm tra kiểu cho các hàm gốc hình khối (HComp / Transp / Glue) — những
  thành phần đó xếp lớp phía trên nền tảng tin cậy thông qua tập quy tắc của
  nhân rộng hơn.
- Kiểm tra các tiên đề được trích dẫn `@framework` (đó là các nút lá được
  xử lý bởi quy trình kiểm toán đồ thị áp dụng).
- Các kiểu dữ liệu đệ quy tương hỗ, và các trường đệ quy lồng nhau hoặc mang
  giá trị hàm. Các kiểu dữ liệu bậc nhất và các họ được đánh chỉ số, bao
  gồm vector đánh chỉ số theo độ dài, được hỗ trợ trực tiếp. Một tiên đề
  `kernel_v0` không mở rộng `proof_checker::Term`.

Sự đánh đổi là có chủ đích. Một nhân rộng hơn chấp nhận nhiều chương trình
hơn trực tiếp; một nhân hẹp hơn làm cho *bề mặt mà người thẩm định phải
kiểm toán* nhỏ hơn. Verum cân bằng sự đánh đổi này bằng cách bao gồm Π / Σ /
Id và quy nạp cấu trúc bậc nhất. Các phép toán hình khối, tinh chỉnh và chữ
ký kiểu dữ liệu phong phú hơn vẫn tách biệt khỏi phân mảnh chứng chỉ khả di
này. Cả bản kê khai quy tắc lẫn nhãn kiểm toán đều không tự cung cấp bằng
chứng còn thiếu.

### 3.1a Các cấu trúc dẫn xuất trong nền tảng tin cậy {#3-1a-derived-constructions-in-the-trusted-base}

Với Π / Σ / Id đều có thể kiểm tra được ở mức nhân, các cấu trúc sau có thể
dẫn xuất mà không cần thêm bất kỳ quy tắc nào:

- **Phép hội (Conjunction)** dưới dạng `Σ x:A. B` (Σ không phụ thuộc)
- **Lượng từ tồn tại (Existential)** dưới dạng `Σ x:A. P x` (Σ phụ thuộc)
- **Tính đối xứng** của đẳng thức: `J(λx. Id(A, x, a), refl_a, p)` có
  kiểu `Id(A, b, a)` khi cho `p : Id(A, a, b)`
- **Tính bắc cầu** dưới dạng `J` lồng nhau
- **Vận chuyển (Transport)** dọc theo một đường đi: `J(λx. P x, h, p)` đưa
  `h : P a` sang một giá trị kiểu `P b`
- **Tính tương đẳng (Congruence)** của `f`: động cơ `λx. Id(B, f(a), f(x))`
  được giải tỏa bởi `J` tại `refl_(f(a))`

Các dẫn xuất này được nhân kiểm tra ngay khi người dùng đặt tên cho chúng;
nền tảng tin cậy không cần phải nhận diện chúng về mặt cú pháp.

Tính ngoại diên của hàm (function extensionality) là một nền tảng riêng biệt,
được chọn tường minh. [Hồ sơ `verum-native-funext/1`](/vi/docs/tooling/native-proof-replay#function-extensionality)
kiểm tra một chứng minh theo từng điểm phổ quát trước khi xây dựng đẳng thức
của các hàm phụ thuộc. Hồ sơ nội hàm mặc định và `Certificate::verify` từ
chối quy tắc bổ sung đó. Hạng tử chứng minh của nó vẫn mờ đục; nó không đưa
vào phản xạ đẳng thức hay tính bất khả phân biệt của chứng minh.

### 3.2 Vòng đời của `Certificate` tại tầng này {#3-2-the-certificate-lifecycle-at-this-layer}

Một `Certificate` là nhân chứng có cấu trúc mà nền tảng tin cậy tiêu thụ —
một cặp `(term, claimed_type)` trong đó `term` là hạng tử chứng minh và
`claimed_type` là kiểu mà hạng tử đó được tuyên bố thuộc về.

`verum check-proof file.vproof` gọi `Certificate::verify` trên một chứng
chỉ JSON đóng. Phần `metadata` của nó mang tính chẩn đoán, không phải nguồn
cung cấp thêm tiên đề. `verum audit --proof-term-library` vận hành bộ sưu
tập chứng chỉ được lưu trong kho mã nguồn, bao gồm cả các mẫu đối chứng từ
chối.

Chi tiết hóa mã nguồn (source elaboration) là một giao diện hẹp hơn.
`from_theorem_decl` từ chối các tham số tổng quát/giá trị và các mệnh đề
`requires`; `from_fn_decl` và `from_refined_type` từ chối các dạng mã nguồn
của chúng. Điều này giữ lại khả năng xây dựng mục tiêu hình thức tường minh
và kiểm tra hạng tử chứng minh mà không tuyên bố một phép dịch AST trung thực.
Xem [ranh giới mã nguồn tới mục tiêu](./knowledge-systems.md#source-to-goal-boundary).

`verum audit --kernel-recheck` là một luồng khác: nó quét các mô-đun dự án
và gọi mặt tiền `KernelRecheck` rộng hơn cho các kiểm tra tinh chỉnh, vũ trụ
và tính mạch lạc được chọn. Nó không phải là khẳng định rằng mọi định lý
trong các mô-đun đó đã được dịch sang phép tính tối giản này. Hãy kiểm tra
các tệp bị bỏ qua và bộ kiểm tra thực tế được nêu tên trong từng báo cáo.

---

## 4. Tầng C — Bộ đăng ký kiểm toán `KernelRuleId` (7 quy tắc) {#4-layer-c-kernelruleid-audit-registry-7-rules}

Tầng thứ ba *không* phải là một bộ kiểm tra — nó là một **bộ đăng ký kiểm
toán** (audit registry) để liệt kê dấu vết tính đúng đắn siêu lý thuyết.
Tầng này nằm trong mô-đun `zfc_self_recognition`. Bảy quy tắc chuẩn tắc
mang một phân rã ZFC + số chính quy không thể đạt được (inaccessible) tường
minh:

| Thẻ | Mục đích |
|---|---|
| `K-Refine` | tách tập theo độ sâu nghiêm ngặt (depth-strict comprehension) |
| `K-Univ` | tính nhất quán vũ trụ |
| `K-Pos` | tính dương nghiêm ngặt (Berardi 1998) |
| `K-Norm` | chuẩn hóa mạnh |
| `K-FwAx` | tiếp nhận tiên đề khung (chỉ Prop) |
| `K-Adj-Unit` | đồng nhất thức đơn vị α ⊣ ε (Diakrisis 108.T) |
| `K-Adj-Counit` | đồng nhất thức đối đơn vị α ⊣ ε |

Hàm `required_meta_theory()` của mỗi quy tắc trả về các tiên đề ZFC được
khai báo của nó (trong số 9 tiên đề trong `ZfcAxiom::full_list()`) cộng với
các số không thể đạt được (trong `InaccessibleLevel = { Kappa1, Kappa2 }`)
mà quy tắc đó dựa vào:

| Quy tắc | Tiên đề ZFC | Số không thể đạt được | Trích dẫn |
|------|-----------|---------------|----------|
| K-Refine | Separation, Replacement, Foundation | — | Phân tầng độ sâu trên phép tách tập (Yanofsky 2003) |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Mô hình vũ trụ Grothendieck: κ_1 ⇒ Type_1, κ_2 ⇒ Type_2 (vật chủ cho bộ phân loại ∞-cat) |
| K-Pos | Foundation, Separation | — | Berardi 1998: đệ quy không dương ⇒ ⊥; chứng minh chặn dùng ∈-quy nạp (Foundation) |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + điều kiện phụ K-FwAx; mô hình SN siêu hạn nằm trong U_κ_1 |
| K-FwAx | Pairing, Union, Separation | — | Tiếp nhận chỉ Prop; Pairing+Union xây tập tiên đề, Separation chặn kiểu phần thân |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | Đơn vị α ⊣ ε (Diakrisis 108.T); cặp phụ hợp (∞,1)-phạm trù mô hình hóa trong U_κ_1 |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | Đối đơn vị α ⊣ ε (Diakrisis 108.T); cùng dạng phụ hợp với Unit |

Lấy hợp trên cả bảy quy tắc, nhân chạm tới **6 trong số 9 tiên đề ZFC** —
Pairing, Union, Separation, Replacement, Foundation, PowerSet — cộng với
**2 bản số không thể đạt được mạnh** (κ_1 và κ_2). Extensionality, Infinity
và Choice không được dùng bởi bất kỳ quy tắc nhân hiện tại nào. Hợp của
bảy quy tắc do đó là một tập con thực sự của nền tảng chuẩn tắc “ZFC + 2
số không thể đạt được”, đó là điều làm cho phán quyết tính đúng đắn siêu lý
thuyết (xem [§4.1](#4-1-the-kernel-meta-soundness-predicate)) có thể giữ vững.

### 4.1 Vị từ tính đúng đắn siêu lý thuyết của nhân {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` phơi bày vị từ `kernel_meta_soundness_holds()`,
duyệt qua `required_meta_theory()` của mọi quy tắc nhân và xác nhận từng
yêu cầu **bị chặn trên bởi** ZFC + 2 số không thể đạt được (quan hệ bao
hàm tập hợp, không phải đẳng thức). Nền tảng đầy đủ chín tiên đề + hai số
không thể đạt được là khoảng dự phòng mà nhân cam kết; dấu vết thực tế sáu
tiên đề + hai số không thể đạt được là những gì bộ tích lũy kiểm toán báo
cáo.

Đây là một bước kiểm tra chính sách trên bảng yêu cầu được khai báo. Nó
không suy ra tính chuẩn hóa, tính nhất quán hay tính đúng đắn ngữ nghĩa từ
bảng đó. Cài đặt sử dụng nó làm điều kiện kiểm toán cơ sở cho tầng `REF^0`
của [tháp phản chiếu](./reflection-tower.md). Tầng [Định lý MSFS 9.6 /
8.2 / 5.1](./reflection-tower.md) mở rộng nó lên các tầng cao hơn.

---

## 5. Tầng đối chiếu đa nhân {#5-the-multi-kernel-differential-layer}

Tầng B có một thuật toán thay thế trong `proof_checker_nbe` và một lớp bọc
dựa trên bản kê khai trong `KernelV0Kernel`. Lớp bọc sau trước hết gọi
`Certificate::verify`, rồi kiểm tra các khai báo khởi tạo và chính sách.
Do đó nó chia sẻ phán quyết hạng tử của bộ kiểm tra trực tiếp và không phải
là một cài đặt độc lập thứ ba của phép thế hay chuyển đổi. Các cài đặt trực
tiếp và NbE cũng dùng chung các biểu diễn `Term`, `Level` và lỗi; tính độc
lập mang tính thuật toán và có phạm vi được nêu rõ.

Tầng đối chiếu được mô tả chi tiết trong
[Kiến trúc ba nhân](./two-kernel-architecture.md). Tóm lược nhanh:

- `verum audit --differential-kernel` — chạy bộ kiểm tra chứng chỉ chuẩn
  tắc (`verum_kernel::canonical_battery::canonical_battery()`, được xây dựng
  từ các mục `CanonicalCert::accept` / `CanonicalCert::reject`) qua cả ba nhân.
- `verum audit --differential-kernel-fuzz` — nối chuỗi 1–3 phép đột biến
  mỗi vòng lặp trên danh sách hạt giống mờ hóa (các chứng chỉ nhánh chấp
  nhận của bộ chuẩn tắc + hạt giống sâu hơn dạng tổ hợp K; xem
  `verum_kernel::differential_fuzz::seed_certificates`), tự động thu gọn
  mọi bất đồng về trường hợp lỗi tối thiểu qua phép loại bỏ tham lam từng
  phần tử, và hiển thị đo đạc độ phủ theo phép đột biến / theo hạt giống /
  theo độ dài chuỗi. Xem [kiểm thử mờ hóa thuộc tính](../architecture/property-fuzz.md).
- `verum audit --differential-lean-checker` — chạy cùng bộ kiểm tra chuẩn
  tắc đó qua nhân Rust và một tệp thực thi Lean ReferenceChecker; khẳng định
  sự đồng thuận theo từng phán quyết.
- Một vị trí *luôn chấp nhận tổng hợp* được đăng ký làm chốt kiểm tra hoạt
  động (liveness pin): phép đối chiếu không rỗng vì bộ tổng hợp *phải* bất
  đồng với các nhân thực trên những chứng chỉ bị từ chối.

Sự đồng thuận là bằng chứng hồi quy hữu ích trên phân mảnh được kiểm thử.
Nó không loại trừ các khiếm khuyết dùng chung hay thiết lập tính đầy đủ trên
mọi đầu vào.

---

## 6. Mẫu bộ đăng ký nhân {#6-the-kernel-registry-pattern}

Ba tầng quy tắc + tầng đối chiếu + nhân tự lưu chủ (self-hosted) Verum
trong tương lai phối hợp thông qua một **bộ đăng ký nhân** (mô-đun
`kernel_registry`). Bộ đăng ký phơi bày một trait `KernelChecker` thống nhất
(`name()` + `description()` + `verify(cert) -> Result<(), CheckError>`) để
đường ống kiểm toán có thể truy vấn mọi nhân đã đăng ký mà không cần bận tâm
nhân nào là nhân nào.

Phán quyết theo từng nhân là `Result<(), CheckError>` (chấp nhận = `Ok`, từ
chối = `Err` kèm theo `CheckError` có kiểu). Cổng đối chiếu gọi
`KernelRegistry::verify_all(cert)`, trả về
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`
trong đó `AgreementVerdict` có bốn biến thể: `Unanimous` (mọi nhân đều
chấp nhận), `UnanimousReject` (mọi nhân đều từ chối),
`Disagreement { accepting, rejecting }` (các nhân chia rẽ), hoặc
`Incomplete` (chưa có quyết định nhất trí hoàn chỉnh). Bất đồng là một tín hiệu cần điều tra. Nó
có thể phơi bày một lỗi cài đặt, sự không khớp chính sách hoặc các giới hạn
hoàn tất khác nhau; báo cáo phải bảo toàn lý do thay vì gộp mọi trường hợp
không chấp nhận thành sai lầm.

Việc thêm một nhân mới do đó mang tính bổ sung — đường ống kiểm toán không
cần thay đổi khi (ví dụ) nhân tự lưu chủ Verum trở nên khả thi để thực thi;
chỉ việc đăng ký trong bộ đăng ký thay đổi.

---

## 7. Tầng tiên đề khung {#7-the-framework-axiom-layer}

Các khai báo tiên đề khung liên kết các giả định với nguồn gốc. Lệnh
`verum audit --framework-axioms` quét các khai báo dự án và báo cáo sự quy
chiếu khung của chúng. Độ phủ của nó là đầu vào được quét; độ phủ phụ thuộc
bắc cầu đầy đủ phải được kiểm tra riêng.

Một trích dẫn có thể định danh một định lý trong một kho ngữ liệu khác,
nhưng tự thân nó không cung cấp chứng minh hình thức của định lý đó hay một
phép diễn giải vào phép tính của Verum. Các bên tiêu thụ nên giữ lại cả
trích dẫn lẫn loại bằng chứng. Ngôn ngữ chứng chỉ tối giản không có hàm tạo
tiên đề khung; các giả định phải tường minh trong phát biểu hình thức của nó
hoặc sử dụng một hồ sơ khác.

---

## 8. Tầng chứng thực sinh mã {#8-the-codegen-attestation-layer}

Một chứng minh về chương trình ở mức mã nguồn và một chứng minh rằng tệp
nhị phân đã biên dịch của nó bảo toàn cùng hành vi là hai nghĩa vụ khác
nhau. `codegen_attestation` ghi lại các lượt biên dịch và các bất biến mô
phỏng được khai báo của chúng. `DischargeStatus` của nó phân biệt chứng minh
cấu trúc, quy chiếu khung, một nghĩa vụ tồn đọng có tên và không có chứng
thực.

Một tham chiếu tới CompCert hay Vellvm không khởi tạo kết quả của chúng cho
cài đặt của Verum. Một tuyên bố bảo toàn hoàn chỉnh cần ngữ nghĩa nguồn/đích
thực tế, phép biến đổi đã cài đặt và một định lý mô phỏng đã được kiểm tra
kết nối chúng. Chính sách kiểm toán có thể chấp nhận một trạng thái được
trích dẫn; các bên tiêu thụ hệ thống tri thức phải giữ nó tách biệt với một
chứng minh được phát lại cục bộ.

---

## 9. Tóm tắt ủy thác độ tin cậy {#9-the-trust-delegation-summary}

Một chứng chỉ tối giản đóng được kiểm tra đối chiếu với phép tính đã cài
đặt, bộ giải mã và môi trường thực thi của nó. Phát biểu hình thức của nó
cũng phải khớp với tuyên bố dự định. Đây là các phụ thuộc của luồng cụ thể
đó; các kết quả phân loại MSFS và thư mục khung không trở thành tiền đề
chứng minh bổ sung chỉ vì chúng xuất hiện ở nơi khác trong crate.

Các luồng kiểm chứng rộng hơn giữ nguyên các giả định đã đăng ký và các phụ
thuộc bộ giải/dịch thuật riêng của chúng. Yêu cầu đặt ra là nguồn gốc tường
minh, chứ không phải một nhãn “đã kiểm chứng” phổ quát dùng chung cho mọi
luồng. Xem [hồ sơ tích hợp Noesis](./knowledge-systems.md) để biết hợp đồng
biên nhận tương ứng.

---

## 10. Tham chiếu chéo {#10-cross-references}

- [Kiến trúc ba nhân](./two-kernel-architecture.md) — tầng đối chiếu chạy
  Tầng B đối chiếu với `proof_checker_nbe`.
- [Tháp phản chiếu](./reflection-tower.md) — tầng tính đúng đắn siêu lý
  thuyết đặt nền tảng trên MSFS phía trên Tầng C.
- [Tiên đề khung](./framework-axioms.md) — bảng kê trích dẫn.
- [Cổng tính đúng đắn](./soundness-gates.md) — hình thức hóa ở mức vị từ
  cho mọi cổng kiểm toán.
- [Giao thức kiểm toán](../architecture-types/audit-protocol.md) — danh mục
  đầy đủ 52 cổng kiểm toán (cộng thêm các bộ điều chỉnh `--no-coord` và
  `--docker`; 28 cài đặt trait `AuditGate` tích hợp sẵn được đăng ký trong
  `AuditGateRegistry::with_builtin_gates`).
- [Kiến trúc → nhân tin cậy](../architecture/trusted-kernel.md) — các ranh
  giới phép tính, bộ giải và giả định riêng biệt.
- [Kiến trúc → tích hợp SMT](../architecture/smt-integration.md) — các điểm
  tích hợp để thay thế backend.
