---
sidebar_position: 16
title: Nhập từ hệ thống ngoại lai
description: "Tài liệu Verum: Nhập từ hệ thống ngoại lai."
locale: "vi"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/vi/docs/tooling/foreign-import"
---

# `verum foreign-import` — Đọc các định lý Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` đọc một tệp mã nguồn Coq, Lean 4, Mizar hoặc Isabelle
và xuất ra một bộ khung khai báo `.vr` của Verum cho mỗi phát biểu được
trích xuất, đồng thời quy chiếu ngược về tệp và dòng nguồn gốc thông qua
`@framework(<tag>, "<source>:<line>")`.

Các bộ khung định lý (`theorem`), bổ đề (`lemma`) và hệ quả (`corollary`)
được xuất ra kèm thân giữ chỗ `proof by axiom;`. Sau đó bạn dịch từng phát
biểu ngoại lai (được bảo lưu dưới dạng chú thích) sang một mệnh đề Verum
và thay thế `proof by axiom;` bằng một chứng minh Verum — hoặc giữ nguyên
khai báo ở trạng thái được chấp nhận và coi hệ thống ngoại lai là ranh giới
tin cậy. Dù bằng cách nào, **chuỗi trích dẫn vẫn được bảo toàn**:
`verum audit --framework-axioms` liệt kê mọi khai báo có nguồn gốc ngoại lai
trong kho ngữ liệu (corpus).

## Bắt đầu nhanh {#quick-start}

Định nghĩa một cấu trúc tiêu đề `@repr(C)` tương thích C-ABI với các trường
không dấu có độ rộng cố định (`UInt32`) và xác thực các giá trị bố cục của nó
trực tiếp trong Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Mô hình tư duy {#mental-model}

Một kho ngữ liệu Verum và một kho ngữ liệu ngoại lai mô tả cùng các định lý từ
những góc độ nền tảng khác nhau. Việc nhập giúp một danh mục định lý ngoại lai
**truy cập được từ mã nguồn Verum**: một tệp Lean 4 `Mathlib.Algebra.Group.Basic`
trở thành một tệp `.vr` với một bộ khung khai báo Verum cho mỗi định lý Lean
được trích xuất, sẵn sàng để (a) được dịch và giải trừ bằng một chứng minh
Verum, hoặc (b) được giữ lại như một thừa nhận quy chiếu ngoại lai với Lean
làm ranh giới tin cậy tường minh.

## Lệnh con {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Thẻ hệ thống `--from` {#from-system-tag}

Tên chuẩn, bí danh được chấp nhận và thẻ `@framework` được xuất ra:

| Tên chuẩn | Bí danh | Phần mở rộng nguồn | Thẻ `@framework` được xuất ra |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Chỉ bốn hệ thống này mới đi kèm trình nhập phát biểu (`verum foreign-import`
không nhập các tệp nguồn Agda, Dedukti hay Metamath).

### `--format` {#format}

| Định dạng | Đầu ra |
|---|---|
| `skeleton` (mặc định) | Một mã nguồn `.vr` hoàn chỉnh mà bạn có thể chép vào dự án của mình. |
| `json` | Tải trọng có cấu trúc cho công cụ — mỗi định lý được nhập được liệt kê với `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Số lượng dễ đọc cho con người + danh sách tên. |

### `--out` {#out}

Nếu không có `--out`, đầu ra được ghi ra stdout. Với `--out <PATH>`, đầu ra
được ghi xuống đĩa.

## Ví dụ {#examples}

### Nhập tệp Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Chỉnh sửa các khai báo axiom được nhập"}
Trong văn phạm Verum (`axiom_decl`), một khai báo `axiom` kết thúc trực
tiếp bằng dấu `;` và **không** nhận mệnh đề `proof by` (chỉ các khai báo
`theorem`, `lemma` và `corollary` mới có phần thân chứng minh). Trình phát
bộ khung hiện tại gắn `proof by axiom;` đồng loạt vào mọi khai báo được
xuất ra — bao gồm cả các bộ khung `public axiom` — và nhắc tới `@axiom`
trong phần chú thích đầu tệp được sinh ra (Verum không có thuộc tính
`@axiom`; `axiom` là một từ khóa khai báo trần). Khi biên dịch một tệp đã
nhập có chứa các mục `public axiom`, hãy xóa mệnh đề `proof by axiom;` ở
cuối để mỗi `axiom` kết thúc bằng dấu `;`.
:::

Sau đó bạn dịch các phát biểu Coq gốc (được bảo lưu dưới dạng
chú thích) sang các mệnh đề Verum và thay thế `proof by axiom;`
trên các định lý và bổ đề bằng một thân chiến thuật Verum.

### Nhập tệp Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr hiện chứa một khai báo Verum dạng bộ khung
# cho mỗi mục Mathlib được trích xuất, được quy chiếu qua
# @framework(lean_mathlib4, "<source>:<line>").
```

### Đầu ra JSON cho công cụ {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Đầu ra tóm tắt {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Hợp đồng trích xuất theo từng hệ thống {#per-system-extraction-contract}

Các bộ nhập trích xuất **phát biểu** (loại khai báo, tên, đường dẫn phạm vi,
dòng nguồn và văn bản phát biểu ngoại lai nguyên văn); phần thân chứng minh
không được dịch mà được xuất ra dưới dạng phần giữ chỗ `proof by axiom;`
(với các mục `Definition` / `def` được ánh xạ sang các bộ khung `axiom`
mờ). Việc trích xuất ở mức phát biểu điền vào kho ngữ liệu Verum danh mục
định lý ngoại lai; việc dịch toàn bộ biểu thức chứng minh (proof-term)
hiện chưa được triển khai.

### Coq {#coq}

Nhận diện các từ khóa cấp cao nhất `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Phát biểu chạy từ dấu `:` sau tên
tới dấu `.` kết thúc (ký tự kết thúc phát biểu của Coq). Các chú thích `(* ... *)`
được lược bỏ trước khi trích xuất.

### Lean 4 {#lean-4}

Nhận diện `theorem` / `lemma` / `axiom` / `def`. Phát biểu chạy
từ dấu `:` sau tên tới `:=` (ký hiệu phân tách chứng minh). Dừng ở
cuối dòng nếu không có `:=` (các tiên đề). Các chú thích dòng `-- ...`
được lược bỏ trước khi trích xuất.

### Mizar {#mizar}

Nhận diện `theorem` / `definition`. Phát biểu chạy tới dấu `;` tiếp theo
(ký tự kết thúc phát biểu của Mizar). Các chú thích dòng `:: ...`
được lược bỏ trước khi trích xuất.

### Isabelle/HOL {#isabelle-hol}

Nhận diện `theorem` / `lemma` / `axiomatization`. Phát biểu
kéo dài cho đến từ khóa `proof` / `by` / `apply` tiếp theo (nơi
phần thân chứng minh bắt đầu). Các chú thích khối `(* ... *)` được lược bỏ trước khi
trích xuất.

## Hợp đồng xác thực — `verum foreign-import` {#validation-contract}

| Quy tắc | Lỗi |
|---|---|
| `--from` không nằm trong danh sách chuẩn / bí danh | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` không phải `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Tệp nguồn không tồn tại | Lỗi I/O được báo cáo trên stderr, mã thoát khác 0. |

## Đường bao tái lập {#reproducibility-envelope}

Quy chiếu `@framework(<system>, "<source>:<line>")` tiếp tục tồn tại
trong đường ống kiểm toán của Verum: `verum audit --framework-axioms` liệt kê
mọi định lý được nhập nhóm theo hệ thống nguồn, nhờ đó người đánh giá thấy
chính xác những định lý nào Verum đang ủy thác cho nền tảng ngoại lai
nào. Kết hợp với trình tạo bài báo tự động, các sản phẩm công bố của bạn
trích dẫn nguồn từ hệ thống ngoại lai như một ranh giới tin cậy hạng nhất.

## Quan hệ với `verum export` {#relationship-to-verum-export}

`verum foreign-import` là một **quy trình nhập phát biểu một chiều** từ
các tệp Coq, Lean 4, Mizar và Isabelle bên ngoài vào các bộ khung `.vr` của
Verum:

```text
   nguồn ngoại lai                kho ngữ liệu Verum              kiểm tra gốc Verum
   (Coq / Lean 4 /                (bộ khung .vr kèm               (verum verify /
    Mizar / Isabelle)              quy chiếu @framework)           native proof replay)
       │                              │                                │
       │  verum foreign-import        │  dịch phát biểu &              │
       └────────────────────────────► │  thay `proof by axiom;` ─────► │
```

Hiện tại lệnh này **không** tạo thành một vòng lặp khứ hồi hai chiều với
`verum export`. `verum export` bật `typed-ir` và `owl2-fs`, đồng thời
**từ chối** các đích chứng minh ngoại lai (`coq`, `lean`, `dedukti`,
`agda`, và `metamath`) trước khi tạo tệp đầu ra vì việc dịch chứng minh
bảo toàn phát biểu chính xác sang các đích đó chưa được triển khai. Xem
**[Kiểm chứng → xuất chứng minh](/vi/docs/verification/proof-export)**
để biết các ranh giới xuất hiện tại và
**[Phát lại chứng minh gốc](/vi/docs/tooling/native-proof-replay)** để kiểm
tra lại các chứng minh đã dịch một cách thuần túy trong Verum.

## Sử dụng trong CI {#ci-usage}

```bash
# Nhập Mathlib hằng ngày: kéo bản Mathlib mới nhất, tạo lại các khung
# tiên đề Verum, chạy `verum audit --framework-axioms` để xem phần
# sai khác so với bản nhập hôm qua.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → xuất chứng minh](/vi/docs/verification/proof-export)**
  — các ranh giới xuất hiện tại (`verum export` bật `typed-ir` và
  `owl2-fs`, đồng thời từ chối các đích chứng minh ngoại lai `coq`, `lean`,
  `dedukti`, `agda`, và `metamath` trước khi ghi tệp).
- **[Kiểm chứng → tiên đề khung](/vi/docs/verification/framework-axioms)**
  — ý nghĩa của quy chiếu `@framework(...)` và cách các bề mặt kiểm toán
  tiêu thụ nó.
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — mọi
  định lý được nhập đều xuất hiện trong bài báo kết xuất kèm theo
  quy chiếu hệ thống nguồn của nó.
- **[Kiểm chứng → kho ngữ liệu chứng minh](/vi/docs/verification/proof-corpora)**
  — các quy ước cấp kho ngữ liệu (bố cục tệp, quy chiếu, vệ sinh mã nguồn).
