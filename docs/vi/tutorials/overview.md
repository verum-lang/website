---
sidebar_position: 1
title: Hướng dẫn thực hành
description: Các bài xây dựng từng bước nhiều công đoạn. Đi từ con số không đến một chương trình chạy được.
slug: "/vi/docs/tutorials"
locale: "vi"
canonicalId: "tutorials/overview"
canonicalSha256: "fb4b3bc4e23f1bdc"
---

# Hướng dẫn thực hành {#tutorials}

Các bài xây dựng dài hơn, từng bước một. Mỗi bài hướng dẫn tạo ra một
chương trình chạy được và truyền đạt một lát cắt mạch lạc của ngôn ngữ.
Chúng được thiết kế để đọc **theo bất kỳ thứ tự nào** — mỗi bài đều liệt
kê các điều kiện tiên quyết và trình bày trọn vẹn một lát cắt khái niệm.

**Điều kiện tiên quyết cho mọi bài hướng dẫn**:
[Cài đặt](/vi/docs/getting-started/installation) và
[Dạo quanh ngôn ngữ](/vi/docs/getting-started/tour).

Bạn đang tìm các đoạn mã ngắn theo từng tác vụ?
Xem **[Sổ tay thực hành](/vi/docs/cookbook)**.

## Bắt đầu nhanh {#quick-start}

Kiểm tra chuỗi công cụ của bạn bằng một chương trình 15 dòng trước khi bắt đầu bất kỳ lộ trình nào bên dưới:

```verum
/// First 15-line Verum program uniting a record type, a helper function, and an assertion.
type Step is { name: Text, minutes: Int };

fn total_minutes(steps: &List<Step>) -> Int {
    let mut sum = 0;
    let mut i = 0;
    while i < steps.len() {
        sum = sum + steps[i].minutes;
        i = i + 1;
    }
    sum
}

fn main() {
    let track: List<Step> = [
        Step { name: "setup", minutes: 5 },
        Step { name: "types", minutes: 15 },
        Step { name: "verify", minutes: 10 },
    ];
    let total = total_minutes(&track);
    assert_eq(total, 30);
    print(f"tutorials-overview track duration = {total} min");
}
```

## Chọn lộ trình {#picking-a-track}

| Nếu bạn muốn tìm hiểu…                                            | Hãy bắt đầu với                                                       |
|-------------------------------------------------------------------|-----------------------------------------------------------------------|
| Ngôn ngữ từ đầu đến cuối qua một dự án nhỏ                        | **[Công cụ CLI định kiểu](/vi/docs/tutorials/cli-tool)**              |
| Kiểm thử đơn vị, `@test_case`, kiểm thử thuộc tính và benchmark   | **[Hướng dẫn kiểm thử](/vi/docs/tutorials/testing-walkthrough)**      |
| Kiểu tinh chỉnh và kiểm chứng hình thức                           | **[Kiểu tinh chỉnh](/vi/docs/tutorials/refinement-types)**            |
| Khớp mẫu, `match`, mẫu chủ động (active pattern)                  | **[Khớp mẫu](/vi/docs/tutorials/pattern-matching)**                   |
| Giao thức và lập trình tổng quát kiểu trait                       | **[Giao thức](/vi/docs/tutorials/protocols)**                         |
| Tiêm ngữ cảnh (DI)                                                | **[Hệ thống ngữ cảnh](/vi/docs/tutorials/context-system)**            |
| Runtime bất đồng bộ, nursery, select                              | **[Đường ống bất đồng bộ](/vi/docs/tutorials/async-pipeline)**        |
| Mô hình bộ nhớ và hệ thống tham chiếu ba tầng                     | **[An toàn bộ nhớ](/vi/docs/tutorials/memory-safety)**                |
| Xây dựng chương trình quy mô vừa (trình phân tích cú pháp, ML)    | **[Trình phân tích cú pháp](/vi/docs/tutorials/parser)** / **[Mạng NN nhỏ](/vi/docs/tutorials/small-nn)** |

## Dành cho người mới bắt đầu {#for-beginners}

### [Xây dựng công cụ CLI định kiểu](/vi/docs/tutorials/cli-tool) — 30 phút {#build-a-typed-cli-tool-30-min}

Xây dựng `wordcount`, một công cụ dòng lệnh đếm dòng, từ và byte với
các cờ tùy chọn, định dạng đầu ra văn bản/JSON/CSV, kiểm thử đơn vị và
một benchmark.

- **Nội dung truyền đạt**: `Result`, lan truyền lỗi `?`, đối số dòng lệnh
  (`core.base.env`), vào/ra tệp (`core.io.fs`, `Path`), chuỗi định dạng,
  kiểm thử đơn vị trong `tests/` và `@bench`.
- **Yêu cầu kiến thức**: không.
- **Xem thêm**: [cookbook/cli-tool](/vi/docs/cookbook/cli-tool),
  [cookbook/file-io](/vi/docs/cookbook/file-io),
  [language/error-handling](/vi/docs/language/error-handling).

### [Hướng dẫn kiểm thử](/vi/docs/tutorials/testing-walkthrough) — 30 phút {#testing-walkthrough-30-min}

Xây dựng một thư viện tiện ích văn bản nhỏ và phát triển bộ kiểm thử
của nó từ một `@test` đơn lẻ qua bảng `@test_case`, thu gọn (shrinking)
và khóa hồi quy `@property`, định dạng CI và các mốc chuẩn `@bench`.

- **Nội dung truyền đạt**: `@test`, `@test_case`, `@property`, thu gọn
  tích hợp, `pbt-regressions.json`, `--interp` so với `--aot`, đầu ra
  JUnit / SARIF / TAP và mốc chuẩn `verum bench`.
- **Yêu cầu kiến thức**: không.
- **Xem thêm**: [tooling/testing](/vi/docs/tooling/testing),
  [tooling/property-testing](/vi/docs/tooling/property-testing),
  [guides/testing-best-practices](/vi/docs/guides/testing-best-practices).

### [Khớp mẫu](/vi/docs/tutorials/pattern-matching) — 30 phút {#pattern-matching-30-min}

Đi qua mọi dạng khớp mẫu bằng cách viết một trình thông dịch Scheme nhỏ:
tách từ vựng (lex), phân tích cú pháp (parse), đánh giá (evaluate).

- **Nội dung truyền đạt**: `match`, mẫu bản ghi, giải cấu trúc biến thể,
  điều kiện canh (`if` / `where`), mẫu `or` và `and`, kiểm tra kiểu `is`.
- **Yêu cầu kiến thức**: không.
- **Xem thêm**: [language/patterns](/vi/docs/language/patterns),
  [language/active-patterns](/vi/docs/language/active-patterns),
  [language/destructuring](/vi/docs/language/destructuring).

## Dành cho lý thuyết kiểu {#for-type-theory}

### [Kiểu tinh chỉnh](/vi/docs/tutorials/refinement-types) — 45 phút {#refinement-types-45-min}

Triển khai một bộ đệm vòng có các bất biến — không rỗng, có giới hạn,
được sắp xếp — được bộ giải SMT kiểm tra tại thời điểm biên dịch, không
phải tại thời điểm chạy.

- **Nội dung truyền đạt**: `Int { self > 0 }`, `ensures`, `old(x)`,
  `@verify(formal)`, `invariant` / `decreases` trên vòng lặp.
- **Yêu cầu kiến thức**: làm quen cơ bản với `match`.
- **Xem thêm**: [language/refinement-types](/vi/docs/language/refinement-types),
  [verification/smt-routing](/vi/docs/verification/smt-routing),
  [cookbook/refinements](/vi/docs/cookbook/refinements).

### [Giao thức](/vi/docs/tutorials/protocols) — 45 phút {#protocols-45-min}

Xây dựng một framework tuần tự hóa nhỏ: định nghĩa giao thức `Serialize`,
triển khai cho các kiểu lõi, dẫn xuất (`derive`) cho các kiểu người dùng.

- **Nội dung truyền đạt**: `type X is protocol { ... }`, `implement ... for ...`,
  kiểu liên kết (associated type), ràng buộc tổng quát, mở rộng giao thức qua
  `extends`, `@derive`.
- **Yêu cầu kiến thức**: kiểu tổng quát (generics).
- **Xem thêm**: [language/protocols](/vi/docs/language/protocols),
  [language/generics](/vi/docs/language/generics),
  [cookbook/write-a-derive](/vi/docs/cookbook/write-a-derive).

## Dành cho ứng dụng {#for-applications}

### [Xây dựng dịch vụ HTTP đã kiểm chứng](/vi/docs/tutorials/http-service) — 60 phút {#build-a-verified-http-service-60-min}

Một trình rút gọn URL nhỏ với các route mang kiểu tinh chỉnh, lưu trữ
được tiêm qua ngữ cảnh và đồng thời có cấu trúc.

- **Nội dung truyền đạt**: định tuyến, kiểu tinh chỉnh, `nursery`, các
  worker giới hạn bằng `Semaphore`, kiểm thử với mock được cung cấp,
  `@verify(formal)` với bất biến vòng lặp.
- **Yêu cầu kiến thức**: bài hướng dẫn CLI (để nắm cấu trúc dự án).
- **Xem thêm**: [cookbook/http-server](/vi/docs/cookbook/http-server),
  [language/async-concurrency](/vi/docs/language/async-concurrency).

### [Xây dựng dịch vụ HTTP/3 đã kiểm chứng](/vi/docs/tutorials/h3-service) — 75 phút {#build-a-verified-http-3-service-75-min}

Xây dựng `tickr`, một dịch vụ HTTP/3 truyền phát sự kiện qua QUIC và
TLS 1.3 với các chủ đề (topic) mang kiểu tinh chỉnh và phân tán (fanout)
giới hạn bằng `nursery`.

- **Nội dung truyền đạt**: thiết lập chứng chỉ TLS 1.3, `H3Server`,
  listener QUIC, chủ đề đăng ký mang kiểu tinh chỉnh, truyền phát
  Server-Sent Events và khả năng quan sát (observability).
- **Yêu cầu kiến thức**: bài hướng dẫn dịch vụ HTTP hoặc công thức máy chủ HTTP/3.
- **Xem thêm**: [cookbook/h3-server](/vi/docs/cookbook/h3-server),
  [cookbook/refinements](/vi/docs/cookbook/refinements).

### [Hệ thống ngữ cảnh](/vi/docs/tutorials/context-system) — 30 phút {#context-system-30-min}

Lấy một hàm có sẵn và tái cấu trúc dần từ trạng thái toàn cục ngầm định
sang `using [...]` tường minh hoàn toàn.

- **Nội dung truyền đạt**: `context`, `provide`, ngữ cảnh có điều kiện
  (`if cfg.feature`), ngữ cảnh có tên/bí danh, ngữ cảnh phủ định cho
  chứng minh thuần khiết.
- **Yêu cầu kiến thức**: bài hướng dẫn CLI.
- **Xem thêm**: [language/context-system](/vi/docs/language/context-system),
  [`stdlib/context`](/vi/docs/stdlib/context).

## Dành cho thư viện {#for-libraries}

### [Viết trình phân tích cú pháp từ đầu](/vi/docs/tutorials/parser) — 45 phút {#write-a-parser-from-scratch-45-min}

Phân tích cú pháp theo kiểu bộ tổ hợp cho một DSL số học nhỏ.

- **Nội dung truyền đạt**: kiểu hàm, thành công/thất bại dựa trên `Maybe`,
  tổ hợp các bộ tổ hợp, AST đệ quy với `Heap<T>`, kiểm thử thuộc tính.
- **Yêu cầu kiến thức**: kiểu tổng quát, mẫu.
- **Xem thêm**: [cookbook/regex](/vi/docs/cookbook/regex),
  [language/functions](/vi/docs/language/functions).

## Dành cho hệ thống {#for-systems}

### [Cấu trúc dữ liệu đã kiểm chứng](/vi/docs/tutorials/verified-data-structure) — 60 phút {#a-verified-data-structure-60-min}

Triển khai một danh sách đã sắp xếp và chứng minh bất biến sắp xếp với
`@verify(formal)`.

- **Nội dung truyền đạt**: phản chiếu tinh chỉnh (refinement reflection),
  bất biến, vị từ phản chiếu, bất biến vòng lặp, `decreases` cho tính dừng.
- **Yêu cầu kiến thức**: bài hướng dẫn kiểu tinh chỉnh.
- **Xem thêm**: [language/refinement-types](/vi/docs/language/refinement-types),
  [language/proof-dsl](/vi/docs/language/proof-dsl),
  [cookbook/calc-proofs](/vi/docs/cookbook/calc-proofs).

### [An toàn bộ nhớ](/vi/docs/tutorials/memory-safety) — 45 phút {#memory-safety-45-min}

Xây dựng một cấu trúc dữ liệu tự tham chiếu (danh sách liên kết đôi) ba
lần: với `&T` (mặc định tầng 0), với `&checked T` nơi phân tích thoát
(escape analysis) cho phép, và với `&unsafe T` nơi bạn tự viết nghĩa vụ
chứng minh.

- **Nội dung truyền đạt**: mô hình tham chiếu ba tầng, CBGR (tham chiếu
  thế hệ dựa trên quyền năng), thẻ thế hệ, `ThinRef` / `FatRef`, khả biến
  nội tại an toàn qua `Cell` / `RefCell`, phân tích thoát (escape analysis),
  khi nào Tầng 1 là tự động.
- **Yêu cầu kiến thức**: không (nhưng phần sở hữu khá dày đặc kiến thức).
- **Xem thêm**: [language/memory-model](/vi/docs/language/memory-model),
  [language/references](/vi/docs/language/references),
  [language/cbgr](/vi/docs/language/cbgr),
  [cookbook/arenas](/vi/docs/cookbook/arenas).

## Dành cho đồng thời {#for-concurrency}

### [Đường ống bất đồng bộ với áp suất ngược](/vi/docs/tutorials/async-pipeline) — 55 phút {#an-async-pipeline-with-backpressure-55-min}

Fan-out-fan-in với các kênh có giới hạn, logic thử lại và tắt máy êm
đẹp khi có tín hiệu dừng (kill signal).

- **Nội dung truyền đạt**: kênh (channel), `select`, `Semaphore`, mẫu
  giám sát (supervisor), xử lý tín hiệu, hợp đồng công đoạn mang kiểu
  tinh chỉnh, hủy có cấu trúc, bộ xử lý quá thời gian trên `nursery`.
- **Yêu cầu kiến thức**: bài hướng dẫn hệ thống ngữ cảnh.
- **Xem thêm**: [language/async-concurrency](/vi/docs/language/async-concurrency),
  [cookbook/channels](/vi/docs/cookbook/channels),
  [cookbook/scheduler](/vi/docs/cookbook/scheduler),
  [cookbook/resilience](/vi/docs/cookbook/resilience).

## Dành cho ML / số học {#for-ml-numerics}

### [Huấn luyện một mạng nơ-ron nhỏ](/vi/docs/tutorials/small-nn) — 45 phút {#train-a-small-neural-net-45-min}

Bộ phân loại MNIST sử dụng `math.nn` với vi phân tự động (autodiff).

- **Nội dung truyền đạt**: tensor, hình dạng tĩnh, `autodiff.value_and_grad`,
  `nn.Linear`, `AdamW`, vòng lặp huấn luyện, kiểm chứng hình dạng qua
  kiểu phụ thuộc.
- **Nội dung liên quan**: kiểu tinh chỉnh sẽ hữu ích nhưng không bắt buộc.
- **Xem thêm**: [`stdlib/math`](/vi/docs/stdlib/math),
  [cookbook/shape-safe](/vi/docs/cookbook/shape-safe).

## Tiếp theo sau các bài hướng dẫn là gì? {#what-s-next-after-tutorials}

- **[Sổ tay thực hành](/vi/docs/cookbook)** — các công thức ngắn, tập
  trung cho các tác vụ phổ biến.
- **[Tham chiếu ngôn ngữ](/vi/docs/language/overview)** — mô tả quy phạm
  cho từng tính năng.
- **[Thư viện chuẩn](/vi/docs/stdlib/overview)** — danh mục API đầy đủ.
- **[Kiến trúc](/vi/docs/architecture/overview)** — cách trình biên dịch,
  VBC (mã byte Verum), các tầng runtime và các backend SMT khớp với nhau.
