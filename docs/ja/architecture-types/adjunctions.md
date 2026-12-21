---
sidebar_position: 12
title: "アーキテクチャ上の随伴（Adjunction）"
description: "解析器がアーキテクチャ上のリファクタリングにおいて認識する 4 つの正準的な随伴: Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken。"
slug: "/ja/docs/architecture-types/adjunctions"
locale: "ja"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# アーキテクチャ上の随伴（Adjunction） {#architectural-adjunctions}

アーキテクチャ上の意味における**随伴（adjunction）**とは、`F: Old → New` ⊣ `G: New → Old` となるリファクタリング関手の組 `(F, G)` — すなわち、順方向の変換とその逆方向の対応物、およびどの命題が保存されどれが獲得されるかの明示的な証人（witness）の組 — です。ATS-V の随伴解析器は、変更前後のモジュール Shape から 4 つの正準的な組（およびユーザー宣言によるカスタム随伴）を認識し、両方の Shape に対して保存および獲得の主張を検証します。

この解析器はカーネル側では `crates/verum_kernel/src/arch_adjunction.rs` に実装されており、Verum 側のデータミラーが `core/architecture/adjunction.vr` に配置されています。また、監査ゲート `verum audit --adjunctions` によって実行されます。

## 1. 4 つの正準的な随伴 {#1-the-four-canonical-adjunctions}

| 左随伴（`Forward`） | 右随伴（`Backward`） | Shape 差分認識器（`Forward` 方向） |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `foundation` と `stratum` が不変で `after.exposes.len() <= before.exposes.len()` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

`direction` が `RefactoringDirection.Backward` の場合、分類器は認識器を実行する前に `(before_shape, after_shape)` を入れ替えます。これにより、随伴ペアの両方の向きが同じ `CanonicalAdjunction` バリアントに写像されます。認識器は `StrengthenWeaken`、`DecomposeCompose`、`InlineExtract`、`SpecialiseGeneralise` の優先順位でテストされ、4 つの正準的な差分のいずれも一致しない場合に最後に `CustomAdjunction(name)` となります。

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. 保存と獲得のカバレッジ {#2-preservation-and-gain-coverage}

すべての `Refactoring` は、変更前後の `ModuleShape` の値と `AdjunctionWitness`（`core.architecture.mtac` 由来）を対にします。

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

各リファクタリングに対して、`analyze_refactoring` は 4 つのチェックを実行します。

1. **分類（Classification）** — 変更前後の Shape 差分を検査し、`CanonicalAdjunction`（またはカスタムタグ）を選択します。
2. **随伴ペア検証（Adjoint-pair verification）** — `is_adjoint_of` の下で `(forward_name, backward_name)` の構造的ミラー同値性（`a.forward_name == b.backward_name && a.backward_name == b.forward_name`）を検査します。失敗すると `AdjunctionVerdict.BrokenAdjointPair` を返します。
3. **保存カバレッジ（`PreservedCoverage`）** — `witness.preserved` 内のすべての `ArchProposition` を `before_shape` と `after_shape` に対して検査します。
   - `FoundationStable` は `before.foundation == after.foundation` を要求します。
   - `PublicApiUnchanged` は `before.exposes == after.exposes` を要求します。
   - `HasCapability` およびカスタム命題は、その命題が両方の Shape で成立すること（`held_before && held_after`）を要求します。
   主張された保存命題のいずれかが失敗した場合、判定は `AdjunctionVerdict.PreservationFailure` となります。
4. **獲得カバレッジ（`GainedCoverage`）** — `witness.gained` 内のすべての `ArchProposition` を検査し、`!held_before && held_after` を要求します。主張された獲得命題が変更前からすでに真であった場合、または変更後に成立しない場合、判定は `AdjunctionVerdict.GainClaimFailure` となります。

すべてのチェックを通過すると、判定は空の `diagnostics` リストを伴う `AdjunctionVerdict.Accepted` となります。

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 随伴は合成次数の削減を追跡します。

- **Inline**（`Forward`）— ヘルパ cog を呼び出し側に吸収し、`after.composes_with` を縮小します（`after.composes_with.len() < before.composes_with.len()`）。
- **Extract**（`Backward`）— ロジックをヘルパ cog に切り出し、`composes_with` を抽出されたパートナーリストへと再び拡大します。

**典型的な証人**: `forward_name: "inline"`、`backward_name: "extract"`、および `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`。

**具体例**:

```verum
// 変更前 — 呼び出し側が my_app.format.user と合成している
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// 変更後 — ヘルパが my_app.dashboard にインライン展開された
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

`foundation` と `exposes` が同一のまま `composes_with` が 1 パートナーから 0 へ縮小したため、解析器はこの操作を `InlineExtract`（`inline_extract`）と分類し、`Accepted` を返します。

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 随伴は、安定した基盤（foundation）と階層（stratum）の下でのインターフェースの狭小化を追跡します。

- **Specialise**（`Forward`）— `foundation` と `stratum` を不変に保ったまま `exposes` を維持または縮小します（`after.exposes.len() <= before.exposes.len()`。かつ `preserves` や `composes_with` の件数がより高優先度の認識器をトリガーしないこと）。
- **Generalise**（`Backward`）— 同一の `foundation` と `stratum` の下で、`exposes` をより一般的なケイパビリティサーフェスへと再び拡張します。

分類器の優先順位において `SpecialiseGeneralise` は `StrengthenWeaken`、`DecomposeCompose`、および `InlineExtract` の後に位置するため、`preserves` や `composes_with` も同時に変化させる操作は、より具体的な構造差分として分類されます。

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 随伴はモジュールの分割と統合を追跡します。

- **Decompose**（`Forward`）— cog をサブ cog に分割し、`after.composes_with.len() > before.composes_with.len()` とします。
- **Compose**（`Backward`）— サブ cog を再び統合し、合成次数の増加を反転します。

`Backward` 方向（Compose）を実行する際、分類器は Shape 差分をテストする前に `(before_shape, after_shape)` を入れ替えるため、分割とその逆の統合のいずれも `DecomposeCompose`（`decompose_compose`）として分類されます。

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 随伴は `ModuleShape.preserves` 内に宣言された境界不変条件を追跡します。

- **Strengthen**（`Forward`）— `preserves` に 1 つ以上の `BoundaryInvariant` エントリを追加します（`after.preserves.len() > before.preserves.len()`。たとえば `BoundaryInvariant.AllOrNothing` や `BoundaryInvariant.AuthenticatedFirst` の追加）。
- **Weaken**（`Backward`）— 宣言された不変条件を `preserves` から削除します。

`StrengthenWeaken` は `classify_refactoring` において最も高い優先順位を持ちます。他の 3 つの正準ペアと同様に、同じ 4 分岐の `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）によって評価されます。Shape を弱化させながら `witness.preserved` に保存されていない命題を主張すると `PreservationFailure` が生成されます。

## 7. 監査ゲートの出力 {#7-the-audit-gate-output}

`verum audit --adjunctions` は 6 エントリからなる検証バッテリーを実行します。その内容は、4 つの正準認識器（`inline_extract`、`specialise_generalise`、`decompose_compose`、`strengthen_weaken`）、負対照（`preservation_failure_pin`: `FoundationStable` の下で `foundation` が `ZfcTwoInacc` から `Hott` にドリフトし、`preservation_failure` を返さ**なければならない**）、および 2 ステップの連鎖合成ピン（`chain_composition`）です。結果は `target/audit-reports/adjunctions.json` に書き出されます。

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

このコマンドは、`preservation_failure_pin` 負対照を含め、バッテリー内のすべてのピンが期待される正準分類または判定と一致する場合に限り成功（`load_bearing: true`）します。いずれかのピンが失敗した場合、コマンドは非ゼロの終了コードで終了します。

## 8. 随伴連鎖 {#8-adjunction-chains}

随伴は逐次的に合成できます。すなわち、`F ⊣ G` かつ `F' ⊣ G'` ならば `(F ∘ F') ⊣ (G' ∘ G)` です。複数ステップの系列は `RefactoringChain` によって表現され、`analyze_chain` によって解析されます。

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` は、`step_analyses` が**空でなく**、かつすべてのステップの判定が `AdjunctionVerdict.Accepted` である場合に限り `true` となります。ステップの不在が有効な連鎖として通過しないよう、空の連鎖は拒否されます（`empty_chain_rejected_pin`）。

## 9. なぜこれが重要なのか {#9-why-this-matters}

リファクタリングを明示的な型付き変換にすることで、アーキテクチャの変更が検証可能な成果物へと変わります。

1. **保存の主張が Shape に対して検証される。** モジュールの `foundation` や `exposes` サーフェスをドリフトさせながら `FoundationStable` や `PublicApiUnchanged` を主張するリファクタリングは、`PreservationFailure` で失敗します。
2. **獲得の主張が空虚になり得ない。** ケイパビリティの獲得（`HasCapability`）を主張するリファクタリングは、変更前にそのケイパビリティが不在であり変更後に存在する場合にのみ通過します。そうでなければ `GainClaimFailure` で失敗します。
3. **一方向の変更が検出される。** 対応する随伴ペアなしで宣言されたリファクタリングは、[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029) として表面化します。

## 10. 相互参照 {#10-cross-references}

- [反事実推論](./counterfactual.md) — 代替 Shape 全体にわたるアーキテクチャ命題の非破壊的評価。
- [MTAC](./mtac.md) — `AdjunctionWitness`、`ArchProposition`、および随伴解析器と共有される様相・時相プリミティブ。
- [監査プロトコル](./audit-protocol.md) — `--adjunctions` ゲートランナー。
- [アンチパターン概要](./anti-patterns/overview.md) — `AP-029 MissedAdjoint` を含む 46 パターンカタログ。
