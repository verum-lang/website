---
sidebar_position: 3
title: "CVE — 7 つの構成"
description: "厳密に 7 つの標準的な CVE シンボルを生み出す C/V/E 軸上の真理値表。なぜ他のセルは安定なステータスに写像されないのか。"
slug: "/ja/docs/architecture-types/cve/seven-configurations"
locale: "ja"
canonicalId: "architecture-types/cve/seven-configurations"
canonicalSha256: "37d0d75096a9c753"
---

# CVE — 7 つの構成 {#cve-seven-configurations}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "C/V/E truth-table specification + deciding rule + universal-removal predicate",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: None,
}
```

`Lifecycle`: `[T]` 七セル閉包（seven-cell closure）の定理 —
$\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ とする 27 セルの構成空間 $\mathcal{M}^3$ は、
移行写像のもとで §1 の厳密に 7 つの生産的構成と `[✗]` Retracted（撤回）へと崩壊します。
構成的証拠：下の §9 が明示的な移行先を伴う全 27 セルを列挙しています。
検証器：クロスサイドのピン `pin_seven_configurations_closure_exhaustive` がビルド時に場合分けを再実行します。
実行可能性：`core/architecture/types.vr` 内の証拠関数 `seven_configurations_closure_witness(c, v, e)` が、
任意の入力セルに対して標準的な生産的グリフを返します。

3 つの軸 C / V / E はそれぞれ 3 つの値（あり / 部分的または条件付き / なし）を取り、
27 セルの空間を生み出します。
その 27 セルのうち、実際に**生産的（productive）なのは 7 つだけ**です —
残りは非整合（コンストラクタを持たない検証可能な主張は退化している）であるか、
不安定（コンストラクタを持たない実行可能な主張は運用上スタブである）かのいずれかです。

7 つの生産的セルが、7 つの標準的な CVE 構成です。
本ページでは、真理値表の意味論を示し、非生産的セルがなぜ除外されるのかを説明し、
各生産的セルの実例を挙げます。

## 1. 7 つの生産的構成 {#1-the-seven-productive-configurations}

| # | C | V | E | グリフ | ステータス |
|---|---|---|---|-------|--------|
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

`[T]` Theorem は取り得る最強のステータスです。
3 つの軸すべてが正（positive）です。
コンストラクタが存在し、検査が存在し、成果物は実行可能コードに簡約されます。
Theorem クラスの成果物は任意のコンテキストから引用でき、任意のターゲットへ抽出できます。

**実例：** `core.collections.list_reverse` はリストを反転すると長さが保存され順序が逆転することを証明しており、
その関数は両方の性質を満たす実行可能な AOT バイナリへとコンパイルされます。

## 3. セル 2 — C∧trivial(V)∧E = `[D]` Definition（定義） {#3-cell-2-c-trivial-v-e-d-definition}

**問い：** *これは境界か、それとも定理か？*

`[D]` Definition は取り決めによって境界を定めます。
証明すべき定理はありません（V 軸は*自明（trivial）* — 成果物は自分自身の検査です）。
コンストラクタは存在します（定義そのもの）。
E 軸は自明な意味で存在します（定義は自分自身へと簡約されます）。

**実例：** `type Probability is Float { 0.0 <= self && self <= 1.0 };`。
この篩（refinement）は境界を確立しており、この層ではいかなる定理も主張されていません。

V 軸における「自明（trivial）」セルこそが、定義と定理を区別するものです。
定義の検証器は「定義が宣言された形状と一致する」というトートロジーです。
定理の検証器は非自明な決定手続です。

## 4. セル 3 — cond(C)∧cond(V)∧cond(E) = `[C]` Conditional（条件付き） {#4-cell-3-cond-c-cond-v-cond-e-c-conditional}

**問い：** *どの仮定のもとでその成果物は成り立つのか？*

`[C]` Conditional は、*列挙された仮定に相対的に* `[T]` クラスです。
仮定の外側では、成果物は未定義です。
内側では、`[T]` Theorem として読まれます。

**実例：** `fn realpath(path: &Text) -> Result<Text, Error>` は、
ホスト OS が POSIX `realpath(3)` の意味論を満たすことを*条件として* Theorem クラスの成果物です。
POSIX の外では、この成果物は未定義です。

監査クロニクルはこれらの条件を逐語的に記録するため、
条件を外部で検証する監査人は、
その監査の特定スコープに対して cog の判定を `[C]` から `[T]` へ引き上げることができます。

## 5. セル 4 — C∧external(V)∧E = `[P]` Postulate（要請） {#5-cell-4-c-external-v-e-p-postulate}

**問い：** *これは内部で証明されたのか、それとも外部から引用されたのか？*

`[P]` Postulate は C 軸と E 軸が正（コンストラクタが存在し、成果物が実行される）ですが、
V 軸は*外部*（external）です — すなわち、検証は引用を通じて信頼された外部基盤へ委譲されます。

**実例：** 信頼基盤カーネル規則 `K-Universe-Ascent` は、
`@framework(verum_internal_meta, "K-Universe-Ascent")` のもとで引用される `[P]` Postulate です。
この規則の健全性は内部で再導出されるのではなくメタ理論から受け入れられるという意味で、
検証は*外部*です。

外部 V と内部 V の区別は実質的です。
SMT 証明書の証明リプレイによって*内部的に*検証された主張は `[T]` であり、
引用によって*外部的に*検証された主張は `[P]` です。
両者は監査クロニクルにおいて異なる扱いを受けます。

## 6. セル 5 — partial(C)∧absent(V)∧absent(E) = `[H]` Hypothesis（仮説） {#6-cell-5-partial-c-absent-v-absent-e-h-hypothesis}

**問い：** *これは思弁か、下書きか、それとも本番か？*

`[H]` Hypothesis は*部分的*（partial）な C のみを持ちます —
成果物は*定式化*されてはいますが、実現されていません。
V 軸と E 軸は欠落しています。
Hypothesis は成熟計画（[`@plan(...)`](../primitives/lifecycle.md#4-6-hypothesis-confidence-confidencelevel-h)）を保持しなければならず（MUST）、
そうでなければその cog は [`AP-034 HypothesisWithoutMaturationPlan`](../anti-patterns/articulation.md#ap-034) をトリガーします。

**実例：** 研究用 cog `my_app.experimental.zk_proof` は将来のゼロ知識証明機能を定式化していますが、
実装もテストも証明もありません。
この cog は `@plan(target: "v0.5", ...)` を伴う `[H] Hypothesis(High)` です。

## 7. セル 6 — absent(C)∧absent(V)∧absent(E) = `[I]` Interpretation（解釈） {#7-cell-6-absent-c-absent-v-absent-e-i-interpretation}

**問い：** *これは単なる散文以上の何かか？*

`[I]` Interpretation は *3 つの軸すべてが欠落*しています。
これは記述的な散文にすぎません — 書き留められてはいますが、実現も抽出もされていません。

`[I]` Interpretation は**暫定的なものにすぎません**。
成熟したコーパスに含まれる `[I]` エントリはゼロです。
`strict: true` モードでは、cog を `[I]` として宣言すると
[`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035) がトリガーされます。

**このステータスがそもそも存在する理由：** 探索段階では、
C/V/E のいずれも実現される前に一部の成果物が書き留められます。
「todo」や「draft」ではなく `[I]` というステータスを名付けることで、
静かな劣化ではなく明示的な移行を強制します。

## 8. セル 7 — n/a = `[✗]` Retracted（撤回） {#8-cell-7-n-a-retracted}

**問い：** *何が試みられ、そして却下されたのか？*

`[✗]` Retracted は CVE 構成ではありません。
これは構成空間の*否定*です。
成果物は意図的に取り下げられました — 反駁された、非推奨になった、あるいはスコープから除外されたのです。
記録は監査クロニクルに*負の例*（negative example）として保存されます。

`[✗]` cog を引用することは
[`AP-033 RetractedCitationUse`](../anti-patterns/articulation.md#ap-033) です。

**実例：** レガシーな DES 暗号を実装した cog が、
「弱いプリミティブ — NIST SP 800-131A により非推奨」という理由と
代替先 `my_app.crypto.aes256_gcm` を付して撤回される場合です。

## 9. 閉包定理 — 網羅的場合分け {#closure-theorem}

> **定理（CVE 七セル閉包）。**
> $\mathcal{M} = \{\checkmark, \blacklozenge, \times\}$ を各軸のモード（正、部分的、なし）とする。
> 構成空間 $\mathcal{M}^3$ は 27 個のセルを持つ。
> すべてのセルは、§1 の 7 つの生産的構成のいずれか 1 つへと一意に移行し、
> これに加えてメタ状態（意図的取り下げ）であることによって $\mathcal{M}^3$ の外側に位置する
> 特殊ケースの第 8 のグリフ `[✗]` Retracted が存在する。

証明は $\mathcal{M}^3$ 上の網羅的場合分けによります。
ケースのモードは次のとおりです：
- $\checkmark$ — 軸が正（コンストラクタあり、検証器あり、実行可能）；
- $\blacklozenge$ — 軸が部分的（定式化された証拠、条件付き検証、
  外部委譲、または定義により自明）；
- $\times$ — 軸がなし。

移行写像は運用的です。
各セルは生産的セルと*一致する*か、あるいは（[決定規則 §10](#deciding-rule) に従って）
成果物が成熟するときに生産的セルへと*移行する*かのいずれかです。

| # | C | V | E | 移行先 | 理由 |
|---|---|---|---|--------|------|
| 1 | $\checkmark$ | $\checkmark$ | $\checkmark$ | `[T]` Theorem | 完全閉包 — §1 のセル 1 と一致 |
| 2 | $\checkmark$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | 部分的な E は宣言された環境下での E-条件付きへ持ち上げられ、三つ組は $\blacklozenge \blacklozenge \blacklozenge$ と読まれる |
| 3 | $\checkmark$ | $\checkmark$ | $\times$ | E="not extractable" を伴う `[C]` Conditional | 紙と鉛筆による証明；条件に欠落している抽出器を記録する |
| 4 | $\checkmark$ | $\blacklozenge$ | $\checkmark$ | `[D]` Definition（V が自明）または `[P]` Postulate（V が外部）または `[C]` Conditional（V が条件付き） | 部分的な V は部分性の種類によって振り分けられる — 下の V-部分的サブ分類を参照 |
| 5 | $\checkmark$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | V と E の双方が部分的；連言は条件付き閉包として読まれる |
| 6 | $\checkmark$ | $\blacklozenge$ | $\times$ | E-条件を伴う `[C]` Conditional | 条件付きへ降格；条件は V-部分的かつ E-なしの状態を記録する |
| 7 | $\checkmark$ | $\times$ | $\checkmark$ | V="TODO: prove" を伴う `[C]` *（暫定のみ）*、または `@plan(...)` を伴う `[H]` Hypothesis への降格 | 実行されるが仕様のないコード；暫定セルであり、`[T]` へ成熟させるか降格させなければならない |
| 8 | $\checkmark$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | コンストラクタあり、V なし、部分的 E — 仕様のない思弁的実装 |
| 9 | $\checkmark$ | $\times$ | $\times$ | `[H]` Hypothesis | V も E もないコンストラクタ — コンパイルは通る裸の定式化 |
| 10 | $\blacklozenge$ | $\checkmark$ | $\checkmark$ | `[C]` Conditional | 部分的な C は条件付き構成（型付きスキーマまたは有界な参照実装）として読まれる |
| 11 | $\blacklozenge$ | $\checkmark$ | $\blacklozenge$ | `[C]` Conditional | 3 軸すべてが部分的 — 標準的な条件付き |
| 12 | $\blacklozenge$ | $\checkmark$ | $\times$ | `[C]` Conditional | 部分的 C、正の V、E なし — 実行のない証明 |
| 13 | $\blacklozenge$ | $\blacklozenge$ | $\checkmark$ | `[C]` Conditional | 部分的 C と V、正の E — 動作するプロトタイプ |
| 14 | $\blacklozenge$ | $\blacklozenge$ | $\blacklozenge$ | `[C]` Conditional | すべて部分的 = 標準的な条件付き状態 |
| 15 | $\blacklozenge$ | $\blacklozenge$ | $\times$ | `[H]` Hypothesis | 部分的 C+V、E なし — 成果物は成熟計画を伴う*賭け*（bet）である |
| 16 | $\blacklozenge$ | $\times$ | $\checkmark$ | `[H]` Hypothesis | 部分的 C、V なし、正の E — 仕様なしで動作するプロトタイプ、計画を伴う賭け |
| 17 | $\blacklozenge$ | $\times$ | $\blacklozenge$ | `[H]` Hypothesis | 部分的 C、V なし、部分的 E — 標準的な仮説状態 |
| 18 | $\blacklozenge$ | $\times$ | $\times$ | `[H]` Hypothesis | 部分的 C のみ — 標準的な仮説状態、§1 のセル 5 と一致 |
| 19 | $\times$ | $\checkmark$ | $\checkmark$ | `[I]` Interpretation *（暫定のみ）* — 成熟させなければならない：C-証拠を追加するか降格させる | C のない V と E は、運用上は証拠を生成しない実行時アサーション（`@verify(runtime)`）であり、`[T]` または削除への途上にある退化セルである |
| 20 | $\times$ | $\checkmark$ | $\blacklozenge$ | `[I]` *（暫定のみ）* | より弱い E を伴うセル 19 と同様 — 成熟させるか削除しなければならない |
| 21 | $\times$ | $\checkmark$ | $\times$ | `[I]` *（暫定のみ）* | V のみでは運用上空である；暫定的 |
| 22 | $\times$ | $\blacklozenge$ | $\checkmark$ | `[I]` *（暫定のみ）* | C のない E はブラックボックス成果物である；（C-計画を伴う）`[H]` へ成熟させるか削除しなければならない |
| 23 | $\times$ | $\blacklozenge$ | $\blacklozenge$ | `[I]` *（暫定のみ）* | C のない部分的 V と E — 記述的のみ |
| 24 | $\times$ | $\blacklozenge$ | $\times$ | `[I]` *（暫定のみ）* | 部分的 V のみ — 記述的 |
| 25 | $\times$ | $\times$ | $\checkmark$ | `[I]` *（暫定のみ）* | 仕様も証拠もない実行可能コード — `@plan(...)` を伴う `[H]` へ成熟させなければならない |
| 26 | $\times$ | $\times$ | $\blacklozenge$ | `[I]` *（暫定のみ）* | 部分的 E のみ — 記述的 |
| 27 | $\times$ | $\times$ | $\times$ | `[I]` Interpretation | 空セル — §1 のセル 6 と一致 |
| ⊥ | 該当なし | 該当なし | 該当なし | `[✗]` Retracted | $\mathcal{M}^3$ の外側にあるメタ状態：意図的取り下げ；負の例として記録を保存 |

**V-部分的サブ分類（セル 4 で使用）：**

| V-部分的モード | 移行先 |
|----------------|--------|
| `trivial`（取り決めによる定義） | `[D]` Definition（§1 のセル 2） |
| `external`（信頼された引用への委譲） | `[P]` Postulate（§1 のセル 4） |
| `conditional`（宣言された仮定のもとで） | `[C]` Conditional（§1 のセル 3） |

**閉包（証明終）。** $\mathcal{M}^3$ のすべてのセルに一意な生産的移行先（「移行先」列）が割り当てられました。
生産的セルと一致するセルは安定アトラクタ（場合分けのセル 1, 3, 5, 9, 14, 17, 18, 27）であり、
残りの 19 セルは*暫定的*（transitional）であって、
決定規則（§10）がそれらを生産的セル（アクション A — 補充）か
撤回状態（アクション C — 削除）のいずれかへと駆動します。
§1 の 7 つの構成と `[✗]` が、構成空間全体の**安定アトラクタ**です。∎

Verum 側の閉包証拠は `core/architecture/types.vr` で宣言された関数
`seven_configurations_closure_witness(c, v, e)`（任意の入力セルに対して標準的な `Lifecycle` グリフを返す）であり、
`crates/verum_kernel/src/arch.rs::seven_configurations_closure_witness` でクロスサイドミラーリングされ、
`pin_seven_configurations_closure_exhaustive` によってピンテストされています。

## 10. 決定規則 — 3 つのアクション {#deciding-rule}

**成果物の宣言された目的に対して** CVE 閉包が**違反された**場合
（[監査の終了](./overview.md#purpose-disclosure)を参照）、
監査は 3 つの決定アクションのうち 1 つを適用します。
宣言された目的が満たされており、それに対する欠陥が存在しない場合、
アクションは適用されません — 成果物はそのまま保存され、
監査は終了します（[第 4 の解決](./overview.md#purpose-disclosure)：変更なしの保存）。

### アクション A — 欠落構成要素の補充 {#action-a-replenishment-of-the-missing-component}

欠落している構成要素を妥当な時間内に構築できる場合、構築します。

- **数学の例。** 縮小作用素 $\mathcal{T}$ に関する
  *「作用素 $\mathcal{T}$ の不動点が存在する」* は、
  V 軸（バナッハの定理）を満たしますが C 軸（明示的な証拠がない）を満たしません。
  補充：反復手続 $x_{n+1} = \mathcal{T}(x_n)$ を記述して収束を証明します。
  極限点が構成的証拠となり、E 軸は自動的に従います。構成 V → CVE⁺。
- **ソフトウェア工学の例。** 仕様が参照実装なしに API を主張している場合、
  C 軸が違反されています。
  補充：参照実装を書き、テスト群で検証します。構成 V → CVE⁺。
- **法体系の例。** 法令が実現手続なしに権利を宣言している場合、
  E 軸が違反されています。
  補充：適用手続を策定し、下位法令によって批准します。構成 CV → CVE⁺。

### アクション B — ステータス降格 {#action-b-status-downgrade}

妥当な時間内に補充が不可能な場合、
成果物のステータスを実際の構成を反映したものへ降格させます。
証明も反例もない仮説はステータス [H]
（あるいはそのドメインにおける類推：バックログ項目、未解決の科学的問題、保留中の法案）へ移行します。

### アクション C — 削除 {#action-c-deletion}

補充も降格も妥当な結果をもたらさない場合、その成果物は削除されます。
典型的なケースは、同一化が生じる圏を指定せず、かつ概念間の形式的関手も伴わずに
*「X は Y である」* と主張する形而上学的言明であり、CVE 構成を持ちません。
削除します。

### ステータス不明確な主張の普遍的除去 {#universal-removal-of-unclear-status-assertions}

`[T]` 成熟集約ステータスを主張するすべての CVE-L5 コーパスは、
**明確な CVE-L0 構成を持たない**主張を排除します。
このメカニズムはドメインごとに特殊化されます。
数学理論では、ステータス `[I]` の CVE-L0 主張は標準版の前に除去されます。
ソフトウェア工学では、*"TODO: figure out"* コメントはリリース前に解消されます。
法体系では、明確な適用手続を欠く規範は法典化の際に除去されます。
標準規格では、曖昧な表現は最終化の際に除去されます。
CVE-L5 成熟度述語は次のとおりです：
**コーパス内のすべての CVE-L0 成果物は、[7 シンボル分類法](./seven-symbols.md)からの明示的なステータスによって固定された、正確に決定された CVE 構成を持つ**。

### 表形式の解決規則 {#solving-rule-in-tabular-form}

監査プロトコルの [§14.2 決定表](../audit-protocol.md)に従います：

| K₁/V₁/E₁ 回答の構成 | アクション |
|--------------------|-----------|
| 3 つすべて「Yes」 | CVE 閉包済み、成熟ステータス、保存 |
| 2 つ「Yes」＋ 1 つ「No」または「部分的」 | アクション A（補充）またはアクション B（降格） |
| 1 つ「Yes」＋ 2 つ「No」または「部分的」 | アクション B（仮説への降格）またはアクション C（削除） |
| 3 つすべて「No」 | アクション C（削除） |

決定規則はドメイン間で一様であり、
各軸に対する「Yes」/「部分的」/「No」の基準のみがドメインによって異なります。

## 11. 真理値表は*閉じている* {#11-the-truth-table-is-closed}

新しい生産的構成を追加するには、C/V/E モードの新しい組み合わせか、
あるいはいずれかの軸における新しいモード（あり / 部分的 / 条件付き / 外部 / なし を超えるもの）が必要になります。
Verum の設計制約として、7 つの構成は*閉じて*います。
C/V/E モードへの対応する拡張なしに新しいバリアントは許容されません。

この閉包性こそが *L6 におけるフレームの C-正性（C-positiveness）* です —
CVE フレームワークは自身に問われたとき、
「7 つの標準構成が真理値表の厳密な生産的セルである」と答えます。
新しい構成はこの回答を反証することになります。

## 12. 相互参照 {#12-cross-references}

[3 つの軸 §5](./three-axes.md#5-cross-references) で導入された規約による関係マーカー：

- *frame:* [CVE 概要](./overview.md) — 普遍的なフレーム。
- *frame:* [3 つの軸](./three-axes.md) — 本ページがその真理値表を列挙する C / V / E 次元。
- *specialisation:* [7 つの標準シンボル](./seven-symbols.md) — 7 つのセルのグリフリファレンス。
- *refinement:* [7 つの層](./seven-layers.md) — 同じ構成を通じた CVE の階層的適用。
- *refinement:* [分節衛生](./articulation-hygiene.md) — CVE-L6 レジスタ禁止則の規律。
- *operationalisation:* [Lifecycle プリミティブ](../primitives/lifecycle.md) — 7 つのグリフを保持する ATS-V プリミティブ。
