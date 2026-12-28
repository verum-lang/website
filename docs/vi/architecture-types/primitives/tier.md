---
sidebar_position: 7
title: "Tier — vị trí thực thi"
description: "Nguyên thủy Tier: nơi mã của một cog chạy (Interp, Aot, Gpu, Check, MultiTier). Không khớp tầng mà thiếu cầu nối tường minh sẽ kích hoạt AP-004."
slug: "/vi/docs/architecture-types/primitives/tier"
locale: "vi"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — vị trí thực thi {#tier-execution-placement}

Một **tier** (tầng thực thi) trong ATS-V là vị trí thực thi mã của một
cog: môi trường thực thi thực sự chạy mã byte VBC ở đâu? Mô hình thực thi
của Verum có nhiều tầng cùng chia sẻ mã byte VBC làm biểu diễn trung
gian (IR) chuẩn tắc trong khi khác nhau về biên dịch và điều phối:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Năm biến thể:

- **Interp** — Trình thông dịch Tầng 0. Khởi động tức thì, không cần
  biên dịch.
- **Aot** — Tệp nhị phân gốc biên dịch trước (AOT) Tầng 1 thông qua LLVM.
- **Gpu** — Biên dịch nhắm mục tiêu GPU thông qua phần phụ trợ hạ cấp GPU.
- **Check** — Chỉ kiểm tra kiểu và phân tích tĩnh; không phát sinh mã
  thực thi được.
- **MultiTier(...)** — Mã nhắm tới đồng thời nhiều tầng được liệt kê.

Một cog khai báo tầng của mình thông qua `@arch_module(at_tier: Tier.Aot)`.
Các phép tổ hợp tầng không tương thích và lời gọi xuyên tầng sẽ kích
hoạt [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Căn chỉnh hai phía"}
Biến thể chỉ-kiểm-tra được viết là `Tier.Check` trong cả
`core.architecture.types.Tier` lẫn `verum_kernel::arch::Tier::Check`, và
được phân tích cú pháp bởi `verum_kernel::arch_parse::parse_tier`. Bất kỳ tên biến thể
nào không được nhận diện đều thất bại khi phân tích cú pháp với
`ArchParseError.UnknownVariant`. Xem
[kiểm thử ghim hai phía](../cross-side-pin.md) để nắm rõ kỷ luật căn
chỉnh.
:::

## 1. Bức tranh tổng quan về tầng thực thi {#1-the-execution-tier-landscape}

Các đường dẫn thực thi của Verum đều dùng chung mã byte VBC (mã byte
Verum) làm biểu diễn trung gian chuẩn tắc:

```text
   .vr source
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     VBC bytecode (canonical IR)
        ↓
   ┌────┴────┬─────────┬──────────┐
   │         │         │          │
   ▼         ▼         ▼          ▼
 Interp    Aot       Gpu        Check
 (tier 0)  (tier 1)  (GPU)      (no exec)
```

Biểu diễn mã byte được chia sẻ chung trong khi cơ chế điều phối, độ trễ
khởi động và đặc tính lúc chạy khác nhau tùy theo phần phụ trợ. Xem
[Các tầng và hồ sơ thực thi](../../architecture/runtime-tiers.md) để
biết các ranh giới thực thi hiện tại của phần phụ trợ và các khoảng cách
tương đồng giữa trình thông dịch/AOT đã ghi nhận.

## 2. `Tier.Interp` — trình thông dịch {#2-tier-interp-the-interpreter}

Trình thông dịch Tầng 0 thực thi trực tiếp mã byte VBC:

- **Khởi động:** tức thì, không qua bước biên dịch LLVM.
- **Tốc độ trạng thái ổn định:** thông lượng của trình thông dịch, phù
  hợp cho công việc tương tác.
- **Trường hợp sử dụng:** vòng lặp phát triển, REPL, kịch bản và chu kỳ
  phản hồi nhanh.

Các cog được khai báo `Tier.Interp` thể hiện rõ thực thi thông dịch là
vị trí kiến trúc của chúng.

## 3. `Tier.Aot` — trình biên dịch AOT {#3-tier-aot-the-aot-compiler}

Đường dẫn Tầng 1 hạ cấp mã byte VBC xuống LLVM IR và phát ra tệp nhị
phân gốc:

- **Khởi động:** biên dịch LLVM trước khi chạy, được khấu hao nhờ biên
  dịch tăng dần.
- **Tốc độ trạng thái ổn định:** mục tiêu ngang bằng C gốc (mức 1×).
- **Trường hợp sử dụng:** tệp nhị phân sản xuất, dịch vụ chạy dài hạn và
  mã nhạy cảm hiệu năng.

Các cog không có chú thích mặc định nhận
`Tier.MultiTier([Tier.Interp, Tier.Aot])` (khớp với
`shape_default_for_unannotated()`), trong khi các mô-đun sản xuất không
bao giờ được phép rơi về thực thi thông dịch sẽ ghim tường minh
`Tier.Aot`. Môi trường thực thi AOT phải tuân thủ
[hợp đồng không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture):
lời gọi hệ thống trực tiếp trên Linux/FreeBSD, `libSystem` trên macOS,
`kernel32`/`ntdll` trên Windows và cơ chế bare-metal trên các mục tiêu
nhúng. Bản thân việc chọn `Tier.Aot` không tự chứng minh tính tuân thủ:
vẫn tồn tại những khoảng trống ở môi trường thực thi và trình liên kết,
và tạo phẩm thu được cần được kiểm tra.

## 4. `Tier.Gpu` — hạ cấp GPU {#4-tier-gpu-gpu-lowering}

Tầng GPU chỉ định quá trình biên dịch và thực thi hướng tới GPU:

- **Khởi động:** thời gian biên dịch của phần phụ trợ GPU.
- **Trạng thái ổn định:** thực thi song song, véc-tơ hóa, bản địa trên
  GPU.
- **Trường hợp sử dụng:** phép toán tensor, mô phỏng song song và khối
  lượng công việc song song dữ liệu.

Tầng GPU hỗ trợ một tập con các phép toán VBC. Trong trình thông dịch
Tầng 0, `GpuSubOpcode::Launch` và `GpuSubOpcode::LaunchCooperative`
hoạt động như các stub dự phòng trên CPU trả về `0`,
`GpuSubOpcode::LaunchMultiDevice` chạy một trình mô phỏng luồng CPU, và
các sub-opcode GPU không xác định trả về `NotImplemented`; các tác vụ
GPU gốc biên dịch thông qua đường dẫn phần phụ trợ AOT/GPU
(`verum run --aot --gpu` hoặc `verum build`).

## 5. `Tier.Check` — chỉ diễn giải trừu tượng {#5-tier-check-abstract-interpretation-only}

Tầng Check kiểm tra cog ở mức tĩnh mà không phát sinh mã thực thi được.
Được dùng cho:

- Các cog đặc tả có vai trò lập tài liệu cho một giao diện hoặc lý thuyết.
- Các cog giữ chỗ đang chờ cài đặt thực thi lúc chạy.
- Khung giàn kiểm chứng tĩnh không bao giờ chạy lúc thực thi.

Một cog `Tier.Check` khả chấp tại thời điểm kiểm tra và kiểm toán nhưng
không tạo ra tạo phẩm thực thi lúc chạy. Vì
`tier_compatible_with(Tier.Check, other)` trả về `false` cho mọi tầng
thực thi được (`Interp`, `Aot`, `Gpu`), việc tổ hợp một cog `Tier.Check`
với một cog thực thi được sẽ kích hoạt `AP-004`.

## 6. `Tier.MultiTier([...])` — mục tiêu đa tầng {#6-tier-multitier-multi-tier-targets}

Một cog nhắm tới nhiều tầng một cách hợp lệ — ví dụ, một thư viện toán
học được dùng ở cả Tầng 0 (cho đánh giá trong REPL) lẫn Tầng 1 (cho sản
xuất) — khai báo `Tier.MultiTier([Tier.Interp, Tier.Aot])`.

Theo `tier_compatible_with` (và `verum_kernel::arch::Tier::compatible_with` trong nhân), một
cog `MultiTier` tổ hợp trực tiếp với bất kỳ cog nào có tầng nằm trong
danh sách cho phép của nó mà không kích hoạt `AP-004`. Khi hai shape
`MultiTier` tổ hợp theo phép `A ⊗ B`, danh sách các tầng cho phép của
chúng được lấy giao với nhau.

## 7. Kiểm tra trộn tầng {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) kích hoạt khi một cog ở tầng `T1`
phụ thuộc hoặc tổ hợp với một cog ở tầng không tương thích `T2` (tức là
`!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // kích hoạt AP-004 khi repl_helpers là Tier.Interp
}
```

Khi `AP-004` kích hoạt, hãy giải quyết sự không khớp bằng cách:

1. Loại bỏ phụ thuộc xuyên tầng (mã sản xuất không nên phụ thuộc vào các
   hàm trợ giúp chỉ dành cho trình thông dịch).
2. Nâng cấp cog được gọi lên `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   khi cả hai tầng thực sự được hỗ trợ.
3. Ghi tài liệu cho một biên cầu nối tường minh bằng `@bridge_tier(...)`
   (xem §8 bên dưới về trạng thái kết nối hiện tại trong trình biên dịch).

## 8. Thuộc tính `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Khi một ranh giới xuyên tầng là có chủ đích, Verum nhận diện thuộc tính
định kiểu `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Trình phân tích cú pháp thuộc tính (`verum_kernel::arch_parse::parse_bridge_tier`)
xác thực cả hai đối số đặt tên bắt buộc (`from` và `to`) đối chiếu với
`Tier` và tạo ra một giá trị `verum_kernel::arch::BridgeTier` (hiện mới
được kiểm thử trong các kiểm thử đơn vị của nhân và chưa có bên gọi nào
trong trình biên dịch hay CLI).

:::caution{title="Giới hạn hiện tại"}
`parse_bridge_tier` hiện chưa được kết nối vào trình biên dịch hoặc
trình điều khiển CLI, trình biên dịch chưa tự động tổng hợp một thunk
chuyển tiếp lúc chạy từ AOT sang trình thông dịch tại điểm gọi, và
`check_tier_mixing` kiểm tra `verum_kernel::arch::Tier::compatible_with`
trên các shape mô-đun đã khai báo cùng `callee_tiers` ngang hàng đã phân
giải mà không tham chiếu `@bridge_tier(...)`. Đối với mã dùng chung
giữa bản dựng thông dịch và bản dựng gốc, hãy ưu tiên
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Tương tác giữa Tier và Vòng đời CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` không phát sinh mã thực thi được, trong khi
`Lifecycle.Theorem(...)` cam kết bao đóng CVE+ đầy đủ trên cả ba trục —
Constructive (`C`), Verifiable (`V`), và Executable (`E`).

Hai kiểm tra độc lập thực thi ranh giới này:

- **`AP-004 TierMixing`:** `Tier.Check` không tương thích với
  `Tier.Interp`, `Tier.Aot` và `Tier.Gpu`, ngăn không cho một mô-đun đặc
  tả chỉ-kiểm-tra âm thầm đi vào một tổ hợp thực thi được.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** mọi cog
  khai báo `Lifecycle.Theorem(...)` đều phải cung cấp đủ cả ba trục CVE
  (`constructive`, `verifiable_strategy`, và `executable`) bất kể cờ
  `strict`.

Do đó, một mô-đun đặc tả chỉ-kiểm-tra không có tạo phẩm thực thi được
sẽ dùng `Lifecycle.Definition` hoặc `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Tính trực giao giữa Tier và Foundation {#10-tier-and-foundation-orthogonality}

Tier và [Foundation](./foundation.md) trực giao với nhau — mọi cặp kết
hợp đều khả chấp:

| Foundation | Tier | Cách dùng điển hình |
|------------|------|---------------------|
| ZfcTwoInacc | Aot | Mã sản xuất |
| ZfcTwoInacc | Interp | Kịch bản phát triển |
| Hott | Check | Nghiên cứu chỉ có định lý |
| Cic | Aot | Mã sản xuất đã được kiểm chứng |
| Cubical | Interp | REPL bộ đánh giá lập phương |

Các bảng tương thích cho Foundation và Tier độc lập với nhau. Một cog ở
`(Foundation.Hott, Tier.Aot)` chịu các giới hạn trích xuất AOT của HoTT
(phân mảnh kiến thiết hỗ trợ trích xuất). Hợp đồng không phụ thuộc libc
của môi trường thực thi AOT sinh ra là một yêu cầu bổ sung về cài đặt
và tạo phẩm; chỉ riêng kiểm tra kiểu không chứng minh được rằng đầu ra
đã liên kết thỏa mãn hợp đồng đó.

## 11. Tham chiếu chéo {#11-cross-references}

- [Nguyên thủy Stratum](./stratum.md) — phân tầng khả chấp logic được thực
  thi bởi `AP-011 AbsoluteBoundaryAttempt` (và `CorpusInvariant.NoLAbsClaim`).
- [Nguyên thủy Lifecycle](./lifecycle.md) — phân loại 7 ký hiệu CVE
  tương tác với Tier.
- [Nguyên thủy Foundation](./foundation.md) — hồ sơ siêu lý thuyết trực
  giao với Tier.
- [Phản mẫu AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Kiến trúc → Các tầng thực thi](../../architecture/runtime-tiers.md)
  — chi tiết mức cài đặt của từng tầng.
- [Kiến trúc → Mã byte VBC](../../architecture/vbc-bytecode.md)
  — IR dùng chung.
