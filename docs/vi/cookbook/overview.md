---
sidebar_position: 1
title: "Sổ tay công thức"
description: "Các công thức hướng tác vụ — mã nguồn thực tế cho những tác vụ Verum phổ biến."
slug: "/vi/docs/cookbook"
locale: "vi"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Sổ tay công thức {#cookbook}

Các công thức ngắn gọn, tập trung cho những việc bạn thực sự làm hằng ngày. Mỗi công thức
đều độc lập hoàn chỉnh — hãy sao chép vào dự án của bạn làm điểm khởi đầu.

Bạn đang tìm các bài xây dựng có hướng dẫn dài hơn? Hãy xem **[Hướng dẫn thực hành (Tutorials)](/vi/docs/tutorials)**.

## Bắt đầu nhanh {#quick-start}

Mỗi công thức trong sổ tay đều độc lập hoàn chỉnh và có thể chạy trực tiếp với `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Đưa dữ liệu vào {#getting-data-in}

- **[Đọc tệp, từng dòng một](/vi/docs/cookbook/file-io)** — `BufReader`,
  các biến thể bất đồng bộ, ghi tệp an toàn.
- **[Phân tích và kiểm tra hợp lệ JSON](/vi/docs/cookbook/json)** — phân tích
  chặt chẽ tại thời điểm chạy thành `JsonValue`, giải mã bản ghi định kiểu
  tường minh, xử lý lỗi và JSON Lines.
- **[Kiểm tra hợp lệ tại các biên hệ thống](/vi/docs/cookbook/validation)** — kiểu tinh chỉnh
  tại các biên hệ thống; phản hồi lỗi định kiểu.
- **[Biểu thức chính quy](/vi/docs/cookbook/regex)** — biên dịch mẫu bằng
  `Regex.new`, trích xuất khớp và nhóm bắt giữ, thay thế và tách chuỗi.

## Giao tiếp với thế giới bên ngoài {#talking-to-the-world}

- **[Máy khách HTTP](/vi/docs/cookbook/http-client)** — phản hồi định kiểu,
  thử lại, cấu hình TLS.
- **[Máy chủ HTTP](/vi/docs/cookbook/http-server)** — máy chủ định kiểu tối giản
  với định tuyến, tiêm phụ thuộc dựa trên ngữ cảnh, và đối tượng giả lập kiểm thử.
- **[Socket TCP](/vi/docs/cookbook/tcp)** — máy chủ echo, đóng khung gói tin,
  xử lý đóng một chiều (half-close).
- **[Tra cứu DNS](/vi/docs/cookbook/dns)** — bản ghi A/AAAA, SRV, MX,
  hết thời gian chờ.
- **[Máy khách QUIC](/vi/docs/cookbook/quic-client)** — gói quảng bá máy khách QUIC
  và các tham số truyền tải.
- **[Máy chủ QUIC](/vi/docs/cookbook/quic-server)** — các tham số truyền tải của máy chủ QUIC
  và API lắng nghe kết nối.
- **[Máy khách HTTP/3](/vi/docs/cookbook/h3-client)** — thiết lập `H3Client`,
  yêu cầu và phản hồi qua QUIC.
- **[Máy chủ HTTP/3](/vi/docs/cookbook/h3-server)** — điểm cuối UDP với
  hàm gọi lại hoặc bộ xử lý HTTP/3 bất đồng bộ.

## Chạy mã lệnh {#running-code}

- **[Cơ bản về bất đồng bộ](/vi/docs/cookbook/async-basics)** — `spawn`, `.await`,
  `select`, hủy tác vụ.
- **[Kênh truyền (Channels)](/vi/docs/cookbook/channels)** — MPSC, phát quảng bá, truyền một lần
  kèm cơ chế điều tiết áp lực ngược (back-pressure).
- **[Bộ sinh (Generators)](/vi/docs/cookbook/generators)** — bộ lặp đồng bộ `fn*` và bất đồng bộ
  `async fn*`.
- **[Đồng thời có cấu trúc với `nursery`](/vi/docs/cookbook/nursery)** —
  tải song song, song song có giới hạn, ngữ nghĩa hủy bỏ.
- **[Khả năng phục hồi (Resilience)](/vi/docs/cookbook/resilience)** — thử lại, ngắt mạch,
  chính sách giám sát.
- **[Bộ lập lịch (Scheduler)](/vi/docs/cookbook/scheduler)** — các vòng lặp
  `TimerInterval` và `Interval`, bộ hẹn giờ có jitter, lịch `CronExpr`, và
  heap hạn chót.

## Tập hợp & trạng thái {#collections-state}

- **[Thành ngữ với tập hợp](/vi/docs/cookbook/collections)** — nhóm phần tử,
  đếm, sắp xếp, các mẫu `Map.entry`.
- **[Tính khả biến nội tại](/vi/docs/cookbook/interior-mutability)** —
  cây quyết định `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Chia sẻ trạng thái giữa các tác vụ](/vi/docs/cookbook/shared-state)** —
  `Shared<T>`, nguyên tử, `Mutex<T>`, `RwLock<T>`, và actor dựa trên kênh truyền.
- **[Quyền sở hữu chia sẻ](/vi/docs/cookbook/shared-ownership)** — ngữ nghĩa của `Shared<T>`,
  phá vòng tham chiếu bằng `Weak<T>`.

## Các kiểu chứng minh tính đúng đắn {#types-that-prove-things}

- **[Các mẫu kiểu tinh chỉnh](/vi/docs/cookbook/refinements)** — dương /
  khác không / trong khoảng, tập hợp định chỉ số độ dài, văn bản kiểm tra theo mẫu,
  tinh chỉnh chéo giữa các tham số.
- **[Mảng an toàn theo hình dạng](/vi/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` với kiểm tra kích thước tại thời điểm biên dịch và
  `DynTensor<T>` định hình tại thời điểm chạy.
- **[Chứng minh `calc`](/vi/docs/cookbook/calc-proofs)** — suy luận đẳng thức
  ngay bên trong thân hàm.
- **[Thêm `@verify(formal)`](/vi/docs/cookbook/adding-verification)** —
  thăng hạng kiểm tra thời điểm chạy thành bất biến được SMT chứng minh.
- **[Vị từ thân thiện với phản ánh](/vi/docs/cookbook/logic-functions)** —
  viết các hàm thuần túy mà bộ kiểm chứng tự động khai triển.
- **[Gỡ lỗi thất bại SMT](/vi/docs/cookbook/smt-debug)** — chẩn đoán phản ví dụ,
  quá thời gian chờ, nâng cấp chiến lược giải.
- **[Suy luận OWL 2](/vi/docs/cookbook/owl2-reasoning)** — phân loại bản thể học,
  kiểm tra tính nhất quán, `count_o`, và chuyển đổi khứ hồi Functional-Style Syntax.

## Bộ nhớ {#memory}

- **[Tham chiếu trong thực tế](/vi/docs/cookbook/references)** — khi nào nên
  dùng `&T` so với `&checked T` so với `&unsafe T`.
- **[Vùng nhớ Arena](/vi/docs/cookbook/arenas)** — `GenerationalArena`, ảnh chụp
  nhanh và đặt lại hàng loạt, `MemStackAllocator`, và ngữ cảnh cấp phát theo
  phạm vi.

## Siêu lập trình {#metaprogramming}

- **[Viết một `@derive(...)`](/vi/docs/cookbook/write-a-derive)** — hướng dẫn
  chi tiết đầy đủ về `@derive(DisplayAll)` và `@derive(Getters)`.

## Hệ thống {#systems}

- **[Công cụ CLI](/vi/docs/cookbook/cli-tool)** — ứng dụng và lệnh con
  `core.cli`, tệp cấu hình TOML, chuỗi lỗi, mã thoát và vòng quay chờ.
- **[TUI với vòng lặp Elm](/vi/docs/cookbook/tui)** — khung giao diện dòng lệnh 7 tầng,
  khung cảnh (scenes), xử lý sự kiện.
- **[FFI](/vi/docs/cookbook/ffi)** — gọi thư viện C, hợp đồng biên,
  chuyển giao quyền sở hữu.
- **[Viết kịch bản Shell](/vi/docs/cookbook/shell-scripting)** — thoát ký tự an toàn kiểu,
  đồng thời có cấu trúc, DSL lệnh định kiểu.

## Kiểm thử & lint {#testing-linting}

- **[Các công thức kiểm thử](/vi/docs/cookbook/testing-recipes)** — kiểm thử `@property`,
  `@test_case`, ngữ cảnh giả lập, `catch_unwind`, và baseline hiệu năng.
- **[Các công thức sử dụng linter](/vi/docs/cookbook/linter-recipes)** — baseline,
  hook pre-commit, cổng chỉ kiểm tra PR, và các quy tắc AST tùy chỉnh.

## Xem thêm {#see-also}

- **[Hướng dẫn thực hành (Tutorials)](/vi/docs/tutorials)** — các bài xây dựng đầu-cuối dài hơn
  cho trình rút gọn URL, bộ tổ hợp phân tích cú pháp, cấu trúc dữ liệu đã kiểm chứng,
  pipeline ETL, và bộ phân loại MNIST.
- **[Cẩm nang (Guides)](/vi/docs/guides/best-practices)** — Câu hỏi thường gặp, hiệu năng, bảo mật,
  xử lý sự cố.
