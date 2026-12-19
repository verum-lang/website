---
sidebar_position: 3
title: SMT ルーティング
description: "Verum ドキュメント: SMT ルーティング。"
locale: "ja"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/ja/docs/verification/smt-routing"
---

# SMT ルーティング {#smt-routing}

Verum の検証レイヤーは、各証明義務を理論ごとに分類して適切なバックエンドを選択する**ケイパビリティルーター**を通じてディスパッチします。このページではそのルーティングポリシーを説明します。

:::note{title="実装詳細と言語契約の違い"}
言語自体は、**特定の検証バックエンドに対する約束を一切行いません**。現在のリリースでは、その組み合わせが Verum の検証レイヤーが必要とする理論をカバーしているため、ルーターの背後に複数の SMT バックエンドを同梱しています。以下で特定のバックエンドプロファイル名が挙げられている箇所は、現在の実装に関する注記として扱ってください — 根幹をなすのはルーターの契約です。将来のリビジョンでは基盤ソルバーを完全に Verum ネイティブの検証器へ置き換える可能性がありますが、このページより上位の契約は変わりません。
:::

## 複数のバックエンドを用意する理由 {#why-more-than-one-backend}

単一の決定手続きがすべての理論で最善となるわけではありません。経験的に、理論はいくつかのケイパビリティプロファイルにまとまり、ルーターはディスパッチ前に証明義務をこれらのプロファイルのいずれかに分類します。

| 理論 | ケイパビリティプロファイル |
|---|---|
| 線形整数算術（LIA） | `arith-core` |
| ビットベクタ | `bv` |
| 配列 | `array` |
| 量化子（一般、MBQI スタイル） | `quantifier-mbqi` |
| 文字列 | `strings` |
| 非線形実数算術 | `nlra` |
| 有限モデル探索 | `fmf` |
| 合成（SyGuS） | `synthesis` |
| アブダクション推論 | `abduction` |
| 最適化（MaxSMT） | `optimisation` |
| 補間 | `interpolation` |

Verum の**ケイパビリティルーター**は、各証明義務が使用する理論によって分類し、それらをカバーするプロファイルを持つバックエンドへディスパッチします。

## ルーティングの指定方法 {#how-you-request-routing}

バックエンドを直接選択することはしません。ケイパビリティルーターが証明義務の理論の組み合わせに基づいてバックエンドを選択し、ユーザーは*戦略*（どれだけ労力を費やすか）を選択します。SMT レイヤーに触れる戦略は次のとおりです。

### `@verify(formal)` — ルーター経由の単一バックエンド（デフォルト） {#verify-formal-single-backend-via-the-router-default}

ルーターは各証明義務を検査します。古典的理論（LIA + ビットベクタ + 配列）を組み合わせた証明義務は `arith-core` パスを通り、文字列・非線形算術・有限モデル探索を含む証明義務は `strings` / `nlra` / `fmf` パスを通ります。混合された証明義務は、関与するすべての理論をカバーするプロファイルへ送られます。

### `@verify(fast)` — 単一バックエンド・短いタイムアウト {#verify-fast-single-backend-tight-timeout}

ルーターの決定は同じですが、バックエンドに与えられるタイムアウトは基本値の 30% となり、高コストな手法（ポートフォリオ、証明抽出）はスキップされます。迅速に解決しない証明義務は `unknown` として返り、実行時検査へとフォールスルーします。

### `@verify(thorough)` / `@verify(reliable)` — ポートフォリオ {#verify-thorough-verify-reliable-portfolio}

各証明義務は**複数のバックエンド**とタクティクベースの証明探索へすべて並列にディスパッチされます。最初に `unsat` を返したものが勝ちます。

- 両方 `unsat`: 受理。
- 一致する反例とともに両方 `sat`: その反例を伴って拒否。
- 一方が `unsat`、もう一方が `sat`: **バックエンド不一致** — ゴールにフラグが立てられ、手動レビューが必要になります（非常に稀）。
- タイムアウト: `[verify]` ポリシーに従って処理。

タイムアウト倍率: 基本値の 2 倍。安全性が重要なコードに推奨されます。

### `@verify(certified)` — ポートフォリオと直交交差検証 {#verify-certified-portfolio-plus-orthogonal-cross-validation}

`thorough` を実行し、さらに得られた証明を直交する手法で再検査します。不一致はビルドのハードエラーになります。得られた証明項は、エクスポート可能な証明書（Coq / Lean / Dedukti / Metamath）として VBC（Verum バイトコード）アーカイブに埋め込まれます。
タイムアウト倍率: 3 倍。

### `@verify(synthesize)` — 合成 {#verify-synthesize-synthesis}

証明義務を*合成問題*として扱います — 仕様が与えられたとき、検証器は提示された項を検査するのではなく、仕様を満たす項を生成すべきものとして動きます。ルーターは、合成サーフェスをカバーするケイパビリティプロファイルを持つバックエンドへディスパッチします。証明義務には（`@synth_fun` または明示的な `SyGuSProblem` 構築を通じて）少なくとも 1 つの `synth-fun` 宣言が含まれていなければなりません。ターゲット関数シグネチャのない合成リクエストは、暗黙的に充足可能性判定へルーティングされるのではなく、明確なエラーで拒否されます。不変条件生成、ホール埋め、およびタクティク記述に使用されます。
タイムアウト倍率: 5 倍。

## 分類 {#classification}

ケイパビリティルーターは、各証明義務の AST を走査して分類します。

1. 証明義務の AST を走査します。
2. 各ノードに理論のタグを付けます。
   - 算術（LIA / NIA）
   - ビットベクタ
   - 配列
   - 文字列
   - シーケンス
   - データ型
   - 量化子
3. 理論の和集合を計算します。
4. ケイパビリティテーブルから `(theory-set, preference) → backend profile` を検索します。

最終的なルーティング決定に関する統計は `--report smt` で出力されます。

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## フォールバック {#fallback}

Verum はセカンダリのバックエンドを「次善の策」ではなく、**相補的な決定手続きポートフォリオ**として扱います。異なるバックエンドは互いに素な強みを持っています。あるバックエンドが証明義務に対して `unknown` を返したとき、別のバックエンドがそれを決定できるかなりの確率があり（標準ライブラリ検証スイート全体で計測）、逆もまた同様です。フォールバックは自動的かつ透過的であり、ユーザーがバックエンドを手動で選択することはありません。

### 2 段階のルーティング {#two-levels-of-routing}

**レベル 1 — トップレベルのケイパビリティルーター。** 証明義務の理論の組み合わせを検査し、最初に*優先*バックエンドプロファイルを選択します。`@verify(formal)` が使用するのはこれであり、理論分類によって決まる証明義務あたり 1 つのバックエンドです（上の表を参照）。

**レベル 2 — 証明パス解消フォールバック。** 定理証明パイプライン（`proof by auto`、`proof by smt`、タクティクレベルの SMT ディスパッチ）の内部で発火します。パイプラインはまずプライマリバックエンドへゴールを送信します。`Unknown` になった場合、フォールバックは*同じ証明義務*を異なる決定手続きを持つ相補的バックエンドへ再送信します。結果は以下のとおりです。

- いずれかのバックエンドから `Unsat` → ゴールは有効。証明項にはどのバックエンドが決定したかが記録されます。
- `Sat` → 反例あり、拒否。
- すべて `Unknown` → `SmtTimeout` となり、次のタクティクへフォールスルーするか未証明として報告します。

証明書の利用者（`verum audit --framework-axioms`、LCF リプレイ、Coq/Lean エクスポート）は、すべての `SmtProof` 項に付与されたバックエンドタグを確認できるため、どの決定手続きの健全性に依拠しているかを把握できます。

### フォールバックのトリガー {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

`verum.toml` で設定可能です。

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## キャッシュ {#caching}

すべての証明義務は SMT-LIB フィンガープリントを持ちます。証明結果（プロベナンスを除く）はビルド間でキャッシュされます。キャッシュの特徴は次のとおりです。

- プロジェクト単位（`target/smt-cache/`）です。
- 証明義務の SMT-LIB が同一であればバックエンドのアップグレードを跨いで存続します。
- 意味論が変わりうる形でバックエンドのバージョンが変更された場合（理論へのパッチ適用、新しい決定手続き）には無効化されます。

確認方法：

```bash
$ verum smt-stats
$ verum smt-stats --reset      # 完全な再検証を強制
```

## テレメトリ {#telemetry}

`VERUM_SMT_TELEMETRY=1` を設定すると、コンパイラはすべてのルーティング決定を `.verum/telemetry/routing.jsonl` に記録します。

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

Verum チームがルーターを調整するために使用し、フィードバックとして送信される際には匿名化されます。

## ソルバーフレンドリーな証明義務の書き方 {#writing-solver-friendly-obligations}

- 可能な限り**非有界の量化子を避けます**。`forall i: Int. P(i)` は最終手段とし、通常は `forall i in 0..n. P(i)` で十分です。
- **非線形性は局所的に保ちます**。`a * b * c` 程度は問題ありませんが、`(a * b * c) / (d * e * f)` は低速化を招きます。
- インライン化された論理式よりも（リフレクションを通じた）**名前付き述語を優先します** — 検証器が証明フラグメントを再利用できるようになります。

## 制限事項 {#limitations}

- バックエンドのアップグレードは VCS 適合性スイート全体に対してテストされていますが、バックエンドの動作はバージョン間でビット単位の再現性があるわけではありません。
- ルーターはベンチマークセットに対してチューニングされているため、特殊なワークロードではルーティングが最適にならない場合があります。バックエンドを強制するのではなく戦略をエスカレート（`@verify(thorough)`）してください — 十分な時間があればルーターは常に正しく選択します。

## ルーター・カーネル・TCB {#the-router-the-kernel-and-the-tcb}

ケイパビリティルーターは*どの*バックエンドにディスパッチするかを選択しますが、結果を*信頼するかどうか*を決定するわけではありません。SMT のすべての成功は `SmtCertificate`（証明抽出レイヤーによって正規化された、バックエンド非依存の証明トレース）を生成します。カーネルの `replay_smt_cert` がその証明書から `CoreTerm` の証人を再構築し、その再構築は信頼カーネルの内部で実行されます。

これが、ルーターがディスパッチするすべてのバックエンドが Verum の信頼計算基盤（TCB）の**外側**に位置する理由です。ルーティングされたバックエンドのバグによって偽の `unsat` が生成されたとしても、カーネルのリプレイで失敗するため、偽の定理が受理されることはありません。完全な構造的保証については **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** を参照してください。

## `SolverChoice` 決定サーフェス {#the-solverchoice-decision-surface}

ルーターの判定は型付きの `SolverChoice` 値です。バリアントはすべてのディスパッチ結果を網羅します。

| バリアント | ルーターがそれを選択する条件 |
|---|---|
| `Primary { confidence, reason }` | 証明義務が、単一のプライマリバックエンドで効率的に処理できるプロファイル（LIA、ビットベクタ、配列、MaxSMT、補間など）に一致する場合 |
| `Complementary { confidence, reason }` | 文字列、FMF、合成、アブダクション推論、量化子付き非線形算術など、相補的バックエンドが優先されるプロファイルの場合 |
| `Portfolio { timeout_ms, tie_breaker }` | 両方のバックエンドを並列起動し、最初の `unsat` が勝つ場合。同時返却時の順序付けは `tie_breaker` が決める |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` および `@verify(certified)` — 両方のバックエンドが独立して一致しなければならず、厳格度は `strictness` で制御される |

`confidence` フィールドは `[0.0, 1.0]` のスカラー値であり、`verum smt-stats --explain` に出力されるため、ユーザーはなぜルーターがその判断を下したのかを確認できます。`reason` は自由形式の人間が読める説明文であり、監査記録に出力されます。

`TieBreaker` と `CrossValidationStrictness` は `--explain` 出力に列挙され、監査ゲート `verum smt-stats --routing-protocol` は `SolverChoice` バリアントごとのディスパッチ回数を列挙します。

## 汎用プール以外の特化型バックエンド {#specialised-backends-beyond-the-general-purpose-pool}

さらに 3 つの追加バックエンドが登録されています。

| バックエンド | 目的 |
|---|---|
| `dependent_backend` | 汎用 SMT レイヤーでは直接解消できない Π/Σ 型の証明義務 |
| `exhaustiveness_backend` | パターンマッチの網羅性証明 |
| `refinement_backend` | 篩型の包摂関係（subsumption）検査 |

ルーターは各証明義務を、それを決定できる*最も狭い*バックエンドに分類します。より広範な汎用バックエンドは、特化型バックエンドが拒否したときのフォールバックとなります。これにより、高速な特化パスを高速なまま保ち、低速な汎用パスは必要なときだけ使われるようになります。

## ドメイン固有のディスパッチャ {#domain-specific-dispatchers}

汎用バックエンド以外にも、Verum は検証レベルの決定手続きを持つ Verum 言語概念ごとに特化した*ディスパッチャ*を同梱しています。各ディスパッチャは既存のケイパビリティルーター基盤を再利用し（新しい FFI サーフェスなし）、検証器が診断レベルへとマッピングする構造化された結果を生成します。

| ディスパッチャ | 目的 |
|---|---|
| `count_o_dispatch` | 周囲の篩型が基数境界を持つ場合、OWL 2 の `count_o_unbounded` → 有限モデル探索へディスパッチする。[OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity) を参照。 |
| `count_o_recognizer` | `RefinementVerifier::verify_refinement` から呼び出される AST 走査プリパス。正規の連言的 `count_o_unbounded` 形状を検出し、`CountOQuery` を構築して上記のディスパッチャ経由でルーティングすることで、拡張フレームワークをスタンドアロンではなく実際に不可欠な構成要素にする。 |

`count_o_dispatch` の例はこのパターンをよく表しています。

1. Verum 側の篩型検査が、`{x : Int | x ≤ K ∧ x = count_o(_, P)}` のようなコンテキストで `count_o_unbounded(None, P)` に遭遇します。
2. ディスパッチャが `CountOQuery`（SMT-LIB 形式の述語本体、個体ソート名、基数境界）を構築します。
3. ケイパビリティルーターフラグが「有限モデル探索が必要」であることを示し、FMF をカバーするプロファイルを持つバックエンドへクエリをルーティングします。
4. ディスパッチャが基数 ≤ K の未解釈ソート上で `FmfQuery` を発行し、FMF バックエンドを呼び出して、発見されたモデルからカウントを抽出します。
5. 4 バリアントからなる `CountOResult`（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`）は、診断レベルに応じてエラーへの昇格 / 暗黙のフォールバック / フェイルソフトへとマッピングされます。

スタブモード（FMF バックエンドがリンクされていない場合）では、ディスパッチャは `Unsupported` を返し、呼び出し元の V1 `Maybe.None` フォールバックが実行されるため、特定の外部ソルバーに強依存することなくビルドパスを開いたまま維持できます。

## 関連項目 {#see-also}

- **[段階的検証](/ja/docs/verification/gradual-verification)**
  — 13 の戦略サーフェスと 2 層ディスパッチアーキテクチャ。
- **[篩リフレクション](/ja/docs/verification/refinement-reflection)**
  — リフレクションされた述語が TCB を拡大することなく検証器の語彙を拡張する仕組み。
- **[フレームワーク公理](/ja/docs/verification/framework-axioms)** —
  いかなる SMT バックエンドも解消できない結果に対する明示的な公準（Lurie HTT、Connes、Petz など）。
- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)**
  — コンパイラ内部における証明義務の扱い。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)**
  — `SmtCertificate` のリプレイがすべての SMT バックエンドを TCB の外側に保つ仕組み。
