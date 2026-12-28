---
sidebar_position: 6
title: "CVE — 分節衛生（L6）"
description: "反哲学的罠から CVE フレームワークを保護する規律：レジスタ禁止則、自己適用監査、およびフレームワーク自身を検証する L6 層。"
slug: "/ja/docs/architecture-types/cve/articulation-hygiene"
locale: "ja"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — 分節衛生（L6） {#cve-articulation-hygiene-l6}

## 文書の CVE 自己適用 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: `[T]` L6 自己生存の定理（自身に適用されたフレームワークが 3 つのレジスタ禁止則を満たす — 下の §4 を参照）。本ページは自身を監査するチェックそのものを文書化しているため、`self_reference` フィールドは非 `None` です。

CVE フレームワークは再帰的に自己適用可能です。すなわち、他のあらゆる成果物に問いかけるのと同じ 3 つの問いを、*それ自身*にも問いかけます。この再帰的適用こそが、フレームワークに構造支持（load-bearing）としての地位を与えるものです。自身の語彙で自身を分節化できないフレームは、構成上、それが分類すると主張する成果物よりも弱いものになってしまいます。

**分節衛生（Articulation hygiene）**とは、この自己適用を、数は少ないもののよく知られた哲学的罠のクラスから保護する規律です。この衛生規律は CVE の層 **L6** — フレームワークがそれ自身に対して検査される層 — で動作します。

本ページでは、レジスタ禁止則、自己適用監査、および Verum が違反をどのように表面化するかについて解説します。

## 1. なぜ分節規律が必要なのか {#1-why-an-articulation-discipline}

CVE フレームはメタ規律です。これは以下に適用されます。

- 通常のコード（L0）、
- 証明項（L1）、
- 証明手法（L2）、
- メタ理論（L3）、
- アーキテクチャ形状（L4）、
- 監査レポート（L5）、
- フレーム自体（L6）。

L6 では、フレームがフレーム*自身に*適用されます。この再帰は、言語哲学に由来するよく知られたアンチパターンを招き入れます。

- **作用素なき自己参照（Self-reference without operator）。** その主張が*どのレジスタ*に属するかを指定せずに「この文は構成的である」と主張すること。
- **レジスタ衝突（Register collision）。** 単一の主張の中で対象レベルとメタレベルの語彙を混在させること。
- **根拠なき普遍化（Ungrounded universality）。** 普遍性が適用される層を指定せずに「すべての主張は C 型付けされている」と主張すること。

これらの罠は巧妙です。開発中に明白なエラーとして表面化するのではなく、*監査クロニクルにおける論理的矛盾*として表面化します。分節衛生は、そうなる前にこれらを捕捉します。

## 2. レジスタ禁止則の規律 {#2-the-register-prohibition-discipline}

Verum の分節衛生は、L6 において 3 つのレジスタ禁止則を強制します。

### 2.1 禁止則 1 — 作用素なき自己参照の禁止 {#2-1-prohibition-1-no-self-reference-without-operator}

監査クロニクルにおけるすべての CVE 言明は、それが適用される層を明示しなければなりません（MUST）。「この成果物は C-V-E である」という形式の言明は、層が明示されている場合にのみ許容されます。

- 妥当：「CVE-L0 において、`add(2, 3) = 5` は C-V-E である。」
- 妥当：「CVE-L4 において、`payment.checkout` の `Shape` は C-V-E である。」
- 不正：「X は C-V-E である。」（どの層か？対象か？証明か？フレームか？）

レジスタ混在および観測者／レジスタの不一致は、型システムレベルで [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) および [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) によって捕捉され、明示的な作用素証人を持たない自己参照的形状は [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) をトリガーします。

### 2.2 禁止則 2 — 対象レベルとメタレベルの混在の禁止 {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

単一の主張の内部では、すべての項が同じ層に属していなければなりません。L0 の語彙と L4 の語彙を結合した文はレジスタ衝突です。

- 妥当：「関数 `f`（L0）は篩型 `Int { self > 0 }` を持つ。」
- 妥当：「cog `payment.checkout`（L4）は `Lifecycle` `Theorem` を持つ。」
- 不正：「関数 `f` は `Lifecycle` `Theorem` を持つ。」— `f` は L0 であり、`Lifecycle` は L4 です。この言明はレジスタ衝突です。

### 2.3 禁止則 3 — 根拠なき普遍化の禁止 {#2-3-prohibition-3-no-ungrounded-universality}

全称量化（∀、「すべての」、「常に」）は、それらが動く範囲の層を指定しなければなりません。

- 妥当：「すべてのアノテーション付き cog（L4）は `Lifecycle` を持つ。」
- 妥当：「すべてのカーネル規則（L1/L2）は、MSFS 反映塔の `BoundedByOneInaccessible` 段階（L3）において許容される。」
- 不正：「すべての主張は C 型付けされている。」（どの層にわたってか？L0 のみか？すべての層か？）

根拠なき普遍化は 3 つの中で最も微妙です。根拠付けられていない言明はすべての層で真である*可能性はあります*が、量化の範囲が未定義であるため、監査はそれを機械的に検証することができません。

## 3. L6 監査ゲート {#3-the-l6-audit-gate}

これらは監査主張に対するレビュー基準です。現在の `verum audit --bundle` は、すべての診断、引用、およびレポートフィールドにわたる普遍的な L6 自己適用チェックを実装していません。これは `l4_load_bearing: false` を伴う実行診断を出力しますが、すべての分節規則が検査されたことの証明として提示してはなりません。[監査プロトコル](../audit-protocol.md)を参照してください。

CVE 分節衛生帯域（`AP-033`..`AP-040`）における構造化された型レベル述語は、`crates/verum_kernel/src/arch_anti_pattern.rs` に実装されています。コンパイラの ATS-V フェーズ（`phase_ats_v`）では、`AP-033`、`AP-035`（`strict: true` 経由）、`AP-037`、および `AP-038` がパース済みの `@arch_module` 形状に対して直接接続されています。一方、`has_plan_attribute`（`AP-034`）、`in_mature_corpus`（`AP-035` コーパスフラグ）、`observer_role_register_mismatches`（`AP-036`）、および `self_module_path`（`AP-040`）はまだ `phase_ats_v` によって設定されません（また、`parse_foundation` は 6 つの CHL 基盤のみを受け付けるため、`AP-039` は現在、プログラム上のカーネルコンテキストおよび単体／プローブテストを通じて実行されています）。

## 4. 自己適用 — フレームは生存するか {#4-self-application-does-the-frame-survive}

分節衛生の決定的なテストは、CVE フレームをそれ自身に適用したとき、3 つのレジスタ禁止則を*満たす*かどうかです。その答えは、設計上 **Yes** です。

フレームワークの自己適用は次のようになります。

- *「CVE フレームワークは構成的（Constructive）か？」* — CVE-L6 において Yes。フレームワークは Verum の型および監査ディスパッチャとして実現されています。
- *「CVE フレームワークは検証可能（Verifiable）か？」* — CVE-L6 において Yes。CVE グリフから規則へのマニフェストは列挙可能であり、監査されています。
- *「CVE フレームワークは実行可能（Executable）か？」* — CVE-L6 において Yes。すべての監査ゲートは実行可能なサブコマンドです。

各回答はその層（CVE-L6）を指定しています。各回答の語彙は L6 の範囲内にとどまっています。普遍性は特定の層に根拠付けられています。

したがって、フレームワークは自身の分節衛生のもとで*生存（survive）*します。これこそが、CVE を単なる慣習ではなく基盤（foundation）として適格たらしめている性質です。

## 5. なぜ禁止則が必要なのか {#5-why-the-prohibitions-are-necessary}

自然な懐疑論として、*「注意深く適用すればフレームワークが生存するのであれば、なぜあえて禁止則を明示的に表面化させるのか？」*という疑問が生じます。

その答えは次のとおりです。禁止則はフレームワークの*意図された*使用を保護するのではありません。フレームワークの*意図されない*使用を保護するのです。CVE を採用するコードベースは、その散文記述が衛生規律に違反するような監査レポートを生成することがあります。L6 レビュー基準がなければ、レジスタ違反は監査クロニクルへと静かに伝播してしまいます。

したがって、禁止則は*監査クロニクルに対する品質基準*であり、型チェッカがソースコードに対する品質ゲートであるのと同様です。どちらも、静かに誤った成果物が本番環境へ到達するのを防ぎます。

## 6. よくある L6 レジスタ禁止則のトリガー {#6-common-l6-register-prohibition-triggers}

L6 レビュー基準に最も頻繁に違反するのは、次の 3 つのパターンです。

**トリガー 1.** アーキテクチャ概念を記述するために対象レベルの語彙を使用している診断メッセージ：

- 不正：「この*関数*は `Lifecycle` `Theorem` を持つ。」
- 妥当：「この *cog* は `Lifecycle` `Theorem` を持つ。」

**トリガー 2.** 層を指定せずに複数の層を横断して集計している監査サマリー：

- 不正：「構成的成果物の総数: 1024。」
- 妥当：「CVE-L0 構成的成果物の総数: 1024。CVE-L4 構成的成果物の総数: 64。」

**トリガー 3.** 層の遷移を文書化せずに結果を持ち上げているフレームワーク引用：

- 不正：「`@framework(joux_2009, "Theorem 4.2")` のもとで引用。」
- 妥当：「`@framework(joux_2009, "Theorem 4.2 — generic group lower bound")` のもとで引用。」（この引用は*どの層*における*どの種類*の定理かを指定しています）

各トリガーに対する修正は、クロニクルレビューおよび診断メッセージ作成の際に機械的に行えます。

## 7. L6 ↔ CVE-AH の接続 {#7-the-l6-cve-ah-connection}

L6 における分節衛生は、4 つの構造支持（load-bearing）アンチパターンを通じて CVE 分節衛生帯域（CVE-AH）に接続します。

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — 観測者のロールが主張内容のレジスタと不一致である状態。MTAC の [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029) とは区別されます。`AP-029` はアーキテクチャ上の決定（逆随伴なしで主張されたリファクタリング）で発火するのに対し、`AP-036` は観測者レジスタと主張内容が食い違う監査クロニクルの散文で発火します。
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — `CognitiveSubstrate` が宣言されていない厳格モードの `[T]` cog。基質（substrate）の自己開示は L6 衛生の一部です。[概要 §4.1 基質の開示](./overview.md#substrate-disclosure)を参照してください。
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — `FormalAnchoring` が宣言されていない非 CHL 基盤（`CustomFoundation`）下の `[T]` cog。アーキテクチャ法則がドメインを越えて拡張されるのは、並行するアンカリングが明示的に命名されている場合のみです。[概要 §4.2 形式的アンカリングの境界](./overview.md#anchoring-disclosure)を参照してください。
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — `SelfReferenceWitness` が宣言されていない自己参照的 `Shape` パターン。下記の[自己参照規律](#self-reference-spec)（「自己 X（self-X）は決して使わず、常に作用素＋不動点とする」）を運用化します。アーキテクチャ改訂における未解決の不変条件 **R4** を閉じます。

L6 クロニクルレビュー規則と組み合わせることで、散文レベルのレジスタ衝突をレビュー規則がカバーし、`AP-036`、`AP-038`、`AP-039`、および `AP-040` が型システムレベルのレジスタ衝突と証人なき自己参照的構成を捕捉します。

## 8. 自己参照：型レベル規律としての作用素＋不動点 {#self-reference-spec}

> **セクション宣言。** `FormalAnchoring`: `CurryHowardLawvere` — バナッハ（Banach）/ タルスキ（Tarski）/ アダメク（Adamek）はすべて CHL アンカリング内に属します（圏論的不動点定理）。`Substrate`: `AnalyticDecompositional`。`Lifecycle`: `[T]` アーキテクチャ法則の定理（[`AP-040`](../anti-patterns/articulation.md#ap-040) を通じて運用化）。

分節衛生の原則は、CVE 閉包を**自己参照的構成物**へ特殊化したものであり、CVE-L4（アーキテクチャ法則）で述べられ、[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) を通じて CVE-L0 で運用化されます。

> **原則（CVE-L4）。** CVE-L0 で許容されるすべての自己参照的構成物 $X$ について、その構成物の同一性は「$X$ は $X$ である」という裸の主張ではなく、CVE-L4 で引用された不動点定理のもとで明示的に命名された作用素 $\mathcal{T}_X$ の不動点 $\mathrm{Fix}(\mathcal{T}_X)$ である。

CVE 分解は次のとおりです。

| 軸 | 実現 |
|---|---|
| **C** | 作用素 $\mathcal{T}_X$ が**構成的に**与えられる — 引数に対する明示的な変換規則 |
| **V** | 不動点の存在が不動点定理によって**証明される**：縮小作用素に対するバナッハ（Banach）、単調写像に対するタルスキ＝クナスター（Tarski–Knaster）、余完備圏上の連続関手に対するアダメク（Adamek） |
| **E** | 不動点が**計算される** — 反復 $x_{n+1} = \mathcal{T}_X(x_n)$、$x = \lim x_n$ がプログラムとなる |

この原則は、自己参照が生じるあらゆるドメインに適用されます。

| ドメイン | 自己 X（self-X）形式 | 分節衛生 |
|---|---|---|
| 数学 | 「自分自身を含まないすべての集合の集合」 | そのような点が存在し一意となる圏における作用素＋不動点 |
| ソフトウェア工学 | 自己書き換えコード | 型安全なメタプログラミング環境；まず変換作用素を構成し、次に安定点を見出す |
| 法体系 | 自身の改正を規律する憲法 | 形式的な改正手続（作用素）＋ 改正の反復のもとで存続する安定な憲法としての不動点 |
| AI アーキテクチャ | 自己修正型学習プロセス | メタ学習作用素 ＋ メタ学習のもとで存続する安定なアーキテクチャとしての不動点 |
| 組織構造 | 自身を再編する組織 | 形式的な再編手続（作用素）＋ 安定な構造としての不動点 |

分節衛生技法は、不可能性定理（no-go theorem）群（ラッセル、ゲーデル、タルスキ、ローヴェア、およびそれらの一般化）に対する**構成的バイパス**です。これらの定理が示すように、完全な体系においては、いかなる「自己 X」定式化もパラドックスを招きます。この衛生規律は、パラドックスに陥ること**なく**自己参照的構成物を扱うための運用上の方法を提供します。すなわち、「自己 X」の代わりに、適切な圏における作用素とその不動点を用いるのです。これは数学だけでなく、これらの不可能性定理の類推が働くあらゆるドメイン（計算可能性理論を通じたソフトウェアシステム、全自己検証に関する不可能性定理を通じた法体系など）に適用可能です。

運用上の解釈は次のとおりです。**CVE-L0（対象レベル）において、自己参照的主張は、CVE-L4 の不動点クラス定理のもとで明示的に命名された作用素の不動点として再分節化された場合にのみ許容されます。** 明示的な `SelfReferenceWitness` を持たない CVE-L0 の自己参照的 `Shape` 宣言はすべて、運用上ラッセルのパラドックスの構成と区別がつきません。「X は X である」という裸の主張（あるいはその CVE-L0 における類推 — `composes_with` に自身を引用する cog、cog 自身のホロンを標的とするケイパビリティ、自身の改正手続を批准する憲法）は、[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)（厳格モードでは `Error`、それ以外は `Warning`）をトリガーします。

Verum は、2 つの第一級型と 1 つの専用アンチパターンを通じてこの規律を運用化します。

### 8.1 2 つの第一級型 {#8-1-the-two-new-types}

#### 普遍性質分類器 {#fixpoint-class-universal}

圏論的には、不動点定理とは、選ばれた圏 $\mathcal{C}$ と選ばれた自己射のクラス $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$ に対して、すべての $\mathcal{T} \in \mathcal{E}$ が不動点 $\mathrm{Fix}(\mathcal{T})$ を持ち — そして該当する場合にはその不動点が一意である — という主張です。したがって、不動点証拠の型は三つ組 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ によって添字付けられます。

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Verum 側の `FixpointClass`（`core.architecture.types.FixpointClass`、`verum_kernel::arch::FixpointClass` にミラーリング）は、この普遍分類器に直接棲息しています。すなわち、各構成要素が独立した列挙型であるレコード型 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$ です。

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

3 つの名前付き定理 — バナッハ（Banach）、タルスキ＝クナスター（Tarski–Knaster）、アダメク（Adamek） — は、標準的な $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ の三つ組を固定する**スマートコンストラクタ（smart constructors）**によって生成されます。

| スマートコンストラクタ | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | 一意性 |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | 一意 |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | 存在は保証される；一意性は条件付き |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | 標準同型を除いて一意（始代数） |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | 引用に従う |

証人は `fixpoint_class_banach()`（カーネル側の `verum_kernel::arch::FixpointClass::banach()` に対応）を呼び出すことでエルゴノミクスに構築できる一方、圏と自己射クラスを平坦なタグの内側に隠蔽するのではなく、第一級の問い合わせ可能なフィールドとして公開します。

この三つ組は**オープン**です。他の名前付き定理（束バリアントのクナスター＝タルスキ定理、dcpo 上のクリーネの不動点定理、コンパクト凸集合の連続自己写像に対するブラウワーの定理、代数的位相写像に対するレフシェッツの定理など）は、`@framework(...)` 引用を伴う `fixpoint_class_custom_fixpoint(citation)` を通じて許容され、`verum audit --framework-axioms` によって列挙可能です。プロジェクトのフレームワークレジストリに新しい不動点定理が追加されても、普遍分類器はいずれの列挙型も変更することなく拡張されます。

クロスサイドの整合性（Cross-side parity）：すべてのスマートコンストラクタとすべての構成要素列挙型のバリアントは、`crates/verum_kernel/tests/k_arch_v_alignment.rs` の `pin_fixpoint_class_four_canonical` によってピンテストされています。

**`SelfReferenceWitness`**（`core.architecture.types.SelfReferenceWitness`）は、作用素＋不動点のペアと、引用される不動点クラスをパッケージ化します。

```verum
public type SelfReferenceWitness is {
    operator: Text,        // path to the cog implementing T_X
    fixed_point: Text,     // path to the cog implementing Fix(T_X)
    fixpoint_class: FixpointClass,
};
```

この証拠は、`purpose`、`substrate`、`anchoring`、`e_sense` と並んで `ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`（`core.architecture.types.ShapeDeclarations`）に格納されます。`crates/verum_kernel/src/arch_anti_pattern.rs` にある `AP-040` の述語 `check_self_reference_without_operator` は、その `Shape` が自己 X パターンを示す任意の cog が非 `None` の証拠を保持することを強制します。

### 8.2 検出規則（AP-040） {#8-2-the-detection-rule-ap-040}

`verum_kernel::arch_anti_pattern::check_self_reference_without_operator`（カーネル単体テストおよび `arch_probe` で実行されています。`ctx.self_module_path` はまだ `phase_ats_v` や `verum audit --arch-corpus` によって設定されません）において、cog の `Shape` が**自己 X（self-X）パターン**を示すのは、`self_path` が空でなく、かつ以下のうち少なくとも 1 つが成り立つ場合です。

1. `composes_with` にその cog 自身のモジュールパス（`self_path`）が現れる（最も一般的なバリアント）。
2. `exposes` または `requires` 内の `Capability.Read` または `Capability.Write` エントリが、`self_path` を含むタグ文字列を持つリソースを標的としている（例：`synarc.governance.constitution` cog からの `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`）。
3. `exposes` または `requires` 内の `Capability.CustomCapability(tag)` のタグに `self_path` が含まれている（例：`synarc:holon/<self>`）。

自己 X が存在する場合、`Shape.declarations.self_reference` が明示的な証拠を保持していない限り `AP-040` が発火します（厳格モードでは `Error`、それ以外は `Warning`）。

### 8.3 実例 — 憲法改正 cog {#8-3-worked-example-a-constitution-amendment-cog}

**証拠なし（`self_module_path` が指定された場合に AP-040 をトリガー）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations omitted: strict mode triggers AP-037/AP-038, and AP-040
    // rejects the unwitnessed self-reference when self_module_path is checked
)
module synarc.governance.constitution;
```

この cog は `composes_with` に自分自身を引用しています（ラッセルのパラドックス形状：「憲法は憲法から構成される」）。`check_self_reference_without_operator` のもとでは、厳格モードが `Error` 重大度でこの宣言を拒否します。

**証拠あり（AP-037、AP-038、および AP-040 により許容）：**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, witnessed
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

この証拠は、裸の自己 X を次のように再分節化します。*憲法は、バナッハ（Banach）の定理のもとにおける改正作用素の一意な不動点である*。`self_reference` が存在するため `AP-040` はこの cog を許容します。`fixpoint_class_custom_fixpoint(citation)` を通じて供給されるカスタム不動点定理は `@framework(...)` マーカーと対にされ、`verum audit --framework-axioms` が引用基盤を列挙できるようにします。

### 8.4 既存のチェーン機能への規律の適用 {#8-4-the-discipline-applied-to-existing-chain-features}

自己参照のように見えるいくつかのチェーンレベルの概念は、作用素＋不動点として分節化されています。以下のパスは Verum コンパイラ／標準ライブラリツリーではなく**チェーン**プロジェクト内のモジュール名を指しています。いずれも `core/` や `crates/` 配下に解決されることはなく、説明用の外部例です。

| 概念 | 作用素 | 不動点 | クラス |
|---|---|---|---|
| バリデータ集合のローテーション（§A2.6） | `synarc.consensus.rotation_operator` | アクティブなバリデータ集合 | `fixpoint_class_tarski()`（ステーク重み付き束上の単調写像） |
| ホロンの余帰納的ガード性（§L6） | `synarc.cognition.holon_operator` | 深さ N における自己相似ホロン | `fixpoint_class_adamek()`（余代数上の連続関手） |
| Diakrisis の標準的分節化（§A1.1） | `core.math.diakrisis.canonicalize` | 一意な標準形 | `fixpoint_class_banach()`（Bures 計量上の縮小写像） |
| 監査バンドルの自己適用（§L4） | `chain.audit.self_audit` | `[T]` ステータスの監査 cog | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

これらはそれぞれ、cog が作用素と不動点を明示的に宣言しているため正当な自己参照です。`AP-040` は、証拠を宣言せずに自己参照を示す cog を捕捉します。

## 9. 規律の適用 — クロニクルレビューの実例 {#8-the-discipline-applied-a-real-example}

クロニクルの散文に対する L6 レビューの短い実例を見てみましょう。監査クロニクルの記述に次のような内容が含まれているとします。

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

禁止則 3 に照らしたレビューは、*根拠なき普遍化*にフラグを立てます — どのシナリオにわたってか？すべての可能なシナリオか、5 エントリのデフォルトバッテリーか、それともカスタムペアか？

明示的なスコープを添えて書き直すと次のようになります。

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

スコープを限定した言明は正確なエントリと判定アームを明示しているため、監査人は `target/audit-reports/counterfactual.json` と照合してその主張を直接検証できます。

## 10. 相互参照 {#9-cross-references}

[three-axes §5](./three-axes.md#5-cross-references) で導入された規約による関係マーカー：

- *frame:* [CVE 概要](./overview.md) — 普遍的な CVE アーキテクチャ法則（本ページは L6 を運用化します）。
- *frame:* [3 つの軸](./three-axes.md) — 本ページが L6 自己適用を監査する C/V/E 軸。
- *frame:* [7 つの層](./seven-layers.md) — 階層化における L6 の位置づけ。
- *operationalisation:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) および [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — レジスタ衝突に対する型システム側の対応物。
- *operationalisation:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — 基質（substrate）の自己開示（[概要 §4.1](./overview.md#substrate-disclosure) を参照）。
- *operationalisation:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — 形式的アンカリングの境界（[概要 §4.2](./overview.md#anchoring-disclosure) を参照）。
- *operationalisation:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — 自己参照の作用素＋不動点規律（[上の §8](#self-reference-spec) を参照）。
- *operationalisation:* [監査プロトコル](../audit-protocol.md) — ゲートランナーおよび `--bundle` 診断の適用範囲。
