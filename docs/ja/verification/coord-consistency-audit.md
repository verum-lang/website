---
title: "座標整合性およびフレームワーク健全性監査"
sidebar_position: 19
description: "Verum ドキュメント: 座標整合性およびフレームワーク健全性監査。"
locale: "ja"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "f4527f260fa2a501"
slug: "/ja/docs/verification/coord-consistency-audit"
---

# 座標整合性およびフレームワーク健全性監査 {#coord-consistency-framework-soundness-audits}

これらのサブコマンドは宣言構文とフレームワークメタデータを検査します。命題を証明したり、無矛盾性を確立したり、証明チェックを置き換えたりするものではありません。

| 監査 | 入力 | 検出対象 |
|---|---|---|
| `verum audit --framework-soundness` | 公理の命題構文と契約の誠実性 | リテラル `true` のプレースホルダ、`requires == ensures` または矛盾する事前条件のエコー、および構文解析エラー |
| `verum audit --coord-consistency` | フレームワーク引用と検証アノテーション | フレームワーク系譜が記録されていない検証アノテーション、および座標分類 |

両コマンドとも標準出力へのテキストおよび JSON 出力をサポートしています。レポートファイルが必要な場合は JSON をリダイレクトしてください。座標監査はフレームワーク欠落行があると失敗終了し、フレームワーク監査は構文解析エラーで失敗終了し（構文解析できない `.vr` ファイルが黙ってスキップされることはありません）、プレースホルダがあっても失敗終了せずに公理分類を報告します。

## クイックスタート {#quick-start}

`verum audit --coord-consistency` で検査される整合性プロパティの代表例として、推移的なランク順序の不変条件を検証します：

```verum
/// Coordinate monotonicity invariant checked alongside framework-soundness audits.
theorem monotonic_rank(lo: Int, mid: Int, hi: Int)
    requires lo <= mid && mid <= hi
    ensures lo <= hi
{
    proof by auto
}

fn main() {
    let lo = 1;
    let mid = 3;
    let hi = 7;
    assert(lo <= mid && mid <= hi && lo <= hi);
    print(f"coord-consistency rank chain: {lo} <= {mid} <= {hi}");
}
```

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

プロジェクト内のすべての `axiom` 宣言を走査し、`check_axiom_honesty` および `expr_is_trivially_true` を通じてその命題および契約節を分類します：

| 分類 | JSON `totals` キー | 定義 | 意味 |
|---|---|---|---|
| `sound` | `sound` | 仮定のエコーや矛盾する事前条件を持たない非自明な命題 | 構文上の分類。真理値や無矛盾性は確立されない |
| `trivial-placeholder` | `trivial_placeholder` | 命題が `true`（または `true` リテラルの `&&` 連鎖）であるか、自明な契約としてフラグ付けされている | 命題が `true` 以上の主張を持たない。意図された意味を見直すべき |
| `tautological-echo` | `tautological_echo` | `requires == ensures`（仮定のエコー）または矛盾する `requires` 節 | 契約の形状によって公理が空虚に真となっている。強化または再定式化すべき |

実装は `crates/verum_cli/src/commands/audit.rs`（`audit_framework_soundness_with_format` および `expr_is_trivially_true`）にあり、`verum_verification::contract_honesty::check_axiom_honesty` を呼び出します。カーネルの `AxiomRegistry::register` チェックは呼び出しません。リテラル `false` であっても自明な `true` 式でも仮定のエコーでもないため `sound` 分類を受け取ります。このラベルは証明の判定結果ではありません。

### 出力例 {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON スキーマ (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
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

`verum audit --coord --format json`（スキーマ 3）の `frameworks[].origin` は各ラベルの出所を示します。すべての参照が `catalogue` の場合、`per_theorem[].dependency_max` は参照先の ν の最大値を文字列で表します。`inferred_nu` は `@verify` も含めた最大値で、`inferred_tau` は参照先の τ の論理積です。

`unregistered` または `meta_classifier` の参照が 1 つでもあれば、`@verify` があっても 3 項目はすべて `null` になります。`--coord-consistency` では各行を 1 つの区分だけに集計します。

| 分類 | 定義 | 意味 |
|---|---|---|
| `consistent` | `dependency_max ≠ null`, `inferred_nu = dependency_max` | 検証戦略を含めても最大値は変わりません |
| `verify_lift` | `inferred_nu > dependency_max` | 検証戦略によって最大値が上がります |
| `unclassified` | `unregistered` / `meta_classifier` | 参考情報です。参照先のラベルを確認してください |
| `missing_framework` | 定理に `@verify(...)` があるが `@framework(...)` 引用が**ない** | **違反** — 定理の主張にフレームワーク系譜が記録されていない |

このメタデータ監査は証明チェックとは分離されています。`crates/verum_kernel/src/infer.rs` の `infer_with_full_context` は、再帰的な型付け証明義務を通じて定理座標を伝播させ、双方の座標が利用可能な場合は各公理参照をチェックします。透過的（transparent）定義は型と本体のうち最も強い引用要件を保持するため、エイリアスによってそれを消去することはできません。アノテーションのない公理や定理座標を持たない呼び出し元は、この座標ポリシーチェックの対象になりません。監査分類だけでは証明の妥当性は確立されません。

### 出力例 {#coord-consistency-output}

両レポートの抜粋

`verum audit --coord --format json`

```json
{
  "schema_version": 3,
  "frameworks": [
    {"framework": "diakrisis", "origin": "meta_classifier"},
    {"framework": "owl2_fs", "origin": "catalogue"}
  ],
  "per_theorem": [
    {
      "frameworks_cited": ["owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": "1",
      "inferred_nu": "2",
      "inferred_tau": true,
      "minimum_depth": null,
      "minimum_status": "unproven"
    },
    {
      "frameworks_cited": ["diakrisis", "owl2_fs"],
      "verify_strategy": "fast",
      "dependency_max": null,
      "inferred_nu": null,
      "inferred_tau": null,
      "minimum_depth": null,
      "minimum_status": "unproven"
    }
  ]
}
```

`verum audit --coord-consistency --format json`

```json
{
  "schema_version": 2,
  "totals": {
    "consistent": 0,
    "verify_lift": 1,
    "unclassified": 1,
    "missing_framework": 0
  }
}
```

`missing_framework` 行が 1 件でも見つかった場合、ウォーカーは終了コード 1 で終了します。

### 分類の読み方 {#reading-the-classifications}

`per_theorem` の各行には `minimum_depth: null` と `minimum_status: "unproven"` が出力されます。最小性を示すには、その深さでの共通の証人と、それより浅いどの深さにも共通の証人が存在しないことの証明が必要です。

任意の自然数 `k`、深さ `n`、ブール値 `w` に対して、`P(n,w) = (w = false ∨ k ≤ n)`、`Q(n,w) = (w = true)` とします。深さ 0 では `false` が P を満たし、`true` が Q を満たします。共通の証人になり得るのは `true` だけなので、両方を満たす最小の深さは `k` です。`k = 0` の場合も同じです。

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
* **[`verum audit --coord`](./msfs-coord.md)** — 定理ごとの `(Framework, ν, τ)` MSFS 座標（この監査が検証する基盤）。
* **[`verum audit --coherent`](./coherence.md)** — 運用上のコヒーレンス（α-cert ⟺ ε-cert 対応）。
* **[信頼カーネル](./trusted-kernel.md)** — `axiom` モジュールにおける LCF コアおよび `K-FwAx` 受理ゲート。
