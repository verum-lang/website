---
sidebar_position: 2
title: "CVE — 3 つの軸（C / V / E）"
description: "構成的（Constructive）/ 検証可能（Verifiable）/ 実行可能（Executable）：組み合わせによって CVE の 7 記号分類体系を生み出す 3 つの独立した次元。"
slug: "/ja/docs/architecture-types/cve/three-axes"
locale: "ja"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — 3 つの軸（C / V / E） {#cve-three-axes-c-v-e}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`：`[D]` 定義（3 つの軸を定義するものであり、証明すべき定理ではありません）。第 4 節の独立性の実証は `[T]` 定理です（真理値表のすべてのセルに対して証人が存在します）。

構成的（Constructive）/ 検証可能（Verifiable）/ 実行可能（Executable）のフレームワークは、これら 3 つの軸の**独立性**によって成り立っています。仮にいずれか 1 つの軸が他の軸から導出可能であるとすれば、フレームワークは 2 次元の格子へと崩壊し、7 つの正規ステータスもそれに応じて 4 つへと崩壊してしまいます。したがって、この独立性は単なる美観上の特徴ではなく、フレームワークを支える構造的性質そのものです。

本ページでは、各軸を厳密に定義し、存在（Present）・部分的（Partial）・不在（Absent）の全域にわたる例を示したうえで、意味のあるすべての組み合わせに対して成果物を提示することで独立性を実証します。

## 1. 第 1 軸 — 構成的（C：Constructive） {#1-axis-1-constructive-c}

ある主張が**構成的**（constructive）であるとは、言語が第一級のエンティティとして操作できる証人（witness）——値、証明項、計算オブジェクト——を生成する手続きが存在することをいいます。

### 1.1 構成性の範囲 {#1-1-range-of-constructiveness}

| モード | 意味 | Verum における表現 |
|------|---------|---------------|
| **存在（Present）** | 構成子が実現されており、証人が計算可能である。 | `fn id<T>(x: T) -> T { x }` — 多相恒等関数は構成子である。 |
| **部分的（Partial）** | 構成子は定式化されているが、証人の型は存在してもその住人（inhabitant）が提示されていない。 | `type Halts is (Program);`（構成子なし） |
| **不在（Absent）** | 部分的なものも含め構成子が存在せず、主張は純粋に記述的である。 | 「この問題は難しい。」 |

### 1.2 構成性が重要である理由 {#1-2-why-constructiveness-matters}

証人を提示せずに古典的背理法で証明された定理は、*真*ではあっても*構成的ではありません*。検証の文脈において、この区別は実質的な帰結をもたらします。

- `∃ x. P(x)` の構成的証明があれば、プログラムはその証人を*利用*——抽出して配布し、実行する——ことができます。
- 非構成的証明は証人が存在することをプログラムに伝えるのみで、それを取得する手段を提供しません。

Verum の `verum extract` およびプログラム抽出設計は構成性に依拠しています（現在 `verum extract` は、完全にエラボレートされた証明項の抽出を実行するのではなく、`@extract` / `@extract_witness` / `@extract_contract` 属性からターゲットごとのソーススキャフォールド — `.vr`、`.ml`、`.lean`、`.v` — を出力します）。古典的内容のみを含む `[T]` 定理は、実行可能なコードへ簡約されるのではなくメタ理論上にとどまります。

### 1.3 構成性と証明関連性 {#1-3-constructiveness-vs-proof-relevance}

構成性は、命題を型とみなす（propositions-as-types）規律における証明関連性（proof relevance）と*同じではありません*。命題的に関連性のある（proof-relevant）証明であっても（内部で排中律 LEM を用いるなどして）古典的であり得ますし、逆に構成的証明であっても（`Set`/`Type` ではなく `Prop` 内に構築されるなどして）命題的に無関係（proof-irrelevant）であり得ます。

Verum はこの 2 つの区別を独立に保持しています。

- 構成性は C 軸上に位置します。
- 証明関連性は宇宙レベル（universe-level）の規律（`Type` 対 `Prop`）に位置します。

これら 2 つの軸は抽出時に相互作用します。構成的かつ関連性のある証明はきれいに抽出されますが、非構成的かつ無関係な証明はまったく抽出されません。抽出マトリクスの全体については、[検証 → プログラム抽出](../../verification/program-extraction.md)を参照してください。

## 2. 第 2 軸 — 検証可能（V：Verifiable） {#2-axis-2-verifiable-v}

ある主張が**検証可能**（verifiable）であるとは、候補となる証人が与えられたときに、それが主張を満たすかどうかを判定する実効的手続き——型チェッカー、カーネル、証明証明書リプレイ、決定手続き——が存在することをいいます。

### 2.1 検証可能性の範囲 {#2-1-range-of-verifiability}

| モード | 意味 | Verum における表現 |
|------|---------|---------------|
| **存在（Present）** | 有界時間でのアルゴリズム的検査。 | `Int { self > 0 }` — 自動検証エンジンがインスタンスを判定する。 |
| **条件付き（Conditional）** | 明示された仮定のもとでのみ実効的である。 | 「停止する入力に対する停止性」——条件付き検査。 |
| **外部（External）** | 検査が信頼された外部基盤に委譲されている。 | 既刊の定理を引用する `[P]` 公準。 |
| **不在（Absent）** | 部分的なものも含め検査が存在しない。 | 手続きなしに主張された命題。 |

### 2.2 検証可能性は監査の基盤である {#2-2-verifiability-is-the-audit-substrate}

検証可能性が重要である理由は、主張の*監査*が検証器の再実行に依存するためです。構成的ではあっても検証可能ではない主張は、*有用*（証人は存在する）ではあっても*監査不能*です——第三者は証人を最初から再導出しなければそれを確認できません。

Verum の `[T]` 定理ステータスが C と V の両方を要求する理由はここにあります。定理は構成的に証明可能であり、*かつ*その証明は——典型的には証明証明書をリプレイする信頼カーネルによって——手続き的に再検査可能でなければなりません。

### 2.3 検証器の階層 {#2-3-the-verifier-hierarchy}

`core.architecture.types` に定義された Verum の `VerifyStrategy` ラダー（厳密に順序付けられた 9 つの戦略；`@verify(...)` 文法ラダーの全体像については[検証 → 段階的検証](../../verification/gradual-verification.md)を参照してください）は、まさに V の階層構造そのものです。

- `runtime` — 検証可能性は「アサーションが実行時に走る」ことであり、最も弱い V です。
- `static` — データフローレベルの検査であり、型レベルのみです。
- `fast` — 有界の自動解消（bounded automated discharge）です。
- `formal` — 完全な自動解消であり、出荷コードにおける典型的な V です。
- `proof` — 証明カーネルで検査されるタクティク証明です。
- `thorough` / `reliable` / `certified` / `synthesize` — 段階的により強い V です（`certified` は証明書の実体化とカーネルによる再検査を追加します）。

ある主張の*最強の V* とは、それを許容する最も強い戦略のことです。Verum は各成果物について記録された最強の戦略を報告します——`formal` を許容する主張はそのように記録され、暗黙に `runtime` へ降格されることはありません。

## 3. 第 3 軸 — 実行可能（E：Executable） {#3-axis-3-executable-e}

ある主張が**実行可能**（executable）であるとは、その構成子が主張する性質を失うことなく、実行可能な機械コード——バイトコード、ネイティブコード、GPU カーネル——へと簡約されることをいいます。

### 3.0 実行可能性の 3 つの意味 {#three-senses}

日常的な用法における「実行可能（executable）」という語には、運用上異なるいくつかの意味が含まれています。それらを混同することは、成果物の真の状態を覆い隠す不明瞭な判断の典型的な原因となります。CVE-E 軸はこれらのうち**1 つだけ**の意味に基づいており、近縁の意味と明確に区別されなければなりません。Verum の `ExecutabilitySense` 列挙型（`core.architecture.types.ExecutabilitySense`）は 3 つすべてを公開しており、健全性ピン `executability_sense_canonical_unique`（`core/architecture/types.vr`）によって、そのうちの厳密に 1 つ（`StructuralReadiness`）だけが CVE-E の基盤となることが強制されています。

| 意味 | 運用上の意味 | CVE-E における正規の意味か？ |
|-------|---------------------|----------------------|
| **`StructuralReadiness`** | 成果物が、宣言されたクラスの任意の環境に配備可能な動作表現を許容すること。現在の実行という事実ではなく、**成果物の性質**としての準備完了状態。 | はい — これこそが E 軸の内容そのものです。 |
| **`CurrentExecution`** | 成果物が現時点で本番環境において稼働していること（プログラムが本番で実行されている、法が法廷で適用されている、モデルがリクエストを処理しているなど）。 | より強い性質であり、完全な L0 成熟度（[7 記号](./seven-symbols.md)の意味における `[T]` 定理）を特徴づけますが、E 軸そのものではありません。 |
| **`PostFactumChronicle`** | 過去の実行の蓄積された履歴（実行ログ、成果物の過去の実績など）。 | 反脆弱性クロニクル（[概要 §1.2 浸食](./overview.md#three-erosions)および[アーキテクチャ改訂クロニクル](./architectural-revisions.md)を参照）の材料であり、E 軸ではありません。 |

**典型的な混同。** *「成果物はかつて実行されたことがあるから実行可能である」*（第 3 の意味が第 1 の意味を簒奪している）。*「成果物は今まさに稼働しているから実行可能である」*（現在の稼働が新規配備に対する構造的準備完了を意味するとは限らないにもかかわらず、第 2 の意味が第 1 の意味を簒奪している）。*「成果物は原理上実行できるはずだから実行可能である」*——構造的準備完了の確認を欠く場合、これは内容のない修辞にすぎません。

E 軸の CVE 監査では常に**第 1 の意味**を検査します。すなわち、成果物の記述から、外部の検証不能なリソースに頼ることなく、適切な環境において動作表現を構築または配備することが可能であるかを確認します。これが正規の定式化における「動作表現（working representation）」の意味です。

この正規性は構造的な支えとなっています。`[T]` 定理が要求するのは**構造的準備完了**であり、「現在稼働中であること」や「過去に実行されたこと」ではありません。過去の実行を E の証拠として引用することは、[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) のレジスタ衝突——成果物が再配備不能であるにもかかわらず監査が「実行可能」と読み取ってしまう事態——の典型的な入り口となります。

Verum ヘルパー `executability_sense_is_canonical_e`（カーネルのメソッド `verum_kernel::arch::ExecutabilitySense::is_canonical_e` に対応）は、3 つの構成子のうち正規の E に該当するのが `StructuralReadiness` のみであることを確認します。

| 構成子              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Verum 側 — 重要な場面では意味を明示的に宣言する
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 実行可能性の範囲 {#3-1-range-of-executability}

| モード | 意味 | Verum における表現 |
|------|---------|---------------|
| **存在（Present）** | 構成子がネイティブ速度（同等性基準）で動作する実行可能成果物へと抽出される。 | `@extract(verum)` を伴う `@verify(formal)` 関数。 |
| **自明（Trivial）** | 実行可能性が問題とならない。主張が定義または境界である。 | `type X is …;` 宣言。 |
| **不在（Absent）** | 構成子はメタ理論内に存在するが、実行可能なコードへと簡約されない。 | 選択公理（AC）を証明に用いる多くの古典数学の定理。 |

### 3.2 実行可能性は検証を本番へ着地させる {#3-2-executability-lands-verification}

実行可能性こそが、検証を*本番環境へ着地させる*要素です。実行可能コードへ簡約されない証明証明書は証明コーパスの中に永遠にとどまり、稼働中のプログラムには一切影響を与えません。Verum が C・V・E のすべてが正である証明を積極的に選好するのは、それこそが出荷されるコードだからです。

Verum の[プログラム抽出パイプライン](../../verification/program-extraction.md)が傍流の機能ではなく第一級のサブシステムである理由もここにあります。抽出は E 軸を運用可能にするように設計されています（現在、`verum extract` は `@extract` 属性からターゲットごとの `.vr`、`.ml`、`.lean`、`.v` ソーススキャフォールドを出力し、完全にエラボレートされた証明項のローワリングは別個のものとなっています）。

### 3.3 実行可能性と効率性 {#3-3-executability-vs-efficiency}

実行可能性は二値的です（プログラムが動くか？ はい／いいえ）。効率性はこれと直交しています——遅いプログラムであっても E は正です。Verum はパフォーマンスを独立した関心事として[検証 → パフォーマンス](../../verification/performance.md)ゲートを通じて追跡します。

## 4. 独立性の実証 {#4-demonstrating-the-independence}

3 つの軸の独立性は、意味のあるすべての組み合わせに対して成果物を提示することで実証できます。

| C | V | E | 記号 | 実例 |
|---|---|---|-------|--------------------|
| 存在 | 存在 | 存在 | `[T]` 定理 | 抽出を伴う `@verify(certified)` 関数。 |
| 存在 | 自明 | 存在 | `[D]` 定義 | `type DatabaseUrl is Text { … };`。 |
| 条件付き | 条件付き | 条件付き | `[C]` 条件付き | POSIX ホスト上でのみ成り立つカーネルの結果。 |
| 存在 | 外部 | 存在 | `[P]` 公準 | Joux 2009 の下界（引用されているが内部化されていない）。 |
| 部分的 | 不在 | 不在 | `[H]` 仮説 | `@plan(...)` 属性を持つ未証明の設計案。 |
| 不在 | 不在 | 不在 | `[I]` 解釈 | 実現待ちの純粋な散文スタブ。 |
| 存在 | 存在 | 不在 | （稀） | 抽出なしにコーパスへ公開された手計算による紙上の証明。 |
| 不在 | 存在 | 存在 | （稀） | 証人のない計算可能な検査——例：実行時アサーション。 |
| 存在 | 不在 | 存在 | （稀） | 動作するが仕様のないコード——典型的な「TODO: 後で証明する」。 |

「稀（rare）」の行は実在しますが一般的ではありません。7 つの正規記号は*一般的で生産的な*組み合わせを網羅しています。稀な組み合わせも現場には存在しますが、プロジェクトのライフサイクルの中で通常は正規の 7 つのいずれかへ移行します。

独立性を確かめる単純なテストは、*2 つの軸で一致し、第 3 の軸で異なる 2 つの成果物を提示すること*です。3 つの軸すべてがこのテストを満たすため、3 つはすべて独立しています。

## 5. 相互参照 {#5-cross-references}

各相互参照には斜体の**関係マーカー**が付与されています：
*frame*（本ページが特殊化する正規の記述）、
*specialisation*（本ページの内容のより具体的な事例）、
*refinement*（範囲を変えずに詳細を追加するもの）、
*instantiation*（本ページの内容の具体的な適用例）、
*operationalisation*（本ページの内容を機械化するもの）、
*pin*（双方間の不変条件テスト）。

- *frame:* [CVE 概要](./overview.md) — [認知的基層の開示](./overview.md#substrate-disclosure)および[形式的基盤付けの境界](./overview.md#anchoring-disclosure)を含む普遍的 CVE アーキテクチャ法則。
- *specialisation:* [7 つの構成](./seven-configurations.md) — C/V/E 上の真理値表から生成される 7 つの生産的セル。
- *specialisation:* [7 つの正規記号](./seven-symbols.md) — C/V/E 軸から導かれる記号分類体系。
- *refinement:* [7 つのレイヤー](./seven-layers.md) — 同じ 3 つの軸の階層的適用。
- *refinement:* [表現衛生](./articulation-hygiene.md) — CVE-L6 の自己適用と CVE-AH 帯のアンチパターン。
- *frame:* [アーキテクチャ改訂クロニクル](./architectural-revisions.md) — 軸そのものの進化を統治する L4 クロニクル。
- *operationalisation:* [Lifecycle プリミティブ](../primitives/lifecycle.md) — 7 つの記号を担う ATS-V プリミティブ。
- *operationalisation:* [監査プロトコル](../audit-protocol.md) — 宣言された `Purpose` による終了条件（[概要 §4.3](./overview.md#purpose-disclosure) を参照）。
