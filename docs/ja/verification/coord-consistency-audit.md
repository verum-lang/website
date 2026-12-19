---
title: "座標整合性およびフレームワーク健全性監査"
sidebar_position: 19
description: "Verum ドキュメント: 座標整合性およびフレームワーク健全性監査。"
locale: "ja"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f77e6a2b6c646b53"
slug: "/ja/docs/verification/coord-consistency-audit"
---

# 座標整合性およびフレームワーク健全性監査 {#coord-consistency-framework-soundness-audits}

これらのサブコマンドは宣言構文とフレームワークメタデータを検査します。命題を証明したり、無矛盾性を確立したり、証明チェックを置き換えたりするものではありません。

| 監査 | 入力 | 検出対象 |
|---|---|---|
| `verum audit --framework-soundness` | パブリック公理の命題構文 | リテラル `true` および `true` のみで構成された連言 |
| `verum audit --coord-consistency` | フレームワーク引用と検証アノテーション | フレームワーク系譜が記録されていない検証アノテーション、および座標分類 |

両コマンドとも標準出力へのテキストおよび JSON 出力をサポートしています。レポートファイルが必要な場合は JSON をリダイレクトしてください。座標監査はフレームワーク欠落行があると失敗終了し、フレームワーク監査はプレースホルダ行があっても失敗終了せずに分類を報告します。

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

プロジェクト内のすべての `public axiom` を走査し、その**命題**（パーサーが `AxiomDecl::proposition: Heap<Expr>` に格納する requires-AND-ensures 連言）を分類します。

| 分類 | 定義 | 意味 |
|---|---|---|
| `sound` | 命題がリテラル `true` でも `true` のみから成る連言でもない | 構文上の分類。真理値や無矛盾性は確立されない |
| `trivial-placeholder` | 命題が単なる `Literal::Bool(true)`（または `true` リテラルの AND 連鎖）である | 命題が `true` 以上の主張を持たない。意図された意味を見直すべき |

実装は `crates/verum_cli/src/commands/audit.rs` の `expr_is_trivially_true` です。カーネルの `AxiomRegistry::register` チェックは呼び出しません。リテラル `false` であっても自明な `true` 式ではないため `sound` 分類を受け取ります。このラベルは証明の判定結果ではありません。

### 出力例 {#illustrative-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files, 85 axioms classified
  sound                   38
  trivial_placeholder     47

trivial-placeholder axioms (consider strengthening or promoting to @theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON スキーマ (v1) {#json-schema-v1}

```jsonc
{
  "schema_version": 1,
  "scanned_files": 33,
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### プレースホルダ行の解釈 {#interpreting-placeholder-rows}

プレースホルダは定義、出典の引用、または意図された信頼境界を示す目印となっている場合があります。名前や引用があっても、関連する数学的法則が確立されるわけではありません。命題が `true` であるマーカーは `true` しか証明しません。その法則を主張する前に、実際の命題を記述し、検証済みの証拠または明示的にレビューされた仮定を提示してください。

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

`invert_to_per_theorem` を用いて、フレームワーク引用と検証アノテーションから宣言ごとの座標を収集します。報告された各座標を、引用フレームワークの素座標（bare coordinate）と比較し、欠落した引用を分類します。

| 分類 | 定義 | 意味 |
|---|---|---|
| `consistent` | `inferred_nu` が最大引用フレームワークの素 ν と一致する | 定理の ν が純粋にフレームワーク引用に由来する |
| `verify-lift` | `inferred_nu` が推論されたフレームワークの素座標と異なる | アノテーション由来の座標差分を報告する。証明はチェックしない |
| `missing-framework` | 定理に `@verify(...)` があるが `@framework(...)` 引用が**ない** | **違反** — 定理の主張にフレームワーク系譜が記録されていない |

このメタデータ監査は証明チェックとは分離されています。`crates/verum_kernel/src/infer.rs` の `infer_with_full_context` は、再帰的な型付け証明義務を通じて定理座標を伝播させ、双方の座標が利用可能な場合は各公理参照をチェックします。透過的（transparent）定義は型と本体のうち最も強い引用要件を保持するため、エイリアスによってそれを消去することはできません。アノテーションのない公理や定理座標を持たない呼び出し元は、この座標ポリシーチェックの対象になりません。監査分類だけでは証明の妥当性は確立されません。

### 出力例 {#illustrative-output-1}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

`missing_framework` 行が 1 件でも見つかった場合、ウォーカーは終了コード 1 で終了します。

### 分類の読み方 {#reading-the-classifications}

- `consistent` は、報告された座標が引用フレームワークの素座標と一致していることを意味します。定理の妥当性に関する結果ではありません。
- `verify-lift` は、検証戦略に関連する座標の差分を記録します。アノテーションだけではその証明義務は解決されません。
- `missing-framework` は、宣言に検証アノテーションがあるにもかかわらずフレームワーク引用がないことを意味します。これは系譜ポリシー違反であり、命題が偽であることの証明ではありません。

## CI ゲートパターン {#ci-gate-pattern}

両方の監査はコーパス側の `Makefile` に統合されています。

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` は違反が 1 件でもあると非ゼロの終了コードを返すため、`make audit-coord-consistency` はビルドを失敗させます。`audit-framework-soundness` はレポートを出力しますが失敗はしません（そのようなマーカーを含むコーパスでは、trivial-placeholder 集合が空でないことが想定されているためです）。

## 関連サーフェス {#related-surfaces}

* **[証明の誠実性監査](./proof-honesty.md)** — 証明本体の形状を分類する `verum audit --proof-honesty` ウォーカー。
* **[`verum audit --coord`](./msfs-coord)** — 定理ごとの `(Framework, ν, τ)` MSFS 座標（この監査が検証する基盤）。
* **[`verum audit --coherent`](./actic-dual)** — 運用上のコヒーレンス（α-cert ⟺ ε-cert 対応）。
* **[信頼カーネル](./trusted-kernel)** — `axiom` モジュールにおける LCF コアおよび `K-FwAx` 受理ゲート。
