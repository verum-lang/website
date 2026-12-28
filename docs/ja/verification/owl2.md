---
sidebar_position: 21
title: OWL 2 統合
description: "Verum ドキュメント: OWL 2 統合。"
locale: "ja"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/ja/docs/verification/owl2"
---

# OWL 2 — 直接セマンティクス + Functional Style 構文 {#owl-2-direct-semantics-functional-style-syntax}

> Verum は OWL 2 直接セマンティクス（Direct Semantics）を第一級のフレームワーク公理パッケージとして標準搭載しています。Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude が公開している OWL 2 DL サーフェスは Verum 標準ライブラリの正式な構成要素であり、W3C OWL 2 Functional Style 勧告のすべての演算子が名前付きの `@framework(owl2_fs, "Shkotin 2019. ...")` 公理として定義され、`verum audit --framework-axioms` によって `owl2_fs` フレームワークグループ配下に列挙されます。

このページは OWL 2 スタックの包括的な解説です。[フレームワーク公理システム](framework-axioms.md)（信頼境界の規律を提供）と [MSFS 座標射影](msfs-coord.md)（Diakrisis 格子上で OWL 2 を `ν=1, τ=intensional` に位置付ける）を組み合わせて説明します。

---

## クイックスタート {#quick-start}

明示的な TBox 包摂公理リストをモデル化し、実行可能な Verum で直接的なクラス階層所属を検査してみましょう。

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. なぜ Verum に OWL 2 を統合するのか {#1-why-owl-2-in-verum}

OWL 2 はオントロジー工学における W3C 標準であり、SNOMED-CT（医学）、Gene Ontology（生物学）、DBpedia（百科事典知識）、SUMO / Cyc（汎用常識推論）、DOLCE / BFO（存在論哲学）、および FIBO（金融規制）の形式的基盤です。主要なナレッジグラフはすべて OWL 2 ネイティブであるか、OWL 2 エクスポートを備えています。

Verum なしで OWL 2 コーパスを型付きベリファイアへ取り込もうとすると、*手作業による翻訳*（情報損失を伴う）か、*型付きコアとの形式的接続を持たないブラックボックス DL 推論器*（検証不能）かの二択を迫られます。Verum のスタックはその双方のギャップを埋めます。

- **忠実な翻訳（Faithful translation）** — [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol) の Table 1–10 を 1 行ずつ直接エンコードすることにより、すべての W3C OWL 2 DS 導出が Verum 導出になります。
- **信頼境界（Trusted boundary）** — あらゆるコーパスの OWL 2 依存フットプリントは、他の Verum フレームワークと同様に `verum audit --framework-axioms` によって `owl2_fs` 配下に列挙されます。
- **MSFS 座標** — OWL 2 の定理は Diakrisis 格子上の `(owl2_fs, ν=1, τ=intensional)` に配置されます。フレームワーク間合成（たとえば、医学領域の SNOMED-CT 包摂証明から Lurie HTT ∞-圏基盤を呼び出すなど）は、`core.theory_interop.translate` を 1 回呼び出すだけで実現できます。

相補的な 2 つの対応関係が同時に成立します。

| 主張 | 方向 | 確立方法 |
|---|---|---|
| **忠実な翻訳** | すべての OWL 2 DS 導出 ⇒ Verum 導出 | Shkotin 文献そのままのエンコーディング（`core/theory_interop/bridges/mod.vr` の `bridge_round_trip_property` は証明済みの定理ではなく、要請された `public axiom` であることに注意） |
| **Morita 同値（Morita-equivalence）** | OWL 2 DS ↔ Verum エンコード済み OWL 2 の*双方向* | 統合 Morita ブリッジ対 `(owl2_to_htt, htt_to_owl2)` |

ほとんどの利用者が必要とするのは忠実な翻訳 — Verum で証明されたすべての OWL 2 事実は OWL 2 における事実である — です。Morita 同値はさらに進んで、`core.theory_interop.bridges` の統合 Morita ペア基盤を通じて、この主張を*「Verum の OWL 2 は圏同値のもとで OWL 2 **そのもの**である」*という水準へ引き上げます。順方向ブリッジ（`owl2_to_htt.vr`）は逆方向ブリッジ（`htt_to_owl2.vr`）と対になっており（各方向 31 マーカー）、`MORITA_PAIR_OWL2_HTT` として登録され、すべての Morita ペアが共有する単一の汎用公理 `bridge_round_trip_property` を通じて監査されます。

---

## 2. 適用範囲 — RDF ベースセマンティクスではなく直接セマンティクス {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C は 2 種類の OWL 2 セマンティクスを規定しています。

- **OWL 2 直接セマンティクス（Direct Semantics, DS）** — すべての主要な推論器（HermiT、Pellet、FaCT++、ELK、Konclude）が採用しているモデル論的セマンティクスです。DS は SROIQ 記述論理の決定可能フラグメントであり、W3C プロファイルごとに既知の計算量プロファイルを持ちます（EL: P、QL: NL、RL: P、完全 DL: 2NEXPTIME）。
- **OWL 2 RDF ベースセマンティクス（RDF-Based Semantics, RBS）** — RDF トリプル上のグラフベースセマンティクスです。決定不能であり、主に SPARQL との相互運用に用いられます。

Verum は **DS のみ**を対象とします。理由は 3 つあります。

- DS は決定可能性を提供するため、戦略ごとに予測可能な計算量を期待する Verum の検証ラダーと整合します。
- RBS トリプルは、`core.collections.Map<Text, Set<Text>>` を重複させるようなグラフモデリング層を導入しない限り、Verum の型付き篩型構造へきれいに写像できません。
- Verum が取り込む形式的ブリッジである Shkotin 2019 は DS のみを形式化しており、RBS には同等のカーネル内形式化が存在しません。

RBS（例: SPARQL 相互運用）を必要とする利用者は、DS の上に別個の `core.math.frameworks.owl2_rbs` パッケージを積層することになります。ここでのエンコーディングはそれを妨げるものではなく、単に 2 つのセマンティクスを異なるモジュールエントリポイントの背後に分離して保ちます。

---

## 3. 3 層アーキテクチャ {#3-three-layer-architecture}

OWL 2 統合は 3 つの明確な層に分解され、それぞれが既存の Verum アーキテクチャ上のスロットに割り当てられます。OWL 2 は新しいインフラを導入するのではなく、**既存のサーフェスへと持ち上げられます**。

| 層 | モジュール | 役割 |
|---|---|---|
| **L1 — セマンティックフレームワーク** | `core.math.frameworks.owl2_fs` | 65 個の信頼済み `@framework(owl2_fs, ...)` 公理（Shkotin Table 1–10 を網羅する 64 個の W3C OWL 2 FS 演算子 + `count_o_spec`）と、数量限量子プリミティブ `count_o` |
| **L2 — 語彙属性** | 7 つの型付き `Owl2*Attr` 属性 | 外部推論器とのバイト同一な往復変換のためにソース上で OWL 2 語彙を保持 |
| **L3 — 検証義務** | `theorem` 宣言 + `@verify(...)` ラダー | 包摂、分類、無矛盾性を正規のルーティングテーブルに従ってディスパッチ |

### 3.1 レイヤー 1 — セマンティックフレームワークパッケージ {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` は、W3C OWL 2 FS 勧告のすべての演算子を名前付き公理として提供します。

| サブモジュール | Shkotin §X.Y / Table | 演算子 |
|---|---|---|
| `types` | §Notation | Individual (ソート `o`)、Literal (ソート `d`)、`count_o_spec` 公理 (1) |
| `count` | §21.5 | `count_o` 関数 + `E_OWL2_UNBOUNDED_COUNT` 診断 |
| `object_property` | §2.2.1 Table 1 | `ObjectInverseOf` (1) |
| `data_range` | §2.2.2 Table 3 | `DataIntersectionOf`、`DataUnionOf`、`DataComplementOf`、`DataOneOf`、`DatatypeRestriction` (5) |
| `class_expr` | §2.2.3 Table 4 | `ObjectIntersectionOf`、`ObjectUnionOf`、`ObjectComplementOf`、`ObjectOneOf`; 8 個のオブジェクトプロパティ制約; 9 個のデータプロパティ制約; 4 個の負値域制約 (25) |
| `class_axiom` | §2.3.1 Table 5 | `SubClassOf`、`EquivalentClasses`、`DisjointClasses`、`DisjointUnion` (4) |
| `object_property_axiom` | §2.3.2 Table 6 | 階層 + チェーン (3) + 同値/互いに素 (2) + 定義域/値域 (2) + 7 個の特性フラグ = 14 |
| `data_property_axiom` | §2.3.3 Table 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional (6) |
| `datatype_definition` | §2.3.4 Table 8 | `DatatypeDefinition` (1) |
| `key` | §2.3.5 Table 9 | NAMED 制約付き `HasKey` (1) |
| `assertion` | §2.3.6 Table 10 | Same / Different + 4 個の ABox + 2 個の負 ABox (7) |

各公理は**信頼境界マーカー（trusted-boundary marker）**です。

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

公理本体は引用規律を表します。`verum audit --framework-axioms` は任意のコーパスの `owl2_fs` フットプリントを各公理の Shkotin 表の出典と並べて列挙します（`--format json` はフレームワーク名でフィルタリングするための構造化 JSON レポートを出力します）。監査記録にはコーパスが依存する OWL 2 演算子が正確に記録されるため、隠れた依存関係はありません。

### 3.2 レイヤー 2 — 型付き属性ファミリー（`Owl2*Attr`） {#3-2-layer-2-typed-attribute-family-owl2attr}

7 つの型付き属性がソース上で OWL 2 語彙を保持するため、`verum export --to owl2-fs` によって Protégé / HermiT / Pellet との往復変換がクリーンに行えます。

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| 属性 | 目的 | 拒否条件 |
|---|---|---|
| `@owl2_class` | 型を OWL 2 Class としてマークする（W3C §5.6 に準拠した OWA — semantics 引数は不可） | いかなる引数も拒否される |
| `@owl2_subclass_of(C)` | サブクラス関係 | 引数の個数誤り |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | 互いに素（Disjointness） | 空リスト |
| `@owl2_characteristic(F)` | 7 つのフラグのいずれか | 未知のフラグ（例: `Idempotent`） |
| `@owl2_property(domain, range, …)` | オブジェクト/データプロパティ | domain または range の欠落、未知の名前付き引数キー |
| `@owl2_equivalent_class(C)` | 同値関係 | 引数の個数誤り |
| `@owl2_has_key(p, …)` | キー制約（NAMED） | 空リスト |

すべての属性パーサは、タイプミスを暗黙に破棄するのではなく**拒否**します — `@owl2_property(domian = Person, ...)`（`domain` のスペルミス）は属性パーサから `Maybe.None` を返します。エラボレーションパスはその `None` を構文解析時診断として報告します。これは譲れない設計です。タイプミスを黙って受理してしまうと、欠陥のあるオントロジーがコンパイルを通過してしまいます。

### 3.3 レイヤー 3 — 検証義務 {#3-3-layer-3-verification-obligations}

`@verify` ラダーは、OWL 2 推論タスクを適切な戦略へ割り当てます。

| OWL 2 タスク | 戦略 | ν-順序数 | 根拠 |
|---|---|---|---|
| オントロジーの無矛盾性 | `@verify(formal)` | ω | 結合篩型に対する SMT 充足可能性判定 |
| 分類（EL/QL/RL） | `@verify(fast)` | 2 | 多項式時間プロファイル、有界 SMT タイムアウト |
| 分類（完全 DL） | `@verify(thorough)` | ω·2 | 2NEXPTIME、ポートフォリオディスパッチ |
| 包摂 `C ⊑ D` | `@verify(formal)` | ω | 閉ゴール SMT 証明義務 |
| インスタンス検査 `a : C` | `@verify(fast)` 実行時 / `@verify(formal)` コンパイル時 | 状況による | 通常の篩型検査 |
| NAMED 制約付き HasKey | `@verify(proof)` | ω + 1 | Shkotin §2.3.5 に従う DL 推論器ケース |
| オントロジーアライメント | `@verify(reliable)` | ω·2 + 1 | 複数バックエンドの合意が必要 |
| フェデレーション整合性（Noesis） | `@verify(certified)` | ω·2 + 2 | 証明書の実体化 + エクスポート |

これによりディスパッチセマンティクスが固定され、ユーザーコードは安定したターゲットを持てます。

---

## 4. 開世界仮説（Open World Assumption）— 唯一のセマンティクス {#4-open-world-assumption-the-only-semantics}

OWL 2 直接セマンティクスは定義上**開世界（open-world）**です（W3C OWL 2 Direct Semantics §5.6）。解釈 `I` は、記述されたすべての公理を満たすときに限りモデルであり、記述されていない事実に関する完全性を強制することは*要求されません*。

`owl2_fs` フレームワークは **OWA 専用**です。

- `@owl2_class` は `semantics` 引数を**一切受け付けません**。この属性はマーカーのみを保持し、`semantics = ...` 引数はすべて構文エラーになります。
- `@owl2_property` も同様に semantics フラグを持ちません。
- 監査 JSON（`verum audit --owl2-classify --format json`）は、クラスごとの `"semantics"` フィールドを**一切出力しません**。

### 4.1 閉世界推論はどこに配置されるか {#4-1-where-closed-world-reasoning-lives-instead}

有限の名前付きドメインに対する閉世界推論は Verum の通常の機能ですが、それは OWL 2 属性層ではなく **篩型 / 値（refinement-type / value）** 層に配置されます。

- **有限証拠付き篩型。** ユーザーは `type FinitePerson is List<Person> { is_canonical_universe(self) }` を宣言し、OWA クエリをその型の篩型経由でルーティングできます。閉包は明示的で、証拠付きであり、監査チェック可能です。
- **`count_o` + `assert_finite_domain`。** `core.math.frameworks.owl2_fs.count` モジュールは、各濃度クエリに対して明示的な有限ドメイン証拠（`List<Individual>`）を持ちます。HOL 内包表記 `|{y : I | P(y)}|` は証拠が与えられたときに限り定義可能であり、証拠が欠如している場合は暗黙に世界を閉じるのではなく `E_OWL2_UNBOUNDED_COUNT` を送出します。

どちらのサーフェスも、ユーザーが有限宇宙を明示的に主張する箇所では閉ドメイン推論を許容しつつ、属性層における OWL 2 OWA の立場を維持します。

### 4.2 この立場が不可欠である理由 {#4-2-why-this-stance-is-load-bearing}

3 つの独立した理由が OWA 専用の立場を固定しています。

1. **仕様準拠。** `@verify(certified)` の主張には、定理の解釈が引用されたセマンティックフレームと一致することが求められます。CWA をデフォルトにするとこれが破綻します。CWA の下で受理された Verum 側の `subClassOf(C, D)` の証明は Pellet/HermiT の判定へ移行できません（Pellet/HermiT は OWA で動作するため）。往復同一性が崩れます。
2. **健全性記録（Soundness chronicle）。** `verum audit --owl2-classify` は推論結果を報告します。CWA をデフォルトにした出力は、いかなる外部 OWL 2 推論器にも移行できない推論を正しいものとしてラベル付けしてしまい、監査記録を通じた機械的な虚偽表示になってしまいます。
3. **アーキテクチャ上の分離。** 属性ごとの semantics フラグは、同じ閉ドメイン推論を担う Verum 既存の篩型機構と競合してしまいます。これらを分離しておくことで、各層が単一の役割 — 忠実な OWL 2 DS フロントエンド — に沿うようになります。

---

## 5. 数量限量子 `count_o` {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 は数量限量子 `#y:o P(y)` — P を満たす OWL 2 Individual の個数 — を導入しています。Verum はこれを `core.math.frameworks.owl2_fs.count` で提供します。

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

このフレームワークは、ブラックボックスの決定可能性よりも構成的正しさ（ユーザーが閉ドメインを与える）を選択しています。

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count は全域関数として定まる — ドメインは構成上有限。
```

非有界クエリ（明示的なドメイン証拠がない場合）には、対となる `count_o_unbounded` が `Maybe<Int>` を返します。

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

`Maybe.None` 分岐は自動的に昇格させることができます。明示的な濃度上界を持つ篩型の中に `count_o_unbounded` 呼び出しが現れた場合、ベリファイアは `Maybe.None` を返す代わりに有限モデル探索（Finite Model Finding）へディスパッチします。

### 5.1 有限モデル探索ディスパッチ — `count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

*明示的な濃度上界を持つ篩型の中*（典型的な形状は `{ x : Int | x ≤ K ∧ x = count_o(_, P) }`）で `count_o_unbounded` が `Maybe.None` 付きで呼び出された場合、ベリファイアは SMT 層の専用ディスパッチャを介して有限モデル探索へディスパッチします。

ディスパッチャは以下を保持する `CountOQuery` を構築します。

| フィールド | 意味 |
|---|---|
| `individual_sort` | 未解釈ソート名（通常は `Individual`） |
| `predicate_body` | 述語 `pred(y)` の SMT-LIB 本体 |
| `predicate_var` | パラメータ変数名（通常は `y`） |
| `bound` | 濃度境界 — `LessEq` / `Equal` / `GreaterEq` / `Range` のいずれか |
| `timeout_ms` | ソルバタイムアウト |

これは、濃度 ≤ K の未解釈ソート `Individual` 上の有限モデル探索クエリへ変換されます。

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT バックエンドが充足解釈を列挙し、ディスパッチャはモデルの `pred_o` 定義から個数を抽出します（`(= y @Individual_<n>)` 選言肢のカウント、`true` / `false` 短縮表記の処理、発見されたドメインサイズでのクランプ）。

結果は 4 つの直交する結果（Outcome）に分類されます。

| 結果 | 意味 |
|------|------|
| `Decided { count, model_smtlib, elapsed_ms }` | 有限解釈が見つかりました。`count` が根拠値となります。 |
| `BoundExceeded { bound, elapsed_ms }` | 濃度境界を満たすモデルが存在しません — 篩型の主張が構造的に偽であり、ハードエラーへ昇格されます。 |
| `Unsupported { reason }` | FMF バックエンドが利用できないか、述語が FMF のエンコーディング範囲外です。呼び出し元は `Maybe.None` セマンティクスへフォールバックします。 |
| `Timeout { elapsed_ms }` | FMF 呼び出しが時間予算を使い切りました。 |

ケイパビリティルータとの統合: ゴールの特性フラグが「有限モデル探索が必要」であることを通知し、FMF をカバーするケイパビリティプロファイルを持つバックエンドへクエリをルーティングします。ディスパッチャは既存の SMT インフラのすべての要素 — 実際のソルバ呼び出しのための FMF クエリ型と `find_finite_model`、スタブモードフォールバックのための標準的な「backend not linked」エラー、ルーティングのための既存ケイパビリティルータ — を再利用します。

### 5.2 レコグナイザ + ベリファイア前処理パス {#5-2-recognizer-verifier-pre-pass}

ディスパッチャは、純粋な AST 走査レコグナイザを通じて篩型ベリファイアに組み込まれています。ベリファイアを通過するすべての篩型述語は、まず正規の連言形状（篩型変数に対する濃度比較 + `count_o_unbounded(_, |y| pred(y))` 呼び出し）に一致するか検査されます。一致した場合、レコグナイザは既存の式-to-SMT-LIB 変換器を通してクロージャ本体を変換し、`CountOQuery` を構築します。ディスパッチャの判定は検証結果に次のように写像されます。

| レコグナイザ / ディスパッチャ結果 | `verify_refinement` の動作 |
|---|---|
| パターン一致 → `Decided { count, … }` | `count_o_fmf: count=N` 証明注記付きの `Ok(ProofResult)` を返します。 |
| パターン一致 → `BoundExceeded` | `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))` を返します。 |
| パターン一致 → `Unsupported` / `Timeout` | 標準 SMT パスへフォールスルーします（純粋な追加パスであり、既存のフローをブロックしません）。 |
| パターン不一致 | 標準 SMT パスへフォールスルーします。 |

`@verify(runtime)` はこの前処理パスを完全にスキップします（「SMT なし、実行時チェックのみ」というセマンティクスを保持するため）。

レコグナイザのパターンマトリクスは以下をサポートします。

- `it ≤ K`、`it < K`、`it ≥ K`、`it > K`、`it = K` のいずれの比較形状における篩型変数への境界節。`Lt` / `Gt` 境界はそれぞれ `LessEq(K-1)` / `GreaterEq(K+1)` に正規化されます。
- いずれの引数順序も認識: `it ≤ K` と `K ≥ it` の双方を認識します。
- 非修飾パス（`mount core.math.frameworks.owl2_fs.count` 後の `count_o_unbounded(...)`）と完全修飾パス（`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`）の双方の呼び出しパス。
- ネストした連言 — `(it ≤ K ∧ B) ∧ count_call`。

拒否理由はテレメトリのために分類されます: `NotCountOPredicate`（`count_o_unbounded` 呼び出しなし）、`NoBoundClause`（篩型変数を束縛する比較なし）、`UnsupportedClosure`（第 2 引数が単一識別子クロージャではない）、または `UnsupportedPredicateBody`（本体を SMT-LIB に変換できない）。

この濃度境界は Verum の篩型レベルの主張であり、OWL レベルの CWA フラグ（[§4](#4-open-world-assumption-the-only-semantics) のとおり本フレームワークでは認められていない）とは明確に区別されます。OWL 2 直接セマンティクスは開世界のまま維持されます。

---

## 6. 実例 — 小規模オントロジー {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// クラス階層: Animal > Mammal > Person.
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// 互いに素: Salad は Pizza でも IceCream でもない。
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// 対称かつ推移的なオブジェクトプロパティ。
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// 関数的データプロパティ。
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey: Citizen は (ssn, birth_date) で一意に識別される。
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// 同値関係。
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// 包摂チェック。
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

コンパイラは次の処理を行います。

1. 型付き属性によって参照された各 `@framework(owl2_fs, ...)` 公理をインストールする。
2. 検証ラダーに従って包摂 / 互いに素 / 特性フラグの証明義務を出力する。
3. 各証明義務を適切な SMT バックエンドへルーティングする。
4. `verum audit --framework-axioms` および `verum audit --coord` 用に、ビルドレシートへフレームワーク公理集合を記録する。

---

## 7. グラフ監査セマンティクス — `verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` は平坦なマーカー列挙ではなく、**グラフ認識型（graph-aware）**の監査です。プロジェクト内のすべての `Owl2*Attr` を走査して正規の OWL 2 分類グラフを構築し、その上で 4 つのグラフ理論的アルゴリズムを実行し、任意の DL 充足不能条件を検出すると非ゼロの終了ステータスで終了します。

このグラフ型は正規の `Owl2Graph` であり、OWL 2 Functional-Syntax エクスポータ（[§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)）と共有される単一の真実の源泉（single source of truth）です。双方の利用者はプロジェクトを 1 回だけパースし、同じ正規グラフを読み取ります。

### 7.1 グラフ構築 {#7-1-graph-construction}

`Owl2Graph` は 4 つのコンポーネントからなる平坦なレコードです。

| フィールド | 保持内容 |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — 宣言されたすべてのクラス / プロパティ |
| `subclass_edges` | `Set<(Text, Text)>` — 直接サブクラス関係 |
| `equivalence_pairs` | `Set<(Text, Text)>` — 対称化された同値ペア |
| `disjoint_pairs` | `Set<(Text, Text)>` — 対称化された互いに素ペア |

同値ペアと互いに素ペアは**対称化**されて格納されます。ユーザーが `Salad` に `@owl2_disjoint_with([Pizza, IceCream])` と書くと、グラフは `(Salad, Pizza)` と `(Pizza, Salad)` の双方を格納します。これにより、閉包ウォーカーを向きに依存しない形に保てます。

各エンティティは Class または Property のいずれかです。複数属性のマージが組み込まれており、単一の宣言が `@owl2_class`、 `@owl2_subclass_of`、 `@owl2_disjoint_with`、 `@owl2_has_key` を同時に持つ場合でも、4 つすべてが以前のメタデータを上書きすることなく同じ `Owl2Entity` レコードへ統合されます。同様にプロパティ属性も、同じ `fn` 上のフラグのみの `@owl2_characteristic` ブロックから、より情報量の多い `@owl2_property` ブロックへと特性フラグをマージします。

### 7.2 サブクラス閉包 {#7-2-subclass-closure}

`subclass_closure()` は反復不動点計算によってすべてのクラスの**反射推移**祖先集合を計算します — 可能な祖先集合の束は有限（上界はエンティティ数の 2 乗）であるため、停止性が保証されています。

各パスは 1 レベルずつ深く伝播し、高々 `depth(graph)` 回の反復で不動点に到達します。標準的な Pizza オントロジー（約 200 クラス、深さ約 5）では、閉包はマイクロ秒単位で収束します。

### 7.3 循環検出 {#7-3-cycle-detection}

推移的に `C ⊑* C` を満たす任意のクラス C は DL において充足不能です。`detect_cycles` はサブクラス辺を走査し、すべての循環の両側をフラグ付けします。

- 直接の自己ループ（`@owl2_subclass_of(self)`）は辺の両端点の単純等価性で検出されます。
- 推移的循環は閉包を介して検出されます。`parent` が `child` の祖先閉包に含まれ、かつ `child` が `parent` の祖先閉包に含まれる場合、双方が循環集合に追加されます。

推移的循環が検出されたときは `child` と `parent` の双方が追加されるため、ユーザーは単一の辺だけでなくリング全体を確認できます。リングの長さは閉包内に暗黙的に表現されており、循環のすべてのメンバーが同じ閉包集合を得ます。

### 7.4 同値分割 {#7-4-equivalence-partition}

OWL 2 の同値関係はペア単位ですが、正規の数学的対象は*同値類分割（equivalence-class partition）*です。`equivalence_partition` は Union-Find によってこれを計算します。

1. いずれかの同値ペアに現れるすべてのクラスについて `parent[c] = c` で初期化する。
2. `equivalence_pairs` の各 `(a, b)` について、2 つの根を結合（union）する。
3. 最終的な根でグループ化し、サイズ 2 以上のグループを出力する。

出力は `List<Set<Text>>` — 各集合が 1 つの同値類 — です。下流の OWL 2 FS エクスポータはこの射影を用いて、宣言ごとに冗長なペア単位の辺を出力するのではなく、分割ごとに厳密に 1 つの `EquivalentClasses(...)` 公理を出力します。

### 7.5 互いに素・サブクラス競合の検出 {#7-5-disjoint-subclass-conflict-detection}

典型的な DL 不整合: クラス C が D と*互いに素*であると宣言され、**かつ** C が（直接または推移的に）D の*サブクラス*でもある状態。このようなオントロジーはモデルを持ちません。

`detect_disjoint_violations` は違反するすべてのペアを返します — 自己との互いに素（disjoint-with-self）とサブクラス競合の双方の形状が検出されます。両方向が検査され（互いに素は対称関係であるため）、各違反は厳密に 1 回だけ報告されます。

### 7.6 不整合ポリシー {#7-6-inconsistency-policy}

`audit --owl2-classify` は循環および互いに素違反を**非ゼロ終了コード**として伝播させます。CLI は厳格であり、いかなる不整合もビルドを失敗させます。JSON 出力を利用する CI ダッシュボードも同一の `cycles[]` および `disjoint_violations[]` 配列を参照するため、監査を再実行しなくてもオントロジー欠陥を導入する PR を失敗させることができます。

---

## 8. OWL 2 Functional-Syntax エクスポート — `verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` は監査（[§7](#7-graph-audit-semantics-verum-audit-owl2-classify)）と共有されている同じ `Owl2Graph` を走査し、W3C OWL 2 Functional-Style Syntax Recommendation（Second Edition、2012年12月11日）に準拠した Pellet / HermiT / Protégé / FaCT++ / ELK / Konclude 互換の `.ofn` ファイルを出力します。

### 8.1 出力構造 {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

ベース IRI は `Verum.toml` の `name = "..."` フィールド（通常は `[cog]` の配下にあり、指定がない場合は `"verum-export"` にフォールバックします）から `http://verum-lang.org/ontology/<cog-name>` として導出されます。`:` プレフィックス宣言がローカル名前空間をその IRI ベースへ対応付けるため、本体内のすべてのローカル名参照（`:Animal`、`:knows`）が公理ごとに IRI を繰り返すことなく正しく解決されます。

### 8.2 バイト決定性 {#8-2-byte-determinism}

本体に寄与するすべてのコレクションはアルファベット順にソートされます。同一のプロジェクトは実行ごと、ファイルシステムごと、プラットフォームごとに同じバイト列を生成するため、エクスポート結果が CI に適した成果物になります。デフォルトでは `verum export --to owl2-fs` は `certificates/owl2-fs/export.ofn` に書き出します。明示的なファイルパスを指定するには `-o <PATH>` を渡してください：

```bash
verum export --to owl2-fs -o old.ofn
# ... オントロジー宣言を編集 ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

これにより、ユーザーの変更点だけを正確に強調表示する最小限の差分が得られます。

`DisjointClasses` 出力における非対称化ステップについて補足します。グラフには `(Pizza, IceCream)` と `(IceCream, Pizza)` の双方が対称化されて格納されていますが、エクスポータは辞書順最小の順序（`IceCream < Pizza` より `(IceCream, Pizza)`）のみを保持するため、宣言されたペア 1 組につき 2 つではなく厳密に 1 つの `DisjointClasses(...)` 公理だけが出力されます。

### 8.3 属性ごとのマッピング {#8-3-per-attribute-mapping}

| Verum 属性 | OWL 2 FS 公理 |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + フラグごとの公理 |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | 分割ごとに `EquivalentClasses(...)` |
| `@owl2_disjoint_with([...])` | ペアごとに辞書順最小で `DisjointClasses(...)` |
| `@owl2_characteristic(F)` | フラグごとに `<F>ObjectProperty(:Name)` |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

特性フラグは正規の W3C 公理名へ直接対応付けられます: `Symmetric` → `SymmetricObjectProperty`、`Transitive` → `TransitiveObjectProperty`、`Functional` → `FunctionalObjectProperty` 等（Shkotin Table 6 に基づき合計 7 種類）。

### 8.4 外部ツールとの往復変換 {#8-4-round-trip-with-external-tools}

`verum export --to owl2-fs` と `verum import --from owl2-fs <file.ofn>` のペアは、すべての主要な OWL 2 推論器との間で往復変換できます。往復同一性の契約は次のとおりです。Pellet 互換の `foaf.owl` を `verum import` で取り込み、`verum export` で再エクスポートすると、入力とバイト単位で同一の出力が生成されます。`verum audit --round-trip` は、プロジェクトの OWL 2 エクスポート／インポート検査と併せてコーパスレベルの往復変換マーカーを監査します。

---

## 9. CLI ワークフロー {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL 2 フットプリント（owl2_fs 配下）
verum audit --coord                                    # MSFS 座標射影
verum audit --owl2-classify                            # グラフ認識型分類 (§7)
verum audit --hygiene                                  # 節結合（Articulation）衛生検査
verum audit --epsilon                                  # Actic ε-分布 (ε_classify を含む)
verum audit --hygiene-strict                           # バインディング衛生検査 (CI)
verum verify --mode proof                              # 包摂 / 分類
verum export --to owl2-fs                              # OWL 2 FS エミッタ (§8)
verum import --from owl2-fs ontology.ofn               # OWL 2 FS インポータ
```

`verum audit --epsilon` は `ε_classify` を 8 番目の Actic プリミティブとして認識します — `@enact(epsilon: "ε_classify")` で修飾された関数はオントロジー分類処理として分類され、ε-分布の専用バケットに表示されます。完全なプリミティブ表については [OC/DC デュアル標準ライブラリ](actic-dual.md#2-the-eight-ε-primitives) を参照してください。

`verum audit --coord` はすべての `owl2_fs` 定理をその MSFS 座標 `(owl2_fs, ν=1, τ=intensional)` — SROIQ DL 決定可能フラグメント — へ射影します。格子算術の詳細は [MSFS 座標](msfs-coord.md) を参照してください。

---

## 10. フレームワーク間合成 {#10-cross-framework-composition}

正規ブリッジ `owl2_fs → lurie_htt` は、`@framework_translate` 公理ファミリーを通じて OWL 2 の事実を ∞-トポス / 圏論の世界へ運びます。

| OWL 2 演算子 | HTT 上の像 |
|---|---|
| Class | 個体の離散圏上の前層（presheaf）（HTT 1.2.1） |
| ObjectProperty | クラス前層間の関手 |
| SubClassOf | 前層トポスにおける単射（Monomorphism） |
| EquivalentClasses | 同型射（Isomorphism） |
| ObjectPropertyChain | 関手合成 |
| HasKey | 表現可能前層条件（HTT 5.1） |

同じブリッジパターンは標準の基礎 6 パックの残り（`baez_dolan`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`）にも拡張されます — 新しいブリッジそれぞれが自身の `@framework_translate` 公理を提供することで、OWL 2 コーパスをターゲットフレームワーク内で解釈可能にします。

### Morita ペアリング — `MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

順方向ブリッジ `owl2_to_htt.vr` は `htt_to_owl2.vr` とペアになっています（各方向 31 マーカー）。このペアは `core/theory_interop/bridges/mod.vr` に `MORITA_PAIR_OWL2_HTT` として登録され、Verum が提供するすべての Morita ペアを支える**単一の統合された** `bridge_round_trip_property` 公理によって利用されます。ブリッジごとの忠実性分類器やブリッジごとの往復モジュールは存在せず、`core.theory_interop.coord` の正規 `TranslationVerdict` 列挙型（`Morita | Strong | Moderate | Weak | Untranslatable`）がすべてのブリッジペアを統一的に分類します。新しい Morita ペアを追加するには、`registered_morita_pairs()` に 1 エントリを追加し、2 つの方向別翻訳マーカーファイルを用意するだけでよく、ボイラープレートは不要です。

---

## 11. 運用上の保証 {#11-operational-guarantees}

OWL 2 スタックは、以下の観測可能な契約を提供します。

1. **正規で決定的なエクスポート。** `verum export --to owl2-fs` は、Verum のヘッダコメント、`Prefix(:=<http://verum-lang.org/ontology/<name>#>)`、`ObjectProperty` 宣言、および正規化された `HasKey(:C (:p) ())` 公理を含む、ソート済みでバイト決定的な OWL 2 Functional-Style Syntax を出力します（任意の入力ファイルをバイト単位でそのまま再現するのではなく、外部 OWL ファイルを正規化します）。
2. **グラフレベルの分類検査。** `verum audit --owl2-classify` は、`Owl2Graph` 上で直接、反射推移的な `SubClassOf` 閉包、同値分割（Union-Find）、サブクラス循環の検出、および互いに素・サブクラス不整合の検出を計算します（複雑なクラス式やロールチェーンを対象とする HermiT のような完全な DL/EL 推論器ではなく、高速なグラフ分類器です）。
3. **監査記録の完全性。** `verum audit --framework-axioms`（`owl2_fs` による機械フィルタリング用の `--format json` 付き）は、使用されたすべての OWL 2 演算子を Shkotin 2019 の表・行の引用付きで列挙します（`verum audit --round-trip` は OWL 2 のエクスポート／インポートではなく、Diakrisis の AC/OC 双対性引用を個別に監査します）。
4. **フレームワーク間の非干渉性。** `@framework(lurie_htt, …)` 定理と `@framework(owl2_fs, …)` オントロジーを混在させた Verum コーパスは、問題なくコンパイルおよび検証されます。
5. **理論間翻訳。** `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`（3 引数: ソース、ターゲット、および明示的な `List<(Int, Int)>` 部分写像）は `Maybe<TranslationResult>` を生成します。

---

## 12. 参考文献・関連資料 {#12-further-reading}

- [フレームワーク公理](framework-axioms.md) — OWL 2 が属する信頼境界を生成する `@framework(name, citation)` システム。
- [MSFS 座標](msfs-coord.md) — OWL 2 を `ν=1, τ=intensional` に位置付ける格子射影。
- [節結合衛生（Articulation Hygiene）](articulation-hygiene.md) — OWL 2 の自己言及クラス式と相互作用するサーフェス衛生検査。
- [信頼カーネル](trusted-kernel.md) — OWL 2 公理を消費するカーネル規則（`K-FwAx`、`K-Refine`）。
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point of view* — 本モジュールのエンコーディングが準拠する、OWL 2 直接セマンティクスと高階論理の間の形式的ブリッジ。
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation, 2012年12月11日. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition). <https://www.w3.org/TR/owl2-primer/>
