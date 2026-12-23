---
sidebar_position: 13
title: "CLI ワークフロー"
description: "Verum ドキュメント: CLI ワークフロー。"
locale: "ja"
canonicalId: "verification/cli-workflow"
canonicalSha256: "a73a2b4987d92038"
slug: "/ja/docs/verification/cli-workflow"
---

# CLI ワークフロー {#cli-workflow}

> このセクションで説明されているすべての検証機能は、コマンドラインから呼び出せます。このページは唯一の参照リファレンスであり、すべてのフラグ、すべてのサブコマンド、そしてそれらの間の相互作用を網羅しています。

Verum CLI を初めて使う場合は、まず [ツール → CLI](../tooling/cli.md) でコマンド全体像を確認してください。このページは `verum` の実行方法を知っていることを前提とし、**検証サブセット**に焦点を当てます。

---

## 1. コマンド概要 {#1-command-overview}

検証に関わる CLI エントリポイントは以下の通りです：

| コマンド | 目的 | 本ページで扱うか |
|---|---|---|
| `verum check` | 型検査のみ（コード生成なし、オプションで篩検査）。 | §2 |
| `verum verify` | 完全な検証；主力コマンド。 | §3, §4 |
| `verum analyze` | 静的解析スイート（エスケープ、コンテキスト、篩カバレッジ）。 | §5 |
| `verum smt-stats` | セッション統計キャッシュからのテレメトリ出力。 | §6 |
| `verum smt-info` | SMT バックエンドのリンク状況／バージョン／機能レポート。 | §7 |
| `verum audit` | 信頼境界の列挙（フレームワーク公理、admit、カーネル規則）。 | §8 |
| `verum extract` | 構成的証明からの Curry-Howard プログラム抽出（Verum/OCaml/Lean/Coq 向け）。 | [プログラム抽出](./program-extraction.md) |
| `verum export` | 外部証明器（Lean / Coq / Dedukti / Metamath）への証明証明書エクスポート。 | [証明エクスポート](./proof-export.md) |

このドキュメントに記載されているすべてのフラグ、サブコマンド、出力形式は、リリースされている CLI サーフェスの一部です。

---

## 2. `verum check` — オプションの篩検査を伴う型検査 {#2-verum-check-type-check-with-optional-refinement}

```bash
verum check [FILE] [OPTIONS]
```

### フラグ {#flags}

| フラグ | デフォルト | 効果 |
|--------|------------|------|
| `--workspace` | オフ | ワークスペース内のすべての cog を検査します。 |
| `--parse-only` | オフ | 型検査を行わず構文解析のみを実行します。 |
| `--no-refinement` | オフ | 篩型検査を無効にします（`[types].refinement` を上書き）。 |
| `--verbose` | オフ | モジュールごとの所要時間と診断詳細を出力します。 |

`verum check` は `--strict` および `--no-stdlib` を受け付けません。完全な検証パイプラインを実行するには `verum verify` を使用してください。

### 終了コード {#exit-codes}

| コード | 意味 |
|--------|------|
| 0 | 型検査に合格しました。 |
| 1 | 構文エラーまたは型エラー。 |

`check` は完全な形式検証パイプラインを省略するため `verify` よりはるかに高速です。高速な CI ループで使用し、証明義務を解消する際には `verum verify` を実行してください。

---

## 3. `verum verify` — 主力検証コマンド {#3-verum-verify-flagship-verification}

```bash
verum verify [FILE] [OPTIONS]
```

`FILE` にソースファイルを 1 つ指定します。省略すると、現在のディレクトリのプロジェクトを検証します。

### モードフラグ（レイヤー 1: `VerificationLevel`） {#mode-flags-layer-1-verificationlevel}

| フラグ | 対応先 | 意味 |
|---|---|---|
| `--mode runtime` | `Runtime` | SMT なし；実行時アサーションをコンパイルします。（通常は `check` の方が適しています。） |
| `--mode static` | `Static`（デフォルト） | SMT；証明不能な証明義務があればビルドを失敗させます。 |
| `--mode proof` | `Proof` | SMT ＋ カーネルリプレイ；`target/proofs/` に証明書を出力します。 |
| `--mode cubical` | cubical カーネル規則 | パス型推論のための HComp / Transp / Glue / PathTy カーネル規則を有効化します。 |
| `--mode dependent` | Π/Σ タクティク | Π / Σ / 帰納型に対する依存型タクティクを有効化します。 |

### 戦略フラグ（レイヤー 2: `VerifyStrategy`） {#strategy-flags-layer-2-verifystrategy}

:::caution{title="`verum verify` には `--strategy` フラグはありません"}
`verum verify` は `--mode`（`runtime` / `static` / `proof` / `cubical` / `dependent`）、`--solver`、`--timeout`、`--budget`、および `--ladder` を通じて検証動作を選択します（`--strategy` を渡すと予期しない引数のエラーになります）。下記の戦略名は、宣言ごとの `@verify(...)` 属性または `verum build --verify <STRATEGY>` で指定します。
:::

| 属性 | 対応先 | タイムアウト | 追加事項 |
|---|---|---|---|
| `@verify(fast)` | `Fast` | 3 s | 静的エンコーディングのみ。 |
| `@verify(static)`（デフォルト） | `Static` | 30 s | 単一ソルバー呼び出し。 |
| `@verify(formal)` | `Formal` | 60 s | 完全なタクティクライブラリ。 |
| `@verify(thorough)` | `Thorough` | 300 s | ソルバーアダプタ間のポートフォリオ競争。 |
| `@verify(certified)` | `Certified` | 300 s | ポートフォリオ ＋ 証明リプレイ ＋ クロスバリデーション。 |
| `@verify(synthesize)` | `Synthesize` | 600 s | SyGuS 本体合成（証明義務内に `synth-fun` が必要）。 |

### ソルバー選択 {#solver-selection}

| フラグ | 意味 |
|---|---|
| `--solver auto` | ケーパビリティルーターが決定します（デフォルト）。 |
| `--solver portfolio` | 検証戦略間の並列競争を行い、最初に `unsat` を返したものを採用します。 |
| `--solver capability` | 明示的なケーパビリティルーター呼び出し（診断用）。 |

### タイムアウトとバジェット {#timeout-and-budget}

| フラグ | 意味 |
|---|---|
| `--timeout 60` | 証明義務ごとのタイムアウト（秒）。戦略のデフォルトを上書きします。 |
| `--budget 5m` | プロジェクトの時間枠を `120s`、`2m`、`1h`、または秒数で指定します。`FILE` を指定した場合は警告が表示され、時間枠は適用されません。 |

プロジェクトのディレクトリで `verum verify --budget 5m` を実行します。実行中の問い合わせは時間枠を超えて続く場合があります。個々の問い合わせの制限時間は `--timeout` で指定します。

### 反例 {#counterexamples}

[反例](./counterexamples.md) も参照してください。反例レポートは失敗した検証義務に対して自動的に実行され、`verum.toml` の `[verify]` で設定できます。`verum verify` は個別の `--counterexample` や `--minimize-timeout` CLI フラグを公開していません。生のソルバークエリを確認するには `--dump-smt <DIR>` または `--solver-protocol` を使用してください。

### プロファイリング {#profiling}

| フラグ | 意味 |
|---|---|
| `--profile` | 解析、証明の準備、検証にかかった時間をそれぞれ表示します。 |
| `--show-cost` | 証明義務ごとの理論分類コストを出力します。（単数形 — `--show-costs` は拒否されます。） |
| `--profile-obligation` | `--profile` を有効にし、失敗した検査も含めて所要時間の長い順に最大 10 件を表示します。 |
| `--export PATH` | `--profile` を有効にし、レポートを JSON で保存します。単一ファイルの例は `verum verify src/main.vr --export report.json` です。 |

### エクスポート {#export}

| フラグ | 意味 |
|---|---|
| `verum export --to lean -o PATH` | Lean 4 ステートメントのみの証明書（`axiom` / `theorem … := sorry`）。 |
| `verum export --to coq -o PATH` | Coq ステートメントのみの証明書（`Axiom` / `Theorem … Admitted.`）。 |
| `verum export --to dedukti -o PATH` | 中立交換形式 `name : type.` ステートメント。 |
| `verum export --to metamath -o PATH` | Metamath `$a` / `$p … $= ? $.` スキャフォールド。 |
| `verum export-proofs --to FMT` | `verum export --to FMT` のエイリアス。 |

ツール横断の再検証は `cert-interop.yml` GitHub Actions ワークフローを通じて毎週実行され、4 つの形式すべてをエクスポートして `lean4` / `coqc` / `dkcheck` / `mmverify.py` にパイプし、Markdown マトリックスサマリーを投稿します。

### 比較モードと対話モード {#comparison-and-interactive-modes}

| フラグ | 意味 |
|---|---|
| `--compare-modes` | Fast/Static/Formal/Thorough を並べて実行し、差分を報告します。 |
| `--interactive` | 最初の失敗後に REPL に入ります。コマンド一覧は `help` で確認できます。 |

### ラダーディスパッチ (`--ladder`) {#ladder-dispatch-ladder}

プロジェクト内のすべての `@verify(strategy)` 注釈を、型付き 13 戦略ラダーディスパッチャ（`verum_verification::ladder_dispatch::DefaultLadderDispatcher`）経由でルーティングします。

| フラグ | 意味 |
|---|---|
| `--ladder` | 標準の verify を短絡し、定理ごとのラダー判定を出力します。 |
| `--ladder-format plain\|json` | 出力形式（デフォルト `plain`）。 |

定理ごとの判定結果：

- **Closed** — 要求された戦略でカーネルが承認しました。
- **Open** — カーネルが拒否しました；具体的な失敗理由が示されます。
- **DispatchPending** — 戦略は注釈されていますが、V0 ディスパッチャにはまだバックエンドがありません（助言的；非致命的終了）。
- **Timeout** — 戦略がバジェットでタイムアウトしました（ハード失敗）。

終了コードが非ゼロになるのは Open / Timeout の場合のみです — 現在のフレームワーク整備途上にある 11 の戦略（Fast、Formal、Proof、Thorough、Reliable、Certified、CoherentStatic、CoherentRuntime、Coherent、ComplexityTyped、Synthesize）では DispatchPending となるのが想定通りです。V0 でエンドツーエンドに実装されているのは Runtime + Static のみであり、型付き承認コントラクトが現在のラダーから得られる機能です。

プレーン出力：

```
Ladder dispatch — per-theorem @verify(strategy) verdicts

  Theorem / lemma / corollary       Strategy            Verdict             Detail
  ─────────────────────────────────  ──────────────────  ──────────────────  ────────────────────
  ring_add_comm                      formal              dispatch_pending    V1: portfolio SMT
  cbgr_check_runtime                 runtime             closed              runtime-assertion: cbgr_check_runtime (CBGR check fires at call site) (0ms)

  Verdict totals:
    closed              2
    open                0
    dispatch_pending    8
    timeout             0
    total              10

  Files: 14 scanned, 14 parsed, 0 skipped
```

JSON 形式：

```json
{
  "schema_version": 1,
  "theorem_count": 10,
  "totals": { "closed": 2, "open": 0, "dispatch_pending": 8, "timeout": 0 },
  "files": { "scanned": 14, "parsed": 14, "skipped": 0 },
  "theorems": [
    { "kind": "theorem", "name": "ring_add_comm",
      "file": "src/algebra.vr", "strategy": "formal",
      "verdict": "dispatch_pending",
      "detail": "V1: portfolio SMT via verum_smt::backend_switcher" }
  ]
}
```

ν 単調性不変条件（単調バックボーンに沿って、`Implemented` な戦略が下方閉じた始切片をなすこと）は、監査時に `verum_verification::ladder_dispatch::verify_monotonicity` を通じて強制されます。

### クロージャキャッシュによる増分検証 (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

定理単位の判定キャッシュです。クロージャハッシュと Ok 判定がすでにキャッシュされている定理の証明は、SMT やカーネルの再検証を呼び出さずにスキップされます。

| フラグ | 意味 |
|---|---|
| `--closure-cache` | キャッシュを有効化します（デフォルトは off）。 |
| `--closure-cache-root PATH` | デフォルトの `<input.parent>/target/.verum_cache/closure-hashes/` を上書きします。`--closure-cache` を含意します。 |

verify 実行のサマリー行にはヒット／ミスのテレメトリが含まれます：

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

キャッシュキーには `verum_kernel::VVA_VERSION` が含まれるため、カーネル規則を変更するとキャッシュされたすべてのエントリが無条件に無効化されます。完全なリファレンス（ストレージレイアウト、JSON スキーマ、分散 CI パターン、トレイトサーフェス）については **[ツール → 増分キャッシュ](/ja/docs/tooling/incremental-cache)** を参照してください。

### デバッグフラグ {#debug-flags}

| フラグ | 意味 |
|---|---|
| `--dump-smt DIR` | すべてのソルバークエリを `DIR/<prefix>-<NNNNN>.smt2` としてダンプします。 |
| `--check-smt-formula FILE` | 生の SMT-LIB 2 ファイルを現在のソルバーで再検査します — Verum パイプラインを短絡します。 |
| `--solver-protocol` | `[→]`/`[←]` プレフィックス付きのソルバーコマンドと判定を stderr にストリーミングします。 |
| `--lsp-mode` | 1 行につき 1 つの JSON 診断を stdout に出力します（LSP 消費用）。 |
| `--profile-obligation` | メインプロファイルレポート配下に証明義務ごとのタイミング内訳を出力します。 |
| `--diff GIT_REF` | `GIT_REF` 以降に変更された `.vr` ファイルに検証を限定します。 |
| `--interactive-tactic` | プログラム全体の REPL ではなく、ゴール単位のタクティクコンソールに入ります。 |
| `--verify-profile NAME` | `verum.toml` の `[verify.profiles.<name>]` ブロックを適用します。 |
| `--smt-proof-preference` | 優先する証明証明書形式（`verum-native \| canonical \| alethe`、デフォルトは `verum-native`）。 |

3 つの SMT デバッグフラグは、ソルバーバックエンドが `assert` / `check_sat` 境界で消費する環境変数サイドチャネル（`VERUM_DUMP_SMT_DIR`、`VERUM_SOLVER_PROTOCOL`）と連動します。`VERUM_LSP_MODE=1` は CLI 以外の呼び出し元向けの `--lsp-mode` 相当の環境変数です。

### 終了コード {#exit-codes-1}

| コード | 意味 |
|---|---|
| 0 | すべての証明義務を解決（または設定されている場合、すべての失敗が実行時へソフトフォールバック）。 |
| 1 | 型エラー。 |
| 2 | 少なくとも 1 つの証明義務が失敗（エラーレベルポリシー）。 |
| 3 | バジェット超過。 |
| 4 | ソルバーのクラッシュ／バックエンド利用不可。 |

---

## 4. 典型的な呼び出し例 {#4-typical-invocations}

### 4.1 CI 高速ループ {#4-1-ci-fast-loop}

```bash
verum check
```

型検査のみを行い、篩に対してのみ各 3 秒のタイムアウトで SMT を呼び出します。

### 4.2 コミット前完全証明 {#4-2-pre-commit-full-proof}

```bash
verum verify src/main.vr --timeout 60 --profile-obligation --export verify-ci.json
```

レポートの出力先にはソースファイルと異なるパスを指定してください。証明に失敗しても JSON が出力される場合があります。終了コードと各結果の `status` を確認してください。

### 4.3 リリース品質の認証 {#4-3-release-grade-certification}

```bash
verum verify --mode proof \
             --budget 30m \
             --profile --show-cost
verum export-proofs --to lean --output target/lean/export.lean
```

完全なカーネルリプレイ、ポートフォリオ競争、クロスバリデーションを行い、アーカイブ用に証明書を書き出します。バジェット上限付き。

### 4.4 ターゲットを絞ったデバッグ {#4-4-targeted-debug}

```bash
verum verify --mode static \
             core/math/arith.vr::safe_div \
             --interactive
```

単一の証明義務を最大詳細度で検証し、失敗時には対話型エクスプローラへ移行します。

### 4.5 移行監査 {#4-5-migration-audit}

```bash
verum verify --compare-modes core/
```

`core/` 内のすべての証明義務について Fast / Static / Formal / Thorough を実行し、所要時間の差分を報告します — 指定したファイルをどのレベルに固定するか判断するのに有用です。

---

## 5. `verum analyze` — 静的解析スイート {#5-verum-analyze-static-analysis-suite}

```bash
verum analyze [OPTIONS]
```

SMT 検証パスとは独立しており、これらの検査は型付き AST と CBGR（ケイパビリティ付き世代参照）到達可能性グラフ上で実行されます。

| フラグ | デフォルト | 効果 |
|---|---|---|
| `--escape` | on | CBGR（ケイパビリティ付き世代参照）ティア昇格のエスケープ解析。 |
| `--context` | on | コンテキストシステムの使用状況（`using [...]` の欠落、未使用コンテキスト）。 |
| `--refinement` | on | 篩カバレッジ（「どの関数が篩を持ち、どれが持たないか」）。 |
| `--all` | off | すべてのサブ解析を有効化します。 |

`verum analyze` は `--lifetime` および `--json` を受け付けません。

`analyze` は `verify` を補完するものです。`verify` はあなたが書いた内容を証明し、`analyze` はより強い保証を得るために何を書けるかを報告します。

---

## 6. `verum smt-stats` — テレメトリ {#6-verum-smt-stats-telemetry}

```bash
verum smt-stats [OPTIONS]
```

`target/smt_stats.json` にあるセッション統計キャッシュを読み取ります。CI 実行後にどこへ時間がかかったかを確認するのに便利です。

| フラグ | 効果 |
|---|---|
| `--json` | JSON 出力。 |
| `--reset` | キャッシュを消去します。 |

`verum smt-stats` はセッションサマリを直接出力し（オプションで `--json` と `--reset` を指定可能）、`--top` および `--by-theory` は受け付けません。

出力例：

```text
SMT statistics — session 2026-04-24 11:32:17
Total obligations: 4,821
Total time:        18m 42s
Cache hits:        2,314  (48%)

By theory:
    LIA                   1,822   avg 11 ms
    nonlinear arith         412   avg 187 ms
    strings                  83   avg 402 ms
    bitvector               301   avg 9 ms
    arrays + LIA            645   avg 24 ms
    quantifiers (FMF)        89   avg 1,201 ms
    mixed theories          152   avg 88 ms

By strategy lane:
    primary engine      3,945  (82%)   avg 18 ms
    fallback engine       612  (13%)   avg 142 ms
    portfolio             264   (5%)   avg 98 ms

Top 5 slowest:
    1. core/math/real.vr::integral_convergence     12,400 ms
    2. core/math/linalg.vr::eigen_decomp             8,920 ms
    3. ...
```

---

## 7. `verum smt-info` — バックエンド診断 {#7-verum-smt-info-backend-diagnostics}

```bash
verum smt-info [OPTIONS]
```

リンクされているソルバーのバージョン、利用可能な理論、タクティク、およびビルド構成を出力します。

| フラグ | 効果 |
|---|---|
| `--json` | JSON 出力。 |

バグを報告する際はこれを使用してください — ソルバーのバージョンは最も重要なコンテキスト情報です。

---

## 8. `verum audit` — 信頼境界の列挙 {#8-verum-audit-trusted-boundary-enumeration}

```bash
verum audit [OPTIONS]
```

| フラグ | 効果 |
|---|---|
| `--framework-axioms` | 公開 API から到達可能なすべての `@framework` タグ付き公理を一覧表示します。 |
| `--kernel-rules` | 38 個のカーネル推論規則を一覧表示します（監査用）。TCB フラグメント（Var/Univ/Pi/Lam/App/Sigma/Pair/Fst/Snd）が構造的サブリストであり、その上に cubical、refinement、quotient、inductive、SMT/axiom、および Diakrisis 規則が積層されています。カーネルの証明木規則 `KernelRule` を参照してください。 |
| `--proof-honesty` | 自明な義務や未検証の `admit` がないか証明本体を監査します。 |
| `--trust-extension-report` | カーネル健全性ルールごとに `proved`、`discharged-by-framework`、または `admitted` に分類します。 |
| `--dependent-theorems <AXIOM>` | 証明が `<AXIOM>` に推移的に依存するすべての定理を一覧表示します。 |
| `--format {plain,json}` | 出力形式。 |

`verum audit` は `--admits`、`--cone`、および `--since` を受け付けません。

例：

```bash
verum audit --framework-axioms --format json | jq .
```

`core.math` 内で推移的に使用されているすべてのフレームワーク公理を、引用文献とフレームワーク ID 付きで JSON 出力します。サプライチェーンレビューに有用です。

---

## 9. 設定ファイルリファレンス {#9-configuration-file-reference}

プロジェクトルートの `verum.toml` がデフォルト値を設定します。任意の CLI フラグは、ファイル先頭の `@verify(attr = value)` によってファイルレベルで、または宣言上の `@verify(...)` によって宣言レベルで上書きできます。

```toml
[verify]
mode       = "static"
strategy   = "formal"
timeout    = 60
counterexample = "standard"
budget     = "10m"

[verify.profiles.release]
mode       = "proof"
strategy   = "certified"
timeout    = 300
counterexample = "full"
budget     = "30m"
export-proofs = "target/release/proofs/"

[verify.exclude]
paths = [ "tests/fixtures/**" ]
```

`verum verify --verify-profile release` は `release` 上書きブロックを選択し、その上に指定された CLI フラグが個々の設定を上書きします。

---

## 10. 相互運用性 {#10-interoperability}

### 10.1 終了コード規約 {#10-1-exit-code-contract}

すべての `verum verify` / `verum check` 実行は §3 の終了コード規約に従います。CI スクリプトでは、終了コード 1（ユーザーの型エラー、続行不可）、終了コード 2（証明失敗、既知の不安定要因の可能性あり）、終了コード 3（バジェット枯渇、より大きなバジェットで再試行）を区別する必要があります。

### 10.2 JSON スキーマの安定性 {#10-2-json-schema-stability}

`--format json` 出力にはスキーマバージョン（`"schema_version": 1`）があります。`verum audit` は `--format {plain,json}` を受け付け、単体の `--json` は拒否されます。スキーマは安定しており、小さなプロジェクトで `verum audit --format json` を実行することで出力構造を確認できます — `verum verify` 自体には `--json` はありません。統合リファレンスは他のツーリングスキーマとともに `docs/architecture/` 配下にまとめられています。

### 10.3 LSP {#10-3-lsp}

[LSP サーバー](../tooling/lsp.md)はエディタ内診断のために裏側で検証を駆動します。`verum verify` にはまさにその呼び出し元向けの `--lsp-mode` フラグが用意されています。ユーザーは `verum.toml` に触れることなく、エディタ設定で LSP 検証モードを調整できます。

:::caution{title="このページの以前の版では LSP の呼び出しコマンドを次のように記載していました"}
`verify --mode static --strategy fast --counterexample=minimal --json`。
これら 4 つのフラグのうち 3 つはリリース版 `verum verify` には存在しません。存在するのは `--mode` のみです。
:::

---

## 11. トラブルシューティング早見表 {#11-troubleshooting-quick-table}

この表のフラグは CLI で受け付けられます。

| 症状 | 最初に試すこと |
|---|---|
| 「ソルバーがタイムアウトした」 | `--timeout 120` |
| 「ソルバーが unknown を返した」 | `--solver portfolio`（ソルバーアダプタを競争させる） |
| 「反例が最小ではない」 | これを調整するフラグはありません；`--interactive` で手動調査してください |
| 「検証が遅い」 | `--profile-obligation` で最も遅い 10 件を確認し、次に `verum smt-stats` |
| 「ローカルでは証明できるが CI で失敗する」 | 両環境で `verum smt-info` を実行し、ソルバーバージョンの差異を確認する |
| 「失敗診断が難解」 | `--interactive`（または `--interactive-tactic`） |
| 「フレームワーク公理数が増えている」 | `verum audit --framework-axioms` |
| 「`--mode proof` 後に証明書が見当たらない」 | `target/proofs/` が存在することを確認する |

---

## 12. 関連項目 {#12-see-also}

- [段階的検証](./gradual-verification.md) — `VerificationLevel`（`--mode`）と `VerifyStrategy`（`@verify(...)`）の背後にある 2 つのレイヤー。
- [信頼カーネル](./trusted-kernel.md) — `Certified` 戦略が内部で行う処理。
- [SMT ルーティング](./smt-routing.md) — `--solver auto` がどのようにバックエンドを選択するか。
- [反例](./counterexamples.md) — 反例出力の解釈。
- [ツール → CLI](../tooling/cli.md) — Verum CLI サーフェスのその他の機能。
