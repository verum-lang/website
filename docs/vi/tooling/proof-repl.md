---
sidebar_position: 18
title: REPL chứng minh
description: "Tài liệu Verum: REPL chứng minh."
locale: "vi"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/vi/docs/tooling/proof-repl"
---

# `verum proof-repl` — REPL chứng minh trực tiếp với phản hồi từng bước {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` là trình điều khiển theo lô phi tương tác (non-interactive batch driver) cho máy trạng thái proof-REPL. Áp dụng chiến thuật, điều hướng với undo / redo, yêu cầu gợi ý và xuất cây chứng minh kết quả dưới dạng Graphviz DOT — tất cả từ shell, với phản hồi đạt chuẩn nhân chứng minh ở mỗi bước.

Công cụ được thiết kế cho ba nhóm đối tượng:

- **Các nhà toán học** xây dựng chứng minh từng bước trong một tệp kịch bản và phát lại một cách tất định.
- **Các tích hợp IDE / TUI** (bên tiêu thụ sản xuất tự nhiên) nhúng cùng máy trạng thái đó và hiển thị dưới dạng một khung cửa sổ.
- **Các kịch bản CI** ghim bản ghi phiên chứng minh làm bài kiểm thử hồi quy.

## Bắt đầu nhanh {#quick-start}

Một bổ đề số học nhỏ và phép kiểm tra thực thi được sẵn sàng để chạy từng bước trong `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Mô hình tư duy {#mental-model}

Một phiên REPL có ba thành phần:

1. Một **định lý** (tên + mệnh đề đang tập trung) và một **phạm vi bổ đề** mà trình kiểm tra nhân chứng minh sử dụng để xác thực các bước `apply NAME`.
2. Một **ngăn xếp lịch sử** gồm các chiến thuật đã được chấp nhận — mỗi `apply` thành công sẽ đẩy vào ngăn xếp. `undo` lấy phần tử đỉnh đưa sang ngăn xếp làm lại (redo stack); một `apply` mới sau `undo` sẽ xóa ngăn xếp làm lại.
3. Một **cây chứng minh** — đồ thị có hướng không chu trình (DAG) của các bước đã được chấp nhận, phù hợp để trực quan hóa dưới dạng Graphviz DOT.

Mỗi lệnh tạo ra một phản hồi định kiểu mang ảnh chụp (snapshot) của trạng thái mới cùng phán quyết bước (Accepted / Rejected kèm nguyên nhân / NoOp / Hints / Tree). Các bước bị từ chối **không làm biến đổi trạng thái** — giao ước đóng-khi-thất-bại (fail-closed) theo phong cách LCF được giữ vững xuyên suốt.

Phiên CLI theo lô (`DefaultReplSession`) xác thực từng bước chiến thuật thông qua `PatternKernelChecker` (kiểm tra các hình dạng chiến thuật chuẩn và phân giải `apply NAME` dựa trên phạm vi `--lemma` được cung cấp). Việc giải tỏa chứng minh ngữ nghĩa đầy đủ được thực hiện bởi `verum verify` và `verum elaborate-proof`.

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Chạy tuần tự một chuỗi lệnh REPL ở chế độ phi tương tác. Các lệnh đến từ một tệp (`--commands`) và/hoặc các cờ `--cmd` lặp lại; hai luồng được nối theo thứ tự CLI (tệp trước, rồi đến dòng lệnh nội tuyến).

#### Cú pháp kịch bản lệnh {#command-script-syntax}

Mỗi dòng một lệnh. Các dòng trống và chú thích `#` được bỏ qua.

| Dòng | Lệnh |
|---|---|
| `apply <tactic>` (hoặc `<tactic>` trần) | Áp dụng một chiến thuật. |
| `undo` | Hoàn tác bước được chấp nhận gần nhất. |
| `redo` | Áp dụng lại bước vừa hoàn tác gần nhất. |
| `status` | In ảnh chụp mục tiêu đang mở. |
| `show-goals` | Giống `status` (bí danh). |
| `show-context` | Giống `status` (các giả thiết + bổ đề trong phạm vi). |
| `visualise` (hoặc `visualize`) | Kết xuất cây chứng minh hiện tại dưới dạng DOT. |
| `hint` | Tối đa 5 gợi ý bước tiếp theo được xếp hạng. |
| `hint <N>` | Tối đa `N` gợi ý. |
| `# anything` | Chú thích, được bỏ qua. |

Các dòng trần không khớp từ khóa được xử lý như `apply <line>` để thuận tiện — `intro` và `apply intro` là tương đương.

#### Đầu ra thuần (`plain`) {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Đầu ra JSON {#json-output}

Payload có cấu trúc phù hợp để IDE / CI tiêu thụ:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Mã thoát {#exit-code}

`batch` thoát với mã khác 0 khi có **bất kỳ sự từ chối nào từ nhân chứng minh** — đây là giao ước thân thiện với CI: một hồi quy làm hỏng bản ghi từng được chấp nhận trước đó sẽ làm bản build thất bại.

### `tree` {#tree}

Áp dụng một chuỗi các cờ `--apply <STEP>` và phát ra cây chứng minh kết quả dưới dạng Graphviz DOT. Về tinh thần tương đương với `batch` trong đó mọi lệnh đều là `apply` rồi kết thúc bằng `visualise`, nhưng chỉ phát ra DOT — không có bản ghi phiên, không có tóm tắt. Đưa qua đường ống tới Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Thoát khác 0 khi có bất kỳ sự từ chối nào từ nhân chứng minh.

## Giao ước kiểm tra hợp lệ — `verum proof-repl batch` {#validation-contract}

| Quy tắc | Lỗi |
|---|---|
| `--theorem` rỗng | `--theorem must be non-empty` |
| `--goal` rỗng | `--goal must be non-empty` |
| `--format` không phải `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` sai định dạng (không có `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` có tên hoặc chữ ký rỗng | `--lemma name + signature must be non-empty` |
| `apply` trần không có chiến thuật | `line <N>: apply: tactic must be non-empty` |
| Lỗi cú pháp kịch bản lệnh | `line <N>: <error>` |
| Bất kỳ từ chối nào trong `batch` | thoát khác 0, ``REPL rejected `<tactic>`: <reason>`` |
| Bất kỳ từ chối nào trong `tree` | thoát khác 0, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Phạm vi bổ đề {#lemma-scope}

Cờ `--lemma name:::signature[:::lineage]` phản ánh giao diện **[soạn thảo chứng minh](/vi/docs/tooling/proof-drafting)**: mỗi bổ đề trong phạm vi được trình kiểm tra nhân chứng minh nhận diện là một đích `apply NAME` hợp lệ. Nguồn gốc mặc định là `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Định dạng DOT của cây chứng minh {#the-proof-tree-dot-format}

Mỗi bước được chấp nhận trở thành một nút; các cạnh nối tiếp các bước kế nhiệm:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Đưa qua đường ống tới `dot -Tsvg` / `dot -Tpng` để trực quan hóa; đồ thị được kết xuất có thể được nhúng vào đầu ra tạo bài báo tự động (xem **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)**).

## Sử dụng trong CI {#ci-usage}

Ghim một bản ghi chứng minh để bất kỳ thay đổi nào trong tương lai đối với kho chứng minh đều lộ diện ngay lập tức:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Mọi hồi quy ở cấp độ nhân chứng minh hoặc việc đổi tên đích `apply` đều tạo ra mã thoát khác 0, làm bản build thất bại. Tệp `.repl` là một kịch bản chứng minh dễ đọc với con người — dễ so sánh diff, dễ rà soát.

## Tóm tắt mô hình tư duy {#mental-model-summary}

- Một phiên REPL duyệt ngăn xếp mục tiêu đang mở từ định lý ban đầu cho đến khi ngăn xếp rỗng, mỗi lần một lệnh `apply`.
- Mỗi lệnh tạo ra một phản hồi định kiểu (`Accepted` / `Rejected` / `Undone` / `Redone` / `NoOp` / `Hints` / `Tree` / `Status` / `Error`).
- Ngăn xếp lịch sử (có hỗ trợ `redo`) giúp việc khám phá tương tác ít tốn kém: hoàn tác một bước sai, thử bước khác.
- Cây chứng minh ghi lại mọi bước được chấp nhận để trực quan hóa + làm tài liệu.
- `batch` là trình điều khiển phi tương tác; TUI tương tác là một bên tiêu thụ riêng biệt của cùng máy trạng thái đó.

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** — bề mặt bộ tổ hợp mà mọi chiến thuật đều phải tuân thủ.
- **[Soạn thảo chứng minh](/vi/docs/tooling/proof-drafting)** — khi bế tắc ở một mục tiêu, lệnh `hint` của REPL sử dụng cùng động cơ gợi ý đó.
- **[Sửa chữa chứng minh](/vi/docs/tooling/proof-repair)** — khi một bước thất bại, động cơ sửa chữa tạo ra các bản sửa có cấu trúc được xếp hạng.
- **[Giao thức chiến thuật LLM](/vi/docs/tooling/llm-tactic)** — vòng lặp đóng-khi-thất-bại theo phong cách LCF cho phép LLM đề xuất chiến thuật; trình kiểm tra nhân chứng minh của REPL chính là bề mặt đó.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — mọi định lý được kết xuất đều có thể nhúng cây chứng minh (DOT) vào bản nháp bài báo.
