---
sidebar_position: 5
title: "CVE — 7 つの層（L0 .. L6）"
description: "同じ 3 つの CVE の問いも、対象・証明・手法・基盤・形状・伝達・フレームの各層で異なる答えを返します。7 層階層化が Verum の監査ゲートを体系化します。"
slug: "/ja/docs/architecture-types/cve/seven-layers"
locale: "ja"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — 7 つの層（L0 .. L6） {#cve-seven-layers-l0-l6}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` 7 層階層化の定義（層はここで定義され、改訂は[アーキテクチャ改訂クロニクル](./architectural-revisions.md)を通じて行われます）。

CVE フレームは 3 つの問いを投げかけます：*構成的か？ 検証可能か？ 実行可能か？* これらの問いを*同じ成果物*に対して異なる抽象化層で投げかけると、異なる答えが返ってきます — カテゴリー錯誤を避けるためには、層を明確に区別しておかなければなりません。

階層化には運用上の意味があります。ある層における CVE 閉包チェックでは特定のツール群が使われ、別の層では異なるツール群が使われます。**層を混同すること**は、主張が*どのレベル*に棲息しているのかの不明瞭さに隠れた捉えどころのない欠陥の典型的な原因です。7 層のセットは、各運用ツールが扱う成果物種別をきれいに分離するための**実用セット（working set）**です。これより粗い階層化は 1 つの層の中に複数のツールクラスを混在させてしまい、これより細かい階層化は層間の重複を生み出します。この選択は運用的であり教条的ではありません。体系的な観察によって現在の階層化が層間リークやツール重複を生むことが示された場合には、層の数の改訂が[アーキテクチャ改訂クロニクル](./architectural-revisions.md)を通じて登録されます。

Verum は CVE の適用を L0 から L6 までの **7 つの層**に階層化します。各監査ゲートは特定の層を対象とし、`verum audit --bundle` は設定されたゲートを統括して、層固有の義務を混同することなくゲートごとの実行診断を記録します（下の §9 を参照）。

本ページでは、7 つの層、各層が何を問うか、およびどの監査ゲートが各層で動作するかを説明します。

## 1. 7 つの層の一覧 {#1-the-seven-layers-at-a-glance}

| 層 | CVE の問いの主題 | 問いの例 |
|---|---|---|
| **L0** | 対象そのもの — コード、値、定理の言明 | 「`add(2, 3) = 5` は C-V-E か？」 |
| **L1** | 証明 — 証明項または証明書 | 「`add(2, 3) = 5` の*証明*は C-V-E か？」 |
| **L2** | 証明手法 — タクティク / 検証戦略 | 「使用された*タクティク*は C-V-E か？」 |
| **L3** | 証明手法の基盤 — メタ理論 | 「ZFC + 2-inacc は C-V-E か？」 |
| **L4** | 証明を担うアーキテクチャ形状 | 「cog の `Shape` は C-V-E か？」 |
| **L5** | 読者への証明の伝達 | 「監査レポートは C-V-E か？」 |
| **L6** | フレームそのもの — CVE に適用された CVE | 「CVE は C-V-E か？」 |

すべての監査ゲートには層があります。あるゲートの判定を、正規化せずに異なる層のゲートと結合することはカテゴリー錯誤です。

## 2. L0 — 対象 {#2-l0-the-object}

**主題：** 正当性が問われている成果物 — 関数本体、値、定理の言明、構成定数。

**C の問い：** 成果物はコンストラクタを持つか — それを生成する手続が存在するか？

**V の問い：** 成果物は検査を持つか — それを検証する手続が存在するか？

**E の問い：** 成果物は実行可能なコードに簡約されるか？

**この層の監査ゲート：** `verum check` と `verum verify` が L0 で動作します。型チェッカが C を確認し、形式検証エンジンが V を確認し、AOT コンパイラが E を確認します。

**例：** 決済処理 cog 内の `@verify(formal)` 関数。L0 は次のように問います：*この関数は構成的に定義され、形式検査可能であり、AOT コンパイル可能か？* コンパイラが 3 つすべてに答えます。

## 3. L1 — 証明 {#3-l1-the-proof}

**主題：** 成果物ではなく、その証明 — 証明項、証明証明書、カーネル解消証拠（discharge witness）。

**C の問い：** 証明は構成的な証明項を持つか？

**V の問い：** 証明項は再検査可能か？

**E の問い：** 証明項は（典型的には no-op の）計算的成果物に簡約されるか？

**この層の監査ゲート：** `verum audit --kernel-recheck` がプロジェクトモジュール集合内のすべてのカーネル再検査可能項目を走査し、その証明項を信頼基盤に対して再検査します。

**なぜこの層が L0 と区別されるのか：** 関数は明示的な証明を出荷しなくても（L1）正しい（L0）ことがあります。また、関数はカーネルが再検査しない（L1 V-なし）証明（L1 C-正）を持つことがあります。

## 4. L2 — 証明手法 {#4-l2-the-proof-method}

**主題：** 証明が*どのように*生成されたか — タクティク、検証バックエンド、または合成探索。

**C の問い：** タクティクは構成的か？

**V の問い：** タクティクの出力は、特定の探索エンジンに依存せずに再検査可能か？

**E の問い：** タクティクは実行されるか？

**この層の監査ゲート：** `verum audit --kernel-soundness` は規則リストのドリフトを検査し、`target/audit-reports/kernel-soundness/` 配下に **Coq**（`kernel_soundness.v`）および **Lean 4**（`KernelSoundness.lean`）向けの抽象規則モデルファイルを出力します（外部証明器の駆動は別個の `--external-prover-replay` が担います）。`verum smt-stats` は `verum build` によって永続化されたセッションルーティングテレメトリ（`smt-stats.json`）を読み込み（`check` および `verify` サブコマンドは現在 `smt_stats::persist_stats` を呼び出しません）、ゴール数、結果、匿名化された戦略ディスパッチ（`Single-engine routing`、`Parallel (thorough)`、`Cross-validated`）、および理論ごとの内訳を報告します。

**なぜこの層が L1 と区別されるのか：** 証明証明書（L1）は、それを生成した検証バックエンド（L2 E-正）がまだ利用可能であるかどうかに依存せず再検査可能（L1 V-正）であり得ます。探索バックエンドが変更されても L1 の判定は影響を受けませんが、L2 の判定は変化します。

## 5. L3 — メタ理論 {#5-l3-the-meta-theory}

**主題：** 証明手法がそのもとで健全であるメタ理論的基盤 — ZFC、ZFC + N 到達不能基数、HoTT など。

**C の問い：** メタ理論自体は構成的（例：CIC）か、それとも古典的（例：ZFC + 排中律（LEM））か？

**V の問い：** メタ理論の無矛盾性はより強い体系から証明可能か？

**E の問い：** メタ理論はプログラム抽出を許容するか？

**この層の監査ゲート：** `verum audit --reflection-tower` は 4 つの名前付き反映段階（`Base`、`StableUnderUniverseAscent`、`BoundedByOneInaccessible`、`AbsoluteBoundaryEmpty`）を検査し、構造診断（`proof_status: "structural_only"`、`load_bearing: false`、証明解消ゼロ — 定理の証明には言明に紐づくリプレイが必要）を出力します。`verum audit --framework-axioms` は外部コーパスへのすべての `@framework(...)` 引用を列挙します。

**なぜこの層が L2 と区別されるのか：** タクティク（L2）は内部で LEM を使用するかもしれません。LEM の健全性は L3 の問い（メタ理論がそれを許容するか？）であり、L2 の問い（タクティクが実行されるか？）ではありません。

## 6. L4 — アーキテクチャ形状 {#6-l4-the-architectural-shape}

**主題：** cog の `@arch_module(...)` `Shape` — そのケイパビリティ、ライフサイクル、基盤、ティア、階層（stratum）、および CVE 宣言。

**C の問い：** `Shape` は構成的に実現されているか？

**V の問い：** アーキテクチャ型チェッカは本体に対して `Shape` を許容するか？

**E の問い：** `Shape` は実行時成果物を残さずにコンパイル時にきれいに消去されるか？

**この層の監査ゲート：**

- `verum audit --arch-discharges` は `audit.rs` 内の 20 個の ATS-V カーネル組込み（28 エントリの `ARCH_CLAIMS` ロスターおよび 46 パターンカタログ `AP-001`..`AP-046` に対応）をディスパッチします。
- `verum audit --arch-corpus` およびコンパイラの `phase_ats_v` は、46 パターンカタログのうち接続済みのサブセット（cog ごとの宣言、推論されたケイパビリティ、mount エッジの循環、ピアの基盤／ライフサイクル検査、および証明の誠実性規則）に対してプロジェクト全体のアノテーション付き cog を検査します（未接続のカーネル述語は引き続き `arch_probe` およびカーネルテストを通じて実行されます）。
- `verum audit --counterfactual` は 11 メトリクスのベースライン上で 5 エントリの反事実健全性バッテリーを実行します。
- `verum audit --adjunctions` は 4 つの標準的リファクタリング随伴認識器を検証します。

**なぜ L4 が区別されるのか：** L4 はアーキテクチャ上の約束事が cog 本体と出会う場所です。L4 の構造チェックを通過することで、宣言された形状とアンチパターン述語が整合していることは確認されますが、L0/L1 の定理証明義務が解消されるわけではなく、`verum audit --bundle` は明示的に `l4_load_bearing: false` を設定します（下の §9 を参照）。

## 7. L5 — 伝達 {#7-l5-the-communication}

**主題：** 判定が読者にどのように伝達されるか — 監査 JSON 出力、LSP ホバーテキスト、診断メッセージ。

**C の問い：** レポートは構成的に生成可能か？

**V の問い：** レポートは自己整合的か（スキーマ妥当か、フィールドが相互参照されているか）？

**E の問い：** 下流ツールによってパース可能であるという意味で、レポートは実行可能か？

**この層の監査ゲート：** 各監査サブコマンドは `target/audit-reports/` 配下にバージョン付き JSON レポートを出力し、下流コンシューマは各レポートの明示的な `schema_version` および証明権限フィールドに基づいてディスパッチします。

**なぜこの層が重要なのか：** プロジェクトは L4 のチェックに合格していながら、非整合な監査 JSON（フィールド欠落、スコープ修飾子の欠落）を生成することがあります。L5 は対象レベルのエラーではなく、レポート生成やスキーマのエラーを捕捉します。

## 8. L6 — フレームそのもの {#9-l6--the-frame-itself}

**主題：** CVE に適用された CVE。*CVE フレームワークは C-V-E か？*

**C の問い：** フレームワークはコードで実現できるか？（はい — Verum の `Lifecycle` 列挙型、監査ディスパッチャ、ゲートランナー。）

**V の問い：** フレームワークは再検査を許容するか？（はい — クロスサイド・ピンテストが `core/architecture/*.vr` と `crates/verum_kernel/src/arch*.rs` 間のバリアント、グリフ、およびヘルパーの整合性を検査します。）

**E の問い：** フレームワークは実行されるか？（はい — すべての監査ゲートは実行可能なサブコマンドです。）

**この層の統治：** L6 レジスタ禁止則は監査主張およびクロニクルに対する分節レビュー基準として機能し、型システムレベルでは CVE 分節衛生帯域（`AP-033`..`AP-040`）によって補完されます。`verum audit --bundle` は設定された実行診断を実行する（`l4_load_bearing: false`）ものであり、自動化された普遍的 L6 自己適用証明を実装するものではありません（[分節衛生 §3](./articulation-hygiene.md#3-the-l6-audit-gate)を参照）。

## 9. L4 構造支持（load-bearing）主張 {#9-the-l4-load-bearing-claim}

7 つの層はそれぞれ異なる責務を記述しており、プロセスの終了が成功したからといってそれらの責務が解消（discharge）されたことにはなりません。`verum audit --bundle` は実行に紐づく実行診断を出力し、`l4_load_bearing` を false に設定します。これはレガシーな成果物を現在の証拠としてインポートすることも、すべてのコーパス層にわたる普遍的な主張を証明することもしません。証明の許容には、各責務に対する正確な言明、仮定、および検査済み証拠（checked witness）が必要です。[ネイティブ証明リプレイ](../../tooling/native-proof-replay.md)を参照してください。

## 10. そもそもなぜ階層化するのか {#10-why-a-stratification-at-all}

自然な反論：*「すべての層が同じ 3 つの問いを尋ねるのなら、なぜ平坦化（flatten）しないのか？」* その理由は次のとおりです。

1. **層ごとに異なる判定。** 関数は L0 では健全（本体が正しい）であっても、L1 で再検査済みの証明証明書を欠いていることがあります。平坦化するとこの区別が失われます。
2. **層ごとに異なるゲート。** 各ゲートの入力と出力は層固有です。平坦化されたフレームでは、`--kernel-recheck`（L1）と `--arch-discharges`（L4）をどのように組み合わせればよいかわかりません。
3. **層ごとに異なる責任。** L0 は開発者の責任、L1 は検証器の責任、L3 はメタ理論の責任、L6 はフレームワーク設計者の責任です。平坦化すると責任が混同されます。

導入部で述べ、また[アーキテクチャ改訂クロニクルの欠陥 6](./architectural-revisions.md#first-entry)に記録されているとおり、7 層階層化は教条ではなく運用上の**実用セット（working set）**です。これによりツールクラスと責任がきれいに分離され、体系的な層間リークやツール重複が観測された場合には、クロニクルを通じて層の数を改訂することができます。

## 11. 普遍的 CVE アーキテクチャ階層化への写像 {#11-mapping-to-the-universal-cve-architecture-stratification}

> **セクション宣言。** `FormalAnchoring`: `CurryHowardLawvere` — 普遍的階層化は CHL 圏論の言葉で枠組み付けられます。`Substrate`: `AnalyticDecompositional`。`Lifecycle`: `[D]` Definition（写像を定義するものであり、定理ではありません）。

上記の Verum の 7 つの層は、普遍的な 7 層 CVE アーキテクチャ階層化の**運用的精密化（operational refinement）**です。すべての知識体系（数学理論、科学コーパス、法体系、ニューラルアーキテクチャ）に適用可能な普遍的階層化は、抽象化レベルによって 7 つの対象クラスを区別します。

| 普遍的 CVE 層 | 対象クラス | ここに棲息するもの |
|---|---|---|
| **CVE-L0 — 対象（Object）** | 主題内容を持つ具体的な主張 | 定理、定義、検査済み仕様を伴う実行可能プログラム、明示された予測を伴う物理モデル、現行法、重みが固定された学習済みモデル |
| **CVE-L1 — メタ言語（Meta-language）** | L0 対象についての主張 | メタ定理（ゲーデル、タルスキ、ローヴェア）、形式体系の分類、不可能性定理（no-go theorems）、アルゴリズム学習の限界に関する定理 |
| **CVE-L2 — 方法論（Methodological）** | L0/L1 を生成するプロトコル | [7 シンボルステータス分類法](./seven-symbols.md)、分節衛生、宣言された目的の規律、コードレビュープロトコル、査読基準 |
| **CVE-L3 — メタ方法論（Meta-methodological）** | L2 を構築する規律 | アーキテクチャ改訂手続、改訂クロニクル、まだ存在しない規律のための先行的仕様 |
| **CVE-L4 — アーキテクチャ（Architectural）** | CVE 自体の形式的アンカリング | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure)、米田不変性（Yoneda-invariance）、並行ドメインアンカリング（オートマトン理論、制御理論、分散プロトコル、関数型システム、制度設計） |
| **CVE-L5 — 構造（Structural）** | コーパスレベルの不変条件 | 再生成可能性（regenerability）、反脆弱性（antifragility）、最小性（minimality）、階層化アクセス（stratified access）、コーパス特性としての監査クロニクル |
| **CVE-L6 — 反哲学的（Anti-philosophical）** | 構造的レジスタ禁止則 | 存在論的宣言、正当化としての伝統的訴え、現象学的訴え、権威的訴え、解釈的身振り（[分節衛生](./articulation-hygiene.md)を参照） |

これら 2 つの階層化は、同じアーキテクチャ法則の**互換な精密化（compatible refinements）**です。

| Verum 層 | それが内部で動作する普遍的 CVE 層 | 関係 |
|---|---|---|
| Verum L0（対象 — コード、値、定理言明） | CVE-L0 | 具体的主張の精密化 |
| Verum L1（証明項 / 証明書） | CVE-L0 | 具体的主張の精密化（証明もまた 1 つの対象である） |
| Verum L2（証明手法 — タクティク / 検証戦略） | CVE-L2（方法論） | Verum のタクティクは 1 つの方法論的プロトコルである |
| Verum L3（メタ理論） | CVE-L4（アーキテクチャ） | メタ理論は形式的アンカリングの一部である |
| Verum L4（アーキテクチャ形状） | CVE-L4（アーキテクチャ） | 名称一致：Verum の形状は運用化されたアーキテクチャ法則である |
| Verum L5（監査レポート） | CVE-L5（構造） | レポートはコーパスレベルの構造的成果物である |
| Verum L6（フレームそのもの） | CVE-L6（反哲学的） | 名称一致：CVE のそれ自身への自己適用 |

両方の階層化は*アーキテクチャ形状*の層である L4 で整合します。ゲートごとのアーキテクチャ診断は L4 の形状チェックを L0/L1 の証明リプレイと分けて報告し、`verum audit --bundle` は診断サマリーが形式的証明と混同されないよう `l4_load_bearing: false` を維持します。他の箇所での相違は提示上の規約であり、アーキテクチャ上の不一致ではありません。

ほとんどの Verum エンジニアリング作業ではローカルな階層化が運用上の語彙となり、ドメイン横断的な CVE アーキテクチャ作業（例：非 Verum 知識体系への CVE の適用）では普遍的写像が標準となります。

## 12. ATS-V 独自の L0..L7 サブ層 — 明確化 {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V は、自身の実装を体系化するために*内部サブ層* L0..L7（例：L0 アーキテクチャプリミティブ、L1 cog レベルアノテーション、L2 cog 間チェック、L3 カタログパターンなど）を使用します。これらのサブ層は*完全に CVE-L4 の内部に*棲息しています — アーキテクチャ形状層に対する実装レベルの粒度です。

名前の衝突は前置詞によって曖昧性が解消されます。

- 普遍的 CVE フレームを議論するときは、`CVE-Ln` を前置します：CVE-L0、CVE-L4、CVE-L6。
- Verum の検証スタック（本ページの主要な階層化）を議論するときは、`Verum-Ln` を前置します：Verum-L0、Verum-L4（名称により CVE-L4 と一致）。
- ATS-V の内部構成（Verum-L4 = CVE-L4 内部のサブ層）を議論するときは、`ATS-V-Ln` を前置します：ATS-V-L0、ATS-V-L4。

前置詞なしに規約を混在させる文書は、L6 分節衛生チェック — CVE 分節衛生（`CveAh`）帯域における [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — の候補となります。

## 13. 相互参照 {#13-cross-references}

[three-axes §5](./three-axes.md#5-cross-references) で導入された規約による関係マーカー：

- *frame:* [CVE 概要](./overview.md) — 普遍的な CVE アーキテクチャ法則。
- *frame:* [3 つの軸](./three-axes.md) — 本階層化が体系化する C/V/E 軸。
- *refinement:* [7 つの構成](./seven-configurations.md) — 同じ軸を特殊化する真理値表。
- *refinement:* [7 つの標準シンボル](./seven-symbols.md) — 同じ軸を特殊化するグリフ分類法。
- *specialisation:* [分節衛生](./articulation-hygiene.md) — 最上位層における CVE-L6 レジスタ禁止則の規律。
- *operationalisation:* [監査プロトコル](../audit-protocol.md) — 層を横断して診断を結合するゲートランナー。
