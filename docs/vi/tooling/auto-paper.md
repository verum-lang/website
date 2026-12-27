---
sidebar_position: 15
title: Trình tạo bài báo tự động
description: "Tài liệu Verum: Trình tạo bài báo tự động."
locale: "vi"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/vi/docs/tooling/auto-paper"
---

# `verum doc-render` — Trình tạo tài liệu bài báo tự động {#verum-doc-render-auto-paper-documentation-generator}

Một kho ngữ liệu (corpus) Verum vừa đóng vai trò là chứng minh hình thức vừa là bản thảo bài báo.
**`verum doc-render` biến kho ngữ liệu `.vr` thành nguồn chân lý duy nhất**:
công cụ duyệt qua mọi khai báo `theorem`, `lemma`, `corollary`, và `axiom`
trong dự án (hoặc chỉ các khai báo `public` với `--public`), ánh xạ
từng mục thành một `DocItem` có kiểu, và xuất ra Markdown, LaTeX, hoặc HTML
trực tiếp từ các tệp `.vr` của bạn.

## Bắt đầu nhanh {#quick-start}

Một định lý tự khép kín và hàm trợ giúp thực thi được trong một tệp `.vr` mà `verum doc-render` ánh xạ trực tiếp sang LaTeX, Markdown, HTML hoặc đồ thị trích dẫn:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## Những gì bạn nhận được {#what-you-get}

- **LaTeX** — phần thân bản thảo bài báo tương thích với các mẫu arXiv / Zenodo.
  Mỗi khai báo sử dụng môi trường chuẩn tắc
  `theorem` / `lemma` / `corollary` / `axiom` kèm `\label` có thể tham chiếu chéo.
  Các tiên đề (`axiom`) không xuất `\begin{proof}`.
- **Markdown** — đầu ra web thân thiện với CommonMark kèm mục lục ở đầu trang,
  ID neo (anchor ID), danh sách bước chứng minh được đánh số, và các khối chú thích
  tùy chọn về hàm băm bao đóng (closure-hash).
- **HTML** — thẻ ngữ nghĩa `<article class="verum-item verum-{kind}">`
  cho từng khai báo, kèm ID neo và thanh điều hướng cấp cao nhất.
  Có thể đưa thẳng vào trình tạo trang tĩnh.
- **Đồ thị trích dẫn DOT / JSON** — mọi cạnh trích dẫn của khai báo
  dưới dạng đồ thị có hướng Graphviz (hoặc danh sách cạnh JSON).
- **Kiểm toán tham chiếu chéo bị hỏng** — cổng CI xác thực các trích dẫn
  trong kho ngữ liệu và thoát với mã khác 0 khi có bất kỳ tham chiếu lơ lửng nào.

## Tham chiếu lệnh con {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Bí danh định dạng:

- `md` → `markdown`
- `tex` → `latex`

`--public` giới hạn kho ngữ liệu chỉ còn các khai báo có mức hiển thị công khai (`public`)
(mặc định xuất ra mọi thứ có thể đạt tới, bao gồm cả các bổ đề nội bộ của dự án).

`--out <PATH>` ghi kho ngữ liệu đã kết xuất ra đĩa; nếu không có cờ này,
đầu ra sẽ đi tới stdout.

### `render` {#render}

Kết xuất toàn bộ kho ngữ liệu thành một tài liệu duy nhất. Ví dụ đầu ra
Markdown:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Đầu ra LaTeX cho cùng mục đó:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

Đầu ra HTML tạo ra các khối `<article>` tương ứng với thuộc tính `id`
được suy ra từ `<kind>:<name>` (Markdown chuẩn hóa các ký tự không phải chữ-số
thành `-`, LaTeX thoát dấu gạch dưới trong `\label`, còn HTML giữ nguyên
`<kind>:<name>`).

Trong phép chiếu CLI hiện tại (`crates/verum_cli/src/commands/doc_render.rs`),
chữ ký được định dạng là `<kind> <name>(...)`, các mệnh đề `requires` / `ensures`
cùng tối đa 50 dòng thân chứng minh được chiếu từ AST đã phân tích cú pháp,
các thuộc tính `@framework(...)` điền thông tin trích dẫn khung lý thuyết, và `docstring`,
`closure_hash`, cùng `source_line` mặc định là rỗng / `None` / `1` trừ khi
được cung cấp trên `DocItem` thông qua API thư viện `verum_verification::doc_render`.

### `graph` {#graph}

Đồ thị trích dẫn: `citing → cited` (mục trích dẫn → mục được trích dẫn). Các nút được tô màu theo loại mục:

- theorem → xanh dương nhạt
- lemma → xanh lục nhạt
- corollary → vàng nhạt
- axiom → xám nhạt

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

Chuyển ống (pipe) sang Graphviz để tạo SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Đầu ra JSON là một danh sách cạnh — hữu ích cho các công cụ trực quan hóa
tùy chỉnh:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

Xác thực các tham chiếu chéo trên toàn kho ngữ liệu bằng
`DocCorpus::validate_cross_refs`: bất kỳ đích trích dẫn nào không khớp với
một mục khác trong kho ngữ liệu đều được báo là bị hỏng và thoát với mã khác 0. Lưu ý rằng
khi CLI dựng một kho ngữ liệu từ các tệp `.vr`, bộ thu thập AST hai lượt của nó
lọc các trích dẫn chứng minh theo danh sách cho phép của kho ngữ liệu được chiếu; các bên gọi
tạo hoặc giải tuần tự hóa `DocCorpus` trực tiếp qua
`verum_verification::doc_render` cũng có thể xác thực các danh sách trích dẫn tùy ý.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Đầu ra JSON:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## Phong bì tái lập {#reproducibility-envelope}

Mỗi `DocItem` mang một **hàm băm bao đóng** tùy chọn (`closure_hash`) —
cùng định dạng hàm băm được dùng bởi [`verum cache-closure`](/vi/docs/tooling/incremental-cache).
Khi được điền trên các mục đã kết xuất, người đọc bài báo đã kết xuất có thể chạy:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

để kiểm tra phát biểu đối chiếu với bộ nhớ đệm bao đóng cục bộ. Phép chiếu
`verum doc-render render` của CLI hiện để trống `closure_hash`
(`None`); hãy điền `DocItem.closure_hash` qua
`verum_verification::doc_render` khi nhúng hàm băm bao đóng vào
đầu ra đã kết xuất.

## Trích xuất trích dẫn {#citation-extraction}

Việc trích xuất trích dẫn chạy qua hai lượt trên AST đã phân tích cú pháp:

1. **Xây dựng danh sách cho phép** (`build_citation_allowlist`) — thu thập
   tên trần (bare name) của mọi `theorem`, `lemma`, `corollary`, và
   `axiom` được chiếu trong kho ngữ liệu (tuân theo `--public` nếu được bật).
2. **Duyệt chứng minh trên AST** (`collect_proof_citations`) — thăm từng thân
   chứng minh qua các vị trí chiến thuật (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, các bước có cấu trúc `have`/`show`/`suffices`/
   `calc`/`cases`, và các biểu thức), chiếu các đường dẫn đầy đủ về
   phân đoạn cuối cùng của chúng, lọc theo danh sách cho phép của kho ngữ liệu, và bỏ
   các tự trích dẫn.

Vì việc trích xuất vận hành trên AST có kiểu thay vì các suy đoán theo quy ước
đặt tên định danh, các khai báo không cần tiền tố hay hậu tố đặc biệt
để xuất hiện trong đồ thị trích dẫn.

## Lọc theo mức hiển thị {#visibility-filtering}

`--public` giới hạn đầu ra chỉ còn các khai báo được đánh dấu `public`.
Các bổ đề nội bộ dự án vẫn nằm trong kho ngữ liệu (IDE của bạn vẫn thấy chúng)
nhưng không xuất hiện trong bài báo được công bố.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Bổ đề trợ giúp nội bộ, bị loại trừ khi truyền --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Quy trình CI điển hình {#typical-ci-workflow}

```bash
# Cổng trước khi gộp (pre-merge): trích dẫn bị hỏng làm bản dựng thất bại.
verum doc-render check-refs

# Khi phát hành: tạo lại các tạo tác bài báo.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Quy trình phát hành có thể được nối vào cùng tác vụ chạy
`verum verify --closure-cache` để mọi lần chạy CI đều kiểm chứng kho ngữ liệu
trước khi tạo lại các đầu ra đã kết xuất.

## Tham chiếu chéo {#cross-references}

- **[Danh mục chiến thuật](/vi/docs/tooling/tactic-catalogue)** — tài liệu tham chiếu cho
  các tổ hợp tử chiến thuật dùng bên trong thân chứng minh (trình kết xuất mặc định xuất
  các bước chứng minh dưới dạng các mục mã thuần túy).
- **[Bộ nhớ đệm tăng dần](/vi/docs/tooling/incremental-cache)** —
  hàm băm bao đóng làm nền tảng cho phong bì tái lập.
- **[Kiểm chứng → kho ngữ liệu chứng minh](/vi/docs/verification/proof-corpora)**
  — các quy ước cấp kho ngữ liệu (bố cục tệp, ghi nhận khung lý thuyết,
  tính trung thực của chứng minh).
- **[Kiểm chứng → xuất chứng minh](/vi/docs/verification/proof-export)**
  — trạng thái xuất và ranh giới tạo phẩm (`verum export` hiện bật
  `typed-ir` và `owl2-fs` và từ chối các đích chứng minh ngoại lai như
  Coq, Lean, Dedukti, Agda và Metamath trước khi ghi; hãy dùng
  [phát lại chứng minh bản địa](/vi/docs/tooling/native-proof-replay) cho
  các hạng tử chứng minh bản địa đã được kiểm tra).
