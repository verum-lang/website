---
sidebar_position: 12
title: 証明ドラフティング
description: "Verum ドキュメント：証明ドラフティング。"
locale: "ja"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/ja/docs/tooling/proof-drafting"
---

# `verum proof-draft` — 摩擦ゼロの証明ドラフティング {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` は、Verum の**ランク付きタクティック提案エンジン**に対する IDE / REPL / CI 向けインターフェースです。定理名、フォーカスされたゴールの説明、および利用可能な補題の一覧を与えると、根拠（rationale）・スコア・カテゴリを伴った次ステップのタクティック提案をランク順に出力します。これは、未解決の証明ゴールにカーソルを合わせたときに IDE が表示するデータそのものです。

## クイックスタート {#quick-start}

`verum proof-draft` にそのまま渡せる未解決ゴールを備えた、有界な補題と定理を含む実行可能なファイルです。

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## メンタルモデル {#mental-model}

フォーカスされた証明状態は次の要素を持ちます。

- **ゴール（goal）** — 今まさに証明しようとしている命題。
- **定理名（theorem name）** — 証明本体の所有者であり、診断情報の帰属に使用されます。
- スコープ内の**利用可能な補題（available lemmas）**の集合。各補題は名前、シグネチャ、系統（`core` / `corpus` / プロジェクトローカル）を持ちます。

提案エンジンはこの状態をランク付きの**提案（suggestions）**リストへと射影します。各提案は次の項目を持ちます。

- `snippet` — そのまま挿入できるタクティック呼び出し（例：`apply succ_pos`）。
- `rationale` — 1 行の根拠説明。
- `score` — `[0, 1]` の範囲の尤度。
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`。

CLI はトランスポート層として機能し、エディタやビルドスクリプト、シェルから呼び出して構造化出力を読み取ります。同じ提案は IDE のホバーパネル、コードアクション一覧、補完候補にも表示されます。

## サブコマンド {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

`--lemma` フラグは複数回指定でき、複数要素の区切り文字として `:::` を使用します（識別子、型、および一般的なシェルメタ文字との衝突を避けるために選ばれています）。

```text
--lemma name:::signature[:::lineage]

  name      — 安定した識別子（`apply name` で引用する名前）
  signature — 整形表示された型 / 命題の文字列表現
  lineage   — 出自タグ。省略時のデフォルトは "corpus"
```

実行例：

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` はランク付きリストの上限件数を指定します（デフォルトは 5）。`--format json` は IDE 統合に適した構造化ペイロードを出力します。

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## ランキングコントラクト {#ranking-contract}

デフォルトのエンジンは次の 3 つのルールに従います。

1. **直接単一化が最優先。** 結論がゴールと構造的に一致する補題はスコア 1.0 となり、1 位にランク付けされます。
2. **Π 型のゴールには `intro` を提示。** ゴールが限量子または含意である場合、エンジンは対応するナビゲーションステップ（`intro h`、`witness e` など）をスコア ≥ 0.6 で提示します。
3. **常にフォールバックを提示。** 直接一致するものがなくても、ユーザーに空のリストを返さないよう、エンジンはフォールバックのタクティック候補（スコア 0.20 で `apply auto;`、0.18 で `apply lia;`、0.16 で `apply decide;`）を出力します。

スコア 0 の提案は除外されます。シグネチャがゴールと構造的要素を一切共有しない補題は破棄されます（`apply unrelated_lemma;` のようなノイズが出ないようにするためです）。

## 検証コントラクト — `verum proof-draft` {#validation-contract}

ハンドラは入力を事前に検証し、対処可能なエラーを返します。

| ルール | エラーメッセージ |
|---|---|
| `--theorem` が空 | `--theorem must be non-empty` |
| `--goal` が空 | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` が `plain` / `json` でない | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` の書式不正（`:::` がない） | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` の `name` が空 | `--lemma name component must be non-empty` |
| `--lemma` の `signature` が空 | `--lemma signature component must be non-empty` |

いずれのルール違反でも非ゼロの終了コードを返すため、CI パイプラインはこのコントラクトに依拠できます。

## 一般的な IDE 統合 {#typical-ide-integration}

任意のエディタの「提案を表示」フックから呼び出されるシンプルなシェルの例です。

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

IDE ごとのキャッシュ管理は呼び出し側の責任であり、CLI 自体はステートレスです。

## 証明での提案の利用 {#using-suggestions-in-your-proofs}

IDE がランク付きリストを返したときの自然なワークフローは、最上位の提案を未完成の証明本体に適用して繰り返すことです。

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // 提案 #1: apply succ_pos;
        apply succ_pos
    };
```

提案 #1 でゴールが閉じない場合、エンジンは**元の**状態に対して動作しているため、部分的な証明が生成した新しいゴールに対して `verum proof-draft` を再実行します。ほとんどの IDE 統合ではキー入力のたびに自動更新されます。

## カスタム提案エンジンの合成 {#composing-custom-suggestion-engines}

`verum proof-draft` CLI は `DefaultSuggestionEngine` を実行します。ライブラリや IDE 統合では、提案アダプタやレジストリ検索のあいまい一致マッチャーといった追加の `verum_verification::proof_drafting::SuggestionEngine` バックエンドを実装・合成し、それぞれの `Suggestion` リストを統合してスコア順に再ランク付けしたうえでユーザーに提示できます。

## 相互参照 {#cross-references}

- **[タクティックカタログ](/ja/docs/tooling/tactic-catalogue)** — すべての提案の土台となる基盤コンビネータの仕様です。
- **[証明修復](/ja/docs/tooling/proof-repair)** — ゴールが*失敗*したときに、修復エンジンにランク付きの構造化修正案を問い合わせます。
- **[検証 → タクティック DSL](/ja/docs/verification/tactic-dsl)** — 提案がコンパイルされる先の証明スクリプト構文です。
- **[検証 → 証明](/ja/docs/verification/proofs)** — 証明本体の完全な文法と実行モデルです。
