---
id: "page:/ja/blog/ai-agents-tests-and-proofs"
slug: "/ja/blog/ai-agents-tests-and-proofs"
title: "全入力でテストを通る AI の修正案をどうレビューするか"
description: "分岐条件を変えても 8 つのアサーションはすべて成功します。逆にアサーションを 1 つだけ誤ったものに変えても、証明は通ります。Verum で両方の結果を再現します。"
publishedAt: "2026-10-28"
authors: ["Verum Team"]
tags: ["ai-agents", "testing", "contracts", "verification"]
locale: "ja"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "07b16a8cf9907e44"
---

# 全入力でテストを通る AI の修正案をどうレビューするか {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum エンジニアリングブログ](/ja/blog) · 3 / 3 · *2026-10-28 公開 · Verum Team*

コーディングエージェントと一緒に、コードレビューの練習をしてみましょう。`if ready && requested` を `if requested` に単純化しても安全か、エージェントに尋ねてみてください。変更してよさそうな理由はすぐに思いつきます。補助関数が戻り値を計算するときにすでに `ready` を調べていますし、テストは 3 つの真偽値の組み合わせを網羅しています。

次の例では、変更後のプログラムで確かに 8 つのアサーションがすべて成功します。ところが検証器は、うち 2 通りの入力で補助関数の契約に違反する呼び出しを見つけます。両方の結果を再現したら、今度は逆にアサーションを 1 つだけ誤ったものに変えて実験します。

## 全入力に対する戻り値の表 {#the-feedback-loop-can-validate-its-own-misunderstanding}

この [Verum のサンプル](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)を `contracted_transition.vr` として保存してください。エントリーポイントでは、すべての入力の組み合わせについて `publish` を 1 回ずつ呼び出します。ここでは公開するかどうかを真偽値で返すだけです。プロセスの外にメッセージは送信しません。

```verum
fn finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    ready && accepted
}

fn checked_finish(ready: Bool, accepted: Bool) -> Bool
    requires ready
    ensures result == accepted
{
    let permission = ready;
    finish(permission, accepted)
}

fn publish(ready: Bool, requested: Bool, accepted: Bool) -> Bool
    ensures result == (ready && requested && accepted)
{
    if ready && requested {
        checked_finish(ready, accepted)
    } else {
        false
    }
}

fn main() {
    assert(!publish(false, false, false));
    assert(!publish(false, false, true));
    assert(!publish(false, true, false));
    assert(!publish(false, true, true));
    assert(!publish(true, false, false));
    assert(!publish(true, false, true));
    assert(!publish(true, true, false));
    assert(publish(true, true, true));
    print("contracted-transition: all input cases passed");
}
```

途中で 1 つ失敗しても次の結果が見られるよう、3 つのコマンドは別々に実行してください。

```sh
verum check contracted_transition.vr
verum run --interp contracted_transition.vr
verum verify contracted_transition.vr
```

プログラムは `contracted-transition: all input cases passed` と出力します。[検証レポート](/ja/docs/architecture/verification-pipeline)には 3 つの関数の契約が証明済みと表示され、最後に `main: no obligations` とあります。この最後の 1 行を覚えておいてください。

## 分岐条件を 1 つ外す {#more-execution-is-not-necessarily-more-discrimination}

`publish` の次の箇所だけを変更し、3 つのコマンドをすべて再実行します。

```diff
-    if ready && requested {
+    if requested {
```

`check` は成功します。インタープリターの出力もまったく同じです。検証レポートを見ると、`finish` と `checked_finish` は引き続き検証に成功しています。失敗したのは `publish` です。

```text
Counterexample:
  ready = false
  requested = true

Violates: call to 'checked_finish' requires ready (precondition)
```

引数は 3 つあるのに、反例に `accepted` がないのはなぜでしょうか。検証器が示した 2 つの値を代入してみましょう。

| `accepted` | 変更前の実行経路 | 変更後の実行経路 | 共通の戻り値 |
|---|---|---|---|
| `false` | 呼び出さない | `checked_finish(false, false)` | `false` |
| `true` | 呼び出さない | `checked_finish(false, true)` | `false` |

どちらの呼び出しも、`accepted` の値が意味を持つ前に `requires ready` に違反します。インタープリターで実行すると、`finish` の `ready && accepted` は変更後も `false` になります。これはちょうど 3 番目と 4 番目のアサーションが期待する値です。戻り値の表にいくら行を足しても、実行経路の違いは判別できません。

では、エージェントが両方の補助関数から `requires ready` を削除したらどうでしょうか。すべての呼び出し元にとって、渡してよい引数の範囲が変わります。新たな証明義務も生じます。`finish(false, true)` を呼び出すと、本体は `false` を返しますが、`ensures result == accepted` が求めるのは `true` です。契約の変更は別途レビューする必要があります。

## 今度はテストを壊してみる {#the-evaluator-itself-can-be-wrong}

元の分岐条件に戻します。`main` の最後のアサーションだけを変更します。

```diff
-    assert(publish(true, true, true));
+    assert(!publish(true, true, true));
```

今度はインタープリターがアサーションで停止します。検証結果は依然として 3 つの関数が証明済みで、`main: no obligations` と表示されます。誤っているのはアサーションの期待値です。3 つの関数の契約には一切変更がありません。

結果を並べて比べてみましょう。どちらの変更も元のファイルに対して行っています。

| ソース | `check` | `run --interp` | `verify` |
|---|---|---|---|
| 元のファイル | 成功 | 8 件すべて成功 | 3 件を証明 |
| `ready &&` を削除 | 成功 | 8 件すべて成功 | `publish` 内の呼び出しが事前条件に違反 |
| 最後のアサーションを反転 | 成功 | `main` でアサーションが失敗 | 3 件を証明 |

この 2 つの小さな変更は、レビュー手順そのものを試すテストになります。自動チェックがどちらかを通したら、どの結果を見落としたのかがわかります。

## 1 つの宣言について検証の根拠を調べる {#the-verum-workflow-we-want-to-make-ordinary}

呼び出しを調べる方法はもう 1 つあります。`jq` と、[ソースからネイティブ証明をリプレイするワーカー](/ja/docs/tooling/native-proof-replay)が別途必要です。3 件のレポートをすべて残せるよう、`contracted_transition.vr` の各バージョンを別々のディレクトリに置き、それぞれで次のコマンドを実行します。

```sh
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, accepted: .native.accepted, cases: .implementation.input_cases,
     obligations: [.implementation.obligations[]? |
       [.owner.declaration, .kind, .callee.declaration]], diagnostic}' report.json
```

元のファイルでは結果が `verified` で、`accepted` フィールドは `true` です。選んだ関数の入力は 8 通りです。レポートにある 5 件の証明義務のうち、3 件は `function_contract` です。残る 2 件の `body_call` は、`publish` から `checked_finish` への呼び出しと、`checked_finish` から `finish` への呼び出しを表します。ソース上の呼び出し箇所は 2 つです。一方、先ほどの表の 2 行は、同じ呼び出し箇所に到達する異なる入力を表しています。

分岐条件を変更すると、結果は `rejected`、`accepted` は `false`、診断コードは `type_mismatch` になります。メッセージは `publish` 内の `BodyCall` の証明義務を指しています。ソースはすでに `verum check` を通っています。今回の型の不一致は、ネイティブチェッカーが証明を検査する際に見つけたものです。

アサーションを反転したファイルでも結果は `verified` です。レポートの全文から `source.sha256` と `source.span.sha256` を探して比べてみてください。ファイル全体のハッシュは変わりましたが、選んだ宣言のハッシュは同じです。`main` は `publish` を呼び出します。`publish` とそこから呼び出す補助関数を検査しても、呼び出し元の期待値までは検査できません。

## エージェントに何を求めるか {#what-exists-and-what-remains-to-build}

証明を却下した回も含め、ワーカープロセスの終了コードは 3 回とも 0 でした。使用したソースをそのまま保存し、ツールの識別情報、終了ステータス、リクエスト、応答の全文も一緒に残してください。選択した宣言と判定結果を確認します。不正な呼び出しを検出するためにわざと失敗させるテストなら、その呼び出しに対する診断が出たことまで確認してください。未対応の構文やリソース上限で止まった場合、実験の結論は出せません。

今回の修正なら、呼び出し箇所で `ready` が真だと分岐条件からどうわかるのか、エージェントに示してもらいましょう。元の条件なら保証できますが、提案された条件では保証できません。すべての戻り値が一致しても修正を見送るべき理由は、最初の表のどちらか 1 行だけで説明できます。

[ポート番号の例](/ja/blog/verum-examined)では、契約が要件をすべて表しているかを確かめます。[障害復旧の例](/ja/blog/architecture-as-types)では、再試行時に異なる処理をしても、同じバージョン番号が返る場合を取り上げます。
