---
sidebar_position: 7
title: "Bảng thuật ngữ"
description: "Tài liệu Verum: Bảng thuật ngữ."
locale: "vi"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/vi/docs/reference/glossary"
---

# Bảng thuật ngữ {#glossary}

Các thuật ngữ xuất hiện xuyên suốt tài liệu Verum, kèm theo ý nghĩa chính xác.

## Bắt đầu nhanh {#quick-start}

Xem bốn thuật ngữ nền tảng của Verum cùng nhau trong một đoạn mã chạy được: một kiểu
tinh chỉnh (`Score`), một kiểu tổng (`Outcome`), kiểm tra mẫu (`is`), và một hàm
đánh giá thuần túy:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Affine type (Kiểu affine)** — Kiểu mà giá trị của nó chỉ có thể được sử dụng tối đa một lần; trình biên dịch cấm nhân bản nhưng cho phép hủy bỏ. Được khai báo bằng `type affine T is ...`.

**AOT** — Biên dịch trước khi chạy (Ahead-of-Time). Backend LLVM của Verum tạo ra tệp nhị phân gốc. Đây là tầng 1 trong mô hình thực thi hai tầng.

**Aliasing (Đa tham chiếu)** — Nhiều tham chiếu trỏ đến cùng một giá trị. Quy tắc của Verum: có thể có số lượng bất kỳ tham chiếu bất biến (`&T`), hoặc duy nhất một tham chiếu khả biến (`&mut T`).

**Attribute (Thuộc tính)** — Chú thích tại thời điểm biên dịch được viết với tiền tố `@`, chẳng hạn như `@derive(Clone)` hoặc `@verify(formal)`.

## C {#c}

**Capability (Quyền năng)** — (1) Trong hệ thống ngữ cảnh, một phụ thuộc hoặc quyền hạn thời gian chạy đã khai báo (chẳng hạn `Database` hoặc `Database with [Read]`) được cung cấp qua `provide` và được yêu cầu qua `using [...]`. (2) Trong CBGR, một trong tám bit biểu thị các thao tác được phép của một tham chiếu (`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`), tuân theo quy tắc thu hẹp đơn điệu.

**CBGR** — Tham chiếu thế hệ dựa trên quyền năng (Capability-Based Generational References). Cơ chế an toàn bộ nhớ mặc định của Verum, hướng tới chi phí kiểm tra thời gian chạy `< 15 ns` cho mỗi lần giải tham chiếu.

**Cog** — Một gói Verum. Tệp lưu trữ có thể phân phối chứa VBC (mã byte Verum), siêu dữ liệu và tùy chọn các chứng chỉ chứng minh.

**Computational property (Tính chất tính toán)** — Một phân loại tác dụng phụ tại thời điểm biên dịch được trình kiểm tra kiểu suy diễn (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`) với chi phí thời gian chạy bằng 0. Tách biệt khỏi ngữ cảnh thời gian chạy (`using [...]`); Verum không có hiệu ứng đại số (algebraic effects).

**Context (Ngữ cảnh)** — Một giao diện phụ thuộc thời gian chạy đã khai báo được yêu cầu qua `using [...]` và được cung cấp qua `provide`. Thay thế cho biến toàn cục và biến cục bộ theo luồng (thread-local).

**Contract (Hợp đồng)** — Đặc tả của hàm hoặc vòng lặp: `requires`, `ensures` (hoặc `where ensures`), `invariant` của vòng lặp, và `decreases`.

**Cubical (Lý thuyết kiểu hình khối)** — Lý thuyết kiểu hình khối (Cubical type theory). Nền tảng của Verum cho các kiểu đường đi (path type) và kiểu quy nạp bậc cao (higher-inductive type) với tính đơn trị tính toán (computational univalence).

## D {#d}

**Dependent type (Kiểu phụ thuộc)** — Kiểu phụ thuộc vào một giá trị. Kiểu Π (kiểu hàm có kiểu trả về phụ thuộc vào đối số), kiểu Σ (cặp mà thành phần thứ hai phụ thuộc vào thành phần thứ nhất), kiểu đường đi.

**Derive (Tự động dẫn xuất)** — Tự động sinh các cài đặt giao thức thông qua `@derive(P)`.

## E {#e}

**Epoch (Kỷ nguyên)** — Một phiên bản bổ sung được kiểm tra đối chiếu với siêu dữ liệu cấp phát trong ảnh chụp tham chiếu CBGR. Các epoch tiến triển thông qua các thao tác tường minh, không phải qua đồng hồ định kỳ. Việc cạn kiệt thế hệ cấp phát được xử lý riêng. Xem [Quản lý bộ nhớ](/vi/docs/stdlib/mem).

**Escape analysis (Phân tích thoát)** — Suy luận tại thời điểm biên dịch xem một tham chiếu có thể tồn tại vượt ra ngoài phạm vi tạo ra nó hay không. Được dùng để nâng cấp `&T` lên `&checked T`.

**Execution mode (Chế độ thực thi)** — Trình thông dịch (thông dịch VBC trực tiếp, khởi động tức thì) hoặc AOT (hạ cấp VBC qua LLVM cho CPU, hoặc MLIR cho mã `@device(gpu)`). Verum không có tầng JIT. Xem **[Các tầng thời gian chạy](/vi/docs/architecture/runtime-tiers)**.

**Execution tier (Tầng thực thi)** — Một trong hai tầng biên dịch và thực thi của Verum: **Tier 0** (trình thông dịch mã byte VBC trực tiếp) và **Tier 1** (biên dịch nhị phân gốc AOT qua LLVM). Độc lập với tầng tham chiếu. Xem **[Các tầng thời gian chạy](/vi/docs/architecture/runtime-tiers)**.

## F {#f}

**FatRef** — Tham chiếu 32 byte dành cho các kiểu không có kích thước cố định (slice, `dyn`).

**FFI** — Giao diện hàm ngoại (Foreign Function Interface). Các khối `ffi Name { ... }`
mang khế ước và các khai báo `@extern(...)` hỗ trợ các quy ước gọi `"C"`,
`"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"`, và `"naked"`.
Xem **[Ngôn ngữ → FFI](/vi/docs/language/ffi)**.

## G {#g}

**Generation (Thế hệ)** — Bộ đếm 32-bit trong phần đầu (header) CBGR của một vùng cấp phát, tăng lên khi giải phóng. Tham chiếu mang thế hệ cũ sẽ bị từ chối.

**Generic (Tham số hóa kiểu)** — Một kiểu hoặc hàm được tham số hóa theo kiểu, giá trị hằng, vòng đời, kind hoặc ngữ cảnh.

## H {#h}

**HIT** — Kiểu quy nạp bậc cao (Higher-Inductive Type). Một kiểu tổng có các hàm tạo đường đi — tức là các hàm tạo sinh ra đẳng thức chứ không chỉ giá trị.

**HoTT** — Lý thuyết kiểu đồng luân (Homotopy Type Theory). Họ các lý thuyết kiểu trong đó kiểu đường đi và tính đơn trị là thành phần hạng nhất. Verum cài đặt một phân mảnh cubical.

## I {#i}

**Incremental compilation (Biên dịch gia tăng)** — Chỉ biên dịch lại các hàm có mã nguồn hoặc phần phụ thuộc thay đổi. Chế độ mặc định của Verum.

**Invariant (Bất biến)** — Một tính chất luôn đúng tại mọi vòng lặp, được khai báo bằng mệnh đề `invariant`.

**`is`** — Từ khóa dành riêng. Được dùng trong `type T is ...` và làm toán tử kiểm tra mẫu / kiểm tra kiểu.

## L {#l}

**Linear type (Kiểu tuyến tính)** — Kiểu mà giá trị của nó phải được sử dụng chính xác một lần. Chặt chẽ hơn kiểu affine.

**LSP** — Giao thức máy chủ ngôn ngữ (Language Server Protocol). `verum lsp` cài đặt chuẩn LSP 3.17.

## M {#m}

**Meta function (Hàm meta)** — `meta fn` — hàm chạy tại thời điểm biên dịch.

**Module (Mô-đun)** — Một tệp `.vr` hoặc thư mục có chứa `mod.vr`. Được nạp vào bằng `mount`.

## N {#n}

**Nursery** — Một phạm vi đồng thời có cấu trúc. Sở hữu một tập hợp các tác vụ; không trả về cho đến khi tất cả tác vụ được hợp nhất (join) hoặc hủy bỏ.

## O {#o}

**Obligation (Nghĩa vụ chứng minh)** — Một yêu cầu chứng minh do bộ kiểm chứng sinh ra, chẳng hạn như "chứng minh `xs[i]` nằm trong giới hạn" hoặc "chứng minh hậu điều kiện được thỏa mãn."

**Orphan rule (Quy tắc mồ côi)** — Tính nhất quán khi cài đặt giao thức xuyên cog: một khai báo `implement P for T` chỉ hợp lệ nếu `P` hoặc `T` thuộc về cog định nghĩa nó.

## P {#p}

**Path type (Kiểu đường đi)** — `Path<A>(a, b)` — một chứng minh rằng `a` và `b` bằng nhau trong kiểu `A`, được xử lý như dữ liệu có thể vận chuyển.

**Portfolio (verification) (Kiểm chứng danh mục song song)** — Chạy song song nhiều bộ điều hợp bộ giải trên cùng một nghĩa vụ chứng minh và kiểm chứng chéo kết quả.

**Protocol (Giao thức)** — Tên gọi của Verum cho khái niệm mà các ngôn ngữ khác gọi là trait hoặc interface. Được khai báo là `type P is protocol { ... };`.

## R {#r}

**Reference tier (Tầng tham chiếu)** — Một trong ba tầng an toàn tham chiếu CBGR của Verum: **Tier 0** (`&T` / `&mut T`, tham chiếu CBGR được quản lý mặc định với mục tiêu kiểm tra `< 15 ns`), **Tier 1** (`&checked T` / `&checked mut T`, tham chiếu được trình biên dịch chứng minh là an toàn thoát với kiểm tra thời gian chạy `0 ns`), và **Tier 2** (`&unsafe T` / `&unsafe mut T`, tham chiếu không kiểm tra với chi phí `0 ns` đòi hỏi chứng minh an toàn thủ công). Độc lập với tầng thực thi.

**Refinement type (Kiểu tinh chỉnh)** — Một kiểu cộng với một vị từ mà mọi giá trị phải thỏa mãn: `Int { self > 0 }`.

**Refinement reflection (Phản chiếu tinh chỉnh)** — Mở rộng vốn từ vựng tinh chỉnh bằng cách đưa các vị từ thuần túy của người dùng vào làm định nghĩa SMT.

## S {#s}

**Semantic honesty (Tính trung thực ngữ nghĩa)** — Quy tắc của Verum rằng tên kiểu mô tả ý nghĩa chứ không phải cài đặt: `List` (không phải `Vec`), `Text` (không phải `String`).

**SMT** — Tính thỏa mãn theo lý thuyết mô-đun (Satisfiability Modulo Theories). Lớp các bộ giải mà backend kiểm chứng của Verum điều phối tới. Ở cấp độ ngôn ngữ, Verum không gắn chặt với một bộ giải SMT cụ thể nào; bản cài đặt điều phối các nghĩa vụ chứng minh tới các bộ điều hợp bộ giải phía sau bộ định tuyến quyền năng.

**SSA** — Dạng gán đơn tĩnh (Static single assignment form). Được sử dụng bởi phân tích CBGR.

**Structured concurrency (Đồng thời có cấu trúc)** — Cơ chế đồng thời được tổ chức thành các phạm vi từ vựng (nursery) sở hữu vòng đời của các tác vụ bên trong chúng.

## T {#t}

**Task (Tác vụ)** — Một đơn vị thực thi bất đồng bộ. Được khởi tạo bằng `spawn`; hợp nhất thông qua `JoinHandle`.

**Theorem (Định lý)** — Một phát biểu đã được chứng minh, khai báo bằng từ khóa `theorem`.

**Theory interop (Tương tác lý thuyết)** — `core.theory_interop`, mô-đun thư viện chuẩn hướng đến nghiên cứu giúp tổ chức các lý thuyết được biểu diễn hình thức như các đối tượng trong một ∞-topos, chuyển dịch giữa chúng qua mở rộng Kan và kiểm toán tính nhất quán qua điều kiện hạ bậc (descent conditions).

**ThinRef** — Tham chiếu 16 byte dành cho các kiểu có kích thước cố định.

**Tier (Tầng)** — Xem "Execution tier" (Tầng thực thi) và "Reference tier" (Tầng tham chiếu).

**Transport (Vận chuyển)** — Di chuyển một giá trị dọc theo một đường đi ở cấp độ kiểu. Thao tác cốt lõi trong lý thuyết kiểu hình khối.

## U {#u}

**Univalence (Tính đơn trị)** — Tiên đề "tương đương kiểu chính là bằng nhau về kiểu." Verum cài đặt tiên đề này theo hướng tính toán được trong phân mảnh cubical của mình.

## V {#v}

**V-LLSI** — Giao diện hệ thống cấp thấp Verum (Verum Low-Level System Interface). Lớp nhân không FFI.

**VBC** — Mã byte Verum (Verum ByteCode). Biểu diễn trung gian thống nhất của trình biên dịch. Mọi tầng đều chạy trên VBC.

**VCS** — Bộ kiểm thử tuân thủ Verum (Verum Conformance Suite). Bộ kiểm thử ngôn ngữ toàn diện đặt tại `vcs/`.
