---
sidebar_position: 7
title: Tiên đề khung
description: "Giả định các kết quả toán học bên ngoài làm tiên đề tin cậy với trích dẫn rõ ràng, và liệt kê ranh giới tin cậy thu được qua verum audit --framework-axioms."
locale: "vi"
canonicalId: "verification/framework-axioms"
canonicalSha256: "ea2e2a129fcd7a03"
slug: "/vi/docs/verification/framework-axioms"
---

# Tiên đề khung {#framework-axioms}

> Một số định lý đến từ các nhánh khác của toán học. Verum cho phép bạn
> giả định chúng làm tiên đề trong khi vẫn giữ ranh giới tin cậy
> **hoàn toàn minh bạch** — mọi kết quả bên ngoài mà một chứng minh phụ thuộc vào
> đều xuất hiện kèm tên và trích dẫn trong `verum audit --framework-axioms` và
> `verum audit --coord`.

## Bắt đầu nhanh {#quick-start}

Giữ các giả định miền một cách tường minh trong các mệnh đề `requires` thay vì ẩn chúng dưới dạng các tiên đề không được kiểm tra:

```verum
/// Explicit assumption hygiene: keep every hypothesis visible in `requires` rather than hidden.
theorem guarded_increment(n: Int, cap: Int)
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures n + 1 <= cap
{
    proof by auto
}

fn step_up(n: Int, cap: Int) -> Int
    requires n >= 0 && n < cap && cap <= 1_000_000
    ensures result <= cap
{
    n + 1
}

fn main() {
    let next = step_up(4, 10);
    assert_eq(next, 5);
    print(f"framework-axioms explicit guard ok: {next}");
}
```

## Vì sao tồn tại tiên đề khung {#why-framework-axioms-exist}

Không phải mọi định lý đều có thể — hoặc nên — được chứng minh lại từ những nguyên lý sơ khai nhất.

- **HTT 6.2.2.7** (trong *Higher Topos Theory* của Lurie) phát biểu rằng
  ∞-phạm trù các bó trên một ∞-site nhỏ là một ∞-topos. Không có
  chứng minh cơ giới hóa nào cho HTT tồn tại trong bất kỳ trợ lý chứng minh nào.
- **Tiên đề Connes 2008 (vii)** (điều kiện bậc nhất trong
  định lý tái cấu trúc bộ ba phổ của Connes–Chamseddine) là một
  gói 7 tiên đề nổi tiếng; cũng chưa ai cơ giới hóa phép chứng minh
  tái cấu trúc xoay quanh nó.
- **Petz 1996** phân loại các metric đơn điệu trên không gian ma trận — một lần nữa
  là kết quả đã biết nhưng chưa được cơ giới hóa.

Việc từ chối tiếp tục cho đến khi mọi kết quả như vậy được chứng minh lại từ
lý thuyết kiểu thuần túy sẽ khiến việc hình thức hóa vật lý/toán học thực chất
trở nên bất khả thi. Việc giả vờ như các kết quả đó mang tính cục bộ đối với chứng minh
sẽ khiến ranh giới tin cậy trở nên vô hình trước các nhà thẩm định bên ngoài.

Giải pháp của Verum là một thuộc tính có kiểu: **khai báo sự phụ thuộc
một cách tường minh, ngay tại tiên đề, kèm theo trích dẫn có thể tra cứu.**

## Khai báo một tiên đề khung {#declaring-a-framework-axiom}

Cú pháp là một thuộc tính thông thường gắn trên một `axiom` (hoặc bất kỳ theorem /
lemma / corollary nào bạn muốn đánh dấu là phụ thuộc bắc cầu vào một
kết quả bên ngoài):

```verum
type SheafInfinityTopos is protocol { fn is_infinity_topos(&self) -> Bool; };
type SpectralTriple is protocol { fn first_order_holds(&self) -> Bool; };

@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos<C: Site>(c: C) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition<A: SpectralTriple>(spectral_triple: A) -> Bool
    ensures spectral_triple.first_order_holds();

@framework(petz_classification, "Petz 1996 monotone metrics")
axiom petz_monotone<N: Nat>(rho: DensityMatrix<N>) -> Bool
    ensures rho.is_monotone_under_cptp();
```

Hai đối số, luôn theo thứ tự này:

1. Một **định danh khung** — ngắn gọn, máy đọc được, dạng `snake_case`.
   Quy ước: khớp với tệp tại `core/math/frameworks/<name>.vr`
   nơi lưu toàn bộ gói tiên đề của khung đó. Thư viện chuẩn cung cấp
   mười một gói chuẩn tắc; cột bên phải liệt kê số lượng tiên đề
   trong mỗi gói:

   | Định danh                 | Nguồn                                                     | Tệp thư viện chuẩn                                   | Tiên đề |
   |---------------------------|-----------------------------------------------------------|------------------------------------------------------|-------:|
   | `lurie_htt`               | Lurie, *Higher Topos Theory* (2009)                       | `core/math/frameworks/lurie_htt.vr`                  | 7      |
   | `schreiber_dcct`          | Schreiber, *Differential Cohomology in a Cohesive ∞-Topos* (arXiv:1310.7930) | `core/math/frameworks/schreiber_dcct.vr`             | 5      |
   | `connes_reconstruction`   | Connes (2008) + Connes 2013 Định lý 1.1                   | `core/math/frameworks/connes_reconstruction.vr`      | 8      |
   | `petz_classification`     | Petz, *Monotone metrics on matrix spaces* (1996)          | `core/math/frameworks/petz_classification.vr`        | 4      |
   | `arnold_catastrophe`      | Arnold (1972) + Arnold–Mather (1974) codim ≤ 4            | `core/math/frameworks/arnold_catastrophe.vr`         | 8      |
   | `baez_dolan`              | GPS (1995), Baez–Dolan (1995), Lurie (2009)               | `core/math/frameworks/baez_dolan.vr`                 | 4      |
   | `diakrisis`               | Các định lý nền tảng Diakrisis (lõi đối ngẫu 108.T α/ε)   | `core/math/frameworks/diakrisis.vr`                  | 5      |
   | `diakrisis_acts`          | Danh mục Diakrisis Acts (các tác động của Phép tính Khớp nối) | `core/math/frameworks/diakrisis_acts.vr`             | 16     |
   | `diakrisis_biadjunction`  | Các định lý song liên hợp Diakrisis                        | `core/math/frameworks/diakrisis_biadjunction.vr`     | 2      |
   | `diakrisis_extensions`    | Các phần mở rộng nền tảng Diakrisis                       | `core/math/frameworks/diakrisis_extensions.vr`       | 4      |
   | `diakrisis_stack_model`   | Các định lý mô hình ngăn xếp Diakrisis                    | `core/math/frameworks/diakrisis_stack_model.vr`      | 5      |

   Thư viện chuẩn cung cấp **68 tiên đề khung thuộc 11 khung đơn tệp**
   tại `core/math/frameworks/` (cộng thêm 2 tiên đề trong
   `core/math/frameworks/registry.vr`), bên cạnh các gói khung đa mô-đun
   (`owl2_fs/`, `msfs/` và `bounded_arithmetic/`).
   Việc thêm một khung mới đơn giản chỉ là đặt một tệp mới vào
   `core/math/frameworks/` và trích dẫn nó từ các chứng minh. Giao diện dòng lệnh kiểm toán
   tự động phát hiện chúng; `verum audit --framework-axioms`
   liệt kê toàn bộ danh mục.

   Mỗi tệp trong thư viện chuẩn tuân theo một cấu trúc chung:

   - một giao thức mang dữ liệu (ví dụ: `Site`, `InfinityTopos`, `SpectralTriple`,
     `OperatorMonotoneFunction`, `FunctionGerm`, `Tricategory`) làm chứng cho
     dữ liệu đại số tối thiểu mà các tiên đề đề cập đến;
   - một tiên đề `@framework(name, "citation")` cho mỗi định lý được đặt tên trong
     công trình gốc;
   - các mệnh đề `requires` / `ensures` mang tiền điều kiện và
     kết luận của từng định lý để các chứng minh dùng `apply` ở phía sau có thể
     thực sự sử dụng được chúng.

2. Một **trích dẫn** — một hằng chuỗi tự do. Hãy ghi đủ cụ thể
   để kiểm toán viên có thể tìm đúng kết quả: số mục, số
   định lý, tên tiên đề, số trang. Mọi tiên đề đi kèm thư viện chuẩn
   đều tuân theo mẫu `"<short-ref> (<short-description>)"`, ví dụ:
   `"HTT 6.2.2.7"`, `"DCCT §3.9 (cohesive hexagon)"`, `"Connes 2008
   axiom (vii) — Poincaré duality"`.

Thuộc tính này hợp lệ về mặt văn phạm thông qua sản xuất thuộc tính tổng quát
`identifier , [ '(' , attribute_args , ')' ]` (xem
[Tham chiếu văn phạm — Khả năng hiển thị và thuộc tính](../reference/grammar-ebnf.md#2-2-visibility-and-attributes)),
và được định kiểu bởi `verum_ast::attr::FrameworkAttr`. Một
`@framework(...)` sai định dạng (sai số lượng đối số, trích dẫn không phải chuỗi) là một
lỗi người dùng có báo cáo, không phải được chấp nhận âm thầm.

## Liệt kê ranh giới tin cậy {#enumerating-the-trusted-boundary}

Trước khi chấp nhận một kho ngữ liệu chứng minh để công bố / kiểm toán / sử dụng
ở hạ nguồn, mọi nhà thẩm định đều muốn xem tập hợp chính xác các kết quả bên ngoài
mà kho đó phụ thuộc vào. Verum xuất tập hợp đó theo yêu cầu:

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
    · axiom adjoint_functor_thm      —  HTT 5.5.2.9      (src/category.vr)
    · axiom kan_extension_universal  —  HTT 4.3.3.7      (src/category.vr)
    · axiom accessible_inf_cat       —  HTT 5.4.2        (src/category.vr)
  ▸ petz_classification (2 markers)
    · axiom petz_monotone           —  Petz 1996 monotone metrics (src/quantum.vr)
    · axiom uhlmann_fidelity        —  Petz–Uhlmann 1986          (src/quantum.vr)
  ▸ schreiber_dcct (4 markers)
    · axiom cohesive_hexagon         —  DCCT §3.9         (src/cohesive.vr)
    · axiom super_cohesion           —  DCCT §3.10        (src/cohesive.vr)
    · axiom rheonomy_modality        —  DCCT §3.12        (src/cohesive.vr)
    · axiom differential_cohesion    —  DCCT §4.1         (src/cohesive.vr)
```

- Công cụ duyệt qua mọi tệp `.vr` dưới thư mục gốc dự án, bỏ qua
  `target/`, các thư mục ẩn, `node_modules/`.
- Tất cả các đánh dấu trên các khai báo `axiom`, `theorem`, `lemma`, và `corollary`
  đều được thu thập.
- Cả `Item.attributes` lẫn `{Theorem,Axiom}Decl.attributes` đều được
  duyệt, nên vị trí đặt thuộc tính (bên ngoài từ khóa hay bên trong
  khai báo) không ảnh hưởng đến khả năng hiển thị.
- Các thuộc tính `@framework(...)` sai định dạng khiến lệnh thoát với
  mã khác không, nhờ đó CI có thể đặt cổng kiểm soát «không có tiên đề ẩn»:

  ```bash
  $ verum audit --framework-axioms
  ...
  Warning: 1 malformed @framework(...) marker(s) found:
    · src/bad.vr on missing_second_arg  —  expected @framework(<ident>, "<citation>")

  Error: 1 malformed @framework(...) attribute(s) — expected
    @framework(<ident>, "<citation>")
  $ echo $?
  1
  ```

## Ranh giới xuất và chứng chỉ {#export-and-certificate-boundaries}

`verum export` hiện chỉ bật hai đích: `--to typed-ir` (AST định kiểu có phiên bản)
và `--to owl2-fs` (Cú pháp Kiểu Hàm OWL 2). Các đích chứng minh ngoài (`coq`,
`lean`, `dedukti`, `agda` và `metamath`) bị từ chối fail-closed với mã thoát
`106` trước khi ghi bất kỳ đầu ra nào, và `isabelle` không phải là một đích
CLI được nhận diện. Xem [Xuất chứng minh](./proof-export.md) để biết chính
sách từ chối chính xác và các tiêu chí tiếp nhận.

Khi xuất một bản thể học OWL 2 bằng
`verum export --to owl2-fs --with-provenance`, tệp phụ trợ
`<output>.provenance.json` đi kèm ghi lại `framework_name` và
`framework_citation` của từng khai báo dưới dạng siêu dữ liệu ghi công (không
phải chứng chỉ chứng minh được phát lại). Trong phép tính chứng chỉ gốc tối
giản (`.vproof` / `verum-native/1`), không có hàm tạo tiên đề khung — mọi
tiền đề được giả định phải được phát biểu tường minh trong phán đoán đóng hoặc
được kiểm tra dưới một hồ sơ tách biệt.

## Thẻ định lý phân tầng {#stratified-theorem-tags}

Đối với các kho ngữ liệu phân biệt định lý *nghiêm ngặt* (rigorous),
định lý *có điều kiện theo khung* (framework-conditional) và định lý *phân tầng* (stratified),
quy trình làm việc là:

1. Một định lý thuộc lõi nghiêm ngặt không mang `@framework` trên chính nó và chỉ phụ thuộc
   vào các tiên đề được đánh dấu `@framework`. Độ mạnh của chứng minh ngang bằng với
   các kết quả được trích dẫn.
2. Một định lý có điều kiện theo khung mang thẻ `@framework` riêng,
   nhờ vậy người dùng thấy ngay rằng nó có điều kiện phụ thuộc vào X.
3. Một định lý phân tầng liệt kê mọi đánh dấu liên quan và kết quả đầu ra
   kiểm toán giúp việc phân tầng chỉ đơn giản bằng một lệnh `grep`.

Quy ước: cơ sở tin cậy của mọi định lý đều hiển thị cho bất kỳ
nhà thẩm định nào chỉ trong vài giây, và nguồn gốc xuất xứ không bao giờ bị rò rỉ.

## Tương tác với nhân tin cậy {#interaction-with-the-trusted-kernel}

Trong trình kiểm tra hạng thức có tên gốc (native named-term checker), `infer` phân giải một `CoreTerm::Axiom` theo
tên trong `AxiomRegistry` được cung cấp. Một lượt tra cứu thành công trả về kiểu
được lưu trữ bởi sổ đăng ký. Một tên không xác định sẽ thất bại. Khi cả định lý hiện tại
và tiên đề đã đăng ký đều có tọa độ, trình kiểm tra cũng áp dụng
chính sách tọa độ. Quyền sử dụng này đến từ khai báo
đã đăng ký. Một trích dẫn ghi lại nguồn gốc của một giả định.
[Các API kiểm tra](../architecture/verification-pipeline.md#checking-apis)

## Sổ đăng ký tiên đề IOU — mở rộng độ tin cậy quy tắc nhân {#the-iou-axiom-registry-kernel-rule-trust-extension}

Các khai báo của người dùng mang `@framework` ghi lại những giả định do một chứng minh đặt ra.
Danh mục quy tắc nhân mô tả những quy tắc suy diễn nào có một lược đồ
trừu tượng và những nghĩa vụ nào vẫn còn tồn đọng đối với các quy tắc đó.
Trình xuất đọc `canonical_rules()` trong `verum_kernel::soundness`.

| Trạng thái | Những gì danh mục ghi lại |
|---|---|
| `Proved` | Một dẫn xuất lược đồ quy tắc cục bộ trên quan hệ định kiểu đã xuất. |
| `UnverifiedFrameworkReference` | Một tham chiếu thượng nguồn, kèm `lemma_path`, `framework` và `citation`. Khả năng áp dụng của nó vào hiện thực hóa vẫn còn bỏ ngỏ. |
| `Admitted` | Một nghĩa vụ quy tắc chưa được giải quyết tường minh cùng lý do của nó. Trình xuất bỏ qua định lý. Danh mục IOU có tên khả dụng thông qua `iou_axiom_specs()`. |
| `Unsupported` | Một phép từ chối thực thi được hoặc một suy diễn không có quy tắc gốc. |
| `ModelUnavailable` | Một phán đoán gốc mà bằng chứng bắt buộc của nó vắng mặt trong bản xuất. |

Ví dụ, bảy quy tắc hàm phụ thuộc và cặp phụ thuộc có tham chiếu
đều có chứng minh hàm tạo trong các mô hình Lean và Coq. Việc áp dụng một trong các
hàm tạo đó chứng minh được lược đồ đã khai báo. Việc nhập và cụ thể hóa kết quả
thượng nguồn được trích dẫn cho trình kiểm tra cụ thể sẽ là một chứng minh riêng biệt.
Bản thân `K_FwAx` mang trạng thái `ModelUnavailable` vì bản xuất thiếu
lượt tra cứu sổ đăng ký có thẩm quyền và chính sách tọa độ được trình kiểm tra gốc sử dụng.

### Kiểm toán `--trust-extension-report` {#the-trust-extension-report-audit}

`verum audit --trust-extension-report --format json` liệt kê các
phân loại quy tắc, tham chiếu và lý do. 38 mục bao gồm 21 mục được phân loại
là `Proved`, bảy tham chiếu chưa được kiểm chứng, năm quy tắc không được hỗ trợ và năm
phán đoán gốc nằm ngoài mô hình. Số lượng `Admitted` tường minh và danh sách IOU có tên
đều bằng không. Hai con số đó chỉ bao phủ các giả định tường minh
được đăng ký thông qua cơ chế đó. Quá trình phát lại bên ngoài có
độ phủ khác nhau cho từng backend. [Kiểm chứng bằng trình chứng minh bên ngoài](../architecture/external-prover-verification.md)

## Ví dụ minh họa — bắc cầu giữa hai hệ thống chứng minh {#worked-example-bridging-two-proof-systems}

```verum
// Tệp: src/categorical/grothendieck.vr
mount core.math.frameworks.lurie_htt;

/// Một site Grothendieck theo nghĩa HTT.
public type Site is protocol {
    fn is_presentable(self) -> Bool;
    fn sheafification(self) -> SheafInfinityTopos;
};

/// Tiên đề HTT 6.2.2.7 — kết quả tiêu đề.
@framework(lurie_htt, "HTT 6.2.2.7")
axiom htt_6_2_2_7<C: Site>(c: C)
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos();

/// Một định lý sử dụng tiên đề này. Bản thân nó không mang
/// @framework — nó nghiêm ngặt trong Verum *theo mô-đun* tiên đề
/// đã đăng ký, và phụ thuộc bắc cầu hiển thị rõ với
/// `verum audit --framework-axioms`.
theorem bures_topology_is_topos(c: BuresSite) -> Bool
    requires c.is_presentable()
    ensures  c.sheafification().is_infinity_topos()
{
    proof {
        apply htt_6_2_2_7;
    }
}
```

Lệnh `verum audit --framework-axioms` trên tệp này in ra:

```
  ▸ lurie_htt (1 marker)
    · axiom htt_6_2_2_7  —  HTT 6.2.2.7  (src/categorical/grothendieck.vr)
```

— chính xác là thông tin ranh giới tin cậy mà một nhà thẩm định bên ngoài cần
trước khi chấp nhận `bures_topology_is_topos` như một kết quả hợp lệ.

## Xem thêm {#see-also}

- **[Kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification#framework-axioms-making-trusted-boundaries-visible)**
  — phần giới thiệu thuộc tính này trong ngữ cảnh của
  phổ 13 chiến lược.
- **[Kiến trúc → nhân tin cậy](/vi/docs/architecture/verification-pipeline#trusted-kernel)**
  — cách `AxiomRegistry::register` gắn vào vòng lặp kiểm tra LCF.
- **[Hợp đồng](/vi/docs/verification/contracts)** — cú pháp `requires` /
  `ensures` được sử dụng bởi các khai báo tiên đề.
- **[Chứng minh](/vi/docs/verification/proofs)** — áp dụng các tiên đề bên trong
  kịch bản chiến thuật thông qua `apply`.
