---
sidebar_position: 1
title: CLI
description: "Tài liệu Verum: CLI."
locale: "vi"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/vi/docs/tooling/cli"
---

# `verum` — Giao diện dòng lệnh {#verum-command-line-interface}

Tệp thực thi `verum` hoàn toàn độc lập: tích hợp trình biên dịch, trình thông dịch, trình liên kết, trình quản lý gói, máy chủ LSP và trình định dạng mã nguồn trong cùng một tệp thực thi duy nhất. Công cụ cung cấp các lệnh con sau đây.

## Bắt đầu nhanh — từ tác vụ đến lệnh {#task-to-command}

| Mục tiêu | Lệnh |
|---|---|
| Tạo một dự án mới | `verum new my_app` (hoặc `--template cli-app` / `web-api` / `library`) |
| Chạy nhanh một tệp `.vr` đơn lẻ (trình thông dịch Tầng 0) | `verum run --interp src/main.vr` |
| Kiểm tra kiểu mà không dựng tệp nhị phân | `verum check` |
| Giải trừ kiểu tinh chỉnh & hợp đồng bằng SMT | `verum verify` (mặc định `--mode proof`) |
| Chạy kiểm thử đơn vị & thuộc tính trong `tests/` | `verum test` (hoặc `verum test --interp --filter <substr>`) |
| Dựng tệp nhị phân AOT gốc được tối ưu hóa (Tầng 1) | `verum build --release` |
| Định dạng và kiểm tra lint mã nguồn trong CI | `verum fmt --check && verum lint --deny-warnings` |
| Khởi chạy IDE trực quan Studio | `verum studio` |

### Mục tiêu CLI chạy được {#runnable-cli-target}

Lưu tệp này thành `src/main.vr` (hoặc truyền trực tiếp vào `verum run --interp`) để kiểm tra nhanh `verum check`, `verum run --interp`, `verum build` và `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Vòng đời dự án {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Biên dịch, chạy và kiểm thử {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` mặc định chạy qua trình thông dịch. Khi chạy một dự án bằng `verum run` hoặc `verum run ./my-project`, công cụ sẽ dùng thiết lập `[codegen].tier` trong tệp kê khai (manifest), với giá trị mặc định là `"aot"`. Truyền `--interp` hoặc `--aot` để chọn backend một cách tường minh; `--tier interpret` và `--tier aot` là các bộ chọn có tên tương đương. `--release` thay đổi các thiết lập biên dịch mà không ghi đè backend đã chọn. Xem [chế độ thực thi](/vi/docs/architecture/runtime-tiers#selecting-the-execution-mode) để biết thứ tự ưu tiên và cách cấu hình.

Một tệp được thông dịch tường minh sẽ chọn điểm vào (entry point) riêng của nó, kể cả khi trình biên dịch tái sử dụng mã byte đã lưu đệm. Nếu có nhiều mô-đun trong một dự án cùng khai báo `main`, hãy chỉ định rõ tệp chứa hàm cần chạy. Xem [các điểm vào](/vi/docs/getting-started/project-structure#entry-points).

### Gọi kịch bản (Script) {#script-invocation}

**Kịch bản đơn tệp** sử dụng dòng shebang `#!` hoặc khối siêu dữ liệu nội tuyến `// /// script` để cho phép dùng các câu lệnh ở cấp cao nhất mà không cần bao bọc trong `fn main()`. Lệnh trần `verum file.vr` (không có lệnh con `run`) và thực thi trực tiếp `./file.vr` yêu cầu phải có shebang `#!` ở byte 0 và mặc định dùng trình thông dịch. Để biên dịch kịch bản sang mã máy gốc (native code), hãy dùng `verum run --aot file.vr` (hoặc đặt `[profile] tier = 1` trong phần đầu tệp `// /// script`); phần tiêu đề kịch bản vẫn kích hoạt chế độ phân tích cú pháp kịch bản. Để chạy nhanh các lệnh một dòng và đường ống shell (shell pipeline), hãy dùng `verum -e '<code_or_expr>'` hoặc chuyển hướng mã nguồn qua đầu vào chuẩn tới `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # thực thi shebang cấp hệ điều hành (chmod +x trước)
$ verum hello.vr                # gọi trực tiếp không cần `run` (yêu cầu #!)
$ verum -e '21 * 2'             # biểu thức nội tuyến (tự động in ra 42)
$ echo 'print(42);' | verum -   # đọc kịch bản từ đầu vào chuẩn
```

Một tệp `.vr` không có dòng shebang phải dùng dạng tường minh `verum run` — cách gọi rút gọn sẽ hiển thị gợi ý hướng dẫn quay lại dùng `verum run`. Toàn bộ quy ước, lược đồ phần đầu tệp (frontmatter) và cơ chế truyền mã thoát được trình bày trong **[Bắt đầu → Chế độ kịch bản](/vi/docs/getting-started/script-mode)**.

#### Cờ cấp quyền {#permission-flags}

Hãy dùng dạng `verum run` tường minh để thiết lập các cờ cấp quyền cho kịch bản. Các cờ này bổ sung cho các khai báo trong phần đầu tệp (frontmatter):

```bash
verum run --allow=<scope>[=<target>] script.vr  # thêm một quyền cấp đơn lẻ
verum run --allow-all script.vr               # tập quyền phổ quát
verum run --deny-all script.vr                # tập quyền rỗng
```

`--allow` có thể lặp lại nhiều lần: `--allow=net=api.example.com:443 --allow=fs:read=./data` cài đặt cả hai quyền. `--allow-all` và `--deny-all` loại trừ lẫn nhau và ghi đè các cờ `--allow` lặp lại.

Các đối số đứng sau tên tệp trong lời gọi trần `verum script.vr ...` được truyền trực tiếp cho kịch bản. Hãy dùng `verum run` khi cần thiết lập các cờ của trình chạy.

Các cờ cấp quyền tường minh sẽ cài đặt một chính sách ngay cả khi không có phần đầu tệp. Các mảng quyền rỗng tường minh và `--deny-all` chọn chế độ thực thi với tập quyền rỗng được cưỡng chế; việc bỏ qua cả khai báo lẫn cờ sẽ giữ nguyên chế độ thực thi không giới hạn truyền thống. Chế độ quyền và các quyền được cấp đều tham gia vào danh tính bộ nhớ đệm VBC và AOT.

Quyền hệ thống tệp `fs:read` và `fs:write` được cưỡng chế riêng biệt kèm chuẩn hóa đường dẫn theo từ vựng, quyền `env` kiểm soát việc đọc, ghi và liệt kê `env.vars()`, còn quyền `net` hỗ trợ tên miền con đại diện dạng `*.domain`. Các ký hiệu FFI thô chưa được phân loại nằm ngoài bảng ranh giới thời gian chạy vẫn đi qua được cổng FFI, và các cơ chế kiểm soát thời gian chạy này không thay thế cho sự cô lập cấp hệ điều hành đối với mã không đáng tin cậy. Xem [Quyền kịch bản và giới hạn cưỡng chế](/vi/docs/getting-started/script-mode#enforcement-limits).

`verum test` và `verum bench` tạo nên bề mặt kiểm thử hướng tới lập trình viên — kiểm thử dựa trên thuộc tính (property-based testing) với cơ chế thu gọn tích hợp, kiểm thử tham số hóa, phát lại hạt giống tất định (deterministic seed replay), định dạng đầu ra cho CI (JUnit / TAP / SARIF) và đo hiệu năng theo ngân sách thời gian kiểu Criterion. Hướng dẫn đầy đủ nằm ở **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)**; tìm hiểu sâu về PBT tại **[Công cụ → Kiểm thử thuộc tính](/vi/docs/tooling/property-testing)**.

## Biên dịch thư viện chuẩn {#standard-library-compilation}

Để kiểm tra từng mô-đun riêng lẻ trong quá trình phát triển, hãy truyền tên mô-đun tệp đủ điều kiện (qualified file-module names) của chúng. Trình biên dịch phân giải các lệnh nhập dựa trên toàn bộ cây mã nguồn được chọn theo mục tiêu và kiểm tra kiểu phần thân của các mô-đun được chỉ định.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Mặc định, quá trình kiểm tra sử dụng nền tảng máy chủ (host). Dùng `--target` để chọn các khai báo và phần thân hàm được kích hoạt bởi `@cfg` cho một nền tảng khác. Ví dụ, bạn có thể kiểm tra mã nguồn Linux ngay trên macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Một mô-đun bị loại trừ bởi nền tảng mục tiêu sẽ không vượt qua kiểm tra. Các lần kiểm tra mã nguồn không xuất bản kho lưu trữ (archive) hay chạy mã đích.

Để kiểm tra mọi mô-đun và tạo kho lưu trữ cùng siêu dữ liệu của nó, hãy chạy bản biên dịch đầy đủ.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` giới hạn số lượng worker tiếp nhận mã nguồn độc lập. Dùng `1` để tiếp nhận tuần tự; bỏ qua tùy chọn này để dùng mặc định theo mức độ song song khả dụng của trình biên dịch. Số không và giá trị không phải số nguyên sẽ bị từ chối. Ngân sách worker không song song hóa mọi pha biên dịch. Mỗi worker sở hữu trạng thái suy luận riêng, trong khi các khai báo được chia sẻ qua một ảnh chụp (snapshot) dự án bất biến. Các chẩn đoán mã nguồn giữ nguyên thứ tự gốc và trỏ tới các tệp trong cây mã nguồn đã chọn. Khi một phương thức gặp lỗi, trình biên dịch vẫn tiếp tục kiểm tra các phương thức hoạt động khác trong cùng khối triển khai (`implement`). Mỗi chẩn đoán trỏ tới đúng phương thức đã gây ra lỗi.

Khi nhiều mô-đun báo cáo cùng một phạm vi mã nguồn liên quan, bản tóm tắt lỗi liệt kê tệp, dòng, mã chẩn đoán (khi có) và số lượng mô-đun bị ảnh hưởng. Ví dụ, nhiều lỗi truy cập trường có thể cùng dẫn về một khai báo tầm nhìn (visibility declaration). Mỗi lỗi riêng lẻ vẫn chỉ rõ vị trí sử dụng bị trình biên dịch từ chối.

Bất kỳ lỗi tiếp nhận mã nguồn nào đều ngăn cản việc xuất bản kho lưu trữ. Một lần chạy sản xuất thành công sẽ ghi ra kho lưu trữ, siêu dữ liệu kiểu, đồ thị ký hiệu và biên nhận xác thực của chúng. `--target`, khi được cung cấp, phải khớp với đích biên dịch của trình tạo kho lưu trữ.

`Modules with unavailable operations` đếm số lượng mô-đun nguồn riêng biệt nơi trình biên dịch phát hiện một intrinsic hoặc meta-function không khả dụng. Một thành viên kho lưu trữ có thể chứa nhiều mô-đun nguồn. Quá trình biên dịch vẫn có thể xuất bản kho lưu trữ với số đếm khác không. Việc thực thi chạm tới một thao tác đã được báo cáo sẽ kích hoạt panic.

Với `--verbose`, `verum stdlib precompile` ghi một dòng báo cáo ra đầu ra lỗi chuẩn (stderr) sau khi xuất bản. Hãy bỏ tiền tố `[stdlib-unavailable] `, bao gồm cả dấu cách cuối, và phân tích phần còn lại của dòng dưới dạng JSON. Trường `affected_modules` cho biết số đếm nêu trên. Mỗi mục trong `operations` xác định `module` nguồn, độ lệch byte bắt đầu từ 0 (`offset`) trong tệp nguồn của nó, hàm bao bọc (`function`, hoặc `<top-level>`) và thao tác (`operation`). Một mảng rỗng có nghĩa là trình biên dịch không tìm thấy vị trí nào như vậy trong bản dựng này. Hãy chạy dự án để kiểm tra các nhánh mã mà dự án sử dụng.

Khi biên dịch bộ công cụ Rust, hãy đặt `VERUM_PRECOMPILE_THREADS` về cùng một số lượng worker dương để điều khiển việc tự động biên dịch thư viện chuẩn. Thiết lập lập lịch này không làm cho một kho lưu trữ cũ trở nên hợp lệ hay vô hiệu hóa bất kỳ kiểm tra ngữ nghĩa nào.

## Truy vấn kiến trúc & đồng nhất tầng thực thi {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # mã này được phép làm gì?
verum diff-tiers FILE [--json]        # cả hai tầng có đồng nhất kết quả không?
```

**`verum arch query`** trả lời câu hỏi hướng tới máy móc theo kỷ luật ưu tiên suy luận (inference-first) của ATS-V-2: bề mặt năng lực *được suy luận* của mô-đun (được giải theo biến hàng và mang tính bắc cầu — quyền `Network` của một hàm trợ giúp sẽ lan tới bề mặt mô-đun qua đồ thị lời gọi, và các hàm được gọi thông qua `mount` được phân giải xuyên qua ranh giới mô-đun), *ghim* `@arch_module` nếu được khai báo, và phán quyết hai chiều giữa chúng — **leo thang quyền** (escalations: mã vượt quá ghim) và **quyền chết** (dead rights: được ghim nhưng không bao giờ dùng tới). Các tóm tắt theo từng hàm mang theo các biến hàng mở của chúng (các tham số mang năng lực có tên), và các lời gọi cục bộ chưa phân giải sẽ được *hiển thị rõ ràng, không bao giờ đoán mò*. `--json` xuất ra lược đồ máy móc chỉ-nối-thêm (append-only) mà các tác nhân lập trình tiêu thụ trong chu trình hỏi → vá → đối chiếu; mỗi nguyên tử mang theo nguồn gốc của nó (`computed`, hoặc nguồn trích dẫn đối với các ghim `extern` và khai báo `@max_shape` của giao thức).

**`verum diff-tiers`** chạy chương trình hai lần. Hãy dùng cùng dữ liệu đầu vào và tách riêng các thao tác ghi. Kết quả chỉ là `identical` khi cả hai đường thực thi đều được xác nhận, hai tiến trình đều kết thúc với mã `0` và từng byte của `stdout` trùng khớp. Nếu không, lệnh trả về `DIVERGENT` và mã `3`. Báo cáo `--json` ghi lý do trong `reason` và đường thực thi của mỗi lần chạy trong `route`. Nếu đầu ra khác nhau, báo cáo chỉ ra dòng đầu tiên khác biệt và độ lệch tính bằng byte.

## Tệp kê khai hình dạng nhị phân {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # tệp nhị phân này tuyên bố làm gì?
```

Mỗi tệp nhị phân AOT đều nhúng một **tệp kê khai hình dạng (shape manifest)**: một khối JSON được đánh dấu bằng chuỗi ma thuật (magic-tagged) chứa phiên bản lược đồ, bộ công cụ biên dịch đã tạo ra nó, và bề mặt năng lực của chương trình (cả được ghim và được suy luận) theo đánh giá của trình biên dịch. `verum inspect` đọc ngược lại thông tin đó **mà không cần trình biên dịch** — từ bất kỳ tệp nhị phân Verum nào, ở bất kỳ đâu — để một tạo phẩm đã triển khai có thể trả lời câu hỏi "bạn được phép làm gì?" nhiều năm sau khi được biên dịch. Tệp nhị phân không phải của Verum sẽ bị từ chối kèm chẩn đoán (mã thoát 1), không bao giờ suy đoán bừa.

## Kiểm chứng & phân tích {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` vận hành hai bộ máy phối hợp: một nhánh quét văn bản nhanh (20 quy tắc — các lỗi kiểu Rust, thiếu khai báo ngữ cảnh, đường nóng CBGR, …) và một nhánh dựa trên AST (kiểu tinh chỉnh và các quy tắc đặc thù khác của Verum có bằng chứng mang tính cấu trúc). Xem **[Tham chiếu → Quy tắc Lint](/vi/docs/reference/lint-rules)** để biết bộ quy tắc tích hợp sẵn, **[Kiến trúc → Bộ máy Lint](/vi/docs/architecture/lint-engine)** để hiểu thiết kế, và **[Sổ tay → Công thức Linter](/vi/docs/cookbook/linter-recipes)** cho các công thức pre-commit / CI / di trú mã.

Các chế độ kiểm chứng ánh xạ tới các chiến lược được tài liệu hóa trong **[Kiểm chứng → kiểm chứng tiệm tiến](/vi/docs/verification/gradual-verification)**.

### Các lệnh con kiểm toán — `verum audit` {#audit-subcommands}

`verum audit` là công cụ kiểm soát ranh giới tin cậy trên toàn dự án. Nó cung cấp **52 cổng (gate)** (51 cổng đơn lẻ được tổ chức thành chín nhóm cùng bộ tổng hợp `--bundle`), đi kèm các cờ điều chỉnh cổng (`--no-coord`, `--docker`, `--backend` và `--strict`). Mỗi cổng xuất ra cả đầu ra dễ đọc cho người và JSON có cấu trúc (dưới `target/audit-reports/*.json`); định dạng JSON được ghim theo `schema_version` phục vụ lưu trữ lâu dài. Để xem hình thức hóa ở cấp vị từ, xem [Kiểm chứng → cổng tính đúng đắn](../verification/soundness-gates.md); để xem quy trình làm việc, xem [ATS-V → giao thức kiểm toán](../architecture-types/audit-protocol.md).

#### Nhóm tính đúng đắn của nhân (13 cổng) {#kernel-soundness-band-13-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--kernel-rules` | Danh sách quy tắc suy luận của cơ sở tin cậy (một hàng cho mỗi quy tắc kèm trích dẫn) |
| `--kernel-recheck` | Kiểm tra lại mọi định lý trong dự án đối chiếu với cơ sở tin cậy |
| `--kernel-soundness` | Kiểm tra danh mục quy tắc trừu tượng và xuất ra các tệp lược đồ Lean và Coq. Báo cáo liệt kê các thao tác chưa hỗ trợ và các phán quyết mô hình còn thiếu. Việc chạy công cụ ngoài và đối ứng Rust có bằng chứng riêng biệt. |
| `--trust-extension-report` | Liệt kê trạng thái lược đồ của từng quy tắc, tham chiếu khung lý thuyết chưa kiểm chứng, thừa nhận tường minh, từ chối thực thi hoặc phán quyết mô hình còn thiếu. [Tiên đề khung lý thuyết](/vi/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Chạy Lean, Coq và Isabelle trên các bản xuất tương ứng. Lean và Coq kiểm tra các lược đồ quy tắc được hỗ trợ. Isabelle bao phủ phân mảnh cấu trúc. Kết quả `SchemaElaborated` nghĩa là công cụ đã chấp nhận lược đồ được sinh ra. `--backend` chọn bộ chứng minh và `--strict` yêu cầu mọi bộ chứng minh được chọn phải khả dụng. [Kiểm chứng bằng bộ chứng minh ngoài](/vi/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Chạy bộ chứng chỉ chuẩn mực qua cả Rust và tệp thực thi Lean rồi so sánh quyết định chấp nhận/từ chối cho từng đầu vào. [Trình kiểm tra vi sai Lean](/vi/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Đối chiếu tệp kê khai tự lưu trữ Verum `kernel_v0` với hệ thống tệp |
| `--kernel-intrinsics` | Sổ đăng ký intrinsic của nhân — mọi mục điều phối `kernel_*` |
| `--kernel-discharged-axioms` | Danh mục bằng chứng intrinsic; `structural_only`, không có giải trừ chứng minh nào, trả mã khác không cho các nghĩa vụ chưa kiểm chứng |
| `--differential-kernel` | Cổng đồng thuận N chiều trên bộ 24 chứng chỉ chuẩn mực. Chạy mọi chứng chỉ qua sổ đăng ký nhân mặc định — Khe A (hai chiều + WHNF), Khe B (Chuẩn hóa theo Đánh giá với closure + trích dẫn đánh chỉ số mức), Khe C (trình kiểm chứng siêu-đúng-đắn điều khiển bởi tệp kê khai) — và khẳng định sự đồng thuận tuyệt đối chấp nhận/từ chối. Bổ trợ cho `--differential-lean-checker`: cổng kia so sánh nhân cơ sở tin cậy với một bản triển khai lại độc lập bằng Lean xuyên ngôn ngữ; cổng này so sánh ba thuật toán khác biệt về cấu trúc trong cùng một tiến trình trên cùng bộ chứng chỉ. Xem [so sánh vi sai ba nhân](/vi/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Kiểm thử đột biến dựa trên thuộc tính trên danh sách hạt giống của bộ chứng chỉ chuẩn mực. Mỗi vòng lặp chọn một hạt giống, lấy mẫu một chuỗi đột biến (độ dài 1–3 từ một văn phạm 11 biến thể — nâng vũ trụ, hoán đổi hạng tử con, viết lại miền ràng buộc, chèn ứng dụng, thay thế biến tự do), áp dụng nó và chạy thể đột biến qua sổ đăng ký nhân mặc định (Khe A / B / C). Mọi bất đồng được tự động thu gọn về trường hợp lỗi tối giản qua thuật toán tham lam loại bỏ từng phần tử. Báo cáo kiểm toán mang theo số lần trúng theo từng đột biến + số lần trúng theo từng hạt giống + phân bố độ dài chuỗi để thiên lệch lấy mẫu có thể quan sát được khi cổng đạt. Xem [fuzz thuộc tính](/vi/docs/architecture/property-fuzz). |
| `--reflection-tower` | Dấu chân đã khai báo và các mẫu phản chiếu hữu hạn; là chẩn đoán cấu trúc, không phải chứng minh định lý |
| `--codegen-attestation` | Trạng thái giải trừ nhân trên từng pha sinh mã |

#### Nhóm ATS-V (kiểu kiến trúc) (6 cổng) {#ats-v-architectural-types-band-6-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--arch-discharges` | Danh mục 46 mẫu phản thiết kế (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Mật độ chú thích + báo cáo thiếu `Shape` |
| `--arch-corpus` | Danh mục các cog đã chú thích phân theo vòng đời |
| `--counterfactual` | Bộ kịch bản phản thực không phá hủy trên các `Shape` |
| `--adjunctions` | Phát hiện cặp liên hợp kiến trúc (4 cặp chuẩn tắc) |
| `--yoneda` | Trình kiểm tra tương đương Yoneda theo đặc tả ATS-V §20.7 |

#### Nhóm khung lý thuyết + trích dẫn (10 cổng) {#framework-citation-band-10-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--framework-axioms` | mọi điểm đánh dấu `@framework(name, "citation")`, được nhóm lại |
| `--framework-conflicts` | các cặp khung lý thuyết được biết là xung đột nhau |
| `--framework-soundness` | phân loại K-FwAx cho từng tiên đề (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | Danh mục nền tảng phân theo từng cog |
| `--accessibility` | `enact` / `EpsilonOf` thiếu `@accessibility(λ)` |
| `--soundness-iou` | Liệt kê các quy tắc chưa giải quyết theo phân loại, phân biệt giữa thừa nhận tường minh, tham chiếu chưa kiểm chứng, thao tác chưa hỗ trợ và kiểm tra gốc ngoài mô hình. |
| `--dependent-theorems <axiom>` | trình duyệt đồ thị áp dụng (apply-graph) đánh giá tác động xuôi dòng |
| `--apply-graph` | Phân giải phụ thuộc và danh mục định lý chưa kiểm chứng; việc phân giải không chứng minh cho các phép áp dụng |
| `--bridge-discharge` | Duyệt các lời gọi `apply kernel_*_strict(args)` trong thân chứng minh và phát lại các lời gọi có đối số hằng qua `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | các thừa nhận điểm đánh dấu cầu nối + các ghi nợ trích dẫn (citation IOU) của chúng |

#### Nhóm vệ sinh mã + tính nhất quán (7 cổng) {#hygiene-coherence-band-7-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--hygiene` | phân loại dạng bề mặt tự quy chiếu (báo cáo phân tích nhân tử) |
| `--hygiene-strict` | từ chối `self` trần trong các hàm tự do (cổng CI) |
| `--coord` | tọa độ MSFS `(Framework, ν, τ)` cho từng định lý (chế độ chỉ-tọa-độ, bỏ qua kiểm toán phụ thuộc) |
| `--coord-consistency` | cổng kiểm tra cận trên đúng của các tọa độ được trích dẫn cho từng định lý |
| `--coherent` | trạng thái α-cert ⟺ ε-cert cho từng định lý `@verify(coherent*)` |
| `--epsilon` | mọi điểm đánh dấu `@enact(epsilon = …)` được nhóm theo phần tử gốc ε |
| `--proof-honesty` | phân loại hình dạng phần thân chứng minh cho từng định lý |

#### Nhóm liên định dạng + xuất bản (3 cổng) {#cross-format-export-band-3-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--round-trip` | trạng thái khứ hồi 108.T cho từng định lý (`Decidable` / `SemiDecidable` / `Undecidable`) |
| `--cross-format` | ma trận độ phủ liên định dạng (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | bao đóng lớp con OWL 2 + các vi phạm chu trình / rời nhau |

#### Nhóm cơ giới hóa + độ phủ (6 cổng) {#mechanisation-coverage-band-6-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--htt-roadmap` | trạng thái độ phủ cơ giới hóa Lurie HTT |
| `--ar-roadmap` | trạng thái độ phủ cơ giới hóa Adámek-Rosický |
| `--manifest-coverage` | Kiểm toán mọi trường kê khai trong `verum.toml` và báo cáo trạng thái kết nối trong trình biên dịch (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Kiểm toán độ phủ Bảo mật Đa tầng (Multi-Level Security) trên các tệp nguồn `.vr` (ranh giới `@declassify`, các hàm và tham số được phân loại, và các thành phần tiêu thụ ngữ cảnh đích) |
| `--verify-ladder` | liệt kê bậc thang chiến lược kiểm chứng theo từng cog |
| `--ladder-monotonicity` | kiểm tra tính đơn điệu của thứ tự ν trên bậc thang kiểm chứng |

#### Nhóm công cụ (2 cổng) {#tooling-band-2-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--proof-term-library` | danh mục các ví dụ hạng tử chứng minh chuẩn mực |
| `--signatures` | kiểm toán chữ ký khứ hồi liên định dạng |

#### Các cờ điều chỉnh cổng {#gate-modifier-flags}

Các cờ này điều chỉnh một chế độ kiểm toán cụ thể thay vì hoạt động như các cổng kiểm toán độc lập:

| Cờ | Điều chỉnh | Tác dụng |
|----|------------|----------|
| `--no-coord` | `verum audit` trần | Bỏ qua lượt kiểm tra tọa độ theo từng định lý mặc định mà `verum audit` trần chạy song song với kiểm toán phụ thuộc; bị bỏ qua khi có bất kỳ cờ cổng kiểm toán cụ thể nào được đặt. |
| `--docker` | `--cross-format-roundtrip` | Chạy các công cụ chứng minh ngoài bên trong ảnh container thay vì tệp thực thi trên `PATH` của máy chủ (tương đương với `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Chọn các backend bộ chứng minh cần gọi (có thể lặp lại; mặc định `all`). |
| `--strict` | `--external-prover-replay` | Làm cổng kiểm tra thất bại khi bộ chứng minh không khả dụng cũng như khi gặp lỗi nghiêm trọng. |

#### Nhóm thư viện chuẩn biên dịch trước + sổ đăng ký (4 cổng) {#precompiled-stdlib-registry-band-4-gates}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--stdlib-layers` | phân loại tầng runtime / proof / meta trên kho lưu trữ thư viện chuẩn nhúng |
| `--proof-archive` | giải mã bảng `theorems` của kho lưu trữ nhúng và kiểm tra lại từng biên nhận giải trừ |
| `--cross-format-roundtrip` | xuất Coq / Lean 4 cho từng định lý và kiểm tra khứ hồi bằng công cụ ngoài |
| `--attribute-registry` | xuất mọi thuộc tính được trình biên dịch nhận diện kèm đích áp dụng và số lượng đối số (arity) |

#### Nhóm bộ điều phối chuyên biệt theo miền {#domain-specific-dispatcher-band}

Các bộ điều phối chuyên biệt định tuyến những dạng vị từ cụ thể qua hạ tầng bộ định tuyến năng lực hiện có (không mở thêm bề mặt FFI mới) và tạo ra các kết quả có cấu trúc được ánh xạ vào phán quyết kiểm chứng. Các bộ điều phối này tự động chạy thay vì nằm sau một cờ CLI riêng của `verum audit` (không có tùy chọn `--count-o-dispatch` trên `verum audit`):

| Bộ điều phối | Định tuyến |
|--------------|-----------|
| `verum_smt::count_o_dispatch` | Các vị từ `count_o_unbounded` của OWL 2 bên trong các ngữ cảnh có giới hạn tinh chỉnh → Tìm mô hình hữu hạn SMT (xem [Kiểm chứng → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Bộ tổng hợp (1 cổng) {#aggregator-1-gate}

| Cờ | Nội dung kiểm chứng |
|----|---------------------|
| `--bundle` | Tổng hợp các cuộc kiểm toán đã cấu hình; bản tóm tắt không phải là chứng chỉ cho mọi định lý trong kho ngữ liệu |

`--format plain` (mặc định) xuất ra định dạng dễ đọc cho người. `--format json` xuất ra một lược đồ ổn định có thể phân tích bằng máy, phù hợp cho bảng điều khiển CI và lưu trữ `audit-reports/*.json`. Có thể truyền riêng từng lệnh con (ví dụ `verum audit --framework-axioms`); hãy kiểm tra báo cáo bundle để biết chính xác các cổng nào đã được bao gồm.

Các cổng chứng minh intrinsic, reflection và apply-graph báo cáo bằng chứng cấu trúc tách biệt với trạng thái chứng minh. Chúng trả về mã khác không khi vẫn còn các nghĩa vụ chưa được kiểm chứng. Cả chẩn đoán dương tính lẫn mục thư mục tài liệu tham khảo đều không cung cấp hạng tử chứng minh gốc. Xem [Kiểm toán tính trung thực của chứng minh](../verification/proof-honesty.md).

### Đo hiệu năng kiểm chứng & ngân sách — `verum verify` {#verification-profiling--budgets}

Mặc định là `--mode proof`. Dùng `thorough` hoặc `certified` để chọn chiến lược tương ứng. Đối với một tệp đơn lẻ, `compare`, `cubical` và `dependent` cũng chọn nhánh chứng minh. Chế độ `runtime` của dự án chỉ chạy kiểm tra mà không chứng minh các hợp đồng. Xem [quy trình kiểm chứng](../verification/cli-workflow.md) để biết định dạng báo cáo tệp và các mã thoát.

| Cờ | Mục đích |
|----|----------|
| `--profile` | Hiển thị thời gian dành cho phân tích, chuẩn bị chứng minh và kiểm chứng. |
| `--profile-obligation` | Bật `--profile` và liệt kê tối đa mười phép kiểm tra chậm nhất, bao gồm cả các lần thử thất bại. |
| `--budget DURATION` | Đặt ngân sách thời gian cho dự án (`120s`, `2m`, `1h` hoặc số giây). Khi chạy với `FILE`, CLI sẽ cảnh báo và bỏ qua ngân sách. Khi kiểm tra dự án bằng `--mode runtime` mà không so sánh, CLI xuất văn bản thuần và bỏ qua `--budget` và `--export`. |
| `--export PATH` | Bật `--profile` và lưu báo cáo JSON. Đối với một tệp đơn lẻ, dùng `verum verify src/main.vr --export report.json`. Báo cáo dự án ghi kết quả của từng tệp trong `files[].status`. Chiến lược chứng minh nằm trong `mode`. Nếu `mode` là `compare`, chiến lược nằm trong `comparison_strategy`. |
| `--distributed-cache URL` | Bộ nhớ đệm chứng minh dùng chung trên S3 / Redis (ví dụ `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Đối với dự án, chọn một hồ sơ cấu hình từ `[verify.profiles]` trong `verum.toml`. |
| `--diff GIT_REF` | Danh sách tệp thay đổi từ `--diff` không đảm bảo chỉ những tệp đó được kiểm chứng. Hãy truyền một đường dẫn cụ thể cho lệnh khi cần cô lập. |
| `--dump-smt DIR` | Xuất mọi truy vấn SMT-LIB vào `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Gửi trực tiếp một tệp `.smt2` thô tới bộ giải đã cấu hình; in ra `sat/unsat/unknown`. Bỏ qua đối số `FILE`. |
| `--solver-protocol` | Ghi nhật ký mọi gói gửi/nhận của bộ giải ra stderr, có tiền tố `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` hoặc `VERUM_LSP_MODE` xuất mỗi chẩn đoán JSON trên một dòng. `--export` và các mã thoát thông thường vẫn có hiệu lực. |
| `--interactive-tactic` | Mở cùng phiên dự án như `--interactive`. Bỏ qua `FILE`. |
| `--smt-proof-preference FORMAT` | Xác thực định dạng được chọn (`verum-native` theo mặc định, `canonical` hoặc `alethe`). Cờ này không ghi ra chứng chỉ. |
| `--closure-cache` | Trong chế độ dự án, `--closure-cache` yêu cầu bật bộ nhớ đệm định lý. `--closure-cache-root PATH` chọn thư mục và đồng thời kích hoạt bộ nhớ đệm. Hãy so sánh các lần chạy với cùng [đầu vào](../tooling/incremental-cache.md) và kiểm tra số lần trúng bộ nhớ đệm thực tế trước khi quy kết tăng tốc là nhờ tái sử dụng. |
| `--closure-cache-root PATH` | Chỉ định thư mục cho bộ nhớ đệm định lý của dự án và ngầm bật `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) chạy riêng bộ điều phối của dự án. Đọc trường `theorems[].verdict`. `open` và `timeout` làm lần chạy thất bại. `dispatch_pending` là lỗi đối với `thorough` và `certified`, và là thông báo tham khảo ở các chế độ khác. Chỉ `closed` mới có nghĩa là bộ điều phối đã đóng được nghĩa vụ. Mỗi định lý đang chờ chỉ được tính một lần vào `pending_strict` nếu có ít nhất một chiến lược đã khai báo là `thorough` hoặc `certified`. Trong `totals`, `dispatch_pending` bao gồm `pending_strict`. Nếu `hard_failures` dương, mã thoát là `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Định dạng đầu ra cho `--ladder`. JSON phù hợp cho CI / IDE tiêu thụ. |

Các khóa tương đương trong tệp kê khai `[verify]`: `total_budget`, `slow_threshold`, `distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`, `profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`. Các cờ CLI luôn ghi đè tệp kê khai.

## Danh mục chiến thuật {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Hiển thị danh mục chuẩn tắc gồm 15 bộ tổ hợp (combinator) + 12 định luật đại số. Được sử dụng bởi tính năng hoàn thiện mã của IDE, trình tạo tài liệu và cơ chế ghim hình dạng trong CI. Hướng dẫn đầy đủ tại **[Công cụ → Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)**.

## Phác thảo chứng minh {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Gợi ý chiến thuật bước tiếp theo được xếp hạng cho một trạng thái chứng minh đang tập trung. Cung cấp dữ liệu cho bảng di chuột (hover panel) của LSP / REPL. Hướng dẫn đầy đủ tại **[Công cụ → Phác thảo chứng minh](/vi/docs/tooling/proof-drafting)**.

## Sửa lỗi chứng minh {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Trong đó `<K>` là một trong các giá trị: `refine-depth`, `positivity`, `universe`, `fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`, `apply-mismatch`, `tactic-open`.

Bộ máy gợi ý sửa lỗi có cấu trúc cho các lỗi chứng minh định kiểu / lỗi nhân. Hướng dẫn đầy đủ tại **[Công cụ → Sửa lỗi chứng minh](/vi/docs/tooling/proof-repair)**.

## Bộ nhớ đệm tăng dần theo băm bao đóng {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Bề mặt kiểm tra / điều khiển cho bộ nhớ đệm băm bao đóng theo từng định lý (`target/.verum_cache/closure-hashes/`). Cờ `verum verify --closure-cache` là trình đọc/ghi trong môi trường sản xuất; lệnh con này dành cho việc kiểm tra đột xuất và các kịch bản CI. Hướng dẫn đầy đủ tại **[Công cụ → Bộ nhớ đệm tăng dần](/vi/docs/tooling/incremental-cache)**.

## Nhập định lý từ hệ thống ngoài {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Đọc một tệp nguồn Coq / Lean 4 / Mizar / Isabelle và xuất ra một bộ khung `.vr` của Verum với mỗi định lý được nhập tương ứng một khai báo thừa nhận `proof by axiom;`, được ghi nhận nguồn gốc qua `@framework(<system>, "<source>:<line>")`. Lưu ý rằng `verum export` hiện từ chối các đích chứng minh ngoài (`coq`, `lean`, `dedukti`, `agda`, `metamath`); xem **[Công cụ → Nhập từ hệ thống ngoài](/vi/docs/tooling/foreign-import)** để biết quy trình đầy đủ và lưu ý về bộ khung `axiom`.

## Giao thức chiến thuật LLM {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Trình đề xuất chứng minh bằng LLM kiểu LCF thất bại an toàn (fail-closed). Một LLM có thể đề xuất các chuỗi chiến thuật cho một mục tiêu đang tập trung, nhưng nhân chứng minh sẽ kiểm tra lại từng bước trước khi xác nhận — bất kỳ sự từ chối nào đều hủy bỏ đề xuất đó. Mọi lần gọi đều được ghi lại trong một nhật ký kiểm toán chỉ-nối-thêm, đánh khóa theo mã định danh mô hình + băm câu lệnh nhắc (prompt hash) + băm phần hoàn thiện để chứng minh có thể tái lập lại từ nhật ký. Hướng dẫn đầy đủ tại **[Công cụ → Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)**.

## REPL chứng minh {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Trình điều khiển theo lô (batch) không tương tác cho máy trạng thái của REPL chứng minh. Áp dụng chiến thuật, điều hướng bằng `undo` / `redo`, yêu cầu gợi ý và xuất cây chứng minh dưới dạng Graphviz DOT — tất cả từ shell, kèm phản hồi cấp nhân đầy đủ trên từng bước. Trả mã thoát khác không khi nhân từ chối bất kỳ bước nào (thân thiện với CI). Hướng dẫn đầy đủ tại **[Công cụ → REPL chứng minh](/vi/docs/tooling/proof-repl)**.

## Sổ đăng ký phân phối cog {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Các lệnh này duy trì một danh mục cục bộ gồm các tệp kê khai kiểm chứng JSON. `publish` và `verify` tính lại băm chuỗi từ các chuỗi băm đã lưu của phong bì. Chúng không băm tệp nguồn hay đầu ra biên dịch, không xác thực chứng thực (attestation) hoặc xác lập khả năng tái lập.

Tại một tên và phiên bản đã tồn tại, một băm chuỗi được ghi nhận khác đi sẽ bị từ chối. Cùng băm chuỗi đó được chấp nhận như một thao tác không làm gì (no-op), giữ nguyên tệp kê khai đã lưu ngay cả khi mô tả, thẻ hoặc các chứng thực được gửi lên có khác biệt. `consensus` so sánh các băm chuỗi đã ghi nhận giữa các thư mục gốc trên hệ thống tệp.

Xem [sổ đăng ký tệp kê khai cog cục bộ](/vi/docs/tooling/cog-registry) để biết chi tiết các lệnh này và giới hạn của chúng. Việc xuất bản kho lưu trữ mã nguồn sử dụng [quy trình gói cog](/vi/docs/tooling/cog-packages) riêng biệt.

## Phát lại chứng chỉ SMT {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Kiểm tra chứng chỉ SMT và báo cáo bộ điều hợp (adapter). Bộ điều hợp chỉ-nhân (kernel-only) kiểm tra tính toàn vẹn và cấu trúc; nó không xác lập tính hợp lệ logic hoặc loại bỏ các bộ giải ra khỏi cơ sở tính toán tin cậy. Các bộ điều hợp phát lại suy luận ngoài không được hỗ trợ. Cả hai lệnh phát lại đều xuất báo cáo và thất bại khi thiếu thẩm quyền chứng minh, kể cả các lần kiểm tra chéo không có `--require-consensus`. Xem [Kiểm tra chứng chỉ SMT](/vi/docs/tooling/cert-replay) để biết ý nghĩa kết quả và các giới hạn.

## Đo hiệu năng liên tục {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Bề mặt so sánh đối đầu với Coq / Lean4 / Isabelle / Agda trên chín chỉ số chuẩn mực (số dòng mã của nhân, tốc độ biên dịch, mức bộ nhớ đỉnh, độ phủ xuất liên định dạng, độ phủ thư viện chiến thuật, đa dạng hóa độ tin cậy, tỷ lệ chấp nhận chiến thuật LLM, v.v.). Đầu ra Markdown làm nổi bật ô dẫn đầu cho từng chỉ số. Hướng dẫn đầy đủ tại **[Công cụ → Đo hiệu năng liên tục](/vi/docs/tooling/benchmarking)**.

## Tài liệu bài báo tự động {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Duyệt qua mọi khai báo `theorem`, `lemma`, `corollary` và `axiom` trong dự án (hoặc chỉ các khai báo `public` khi truyền `--public`) và kết xuất Markdown / LaTeX / HTML trực tiếp từ kho ngữ liệu. Loại bỏ bài toán trùng lặp nguồn (`paper.tex` + kho ngữ liệu Verum): bản thân kho ngữ liệu CHÍNH LÀ bản thảo bài báo. Hướng dẫn đầy đủ tại **[Công cụ → Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)**.

## Đo hiệu năng — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Lệnh đầu tiên đo thời gian kiểm tra cog hiện tại. Lệnh thứ hai kiểm tra một tệp và lưu lại đúng báo cáo mà nó in ra. Lệnh cuối cùng giới hạn mô hình chi phí tĩnh vào hàm được chỉ định. Báo cáo cấp dự án định danh tên hàm kèm theo mô-đun của chúng để hai hàm trùng tên vẫn phân biệt được với nhau.

Hãy dùng thông số thời gian trình biên dịch để điều tra các lần kiểm tra chậm. Dùng mô hình CBGR để kiểm tra tham chiếu và chọn hạng mục cần đo hiệu năng. Quá trình thực thi thời gian chạy và kiểm chứng chứng minh có các phép đo riêng.

## Tài liệu & chẩn đoán {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # ví dụ: verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # các backend kiểm chứng
verum smt-stats [--json] [--reset]     # dữ liệu đo từ xa định tuyến phiên gần nhất
```

`verum explain` nhận mã lỗi chính xác như khi chẩn đoán in ra — chẳng hạn `E400` trong `error<E400>: type mismatch`. Chữ `E` đứng đầu là tùy chọn, nên `verum explain 400` cũng hoạt động. Các mã được phân nhóm theo loại sự cố:

| Nhóm mã | Ý nghĩa | Ví dụ |
|---------|---------|-------|
| `E0xx` | phân tích cú pháp | `E001` token ngoài dự kiến |
| `E1xx` | phân giải tên | `E100` biến chưa định nghĩa, `E102` sai số lượng đối số (arity) |
| `E2xx` | mô-đun | `E201` nhập vòng tròn |
| `E3xx` | bộ nhớ và vòng đời | `E305` giá trị chưa khởi tạo, `E310` sử dụng sau khi di chuyển |
| `E4xx` | kiểu dữ liệu | `E400` không khớp kiểu, `E404` thành viên không xác định, kiểu chưa phân giải hoặc thiếu triển khai giao thức |
| `E5xx` | kiểm chứng | `E502` vị từ tinh chỉnh sai |
| `E6xx` | ngữ cảnh | `E600` ngữ cảnh chưa được cung cấp |
| `E8xx` | FFI | `E800` quy ước lời gọi ngoại lai |
| `E9xx` | nội bộ | `E900` lỗi nội bộ trình biên dịch |

Chạy `verum explain E404` để xem cách sửa tên trường bản ghi và cách gán kiểu phần tử cho một danh sách rỗng. Đối với trường bản ghi bị viết sai chính tả, chẩn đoán sẽ trỏ tới nhãn đó. Trình biên dịch xem xét các trường khả kiến trên kiểu được chọn và bỏ qua gợi ý sửa khi có nhiều tên gần giống nhau ngang nhau.

Khi bạn chạy một bản nháp từ đầu vào chuẩn với `--stdin-filepath`, chẩn đoán sẽ hiển thị văn bản mà trình biên dịch đã kiểm tra. Tệp trên đĩa vẫn giữ nguyên không đổi. Nếu một vị trí có thể tham chiếu tới nhiều bản sửa đổi khác nhau trong cùng phiên làm việc, trình biên dịch chỉ in vị trí mà không kèm đoạn trích nguồn.

Một lần kiểm tra dự án thất bại chỉ in một bản tóm tắt. Hai lỗi ở các dòng khác nhau vẫn có vị trí riêng biệt, ngay cả khi thông báo của chúng giống hệt nhau.

Một thông báo như `source dependencies changed while loading` chỉ ra một khai báo mà lần kiểm tra kiểu trước đó phụ thuộc vào một sổ đăng ký mô-đun khác. Hãy tìm kiếm tra cứu, bí danh mô-đun hoặc danh mục đã thay đổi trong thông báo. Một khai báo xung đột có nghĩa là hai định nghĩa đã được trình bày dưới cùng một tên đủ điều kiện. Các khai báo khả gọi xung đột nhau sẽ báo cáo cả hai vị trí mã nguồn vật lý `file:line:column` ở cả `--interp` (Tầng 0) lẫn `--aot` (Tầng 1) trên cả đầu ra dễ đọc cho người (`pretty`) và đầu ra có cấu trúc (`--format json`), trích dẫn tên khả gọi bị xung đột một lần mà không làm lộ mã định danh hàm nội bộ. Trình biên dịch từ chối tái sử dụng cả hai kết quả không nhất quán đó. Nếu điều này xảy ra trong một dự án sạch, hãy kèm theo các lệnh nhập, nền tảng mục tiêu, phiên bản CLI và chính xác thông báo chẩn đoán trong báo cáo lỗi.

Hãy giữ nguyên các số không đứng đầu. `verum explain E0801` giải thích lỗi xảy ra khi chuyên biệt hóa mã tổng quát cho bản dựng mã máy gốc. Hãy kiểm tra thông báo đầu tiên để biết kiểu cụ thể và bất kỳ giao thức bắt buộc nào. Nếu nó báo cáo một phạm vi mã byte không hợp lệ, hãy biên dịch lại thư viện bị ảnh hưởng bằng trình biên dịch hiện tại. `E801` đề cập tới sự không khớp ABI, và `E613` xác định một yêu cầu ngữ cảnh chưa được khai báo.

Nếu quá trình biên dịch mã máy gốc thất bại khi kiểm tra một kiểu thời gian chạy hoặc hủy (drop) một giá trị, thông báo có thể xác định một hàm, một lệnh VBC và một thanh ghi. Chỉ số lệnh bắt đầu từ 0 bên trong hàm đó. Ví dụ, `IsType` kiểm tra danh tính của một giá trị tại thời gian chạy. Thiếu danh tính nghĩa là trình biên dịch không thể xác định cách thực hiện phép kiểm tra đó trên nền tảng mục tiêu. Hãy gửi kèm toàn bộ thông báo và mục tiêu trong báo cáo của bạn. Sử dụng vị trí mã nguồn để điều hướng khi có sẵn.

Đối với một callback định kiểu, `CallClosureTyped` xác định điểm gọi và thanh ghi đang giữ callback. Nếu trình biên dịch đã chọn một hàm cụ thể cho lời gọi đó, thông báo cũng có thể nêu tên hàm đó là bên tạo (producer). Chữ ký chưa phân giải nghĩa là trình biên dịch không thể xác lập đầy đủ kiểu của callback cho mã máy gốc. Hãy gửi kèm khai báo callback và các kiểu được dùng tại điểm gọi khi báo cáo lỗi này.

## Báo cáo sự cố {#crash-reports}

Bộ công cụ ghi lại các lỗi panic và tín hiệu nghiêm trọng thành các báo cáo có cấu trúc dưới `~/.verum/crashes/`. Xem **[Công cụ → Chẩn đoán sự cố](/vi/docs/tooling/diagnostics)** để biết quy trình đầy đủ; các lệnh gồm:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Tương tác {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (bí danh `verum playground`) mặc định dùng `--host 127.0.0.1` và `--port 0` (cổng tạm thời). Để lưu trữ trên nút từ xa, mạng LAN/VPN hoặc sau reverse-proxy HTTPS, hãy cấu hình `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) và tùy chọn `--token` chia sẻ trước (`VERUM_STUDIO_TOKEN`, tối thiểu 24 ký tự in được không chứa khoảng trắng). Xác thực bằng bearer token luôn là bắt buộc; hãy kết thúc TLS thông qua reverse proxy HTTPS, WireGuard/Tailscale hoặc chuyển tiếp cổng SSH khi gắn kết (bind) ra ngoài địa chỉ loopback. Xem **[Verum Studio — Lưu trữ cục bộ và nút từ xa](./studio.md#local-and-remote-node-hosting)**.

## Đóng gói {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Biên dịch trước & khả năng tái lập cog (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` biên dịch cây mã nguồn của một cog cục bộ (từ `--cog-dir` hoặc `Verum.toml` ở thư mục hiện tại) thành một kho lưu trữ `.vbca` tại `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` trừ khi được ghi đè bằng `--out`.

`verum cog reproduce` xác minh rằng một kho lưu trữ `.vbca` tham chiếu giống hệt từng byte với kết quả biên dịch trước cục bộ từ mã nguồn của nó. Lệnh hoạt động ở ba chế độ: cây mã nguồn cục bộ (`--source-dir` + `--reference-vbca`), tệp nén tarball mã nguồn cục bộ (`--source-tar` + `--reference-vbca`), hoặc đặc tả registry từ xa (`<name>@<version> [--registry URL]`). Truyền `--keep-workdir` để giữ lại thư mục dựng tạm thời sau khi so sánh hoàn tất.

## Không gian làm việc {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Hệ thống kiểu kiến trúc (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Các lệnh này cung cấp bề mặt có cấu trúc đọc được bằng máy cho các tác nhân lập trình song song với đầu ra CLI thân thiện cho người dùng (thiết kế hai đối tượng):

| Lệnh con | Nội dung hiển thị |
|---|---|
| `query`   | "Mã nguồn tại đường dẫn này được phép làm gì?" — bề mặt năng lực được suy luận (được giải theo biến hàng, mang tính bắc cầu), ghim `@arch_module`, và phán quyết giữa chúng. `--json` là hợp đồng máy móc chỉ-nối-thêm. |
| `explain` | Thông tin kiểu kiến trúc có cấu trúc cho một cog: `Shape` + các vi phạm phản mẫu + gợi ý. |
| `catalog` | Danh mục phản mẫu với các mã ổn định `ATS-V-AP-NNN`. 46 mục (`ATS-V-AP-001`..`ATS-V-AP-046`). Tương đương với `verum audit --arch-discharges` được lọc về bảng danh mục. |
| `check`   | Các bất biến ATS-V trên một tệp `.vr`: phân tích cú pháp tệp, duyệt mọi khai báo mô-đun, đọc `@arch_module(...)`, chạy danh mục và báo cáo các vi phạm. Một mô-đun không có chú thích sẽ vượt qua một cách hiển nhiên (vacuously). |

Để xem danh mục quy tắc suy luận của nhân, hãy dùng `verum audit --kernel-rules`. Để xem bản thân danh mục đó, xem **[Kiến trúc-như-Kiểu → tổng quan phản mẫu](/vi/docs/architecture-types/anti-patterns)**.

## Phần tử gốc Cubical / HoTT (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Danh mục các phần tử gốc cubical / HoTT định kiểu (Path / Refl / J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence + 7 phần tử khác), sổ đăng ký quy tắc tính toán và trình xác thực công thức mặt (face-formula validator). Đây là nền tảng kiến trúc cho lý thuyết kiểu cubical trung lập nền tảng trong Verum. Xem **[Công cụ → Cubical](/vi/docs/tooling/cubical)**.

## Nhập cơ sở tri thức (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Phép nghịch đảo của `verum export`. Đọc định dạng cơ sở tri thức ngoài và xuất ra tệp `.vr` với các thuộc tính định kiểu tương ứng. Hỗ trợ Cú pháp Kiểu Hàm OWL 2 (OWL 2 Functional-Style Syntax); hoạt động khứ hồi cùng `verum export --to owl2-fs`.

Để nhập định lý từ Coq / Lean4 / Mizar / Isabelle, hãy xem `verum foreign-import` ở trên.

## Trích xuất chương trình (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Duyệt dự án tìm các khai báo được đánh dấu bằng `@extract` / `@extract_witness` / `@extract_contract`, điều phối từng khai báo tới đường ống trích xuất chương trình tại `ExtractTarget` của thuộc tính đó, và xuất các tệp theo từng mục tiêu tại `<output>/<decl>.{vr,ml,lean,v}`. Thư mục đầu ra mặc định là `extracted/`. Xem **[Kiểm chứng → trích xuất chương trình](/vi/docs/verification/program-extraction)**.

## Kiểm chứng hạng tử chứng minh {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` kiểm tra lại một chứng chỉ JSON `.vproof` (`{ term, claimed_type, metadata }`) thông qua trình kiểm tra gốc khả chuyển (`proof_checker`). Thoát với mã 0 khi và chỉ khi hạng tử có đúng kiểu được tuyên bố. Trình kiểm tra triển khai 17 quy tắc định kiểu và chuyển đổi (`T-Var`..`T-Conv`, cộng thêm `T-Data`, `T-Construct`, `T-Induct` và `T-Let`, bao phủ Π, Σ, Id, các kiểu quy nạp bậc nhất và định nghĩa cục bộ trong suốt kèm đa hình vũ trụ). Truyền `--meta-mode` (tương đương với `--meta-lift 1`) hoặc `--meta-lift N` để kiểm tra lại chứng chỉ với mọi `Universe(n)` được dịch thành `Universe(n + N)`.

`elaborate-proof` duyệt qua mọi `theorem`, `lemma` và `corollary` trong `<FILE>` và xuất một tệp `<theorem-name>.vproof` cho mỗi khai báo đã chi tiết hóa vào `<output-dir>` (mặc định: `<source-dir>/elaborated/`). Đầu ra này có thể được tiêu thụ bởi `check-proof`. Nếu không có `--allow-empty`, một lượt chạy bỏ qua tất cả và không tạo ra chứng chỉ nào sẽ thoát với mã khác không.

## Bộ nhớ đệm chế độ kịch bản (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # hiển thị thư mục gốc bộ nhớ đệm
verum cache list                 # các mục theo mã băm
verum cache show <ENTRY>         # chi tiết mục
verum cache gc [--max-size BYTES]  # loại bỏ LRU cho đến khi dưới mức dung lượng
verum cache clear                # xóa sạch mọi thứ
```

Bộ nhớ đệm VBC của chế độ kịch bản nằm tại `~/.verum/script-cache/`. Khóa của nó bao gồm các byte mã nguồn, mã băm nội dung của tệp thực thi, danh tính thư viện chuẩn, phiên bản trình biên dịch và các cờ thực thi. Tra cứu bộ nhớ đệm cũng xác thực các phụ thuộc nguồn đã ghi nhận. Việc thay đổi các byte của trình biên dịch sẽ vô hiệu hóa các mục ngay cả khi phiên bản, kích thước tệp và dấu thời gian giữ nguyên; việc sao chép một tệp thực thi giống hệt nhau sẽ bảo toàn danh tính của nó. Tệp thực thi phải không bị thay đổi trong khi đang chạy. Nếu không đọc được danh tính nội dung của nó, quá trình thực thi kịch bản sẽ báo lỗi thay vì tái sử dụng khóa chỉ dựa trên phiên bản.

`gc` loại bỏ các mục ít được truy cập gần đây nhất cho đến khi nằm dưới ngân sách dung lượng; `clear` xóa bỏ toàn bộ.

## Kiểm tra sức khỏe & chẩn đoán (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Khảo sát kiểm tra sức khỏe của bản cài đặt Verum. Xác minh thư mục chính (home directory) có thể ghi, khảo sát bộ nhớ đệm kịch bản và kho lưu trữ nội dung, phân tích bất kỳ tệp `verum.lock` nào trong thư mục làm việc hiện tại (cwd) và thăm dò bề mặt văn phạm cấp quyền. `--json` xuất định dạng NDJSON phục vụ tự động hóa; `--strict` thoát với mã khác không khi có cảnh báo cũng như khi có lỗi.

Đối với báo cáo sự cố panic / tín hiệu nghiêm trọng, hãy xem nhóm lệnh [`verum diagnose`](#crash-reports) ở trên.

## Kiểm tra kho lưu trữ VBC (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Đối với một mô-đun `.vbc` đơn lẻ, lệnh mặc định đọc phần đầu cố định và báo cáo chuỗi ma thuật (magic), phiên bản, độ lệch các phân đoạn, các mã băm và khả năng tương thích với bộ công cụ này. Dùng `--raw` để xuất một dòng các trường `key=value`. Kiểm tra phần đầu không xác thực phần thân hàm.

Đối với kho lưu trữ `.vbca`, hãy chọn một truy vấn. Mỗi truy vấn đọc các mô-đun theo thứ tự trong kho lưu trữ và hỗ trợ cả thành viên nén và không nén.

- `--dump-fn` in ra các byte và các lệnh đã giải mã của mọi hàm có tên chứa chuỗi con được chỉ định. Một khai báo không có mã byte được đánh dấu là `EMPTY BODY`.
- `--string` tra cứu một ID chuỗi dạng số trong từng mô-đun. Các ID chỉ có phạm vi cục bộ trong một mô-đun. Khi đọc ID phương thức từ bản dịch ngược (disassembly), hãy sử dụng hàng tương ứng với mô-đun chứa hàm đó.
- `--find-strings` tìm kiếm chuỗi con phân biệt chữ hoa/thường trong mọi bảng chuỗi, bao gồm cả hằng chuỗi và thông báo chẩn đoán. Báo cáo JSON chứa `is_stdlib`, `module_count`, `modules_scanned`, `string_count`, `match_count` và mảng `matches`. Mỗi kết quả khớp có `module`, `id` và `text`. Một lượt tìm kiếm thành công không có kết quả khớp sẽ trả về mảng rỗng trong `matches`. Trường `archive_blake3` xác định chính xác từng byte của toàn bộ kho lưu trữ, bao gồm cả phần nén. Hãy đối chiếu nó với trường `archive=` trong biên nhận biên dịch của trình biên dịch.

Các truy vấn chuỗi xác thực toàn bộ mã byte. `--dump-fn` kiểm tra mã băm của thành viên và chỉ giải mã các phần thân hàm khớp. Một phép kiểm tra thất bại làm lệnh thoát với lỗi. Hãy kiểm tra trạng thái thoát trước khi sử dụng bất kỳ hàng nào đã in ra. Báo cáo JSON chỉ được ghi sau khi quá trình quét hoàn tất.

## Git hooks (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Quản lý git hooks cho dự án hiện tại. Lệnh con `install` gắn `verum lint --since HEAD --severity error` + `verum fmt --check` vào `.git/hooks/pre-commit`. Mỗi hook được tạo đều mang một dấu đầu trang (header marker) để `uninstall` chỉ chạm vào các tệp do chúng tôi tạo, và `status` báo cáo liệu một hook đã được cài đặt hay chưa và có phải của chúng tôi không.

## Tự động hoàn thiện Shell (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Xuất ra một kịch bản tự động hoàn thiện shell cho shell được đặt tên. Đặt tệp vào đường dẫn hoàn thiện của shell (ví dụ `~/.zsh/completions/_verum`) để bật tính năng hoàn thiện bằng phím Tab cho mọi lệnh con và cờ của `verum`.

## Dịch vụ {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` phục vụ Giao thức Tác nhân (Agent Protocol) hướng máy móc qua stdio sử dụng JSON-RPC với khung đóng gói `Content-Length` (`stdout` chỉ phát ra các khung giao thức).

## Cấu hình {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # kiểm tra lỗi chính tả verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # bí danh

verum clean [--all]
verum version [--verbose]
```

`config show` phân giải `verum.toml` + các ghi đè từ CLI và in ra cấu hình hiệu lực — nguồn chân lý duy nhất cho câu hỏi "những gì thực sự được biên dịch". Xem **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** để biết lược đồ tệp kê khai.

`typed-ir` xuất ra một AST định kiểu có phiên bản cho một tệp nguồn. `owl2-fs` xuất ra bản thể học (ontology) của dự án; tệp phụ trợ nguồn gốc tùy chọn của nó ghi nhận thông tin ghi công thay vì chứng nhận định lý.

Các định dạng chứng minh ngoài `lean`, `coq`, `dedukti`, `agda` và `metamath` được nhận diện nhưng bị từ chối trước khi tạo hoặc thay thế tệp: các trình xuất của chúng không bảo toàn chính xác phát biểu nguồn và chứng minh. `export-proofs` có cùng các giới hạn này. Xem **[Kiểm chứng → xuất chứng minh](/vi/docs/verification/proof-export)** để biết lộ trình chứng nhận gốc riêng biệt.

## Cờ biên dịch toàn cục và dùng chung {#global-and-shared-compilation-flags}

```
--verbose / -v          # đầu ra chi tiết (toàn cục)
--quiet / -q            # ẩn đầu ra không thiết yếu (toàn cục)
--color auto|always|never
--tier interpret|aot|check  # ghi đè tầng thực thi
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # ghi đè tệp kê khai / tính năng ngôn ngữ
-D <lint>               # từ chối lint (`verum build`)
-W <lint>               # cảnh báo lint (`verum build`)
-A <lint>               # cho phép lint (`verum build`)
-F <lint>               # nghiêm cấm lint (`verum build`)
```

`--tier`, `--cbgr` và `-Z` được chấp nhận bởi các lệnh con biên dịch và cấu hình (`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`, `repl`, `lsp`, `dap`, `config show`, `config validate`). `-D`, `-W`, `-A` và `-F` điều khiển mức độ lint trên `verum build`.

## Biến môi trường {#environment-variables}

```
VERUM_HOME=~/.verum               # thư mục gốc bộ công cụ
VERUM_LOG=debug                   # mức độ ghi nhật ký
VERUM_REGISTRY_TOKEN=...          # bearer token để xuất bản gói
```

Thống kê định tuyến SMT được bật thông qua `verum build --smt-stats` hoặc
`[verify].enable_telemetry` / `[verify].persist_stats` trong `verum.toml`
(lưu trữ bền vững vào `.verum/state/smt-stats.json`), thay vì qua một biến
môi trường.

`verum package publish` đọc `VERUM_REGISTRY_TOKEN` trước tệp thông tin xác thực của nó. Xem [Các gói cog](/vi/docs/tooling/cog-packages#publishing) để biết yêu cầu xác thực và xuất bản.

## Tệp cấu hình {#configuration-files}

- **`verum.toml`** — tệp kê khai dự án (xem [verum.toml](/vi/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — bộ nhớ đệm lõi stdlib biên dịch trước.
- **`target/.verum-check-cache/v1.bin`** — bộ nhớ đệm kiểm tra kiểu tăng dần.
- **`target/aot-object-cache/`** — bộ nhớ đệm tệp đối tượng AOT.
- **`target/.verum_cache/closure-hashes/`** — bộ nhớ đệm kiểm chứng theo băm bao đóng.
- **`.verum/verify-cache`** — bộ nhớ đệm kiểm chứng SMT bền vững.

## Xem thêm {#see-also}

- **[Hệ thống biên dịch](/vi/docs/tooling/build-system)** — cách các lời gọi đưa dữ liệu vào đường ống.
- **[Các gói cog](/vi/docs/tooling/cog-packages)** — các luồng lệnh `verum package`.
- **[Tham chiếu → Các lệnh CLI](/vi/docs/reference/cli-commands)** — tài liệu tham chiếu đầy đủ cho từng lệnh kèm tất cả các cờ.
