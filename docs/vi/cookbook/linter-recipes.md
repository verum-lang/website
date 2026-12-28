---
sidebar_position: 36
title: "Các công thức sử dụng linter"
description: "Tài liệu Verum: Các công thức sử dụng linter."
locale: "vi"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/vi/docs/cookbook/linter-recipes"
---

# Các công thức sử dụng linter {#linter-recipes}

Các đoạn mã sẵn sàng sao chép-dán để đưa `verum lint` vào
quy trình làm việc hằng ngày của lập trình viên. Để xem lược đồ `[lint]`, hãy tham khảo
**[Tham chiếu → Cấu hình lint](/vi/docs/reference/lint-configuration)**;
để xem ngữ nghĩa từng quy tắc riêng lẻ, hãy tham khảo
**[Tham chiếu → Các quy tắc lint](/vi/docs/reference/lint-rules)**.

## Bắt đầu nhanh {#quick-start}

Bắt đầu từ một mô-đun Verum sạch lỗi lint sử dụng các tinh chỉnh tường minh, nhánh
rẽ vét cạn và không có biến ràng buộc thừa trước khi chạy `verum lint`:

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## Kiểm tra nhanh "cái gì đang hỏng ngay lúc này" tại máy cục bộ {#local-what-s-broken-right-now}

```bash
verum lint                        # chạy mọi quy tắc tích hợp ở mức độ nghiêm trọng mặc định
verum lint --format human         # gạch chân vùng mã, có màu, dễ đọc cho người dùng
verum lint --format json | jq .   # NDJSON để phân tích nhanh
verum lint --explain todo-in-code # tài liệu đầy đủ của một quy tắc
verum lint --explain todo-in-code --open  # mở trang tài liệu trong trình duyệt
verum lint --list-rules           # mọi quy tắc mà tệp thực thi biết
verum lint --list-groups          # verum::strict / verum::nursery / verum::pedantic / ...
verum lint --watch                # chạy lại lint khi lưu tệp (debounce 300 ms)
```

Định dạng `--format human` tương tự kiểu mà người dùng rust / clippy / ruff
đã quen thuộc — mã quy tắc trong ngoặc vuông, đường dẫn tệp với `--> `,
dòng mã nguồn được gạch chân bằng dấu mũ, cùng gợi ý sửa. Hãy đặt `NO_COLOR=1`
trong nhật ký CI.

## Áp dụng chế độ strict từng bước với baseline — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

Bật một bộ cấu hình lint nghiêm ngặt hơn trên một kho mã nguồn đã có sẵn 200
cảnh báo là vấn đề kinh điển kiểu *"ý tưởng hay, nhưng chẳng bao giờ làm nổi"*.
`--write-baseline` chụp lại trạng thái hiện tại vào một tệp JSON
được đưa vào kho mã nguồn; các lần chạy sau sẽ chỉ báo lỗi với những vấn đề
*chưa có* trong baseline.

```bash
# 1. Chụp lại N vấn đề hiện tại. Commit tệp này.
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. Từ giờ trở đi, CI chỉ thất bại khi có vấn đề MỚI. 200 cảnh báo
#    hiện có được tạm ẩn cho đến khi nhóm xử lý dần.
verum lint --severity warn --max-warnings 0
```

Khi ai đó sửa xong một cảnh báo cũ, quy tắc không còn kích hoạt nữa, nên
lần chạy `--write-baseline` tiếp theo sẽ tự động loại bỏ nó khỏi baseline (các mục
không xuất hiện trong lần chạy hiện tại được cắt tỉa tự động).

Chính sách khớp:
- Bộ ba (rule, file, message_hash) phải khớp chính xác.
- Vị trí dòng được phép dịch chuyển trong khoảng ±5 — việc dời một chú thích TODO
  xuống ba dòng không làm mất hiệu lực bỏ qua. Vượt quá ±5,
  vấn đề được coi là một lần phát sinh mới.

Các cờ CLI:

| Cờ | Tác dụng |
|------|--------|
| `--baseline FILE` | Đọc danh sách bỏ qua từ FILE (mặc định `.verum/lint-baseline.json` nếu tồn tại). |
| `--no-baseline` | Tắt việc tra cứu baseline cho lần chạy này. |
| `--write-baseline` | Chụp tập vấn đề của lần chạy hiện tại vào FILE; thoát với mã 0 ngay cả khi có vấn đề. |

Đường dẫn baseline mặc định được tự động phát hiện — nếu `.verum/lint-baseline.json`
tồn tại, nó sẽ được sử dụng mà không cần truyền cờ. Vì vậy chỉ cần chạy `verum lint` sau khi đã gieo
baseline là mọi thứ đã hoạt động đúng như ý muốn.

## Hook pre-commit {#pre-commit-hook}

Cách nhanh nhất — một lệnh, không cần sao chép-dán:

```bash
verum hooks install
```

Lệnh này tạo `.git/hooks/pre-commit` chạy
`verum lint --since HEAD --severity error` và `verum fmt --check`.
Kịch bản mang một dấu hiệu nhận biết ở phần đầu nên `verum hooks uninstall` chỉ
gỡ các hook do chúng tôi tạo — một hook viết tay sẽ không bao giờ bị
ghi đè âm thầm.

```bash
verum hooks status      # hook đã được cài chưa? có phải của chúng ta không?
verum hooks install --force   # ghi đè lên hook hiện có
verum hooks uninstall   # gỡ bỏ (chỉ khi chúng ta sở hữu nó)
```

Khi bạn cần một hook tùy chỉnh (kiểm tra bổ sung, các cổng đặc thù của dự án),
đây là công thức thủ công:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Thoát 0 nhanh nếu không có tệp .vr nào thay đổi
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. Kiểm tra lược đồ — thất bại nhanh nếu verum.toml sai
verum lint --validate-config

# 2. Chạy linter chỉ ở mức lỗi (error) — cảnh báo / thông tin không
#    chặn commit, nhưng vẫn hiện lên trong trình soạn thảo.
verum lint --severity error

# 3. Tùy chọn: ngân sách cảnh báo để dọn dẹp dần
verum lint --severity warn --max-warnings 50
```

Lưu thành `.git/hooks/pre-commit` và chạy `chmod +x` cho tệp đó.

## Ghim dự án vào chế độ "strict" {#pin-a-project-to-strict-mode}

`verum.toml`:

```toml
[lint]
extends = "strict"

# Cho phép một tập nhỏ ngoại lệ cho các mẫu đã biết.
[lint.severity]
todo-in-code = "warn"        # không làm hỏng CI vì các TODO

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` nâng mọi cảnh báo về An toàn / Kiểm chứng lên thành
lỗi. Phần ghi đè (override) chừa riêng `tests/` và `benches/` để các mẫu chỉ dùng cho kiểm thử
không làm gãy quá trình build.

## Chỉ báo cáo lỗi mới trong PR {#pr-only-issue-reporting}

`--since GIT_REF` chỉ lint các tệp thay đổi kể từ REF, nhưng lại báo cáo
*mọi* vấn đề trong các tệp đó — các lỗi có từ trước cũng hiện lên.
Đối với cổng *"giữ cho PR này sạch"*, bạn thường chỉ muốn báo cáo các vấn đề MỚI
do diff đưa vào. Đó là tác dụng của `--new-only-since`:

```yaml
# .github/workflows/lint-pr.yml
- name: Lint NEW issues only
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

Cách hoạt động:

1. Lint HEAD (nhánh PR) → tập A.
2. Tạo `git worktree add --detach <REF>` trong một thư mục tạm, lint nhánh đó → tập B.
3. Báo cáo A − B (khớp theo quy tắc, tệp, dòng, mã băm thông báo).
4. Dọn dẹp worktree.

Cách tiếp cận dùng worktree đảm bảo vùng chỉ mục / staging của người dùng
không bao giờ bị xáo trộn, và một chỉnh sửa đồng thời trên cây làm việc trực tiếp không thể
làm thay đổi kết quả giữa chừng. Tùy chọn này loại trừ lẫn nhau với `--since`.

## Cổng kiểm tra CI (GitHub Actions) {#ci-gate-github-actions}

```yaml
- name: Verify lint config
  run: verum lint --validate-config

- name: Run linter (annotations on PR)
  run: verum lint --format github-actions

- name: SARIF for code-scanning
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` phát ra các chú thích `::error file=…,line=N,col=M,title=<rule>::<msg>`
hiển thị *trực tiếp trên diff của PR* trong giao diện GitHub —
không cần thêm bước báo cáo nào khác.

## Cổng kiểm tra CI (GitLab) {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## Công thức CI toàn diện (môi trường production) {#comprehensive-ci-recipe-production}

Pipeline này kết hợp mọi cờ ổn định theo thứ tự được khuyến nghị
cho một hệ thống CI production nghiêm túc:

```yaml
- name: Validate the lint config itself
  run: verum lint --validate-config

- name: PR-only gate — fail on NEW issues only
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: Full corpus warning budget
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: SARIF upload for code-scanning
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

Lợi ích của từng bước:

- **validate-config** — thất bại nhanh khi `verum.toml` sai định dạng. Rất nhẹ.
- **--new-only-since** — chỉ đánh trượt PR vì các vấn đề MỚI để baseline
  nhiễu cũ không chặn mọi thay đổi.
- **--max-warnings + --baseline** — kiểm tra toàn bộ kho mã nguồn sau cổng PR.
  Baseline ẩn 200 lỗi cũ; ngân sách giúp cả nhóm có trách nhiệm không để phát sinh thêm.
- **Tải lên SARIF** — chạy ngay cả khi thất bại (`if: always()`) để
  GitHub Code Scanning luôn nhận được báo cáo bất kể kết quả build.

## Di chuyển một cơ sở mã nguồn cũ {#migrating-a-legacy-codebase}

Bước 1 — bắt đầu từ `minimal` để chỉ các lỗi cứng mới nổi lên:

```toml
[lint]
extends = "minimal"
```

Bước 2 — bật từng quy tắc lên một:

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import         = "warn"        # thêm khi sẵn sàng dọn import
deprecated-syntax     = "error"       # đã là error sẵn trong minimal
empty-refinement-bound = "error"      # dựa trên AST, không dương tính giả
```

Bước 3 — khi cơ sở mã nguồn đã sạch, chuyển sang `recommended`:

```toml
[lint]
extends = "recommended"
```

## Tự động sửa các lỗi đơn giản {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # áp dụng gợi ý của mọi quy tắc có thể tự sửa
verum lint --fix && git diff      # xem lại kết quả
```

Ví dụ, `--fix` có thể thay `Vec<T>` bằng `List<T>`. Đối với lời gọi
`Box::new(x)` kiểu Rust, chẩn đoán `deprecated-syntax` sẽ gợi ý
chỉnh sửa thủ công thành `Heap.new(x)`.

## Bỏ qua một vấn đề cụ thể {#suppressing-one-issue}

Dùng `@allow / @deny / @warn` ngay trong mã nguồn cho trường hợp tại điểm gọi — khi
việc bỏ qua gắn liền *với* đoạn mã mà nó giải thích, thay vì nằm ở một tệp cấu hình
xa xôi:

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

Đối số đầu tiên là một **chuỗi ký tự nguyên văn** (tên quy tắc dùng kiểu kebab-case
nên không thể phân tích như một định danh Verum). Phạm vi bỏ qua là
vùng mã nguồn của phần tử đó; mức khớp cụ thể nhất (nhỏ nhất) sẽ thắng khi chồng lấn;
các thuộc tính ngay trong mã nguồn luôn thắng `[lint.severity]` và các cờ CLI.
Xem **[Tham chiếu → Sổ đăng ký thuộc tính → Bỏ qua lint](/vi/docs/reference/attribute-registry#lint-suppression-promotion)**.

Bạn cũng có thể tắt ở cấp độ quy tắc qua cấu hình:

```toml
[lint.severity]
unused-import = "off"       # trên toàn cục
```

…hoặc theo từng tệp, khi nhiễu tập trung vào một tập đường dẫn đã biết
(các mô-đun cũ, mã keo nối được sinh tự động, kiểm thử tích hợp):

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Các mẫu glob hiểu `**`, `**/`, `/**`, `*` (một đoạn đơn),
và một chuỗi con `*` tổng quát. Khi nhiều mẫu cùng khớp với một
tệp, mẫu cụ thể nhất (dài nhất) sẽ thắng.

## Bắt các bẫy của kiểu tinh chỉnh {#catching-refinement-type-traps}

Hai quy tắc dựa trên AST phát hiện những lỗi mà không linter nào khác nhìn thấy:

```verum
type Always is Int{ true };                  // gợi ý: redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // LỖI: empty-refinement-bound
//                                              miền `101..=49` là rỗng
```

`Empty` không thể khởi tạo được — mọi điểm gọi tưởng rằng mình có một
giá trị kiểu `Empty` đều là mã chết. Bắt lỗi này ở lúc lint rẻ hơn nhiều
so với tại thời điểm chạy.

## Viết một quy tắc AST cục bộ cho dự án {#author-a-project-local-ast-rule}

Bạn muốn cấm `.unwrap()` trong mã production mà không phải viết một pass bằng Rust?
`[lint.custom.ast_match]` mô tả hình dạng AST một cách khai báo:

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

Các hình dạng khác có sẵn ngay khi cài đặt:

```toml
# Cấm mọi lời gọi `panic(...)` trực tiếp.
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# Làm nổi bật mọi mục `@deprecated` — hữu ích trước khi chốt bản phát hành.
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# Cấm mọi khối `unsafe { ... }` ở tầng ứng dụng.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Các quy tắc mẫu AST chính xác hơn hẳn quy tắc regex — chúng
duyệt mô-đun đã phân tích cú pháp thông qua `verum_ast::visitor::Visitor`, nên sẽ không
kích hoạt nhầm trên văn bản bên trong chuỗi ký tự hay chú thích. Lưu ý rằng `paths` và
`exclude` của `[[lint.custom]]` khớp theo chuỗi con đường dẫn nguyên văn (như `"src/"` hoặc
`"src/legacy/"`), khác với `[lint.per_file_overrides]` vốn sử dụng mẫu glob.
Các quy tắc tùy chỉnh tham gia vào `[lint.severity]`, phần ghi đè theo từng tệp,
và `@allow(...)` y hệt như các quy tắc tích hợp sẵn.

## Đọc đầu ra lint bằng chương trình {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # đếm số lỗi
```

Lược đồ này ổn định qua các bản phát hành — xem mục
[cấu hình lint § định dạng đầu ra](/vi/docs/reference/lint-configuration#severity-output-fix-policy).

## Xem thêm {#see-also}

- **[Tham chiếu → Cấu hình lint](/vi/docs/reference/lint-configuration)** — toàn bộ lược đồ.
- **[Tham chiếu → Các quy tắc lint](/vi/docs/reference/lint-rules)** — mọi quy tắc + ví dụ.
- **[Kiến trúc → Bộ máy lint](/vi/docs/architecture/lint-engine)** — cơ chế bên trong (quét văn bản + AST).
- **[Công cụ → CLI](/vi/docs/tooling/cli)** — tham khảo nhanh `verum lint`.
