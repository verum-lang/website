---
sidebar_position: 10
title: "Kho ngữ liệu — các nguyên thủy liên cog"
description: "Phía kho ngữ liệu (corpus) của ATS-V: các biến thể CorpusInvariant, khai báo @arch_corpus, bộ duyệt ngang hàng bắc cầu (AP-019 / AP-024), và cầu nối xuyên nền tảng. Nguyên thủy kiến trúc nằm cao hơn một bậc so với Shape từng cog."
slug: "/vi/docs/architecture-types/primitives/corpus"
locale: "vi"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Kho ngữ liệu — các nguyên thủy liên cog {#corpus-cross-cog-primitives}

Tám nguyên thủy từng cog ([Quyền năng](./capability.md),
[Ranh giới](./boundary.md), [Tổ hợp](./composition.md),
[Vòng đời](./lifecycle.md), [Nền tảng](./foundation.md),
[Tầng](./tier.md), [Lớp địa tầng](./stratum.md), [Hình dạng](./shape.md))
mô tả ý định kiến trúc của *một cog đơn lẻ*. Một số khiếm khuyết kiến trúc
không mang tính từng cog: chúng chỉ bộc lộ khi hai hay nhiều cog tổ hợp
với nhau. Các **nguyên thủy kho ngữ liệu** (corpus primitives) chính là bộ
máy cho các phép kiểm tra liên cog đó.

Trang này hoàn tất danh mục nguyên thủy. Trong khi các nguyên thủy từng
cog trả lời câu hỏi «cog *này* trông như thế nào?», các nguyên thủy kho
ngữ liệu trả lời «*toàn bộ đồ thị các cog* khi đặt cạnh nhau trông như thế
nào?»

## 1. Vì sao cần một nguyên thủy riêng {#1-why-a-separate-primitive}

Các phép kiểm tra `@arch_module(...)` từng cog kích hoạt trong quá trình
biên dịch riêng của cog đó — kỷ luật quyền năng, tính toàn vẹn vòng đời,
và danh mục 46 mẫu (`AP-001`..`AP-046`) của các khiếm khuyết kiến trúc.
Nhưng tự bản thân một cog không thể biết những điều như:

- Chuỗi `composes_with` của nó có tạo thành một chu trình nhiều bước hay
  không.
- Nền tảng mà nó khẳng định có *nhất quán* với mọi cog mà nó vươn tới
  được theo tính bắc cầu hay không.
- Các quyền năng mà nó `requires` có được *phơi bày* bởi một cog nào đó ở
  nơi khác trong kho ngữ liệu (hoặc được đăng ký như yếu tố ngoại vi) hay
  không.
- Một cog cách đó hai bước trở lên có thoái lui vòng đời xuống dưới thứ
  hạng mà cog này khẳng định hay không.

Mỗi điều trên đều là một tính chất nổi bật lên từ toàn bộ đồ thị tổ hợp.
ATS-V mô hình hóa chúng bằng lược đồ thuộc tính `@arch_corpus(...)` và
`verum_kernel::arch_corpus::verify_corpus` (được kiểm nghiệm bởi các kiểm
thử nhân và `verum audit --arch-discharges` thông qua `arch_probe`), song
song với trình duyệt CLI toàn kho ngữ liệu `verum audit --arch-corpus`.
(Hiện tại `parse_arch_corpus` chưa có bên gọi từ trình biên dịch hay CLI,
và `verum audit --arch-corpus` chạy động cơ phản mẫu từng cog trên các
mô-đun có chú thích thay vì gọi trực tiếp `verify_corpus`.) Bề mặt phía
Verum nằm trong
[`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr);
phần cài đặt phía nhân nằm trong
[`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs).

## 2. Bốn bất biến kho ngữ liệu chuẩn {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

Kích thước danh sách (roster) được ghim chính xác ở mức **4** (được cưỡng
chế bởi `corpus_invariant_roster_size_invariant()` ở phía Verum và
`architectural_pin_4_invariants_in_canonical_list` ở phía nhân; xem
[căn chỉnh liên phía](../cross-side-pin.md)).

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

Bao đóng bắc cầu của các cạnh `composes_with` là một DAG. Tính chất này
thuộc cấp kho ngữ liệu thay vì từng cog vì việc phát hiện chu trình đòi hỏi
toàn bộ đồ thị: khai báo cục bộ của cog `A` rằng nó tổ hợp với `B` không
mang thông tin về việc `B` (hoặc bao đóng bắc cầu của `B`) có vươn tới `A`
hay không.

Nhân chạy phép phát hiện chu trình tìm kiếm theo chiều sâu
(`check_no_circular_dependencies`) trên đồ thị `composes_with` bắt đầu từ
mỗi cog và báo cáo một `CorpusViolation` liệt kê mọi cog tham gia vào chu
trình trong `affected_cogs` (bao phủ cả tự lặp trực tiếp và các vòng
nhiều bước).

**Lưu ý**: khiếm khuyết từng cog [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)
kiểm tra sự tham gia chu trình cho một cog riêng lẻ đối chiếu với
`composes_graph` được cung cấp; `NoCircularDependencies` tổng hợp tất cả
các cog có chu trình trên khắp kho ngữ liệu thành một báo cáo duy nhất ở
cấp kho ngữ liệu.

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

Mọi cặp cog `(A, B)` trong kho ngữ liệu phải cư ngụ trong các nền tảng
tương thích với nhau:

- Nếu `A.foundation == B.foundation`, cặp này nhất quán một cách tầm thường.
- Nếu `A.foundation` bị bao hàm trực tiếp bởi `B.foundation` (hoặc ngược
  lại) theo các phép nhúng chuẩn `Mltt → Cic` và `Hott → Cubical`, cặp này
  nhất quán mà không cần cầu nối.
- Nếu không, `check_foundation_consistency` báo cáo một `CorpusViolation`
  (nó kiểm tra tính bằng nhau và quan hệ bao hàm trực tiếp trên các hình
  dạng của kho ngữ liệu mà không tra cứu `foundation_bridges` hay các dấu
  đánh `@framework(...)`; các cầu nối tường minh ghi nhận ranh giới cho
  kiểm toán viên và kiểm toán tiên đề khung lý thuyết).

Nếu thiếu cầu nối, các tinh chỉnh hợp lệ trong nền tảng của `A` có thể được
định giá không tương thích trong nền tảng của `B`. Các sai lệch ngang
hàng trực tiếp kích hoạt
[`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005); các chuỗi
nhiều bước kích hoạt
[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)
thông qua bộ duyệt ngang hàng bắc cầu (§5).

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

Không một cog nào trong kho ngữ liệu được phép khai báo
`stratum: MsfsStratum.LAbs`. `LAbs` là ranh giới tuyệt đối rỗng bị loại
bởi AFN-T α (Định lý MSFS 5.1) — không bao giờ có thể được khẳng định bởi
một cog hữu ích. Khiếm khuyết từng cog
[`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011)
bắt khai báo cục bộ; `NoLAbsClaim` là tấm lưới an toàn cổng kho ngữ liệu
phản chiếu nó trên mọi cog trong sổ đăng ký.

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

Với mọi cog `A` trong kho ngữ liệu, mỗi mục trong `A.requires` phải thỏa
mãn ít nhất một trong các điều kiện sau:

- Có một cog `B` nào đó trong kho ngữ liệu phơi bày quyền năng khớp
  (`B.exposes` chứa nó).
- Quyền năng đó là một quyền năng tùy chỉnh có thẻ xuất hiện trong bản thể
  học quyền năng chuẩn nền tảng
  [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr)
  (`ATS_V_CANONICAL_CAPABILITIES`, 7 mục nền tảng: `logger`, `metrics`,
  `tracing`, `config_read`, `config_admin`, `supervisor_spawn`,
  `kernel_intrinsic`, trong đó `config_admin` và `kernel_intrinsic` đặt
  `transfers_privilege: true`).

Nếu thiếu tính đóng, kho ngữ liệu có *các yêu cầu chưa được đáp ứng* — một
cog đòi hỏi một quyền năng mà không có cog ngang hàng nào phơi bày và bản
thể học nền tảng cũng không đăng ký như yếu tố ngoại vi.

## 3. Các kiểu chẩn đoán có cấu trúc {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

Ở phía nhân Rust (`verum_kernel::arch_corpus::CorpusViolation`), trường đầu
tiên được đặt tên là `invariant: CorpusInvariant`. `CorpusReport` là kết
quả tổng hợp. Một danh sách `violations` rỗng có nghĩa là kho ngữ liệu đã
vượt qua cả bốn bất biến:

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

Các hàm bổ trợ dữ liệu thuần túy đi kèm trong `core.architecture.corpus`
bao gồm `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`, và
`corpus_report_empty`. Trên CLI, `verum audit --arch-corpus` chạy phân
tích liên cog trên toàn kho ngữ liệu và thoát với mã khác không khi phát
hiện vi phạm.

## 4. Chú thích — `@arch_corpus(...)` {#4-the-annotation-archcorpus}

Trong khi `@arch_module(...)` chú thích cho một cog đơn lẻ, `@arch_corpus(...)`
là lược đồ thuộc tính cấp gốc cho một tệp nhị phân hoặc thư viện đa cog.
Bộ phân tích cú pháp của nhân (`verum_kernel::arch_parse::parse_arch_corpus`
— hiện được kiểm nghiệm bởi các kiểm thử đơn vị của nhân và chưa được nối
dây vào trình biên dịch hay trình điều khiển CLI) phân tích hai trường đặt
tên tùy chọn vào `verum_kernel::arch::ArchCorpusAttr`:

- **`invariants`** — `List<CorpusInvariant>` chọn những bất biến nào cần
  kiểm tra (bỏ trống hoặc truyền `[]` sẽ mặc định kiểm tra cả bốn bất biến
  nền tảng).
- **`foundation_bridges`** — danh sách các bộ hai phần tử `(peer_cog,
  framework_corpus_label)` cấp phép cho phép tổ hợp xuyên nền tảng đối với
  cog ngang hàng được nêu tên.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

Truyền các tên trường không được nhận diện vào `@arch_corpus(...)` sẽ sinh
ra `ArchParseError.UnknownField`. Khi `invariants` bị bỏ trống, danh sách
4 bất biến chuẩn đầy đủ được áp dụng theo mặc định.

## 5. Bộ duyệt ngang hàng bắc cầu (AP-019 / AP-024) {#5-transitive-peer-walker-ap-019-ap-024}

Hai phản mẫu trong danh mục 46 mẫu thực hiện phân tích kho ngữ liệu **nhiều
bước** — chúng kích hoạt khi một chuỗi `composes_with` có độ dài `≥ 2`
vươn tới một cog vi phạm vị từ, bổ trợ cho các phép kiểm tra một bước
`AP-005` và `AP-009`:

| Phản mẫu | Vị từ (độ sâu ≥ 2) | Bộ phân giải |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` và không bên nào bao hàm trực tiếp bên kia | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | `peer.lifecycle.rank() < start.lifecycle.rank()` dọc theo chuỗi | `resolve_transitive_lifecycle_regressions` |

Nguyên thủy lý thuyết đồ thị dùng chung nằm trong
[`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)
dưới dạng một bộ duyệt tìm kiếm theo chiều sâu phơi bày
`for_each_transitive_peer`:

| Tham số | Vai trò |
|---------|---------|
| `start`    | Tên cog xuất phát (`&str`). |
| `registry` | Sổ đăng ký hình dạng cog (`&BTreeMap<String, Shape>`), lập chỉ mục theo tên. |
| `visit`    | Hàm gọi lại (callback) được gọi một lần cho mỗi đối tác vươn tới được, trả về `ControlFlow<()>`. |

Bộ duyệt phát ra `PeerVisit { path, shape }` cho mọi cog vươn tới được ở
độ sâu `≥ 1` (bản thân `start` không được phát ra), với `path` ghi lại
chuỗi từ `start` đến cog được thăm (bao gồm cả hai đầu). Các bộ phân giải
từng AP lọc theo `visit.depth() >= 2` (tương đương `path.len() >= 3`, vì độ
sâu 1 đã được bao phủ bởi `AP-005` và `AP-009`).

### 5.1 Vì sao dùng bộ duyệt dùng chung {#5-1-why-a-shared-walker}

Việc hợp nhất phép duyệt DFS, khử trùng lặp chu trình, và chặn độ sâu vào
một mô-đun nhân duy nhất ngăn chặn sự trôi lệch giữa các phép kiểm tra
nhiều bước:

- **Ngữ nghĩa chu trình nhất quán** — mọi bộ kiểm tra bắc cầu dùng chung
  cùng một cơ chế khử trùng lặp bằng tập đã thăm.
- **Cận độ sâu dùng chung** — một hằng số `MAX_TRANSITIVE_DEPTH` duy nhất
  giới hạn mọi lượt duyệt bắc cầu.
- **Điểm tái sử dụng duy nhất** — các phép kiểm tra nhiều bước bổ sung
  (chẳng hạn phân tích `AP-022 CapabilityLaundering` nhiều bước) xây dựng
  trên `for_each_transitive_peer` thay vì nhân bản logic DFS.

### 5.2 Ngăn ngừa chu trình {#5-2-cycle-prevention}

Các đồ thị `composes_with` phải phi chu trình (`AP-003` và
`NoCircularDependencies` cưỡng chế tính phi chu trình). Bộ duyệt vẫn tự
phòng vệ trước các chu trình khi `AP-003` chưa kịp kích hoạt hoặc sổ đăng
ký mới được điền một phần: mỗi tên cog đã thăm được ghi vào một
`BTreeSet<String>`, và việc thăm lại bất kỳ cog nào đã thấy sẽ ngắt mạch
ngay lập tức.

### 5.3 Cận độ sâu {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` kẹp độ sâu đệ quy trên các đồ thị đối kháng
hoặc suy biến. Khi `path.len() >= MAX_TRANSITIVE_DEPTH`, bộ duyệt ngừng đi
xuống sâu hơn dọc theo nhánh đó và tiếp tục phần duyệt còn lại mà không
phát ra các lượt thăm sâu hơn.

## 6. Cầu nối xuyên nền tảng — `@framework(...)` {#6-cross-foundation-bridges-framework}

Khi một kho ngữ liệu pha trộn các nền tảng không nằm trong một quan hệ bao
hàm chuẩn (ví dụ `Foundation.ZfcTwoInacc` và `Foundation.Cic`), trích dẫn
cầu nối được ghi nhận trên khai báo bắc cầu bằng
`@framework(bridge_corpus, "...")`, trong khi các chuyển tiếp xuyên tầng
dùng thuộc tính chuyên biệt `@bridge_tier(from: ..., to: ...)`:

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic thông qua diễn giải Curry-Howard")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "Trích dẫn giải tỏa ở nhân ATS-V cho kiểm chứng kho ngữ liệu")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| Thuộc tính / biến thể | Giải tỏa / đánh dấu | Ghi chú |
|---|---|---|
| `@framework(bridge_corpus, "...")` | Trích dẫn cầu nối nền tảng | Được liệt kê bởi `verum audit --framework-axioms`; nêu tên hàm tử diễn giải được trích dẫn mà không chứng minh lại trong nhân (không triệt tiêu `AP-005` / `FoundationConsistency`) |
| `@arch_corpus(foundation_bridges: [...])` | Danh sách cầu nối `(peer_cog, corpus_label)` cấp kho ngữ liệu | Được phân tích bởi `verum_kernel::arch_parse::parse_arch_corpus` (được kiểm thử đơn vị ở nhân; chưa nối dây vào các phép kiểm tra của trình biên dịch/CLI) |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | Chú thích lời gọi xuyên tầng | Được phân tích bởi `verum_kernel::arch_parse::parse_bridge_tier` (chưa được `check_tier_mixing` tra cứu) |
| `@framework(ats_v, "...")` | Trích dẫn giải tỏa ở nhân ATS-V | Ghi lại hợp đồng giải tỏa ở phía nhân |

Các dấu đánh `@framework(...)` ghi nhận ranh giới tin cậy một cách minh
bạch để kiểm toán viên (hoặc các tạo tác chứng minh bên ngoài nằm dưới
[`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/))
có thể rà soát mọi cam kết xuyên nền tảng thông qua
`verum audit --framework-axioms` và `verum audit --foundation-profiles`.

## 7. Kỷ luật từng cog giúp đóng kín kho ngữ liệu {#7-per-cog-discipline-that-closes-the-corpus}

Một số chú thích ATS-V từng cog đóng vai trò chịu tải cho các phép kiểm
tra kho ngữ liệu mặc dù chúng khai báo các sự kiện từng cog:

| Khai báo từng cog | Bao đóng kho ngữ liệu tiêu thụ nó |
|---|---|
| `composes_with: [...]` | Cạnh đồ thị `NoCircularDependencies` + bộ duyệt ngang hàng bắc cầu |
| `foundation: F` | Phép kiểm tra từng cặp `FoundationConsistency` + `AP-019` |
| `stratum: S` | Bộ lọc `NoLAbsClaim` (từ chối `LAbs`) |
| `requires: [...]` / `exposes: [...]` | Ghép cặp bên cung cấp/bên tiêu thụ của `CapabilityClosure` |
| `lifecycle: L` | Phân tích chuỗi thoái lui vòng đời bắc cầu `AP-024` |

Đây chính là đòn bẩy của ATS-V: mọi khẳng định từng cog đều chảy trực
tiếp vào các bất biến cấp kho ngữ liệu. Từng cog riêng lẻ chỉ khai báo
`ModuleShape` cục bộ của mình; bộ kiểm tra kho ngữ liệu suy dẫn các tính
chất liên cog từ sổ đăng ký.

## 8. Tổ hợp với @arch_module {#8-composition-with-archmodule}

Mỗi cog trong một kho ngữ liệu đa cog khai báo ý định từng cog của mình
qua `@arch_module(...)`; gốc kho ngữ liệu khai báo kỷ luật liên cog qua
`@arch_corpus(...)`. Hai thứ này tổ hợp với nhau *bằng phép kết tập*:

```verum
// cấp từng cog (mỗi cog trong kho ngữ liệu đều có một khai báo)
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// cấp gốc kho ngữ liệu (một khai báo cho mỗi tệp nhị phân/thư viện)
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

Trong quá trình biên dịch, pha ATS-V chạy
`verum_kernel::arch_phase::run_arch_phase_one_with(...)` cho từng mô-đun,
tạo ra các chẩn đoán `AntiPatternViolation` mang các mã `ATS-V-AP-NNN`
ổn định. Ở cấp kho ngữ liệu của nhân,
`verum_kernel::arch_corpus::verify_corpus(...)` (được kiểm nghiệm bởi
`arch_probe` dưới `verum audit --arch-discharges` và các kiểm thử đơn vị
của nhân) định giá cả bốn phép kiểm tra `CorpusInvariant` trên một sổ đăng
ký hình dạng và phát ra các bản ghi `CorpusViolation` có cấu trúc mang thẻ
bất biến (`"no_circular_dependencies"`, `"foundation_consistency"`,
`"no_l_abs_claim"`, hoặc `"capability_closure"`).

## 9. Tích hợp gói kiểm toán {#9-audit-bundle-integration}

Cả phép kiểm tra từng cog lẫn liên cog đều hiển thị thông qua
`verum audit`:

- **`verum audit --arch-corpus`** duyệt qua mọi tệp `.vr` có chú thích,
  tổng hợp các cạnh `mount` đã phân giải vào `composes_graph`, chạy bộ
  kiểm tra phản mẫu với các đối tác được gắn kết, tầng/nền tảng/vòng đời
  của đối tác, và phân giải đối tác bắc cầu (nó không gọi `verify_corpus`
  hay điền các trường duyệt thân hàm chưa được nối dây), và ghi ra
  `target/audit-reports/arch-corpus.json`.
- **`verum audit --arch-discharges`** điều phối 20 hàm nội tại giải tỏa ở
  nhân của ATS-V (bao gồm `kernel_arch_corpus_verify`, vốn chạy
  `verify_corpus` thông qua `arch_probe`) và ghi ra
  `target/audit-reports/arch-discharges.json`.
- **`verum audit --bundle`** chạy bộ cổng kiểm toán và ghi lại các chẩn
  đoán gắn với lượt chạy vào `target/audit-reports/bundle.json`.

Một `CorpusReport` sạch (`corpus_report_is_load_bearing(r) == true`) cùng
không có vi phạm nào trong `verum audit --arch-corpus` xác lập các tính
chất kiến trúc liên cog đã được kiểm tra.

## 10. Tự áp dụng — kho ngữ liệu tự định kiểu chính nó {#10-self-application-the-corpus-types-itself}

*Chính* cog `core.architecture.corpus` cũng khai báo
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum:
MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`. Kho ngữ liệu chứa bộ
kiểm tra kho ngữ liệu được kiểm tra bởi chính bộ kiểm tra kho ngữ liệu đó.
Đây là kỷ luật [tự áp dụng](../self-application.md): ATS-V định kiểu cho
chính phần cài đặt của mình bằng cùng bộ máy mà nó cung cấp cho mã người
dùng. Bốn bất biến chuẩn áp dụng cho `core.architecture.corpus` cũng hệt
như đối với bất kỳ cog người dùng nào:

- **`NoCircularDependencies`** — `core.architecture.corpus` không tổ hợp
  với bất kỳ thứ gì tái nhập khẩu nó theo tính bắc cầu.
- **`FoundationConsistency`** — mọi đối tác bắc cầu của
  `core.architecture.corpus` đều dùng `ZfcTwoInacc`.
- **`NoLAbsClaim`** — `core.architecture.corpus` khai báo `LFnd`, không
  phải `LAbs`.
- **`CapabilityClosure`** — `core.architecture.corpus` không đòi hỏi quyền
  năng nào chưa được cung cấp.

## 11. Tham chiếu chéo {#11-cross-reference}

- [Tổng quan danh mục phản mẫu](../anti-patterns/overview.md)
- [Nguyên thủy Quyền năng — bản thể học AT-1](./capability.md)
- [Kiểm thử ghim liên phía](../cross-side-pin.md)
- [Bề mặt vận hành hóa](../operationalisation.md)
- [Tự áp dụng](../self-application.md)
- [Mô hình hóa mối đe dọa đối kháng](../red-team.md)
