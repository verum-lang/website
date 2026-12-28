---
sidebar_position: 3
title: "CVE — 7 つの構成"
description: "厳密に 7 つの標準的な CVE シンボルを生み出す C/V/E 軸上の真理値表。なぜ他のセルは安定なステータスに写像されないのか。"
slug: "/ja/docs/architecture-types/cve/seven-configurations"
locale: "ja"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "d031fc76c6d717e2"
---

# CVE — 7 つの構成 {#cve-seven-configurations}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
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

`Lifecycle`: `[T]` 七セル閉包（seven-cell closure）の定理 — $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ とする 27 セルの構成空間 $\mathcal{M}^3$ は、移行写像のもとで §1 の生産的構成（6 つの生産的グリフに加えて、$\mathcal{M}^3$ の外側に位置するメタ状態 `[✗]` Retracted）へと崩壊します。構成的証拠：下の §9 が明示的な移行先を伴う全 27 セルを列挙しています。検証器：`crates/verum_kernel/tests/k_arch_v_alignment.rs` のクロスサイド・ピン `pin_seven_configurations_closure_exhaustive` がテスト時に場合分けを再実行します。実行可能性：`core/architecture/types.vr` 内の証拠関数 `seven_configurations_closure_witness(c, v, e)`（`crates/verum_kernel/src/arch.rs` にミラーリング）が、任意の入力セルに対して標準的な生産的グリフを返します。

3 つの軸 C / V / E はそれぞれ 3 つの値（あり / 部分的または条件付き / なし）を取り、27 セルの空間を生み出します。その 27 セルのうち、実際に**生産的（productive）なのは 7 つだけ**です — 残りは非整合（コンストラクタを持たない検証可能な主張は退化している）であるか、不安定（コンストラクタを持たない実行可能な主張は運用上スタブである）かのいずれかです。

7 つの生産的セルが、7 つの標準的な CVE 構成です。本ページでは、真理値表の意味論を示し、非生産的セルがなぜ除外されるのかを説明し、各生産的セルの実例を挙げます。

## 1. 7 つの生産的構成 {#1-the-seven-productive-configurations}

| # | C | V | E | グリフ | ステータス |
|---|---|---|---|---|---|
| 1 | あり（present） | あり（present） | あり（present） | `[T]` | Theorem（定理） |
| 2 | あり（present） | 自明（trivial） | あり（present） | `[D]` | Definition（定義） |
| 3 | 条件付き（conditional） | 条件付き（conditional） | 条件付き（conditional） | `[C]` | Conditional（条件付き） |
| 4 | あり（present） | 外部（external） | あり（present） | `[P]` | Postulate（要請） |
| 5 | 部分的（partial） | なし（absent） | なし（absent） | `[H]` | Hypothesis（仮説） |
| 6 | なし（absent） | なし（absent） | なし（absent） | `[I]` | Interpretation（解釈） |
| 7 | 該当なし（n/a） | 該当なし（n/a） | 該当なし（n/a） | `[✗]` | Retracted（撤回） |

各生産的セルは、それぞれ異なる*エンジニアリング上の問い*に答えます。

## 2. セル 1 — C∧V∧E = `[T]` Theorem（定理） {#2-cell-1-c-v-e-t-theorem}

**問い：** *この成果物は構造支持（load-bearing）となるか？*

`[T]` Theorem は取り得る最強のステータスです。3 つの軸すべてが正（positive）です。コンストラクタが存在し、検査が存在し、成果物は実行可能コードに簡約されます。Theorem クラスの成果物は任意のコンテキストから引用でき、任意のターゲットへ抽出できます。

**実例：** インプレースまたは関数型の `List<T>` 反転（長さの保存と要素順序の反転を証明する `ensures` 契約を伴う `List.reverse` など）の `@verify(certified)` 実装が、両方の性質を満たす実行可能な AOT バイナリへコンパイルされる場合です。

## 3. セル 2 — C∧trivial(V)∧E = `[D]` Definition（定義） {#3-cell-2-c-trivial-v-e-d-definition}

**問い：** *これは境界か、それとも定理か？*

`[D]` Definition は取り決めによって境界を定めます。証明すべき定理はありません（V 軸は*自明（trivial）* — 成果物は自分自身の検査です）。コンストラクタは存在します（定義そのもの）。E 軸は自明な意味で存在します（定義は自分自身へと簡約されます）。

**実例：** `type Probability is Float { 0.0 <= self && self <= 1.0 };`。この篩（refinement）は境界を確立しており、この層ではいかなる定理も主張されていません。

V 軸における「自明（trivial）」セルこそが、定義と定理を区別するものです。定義の検証器は「定義が宣言された形状と一致する」というトートロジーです。定理の検証器は非自明な決定手続です。

## 4. セル 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Conditional（条件付き） {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**問い：** *どの仮定のもとでその成果物は成り立つのか？*

`[C]` Conditional は、*列挙された仮定に相対的に* `[T]` クラスです。仮定の外側では、成果物は未定義です。内側では、`[T]` Theorem として読まれます。

**実例：** `fn realpath(path: &Text) -> Result<Text, Error>` は、ホスト OS が POSIX `realpath(3)` の意味論を満たすことを*条件として* Theorem クラスの成果物です。POSIX の外では、この成果物は未定義です。

監査クロニクルはこれらの条件を逐語的に記録するため、条件を外部で検証する監査人は、その監査の特定スコープに対して cog の判定を `[C]` から `[T]` へ引き上げることができます。

## 5. セル 4 — C∧external(V)∧E = `[P]` Postulate（要請） {#5-cell-4-c-external-v-e-p-postulate}

**問い：** *これは内部で証明されたのか、それとも外部から引用されたのか？*

`[P]` Postulate は C 軸と E 軸が正（コンストラクタが存在し、成果物が実行される）ですが、V 軸は*外部*（external）です — すなわち、検証は引用を通じて信頼された外部基盤へ委譲されます。

**実例：** 信頼基盤カーネル規則 `K-Universe-Ascent` は、`@framework(verum_internal_meta, "K-Universe-Ascent")` のもとで引用される `[P]` Postulate です。この規則の健全性は内部で再導出されるのではなくメタ理論から受け入れられるという意味で、検証は*外部*です。

外部 V と内部 V の区別は実質的です。証明証明書リプレイによって*内部的に*検証された主張は `[T]` であり、引用によって*外部的に*検証された主張は `[P]` です。両者は監査クロニクルにおいて異なる扱いを受けます。

## 6. セル 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hypothesis（仮説） {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**問い：** *これは思弁か、下書きか、それとも本番か？*

`[H]` Hypothesis は*部分的*（partial）な C のみを持ちます — 成果物は*定式化*されてはいますが、実現されていません。V 軸と E 軸は欠落しています。Hypothesis は成熟計画（[`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)）を保持するように設計されており、[`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) によって検査されます。（現在のコンパイラパスでは、`@plan(...)` はまだ `DiagnosticContext.has_plan_attribute` にパースされないため、`@plan(...)` 属性が付与されているかどうかにかかわらず、現在 `AP-034` はすべての `Lifecycle.Hypothesis` cog に対して発火します。）

**実例：** 研究用 cog `my_app.experimental.zk_proof` は将来のゼロ知識証明機能を定式化していますが、実装もテストも証明もありません。この cog は、成熟計画（`@plan(target: "v0.5", ...)`）を伴う `[H]` `Lifecycle.Hypothesis(ConfidenceLevel.High)` です。

## 7. セル 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretation（解釈） {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**問い：** *これは単なる散文以上の何かか？*

`[I]` Interpretation は *3 つの軸すべてが欠落*しています。これは記述的な散文にすぎません — 書き留められてはいますが、実現も検証も抽出もされていません。

`[I]` Interpretation は**暫定的なものにすぎません**。成熟したコーパスに含まれる `[I]` エントリはゼロです。`strict: true` モードまたは成熟したコーパス内部で cog を `[I]` として宣言すると、[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) がトリガーされます。

**このステータスがそもそも存在する理由：** 探索段階では、C/V/E のいずれも実現される前に一部の成果物が書き留められます。「todo」や「draft」ではなく `[I]` というステータスを名付けることで、静かな劣化ではなく明示的な移行を強制します。

## 8. セル 7 — n/a = `[✗]` Retracted（撤回） {#8-cell-7-n-a-retracted}

**問い：** *何が試みられ、そして却下されたのか？*

`[✗]` Retracted は CVE 構成ではありません。これは構成空間の*否定*です。成果物は意図的に取り下げられました — 反駁された、非推奨になった、あるいはスコープから除外されたのです。記録は監査クロニクルに*負の例*（negative example）として保存されます。

`[✗]` cog を引用することは [`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) です。

**実例：** レガシーな DES 暗号を実装した cog が、「弱いプリミティブ — NIST SP 800-131A により非推奨」という理由と代替先 `my_app.crypto.aes256_gcm` を付して撤回される場合です。

## 9. 閉包定理 — 網羅的場合分け {#closure-theorem}

> **定理（CVE 七セル閉包）。** $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ を各軸のモード（`CveAxisMode.Positive`、`Partial`、`Absent`）とする。構成空間 $\mathcal{M}^3$ は 27 個のセルを持つ。すべてのセルは `seven_configurations_closure_witness` のもとで §1 の 6 つの生産的グリフ（`[T]`、`[D]`、`[C]`、`[P]`、`[H]`、`[I]`）のいずれか 1 つへ一意に移行し、7 番目のグリフ `[✗]` Retracted はメタ状態（意図的取り下げ）として $\mathcal{M}^3$ の外側に位置する。

証明は $\mathcal{M}^3$ 上の網羅的場合分けによります。ケースのモードは次のとおりです。
- $\checkmark$（`Positive`） — 軸が正（コンストラクタあり、検証器あり、実行可能）；
- $\blacklozenge$（`Partial`） — 軸が部分的（定式化された証拠、条件付き検証、外部委譲、または定義により自明）；
- $\times$（`Absent`） — 軸がなし。

移行写像は運用的です。各セルは生産的セルと*一致する*か、あるいは（[決定規則 §10](#deciding-rule) に従って）成果物が成熟するときに生産的セルへと*移行する*かのいずれかです。

| # | C | V | E | 証拠グリフ | 理由 |
|---|---|---|---|---|---|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | 完全閉包 — §1 のセル 1 と一致 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | 部分的な E は宣言された環境下での E-条件付きへ持ち上げられる |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | `[C]` Conditional | 紙と鉛筆による証明；条件に欠落している抽出器を記録する |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[C]`（デフォルト；V-部分性の種類により `[D]` または `[P]` へ特殊化） | 部分的な V は部分性の種類によって振り分けられる — 下の V-部分的サブ分類を参照 |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | V と E の双方が部分的；連言は条件付き閉包として読まれる |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | `[C]` Conditional | V-部分的かつ E-なしの状態を記録する条件付き閉包 |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | 検証なしで実行されるコード — 証明されるまで成熟計画を伴う `[H]` へ降格 |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | コンストラクタあり、V なし、部分的 E — 仕様のない思弁的実装 |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothesis | V も E もないコンストラクタ — コンパイルは通る裸の定式化 |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditional | 部分的な C は条件付き構成（型付きスキーマまたは有界な参照実装）として読まれる |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | V ありで C と E が部分的 — 条件付き閉包 |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditional | 部分的 C、正の V、E なし — 実行のない証明 |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditional | 部分的 C と V、正の E — 仮定のもとで動作するプロトタイプ |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | すべて部分的 — §1 のセル 3 と一致 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothesis | 部分的 C+V、E なし — 成熟計画を要する賭け（bet） |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | 部分的 C、V なし、正の E — 仕様なしで動作するプロトタイプ、計画を伴う賭け |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | 部分的 C、V なし、部分的 E — 仮説状態 |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothesis | 部分的 C のみ — §1 のセル 5 と一致 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *（暫定）* | C のない V と E は構成的証拠を持たない実行時チェック；C-証拠を追加するか削除しなければならない |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *（暫定）* | より弱い E を伴うセル 19 と同様 — 成熟させるか削除しなければならない |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *（暫定）* | V のみでは運用上空である；暫定的 |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *（暫定）* | C のない E はブラックボックス成果物である；（C-計画を伴う）`[H]` へ成熟させるか削除しなければならない |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *（暫定）* | C のない部分的 V と E — 記述的のみ |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *（暫定）* | 部分的 V のみ — 記述的 |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *（暫定）* | 仕様も証拠もない実行可能コード — 成熟計画（`@plan(...)`）を伴う `[H]` へ成熟させなければならない |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *（暫定）* | 部分的 E のみ — 記述的 |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | 空セル — §1 のセル 6 と一致 |
| $\bot$ | 該当なし | 該当なし | 該当なし | `[✗]` Retracted | $\mathcal{M}^3$ の外側にあるメタ状態：意図的取り下げ；負の例として記録を保存 |

**V-部分的サブ分類（セル 4 で使用）：**

| V-部分的モード | 移行先 |
|---|---|
| `trivial`（取り決めによる定義） | `[D]` Definition（§1 のセル 2） |
| `external`（信頼された引用への委譲） | `[P]` Postulate（§1 のセル 4） |
| `conditional`（宣言された仮定のもとで） | `[C]` Conditional（§1 のセル 3） |

**閉包（証明終）。** $\mathcal{M}^3$ のすべてのセルに一意な生産的移行先が割り当てられました。$\mathcal{M}^3$ における直接の代表元はセル 1（`[T]`）、4（V-部分性の種類に応じて `[D]` / `[P]` / `[C]`）、14（`[C]`）、18（`[H]`）、および 27（`[I]`）であり、それ以外のセルはすべて*暫定的*（transitional）であって、決定規則（§10）がそれらを生産的セル（アクション A — 補充、またはアクション B — 降格）か取り下げ・削除（アクション C）のいずれかへと駆動します。`[✗]` Retracted メタ状態と合わせて、§1 の 7 つの構成が構成空間全体の**安定アトラクタ**です。∎

Verum 側の閉包証拠は `core/architecture/types.vr` の `seven_configurations_closure_witness(c, v, e)`（任意の入力セルに対して最も一般的な生産的グリフ — V-部分的の場合は `[C]` — を返す）であり、`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness` にミラーリングされ、`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_seven_configurations_closure_exhaustive` によってピンテストされています。

## 10. 決定規則 — 3 つのアクション {#deciding-rule}

**成果物の宣言された目的に対して** CVE 閉包が**違反された**場合（[監査の終了](./overview.md#purpose-disclosure)を参照）、監査は 3 つの決定アクションのうち 1 つを適用します。宣言された目的が満たされており、それに対する欠陥が存在しない場合、アクションは適用されません — 成果物はそのまま保存され、監査は終了します（[第 4 の解決](./overview.md#purpose-disclosure)：変更なしの保存）。

### アクション A — 欠落構成要素の補充 {#action-a-replenishment-of-the-missing-component}

欠落している構成要素を妥当な時間内に構築できる場合、構築します。

- **数学の例。** 縮小作用素 $\mathcal{T}$ に関する *「作用素 $\mathcal{T}$ の不動点が存在する」* は、V 軸（バナッハの定理）を満たしますが C 軸（明示的な証拠がない）を満たしません。補充：反復手続 $x_{n+1} = \mathcal{T}(x_n)$ を記述して収束を証明します。極限点が構成的証拠となり、E 軸は自動的に従います。構成 V → CVE⁺。
- **ソフトウェア工学の例。** 仕様が参照実装なしに API を主張している場合、C 軸が違反されています。補充：参照実装を書き、テスト群で検証します。構成 V → CVE⁺。
- **法体系の例。** 法令が実現手続なしに権利を宣言している場合、E 軸が違反されています。補充：適用手続を策定し、下位法令によって批准します。構成 CV → CVE⁺。

### アクション B — ステータス降格 {#action-b-status-downgrade}

妥当な時間内に補充が不可能な場合、成果物のステータスを実際の構成を反映したものへ降格させます。証明も反例もない仮説はステータス `[H]`（あるいはそのドメインにおける類推：バックログ項目、未解決の科学的問題、保留中の法案）へ移行します。

### アクション C — 削除 {#action-c-deletion}

補充も降格も妥当な結果をもたらさない場合、その成果物は削除されます。典型的なケースは、同一化が生じる圏を指定せず、かつ概念間の形式的関手も伴わずに *「X は Y である」* と主張する形而上学的言明であり、CVE 構成を持ちません。削除します。

### ステータス不明確な主張の普遍的除去 {#universal-removal-of-unclear-status-assertions}

`[T]` 成熟集約ステータスを主張するすべての CVE-L5 コーパスは、**明確な CVE-L0 構成を持たない**主張を排除します。このメカニズムはドメインごとに特殊化されます。数学理論では、ステータス `[I]` の CVE-L0 主張は標準版の前に除去されます。ソフトウェア工学では、*"TODO: figure out"* コメントはリリース前に解消されます。法体系では、明確な適用手続を欠く規範は法典化の際に除去されます。標準規格では、曖昧な表現は最終化の際に除去されます。CVE-L5 成熟度述語は次のとおりです：**コーパス内のすべての CVE-L0 成果物は、[7 シンボル分類法](./seven-symbols.md)からの明示的なステータスによって固定された、正確に決定された CVE 構成を持つ**。

### 表形式の解決規則 {#solving-rule-in-tabular-form}

[監査プロトコル](../audit-protocol.md#purpose-termination)に従います（Verum／カーネル側の閾値型では `C` が `CveThresholdK` に対応します）。

| C / V / E 回答の構成 | アクション |
|---|---|
| 3 つすべて「Yes」 | CVE 閉包済み、成熟ステータス、保存 |
| 2 つ「Yes」＋ 1 つ「No」または「部分的」 | アクション A（補充）またはアクション B（降格） |
| 1 つ「Yes」＋ 2 つ「No」または「部分的」 | アクション B（仮説への降格）またはアクション C（削除） |
| 3 つすべて「No」 | アクション C（削除） |

決定規則はドメイン間で一様であり、各軸に対する「Yes」/「部分的」/「No」の基準のみがドメインによって異なります。

## 11. 真理値表は*閉じている* {#11-the-truth-table-is-closed}

新しい生産的構成を追加するには、C/V/E モードの新しい組み合わせか、あるいはいずれかの軸における新しいモード（あり / 部分的 / 条件付き / 外部 / なし を超えるもの）が必要になります。Verum の設計制約として、7 つの構成は*閉じて*います。C/V/E モードへの対応する拡張なしに新しいバリアントは許容されません。

この閉包性こそが *L6 におけるフレームの C-正性（C-positiveness）* です — CVE フレームワークは自身に問われたとき、「7 つの標準構成が真理値表の厳密な生産的セルである」と答えます。新しい構成はこの回答を反証することになります。

## 12. 相互参照 {#12-cross-references}

[3 つの軸 §5](./three-axes.md#5-cross-references) で導入された規約による関係マーカー：

- *frame:* [CVE 概要](./overview.md) — 普遍的なフレーム。
- *frame:* [3 つの軸](./three-axes.md) — 本ページがその真理値表を列挙する C / V / E 次元。
- *specialisation:* [7 つの標準シンボル](./seven-symbols.md) — 7 つのセルのグリフリファレンス。
- *refinement:* [7 つの層](./seven-layers.md) — 同じ構成を通じた CVE の階層的適用。
- *refinement:* [分節衛生](./articulation-hygiene.md) — CVE-L6 レジスタ禁止則の規律。
- *operationalisation:* [Lifecycle プリミティブ](../primitives/lifecycle.md) — 7 つのグリフを保持する ATS-V プリミティブ。
