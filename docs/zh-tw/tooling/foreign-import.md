---
sidebar_position: 16
title: 外部系統匯入
description: "Verum 文件：外部系統匯入。"
locale: "zh-tw"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/zh-tw/docs/tooling/foreign-import"
---

# `verum foreign-import` — 讀取 Coq / Lean 4 / Mizar / Isabelle 定理 {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` 會讀取 Coq、Lean 4、Mizar 或 Isabelle 原始碼檔案，
並為每個擷取出的陳述輸出一個 Verum `.vr` 宣告骨架，透過
`@framework(<tag>, "<source>:<line>")` 將出處歸因回原始檔案與行號。

定理（theorem）、引理（lemma）與推論（corollary）骨架會附帶預留位置
`proof by axiom;` 主體。接著您可以將每個外部陳述（保留為註解）
轉譯為 Verum 命題，並以 Verum 證明取代 `proof by axiom;` —
或者保留該宣告為已採納狀態，將外部系統視為信任邊界。無論哪種方式，
**引用鏈都會完整保留**：`verum audit --framework-axioms` 會列出
語料庫中每一條歸因於外部系統的宣告。

## 快速開始 {#quick-start}

定義一個具備固定寬度無號欄位（`UInt32`）且相容於 C ABI 的 `@repr(C)` 標頭結構，並直接在 Verum 中驗證其配置數值：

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

## 心智模型 {#mental-model}

Verum 語料庫與外部語料庫從不同的基礎角度描述相同的定理。
匯入機制讓外部定理清單**可從 Verum 原始碼觸及**：一個 Lean 4 的
`Mathlib.Algebra.Group.Basic` 檔案會變成一個 `.vr` 檔案，為每個
擷取出的 Lean 定理建立對應的 Verum 宣告骨架，準備好 (a) 轉譯並以
Verum 證明消解，或 (b) 保留為歸因於外部系統的採納宣告，明確將
Lean 維持為信任邊界。

## 子命令 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 系統標籤 {#from-system-tag}

標準名稱、接受的別名以及輸出的 `@framework` 標籤：

| 標準名稱 | 別名 | 原始碼副檔名 | 輸出的 `@framework` 標籤 |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

僅上述四套系統提供陳述匯入器（`verum foreign-import` 並不匯入 Agda、Dedukti 或 Metamath 原始碼檔案）。

### `--format` {#format}

| 格式 | 輸出 |
|---|---|
| `skeleton`（預設） | 可直接複製到專案中的完整 `.vr` 原始碼。 |
| `json` | 供工具使用的結構化承載 — 列出每條匯入定理的 `name`、`kind`、`line`、`statement`、`framework_citation`。 |
| `summary` | 人類可讀的數量統計 + 名稱清單。 |

### `--out` {#out}

未指定 `--out` 時會輸出至 stdout。指定 `--out <PATH>` 時則寫入磁碟。

## 範例 {#examples}

### 匯入 Coq 檔案 {#importing-a-coq-file}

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

:::warning{title="編輯匯入的 axiom 宣告"}
在 Verum 文法（`axiom_decl`）中，`axiom` 宣告會直接以 `;` 結尾，且**不**接受 `proof by` 子句（只有 `theorem`、`lemma` 與 `corollary` 宣告接受證明主體）。目前的骨架產生器會統一對所有輸出的宣告附加 `proof by axiom;` — 包含 `public axiom` 骨架 — 並在產生的檔頭註解中提及 `@axiom`（Verum 並沒有 `@axiom` 屬性；`axiom` 是裸露的宣告關鍵字）。在編譯包含 `public axiom` 項目的匯入檔案時，請移除尾端的 `proof by axiom;` 子句，使每條 `axiom` 皆以 `;` 結尾。
:::

接著您可以將保留在註解中的原始 Coq 陳述轉譯為 Verum 命題，
並以 Verum 策略主體取代定理與引理上的 `proof by axiom;`。

### 匯入 Lean 4 / Mathlib 檔案 {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr now contains one skeleton
# Verum declaration per extracted Mathlib item, attributed via
# @framework(lean_mathlib4, "<source>:<line>").
```

### 供工具使用的 JSON 輸出 {#json-output-for-tooling}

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

### 摘要輸出 {#summary-output}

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

## 各系統擷取契約 {#per-system-extraction-contract}

匯入器僅擷取**陳述（statements）**（宣告種類、名稱、作用域路徑、原始碼行號以及逐字保留的外部陳述文字）；證明主體不會進行轉譯，而是輸出為 `proof by axiom;` 預留位置（其中 `Definition` / `def` 項目會映射為不透明的 `axiom` 骨架）。陳述層級的擷取能將外部定理清單填入 Verum 語料庫；完整的證明項（proof-term）轉譯目前尚未實作。

### Coq {#coq}

辨識頂層關鍵字 `Theorem` / `Lemma` / `Corollary` / `Axiom` /
`Definition`。陳述範圍自名稱後的 `:` 起至結尾的 `.`（Coq 的陳述終止符）。
擷取前會先剝除 `(* ... *)` 註解。

### Lean 4 {#lean-4}

辨識 `theorem` / `lemma` / `axiom` / `def`。陳述範圍自名稱後的 `:`
起至 `:=`（證明分隔符）。若無 `:=`（公理）則停止於行尾。擷取前會先剝除
`-- ...` 行註解。

### Mizar {#mizar}

辨識 `theorem` / `definition`。陳述範圍延伸至下一個 `;`（Mizar 的
陳述終止符）。擷取前會先剝除 `:: ...` 行註解。

### Isabelle/HOL {#isabelle-hol}

辨識 `theorem` / `lemma` / `axiomatization`。陳述範圍延伸至下一個
`proof` / `by` / `apply` 關鍵字（證明主體開始處）。擷取前會先剝除
`(* ... *)` 區塊註解。

## 驗證契約 — `verum foreign-import` {#validation-contract}

| 規則 | 錯誤訊息 |
|---|---|
| `--from` 不在標準名稱／別名清單中 | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` 非 `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| 來源檔案不存在 | 於 stderr 回報 I/O 錯誤，並以非零結束碼退出。 |

## 可重現性邊界 {#reproducibility-envelope}

`@framework(<system>, "<source>:<line>")` 歸因資訊會保留並進入 Verum
的稽核管線：`verum audit --framework-axioms` 會依來源系統分組列出每一條
匯入的定理，讓審查者清楚看到 Verum 將哪些定理委派給哪個外部基礎系統。
結合自動論文產生器使用時，您發表的成品會將外部系統來源引用為一等（first-class）
信任邊界。

## 與 `verum export` 的關係 {#relationship-to-verum-export}

`verum foreign-import` 是將外部 Coq、Lean 4、Mizar 與 Isabelle 檔案匯入至 Verum `.vr` 骨架的**單向陳述匯入工作流程**：

```text
   外部原始碼                    Verum 語料庫                    Verum 原生檢查
   (Coq / Lean 4 /                (附帶 @framework 歸因的          (verum verify /
    Mizar / Isabelle)              .vr 骨架)                       原生證明重播)
       │                              │                                │
       │  verum foreign-import        │  轉譯陳述並取代                │
       └────────────────────────────► │  `proof by axiom;` ──────────► │
```

目前它並**未**與 `verum export` 構成雙向來回迴圈。由於精確保留陳述語意的外部目標證明轉譯尚未實作，`verum export` 會啟用 `typed-ir` 與 `owl2-fs`，並在建立任何輸出檔案前**拒絕**外部證明目標（`coq`、`lean`、`dedukti`、`agda` 與 `metamath`）。匯出邊界請參閱 **[驗證 → 證明匯出](/zh-tw/docs/verification/proof-export)**，在 Verum 中原生重檢已轉譯證明的方法則請參閱 **[原生證明重播](/zh-tw/docs/tooling/native-proof-replay)**。

## CI 用法 {#ci-usage}

```bash
# 每日 Mathlib 匯入：拉取最新的 Mathlib、重新產生 Verum
# 公理骨架，並執行 `verum audit --framework-axioms` 查看相較於
# 昨日匯入的差異。
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## 交叉參考 {#cross-references}

- **[驗證 → 證明匯出](/zh-tw/docs/verification/proof-export)**
  — 目前的匯出邊界（`verum export` 會啟用 `typed-ir` 與 `owl2-fs`，並在寫入任何檔案前拒絕外部證明目標 `coq`、`lean`、`dedukti`、`agda` 與 `metamath`）。
- **[驗證 → 框架公理](/zh-tw/docs/verification/framework-axioms)**
  — `@framework(...)` 歸因的意義，以及稽核介面如何使用它。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每條匯入的定理
  都會連同其來源系統歸因出現在產生的論文中。
- **[驗證 → 證明語料庫](/zh-tw/docs/verification/proof-corpora)**
  — 語料庫層級的慣例（檔案配置、歸因、衛生規範）。
