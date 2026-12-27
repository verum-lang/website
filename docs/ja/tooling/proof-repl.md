---
sidebar_position: 18
title: 証明 REPL
description: "Verum ドキュメント: 証明 REPL。"
locale: "ja"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/ja/docs/tooling/proof-repl"
---

# `verum proof-repl` — ステップごとのフィードバックを備えたライブ証明 REPL {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` は、証明 REPL のステートマシンを非対話的に実行するバッチドライバです。タクティックの適用、undo / redo による操作、ヒントのリクエスト、そして結果の証明木（proof tree）の Graphviz DOT 形式での出力をすべてシェルから実行でき、各ステップで完全なカーネル品質のフィードバックを得られます。

次の 3 つの利用者層を想定して設計されています。

- **数学者**：スクリプトファイル上で一歩ずつ証明を組み立て、決定論的にリプレイしたい場合。
- **IDE / TUI 統合**（自然な本番利用形態）：同じステートマシンを組み込み、ペインとして表示する場合。
- **CI スクリプト**：証明トランスクリプトを回帰テストとして固定したい場合。

## クイックスタート {#quick-start}

`verum proof-repl` でステップ実行できる、小さな算術補題と実行可能なチェックの例です。

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## メンタルモデル {#mental-model}

REPL セッションには次の 3 つの要素があります。

1. **定理**（名前 + フォーカスされた命題）と、カーネルチェッカーが `apply NAME` ステップを検証するために使用する**補題スコープ**。
2. 受理されたタクティックの**履歴スタック** — `apply` が成功するたびにプッシュされます。`undo` は先頭を redo スタックにポップします。`undo` 後に新たに `apply` を実行すると redo スタックはクリアされます。
3. **証明木** — 受理されたステップの有向非巡回グラフ（DAG）であり、Graphviz DOT による可視化に適しています。

すべてのコマンドは、新しい状態のスナップショットとステップ判定（Accepted / 原因付き Rejected / NoOp / Hints / Tree）を含む型付きレスポンスを生成します。拒否されたステップは**状態を変更しません** — LCF のフェイルクローズ（fail-closed）契約が貫徹されます。

バッチ CLI セッション（`DefaultReplSession`）は、`PatternKernelChecker` を通じて各タクティックステップを検証します（標準的なタクティック形式のチェックと、指定された `--lemma` スコープに対する `apply NAME` の解決を行います）。完全な意味論的証明の解決（discharge）は `verum verify` および `verum elaborate-proof` によって実行されます。

## サブコマンドリファレンス {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

一連の REPL コマンドを非対話的に実行します。コマンドはファイル（`--commands`）および／または複数指定可能な `--cmd` フラグから読み込まれ、両方のストリームは CLI 指定順（ファイルが先、次にインライン）に連結されます。

#### コマンドスクリプト構文 {#command-script-syntax}

1 行につき 1 コマンドです。空行と `#` コメントはスキップされます。

| 行 | コマンド |
|---|---|
| `apply <tactic>`（または単体の `<tactic>`） | タクティックを適用します。 |
| `undo` | 最後に受理されたステップを取り消します。 |
| `redo` | 直前に取り消したステップを再適用します。 |
| `status` | 未解決ゴールのスナップショットを表示します。 |
| `show-goals` | `status` と同じ（エイリアス）です。 |
| `show-context` | `status` と同じ（スコープ内の仮定と補題）です。 |
| `visualise`（または `visualize`） | 現在の証明木を DOT 形式で描画します。 |
| `hint` | ランク付けされた次ステップの提案を最大 5 件表示します。 |
| `hint <N>` | 最大 `N` 件の提案を表示します。 |
| `# anything` | コメントであり、スキップされます。 |

キーワードに一致しない素の行は人間工学上の配慮から `apply <line>` として扱われます — `intro` と `apply intro` は等価です。

#### プレーン出力 {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### JSON 出力 {#json-output}

構造化ペイロードは IDE / CI での利用に適しています。

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### 終了コード {#exit-code}

`batch` は**カーネルによる拒否が発生すると**非ゼロで終了します — これは CI 向けの契約であり、以前は Accepted だったトランスクリプトを壊すリグレッションがあればビルドが失敗します。

### `tree` {#tree}

一連の `--apply <STEP>` フラグを適用し、結果の証明木を Graphviz DOT として出力します。概念的にはすべてのコマンドが `apply` で最後に `visualise` を実行する `batch` と同等ですが、トランスクリプトやサマリーを出さず DOT のみを出力します。Graphviz へパイプして利用できます。

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

カーネルによる拒否が発生すると非ゼロで終了します。

## 検証契約 — `verum proof-repl batch` {#validation-contract}

| ルール | エラー |
|---|---|
| `--theorem` が空 | `--theorem must be non-empty` |
| `--goal` が空 | `--goal must be non-empty` |
| `--format` が `plain`/`json` 以外 | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` の形式が不正（`:::` がない） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` の名前またはシグネチャが空 | `--lemma name + signature must be non-empty` |
| タクティックなしの裸の `apply` | `line <N>: apply: tactic must be non-empty` |
| コマンドスクリプトの構文エラー | `line <N>: <error>` |
| `batch` 実行中に拒否が発生 | 非ゼロ終了、``REPL rejected `<tactic>`: <reason>`` |
| `tree` 実行中に拒否が発生 | 非ゼロ終了、``tree: kernel rejected `<tactic>`: <reason>`` |

## 補題スコープ {#lemma-scope}

`--lemma name:::signature[:::lineage]` フラグは **[証明ドラフト（proof-drafting）](/ja/docs/tooling/proof-drafting)** サーフェスと対になっています。スコープ内の各補題は、カーネルチェッカーによって有効な `apply NAME` の対象として認識されます。lineage のデフォルトは `repl` です。

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## 証明木の DOT 形式 {#the-proof-tree-dot-format}

受理された各ステップがノードになり、エッジが後続ステップを連鎖させます。

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

可視化するには `dot -Tsvg` / `dot -Tpng` へパイプします。レンダリングされたグラフは自動論文生成の出力にも埋め込むことができます（**[自動論文ジェネレータ](/ja/docs/tooling/auto-paper)** を参照）。

## CI での利用 {#ci-usage}

証明トランスクリプトを固定しておけば、将来コーパスに加えられた変更の影響を即座に検出できます。

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

カーネルレベルの回帰や `apply` 対象名の変更が発生すると非ゼロで終了し、ビルドを失敗させます。`.repl` ファイルは人間が読める証明スクリプトであるため、差分比較やレビューが容易です。

## メンタルモデルのまとめ {#mental-model-summary}

- REPL セッションは、最初の定理から空のスタックになるまで、1 回に 1 つの `apply` で未解決ゴールスタックを辿ります。
- すべてのコマンドが型付きレスポンス（Accepted / Rejected / Undone / Redone / NoOp / Hints / Tree / Status / Error）を返します。
- redo を備えた履歴スタックにより、誤ったステップを取り消して別の手を試す対話的な探索が低コストで行えます。
- 証明木は受理されたすべてのステップを可視化およびドキュメント化のために記録します。
- `batch` は非対話型ドライバであり、対話型 TUI は同じステートマシンを利用する別のコンシューマです。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — すべてのタクティックが準拠すべきコンビネータサーフェスです。
- **[証明ドラフト](/ja/docs/tooling/proof-drafting)** — ゴールで行き詰まったとき、REPL の `hint` コマンドはこれと同じ提案エンジンを利用します。
- **[証明修復](/ja/docs/tooling/proof-repair)** — ステップが失敗したとき、修復エンジンがランク付けされた構造化修正案を生成します。
- **[LLM タクティックプロトコル](/ja/docs/tooling/llm-tactic)** — LLM がタクティックを提案できるようにする LCF スタイルのフェイルクローズループです。REPL のカーネルチェッカーと同じサーフェスを使用しています。
- **[自動論文ジェネレータ](/ja/docs/tooling/auto-paper)** — レンダリングされる各定理に論文ドラフト用の証明木（DOT）を埋め込むことができます。
