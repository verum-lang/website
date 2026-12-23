---
id: "page:/ja/blog/ai-agents-tests-and-proofs"
slug: "/ja/blog/ai-agents-tests-and-proofs"
title: "AI エージェントと、8 通りの正しい答えの裏で破られた契約"
description: "AI エージェントの修正で出力がすべて正しいとき、Verum で何を調べるべきか。呼び出しを追い、事前条件を満たす入力を探し、証明が保証する範囲を確かめます。"
publishedAt: "2026-10-28"
authors: ["Verum Team"]
tags: ["ai-agents", "testing", "verification", "architecture", "research"]
locale: "ja"
canonicalId: "page:/blog/ai-agents-tests-and-proofs"
canonicalSha256: "8f6db5bc9710b8e0"
---

# AI エージェントと、8 通りの正しい答えの裏で破られた契約 {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

[Verum エンジニアリングブログ](/ja/blog) · 3 / 3 · *2026-10-28 公開 · Verum Team*

プログラミングを手伝う AI エージェントに、真偽値を 3 個受け取る関数を渡し、すべての組み合わせを試すように頼みます。エージェントは真理値表を埋め、別の人が書いた仕様と一つずつ照合しても、まだバグを見落とすことがあります。

[Verum の短い例](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/fixtures/contracted_transition.vr)を使ってコードレビューをしてみましょう。**戻り値のほかに**、何を記録するようエージェントに頼みますか。

## 完璧な真理値表から抜け落ちる問い {#the-feedback-loop-can-validate-its-own-misunderstanding}

`publish(ready, requested, accepted)` は、3 個の引数がすべて真のとき、かつそのときに限り真を返す関数です。`ready && requested` が成り立てば `checked_finish(ready, accepted)` を呼び出し、それ以外は偽を返します。補助関数 `checked_finish` はさらに `finish` を呼びます。`finish` の本体は `ready && accepted` を計算します。どちらの補助関数も、呼び出し時に `ready` が真であることを要求します。

ここで、分岐条件を `requested` だけにする修正案が出たとします。提案者の言い分は、準備ができているかどうかは `finish` でも調べるというものです。紙の上で論理式を展開すると、確かにすべての戻り値が一致します。ところが修正後は、補助関数が受け付けると宣言した範囲を外れた呼び出しが可能になります。

## 条件を一つ変えて呼び出しを追う {#more-execution-is-not-necessarily-more-discrimination}

```diff
-    if ready && requested {
+    if requested {
```

入力を `(false, true, true)` とします。元の関数はすぐに偽を返します。修正後は `checked_finish(false, true)` を呼び出します。関数本体を論理式として評価すれば結果はやはり偽です。事前条件を検査しながら実行すると、呼び出した時点で処理が止まる可能性があります。

この二つの経路を区別できるテストをエージェントに頼んでみましょう。実行の記録を見れば、補助関数が呼ばれたかが分かります。さらに、到達可能なすべての呼び出しで事前条件が満たされるかを問うこともできます。[ソースから証明を再検査するテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite.rs)は、この例で五つの証明義務を調べます。各関数の契約が三つ、二つの呼び出し箇所にそれぞれ事前条件が一つずつあります。出力だけを列挙すると後者が抜け落ちます。

## 合格基準を変更できるのは誰か {#a-green-target-can-move-while-the-agent-is-pursuing-it}

エージェントは `requires ready` を削除すれば検査を通せるかもしれません。その変更で、すべての呼び出し元に新しい権限が生じます。将来の `finish` の実装では、リソースを開く時点で準備が整っていることを前提にするかもしれません。許容範囲を広げるかどうかは、契約に責任を持つ人が、その契約に依存する実装をすべて調べた上で判断する事柄です。

私たちは契約の変更を別の差分で見せてもらいます。呼び出し元が新たに何をしてよいかを示す数行から、生成されたテストを 1 ページ読むより多くのことが分かる場合があります。

## 改修後も再現できる形で失敗を残す {#repositories-evolve-their-obligations-must-survive}

元の入力と、それが重要だった理由を残します。リファクタリングで補助関数を呼び出し元に展開すれば、関数名を検査する意味はなくなります。「準備ができるまで公開しない」という規則は残るかもしれません。そのように書くなら、実際に公開を行う操作を特定しましょう。この真偽値の例には記憶装置が登場せず、データの永続性についての保証もありません。

## 報告の根拠をたどる {#the-report-is-another-artifact-to-verify}

異常系の検査では、どこで拒否されたかを記録します。インポート先が見つからず、検査器が問題の呼び出しに到達する前にプロセスが異常終了することもあります。ソース全文、選んだ宣言、ツールを識別する情報、コマンド、終了コード、応答全文を保存しましょう。別の人が実行を繰り返し、同じ証明義務にたどり着けるようにします。

## 再起動すると分かる違い {#why-stateful-systems-expose-the-weakness}

あるサービスが、保存完了を通知したバージョンを再起動後にも読めると約束しているとします。書き込みをキューに入れてからコミットするまでの間に、書き込み側を一時停止します。完了通知が来たらプロセスを停止し、ストレージを開き直してバージョン ID で読み出します。キューへの登録成功だけを見ていてはデータの消失に気づけません。一方、決して完了を通知しないサービスも、この永続性の検査をすり抜けます。正常に動いているサービスがいつ応答する義務を負うかは、進行性の要件として別に定める必要があります。

## SYNARC との共同作業で学んだこと {#lessons-from-an-agent-developed-learning-system}

[SYNARC](https://synarc.ai) と学習システムを検討する中でも、同じ問いに直面しました。観測対象の選び方で結論が変わる例を三つ紹介します。

### 二つの履歴をまとめると得になるのはいつか {#when-the-test-and-the-claim-agree-on-the-wrong-mathematics}

2 値の Krichevsky–Trofimov（KT）予測器は、それぞれの記号のカウントを ½ から始めます。順序の決まった記号列に与える確率を `Q` とします。二つの列を別々に符号化すれば、二つ目の前にカウントを初期化します。連結すれば一つ目のカウントを引き継ぎます。

連結する場合の重みを 3 分の 1 に固定すると、連結した列の確率を個別の確率の積で割った値が 3 を超えるときに連結が有利になります。0 が 16 個続いた後、さらに 0 が 16 個続く場合と、1 が 16 個続く場合を考えます。[Lean のモデル](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/KTMerge.lean)は、どちらの比も逐次予測器の定義から導いています。

$$
\frac{Q(0^{32})}{Q(0^{16})\,Q(0^{16})}
=\frac{315208830571481}{62142696120150}>3,
$$

$$
\frac{Q(0^{16}1^{16})}{Q(0^{16})\,Q(1^{16})}
=\frac{1}{601080390}<1.
$$

偏りのないコインを独立に投げた場合、どちらの列が得られる確率も `2⁻³²` です。最初の列では連結の費用を回収できます。二つ目は費用を引く前から不利です。この損失は、逆の記号が続く二つの区間の長さを任意の正の整数 `n` にしても生じます。1 が `j` 個出た時点で、次の 1 の確率の分子はどちらも `j + 1/2` です。連結すると分母が `j + 1` から `n + j + 1` に増え、積を構成する各因子が小さくなります。同じ分布から生成されたというだけでは、どの長さまで待てば必ず得になるかは決まりません。

最初の分数が 3 より大きいという証明が扱うのは算術の部分です。予測器との対応には別途[検査と意図的に誤らせた命題](https://github.com/verum-lang/verum/blob/main/verification/external/lean/test_kt_merge.py)が用意されています。

### 次の操作で同じ観測が分かれる {#equal-observations-now-do-not-imply-equal-behavior-later}

偶奇だけを観測すると、状態 0 と 2 は同じに見えます。整数除算で 2 で割ってから観測すると、一方は偶数、もう一方は奇数になります。状態をまとめる前に、許された操作の一つ一つが、想定する同値関係を保つかどうかを確かめます。遷移が決定的なら、この条件と現在の観測の一致から、任意の有限な操作列に沿って観測が一致することを帰納法で示せます。

### リセットで評価対象の出来事が消える {#a-successful-reset-can-erase-the-event-being-judged}

ある行動でエピソードが終了し、リセットで次のエピソードの最初の観測が得られます。元の行動について予測器を学習させるとき、どちらの観測を使うべきでしょうか。[行動の記録モデル](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ActionCapture.lean)では二つを別のフィールドに保持します。再開に成功しても、欠けている終端の観測を補うことはできません。

### 記録を意図的に省いて評価器を試す {#the-evaluator-itself-can-be-wrong}

[エクスポートの検査器](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_action_capture_export.py)は受け取った記録をモデルと照合します。では、どの記録が届いたのでしょうか。失敗したエピソードを出力側が丸ごと省いても、ファイル内の整合性は保たれ得ます。漏れを見つけるには、行動を送り出したときの独立したログと照合します。届いた分がすべて一致しても、欠けた分については分かりません。

## 結果を見せる前に予測を確定する {#frontier-ai-adds-a-moving-evaluator}

適応型の予測器では、次の観測を見せる前に予測とその計算に使った状態のバージョンを保存します。保存した予測を採点し、その後で更新を許可します。対照実験では過去の履歴と乱数を固定し、未来の観測だけを変えます。すでに行った予測が変わるなら、未来の情報がどこから入り込んだかを調べます。良い成績を再現したつもりで、情報漏れを再現している場合もあります。

## 証明検査器が確認できること {#proof-producing-agents-need-an-independent-checker-too}

`x == 7` から `x < 8` を導くとします。結論を `x == 8` に変えてみましょう。`x = 7` という値の割り当ては前提を満たし、新しい主張を反証します。これは**前提と結論の否定を同時に満たすモデル**です。証明書には特定の判断に至る導出が記録され、検査器は宣言された仮定の下でその導出を確認できます。

今度は前提を矛盾させます。二つの含意はいずれも真ですが、実際に可能な呼び出しは一つもありません。そこで、事前条件を満たす具体的な引数も別途求めます。

## エージェントに再現可能な Verum の課題を渡す {#the-verum-workflow-we-want-to-make-ordinary}

リンク先の例を `contracted_transition.vr` として保存します。`jq` と `verum-source-replay` に `PATH` が通っていることを確認し、同じディレクトリで次のコマンドを実行します。確認用にリクエストと応答の全文が残ります。

```bash
jq -Rs '{profile: "verum-source-finite/1", declaration: "publish", source: .}' \
  < contracted_transition.vr > request.json
verum-source-replay --worker < request.json > report.json
jq '{status, diagnostic, obligations: .implementation.obligations}' report.json
```

1. [ネイティブ証明検査の手引き](/ja/docs/tooling/native-proof-replay)に従い、JSON リクエストの `source` に例の全文を入れ、`verum-source-finite/1` を選び、`declaration` を `publish` にします。`verum-source-replay --worker` の標準入力にリクエストを渡します。私たちの実行では JSON の `status` は `verified` で、`implementation.obligations` に 5 件ありました。各呼び出しのソース範囲も確認してください。
2. 分岐条件を変えてみます。**どちらの実行も終了コードは 0 でした。** 変更後の `status` は `rejected`、`diagnostic.code` は `type_mismatch` で、`diagnostic.message` が `publish` 内の `BodyCall` の証明義務を指していました。未対応の構文やリソースの枯渇で止まった場合は結論を保留します。
3. `finish` を選び、`--check-requires` を指定して `implementation.requires_evidence.status` を確認します。結果は `inhabited` で、`ready = true` を満たす引数が得られました。[ワーカーのテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_source_proof/tests/finite_requires_worker.rs)にある `a && !a` の例では、含意は証明できても結果は `empty` です。事前条件がなければ `unconditional`、充足可能か判断できなければ `inconclusive` です。
4. 意図した命題に対して証明書を独立に再検査します。回帰テストでは補助証明を一つ取り除き、変更後の一式を二つのネイティブ検査手続きがどちらも拒否することを確認しています。

## どこまでなら承認できるか {#what-exists-and-what-remains-to-build}

コンパイラの [`ProofSummary`](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/proof_verification.rs) は検証のメタデータを記録します。[検証パイプライン](/ja/docs/architecture/verification-pipeline)とソースからの再検査では得られる根拠が異なります。この例では、形式化した関数とその呼び出しについて検査済みの主張を受け入れられます。サービスの担当者には、実際に配布するバイナリでの再起動実験を引き続きお願いします。

この連載の前の 2 回では、[Verum でプログラムの意図を表す方法](/ja/blog/verum-examined)と[型でアーキテクチャを記述する方法](/ja/blog/architecture-as-types)を取り上げました。
