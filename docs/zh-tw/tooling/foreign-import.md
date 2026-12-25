---
sidebar_position: 16
title: 外部系統匯入
description: "Verum 文件：外部系統匯入。"
locale: "zh-tw"
canonicalId: "tooling/foreign-import"
canonicalSha256: "3e308847fcb1c900"
slug: "/zh-tw/docs/tooling/foreign-import"
---

# `verum foreign-import` — 讀取 Coq / Lean4 / Mizar / Isabelle 定理 {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` 是**跨格式匯出的反向操作**。
它會讀取 Coq / Lean4 / Mizar / Isabelle 原始碼檔案，並輸出一個
Verum `.vr` 骨架，為每個匯入的定理產生一個以 `@axiom` 為主體的宣告，
並透過 `@framework(<system>, "<source>:<line>")` 將出處歸因回原始檔案。

接著使用者／LLM 策略（LLM-tactic）可使用 Verum 策略填入證明主體，
或是保留 `@axiom`，將外部系統視為信任邊界。無論哪種方式，
**引用鏈都會完整保留**：`verum audit --framework-axioms` 會列出
語料庫中每一條歸因於外部系統的定理。

## 心智模型 {#mental-model}

Verum 語料庫與外部語料庫從不同的基礎角度描述相同的定理。
匯入機制讓外部語料庫**可從 Verum 原始碼觸及**：一個 Lean4 的
`Mathlib.Algebra.Group.Basic` 檔案會變成一個 `.vr` 檔案，為每個
Lean 定理建立對應的 Verum 定理骨架，準備好 (a) 以 Verum 策略消解，
或 (b) 透過 `@axiom` 採納並維持 Lean 作為信任邊界。

## 子命令 {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### `--from` 系統標籤 {#from-system-tag}

標準名稱與別名：

| 標準名稱 | 別名 | 原始碼副檔名 |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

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
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

接著您可以將保留在註解中的原始 Coq 陳述轉譯為 Verum 命題，
並以 Verum 策略主體取代 `proof by axiom`。

### 匯入 Lean4 / Mathlib 檔案 {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr now contains one `@axiom`-bodied
# Verum declaration per Mathlib theorem, attributed back to the
# original line numbers.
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

匯入器僅擷取**陳述（statements）**（簽章 + 命題）；證明主體會以
`@axiom` 採納。陳述層級的擷取能將外部定理清單填入 Verum 語料庫；
完整的證明項（proof-term）轉譯目前尚未實作。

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

## 雙向可重現性 {#bidirectional-reproducibility}

與 `verum export` 搭配使用時，此命令可閉合基礎系統中立的迴圈：

```text
   外部原始碼                    Verum 語料庫                    外部目標
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Verum 端證明主體
                                      │  （或保留為 @axiom）
```

在 Verum 中證明的定理可以匯出至 Lean；在 Lean 中證明的定理也可以
匯入至 Verum 並由 Verum 的核心（重新）證明。任何步驟出現分歧，都代表
鏈條某處存在臭蟲 — **跨系統一致性檢查（cross-system consistency check）**
正是利用此來回恆等性找出任一系統核心中的臭蟲。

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
  — 反向流程（Verum → 外部系統）。
- **[驗證 → 框架公理](/zh-tw/docs/verification/framework-axioms)**
  — `@framework(...)` 歸因的意義，以及稽核介面如何使用它。
- **[自動論文產生器](/zh-tw/docs/tooling/auto-paper)** — 每條匯入的定理
  都會連同其來源系統歸因出現在產生的論文中。
- **[驗證 → 證明語料庫](/zh-tw/docs/verification/proof-corpora)**
  — 語料庫層級的慣例（檔案配置、歸因、衛生規範）。
