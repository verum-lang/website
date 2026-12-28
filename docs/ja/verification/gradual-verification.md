---
sidebar_position: 1
title: "段階的検証"
description: "Verum ドキュメント: 段階的検証"
locale: "ja"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/ja/docs/verification/gradual-verification"
---

# 段階的検証 {#gradual-verification}

> 単一のプログラムが検証スペクトル全体を横断します — プロトタイプには実行時チェック、通常コードには静的解析、重要な不変条件には形式証明、カーネルにはクロス検証済みの保証付き証明を適用できます。

Verum における検証は**意味論的であり、バックエンド固有ではありません**。利用者は何をどこまで証明したいか（*意図*）を選び、コンパイラがその手法（*実装*）を選びます。これにより、ユーザーコードを変更せずに内蔵ソルバを改善でき、単一のプロジェクト内でファイルごとに戦略を混在させることもできます。

## クイックスタート {#quick-start}

通常のヘルパー関数には `@verify(static)` を、SMT を通じて事後条件（`ensures result >= 0`）を証明する必要がある関数には `@verify(formal)` を混在させます。

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## 初期戦略の選び方 {#choosing-a-starting-strategy}

多くのプロジェクトでは、コードの成熟に伴って次の 4 段階を順に上っていきます：

| 段階 | 属性 | 得られる保証 | 主な用途 |
|---|---|---|---|
| 1. プロトタイプ | `@verify(runtime)` | 動的アサーションチェック、SMT コンパイルオーバーヘッドゼロ | 探索的なスクリプトやスパイク検証ブランチ |
| 2. 日常のコード | `@verify(static)` | 型チェック、CBGR 解析、および高速な構造チェック | アプリケーションロジックの既定 |
| 3. コア不変条件 | `@verify(formal)` | ケイパビリティルーティングされた `requires`/`ensures` と篩型の SMT 証明 | ドメイン不変条件、パーサ、ステートマシン |
| 4. 高度な保証 | `@verify(thorough)` / `reliable` / `certified` | ポートフォリオソルバ競合、ソルバ間合意、およびカーネル再検査済み証明書 | 暗号プリミティブ、アロケータ、安全性カーネル |

## 二層アーキテクチャ {#two-layer-architecture}

Verum における検証の意図は、**2 つの明確に分かれた層**を通過します。両者を理解することが、たまたまコンパイルに通るだけの注釈を書くのと、検証義務を意図した経路へ正しく振り分ける注釈を書くのとの分かれ目になります。

### 第 1 層 — コンパイル時グラデーション（`VerificationLevel`） {#layer-1-compile-time-gradient-verificationlevel}

これは *パイプライン* の判断（SMT 層を呼び出すかどうか、実行時アサーションチェックを出力するかどうか、証明証書を生成するかどうか）を駆動する、大まかな 3 値スイッチ `Runtime | Static | Proof` です。`verum_verification::level` に定義されています。

### 第 2 層 — 運用戦略（`VerifyStrategy`） {#layer-2-operational-strategy-verifystrategy}

これは *ソルバと検証* の判断（どのバックエンドを使うか、タイムアウトをどの程度厳しくするか、ポートフォリオ競合を走らせるか、クロス検証を要求するか、運用的コヒーレンスを強制するか、ゴールを合成問題として扱うか）を駆動する、検証義務ごとの 13 戦略の列挙型 `Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize` です。`verum_smt::verify_strategy` に定義されており、戦略を認識するスイッチャヘルパーは `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy` に置かれています。

記述したすべての `@verify(strategy)` 属性は、*両方*の層へと射影されます — 大まかなグラデーションがパイプラインを制御し、細かな戦略がソルバを制御します。

## 13 の戦略 {#the-thirteen-strategies}

文法生成規則 `verify_strategy`（[文法リファレンス — 関数](../reference/grammar-ebnf.md#2-5-functions) を参照）は、9 つの基本戦略、3 つの*コヒーレンス*戦略、および 1 つの*計算量型付き*戦略から成る 13 個の正規キーワードを受理します。それぞれが**異なる**運用上の振る舞いを持ちます（`proof` を `formal` に、あるいは `reliable` を `thorough` に統合する別名はありません）。

| 戦略                | ν-順序数       | グラデーション | 動作内容 | 使用場面 |
|---------------------|:--------------:|----------|--------------|-------------|
| `runtime`           | 0              | Runtime  | 実行時アサーションチェックのみ。SMT は使わない | プロトタイピング、開発ビルド |
| `static`            | 1              | Static   | 静的型レベル検証。高速パスではソルバ呼び出しなし | デフォルトの高速パス |
| `fast`              | 2              | Proof    | タイムアウト 0.3× のケイパビリティルータ。unknown でもブロックしない | 反復的開発 |
| `complexity_typed`  | 3              | Proof    | 有界算術検証（V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）。多項式時間。CI 予算 ≤ 30 s | 暗号プロトコル、リアルタイム、組み込み |
| `formal`            | ω              | Proof    | 完全な SMT 検証。ケイパビリティルータがバックエンドを選択 | 推奨される本番デフォルト |
| `proof`             | ω + 1          | Proof    | ユーザー提供のタクティクブロック。カーネルが再検査。SMT より優位であり帰納法を許容 | 定理、基礎補題 |
| `thorough`          | ω · 2          | Proof    | 2× タイムアウトでのポートフォリオ競合 — 最初に成功したものを採用。`decreases` / `invariant` / `frame` が必須 | 難しい検証義務 |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` に加え、2 つのソルバアダプタ双方が UNSAT を返す必要あり。不一致なら UNKNOWN | 重要コード、セキュリティ監査 |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + クロス検証とカーネル形成チェック（ネイティブ証明書は `.vproof` / `verum-native/1` を使用） | セキュリティ最重要コード、クロス検証付き監査 |
| `coherent_static`   | ω · 2 + 3      | Proof    | α 証明書 + 記号的 ε 主張。`\|P\|·\|φ\|` に対して多項式時間。CI ≤ 60 s | 弱コヒーレンス。本番フォールバック |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α 証明書 + 実行時 ε モニタ。トレース有界。CI ≤ 5 min | ハイブリッドコヒーレンス。実行時監視 |
| `coherent`          | ω · 2 + 5      | Proof    | 108.T ブリッジを介した α/ε 双方向チェック。単一指数時間。CI ≤ 30 min | 完全な運用的コヒーレンスを要する安全性最重要コード |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | ゴールを合成問題として扱う。ケイパビリティルータが合成対応アダプタ（SyGuS ベース）へディスパッチ | プログラム合成、ホール補完、不変条件生成 |

**狭義単調性。** ν-順序数は、ラダーが狭義単調になるように固定されています。

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**コヒーレンス三組。** `coherent_*` ファミリは定理 18.T1（運用的コヒーレンス）を実現します。性質 `φ` を持つプログラム `P` に対して、厳格な `coherent` 戦略は静的 α 証明書と双対 `T_108(φ)` に対する実行時 ε モニタの**両方**を検証し、いずれか一方が失敗するか両者が不一致の場合に限り判定を拒否します。多項式版およびトレース有界版は実用的なフォールバックを提供します。標準ライブラリのキャリア型と意味論については [運用的コヒーレンス](./coherence.md) を参照してください。

**`complexity_typed` 戦略。** ゴールを有界算術階層（`core.math.frameworks.bounded_arithmetic` に従う V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）へルーティングします。検証はそのシステムの計算量クラスに応じた*多項式時間*で行われ、弱 AFN-T 結果（定理 137.T）により弱階層内部で L_Abs が実現できないことが保証されます — 有界算術検証は完全算術検証より厳密に弱いものの、扱いやすい性能予算に収まります。

Diakrisis の ν 不変量は可算順序数のレベルに存在します。Verum の `verum_smt::verify_strategy::NuOrdinal` 列挙型は 13 の階層を正確に符号化しているため、CI チェックで戦略ごとの異なるランクをアサートできます。定理レベル座標で使われる完全なカントール標準形エンコーディングについては、[MSFS 座標ページ](msfs-coord.md#2-the-ordinal-type) を参照してください。

**`synthesize` の直交性。** `synthesize` は線形ラダーに対して*様相的に直交*しています。Bool 判定ではなく `(GoalShape, WitnessShape)` ペアを返すため、その ν は固定値ではなく**上界**となります。合成が成功すると、証人戦略の ν へと畳み込まれます（MSFS 定理 4.4 に準拠）。

`--mode` を渡さずに `verum verify` を実行した場合に選択されるのは `proof` であり、引数のない `@verify` はデフォルトで `formal`（完全な SMT 解消）になります。

### ディスパッチの実装箇所 {#where-the-dispatch-lives}

コンパイラが関数上で `@verify(thorough)` を見つけたときの連鎖は次のとおりです。

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   （構造化された `ast_assertions` が渡されたときに `verum_verification::ladder_dispatch::dispatch_via_smt_solver` から呼び出されます。本番コンパイラの検証フェーズはまだ `SmtBackendSwitcher` を直接構築しません）は一時的に `BackendChoice::Portfolio` へ切り替え、対応可能なすべてのバックエンドを並列実行して最初の成功を採用し、呼び出し元のバックエンドを復元します。

`certified` はさらにポートフォリオ実行と `verum_smt::portfolio_executor::solve_cross_validate` を組み合わせます。これは 2 つの直交する検証手法を実行し、両者が食い違った場合にはハードエラーを発生させることで、ソルバやエンコーディングの不一致を受理された定理へ紛れ込ませることなく捕捉します。

### プロジェクトレベルのマッピング {#project-level-mapping}

対応するプロジェクトレベル設定およびモジュールごとの上書きについては、下記の `[verify]` / `[verify.modules."..."]` スキーマを参照してください。

## 戦略の指定 {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

対応する CLI 呼び出し（CLI ドライバモードである `compare`、`cubical`、`dependent` を含む）は次のとおりです。

```bash
verum verify --mode runtime      # 実行時アサーションのみ
verum verify --mode proof        # 完全な SMT（デフォルト）
verum verify --mode thorough     # ポートフォリオ競合 + 必須の停止性／不変条件
verum verify --mode certified    # クロス検証済み + カーネル再検査済みの証明書
verum verify --mode compare      # 実行時と証明を並べて実行
verum verify --mode cubical      # キュービカルタクティク重視の証明
verum verify --mode dependent    # 依存型重視の証明
```

プロジェクトレベルでは、`verum.toml` の `[verify]` セクションでデフォルト値を設定します（注：モジュールごとの `[verify.modules."..."]` 上書きは将来向けのキーとしてマニフェストスキーマによりパースされますが、検証ディスパッチにはまだ組み込まれていません）：

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # .verum/state/smt-stats.json を書き出す
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

戦略ごとのタイムアウト倍率が適用されます：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

## 各戦略の実際の動作 {#what-each-strategy-actually-does}

### `runtime` {#runtime}

篩型は `assert` 呼び出しになり、`ensures` 節は return 後のチェックになります。失敗すると現在のタスクがパニックします。迅速な反復開発に有用です。

### `static` {#static}

- **データフロー**: 制御フローによって型を狭めます。`if x > 0 { ... }` は分岐内部で `x` を強化します。
- **CBGR（ケイパビリティ付き世代参照）**: 世代チェック省略、エスケープ解析、参照ティア昇格（**[cbgr internals](/ja/docs/architecture/cbgr-internals#compile-time-analysis-suite)** で文書化）。
- **篩型付け**: 述語は部分型付け規則によって検査され、高速パスではソルバ呼び出しを行いません。

### `formal` {#formal}

篩や契約を構文的に解消できない場合、コンパイラはそれを SMT-LIB に変換し、**ケイパビリティルータ**（**[SMT ルーティング](/ja/docs/verification/smt-routing)** を参照）を通じてディスパッチします。ルータは検証義務に含まれる理論の組み合わせに基づいてアダプタを選択します。

結果は SMT-LIB フィンガープリントをキーとしてキャッシュされるため、関数やその依存先が変更されない限り証明は有効なまま保たれます。コンパイル時間は*新しい*検証義務の数に比例して線形にスケールします。

### `proof` {#proof}

純粋に自動的な SMT 解消を超えた帰納法や構造化されたステップをサポートし、証明カーネルによって検査される明示的なユーザー提供の `proof { … }` / `proof by …` タクティクブロックを使用します。

### `fast` {#fast}

`formal` と同様ですが、ソルバのタイムアウトが基本値の 30% に短縮され、非自明な戦略（ポートフォリオ、証明抽出）はスキップされます。数百ミリ秒以上を要するゴールは、ビルドをブロックするのではなく「unknown」として返されます。

### `thorough` {#thorough}

利用可能な戦略 — 直接 SMT、量化子ヒント付き SMT、証明探索、合同閉包 — を並列に競合させ、最初の成功を採用するとともに、必須の `decreases`、`invariant`、`frame` 仕様を強制します。タイムアウトは基本値の 2× です。

### `reliable` {#reliable}

`thorough` を実行し、独立したソルバアダプタが `unsat` で合意することを要求します。バックエンド間に不一致がある場合は、一方を暗黙に採用するのではなく `unknown` となります。

### `certified` {#certified}

`reliable` に加えて直交する検証手法（`solve_cross_validate`）によるクロス検証とカーネル形成チェックを実行します。2 つのパイプライン間で不一致が生じた場合はハードなビルドエラーになります。閉じたネイティブ証明項は `verum check-proof`（`.vproof`）およびポータブルな `verum-native/1` チェッカーで検査されます。なお、`verum export` は `typed-ir` と `owl2-fs` をサポートし、外部証明支援系形式（Lean、Coq、Agda、Dedukti、Metamath）は出力を書き込む前に終了コード `106` で拒否します — [証明のエクスポート](./proof-export.md) を参照してください。

### `synthesize` {#synthesize}

ゴールを*合成問題*として扱います。仕様が与えられたとき、それを満たす項（関数本体、証人、タクティク）を生成します。証明義務を埋めたり、契約に対するコードのスタブを生成したりするのに有用です。

## 証明義務 {#proof-obligations}

コンパイラが義務を構文的に解消できない場合、次のような形式の検証義務を生成します。

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

この検証義務はケイパビリティルータを通じてディスパッチされ、選択された戦略に応じて単一アダプタ、ポートフォリオ実行器、またはタクティク評価器へ渡されます。

## テレメトリと統計 {#telemetry-and-stats}

テレメトリは `[verify] enable_telemetry` によってオプトアウト可能です。検証に触れたビルドの後には次を実行できます。

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # 機械可読形式
$ verum smt-stats --reset       # 出力後にクリア
```

`[verify] persist_stats = true`（デフォルト）の場合、統計は `.verum/state/smt-stats.json` に永続化されます。

## フレームワーク公理 — 信頼境界の可視化 {#framework-axioms-making-trusted-boundaries-visible}

すべての定理を第一原理から再証明できるわけではなく、そうすべきとも限りません。Lurie の Higher Topos Theory、Schreiber の Differential Cohesion、Connes の再構成定理、単調量子計量の Petz 分類、Arnold–Mather のカタストロフィー標準形、Baez–Dolan の三圏コヒーレンスなど、既存の数学体系に由来する結果もあります。Verum では、境界を完全に明示したままこれらの結果を公理として*要請*できます。

### フレームワーク公理の宣言 {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` は型付けられた属性です。識別子は短い機械可読なフレームワーク名（規約として `core/math/frameworks/<name>.vr` 配下のファイルに対応）であり、出典文字列は要請している特定の結果への自由形式かつ人間可読な参照です。

### 信頼境界の列挙 {#enumerating-the-trusted-boundary}

証明コーパスを受理する前には、あらゆる外部査読者がそのコーパスが依存している信頼済み結果の正確な集合を確認したいと考えます。Verum は求めに応じてその集合を出力します。

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

不正な形式の `@framework(...)` 属性（引数の形状が誤っている場合）があるとコマンドは非ゼロで終了するため、CI で「隠れた公理がないこと」をゲートできます。

### 階層化された定理タグ {#stratified-theorem-tags}

厳密な定理、フレームワーク条件付き定理、および階層化された定理を区別するコーパス（Unitary Holonomic Monism の形式化がその典型例です）では、各公理の理由を `@framework` 行に記し、`verum audit --framework-axioms` の出力を正規の監査証跡として用いるのが規約です — あらゆる定理の信頼基盤が、単純なファイル grep 一発で確認できます。

## 信頼カーネル — `verum_kernel` {#the-trusted-kernel-verumkernel}

上記のすべての証明機構（`verum_types` におけるエラボレーション、`verum_verification` におけるタクティク、`verum_smt` における SMT ディスパッチ、キュービカル NbE、フレームワーク公理レジストリ）は、**明示的な型付き計算体系**で証明項を生成します。1 人の査読者 / 単一セッションの監査予算に収まるように設計された独立クレート `verum_kernel` が、**唯一の信頼チェッカー**です。カーネルが項を受理すればその定理は証明されたとみなされ、拒否すれば後続のどのパスもそれを救済できません。

カーネルは次の 3 つのエントリポイントを公開しています。

| エントリポイント    | 役割 |
|---------------------|------|
| `infer`             | `CoreTerm` と公理レジストリを受け取り、その項の推論された型または型付きの `KernelError` を返す。 |
| `verify_full`       | `CoreTerm` と*期待される*型を受け取り、`infer` が期待される型と一致することを確認する。 |
| `replay_smt_cert`   | `SmtCertificate` エンベロープ（スキーマバージョン、既知のバックエンド、非空トレース、規則タグ、検証義務ハッシュ）を検証したうえで、不透明なソルバトレースはカーネル内で独立に再構築または信頼されないため `Err(KernelError.UnsupportedSmtCertificate)` を返す。（`replay_smt_cert_with_obligation` は `replay_smt_cert` を呼び出す前に、期待される検証義務ハッシュを追加で検証する。） |

いずれも型付けコンテキストと公理レジストリを読み取り専用入力として受け取ります。

この境界から次の 2 つの境界特性が直接導かれます。

1. **SMT 証明書はカーネルによって信頼されない。** `replay_smt_cert` はエンベロープ検査の後に不透明なソルバトレースを無条件で `Err(KernelError.UnsupportedSmtCertificate)` で拒否するため、SMT の結果が黙ってカーネル検査済みの証明項へと変換されることはありません。SMT のみで解消される検証義務（`fast`、`formal`、`thorough`、`reliable`、および SMT バックエンドによる `certified` 検査）は SMT ソルバおよび変換パイプラインへの信頼を保持します。独立したカーネル受理には、`infer` と `verify_full` で検査される閉じたネイティブ証明項（`.vproof` / `verum-native/1`）が必要です。

2. **タクティクは TCB の外部にある。** `CoreTerm` を構築するすべてのタクティクは、型検査のためにその項をカーネルへ提出します。バグのあるタクティクは構築に失敗するか不正な型の項を構築することはあっても、不正な型の導出を `verum_kernel` に受理させることは決してできません。

したがって、ネイティブ証明項検証における明示的な信頼計算基盤は次のとおりです。

- ホストコンパイラとそのリンク済み依存関係（不可避）、
- `verum_kernel::{check, infer, verify_full}` ループとそのサブルーチン（`substitute`、`structural_eq`、宇宙規則）、および
- `AxiomRegistry::register` を介して登録された公理（それぞれが `FrameworkId` 帰属を保持する）。

ネイティブ `CoreTerm` ではなく SMT によって解消された検証義務については、SMT ソルババックエンドおよび `verum_smt::translate` 変換パスがそれらの検証義務に対する信頼境界の一部となります。信頼境界の完全な内訳については [アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel) を参照してください。

## ラダーを登る {#moving-up-the-ladder}

一斉切り替え（flag-day）は不要で、関数単位で独立してアップグレードできます。

1. `@verify(runtime)` で記述する。
2. 不変条件を注釈する。コンパイラは `@verify(static)` で何が証明できたかを報告する。
3. 関心のある不変条件に対して `ensures` / 篩型を記入し、`@verify(formal)` を追加する。
4. 証明が難しい不変条件については、`@verify(thorough)` または `@verify(reliable)` へエスカレートする。
5. 最重要の 0.01% にはクロス検証チェックのために `@verify(certified)` を使用し、閉じたネイティブ証明項を `verum check-proof` で再検査し、`verum audit` で仮定を監査する。

## `core.verify` 標準ライブラリサーフェス {#the-core-verify-stdlib-surface}

自身の検証姿勢について推論する必要があるライブラリコードは、`core.verify` 配下に公開されている内部ポリシー型のユーザー向けミラーを使用します。

| モジュール                  | サーフェス                                                                                |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` 戦略](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` ポリシーディスパッチ |
| `core.verify.certificate`   | `CertificateSummary`（`verum_kernel::SmtCertificate` エンベロープフィールドの読み取り専用ビュー）+ `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert` プロトコル、`CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`、`RoundTripWitness`、`IdentityCoherenceCert`、および `verify_alpha_epsilon_correspondence`（[運用的コヒーレンス](./coherence.md)を参照） |

`core.verify` 配下のメタ理論的検証モジュール（`kernel_soundness`、`kernel_v0`、`kernel_self_soundness`、`codegen_soundness`、`separation_soundness`）は、`core.verify.*` アンブレラで再エクスポートされるのではなく、修飾パスでマウントされます。

コンパイラが強制するのと同じ「証明またはフォールバック」の意味論を求める呼び出し元は、`evaluate_attempt(level, attempt) -> outcome` を経由します。結果表は次のとおりです。

| レベル  | `Proven`    | `Failed(r)`                | `Unattempted`                |
|---------|-------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| `Fast` およびコヒーレントモードを含む他のすべての戦略 | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

ソース API とコンパイラはすべての戦略でこのポリシーを使用します。`allows_runtime_fallback` は `Runtime` と `Static` のみで true になり、順序数ランクだけでフォールバックが決まるわけではありません。`Failed(r)` はその理由を保持し、`Unattempted` は試行欠落の診断を生成します。`evaluate_attempt` を呼び出すと渡された結果が判定結果へ写像されますが、ソルバの実行や証明の確立は行いません。

実際の証明書の構築はカーネル側に留められています。`CertificateSummary` は検査専用ビューであるため、ユーザーコードがトレースバイトを偽造することはできません。エンベロープは `schema_version` フィールドと診断コンテキスト用の自由形式 `metadata` キー・バリューリストを持ち、`validate_schema` はカーネルの現在の `CERTIFICATE_SCHEMA_VERSION` を超えるバージョンの証明書をすべて拒否します。

## 関連項目 {#see-also}

- **[篩リフレクション](/ja/docs/verification/refinement-reflection)**
  — 反射された述語をソルバから利用可能にする仕組み。
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — 利用可能な SMT バックエンドの中からケイパビリティルータが選択する方法。
- **[契約](/ja/docs/verification/contracts)** — `requires`、`ensures`、`invariant`。
- **[証明](/ja/docs/verification/proofs)** — タクティク DSL。
- **[キュービカルと HoTT](/ja/docs/verification/cubical-hott)** — 高階等式推論。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml#verify-formal-verification)**
  — 完全な `[verify]` スキーマ。
- **[アーキテクチャ → 検証パイプライン](/ja/docs/architecture/verification-pipeline)**
  — ソルバ側の内部構造。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/verification-pipeline#trusted-kernel)**
  — 名前付き検査パスおよびポータブル検査パス、その信頼境界、および現在のカバレッジ限界。
