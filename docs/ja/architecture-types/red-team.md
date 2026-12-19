---
sidebar_position: 91
title: "敵対的脅威モデリング — 閉鎖された攻撃ベクトル"
description: "ATS-V アーキテクチャ型システムに対する 10 の明示的な攻撃ベクトル（サーフェス帯域 5 件 + CVE-AH 帯域 5 件）、それらを無効化する閉包公理、およびカタログの背後にある敵対的脅威モデリング規律。"
slug: "/ja/docs/architecture-types/red-team"
locale: "ja"
canonicalId: "architecture-types/red-team"
canonicalSha256: "8c1d3a283997d97c"
---

# 敵対的脅威モデリング — 閉鎖された攻撃ベクトル {#adversarial-threat-modelling-closed-attack-vectors}

誠実なミスを捕捉する型システムは、必要ではありますが十分ではありません。
`@arch_module(...)` 宣言を記述する攻撃者は、どの検査が表面構文のみで決定可能で、
どれがカーネル状態に依存し、どれが暗黙のうちに欠落しているかという境界を探索します。
このページでは、ATS-V に対する 10 の標準攻撃ベクトル — 標準サーフェスに対する 5 つ（AT-1..AT-5）および
[CVE アーキテクチャ](./cve/overview.md)の基盤概念に対する 5 つ（AT-6..AT-10）— と、
それらを無効化する閉包公理、さらに新しいベクトルを列挙するために用いられる脅威モデリング規律を文書化します。

## 攻撃ベクトル AT-1 — ケイパビリティオントロジの偽造 {#attack-vector-at-1-capability-ontology-forgery}

**設定。** 悪意のある cog が次のように宣言します：

```verum
@arch_module(
    exposes: [
        Capability.Custom {
            tag: "admin",
            schema: CapabilitySchema {
                description: "admin access",
                transfers_privilege: true,
                subsumed_by: [],
            },
        },
    ],
)
module evil.cog;
```

インラインの `transfers_privilege: true` という主張がそのまま通ると、下流の cog
が信用して受け入れてしまう高権限ケイパビリティが捏造されることになります。

**閉包なしで成立する理由。** カーネルパーサは cog ソースがフィールドを省略した場合に保守的なデフォルト値でスキーマを埋めますが、
どのレジストリに対しても `tag` を検証しません。`B.requires ⊆ A.exposes`
の検査はタグの文字列一致で実行されるため、`requires: [Capability.Custom { tag: "admin", ... }]`
を持つ下流の cog は問題なく合成されてしまいます。

**閉包。** `core.architecture.anti_patterns` にある公理
`kernel_arch_capability_ontology_check` は、Custom タグ付きケイパビリティのすべてが
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`（または
`@arch_corpus(...)` で宣言されたコーパス拡張レジストリ）に登録されていることを要求します。
未登録のタグは、合成検査が実行される前の ATS-V フェーズでエラーを発生させます。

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

`[T]` Theorem ステータスは、すべてのレビュアーおよびこの cog を引用するすべての cog
に対して「完全に証明済みで、基盤的である」と伝えます（AP-009 は Theorem
を最高ランクとして扱うため、下位ランクの cog はこれに安全に依存できます）。

**閉包なしで成立する理由。** AP-010 `CveIncomplete` は `strict = true`
の場合にのみ発火します。ソフトモードでは、欠落した CVE 軸は警告に格下げされ、cog
は監査を通過します。ソフトモードの警告に注意を払わないレビュアーは、`[T]`
の主張がついたグリーンのビルドを見て、その成果物が基盤的であると結論づけてしまいます。
しかし、構成的証人（Constructive witness）、検証可能戦略（Verifiable strategy）、
実行可能成果物（Executable artefact）という 3 つの CVE 軸こそが Theorem
を基盤的なものにしている中身そのものであり、それらが欠如していれば `[T]`
という主張には裏付けがないことになります。

**閉包。** 公理 `kernel_arch_theorem_cve_required` は、完全な CVE
閉包トリプルを欠くあらゆる `Lifecycle.Theorem(...)` 宣言に対して、`strict`
フラグにかかわらず `CveIncomplete` を `Severity.Error` に引き上げます。
「Theorem は定義上 CVE+ を含意する」というセマンティックな制約が、厳格性トグルに優先します。

## 攻撃ベクトル AT-3 — 米田同値の偽造 {#attack-vector-at-3-yoneda-equivalence-forgery}

**設定。** cog が、精選された単一の一致に基づいて 2 つの Shape が同値であると主張する米田判定（Yoneda verdict）を提出します：

```verum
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
```

Auditor 観測者は *完全な* Shape を射影するため、その一致は構造的に強力です —
最も厳格な観測者が同意したのだから、他の観測者も同意するはずでしょうか？
必ずしもそうとは限りません。周到なリファクタリングを行えば、Auditor には同じフィールドを見せつつ、
EndUser 観測者には異なる exposes リストを見せたり、Adversary
観測者には異なる攻撃対象領域を見せたりするように cog を再構成できます。

**閉包なしで成立する理由。** `YonedaVerdict` 型は、`agreements`
リストに観測者の任意の部分集合を含めることを許します。空リストは `equivalent: false`
を生じますが（既存の拒否公理）、`equivalent: true` を持つ単一要素のリストは構造上許容されてしまいます。

**閉包。** 公理 `kernel_arch_yoneda_canonical_roster_complete` は、`agreements`
リストが標準の 5 観測者ロスター全体（EndUser、PeerCog、Stakeholder、Auditor、Adversary）
を網羅することを要求します。部分的な一致では同値性を捏造できず、判定は *すべての*
観測者が照会されたときにのみ拘束力を持ちます。これは、権威あるリストを返す
`observer_full_canonical_roster()` ヘルパと対になっています。

## 攻撃ベクトル AT-4 — 合成パストラバーサル {#attack-vector-at-4-composition-path-traversal}

**設定。** cog が次のように宣言します：

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` フィールドは内部構造の検証がない `List<Text>` です。
攻撃者はパストラバーサル形式の文字列を与え、リゾルバが意図されたモジュール階層の外側へそれをたどることを期待します。

**閉包なしで成立しうる理由。** ATS-V 自体は `composes_with` を不透明な識別子としてのみ扱い、
解決された Shape に対して `composition_check` を実行します。パス解決はモジュールローダで行われており、
アーキテクチャ型境界の外側にあります。

**閉包ステータス。** ATS-V 本来のスコープ外です。モジュール解決およびパストラバーサル対策はモジュールローダ（`verum_modules`）
に実装されています。ATS-V フェーズは `composes_with` の各エントリをルックアップすべき名前として扱い、
そのルックアップがモジュールグラフ内に制限されるかどうかはローダの責務です。
脅威モデルの網羅性のためにここに記載しています。

## 攻撃ベクトル AT-5 — `consumes` フィールドインジェクション {#attack-vector-at-5-consumes-field-injection}

**設定。** cog が次のように宣言します：

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` フィールドは自由形式であり、あらゆる文字列が通過します。
下流のガス会計（gas-accounting）コードはこれらの文字列から `<resource>/<N> <unit>` パターンをパースし、
診断メッセージ、監査レポート、あるいは将来の SQL ベース分析にそれらを連結する可能性があります。

**閉包なしで成立する理由。** 自由形式の `Text` フィールドに対するフォーマット強制がありません。
`arch_parse` のパーサは各エントリを不透明な文字列として扱います。

**閉包。** 公理 `kernel_arch_consumes_format_check` は、各エントリが標準パターン
`<resource_kind>/<positive_integer> <unit>` に一致し、かつ単位が閉じた集合
`{bytes, ops, ms, ns}` に属することを要求します。フォーマット違反は、下流のコンシューマが値を見る前の
ATS-V フェーズで AP-025 `DeclarationDrift` として検出されます。

## 攻撃ベクトル AT-6 — 撤回済み引用のロンダリング {#attack-vector-at-6-retracted-citation-laundering}

**設定。** 悪意のある cog が `[✗] Retracted` なライブラリコードを引用します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // "weak primitive" という理由で Retracted と宣言済み
)
module evil.payment;
```

CVE に照らすと、引用側の cog は `[T]` Theorem であり、被引用側の cog は
「weak primitive — deprecated by NIST SP 800-131A」という明示的な理由を伴う `[✗]` Retracted です。
素朴な `LifecycleRegression` 検査は通過してしまう可能性があります：`[T]`
はアクティブなランク半順序集合に存在しなくなったライフサイクルを持つ cog を引用しています。

**閉包なしで成立する理由。** AP-009 LifecycleRegression は一般的なランク後退に対して発火し、
`[✗]` はランク 0 であるためランク検査自体は発火しますが、その診断は基盤的な内容である
**撤回理由（retraction reason）** を具体的には表示しません。レビュアーは「ランク後退」とだけ見て、
引用を取り除く代わりに引用側の cog を `[H]` に格下げすることで修正しようとし、
脆弱なプリミティブを宣言された仮説の中に伝播させてしまう可能性があります。

**閉包。** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
は引用側のランクにかかわらず `[✗]` の引用に対して特異的に発火し、診断に撤回理由をそのまま表示します。
カーネル検証（kernel-discharge） `kernel_arch_retracted_citation_check` はすべての
`composes_with` エッジを列挙し、引用側 cog 自体が低ランクであっても `Lifecycle::Retracted{ .. }`
に対して拒否します — 撤回理由は常に判断の根拠として扱われるべきだからです。

## 攻撃ベクトル AT-7 — 暗黙の CVE 違反者としての Hypothesis {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**設定。** 研究用 cog が成熟計画なしに `[H]` を宣言します：

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // @plan(...) 属性なし
)
module my_app.experimental.zk_proof;

public fn prove(...) -> ZkProof { ... }
```

下流の cog が `my_app.experimental.zk_proof` を引用します。`LifecycleRegression` 検査が発火します（`[T]` から `[H]`
への参照はランク後退であるため）が、作者は引用側の cog も `[H]` と宣言することでこれを「修正」します。
こうして `[H]` cog の連鎖が、検証可能な成果物を一切生み出さないまま伝播していきます。

**閉包なしで成立する理由。** [CVE 7 シンボル分類](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)によれば、
`[H]` Hypothesis には明確化された成熟パス（maturation path）への **構造的コミットメント** が伴います。
`@plan(...)` がなければ、その cog は運用上は `[I]` Interpretation（CVE 違反者）であるにもかかわらず、
構文上は `[H]` として振る舞います。計画のない `[H]` の連鎖は、静かな CVE 崩壊です。

**閉包。** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
は `@plan(...)` 属性のないすべての `[H]` cog に対して発火し、明示的な計画を記述するか、明示的に
`Lifecycle::Interpretation { reason: "..." }` へ格下げするかのいずれかを強制します。

## 攻撃ベクトル AT-8 — 監査の無限研磨 {#attack-vector-at-8-audit-infinite-polish}

**設定。** テスト用 cog が監査ゲートを呼び出すために `strict: true` を宣言していますが、目的（purpose）を提供していません：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    // declarations なし / declarations: None
)
module my_app.scratch;
```

監査を実行するたびに「K 軸は完全に閉じているか？」と問いかけられ、検査のたびに改善点が見つかり、
監査が繰り返し呼び出され、チームは監査時間をビルド時間として扱うようになり、cog は決して完了しません。
CI ゲートは、監査が呼び出されたものの（宣言された終了基準がないため）具体的な失敗を報告しないという理由だけで、
ビルドをグリーンと判定してしまいます。

**閉包なしで成立する理由。** [audit-protocol §0](./audit-protocol.md#purpose-termination)
で運用化されている [CVE 監査終了規律](./cve/overview.md#purpose-disclosure)によれば、
宣言された `Purpose` がない場合、監査には停止基準（halting criterion）がありません。
プロトコルは監査から果てしない批評へと退化します。

**閉包。** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
は、宣言された `Purpose` を持たない厳格モードのあらゆる Shape に対して発火します。
是正措置として、cog にその役割と K/V/E しきい値を宣言させることで、構成がしきい値を満たした時点で監査が完了するようになります。

## 攻撃ベクトル AT-9 — 普遍基質の偽装 {#attack-vector-at-9-universal-substrate-disguise}

**設定。** cog が、どの認知基質（cognitive substrate）の下で動作するかを開示することなく、アーキテクチャ法則としての地位を主張します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    // declarations.substrate なし
)
module my_app.universal_law;
```

cog のドキュメントには「すべての成果物はこの性質を満たさなければならない」と書かれています — 明示的な基質開示なしに、
分析的・分解的（analytic-decompositional）、全体的・関係的（holistic-relational）、
行為中心的（action-centric）、および伝統伝承的（tradition-transmitting）な領域すべてに対して
同時に適用可能性を主張する全称量化された文章です。[CVE 認知基質開示](./cve/overview.md#substrate-disclosure)によれば、
これはレジスタ衝突です。CVE は分析的・分解的基質に適用されるものであり、代替基質には独自の評価基準があります。

**閉包なしで成立する理由。** 明示的な基質開示がない場合、読者は CVE
が本来動作しない全体的・関係的領域（ネットワークの成熟度、生きた伝統）の内部でその普遍的主張を適用してしまい、
決定的であるかのように読める一方で、その基質が検証していないレジスタに依拠した監査成果物を生み出してしまう可能性があります。

**閉包。** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
は、`Shape.declarations` に substrate が省略されているすべての厳格モード `[T]` cog に対して発火します。
代替基質には明示的な宣言が求められ、これによりアーキテクチャ法則の主張は宣言された基質に限定され、
普遍性の範囲が監査可能になります。

## 攻撃ベクトル AT-10 — アンカリングの過剰拡張 {#attack-vector-at-10-anchoring-overextension}

**設定。** cog が、デフォルトの ZFC + 2-inacc 基礎の下で制度的プロトコルを `[T]` Theorem として形式化します：

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,  // CHL 領域のデフォルト
    // declarations.anchoring なし
)
module org.governance.voting_protocol;
```

cog の本体はマルチステークホルダの投票手順を記述しています — これは
[CVE 形式的アンカリング境界](./cve/overview.md#anchoring-disclosure)が CHL アンカリング（論理 ↔ 型 ↔ 圏）ではなく
**InstitutionalDesign** アンカリング（規範構造 ↔ 意思決定手順 ↔ 安定した実践）に位置づける領域です。
デフォルトの ZFC 基礎は、その投票プロトコルが実際には属していない「アンカリングされた形式的 CVE」セマンティクスを提供するため、
その `Theorem` 主張は満たすことのできない CHL セマンティクスを継承してしまいます。

**閉包なしで成立する理由。** [CVE 形式的アンカリング境界](./cve/overview.md#anchoring-disclosure)によれば、
並列的なアンカリングは形式化の異なる段階に存在します。ある領域で形式的アンカリングが確立される前は方法論的 CVE が適用され、
確立された後はアンカリングされた形式的 CVE が適用されます。明示的な `FormalAnchoring` がないと、
非 CHL 領域が暗黙のうちに CHL セマンティクスを継承してしまいます。

**閉包。** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
は、基礎が CHL 領域 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}` の外にある（または基礎が
`CustomFoundation { ... }` である）にもかかわらず `FormalAnchoring` が宣言されていない `[T]` cog
に対して発火します。是正措置として、cog に自身のアンカリング伝統を明示的に宣言させることで、
成果物を適切な「方法論的」対「アンカリングされた形式的」レジームに位置づけます。

## 新しいベクトルが追加される仕組み {#how-new-vectors-get-added}

脅威モデルはリリースサイクルごとに見直されます。次の条件を満たすと、新しいベクトルがカタログに追加されます：

1. レビュアーまたは外部の研究者が、現在のカタログでカバーされていない偽造、バイパス、
   またはエスカレーション経路を実証すること。
2. チームが、パッチ未適用のビルドでの失敗を実証する回帰テストを書くこと。
3. 安定した名前（検査には `kernel_arch_*_check`、相互参照には `AT-N` 文字コード）
   を持つ閉包公理が `core.architecture.anti_patterns` に追加されること。
4. カーネル側が検査を実装し、Verum 側の公理がブリッジを宣言すること。
5. 固定テスト（pin test）が新しい公理名で拡張され、
   アーキテクチャ型チェッカーの終了基準に新しいブリッジが含まれること。

したがって、上記のカタログは出荷されている閉包の **下限** であり、リリースごとにさらに追加される可能性があります。

## 相互参照 {#cross-reference}

- [アンチパターンカタログ概要](./anti-patterns/overview.md)
- [運用化サーフェス](./operationalisation.md)
- [ケイパビリティオントロジ](./primitives/capability.md)
