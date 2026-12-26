---
sidebar_position: 91
title: "敵対的脅威モデリング — 閉鎖された攻撃ベクトル"
description: "ATS-V アーキテクチャ型システムに対する 10 の明示的な攻撃ベクトル（サーフェス帯域 5 件 + CVE-AH 帯域 5 件）、それらを無効化する閉包公理、およびカタログの背後にある敵対的脅威モデリング規律。"
slug: "/ja/docs/architecture-types/red-team"
locale: "ja"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# 敵対的脅威モデリング — 閉鎖された攻撃ベクトル {#adversarial-threat-modelling-closed-attack-vectors}

誠実なミスを捕捉する型システムは、必要ではありますが十分ではありません。
`@arch_module(...)` 宣言を記述する攻撃者は、どの検査が表面構文のみで決定可能で、
どれがカーネル状態に依存し、どれが暗黙のうちに欠落しているかという境界を探索します。
このページでは、ATS-V に対する 10 の標準攻撃ベクトル — 標準サーフェスに対する 5 つ（AT-1..AT-5）および
[CVE アーキテクチャ](./cve/overview.md)の基盤概念に対する 5 つ（AT-6..AT-10）— と、
それらを無効化する閉包公理、さらに新しいベクトルを列挙するために用いられる脅威モデリング規律を文書化します。

## 攻撃ベクトル AT-1 — ケイパビリティオントロジの偽造 {#attack-vector-at-1-capability-ontology-forgery}

**設定。** 悪意のある cog が未登録のカスタムケイパビリティを宣言します：

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

`core.architecture.types` では、カスタムケイパビリティは `Capability.CustomCapability(Text)` を使用し、カーネル側では `CapabilitySchema` レコード（`description`、`transfers_privilege`、`subsumed_by`）を伴う `verum_kernel::arch::Capability::Custom { tag, schema }` としてミラーリングされています。パース時には、`@arch_module(...)` が `Capability.Custom("admin")`（および認識されないケイパビリティ式）を保守的なスキーマデフォルト（`transfers_privilege: false`）を持つ `verum_kernel::arch::Capability::Custom` へとパースします。

**閉包なしで成立する理由。** ソースがカスタムタグを指定した際、カーネルパーサは保守的なデフォルト値でスキーマを埋めますが、レジストリに対して `tag` を検証しません。合成検査 `B.requires ⊆ A.exposes` はカスタムケイパビリティをタグ名で照合するため、同じ未登録の `"admin"` タグを要求する下流の cog は問題なく合成されてしまい、任意のカスタムケイパビリティ名がオントロジレビューをすり抜けることになります。

**閉包。** `core.architecture.anti_patterns` にある公理 `kernel_arch_capability_ontology_check`（`verum_kernel::arch_anti_pattern` の `check_capability_ontology_v` によって実装）は、すべてのカスタムケイパビリティタグが `core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`（または提供されたコーパス拡張レジストリ）に含まれていることを要求します。未登録のタグは、`strict` にかかわらず ATS-V フェーズで `AP-001 CapabilityEscalation`（`ATS-V-AP-001`、`Severity.Error`）として表出します。

## 攻撃ベクトル AT-2 — CVE のない Theorem {#attack-vector-at-2-theorem-without-cve}

**設定。** cog が次のように宣言します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // ソフトモード
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E を省略
)
module honest_looking.cog;
```

`[T]` Theorem ステータスは、すべてのレビュアーおよびこの cog を引用するすべての cog に対して「完全に証明済みで、基盤的である」と伝えます（`AP-009` は `Theorem` を最高ランクとして扱うため、下位ランクの cog はこれに安全に依存できます）。

**閉包なしで成立する理由。** 基本の `AP-010 CveIncomplete` 検査は、`strict: true` の場合にのみハードエラーを出力します。ソフトモードでは、欠落した CVE 軸は警告にとどまり、ビルドは通過してしまいます。ソフトモードの警告を見落としたレビュアーは、構成的証人（Constructive witness）、検証可能戦略（Verifiable strategy）、実行可能成果物（Executable artefact）という 3 つの CVE 軸が欠如しているにもかかわらず、`[T]` の主張がついたグリーンのビルドを目にすることになります。

**閉包。** 公理 `kernel_arch_theorem_cve_required`（`check_theorem_cve_required_v` によって実装）は、完全な CVE 閉包トリプルを欠く（`closure_degree < 3`）あらゆる `Lifecycle.Theorem(...)` 宣言に対して、`strict` フラグにかかわらず `AP-010 CveIncomplete` を `Severity.Error` に引き上げます。`Theorem` は完全な CVE+ 閉包を含意するというセマンティックな制約が、厳格性トグルに優先します。

## 攻撃ベクトル AT-3 — 米田同値の偽造 {#attack-vector-at-3-yoneda-equivalence-forgery}

**設定。** cog が、精選された単一の一致に基づいて 2 つの Shape が同値であると主張する米田判定（Yoneda verdict）を提出します：

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

`Auditor` 観測者は完全な Shape を射影するため、その一致は構造的に強力ですが、精選された単一観測者リストでは他の観測者（`EndUser`、`PeerCog`、`Stakeholder`、`Adversary`）からの独立した検査が欠落しています。

**閉包なしで成立する理由。** `YonedaVerdict` レコードは `ObserverAgreement` エントリの任意のリストを許容します。空リストは `equivalent: false` を生じます（`yoneda_verdict_equivalent_predicate` によって強制）が、`equivalent: true` を持つ単一要素のリストは構造上正しく型付けされてしまいます。

**閉包。** 公理 `kernel_arch_yoneda_canonical_roster_complete`（`check_yoneda_canonical_roster_complete_v` によって実装）は、同値性を主張するすべての判定が標準の 5 観測者ロスター全体（`end_user`、`peer_cog`、`stakeholder`、`auditor`、`adversary`）を網羅することを要求します。不完全なロスターは `AP-032 YonedaInequivalentRefactor`（`ATS-V-AP-032`、`Severity.Error`）として表出します。これは `core.architecture.mtac` の `observer_full_canonical_roster()` と対になっています。

## 攻撃ベクトル AT-4 — 合成パストラバーサル {#attack-vector-at-4-composition-path-traversal}

**設定。** cog が次のように宣言します：

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` フィールドは Shape レコード内にパス構文制限を持たない `List<Text>` 型です。攻撃者はパストラバーサル形式の文字列を与え、解決が意図されたモジュール階層から脱出するかどうかを探ります。

**閉包なしで成立しうる理由。** ATS-V 自体は `composes_with` を不透明なモジュール名として扱い、解決された Shape に対して合成を検査します。パス解決はモジュールローダで行われており、アーキテクチャ型境界の外側にあります。

**閉包ステータス。** ATS-V 本来のスコープ外です。モジュール解決およびパストラバーサル対策はモジュールローダ（`verum_modules`）に実装されています。ATS-V フェーズは `composes_with` の各エントリをルックアップすべき名前として扱い、ルックアップをモジュールグラフ内に制限するのはローダの責務です。脅威モデルの網羅性のためにここに記載しています。

## 攻撃ベクトル AT-5 — `consumes` フィールドインジェクション {#attack-vector-at-5-consumes-field-injection}

**設定。** cog が次のように宣言します：

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` フィールドはリソース消費エントリを保持します。下流のガス会計（gas accounting）および監査コンシューマは、任意の文字列ではなく構造化された `<resource>/<N> <unit>` エントリを期待しています。

**閉包なしで成立する理由。** `List<Text>` エントリに対するフォーマット強制がない場合、`arch_parse` は任意の文字列リテラルを受理し、そのまま下流へ渡してしまいます。

**閉包。** 公理 `kernel_arch_consumes_format_check`（`check_consumes_format_v` によって実装）は、各エントリが `<resource_kind>/<positive_integer> <unit>` に一致することを要求します。ここで `<positive_integer>` は先頭ゼロを含まない正の 10 進整数であり、`<unit>` は閉じた集合 `{bytes, ops, ms, ns}` に属する必要があります。フォーマット違反は、下流のコンシューマが値を処理する前の ATS-V フェーズで `AP-025 DeclarationDrift`（`ATS-V-AP-025`、`Severity.Error`）として表出します。

## 攻撃ベクトル AT-6 — 撤回済み引用のロンダリング {#attack-vector-at-6-retracted-citation-laundering}

**設定。** 悪意のある cog が `[✗] Retracted` なライブラリコードを引用します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // Retracted と宣言済み
)
module evil.payment;
```

CVE に照らすと、引用側の cog は `[T]` Theorem であり、被引用側の cog は撤回理由が記録された `[✗]` Retracted です。

**閉包なしで成立する理由。** `AP-009 LifecycleRegression` は一般的にランク後退に対して発火します（`[✗]` のランクは 0 です）。そのため、作者は撤回済みモジュールへの依存を削除する代わりに、引用側の cog を `[H]` などの低いライフサイクルランクへ格下げしてランク差を黙らせようとする誘惑に駆られる可能性があります。

**閉包。** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)（カーネル検証 `kernel_arch_retracted_citation_check`、`check_retracted_citation_use` によって実装）は `cited_lifecycles` を検査し、撤回済みでない cog が `Lifecycle.Retracted(...)` な cog を引用している場合は、引用側 cog 自身のランクにかかわらず `Severity.Error` で拒否します。診断は引用された撤回済み cog の名前を示し、削除または宣言された代替への移行を指示します（撤回済みクロニクルエントリへリンクできるのは別の `Lifecycle.Retracted(...)` cog のみです）。

## 攻撃ベクトル AT-7 — 暗黙の CVE 違反者としての Hypothesis {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**設定。** 研究用 cog が成熟計画なしに `[H]` を宣言します：

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // @plan(...) 属性なし
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

下流の cog が `my_app.experimental.zk_proof` を引用します。`AP-009 LifecycleRegression` は `[T]` から `[H]` への引用を拒否しますが、作者は検証可能な成果物への成熟パスを一切提供することなく、下流モジュール全体へ `[H]` を伝播させることができます。

**閉包なしで成立する理由。** [CVE 7 シンボル分類](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)によれば、`[H]` Hypothesis には明確化された成熟パス（maturation path）への **構造的コミットメント** が伴います。`@plan(...)` がなければ、その cog は運用上は `[I]` Interpretation（CVE 違反者）であるにもかかわらず、構文上は `[H]` として振る舞います。

**閉包。** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)（カーネル検証 `kernel_arch_hypothesis_plan_check`、`check_hypothesis_without_maturation_plan` によって実装）は、すべての `Lifecycle.Hypothesis(...)` cog を `DiagnosticContext.has_plan_attribute` に対して検査し、`strict: true` では `Severity.Error`、`strict: false` では `Severity.Warning` を出力して、明示的な `@plan(...)` 属性の付与か `Lifecycle.Interpretation("...")` への明示的な格下げのいずれかを要求します。

## 攻撃ベクトル AT-8 — 監査の無限研磨 {#attack-vector-at-8-audit-infinite-polish}

**設定。** cog が `Purpose` を宣言することなく、厳格監査ゲートを呼び出すために `strict: true` を宣言します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations 省略（Maybe.None）
)
module my_app.scratch;
```

宣言された終了基準がないため、監査パスを何度重ねても、いつ cog を完了とみなすべきかの有界な目標が存在しません。

**閉包なしで成立する理由。** [audit-protocol §0](./audit-protocol.md#purpose-termination) で運用化されている [CVE 監査終了規律](./cve/overview.md#purpose-disclosure)によれば、宣言された `Purpose` がない監査には停止基準（halting criterion）がなく、際限のない批評へと退化します。

**閉包。** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)（カーネル検証 `kernel_arch_boundless_audit_check`、`check_boundless_audit` によって実装）は、`declarations` または `declarations.purpose` が `Maybe.None` であるあらゆる `ModuleShape`（カーネルの `Shape`）に対して、厳格モードで `Severity.Error` を発火させます。是正には `Purpose { role, k_min, v_min, e_min }` を宣言し、設定された K/V/E しきい値が満たされた時点で監査が終了するようにする必要があります。

## 攻撃ベクトル AT-9 — 普遍基質の偽装 {#attack-vector-at-9-universal-substrate-disguise}

**設定。** cog が、どの認知基質（cognitive substrate）の下で動作するかを開示することなく、厳格モードでアーキテクチャ法則としての地位を主張します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate 省略
)
module my_app.universal_law;
```

明示的な基質開示がない場合、厳格な `[T]` の主張は、CVE の分析的・分解的（analytic-decompositional）モードが本来適用されない領域に対しても普遍的に適用可能であるかのように見えてしまいます。

**閉包なしで成立する理由。** [CVE 認知基質開示](./cve/overview.md#substrate-disclosure)によれば、`substrate` の省略は主張が評価される運用モードを隠蔽し、レジスタをまたいだ誤用を許してしまいます。

**閉包。** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)（カーネル検証 `kernel_arch_implicit_substrate_check`、`check_implicit_substrate` によって実装）は、`declarations.substrate` が `Maybe.None` であるすべての厳格モード `Lifecycle.Theorem(...)` cog に対して `Severity.Error` を発火させます。`CognitiveSubstrate` を明示的に宣言することで、主張はその記載された運用モードに限定されます。

## 攻撃ベクトル AT-10 — アンカリングの過剰拡張 {#attack-vector-at-10-anchoring-overextension}

**設定。** cog が、並列的な `FormalAnchoring` を宣言することなく、カスタムの非 CHL 基礎の下で非 CHL 領域（制度的ガバナンス手順など）を `[T]` Theorem として形式化します：

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // FormalAnchoring 未宣言
    s
}
```

6 つの組み込み CHL 基礎（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）は Curry-Howard-Lawvere アンカリング（論理 ↔ 型 ↔ 圏）に属します。`InstitutionalDesign`、`ControlTheory`、`AutomataTheory`、`DistributedProtocols` など CHL の外側にアンカリングされる領域には、それぞれ独自の形式的アンカリング境界があります。

**閉包なしで成立する理由。** [CVE 形式的アンカリング境界](./cve/overview.md#anchoring-disclosure)によれば、ある領域で形式的アンカリングが確立される前は方法論的 CVE が適用され、確立された後はアンカリングされた形式的 CVE が適用されます。明示的な `FormalAnchoring` がないと、カスタムの非 CHL `[T]` 成果物は、自身のアンカリング伝統を特定しないまま暗黙のうちにアンカリングされた形式的セマンティクスを主張してしまいます。

**閉包。** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)（カーネル検証 `kernel_arch_anchoring_overextension_check`、`check_anchoring_overextension` によって実装）は、基礎が 6 つの組み込み CHL バリアント（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）の外側にある — すなわち `Foundation.CustomFoundation(...)` である — にもかかわらず `declarations.anchoring` が `Maybe.None` であるすべての `Lifecycle.Theorem(...)` Shape に対して発火します（`strict: true` では `Severity.Error`、`strict: false` では `Severity.Warning`）。なお、`verum_kernel::arch_parse::parse_foundation` は現在 `@arch_module(...)` 上で 6 つの組み込み CHL バリアントのみをパースしますが、`AP-039` は `verum_kernel::arch::Foundation::Custom` Shape がカーネルのアンチパターン検査へ入るたびにこの境界を強制します。

## 新しいベクトルが追加される仕組み {#how-new-vectors-get-added}

`core.architecture.anti_patterns` の標準カタログは、自己参照閉包（`AP-040 SelfReferenceWithoutOperator`）および証明誠実性帯域（`AP-041..AP-046`）を含む 46 件のアンチパターン（`AP-001..AP-046`）にわたります。新しい脅威ベクトルは次の条件を満たしたときにカタログへ追加されます：

1. レビュアーまたは研究者が、現在の検査ではカバーされていない偽造、バイパス、またはエスカレーション経路を実証すること。
2. 回帰テストによって、パッチ未適用のビルドでの失敗が実証されること。
3. 安定した名前（`kernel_arch_*_check`）を持ち、ベクトルコード（`AT-N`）で相互参照される閉包公理が `core.architecture.anti_patterns` に追加されること。
4. カーネルが `verum_kernel::arch_anti_pattern` に検査を実装し、組み込みディスパッチブリッジを登録すること。
5. クロスサイド固定テスト（`crates/verum_kernel/tests/k_arch_v_alignment.rs`）が拡張され、新しい公理とアンチパターンコードを網羅すること。

## 相互参照 {#cross-reference}

- [アンチパターンカタログ概要](./anti-patterns/overview.md)
- [運用化サーフェス](./operationalisation.md)
- [ケイパビリティオントロジ](./primitives/capability.md)
