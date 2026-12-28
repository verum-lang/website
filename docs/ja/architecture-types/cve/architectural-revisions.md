---
sidebar_position: 7
title: "CVE — アーキテクチャ改訂年代記"
description: "§20.4 自己適用の年代記 — 批判のもとで CVE アーキテクチャ仕様がどのように進化し、欠陥がどのように登録され、スコープに応じて L4 または L2 に改訂が反映されるかを解説します。"
slug: "/ja/docs/architecture-types/cve/architectural-revisions"
locale: "ja"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — アーキテクチャ改訂年代記 {#cve-architectural-revisions-chronicle}

## 文書 CVE 自己適用 {#document-cve-declarations}

このページは構成上 L4 自己適用的です。すなわち、CVE-L4 アーキテクチャ法則が進化する手順を文書化しており、その手順はこの文書自体にも作用します。

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // every defect record carries §3 schema
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`：`[T]` 定理（この年代記自身の §1 が年代記成果物の CVE 閉包を証明しています — 下記の §1 を参照）。この文書**自体が**、それ自身の作用素のもとでの不動点であるため、`self_reference` 宣言は非 `Maybe.None` です。

明示的な改訂メカニズムを持たない CVE-L4 アーキテクチャ法則は、ホストとなる知識体系が進化する速度で教条化してしまいます。硬直化を防ぐため、CVE アーキテクチャは CVE-L4 に**明示的な改訂手順**を備えています。これは CVE-L5 の監査年代記（[7 層構造](./seven-layers.md)に準拠）と対称ですが、アーキテクチャ法則そのものに作用する点が異なります。欠陥はアーキテクチャに対して登録され、種別ごとに分類され、適切な階層（stratum）で解決されます。

- **L4 改訂（L4-revision）** — アーキテクチャ法則自体を修正します（節の書き換え、明確化のためのプリミティブの追加、軸の再定義）。
- **L2 精緻化（L2-refinement）** — アーキテクチャ法則には触れずに適用の方法論レイヤーを精緻化します（アンチパターン検査、カーネル検証、クロスサイド・ピンの追加、ある軸に対するドメイン固有基準の精緻化）。

このページでは、年代記の構造、それを運用化する Verum 側の `ArchitecturalDefect` レコード、最初の改訂における自己適用（旧アーキテクチャの 7 つの欠陥すべてを L4 で解決 — 下記の §4 を参照）、および第 2 の改訂（§16 分節衛生を型付き宣言プロパティとして運用化し、[オープン不変条件 4](#open-invariant-4) を閉じた経緯 — 下記の §7 を参照）について解説します。

## 1. CVE 閉包成果物としての年代記 {#1-the-chronicle-as-a-cve-closed-artefact}

アーキテクチャ改訂年代記それ自体が CVE 閉包の対象となります。

- **K（構成可能 / Constructive）** — レコード形式が完全に規定されており（下記の §3 を参照）、Verum 側の `ArchitecturalDefect` レコードにミラーリングされています。
- **V（検証可能 / Verifiable）** — 登録されるすべての改訂は、アーキテクチャ法則の自己監査における 3 つの基幹基準に対して検証されます。
  1. **生産性（Productivity）。** その原則を適用することで CVE 監査に合格する成果物が得られるか。CVE に従って構築されたコーパスが体系的に `[T]` 成熟成果物を生み出すなら、その原則は生産性を実証していることになります。CVE への忠誠を謳うシステムが `[I]` 違反者で満たされるなら、原則が実際に適用されていないか、仕様の記述が不適切であることになります。
  2. **批判に対する反脆弱性（Antifragility under critique）。** この年代記に記録される一連の独立した監査および反証の試みは、アーキテクチャの基幹部分を破壊することなく、不変のまま保つかもしくは精緻化するものでなければなりません。批判のたびに主要部分が破壊されるなら、その原則は不安定です。
  3. **階層化の最小性（Minimality of stratification）。** 7 つの層と 3 つの軸は、層間の漏れ（inter-layer leaks）なしに成果物を明確に分離できなければなりません。欠陥が体系的に単一の層へ局所化できない場合、原則には冗長なカテゴリまたは欠落したカテゴリが含まれています。
- **E（実行可能 / Executable）** — 解決手順は L3 メタ方法論ディスパッチを通じて実行可能です。L4 改訂と分類された欠陥はアーキテクチャ法則を修正し、L2 精緻化と分類された欠陥は L4 に触れずに方法論レイヤーを修正します。Verum 側の [`AntiPatternCode` ロスター](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)（`core.architecture.anti_patterns.AntiPatternCode`）と [`ArchitecturalDefect` レコード](#defect-record)（`core.architecture.types.ArchitecturalDefect`）により、この手順は機械処理可能になっています。

これによりアーキテクチャ法則の再帰が閉じられます。すなわち、その進化は外部の権威に訴えることなく、それ自身によって統治されます。

アーキテクチャ法則の検証は、オブジェクトレベルの定理の検証とは異なる階層（stratum）に属します。オブジェクトレベルの主張（定理、プログラム、法令）は完全な CVE⁺ 閉包の対象です。これに対して、他の成果物の閉包を測定する際の**基準となる**法則であるアーキテクチャ法則は、形式的検証ではなく**運用的検証（operational verification）** — すなわち上記の基準 1〜3 — の対象となります。これは例外や抜け穴ではなく、アーキテクチャをそれ自身の層（L4）に正しく**自己局所化（self-localisation）**したものです。L4 の内部では、運用上の生産性、ツール不変性、成熟したシステムを生成する能力といった異なる成熟度基準が適用されます。CVE アーキテクチャはこれらの基準を満たしています。

このような運用的検証はアーキテクチャ法則において典型的なものです（たとえば ISO/IEC/IEEE 15288 は定理ではなく産業上の実践によって検証されます）。十分に豊かなメタ圏において CVE を L0 定理として将来形式化することも可能です（知識成果物の圏の間の射に関する圏論的命題）。そのような形式化は、元のシステムにおける L4 の役割を取り消すことなく、より豊かなシステムにおいて CVE を L4 から L0 へと引き上げることになります。これは典型的なパターンです。あるシステムのメタ主張が、より豊かなシステムにおいてはオブジェクトになるのです。

## 2. 欠陥種別の分類 {#defect-kinds}

登録されるすべての欠陥は、4 つの正規種別（`core.architecture.types.DefectKind` / `verum_kernel::arch::DefectKind`）のうちの 1 つを持ちます。

| 種別 | バリアント | セマンティクス |
|---|---|---|
| **誤った拒絶（False rejection）** | `DefectKind.FalseRejection` | 実践において成熟し持続可能であることが示されている成果物を、原則が体系的に拒絶します。原則の述語が厳しすぎる証拠です。 |
| **誤った受容（False acceptance）** | `DefectKind.FalseAcceptance` | 後に不安定であることが判明した成果物を、原則が体系的に成熟状態へと受け入れてしまいます。原則の述語が緩すぎる証拠です。 |
| **層間漏れ（Inter-layer leak）** | `DefectKind.InterLayerLeak` | 7 層構造の単一の層に局所化できない欠陥 — 現在の階層化が粗すぎる、細かすぎる、あるいは誤って分割されている証拠です。 |
| **その他（Other）** | `DefectKind.OtherDefect(reason)` | 3 つの正規種別に収まらない欠陥；トリアージ用の自由記述を保持します。 |

種別によって解決パスが決まります。誤った拒絶および誤った受容の欠陥は通常 L4 で解決され（述語が誤っているため）、層間漏れの欠陥は通常 L2 で解決されますが（方法論レイヤーによる層境界の解釈が誤っているため）、階層化自体の見直しが必要な場合は L4 にエスカレートすることがあります。

## 3. `ArchitecturalDefect` レコード {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // brief identifier
    arch_version: Text,          // architecture version filed against
    submitted_on: Text,          // absolute date (ISO format)
    submitter: Text,             // submitter identifier
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // pointer to a concrete artefact
                                 // demonstrating the defect
    application_context: Text,   // domain and task in which the
                                 // defect manifested
    observed_result: Text,       // what happened
    expected_result: Text,       // what would have been correct
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Rust 側のミラーは `verum_kernel::arch::ArchitecturalDefect` であり、`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_architectural_defect_format` によってピン留めされています。

## 4. 第 1 回年代記エントリ — 自己適用 {#first-entry}

アーキテクチャ自身の改訂手順が、最初にアーキテクチャ自体に対して適用されました。旧版（v0.3）に対して 7 つの欠陥が登録され、この年代記を通じて解決された結果、v0.4 が生み出されました。規律を例示するため、第 1 の欠陥は完全なレコード形式で記載し、残りの 6 つは簡略形式で記載します（いずれの場合も、上記の §3 に従った完全なレコードフィールドは簡略化された記述から復元可能です）。

### 欠陥 1 — E 軸上の意味的曖昧さ {#defect-1-semantic-blur-on-the-e-axis}

**レコード（CVE-L4）。**

| フィールド | 値 |
|---|---|
| **簡潔名** | E 軸上の意味的曖昧さ |
| **アーキテクチャバージョン** | v0.3 |
| **種別** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **証人成果物** | 旧版の §2.3；意味を区別せずに用いられた裸の表現「working representation」 |
| **適用コンテキスト** | 過去の実行履歴はあるが、再デプロイのための現在の構造的準備が整っていないプログラムに対する CVE 監査 |
| **観測結果** | 過去の実行を理由に成果物が「E 閉包」ステータスを獲得した一方、現在の形式ではデプロイ不可能であり — 形式的な E 軸が実際の運用状態を反映していなかった |
| **期待結果** | E 軸は、現在の実行という事実および過去の使用の年代記とは区別される、**デプロイのための構造的準備性（structural readiness for deployment）**を要求する |
| **提案された解決策** | `Resolution.L4Revision` — 明示的な 3 意味の曖昧性解消を導入し、E の正規の解釈として `StructuralReadiness` を固定する |
| **着地した解決策** | `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle` を区別する新しい節を追加；原則の声明、決定規則、監査レコード形式、主要結果への伝播；両サイドでの新しい型 `ExecutabilitySense`；健全性ピン `executability_sense_canonical_unique` により単一の正規解釈を強制；監査時にこれら 3 つの意味が暗黙に混同されないことを保証 |

**運用化（CVE-L0）。**

- `core/architecture/types.vr` における 3 つのバリアントを持つ [`ExecutabilitySense`](./three-axes.md#three-senses) 列挙型；
- `core/architecture/types.vr` の健全性ピン `executability_sense_canonical_unique`；
- `core/architecture/types.vr` の `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` フィールド；
- 監査レコード形式に `e_sense` を明示的に保持。

### 欠陥 2 — 監査終了条件の欠如 {#defect-2-audit-termination-missing}

**レコード（CVE-L4）。**

**種別。** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — 運用上の要素の欠落。

**証人。** 旧版 §3.3 の決定規則は、欠陥のある成果物に対して取るべき処置（補充、格下げ、削除）を定めていたものの、監査手順自体を終了するための基準を持っていませんでした。

**観測結果。** CVE 監査が停止点のない永続的な手直しへと陥りました — これはアンチパターン*際限なき監査（boundless audit）*です。

**解決策。** `Resolution.L4Revision` — [宣言された目的による監査終了基準](./overview.md#purpose-disclosure)を明示的に導入します。成果物の構成が `Purpose` で宣言された閾値を満たしたときに監査は終了します。監査レコード形式には `Purpose` および `audit_complete?` フィールドが追加され、決定規則は目的が満たされた場合には 3 つの処置のいずれも適用されないこと（[第 4 の解決策](./seven-configurations.md#deciding-rule)：変更なしの保持）を明確化しています。

**運用化（CVE-L0）。**

- `core/architecture/types.vr` および `crates/verum_kernel/src/arch.rs` への新しい型 `Purpose`、`CveThresholdK`、`CveThresholdV`、`CveThresholdE` の導入；
- `core/architecture/types.vr` の `ShapeDeclarations.purpose: Maybe<Purpose>` フィールド；
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) は、宣言された `Purpose` を持たない任意の `strict: true` cog に対して `Error` 重大度で発火 — `crates/verum_kernel/src/arch_anti_pattern.rs` の述語 `check_boundless_audit`（現在は `d.purpose.is_some()` を検査します。`k_min`/`v_min`/`e_min` はパースされ、下流の監査コンシューマ向けに `ShapeDeclarations` に格納されます）。

### 欠陥 3 — 暗黙の認知方法論的普遍主義 {#defect-3-implicit-cognitive-methodological-universalism}

**レコード（CVE-L4）。**

**種別。** `DefectKind.FalseRejection` — 分析的分節可能性（analytical articulability）の領域を超えたゾーン（熟達者の生きられた経験、固有の様式、全体的・関係的実践など）における成熟した成果物を、原則が体系的に拒絶していました。

**証人。** 旧版の §1 は自身の基盤（substrate）を宣言しておらず、境界のない普遍的・中立的な装置であるかのように提示されていました。

**観測結果。** 分節不可能な熟達領域にある成果物は、それ自身の基盤においては成熟している（CVE の分析的・分解的手法とは異なる成熟度判定様式を持つ）にもかかわらず、形式的には `[I]` 違反者として分類されていました。

**解決策。** `Resolution.L4Revision` — [分析的・分解的基盤](./overview.md#substrate-disclosure)を明示的に宣言し、代替的な基盤の対等性を認め、CVE ゾーンをあらゆる成果物の*分節可能な輪郭（articulable contour）*へと限定し、[CVE ゾーン対 CVE ゾーン外](./overview.md#cve-zone)の境界を明確化します。

**運用化（CVE-L0）。**

- `core/architecture/types.vr` および `crates/verum_kernel/src/arch.rs` における 4 つのバリアント（`AnalyticDecompositional`、`HolisticRelational`、`ActionCentric`、`TraditionTransmitting`）を持つ新しい型 `CognitiveSubstrate`；
- `core/architecture/types.vr` の `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` フィールド；
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) は、宣言された基盤を持たない厳格モードの `[T]` cog に対して `Error` 重大度で発火 — `crates/verum_kernel/src/arch_anti_pattern.rs` の述語 `check_implicit_substrate`。

### 欠陥 4 — カリー＝ハワード＝ローヴェアの過剰外挿 {#defect-4-curry-howard-lawvere-over-extrapolation}

**レコード（CVE-L4）。**

**種別。** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`。

**証人。** 旧版の §4 は「形式的基盤（Formal base）」と題されており（「アンカリング（anchoring）」ではなく）、複数の並立するアンカリングの中で最も発展したものの 1 つではなく、CHL が CVE の普遍的なアンカリングであるかのように示唆していました。

**観測結果。** CHL による形式化を持たないドメイン（制御理論、分散プロトコル、制度設計）が、満たし得ない CHL セマンティクスを暗黙に継承してしまい、それらのドメイン固有のアンカリングが認識されないままになっていました。

**解決策。** `Resolution.L4Revision` — §4 を「形式的アンカリング（Formal anchoring）」に改題し、並立するドメインアンカリング（オートマトン理論、制御理論、分散プロトコル、関数型システム、制度設計）を扱う §4.5 を追加し、*方法論的 CVE*（形式的アンカリング以前）と*アンカー済み形式的 CVE*（以後）を区別します。

**運用化（CVE-L0）。**

- `core/architecture/types.vr` および `crates/verum_kernel/src/arch.rs` における 7 つのバリアントを持つ新しい型 `FormalAnchoring`；
- `core/architecture/types.vr` の `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` フィールド；
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) は、非 CHL 基礎（`CustomFoundation`）のもとで宣言されたアンカリングを持たない任意の `[T]` cog に対して発火（厳格モードでは `Error`、それ以外は `Warning`） — `crates/verum_kernel/src/arch_anti_pattern.rs` の述語 `check_anchoring_overextension`。

### 欠陥 5 — 文化的に特定の系譜 {#defect-5-culturally-particular-lineage}

**レコード（CVE-L4）。**

**種別。** `DefectKind.FalseRejection` — 厳密な知識作業における成熟した並立的伝統が引用されていないこと。

**証人。** 旧版の §19 は、自身の文化的局所性を宣言することなく西洋の 5 つの基礎的系譜を列挙していました。

**観測結果。** 並立する伝統（古典インドのニヤーヤ学派、中世イスラムのカラーム／ウスール・アル＝フィクフ、中国の成文法典化、中観派／ディグナーガ＝ダルマキールティを通じた仏教的概念分析、ヘレニズム期の三段論法）が、あたかも存在しないか劣っているかのように系譜から黙殺されていました。

**解決策。** `Resolution.L4Revision` — この選択を嗜好ではなく*現在の形式的準備状況*（CHL が結晶化した西洋の数理・工学的系譜）の事実確認として位置づけ、[並立する伝統](./overview.md#lineage-boundary)を未解決の研究方向として登録し、西洋の唯一性を**主張せず**、並立するアンカリングの形式化が成熟するにつれてそれらを歓迎することを明記します。

**運用化（CVE-L0）。**

- [系譜の境界に関する節](./overview.md#lineage-boundary)がこの選択と開かれた方向性を文書化；
- `FormalAnchoring.CustomAnchoring(name)` バリアント（`core/architecture/types.vr`、`verum_kernel::arch::FormalAnchoring::CustomAnchoring` にミラーリング）が、あらゆる伝統からのユーザー登録アンカリングをサポート。

### 欠陥 6 — 階層化の教条化 {#defect-6-stratification-dogma}

**レコード（CVE-L4）。**

**種別。** `DefectKind.OtherDefect("operational choice presented as necessity")`。

**証人。** 旧版の §6 は 7 つの層を「最小集合（the minimal set）」と呼んでおり、これが唯一の正しい階層化であるかのように示唆していました。

**観測結果。** より粗い、あるいはより細かい階層化が検討されることなく却下され、層の数を改訂することが許容されるとは考えられていませんでした。

**解決策。** `Resolution.L4Revision` — 体系的な観察によって層間の漏れやツールの重複が示された際には、まさにこの年代記を通じて改訂する明示的な可能性を備えた**作業集合（working set）**として 7 つの層を再定式化します。この選択が教条的ではなく運用上のものであることを明示します。

**運用化（CVE-L0）。**

- [7 層構造の導入](./seven-layers.md)が、この階層化を作業集合として位置づけ；
- この年代記が、妥当な場合に層の数を改訂するための正規メカニズムとなります。

### 欠陥 7 — 将来実践の仕様に対する予測的過剰投資 {#defect-7-predictive-over-investment-in-future-practices-specification}

**レコード（CVE-L4）。**

**種別。** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`。

**証人。** 旧版の §21 は直説法（「AGI X は CVE 閉包 Y を必要とする」）を用いており、CVE の妥当性を特定のシナリオの実現に結びつけてしまっていました。

**観測結果。** 将来の実践についての議論が予測として読まれてしまい、あるシナリオが実現しなかった場合に CVE の適用可能性自体が損なわれるように見えていました。

**解決策。** `Resolution.L4Revision` — §21 を**条件法**に書き換えます：「ドメイン X が出現するならば、その CVE 閉包は Y を要求する」。この仕様は、当該分野が存在するようになるという予測ではなく、まだ存在しない分野に対して*何が要求されるか*についての方法論的 L3 命題として位置づけられます。

**運用化（CVE-L0）。** 型システムレベルではなし — 条件法の規律は仕様に対する記述規約であり、ユーザーコード上の検査可能な述語ではありません。下記の §7 において[オープン不変条件 6](#finding-r6) として追跡されています。

### 第 1 回改訂の総括判定 {#summary-verdict-of-the-first-revision}

7 つの欠陥はすべて **L4（アーキテクチャ改訂）** で解決されました — それらは特定のドメインにおける適用の方法論ではなく、アーキテクチャ法則自体に関わるものだったためです。**基幹構造（load-bearing core）** — K/V/E 三つ組閉包、7 層構造、監査プロトコル、ステータス分類体系 — は変更されずに維持されました。この改訂は文書の**明示的な自己認識を拡張**しました。

- 自身の認知基盤（分析的・分解的）；
- 形式的アンカリングの境界（代表例としての CHL、並立するアンカリングの承認）；
- 系譜の文化的局所性（嗜好ではなく事実確認としての西洋数理・工学系譜）；
- 階層化の運用性（作業集合としての 7 つの層）；
- 監査の終了基準（宣言された目的）；
- 予見的仕様の条件法的ステータス。

コアは作り直されませんでした。これは、アーキテクチャ自身の素材に対してアーキテクチャ改訂年代記が機能していることを示す**初の公開実証** — すなわち記述としての L4 自己適用から、観測可能な行為としての L4 自己適用への移行です。

これら 7 つの欠陥修正の Verum 側における運用化は、2 つの層に配置されています。

- **型システム層** — `core/architecture/types.vr` の型（`crates/verum_kernel/src/arch.rs` にミラーリング）：`ExecutabilitySense`、`CognitiveSubstrate`、`FormalAnchoring`、`CveThresholdK`、`CveThresholdV`、`CveThresholdE`、`Purpose`、`ArchitecturalDefect`、`DefectKind`、`Resolution`。
- **アンチパターン層** — 目的・基盤・アンカリング開示に関する正規 46 パターンロスターのエントリ `AP-037`、`AP-038`、`AP-039`（引用・仮説・解釈・観測者なりすまし衛生は `AP-033`..`AP-036` がカバーし、`AP-040` は下記 §7 のオープン不変条件 4 を閉じます）。

## 5. 新しい欠陥の登録方法 {#5-how-a-new-defect-gets-registered}

手順は仕様 §20.4 を反映しています。

1. **観察（Observe）。** レビュアーまたは外部研究者が、アーキテクチャの原則について (a) 実践で成熟が示されている成果物を体系的に拒絶する、(b) 後に不安定と判明した成果物を成熟状態として受け入れてしまう、または (c) 現在の階層化で解決されない層間漏れを生み出す事例を実証します。
2. **文書化（Document）。** 証人成果物、適用コンテキスト、観測結果、期待結果を添えて `ArchitecturalDefect` レコードに記入します。
3. **トリアージ（Triage）。** L3 メタ方法論レビューが欠陥を分類します：問題はアーキテクチャ法則自体にあるのか（L4 改訂が必要）、それともその適用の方法論にあるのか（L2 精緻化で十分）？ `proposed_resolution` フィールドが判定結果を保持します。
4. **解決（Resolve）。** L4 改訂はアーキテクチャ文書の新しい公開版に着地します。L2 精緻化は、仕様テキストに触れることなく方法論レイヤー（本サイト配下の `architecture-types/*.md` ドキュメント、`verum_kernel` の `check_*` 述語など）に着地します。
5. **ピン留め（Pin）。** 各解決策はクロスサイド・ピンテスト（カーネル ↔ Verum）によってピン留めされ、アーキテクチャのテキストと運用的実装の間のサイレントドリフトを防ぎます。

## 6. 自己適用 — 年代記の年代記 {#6-self-application-the-chronicle-s-chronicle}

アーキテクチャ改訂年代記それ自体が進化の対象となるアーキテクチャ成果物です。[`pin_architectural_defect_format`](../cross-side-pin.md) クロスサイドテストは、正規の形式がバージョン間で安定して維持されることを検証します。形式自体は L4 で改訂可能ですが、それは文書化された年代記エントリを通じてのみ可能です。

これにより再帰が閉じられます。アーキテクチャの進化メカニズムは、外部の権威なしに、文書化された手順をもってそれ自身を通じて進化します。創発する特性は**批判に対する反脆弱性**です — 公開されたすべての監査、すべての敵対的攻撃分析、すべての外部レビューがこの年代記にフィードバックされ、アーキテクチャを置き換えるのではなく強化します。

## 7. オープン不変条件と既知の制限事項 {#7-open-invariants}

アーキテクチャ改訂手順は、追跡対象の**オープン不変条件（open invariants）**集合に対して動作します。これらは現行定式化と併せて記録された明示的な制限事項および解決済み事項であり、それぞれに具体的な処置が記録されています。

### オープン不変条件 1 — `[P]` 要請（Postulate）の V 軸の文言 {#open-invariant-1}

仕様 §3.5 は `[P]` を「C 受容、V 欠如、E 受容」と記述していますが、運用上の解釈（`Lifecycle.Postulate(citation)` / `verum_kernel::arch::Lifecycle::Postulate` に反映され、[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation) に示されているもの）は V 軸を欠如ではなく**外部の信頼基盤への委任**として扱います。2 つの解釈は運用上一致します（引用こそが外部の V です）が、文言は「内部では欠如（absent internally）」と「外部（external）」で異なっています。**解決策：** ドキュメントでは一貫して「外部 V（external V）」を使用します。運用セマンティクスは曖昧ではありません。

### オープン不変条件 2 — 定義の E 軸「自明に実行可能」 {#open-invariant-2}

仕様 §3.5 は `[D]` を「E 存在（E present）」と記述しており、`seven-symbols.md` はこれを「自明な意味で実行可能 — 定義はそれ自身に簡約される」と表現しています。両者は等価です。定義の E 証人は型そのものです。**解決策：** 仕様と実装の間で一貫しており、欠陥はありません。

### オープン不変条件 3 — 普遍的主張の文言対基盤限定ゾーン {#open-invariant-3}

仕様 §22 は CVE を「知識工学の普遍的アーキテクチャ法則」と宣言しており、仕様 §1.5 は CVE ゾーンを分析的・分解的基盤に限定しています。**解決策：** 仕様 §22 における「普遍的（universal）」とは「明示的な分節化を許容するあらゆる成果物に適用可能」と解釈されます。分節不可能な熟達は構成上 CVE ゾーンの外に位置します。この境界は [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) によって運用化され、[基盤の開示](./overview.md#substrate-disclosure)を通じて開示されます。欠陥はなく、境界付けは明示的です。

### オープン不変条件 4 — 分節衛生の自己言及規律（解決済み） {#open-invariant-4}

**背景：** 仕様 §16 は「決して self-X とせず、常に作用素 + 不動点とする（never self-X, always operator + fixed point）」を分節衛生規則として形式化しています。当初は `AP-006 RegisterMixing` と `AP-036 ObserverImpersonation` がレジスタ衝突をカバーしていたものの、作用素証人を省略した自己言及的 `Shape` に対して発火する専用チェックはありませんでした。

**解決策：** オープン不変条件 4 は、両サイドにわたる第一級型と専用のアンチパターンによって閉じられました。

1. **`FixpointClass`** — 不動点定理の普遍性分類子であり、3 つのコンポーネント列挙型（`FixpointCategory`、`EndomorphismClass`、`FixpointTheorem`）と 4 つのスマートコンストラクタ（`fixpoint_class_banach`、`fixpoint_class_tarski`、`fixpoint_class_adamek`、`fixpoint_class_custom_fixpoint`）を持つレコード $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$。[分節衛生 §8.1](./articulation-hygiene.md#fixpoint-class-universal) を参照してください。
2. **`SelfReferenceWitness`** — 作用素 + 不動点のペアを第一級の宣言プロパティとしてパッケージ化するレコード `{ operator, fixed_point, fixpoint_class }`。
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`** — `purpose`、`substrate`、`anchoring`、`e_sense` と並べて証人をパッケージ化します。
4. **`AP-040 SelfReferenceWithoutOperator`** — `ctx.self_module_path` が指定されており、cog の `Shape` が self-X パターン（`composes_with` 内の `self_path`、あるいは `exposes`/`requires` 内の `Read`/`Write` リソースタグまたは `CustomCapability` タグ）を示しているにもかかわらず `declarations.self_reference` が `Maybe.None` である場合に発火するカーネル述語（`check_self_reference_without_operator`）（厳格モードでは `Error`、それ以外は `Warning`）。（`ctx.self_module_path` が空の場合、この述語は `None` を返します。`phase_ats_v`、`verum arch check`、および `verum audit --arch-corpus` における `self_module_path` の接続は、カーネル述語およびプローブとは別に追跡されています。）
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** — `core/architecture/anti_patterns.vr` 内のカーネル検証ブリッジ。

このクローズにより、§16 は非公式なレビュープロトコルから、カーネルカタログおよびプローブスイートにおける型付き L4 アーキテクチャプロパティへと格上げされました。以下を参照してください。

- 述語、検出範囲、および修正レシピについては [`AP-040` エントリ](../anti-patterns/articulation.md#ap-040)。
- 作用素 + 不動点の規律および具体例については [分節衛生 §8](./articulation-hygiene.md#self-reference-spec)。
- カーネル側：`verum_kernel::arch::{FixpointClass, SelfReferenceWitness}` および `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`。
- クロスサイド・ピン：`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_fixpoint_class_four_canonical` および `pin_self_reference_witness_format`。

### オープン不変条件 5 — 明示的述語を持たない L5 再生成可能性 {#open-invariant-5}

仕様 §6.6 は「再生成可能性（regenerability）」（プリミティブ + 推論規則からコーパスを復元可能であること）を基幹となる L5 特性として挙げています。`verum audit --bundle` は実行診断（`l4_load_bearing: false`）を出力するものであり、**コーパス全体の再生成可能性**に対する述語は評価しません。**解決策：** 先送り。再生成可能性を実行可能な述語に変換するには、プリミティブ集合と推論規則を曖昧さなく規定する必要があります。これは `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")` および `proposed_resolution: Resolution.L2Refinement` を持つ `ArchitecturalDefect` として引き続き追跡されています。

### オープン不変条件 6 — 条件法シナリオ規約 {#finding-r6}

仕様 §21 は上記の欠陥 7 に従って条件法を使用しています（「ドメイン X が出現するならば、その CVE 閉包は Y を要求する」）。コンパイラは散文ドキュメントに対して文法上の法（mood）を強制しないため、著者が直説法の予測を記述してもアンチパターンをトリガーせずに仕様記述規約に違反することになります。**解決策：** 意図的な仕様です。§21 の条件法規律は仕様に対する編集上の規約であり、ユーザーコードに対する検査可能なアーキテクチャ述語ではありません。

これら 6 つの項目がアーキテクチャの**オープン不変条件サーフェス**を形成します。成熟した知識システムは攻撃、欠陥、および応答の明示的な年代記を維持しており — いずれも同一の原則の事例です：**成果物に対する批判の履歴とそれに対する応答を固定せよ**。

## 8. 相互参照 {#8-cross-references}

[3 つの軸 §5](./three-axes.md#5-cross-references) で導入された規約に基づく関係マーカー：

- *frame（枠組み）:* [CVE 概要](./overview.md) — 普遍的 CVE アーキテクチャ法則（本ページはその進化を記録します）。
- *refinement（精緻化）:* [分節衛生](./articulation-hygiene.md) — CVE-AH バンドが運用化する L6 レジスタ禁止規律。
- *operationalisation（運用化）:* [アンチパターンカタログ — CVE 分節衛生バンド](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) — アーキテクチャの基幹プリミティブを実装する 8 つの具体的なアンチパターン（引用衛生、仮説成熟化、成熟コーパスにおける解釈、観測者なりすまし、際限なき監査、暗黙の基盤、アンカリング過剰拡張、作用素＋不動点なき自己言及）。
- *operationalisation（運用化）:* [敵対的脅威モデリング — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering) — CVE-AH プリミティブに対する攻撃ベクトル閉包。
- *pin（ピン）:* [クロスサイド・ピン規律](../cross-side-pin.md) — 仕様、Verum サーフェス、およびカーネル実装の整合性を維持する不変条件。
