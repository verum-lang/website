---
sidebar_position: 0
title: "検証"
slug: "/ja/docs/category/verification"
description: "Verum ドキュメント: 検証"
locale: "ja"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verum における検証 {#verification-in-verum}

Verum は実行可能プログラム、契約、そして明示的な証明を結びつけます。
検証インターフェースは、各結果（検査された命題、その仮定、判定機構、
および未完了の作業）を検査可能にしなければなりません。
経路が異なれば提供される証拠の種類も異なります。
結果によって別システムの判断を認可する場合は、まず
[カーネルの境界](../architecture/trusted-kernel.md) から確認してください。

このページは**アーキテクチャの深掘りエントリポイント**です。
*Verum において検証がどの問題を解決するのか*、
*コンパイラがその問題をどのように符号化するのか*、
そして*各機能がパイプラインのどこに位置するのか*を解説します。
これに続く各サブセクションは 1 つの層をクローズアップしたものです。
最初にこのページを読み、その後で必要な層へ進んでください。

:::note{title="このページを読むべき対象"}
証明を設計する方、ソルバを拡張する方、フレームワーク公理を書く方、
または信頼計算基盤を監査する方を対象としています。
単に `requires`/`ensures` 節を追加して先に進みたいだけの場合は、代わりに
[契約](./contracts.md) から始めてください。
:::

---

## クイックスタート {#quick-start}

篩型、関数コントラクト、SMT によって解決（discharge）される定理、および実行可能な `main` を 1 つにまとめた単一の Verum モジュールを実行します。

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. 核心となるテーゼ {#1-the-core-thesis}

設計目標は、プログラムの契約、実装、および証明義務が
コンパイルを通じて接続されたまま保たれる言語です。
篩型は許容される値を表現し、定理宣言は形式的命題を表現し、
検証戦略はそれらの命題をどのように調査するかを選択します。

この接続にはいくつかの独立した義務が伴います。
ソース命題を忠実に変換すること、有効な導出を得ること、
その仮定を検査すること、そしてコンパイル中に実行時挙動を保存することです。
AST や検証義務ハッシュを共有することはそれらの義務を追跡する助けにはなりますが、
すべてを証明するわけではありません。

Verum はこの作業のために具体的な機構を公開しています。
最小限の証明項チェッカー、ソルバ統合、フレームワーク出典インベントリ、
比較チェッカー、およびコンパイラ証明記録です。
それらの証拠は、互いに混同されることなく合成されるべきです。
[知識システムプロファイル](./knowledge-systems.md) は、
Noesis やその他の理論管理システム向けにこの規律を明示しています。

---

## 2. 二層ディスパッチモデル {#2-the-two-layer-dispatch-model}

すべての証明義務は **2 つの独立した層** を通過します。
第 1 層は*どのような保証を求めるか*を選び、
第 2 層は*どのエンジンがそれを提供するか*を選びます。
この 2 層を混同することが見当違いのバグ報告の最大の原因です —
「証明が遅い」あるいは「証明が走らない」といった問題のほとんどは、
意図とエンジンの不一致です。

### 第 1 層 — `VerificationLevel` {#layer-1-verificationlevel}

`verum_verification::level` に定義された 3 値の列挙型です。

| レベル     | 意図                                                   | パイプラインへの効果                                                           |
|------------|--------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | 実行時に検査する。証明は不要。                         | 篩チェックをバイトコードガードへコンパイルする。SMT 呼び出しなし。             |
| `Static`   | コンパイル時に証明する。証明が失敗したらビルドを失敗させる。 | SMT を呼び出し、診断パイプラインを通じて失敗を報告する。                     |
| `Proof`    | コンパイル時に証明し、**さらに**証明書を出力する。     | SMT またはタクティク証明を呼び出す。閉じたネイティブ証明項（`.vproof` / `verum-native/1`）はカーネルによって検査され、不透明な SMT ソルバトレースは `replay_smt_cert` によって `KernelError::UnsupportedSmtCertificate` で拒否される。 |

レベルの選択は宣言単位、ファイル単位、またはプロジェクト単位で行えます。
コンパイラは篩を持つコードではデフォルトで `Static`、
それ以外では `Runtime` となります。
上書き設定は `verum.toml`（プロジェクト）、
`@verify(<strategy>)`（宣言）、または `--mode`（CLI）に置きます。

### 第 2 層 — `VerifyStrategy` {#layer-2-verifystrategy}

`verum_smt::verify_strategy` に定義された 13 戦略の列挙型であり、単調なラダーに沿って順序付けられています（`Synthesize` は直交する戦略です）。

| 戦略              | 運用上の意味                                                                                      |
|-------------------|---------------------------------------------------------------------------------------------------|
| `Runtime`         | 実行時アサーションを出力する。コンパイル時のソルバ解決は行わない。                                |
| `Static`          | 保守的な静的解析（CBGR、データフロー、定数畳み込み、境界簡約）。SMT は使用しない。                |
| `Fast`            | 短い有界タイムアウト（デフォルト 100 ms）による単一ソルバ SMT。                                   |
| `ComplexityTyped` | 多項式時間階層にわたる有界算術検証。                                                              |
| `Formal`          | バランスの取れたデフォルトタイムアウト（デフォルト 5 秒）によるポートフォリオ SMT。               |
| `Proof`           | カーネルによって再検査される明示的な `proof { … }` タクティクブロック（帰納法をサポート）。       |
| `Thorough`        | `Formal` に加えて `decreases`、`invariant`、`frame` 節を必須とする。                              |
| `Reliable`        | `Thorough` に加えて、`unsat` での合意を要求するデュアルソルバクロス検証を行う。                   |
| `Certified`       | `Reliable` に加えて、クロス検証およびカーネル検査（ネイティブ証明項は `.vproof` / `verum-native/1` を使用；`verum export` は `typed-ir` と `owl2-fs` をサポートし、外部証明支援系形式は終了コード `106` で拒否する）。 |
| `CoherentStatic`  | 認証済みアーティキュレーション検査と記号的な動作コヒーレンス主張の組。                            |
| `CoherentRuntime` | 認証済みアーティキュレーション検査と実行時コヒーレンスモニタの組。                                |
| `Coherent`        | コンパイル時の双方向アーティキュレーションおよび動作コヒーレンス検証。                            |
| `Synthesize`      | `ensures` 仕様からの逆探索 / SyGuS 合成（ラダーとは直交）。                                       |

### `VerificationLevel` への射影 {#projection-to-verificationlevel}

粗いパイプライン層（`VerificationLevel::from_annotation`）では、`runtime` が `Runtime` に、`static` が `Static` に写像され、すべての証明および SMT 戦略（`fast`、`complexity_typed`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、`coherent`、`synthesize`）は `Proof` に射影されます。一方、細粒度のルーティングおよびタイムアウト／クロス検証ポリシーは `VerifyStrategy` によってディスパッチされます。下流の型付きコンバータ（`VerifyStrategy::from_attribute_value`、`VerificationLevel::from_annotation`、`VerifyAttr::from_attribute`）および CLI の `--mode` / `--ladder` / `--coord` フラグは、未知の戦略名を黙って無視するのではなく拒否します（表面パーサおよび生の `Manifest::validate()` は任意の属性／文字列形式を受け付けます）。

---

## 3. 検証パイプラインのエンドツーエンド {#3-the-verification-pipeline-end-to-end}

コンパイラ向けの SMT パスは IR 検証義務を以下のステージに整理します。
これは最小限の `.vproof` ソースブリッジとは分離されています。
共通のゴールデータ型を持つからといって、すべてのソース形式に
忠実な変換があるとは限りません。
[ソースからゴールへの境界](./knowledge-systems.md#source-to-goal-boundary) を参照してください。

```mermaid
flowchart LR
    A["型付き AST"] --> B["検証義務の生成"]
    B --> C["変換"]
    C --> D["戦略ディスパッチ"]
    D --> E["求解 / 証明"]
    E --> F["証拠チェック<br/>選択された経路"]
    F --> G["証明書"]
    B -.-> H["仮定<br/>公理<br/>補題"]
    H -.-> C
    D -.-> I["キャッシュ"]
    I -.-> D
```

### 3.1 検証義務の生成 {#3-1-obligation-generation}

`verum_types` の型付き AST パスは、各宣言を検査する際に
**IR レベルの証明義務**を出力します。生成元は以下のとおりです。

- **篩型。** すべての `Int { p }`、`List<T> { p }`、または名前付き篩エイリアスは、
  各束縛箇所で検証義務に降格されます。
  `p` はすべての入力、すべての代入、
  およびすべての return 時点で成り立たなければなりません。
- **関数契約。** `requires p` は本体入口における仮定になり、
  `ensures q` は本体出口におけるゴールになります。
  量化された節（`forall i in 0..len(xs)`）は全称量化論理式へ展開されます。
- **ループ仕様。** `invariant p` はループ本体のすべての入口と出口で成り立つ必要があり、
  `decreases m` は各反復で減少しなければなりません（整礎性チェック）。
- **定理宣言。** IR パスは述べられた命題とその前提を検証義務として表現します。
  これは最小ソースブリッジでの対応を意味するものではありません。
  `from_theorem_decl` は形式ゴールを変更するのではなく、
  ジェネリック/値パラメータおよび `requires` 節を拒否します。
- **代数的データ型エンコーディング。** 零項型およびバリアント型は
  構造公理（互いに素性、網羅性）を出力します —
  [ADT エンコーディング](./adt-encoding.md) を参照してください。

各検証義務は**ソーススパン**、**来歴**
（`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`）、
および**仮定コンテキスト**を次のステージへ運びます。
実スパンなしに検証義務が出力されることは決してないため、
診断は常にユーザーが記述した箇所を指します。

### 3.2 変換 {#3-2-translation}

`verum_smt::translate` モジュールは IR 検証義務を SMT-LIB 論理式へ変換します。
主な責務は次のとおりです。

- **理論の選択。** Int / Real / Bool / Bitvector / Array / String / Sequence —
  各項がそのネイティブ SMT ソートを選びます。
- **非解釈記号。** リフレクションの対象とならないユーザー定義関数は
  非解釈関数記号になります。引数の形状は保持されますが、
  本体はソルバから隠されます。
- **篩リフレクション。** 本体が変換対象フラグメント内に収まる、
  純粋で単一式のパラメータ化された関数には、その記号を制約する定義公理が与えられ、
  ソルバがその振る舞いについて推論できるようになります。
  [篩リフレクション](./refinement-reflection.md) を参照してください。
- **バリアントエンコーディング。** ADT は [ADT エンコーディング](./adt-encoding.md) で
  説明されている互いに素性・網羅性スキームを使用します。
  変換器は型ごとのバリアントタグのレジストリを保持し、
  `x is Cons(_, _)` のようなパターンが健全な公理になるようにします。
- **量化子トリガ選択。** `forall` / `exists` 節には、`verum_smt::translate::PatternExtractor`
  によって項形状から自動的に抽出され、`W502` / `W503` / `W504` 診断に対して構造的に検証された
  トリガが付与されます（トリガは自動推論され、手動のトリガ属性はありません）。
- **遅延公理チャネル。** 連結に対する長さの加法性、空コレクションの単位元、
  配列の読み通し（`arr.update(i, v).at(i) == v`）、
  および同様の汎用代数的法則は、検証義務がそれらを参照したときにのみ遅延出力されます。

### 3.3 戦略ディスパッチ {#3-3-strategy-dispatch}

`verum_smt::capability_router` のケイパビリティルータは、
SMT 論理式を**どの理論と量化子パターンに触れているか**によって分類し、
次に `VerifyStrategy` を参照してバックエンドを選択します。

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

完全な表については [SMT ルーティング](./smt-routing.md) を参照してください。
ルータは**ユーザーに対して透過的**です — あなたが要求するのはソルバではなく戦略です。
ソルババックエンドの入れ替えや拡張に、ユーザーコードの変更は必要ありません。

### 3.4 求解 / 証明 {#3-4-solve-prove}

各戦略は具体的なソルバ呼び出しへと変換されます。

- `Static` / `Formal`: タイムアウト付きの単一 `(check-sat)` 呼び出し。
- `Thorough`: **ポートフォリオ競合** — 複数のソルバワーカーを並列起動し、
  最初に `unsat` を返したものが勝ちます。
  不一致が生じた場合、結果は `Split` として記録されエスカレートされます。
- `Certified`: クロス検証されたポートフォリオ検証に加えて、
  サポート対象の証明義務に対するカーネル形成検査。
- `Synthesize`: `ensures` 節からの SyGuS スタイル関数合成。
  候補となる本体と、その正当性の証明書を返します。

すべての呼び出しはテレメトリ（理論分類、バックエンド、結果、所要時間）を
セッション統計キャッシュに書き込みます。`verum smt-stats` を参照してください。

### 3.5 カーネル検査と SMT 証明書 {#3-5-kernel-checking-and-smt-certificates}

検証成果物には異なる 2 種類のルートが存在します。

- 閉じた `.vproof` 証明書（またはポータブルな `verum-native/1` 判断）は、
  最小 Π/Σ/同一性型チェッカー向けの明示的な証明項と主張型を持ちます。
  `verum check-proof` は `verum_kernel` 内部でその判断を直接再検査します。
- `SmtCertificate` は不透明なソルバトレース、バックエンド名、規則タグ、
  および検証義務ハッシュを持ちます。`replay_smt_cert` はスキーマバージョン、
  既知のバックエンド、非空トレース、規則タグ、および検証義務ハッシュを検証したうえで
  `Err(KernelError.UnsupportedSmtCertificate)` を返します — SMT 証明書は
  カーネル導出として**信頼もリプレイもされません**。
  `replay_smt_cert_with_obligation` ラッパーは、`replay_smt_cert` を呼び出す前に、
  証明書の検証義務ハッシュが呼び出し側の期待するハッシュと一致することを追加で検証します。

ハッシュの関連付けは名前付き検証義務間での成果物の取り違えを防ぎますが、
ソルバのトレースが健全であることを証明するわけではありません。
`verum_kernel` 内でソルバの推論ステップが独立に再構築・検査されないため、
SMT によって解消された検証義務はソルバおよび変換レイヤーへの信頼を保持します。
`Certified` という名前の戦略も、成功した監査も、
不透明な SMT の結果を最小証明項導出へと変えるわけではありません。

実装されている検査については [カーネル信頼境界](../architecture/trusted-kernel.md) を、
別個の最小計算体系については [証明項規則](./trusted-kernel.md) を参照してください。

---

## 4. スタック内の各機能の配置 {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["ユーザーコード<br/>契約 + 証明"] --> Types["verum_types<br/>検証義務の出力"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>理論分類"]
    Router --> Adapter1["プライマリアダプタ"]
    Router --> Adapter2["フォールバックアダプタ"]
    Router --> Portfolio["ポートフォリオ競合"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>エンベロープを検証し Err(UnsupportedSmtCertificate) を返す"]

    TacticDSL["タクティク DSL<br/>verum_smt::proof_search"] --> NativeProof["ネイティブ証明項<br/>verum_kernel::verify_full"]
    NativeProof --> Module["検査済み判断"]
    Logic["純粋述語<br/>篩リフレクション"] --> Translate
    Framework["フレームワーク公理"] --> Registry["より広範な CoreTerm レジストリ"]
    Cubical["キュービカル / HoTT 項"] --> Registry
```

- **篩型と反射された述語** → 変換器内で公理として符号化され、
  カーネルからは不可視です（コア項ではなく非解釈記号を制約します）。
- **`theorem`/`lemma` 宣言** → エラボレーションと検証義務の生成。
  サポートされるネイティブ証明項は形式的な主張型に対して検査されます。
  未サポートのエクスポートおよびソースからゴールへの対応は明示的なまま残されます。
  最小 AST 変換器はパラメータ化された定理や前提を持つ定理、関数契約、篩型を拒否します。
  明示的な形式ゴールとコンパイラの SMT 検証義務は依然として別個のインターフェースです。
- **`@framework(id, "citation")`** → より広範なレジストリにおけるフレームワーク帰属。
  フレームワーク監査はそれらの宣言をインベントリ化するのであって、
  実行信頼境界や変換信頼境界のすべての構成要素を網羅するわけではありません。
- **キュービカル / HoTT** → より広範な `CoreTerm` インフラ内のコンストラクタおよび検査規則。
  最小 `.vproof` 計算体系の外側にあり、コード生成の保存は独立した義務です。
- **SMT 証明書** → `SmtCertificate` エンベロープは、スキーマ、バックエンド、規則タグ、
  および検証義務ハッシュの整合性が `replay_smt_cert` によって検証された後、
  未検査のソルバトレースをカーネルへ受け入れるのではなく
  `Err(KernelError.UnsupportedSmtCertificate)` を返します。

---

## 5. 検証義務の種類、証明の種類 {#5-kinds-of-obligation-kinds-of-proof}

すべての保証が同じ形をしているわけではありません。
Verum はそれぞれ固有の自然な証明手法を持つ
**4 つの明確に異なる検証義務ファミリ**をサポートします。

### 5.1 一階命題論理 {#5-1-first-order-propositional}

`n > 0 && n < 100`、`xs.len() > 0`、`!(a && !a)`。
純粋なブール / LIA / 算術です。すべてのソルバが処理でき、通常はミリ秒未満で終わります。

### 5.2 篩とリフレクション {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`。
述語がユーザー関数（例: `len`）を参照しています。
その関数がリフレクション対象であればソルバは記号的に推論し、
そうでなければ不透明な UF になります。

### 5.3 帰納的 / 構造的 {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`。
`xs` に関する帰納法が必要です。Verum は 3 つの機構を提供します。
- `proof by induction(xs)` — タクティクがケースと基底を生成します。
- 反射された述語からの量化子公理 — ソルバの量化子処理がうまく働く場合、
  単純な法則に有効です。篩リフレクションは非再帰的であるため、
  自己呼び出しを行う述語は公理になりません。
- ソルバが直接閉じられないケースに対する手動の構造化証明（`have` 連鎖 + `ind` タクティク）。

### 5.4 等式的 / キュービカル {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`、`Path<A>(a, a) = a = a`。
HoTT パス、一価性（univalence）、Glue 型。SMT では解消されず、
カーネルがネイティブ規則（`Refl`、`HComp`、`Transp`、`Glue`）を持っています。
[キュービカルと HoTT](./cubical-hott.md) を参照してください。

### 5.5 フレームワーク公理条件付き {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`。
この公理は検査されず、出典付きで**明示的に信頼**されます。
`verum audit` は依存円錐内のすべてのフレームワーク公理を列挙するため、
信頼境界を列挙可能かつ監査可能に保てます。

---

## 6. タクティク DSL {#6-the-tactic-dsl}

`proof { … }` ブロックは、カーネル項を段階的に生成する小さなプログラムです。
`grammar/verum.ebnf` および `verum_fast_parser` によって認識される組み込みタクティク形式は次のとおりです
（完全なリファレンスは [証明](./proofs.md) にあります）：

**決定手続き**: `auto`、`smt`、`omega`、`ring`、`field`、
`simp`、`blast`、`trivial`、`contradiction`、`unfold`、`exact`。

**構造的**: `assumption`、`intro` / `intros`、`split`、`left`、
`right`、`exists`、`witness`、`cases`、`induction`。

**キュービカル / HoTT**: `cubical`、`category_simp`、`category_law`、
`descent_check`（および反射律用の `refl`）。

**コンビネータ**: `try` / `try ... else`、`first`、`repeat`、`all_goals`、
`focus`、`fail`、`;`、`|`。

**足場組み（Scaffolding）**: `have`、`show`、`suffices`、`let`、`obtain`、
`calc`、`apply`、`rewrite`（証明タクティク上では `using` 修飾子は拒否されます）。

**エスケープハッチ**: `admit`（ゴールを仮定し、証明書に記録）、
`sorry`（ゴールを仮定）。認容された検証義務および信頼しているフレームワーク依存関係を列挙するには、
`verum audit --proof-honesty` および `verum audit --framework-axioms` を使用してください。

タクティク DSL は拡張可能です — カスタムタクティクは `tactic` キーワード
（`tactic name(...) { ... }`）で宣言され、代数的コンビネータを通じて組み込みおよび
ライブラリのタクティクを合成し、生成された証明項が再検査されるため信頼カーネルの外側に留まります。
カスタムタクティクの作成については [タクティク DSL](./tactic-dsl.md) を参照してください。

---

## 7. フレームワーク公理の階層化 {#7-framework-axiom-stratification}

現実世界の定理は外部の数学フレームワークに依存します。
場の量子論の証明は測度論に依拠し、統計学の証明はコルモゴロフの公理に依拠し、
圏論の結果は Lurie の HTT を引用することがあります。
Verum はこの依存関係を**明示的かつ列挙可能**にします。

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

`verum audit --framework-axioms` を実行すると、
モジュールの公開 API から到達可能なすべてのフレームワーク公理が
出典付きで一覧表示されます。`--format json` 出力は
CI での強制（「新しいフレームワーク依存を追加する PR は禁止」など）のために
機械パース可能です。

標準ライブラリには `core/math/frameworks/` 配下にフレームワーク公理モジュールが同梱されており、
`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、
`petz_classification`、`arnold_catastrophe`、`baez_dolan`、
`owl2_fs`、`diakrisis`、`diakrisis_acts`、`diakrisis_biadjunction`、
`diakrisis_extensions`、`diakrisis_stack_model`、
`bounded_arithmetic`、および `msfs` が含まれます。
完全なインベントリおよび新規作成方法については
[フレームワーク公理](./framework-axioms.md) を参照してください。

---

## 8. 段階的移行戦略 {#8-gradual-migration-strategy}

現実的なプロジェクトは最初から完全に検証された状態では始まりません。
Verum のグラデーションにより段階的に引き上げることができます。

1. **プロトタイプ** — 注釈なし。すべてが `Runtime` レベルであり、
   `check` と `run` は SMT 呼び出しゼロで動作します。
2. **篩の追加** — 主要なパラメータに `Int { > 0 }` を付与します。
   デフォルトが `Formal` 戦略の `Static` レベルへ昇格し、
   失敗する証明はビルドエラーとして表面化します。
   個々の宣言を `@verify(runtime)` でマークすると、
   反復開発中に失敗を先送りできます。
3. **契約の追加** — 関数シグネチャに `requires` / `ensures` を付与します。
   証明義務が拡大し、ヘルパー述語が純粋かつ単一式であれば
   自動的にリフレクションされます。リフレクションは低コストです。
4. **定理の記述** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`。
   ここからは単なる注釈ではなく証明そのものを記述します。
5. **保証付き証明（Certify）** — クロス検証済みのチェックおよび
   カーネル形成検証を必要とする定理や関数に `@verify(certified)` を付与します。
6. **リプレイと監査** — `verum check-proof <file.vproof>` により信頼カーネルを通じて
   ネイティブ証明書を再検証し、`verum audit --external-prover-replay` により
   外部証明器でサポート対象のスキーマ検査を実行します。なお、`verum export` は
   `typed-ir` と `owl2-fs` をサポートしており、外部証明支援系形式（`lean`、`coq`、
   `agda`、`dedukti`、`metamath`）はファイルを書き出す前に終了コード `106` で拒否します。

完全なコマンド群については [CLI ワークフロー](./cli-workflow.md) を、
Verum 上での大規模コーパスの構造化については
[証明コーパス](./proof-corpora.md) を参照してください。

---

## 9. 検証が行わないこと {#9-what-verification-does-not-do}

率直さは設計の一部です。コンパイラは次のことを**行いません**。

- **すべてのバグをなくすこと。** 検証が証明するのは*あなたが記述した性質*です。
  仕様そのものの正当性はシステムの範囲外です。
- **SMT 検証義務についてソルバを TCB（信頼計算基盤）から除外すること。**
  `Fast`、`Formal`、`Thorough`、`Reliable`、および `Certified` は、
  `replay_smt_cert` が不透明なソルバトレースをカーネル導出として受理せずに
  `Err(KernelError.UnsupportedSmtCertificate)` を返すため、SMT で解消された検証義務に
  ついては SMT ソルバおよび変換レイヤーに依存します。
  独立したカーネル検査が適用されるのは、閉じたネイティブ証明項（`.vproof` / `verum-native/1`）です。
- **非有界な並行非決定性を扱うこと。** 非同期推論は逐次的
  （happens-before + 整礎スケジューリング）であり、
  任意のプリエンプションは第一級の検証対象ではありません。
  デッドロックフリー性のためのロック取得順序を検査するには、
  `@lock_level(level: N)` および `@lock_order` を使用してください。
- **テストを置き換えること。** 証明は抽象マシンを対象とし、
  テストは具象マシン（浮動小数点精度、OS 固有の挙動、ABI の境界）を対象とします。
  両方を実行してください。
- **レビューを置き換えること。** `@framework` 公理の信頼性は
  出典の正確さに依存します。出典が誤っていれば証明は空虚（vacuous）になります。
  フレームワーク公理はメンテナによってレビューされなければなりません。

---

## 10. 読む順序 {#10-reading-sequence}

Verum の検証に初めて触れ、全体像を把握したい場合は、
次の順序でサブセクションを読んでください。

1. [契約](./contracts.md) — 注釈言語。
2. [篩リフレクション](./refinement-reflection.md) —
   ユーザー定義ロジックで篩型を拡張する方法。
3. [ADT エンコーディング](./adt-encoding.md) — 直和型がどのように公理化されるか。
4. [SMT ルーティング](./smt-routing.md) — 検証義務がソルバへ届く仕組み。
5. [ソルバチューニング](./solver-tuning.md) —
   ソルバサブシステムが公開しているすべての設定項目と、
   一般的なワークフロー（レイテンシ重視、CI、デバッグ、研究）向けの
   コピー＆ペーストレシピ。
6. [証明](./proofs.md) — タクティク DSL。
7. [タクティク DSL](./tactic-dsl.md) — カスタムタクティクの作成。
8. [信頼カーネル](./trusted-kernel.md) — LCF コア。
9. [反例](./counterexamples.md) — 証明が失敗したときにソルバが返すもの。
10. [証明エクスポート](./proof-export.md) — エンベロープ形式、ツール間インポート。
11. [キュービカルと HoTT](./cubical-hott.md) — SMT を超えた等式推論。
12. [フレームワーク公理](./framework-axioms.md) — 階層化された信頼。
13. [段階的検証](./gradual-verification.md) —
    戦略スペクトル（完全リファレンス）。
14. [CLI ワークフロー](./cli-workflow.md) — エンドツーエンドのコマンド使用法。
15. [証明コーパス](./proof-corpora.md) —
    Verum における大規模証明コーパスの構造化方法。
16. [証明の誠実性監査](./proof-honesty.md) —
    証明本体の分類、ソース診断、および `verum audit --proof-honesty` の JSON 出力。
17. [座標整合性 + フレームワーク健全性監査](./coord-consistency-audit.md) —
    `verum audit --coord-consistency`（引用座標の上限ゲート）および
    `verum audit --framework-soundness`（コーパス側 K-FwAx 分類器）。
    カーネル時と監査時の健全性検査を橋渡しします。
18. [運用的コヒーレンス](./coherence.md) —
    `core/verify/coherence.vr`: `CoherenceCert` キャリアプロトコル、
    3 値 `CoherenceVerdict` 直和型、具象 `IdentityCoherenceCert` インスタンス、
    および `coherent_static` / `coherent_runtime` / `coherent` の
    `VerifyStrategy` ラダー段（ν = ω·2+3 / ω·2+4 / ω·2+5）。

10 分しか時間がない場合は、
[段階的検証](./gradual-verification.md) と
[信頼カーネル](./trusted-kernel.md) を読んでください。
この 2 つを合わせると設計の 80% を網羅できます。

---

## 11. マルチカーネル規律 {#11-the-multi-kernel-discipline}

Verum は直接証明項検査を Normalisation-by-Evaluation（NbE）実装と比較します。
双方は同じ証明書言語を消費し、構文と宇宙レベル表現を共有します。
3 番目のレジストリスロットである `KernelV0Kernel` は、
ブートストラップマニフェストポリシーを検査する前に直接チェッカーを呼び出します。
これは独立した第 3 の項検査アルゴリズムではありません。

インプロセス差分監査、ミューテーション監査、および Lean 参照チェッカー監査は、
互いに補完的な失敗モードを検証します。
ポジティブコントロールはサポート対象ケースを確立し、
リジェクトコントロールおよび常時受理テストは失敗が観測可能であることを二重に確認します。
これらの入力に対する一致は回帰証拠であり、
一般的な健全性証明や独自技術の主張ではありません。

メカニズムについては [差分検証](./two-kernel-architecture.md) を、
個別の結果を記録する方法については [Noesis プロファイル](./knowledge-systems.md) を参照してください。

---

## 12. カーネルの先 — メタ健全性層 {#12-beyond-the-kernel-meta-soundness-layers}

追加モジュールはリフレクション、理論依存関係、分離論理、
およびコンパイラ保存義務を記述します。
それらの寄与は、実装されているレベルにおいて読み取られなければなりません。

- **リフレクションおよび基盤インベントリ**は、宣言されたメタ理論要件を記録します。
  要件ラベルに対する宇宙リフトや集合包含チェックは、
  理論自身の無矛盾性の証明ではありません。
- **分離推論**は明示的なヒープ表明とブリッジ忠実度分類を持ちます。
  選択されたブリッジを通じた保存は主張の一部であり、
  その名前から自動的に導かれるものではありません。
- **コード生成証明（attestation）**は提案されたシミュレーション不変条件と
  その証拠ステータスを記録します。
  引用されたコンパイラ定理が Verum の降格パスを自動的に検証するわけではありません。
- **`kernel_v0` コーパス**はブートストラップ判断とマニフェストを記述します。
  レジストリの Rust ラッパーはこれらの宣言を検査しますが、
  セルフホストされた Verum チェッカーを実行するわけではありません。

これらのサーフェスは、基盤からプログラムおよび運用挙動に至る依存関係を
検査可能にするという野心的な目標を支えています。
追加される各機構は、下流の結果がそれに依拠できるようになる前に、
独自の実行可能な契約と証拠を必要とします。

---

## 13. 完全監査ゲートカタログ {#13-the-full-audit-gate-catalog}

すべての検証主張は機械的に検査可能です。`verum audit` は 8 つの検査バンドにわたる
**51 個の個別監査ゲート**と `--bundle` アグリゲータ（合計 52 個のゲートフラグ）に加え、
7 つのコマンド固有の出力・選択修飾子を公開しています：`--backend`、`--details`、
`--direct-only`、`--docker`（`--cross-format-roundtrip` 用のコンテナバックエンド修飾子）、
`--format`、`--no-coord`（素の `verum audit` 実行時にデフォルトで有効な定理ごとの座標監査をスキップ）、
および `--strict`。

**カーネル健全性バンド**（12 ゲート）: `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`。

**ATS-V バンド**（6 ゲート）: `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`。

**フレームワーク + 出典バンド**（10 ゲート）: `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`。

**衛生 + コヒーレンスバンド**（7 ゲート）: `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`。

**クロスフォーマット + エクスポートバンド**（3 ゲート）: `--round-trip` ·
`--cross-format` · `--owl2-classify`。

**機械化 + カバレッジバンド**（6 ゲート）: `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`。

**ツールバンド**（2 ゲート）: `--proof-term-library` ·
`--signatures`。

**プリコンパイル済み標準ライブラリ + レジストリバンド**（5 ゲート）:
`--stdlib-layers`（埋め込みアーカイブ上の層分類）·
`--proof-archive`（アーカイブの `theorems` テーブルをデコードし各要素を再解決）·
`--cross-format-roundtrip`（すべての `theorem` / `lemma` / `corollary`
に対する定理単位のラウンドトリップ）·
`--trust-extension-report`（規則単位の proved/admitted スナップショット）·
`--attribute-registry`（コンパイラが認識するすべての属性を
ターゲットおよびアリティ付きでエクスポート）。

**アグリゲータ**: `--bundle` は設定された監査ゲートを実行し、
新しい実行 ID と実行ファイルハッシュとともに現在の実行レシートを
`target/audit-reports/bundle.json` に公開します。
`checks_passed` は実行ステータスを記録し、`l4_load_bearing` は false です。
バンドルは古いゲート単位レポートを証拠として読み込むことはなく、
すべての定理や検証層を保証するわけでもありません。
厳密な実行における証明書の受理には
[ネイティブ証明リプレイ](../tooling/native-proof-replay.md) を使用してください。

述語レベルの形式化については [健全性ゲート](./soundness-gates.md) を、
バンドごとの詳細と JSON スキーマについては
[ATS-V → 監査プロトコル](../architecture-types/audit-protocol.md) を参照してください。

---

## 機能インベントリ {#feature-inventory}

この検証セクション全体の各検証コンポーネントの概要は以下のとおりです：

**検証コア**

- **二層ディスパッチ** — 機械検査済みのポリシー表（`evaluate_attempt`）を
  備えた `VerificationLevel` × `VerifyStrategy`。
  段階的ラダーにおける 13 の戦略。
- **篩型 + リフレクション** — レコードフィールドやプロトコルメソッドへの
  射影を含め、ソルバ公理へと持ち上げられる純粋なユーザー述語。
- **ADT エンコーディング** — キャッシュされたソート再利用を伴う、
  バリアントごとのネイティブ SMT データ型。
- **キュービカル / HoTT プリミティブ** — 部分項検証を伴う第一級カーネル規則としての
  `PathTy`、`HComp`、`Transp`、`Glue`。
- **タクティク DSL** — ブロック形式コンビネータ、Quote/Unquote/GoalIntro
  メタプログラミング、cog レベルのタクティクパッケージレジストリ
  （Project &gt; ImportedCog &gt; Stdlib のシャドーイング）、
  および標準ライブラリタクティクモジュール。
- **反例ライフサイクル** — 抽出 → 構文的最小化（純粋、常時有効）→
  意味的最小化（デルタデバッグ、Thorough/Certified）→ 修正提案。
- **トリガ診断** — すべての量化子トリガに対する W502 / W503 / W504 構造検証。

**信頼境界**

- **最小証明書チェッカー** — 閉じた Π/Σ/同一性型項。
  その権限はより広範な `CoreTerm` 機構とは分離されています。
- **NbE 比較** — 構文と宇宙レベルヘルパーを共有する代替アルゴリズム。
- **SMT 証明書エンベロープ** — `replay_smt_cert` は `Err(KernelError.UnsupportedSmtCertificate)`
  を返す前に、エンベロープのスキーマ、バックエンド、規則タグ、および検証義務ハッシュを検証します。
  ソルバのトレースはカーネル証明導出としてリプレイされたり信頼されたりすることはありません。
- **基盤およびリフレクションインベントリ** — 無矛盾性証明とは区別される、
  宣言された要件とポリシー検査。
- **分離論理およびコンパイラ証明（attestation）** — 個々の証拠ステータスを伴う、
  明示的なブリッジおよび保存義務。
- **`kernel_v0` ブートストラップコーパス** — Verum 側の規則記述と、
  直接チェッカーを包むマニフェスト担保ラッパー。

**出力**

- **エクスポート (`verum export`)** — `typed-ir`（単一ファイルのバージョン管理された型付き AST）と
  `owl2-fs`（OWL 2 オントロジー）をサポートし、外部証明支援系形式（`lean`、`coq`、
  `agda`、`dedukti`、`metamath`）は出力を一切書き込む前に終了コード `106` で拒否します。
  [証明エクスポート](./proof-export.md) を参照してください。
- **プログラム抽出** — `@extract` / `@extract_witness` / `@extract_contract`、
  およびネイティブバインディングラッパー用の `realize="<fn>"` ディレクティブを介した、
  構成的証明の実行可能コード（Verum / OCaml / Lean / Coq）へのカリー＝ハワード持ち上げ。

**可観測性**

- **検証義務レベルのプロファイリング** — 検証義務ごとのタイミングを含む
  `--profile-obligation` 内訳。
- **ソルバ診断サイドチャネル** — すべてのソルバアダプタに通された
  `--dump-smt` / `--solver-protocol` / `--lsp-mode`。
- **`core.verify` 標準ライブラリ** — コンパイラの `VerificationLevel` /
  `ProofAttempt` / `VerificationOutcome` / `CoherenceCert` / 証明書エンベロープ型を
  ミラーするユーザー向けサーフェス。
- **SmtCertificate エンベロープ（スキーマ v1）** — `schema_version` ゲート、
  `verum_version` + `created_at` + 自由形式 `metadata`、
  リプレイ時の `UnsupportedSmtCertificate` 拒否に先立つ機械検査済みスキーマ検証。
- **監査ゲートカタログ** — 8 つのバンドにわたる 51 個の個別検査ゲートに加え、
  実行ごとの実行レシート（`l4_load_bearing: false`）を記録する `--bundle` アグリゲータと
  7 つのコマンド固有修飾子。

## 関連項目 {#see-also}

- [アーキテクチャ → 信頼カーネル](../architecture/trusted-kernel.md)
  （同一カーネルに対するハードウェア / ABI 観点）
- [アーキテクチャ → SMT 統合](../architecture/smt-integration.md)
  （バックエンドを置き換えるための統合ポイント）
- [言語 → 篩型](../language/refinement-types.md)
  （表層構文）
- [ツール → CLI](../tooling/cli.md)（`verum verify`、`verum audit`、
  `verum smt-stats`、`verum smt-info`）
