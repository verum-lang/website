---
sidebar_position: 10
title: "Ba trục trực giao — Capability, Property, Context"
description: "Vì sao Verum mang ba chiều theo dõi tĩnh độc lập, mỗi chiều theo dõi điều gì, và vì sao việc hợp nhất chúng là một sai lầm phạm trù."
slug: "/vi/docs/architecture-types/orthogonality"
locale: "vi"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Ba trục trực giao — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Một cách hiểu nhầm phổ biến về Verum: *"quyền năng (capability), thuộc
tính (property) và hệ thống ngữ cảnh (context system) đều mô tả những gì
một hàm thực hiện — hẳn chúng là cùng một thứ dưới ba cú pháp khác
nhau?"* Không phải vậy. Cả ba đều **trực giao** với nhau: mỗi trục theo
dõi một khía cạnh khác, chạy ở một pha khác, có chi phí khác và thất bại
vì một lý do khác. Đánh đồng chúng là một sai lầm phạm trù khiến các mã
nguồn bị đặc tả thiếu sót theo những cách tinh vi.

Trang này giải thích, kèm ví dụ, vì sao Verum tách biệt cả ba, cách
chúng phối hợp với nhau, và mỗi trục bắt được loại lỗi nào mà hai trục
còn lại không thể bắt.

## 1. Tổng quan về ba trục {#1-the-three-axes-at-a-glance}

| Trục | Nơi cư trú | Điều gì được theo dõi | Pha | Chi phí | Dạng thất bại |
|------|------------|------------------------|-----|---------|---------------|
| **Capability (Quyền năng)** | `@arch_module(exposes: [...], requires: [...])` | Cog được *phép* làm gì | Kiến trúc tại thời điểm biên dịch | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — thân hàm sử dụng một quyền năng vượt quá ràng buộc `requires` tường minh của nó |
| **Property (Thuộc tính)** | `PropertySet` mang trên kiểu hàm (kiểm tra `pure fn`) | *Thân* hàm thực sự làm gì | Kiểu hàm tại thời điểm biên dịch | 0 ns | `E503` — một `pure fn` gọi một thao tác `IO`, `Async`, `Mutates`, `FFI`, hoặc `Spawns` |
| **Context (Ngữ cảnh)** | Mệnh đề `using [Database, Logger]` trên `fn` | Bộ cung cấp nào runtime phải tiêm *ngay lúc này* | Chữ ký DI tại thời điểm biên dịch; tra cứu tại thời điểm chạy | ~5–30 ns | `E600` / `E613` — thiếu `provide` tại điểm gọi hoặc ngữ cảnh chưa khai báo trong `using [...]` |

Ba trục, ba pha, ba bề mặt thất bại — được chọn vì chúng tương ứng
với ba *câu hỏi kỹ thuật* khác nhau mà người rà soát mã đặt ra cho một
hàm:

- *"Điều này có được phép trong phần này của hệ thống không?"* —
  quyền năng (capability).
- *"Hàm này thực sự tính toán những gì?"* — thuộc tính (property).
- *"Hàm này cần gì tại thời điểm được gọi?"* — ngữ cảnh (context).

Một cơ chế đơn lẻ không thể trả lời cả ba mà không đánh mất độ chính
xác ở ít nhất hai câu hỏi trong số đó.

## 2. Chứng minh tính trực giao {#2-the-orthogonality-demonstrated}

Xét bốn hàm, mỗi hàm mang một tổ hợp khác nhau của ba trục:

### 2.1 Số học thuần túy — không mang trục nào {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** không có — tính toán thuần túy.
- **Property:** `{Pure}` — không có I/O, bất đồng bộ, biến đổi trạng
  thái hay đọc/ghi bên ngoài.
- **Context:** không có — không cần bộ cung cấp nào.

Hàm đơn giản nhất có thể. Cả ba trục đều ở mức không. Bộ kiểm tra kiểu
xác nhận từng trục riêng rẽ; trục này không suy ra trục kia.

### 2.2 Ghi nhật ký — thuộc tính + ngữ cảnh, quyền năng cấp cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** *cog* khai báo
  `Capability.Read(ResourceTag.Logger)` (hoặc quyền năng tùy chỉnh chuẩn
  được viết là `Capability.Custom("logger")` bên trong `@arch_module(...)`,
  tương ứng với biến thể Verum `Capability.CustomCapability("logger")` trong
  `core.architecture.types.Capability`) trong `requires` khi ghim bề mặt
  quyền năng kiến trúc của mình. Bản thân hàm không đưa ra khai báo
  kiến trúc mới.
- **Property:** `{IO}` — thân hàm thực hiện I/O thông qua `Logger`.
- **Context:** `using [Logger]` — runtime phải tiêm một bộ cung cấp
  `Logger`.

Một hàm *sử dụng* một ngữ cảnh mang theo yêu cầu DI tại thời điểm chạy
trong khi cog ghim riêng các quyền năng kiến trúc. Một hàm có thuộc
tính tính toán không nhất thiết đòi hỏi một ngữ cảnh (ví dụ: `{IO}`
gây ra bởi các thao tác tệp trực tiếp mà không có bộ cung cấp ngữ cảnh
nào).

### 2.3 Ghi tệp trực tiếp — quyền năng + thuộc tính, không ngữ cảnh {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** chốt kiến trúc của cog hạch toán
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Property:** `{IO, Fallible}` — thân hàm thực hiện I/O tệp có thể
  thất bại.
- **Context:** không có — `write_bytes` là hàm tự do trong
  `core.io.file`, không phải bộ cung cấp lấy từ `using [...]`.

Quyền năng và thuộc tính đi cùng nhau ở đây, trong khi ngữ cảnh thì
không. Hàm chạm tới tệp thông qua một tầng thư viện phi trạng thái;
danh sách ngữ cảnh thời điểm chạy là rỗng.

### 2.4 Bộ ba đầy đủ — gRPC đi ra + DI + thuộc tính {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** cog ghim
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (cho gRPC đi ra), `Capability.Read(ResourceTag.Logger)`, và
  `Capability.Custom("tracing")` trong `@arch_module(...)`
  (được biểu diễn thành `Capability.CustomCapability("tracing")` trên
  enum `Capability` của Verum và được đăng ký trong
  `core.architecture.capability_ontology`).
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

Cả ba trục đều không tầm thường. Mỗi trục bắt một lớp lỗi khác nhau:

- *Capability* bắt được: cog ghim `requires` mà không cho phép gRPC đi
  ra, nhưng thân hàm lại sử dụng nó — `ATS-V-AP-001`.
- *Property* bắt được: một `pure fn` gọi `fetch_score` — lỗi thuộc
  tính tính toán (`E503`).
- *Context* bắt được: điểm gọi không `provide` một `FraudClient` — lỗi
  kiểm tra ngữ cảnh (`E600`).

Loại bỏ bất kỳ trục nào cũng sẽ âm thầm để lọt một trong các lớp lỗi này.

## 3. Vì sao không hợp nhất chúng? {#3-why-not-unify-them}

Một phản xạ thiết kế tự nhiên là "trông có vẻ dư thừa; hãy gộp cả ba
thành một cơ chế". Những lý do phản đối điều đó:

### 3.1 Các mức trừu tượng khác nhau {#3-1-different-abstraction-levels}

- **Capability** sống ở cấp *cog* — một sự kiện kiến trúc tĩnh về đơn
  vị biên dịch.
- **Property** sống ở cấp *hàm* — một sự kiện tĩnh về thân của một hàm
  cụ thể và các hàm mà nó gọi.
- **Context** sống ở cấp *lời gọi* — một phụ thuộc động được phân giải
  trên từng lời gọi thông qua các phạm vi `provide`.

Mỗi thứ có ý nghĩa tại một phạm vi khác nhau. Một trục đơn lẻ ở bất kỳ
phạm vi nào trong số này đều làm mất thông tin ở hai phạm vi còn lại.

### 3.2 Các đối tượng người đọc khác nhau {#3-2-different-audiences}

- Capability nói với **kiến trúc sư/kiểm toán viên**: "cog này được
  phép làm gì?"
- Property nói với **bên gọi**: "tôi nên kỳ vọng gì khi gọi hàm này?"
- Context nói với **runtime/người vận hành**: "tôi phải đấu nối những
  bộ cung cấp nào?"

Một cơ chế hợp nhất sẽ buộc mọi đối tượng phải lọc qua thông tin vốn
dành cho các đối tượng khác.

### 3.3 Hồ sơ chi phí khác nhau {#3-3-different-cost-profiles}

- Kiểm tra Capability và Property thuần túy diễn ra tại thời điểm biên
  dịch; chi phí bằng không.
- Phân giải Context diễn ra tại thời điểm chạy — tra cứu bộ cung cấp
  tốn ~5–30 ns mỗi lần gọi.

Đưa ngữ cảnh lên cấp kiến trúc (quyền năng) sẽ làm mất điều phối động
của nó; hạ quyền năng xuống thời điểm chạy sẽ làm mất cưỡng chế tại
thời điểm biên dịch. Sự bất đối xứng về chi phí buộc phải tách đôi.

### 3.4 Cơ chế khắc phục thất bại khác nhau {#3-4-different-failure-recoveries}

- Lỗi quyền năng là một khiếm khuyết *kiến trúc* — các lời gọi thực tế
  của cog vượt quá chốt `requires` đã khai báo.
- Sai lệch thuộc tính là một lỗi *hợp đồng hàm* — một `pure fn` vi phạm
  ràng buộc thuần túy của nó.
- Lỗi phân giải ngữ cảnh là một lỗi *đấu nối* — phạm vi bao quanh đã
  không `provide` phụ thuộc bắt buộc.

Mỗi hạng mục lỗi đòi hỏi một kỷ luật khắc phục khác nhau.

## 4. Cách chúng phối hợp — chuỗi kéo theo {#4-how-they-cooperate-the-implication-chain}

Ba trục độc lập khi thất bại nhưng liên hệ với nhau về mặt điều kiện đủ:

```text
context     →  capability   :  using [Database] thúc đẩy việc ghim Read(Database) trong requires
property    →  capability   :  {IO} / Reads(Network) / Writes(FileSystem) của thân hàm phản ánh I/O của cog
capability  ↛  property     :  khai báo một quyền năng KHÔNG hàm ý mọi thân hàm đều dùng nó
property    ↛  context      :  {IO} của thân hàm KHÔNG hàm ý DI hướng ngữ cảnh
```

Cách trình biên dịch kiểm tra ranh giới hiện nay:

- Suy luận quyền năng dựa trên hàng (`phase_ats_v` và `verum arch query`)
  trích xuất các nguyên tử quyền năng từ các lời gọi nguyên thủy được
  nhận diện trong thân hàm, lan truyền bắc cầu qua các lời gọi đã phân
  giải và các cận `@max_shape` của giao thức, rồi phán xét chúng đối
  chiếu với chốt `@arch_module(requires: [...])` do tác giả viết.
- `exposes` khai báo độc lập bề mặt cung cấp cho các cog ngang hàng
  trong quá trình hợp thành (`B.requires ⊆ A.exposes`); nó không mở
  rộng những gì thân hàm được phép thực hiện.
- Khai báo thừa được hiển thị riêng dưới dạng `dead_rights` khi bề mặt
  suy luận đã đóng; khai báo thiếu so với chốt `requires` tường minh là
  lỗi leo thang `AP-001`.

## 5. Phân tách thời điểm biên dịch / thời điểm chạy {#5-the-compile-time-runtime-split}

Công việc tại thời điểm biên dịch diễn ra theo các pha tuần tự:

```text
   ┌─────────────────────────────────────┐
   │  Pha 1: kiểm tra kiểu giá trị       │
   │  (Hindley-Milner + tinh chỉnh)      │
   │                                     │
   │  → kiểm tra thuộc tính tính toán    │
   │  → kiểm tra chữ ký ngữ cảnh (E6xx)  │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Pha 2: kiểm tra kiến trúc ATS-V    │
   │  (phase_ats_v: Shape + suy luận hàng)│
   │                                     │
   │  → kiểm tra kỷ luật quyền năng      │
   │  → kiểm tra chốt ranh giới & vòng đời│
   │  → kiểm tra đầu vào trung thực CM   │
   └────────────┬────────────────────────┘
                │
                ▼
   ┌─────────────────────────────────────┐
   │  Pha 3: danh mục phản mẫu           │
   │  (46 kiểm tra mang mã RFC)          │
   │                                     │
   │  → AP-001 .. AP-046                 │
   └─────────────────────────────────────┘
```

Kiểm tra kiểu giá trị và kiểm tra kiến trúc ATS-V là các lớp độc lập;
danh mục 46 phản mẫu tiêu thụ `Shape` đã phân tích cú pháp, bề mặt quyền
năng được suy luận, sổ đăng ký liên cog và các đầu vào trung thực chứng
minh.

Tại thời điểm chạy, *chỉ* có DI của hệ thống ngữ cảnh tồn tại. Các
quyền năng và thuộc tính tính toán bị xóa bỏ; chúng chỉ tồn tại ở thời
điểm biên dịch.

## 6. Bề mặt chẩn đoán cụ thể {#6-concrete-diagnostic-surfaces}

Mỗi trục có họ chẩn đoán riêng với các mã lỗi ổn định:

### 6.1 Chẩn đoán quyền năng — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ thân hàm mở TCP đi ra, nhưng cog
   |                          không khai báo Network trong `requires`.
   |
note: cog `payment.settlement` khai báo
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Gợi ý sửa: Thêm vào @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Chẩn đoán thuộc tính tính toán — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ gọi một hàm có các thuộc tính tính toán
   |                                 {Async, IO}, vốn bị loại trừ bởi `pure fn`.
```

### 6.3 Chẩn đoán ngữ cảnh — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ đòi hỏi bộ cung cấp `FraudClient` trong phạm vi.
   |
help: thêm `provide FraudClient = …;` trong một phạm vi bao quanh, hoặc
      khai báo `using [FraudClient]` trên hàm bao quanh.
```

Xem [Bảng thuật ngữ](/vi/docs/reference/glossary) và
[Tổng quan phản mẫu](./anti-patterns/overview.md) để biết hệ thuật ngữ
chuẩn và sổ đăng ký `ATS-V-AP-NNN`.

## 7. Ví dụ thực hành — cùng một đoạn mã, ba góc nhìn {#7-worked-example-the-same-code-three-perspectives}

Một hàm đơn lẻ nhìn từ từng trục:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

Cùng một hàm dưới mỗi góc độ:

| Góc độ | Điều nó cho chúng ta biết |
|--------|---------------------------|
| **Kiến trúc sư** (trục quyền năng) | Chốt `requires` của cog này cho phép gRPC đi ra, đọc cơ sở dữ liệu `users`, ghi nhật ký và đọc cấu hình `fraud`; bề mặt `exposes` của nó cung cấp quyền đọc cơ sở dữ liệu cho các cog ngang hàng. |
| **Bên gọi** (trục thuộc tính) | Hàm này mang `{Async, Fallible, IO}` — nó tạm dừng được, có thể trả về `Err` và thực hiện I/O. |
| **Người vận hành** (trục ngữ cảnh) | Tại thời điểm chạy, điểm gọi phải `provide` một bộ cung cấp `FraudClient`, một `Logger` và một `Config`. |

Ba đối tượng người đọc, ba đặc tả độc lập, tất cả cùng được mang bởi
một đoạn mã. Không trục nào suy ra được từ hai trục còn lại mà không
làm mất thông tin.

## 8. Áp dụng tính trực giao — chọn đúng trục {#8-the-orthogonality-applied-choosing-the-right-axis}

Hướng dẫn cho người rà soát mã:

- *"Cog này không bao giờ được ghi xuống đĩa."* → Ràng buộc
  **Capability**. Diễn đạt qua `@arch_module(requires: [...])` và dựa
  vào `AP-001` (cùng `verum arch query`) để cưỡng chế.
- *"Hàm này không được thực hiện I/O hoặc biến đổi trạng thái bên gọi."*
  → Ràng buộc **Property**. Đánh dấu hàm là `pure fn` để trình biên
  dịch từ chối `IO`, `Async`, `Mutates`, `ReadsExternal`,
  `WritesExternal`, `FFI` và `Spawns`.
- *"Lời gọi này cần một logger ngay lúc này."* → Ràng buộc **Context**.
  Diễn đạt qua `using [Logger]` trên hàm.

Chọn trục khớp với mức độ chi tiết. Một ràng buộc quyền năng áp dụng cho
*toàn bộ* mã trong cog; một ràng buộc thuộc tính áp dụng cho *một* hàm;
một ràng buộc ngữ cảnh áp dụng cho *một* lời gọi.

## 9. Giải đáp các nhầm lẫn phổ biến {#9-common-confusions-resolved}

### "Chẳng phải `using [Logger]` đã là một quyền năng rồi sao?" {#isn-t-using-logger-already-a-capability}

Không. `using [Logger]` là một *ràng buộc DI thời điểm chạy* — một bộ
cung cấp `Logger` phải được cung cấp qua `provide` tại điểm gọi. Quyền
năng kiến trúc tương ứng là `Capability.Read(ResourceTag.Logger)` (hoặc cách
viết trong `@arch_module(...)` là `Capability.Custom("logger")`, được biểu diễn
thành `Capability.CustomCapability("logger")` trong
`core.architecture.types.Capability`), là một sự cấp phép kiến trúc tại thời
điểm biên dịch trong `@arch_module(...)`. Hai thứ này nằm ở các tầng
khác nhau và trả lời các câu hỏi khác nhau.

### "Chẳng phải hiệu ứng đại số (algebraic effects) chính là cái này sao?" {#aren-t-algebraic-effects-exactly-this}

Verum *không* có hiệu ứng đại số. Hệ thống thuộc tính tính toán theo dõi
`PropertySet` (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`,
`Divergent`, `Allocates`, `Deallocates`, `ReadsExternal`, `WritesExternal`,
`FFI`, `Spawns`, cộng thêm `Reads` / `Writes` / `SpawnsKind` có gắn thẻ
tài nguyên) tại thời điểm biên dịch mà không có bất kỳ cơ chế bộ xử lý
(handler) nào. Hệ thống ngữ cảnh là tiêm phụ thuộc với kiểm tra yêu cầu
tĩnh, không phải các bộ xử lý hiệu ứng đại số. Gọi thuộc tính tính toán
là "hiệu ứng đại số" là phát biểu sai về cả hai cơ chế.

### "Vì sao không đặt quyền năng trên từng hàm thay vì trên từng cog?" {#why-not-put-capabilities-on-functions-instead-of-cogs}

Các hàng quyền năng theo từng hàm vẫn tồn tại dưới dạng góc nhìn *được
suy luận* (`verum arch query` phát ra `functions[].atoms` và các biến
hàng `open_over` theo từng hàm, còn các đường nối giao thức giới hạn
bản hiện thực qua `@max_shape(...)`). Chốt quyền năng *được khai báo*
chính nằm ở cấp cog vì rà soát kiến trúc được thực hiện ở mức độ hạt
cog — kiểm toán viên kiểm tra các mô-đun và các đường nối hợp thành
thay vì phải bảo trì các chú thích trùng lặp trên mọi hàm bổ trợ riêng
tư.

## 10. Tham chiếu chéo {#10-cross-references}

- [Nguyên thủy Capability](./primitives/capability.md) — kiểu cấp phép
  kiến trúc.
- [Hàm — tính thuần túy và thuộc tính tính toán](../language/functions.md#purity-and-computational-properties) —
  kiểm tra `pure fn` và `PropertySet` ở cấp hàm.
- [Hệ thống ngữ cảnh](../language/context-system.md) — cơ chế DI thời
  điểm chạy (`context`, `provide`, `using`).
- [Kiến trúc ưu tiên suy luận ATS-V-2](./ats-v2-direction.md) — suy luận
  quyền năng dựa trên hàng và `verum arch query`.
- [Phản mẫu AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Phản mẫu AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022) —
  leo thang quyền năng nhiều bước qua các chuỗi hợp thành.
- [Kiểm chứng → cổng tính đúng đắn](../verification/soundness-gates.md) —
  các cổng kiểm chứng cấp kiểm toán qua các bản phát hành.
