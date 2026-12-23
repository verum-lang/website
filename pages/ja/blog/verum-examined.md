---
id: "page:/ja/blog/verum-examined"
slug: "/ja/blog/verum-examined"
title: "ポート番号の検査で、Verum は何を証明できるのか"
description: "Verum でスクリプトを書き、上限の 65535 で生じる 1 桁の誤りを見つけます。同じ例を使って、テストと契約、証明の再検証がそれぞれ何を確かめるのかを見ていきます。"
publishedAt: "2026-04-17"
authors: ["Verum Team"]
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "ja"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "64173d0d8e3501cc"
---

# ポート番号の検査で、Verum は何を証明できるのか {#verum-examined-making-program-intent-checkable}

[Verum エンジニアリングブログ](/ja/blog) · 1 / 3 · *2026-04-17 公開 · Verum Team*

同僚が設定値の検査を変更しました。開発環境ではこれまでどおりポート 443 でサーバーが起動します。ところが、ポート 65535 を使っている顧客の環境では、同じサービスをデプロイできなくなりました。どちらのチームも普段使っているポートでテストしています。リリース前にこの違いを見つけるには、どうすればよかったのでしょうか。

今回の要件は、**1 以上 65535 以下の固定ポート**で接続を待ち受けることです。システムによっては、ゼロを指定すると OS が空きポートを選びます。ここではクライアントが接続先を事前に知る必要があるので、自動割り当ては対象から外します。

## まずはスクリプトを書く {#a-language-surface-that-exposes-intent}

Verum はスクリプト言語としても使えます。次のコードを `port.vr` に保存してください。`#!` で始まる行をファイルの先頭に置きます。

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

成功すると `ports checked` と表示され、終了コード 0 で処理が終わります。`assert` は条件が偽のときにスクリプトを停止します。`!` は真偽値を反転するので、最初の `assert` は関数がゼロを拒否することを確かめています。

Verum は先頭行からスクリプトだと判別し、文を上から順に実行します。プロジェクトのマニフェストも `main` 関数も不要です。コマンドラインや標準入力からコードを渡す方法は[スクリプトのガイド](/ja/docs/getting-started/script-mode)で紹介しています。

5 つの入力にはそれぞれ狙いがあります。443 は普段使う値です。下限と上限では、範囲内の値と、そのすぐ外側の値を対にしています。`n < 65536` を `n < 65535` に変えてみてください。4 番目の `assert` が、顧客の環境で起きた問題を検出します。確認できたら元の比較に戻します。

## 要件を契約として書く {#types-and-contracts-make-requirements-inspectable}

次の宣言は `policy.vr` という別のファイルに保存します。関数だけを切り出しておくと、スクリプトから独立して検証できます。

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

引数の型は `Int` なので、拒否すべき値も関数に渡せます。戻り値の型 `Bool` からは、答えが真か偽かであることが分かります。`ensures` に続く[事後条件](/ja/docs/verification/contracts)は、答えが真になる条件を過不足なく定めます。ここで重要なのは等号です。「受け入れたポートはすべて範囲内にある」とだけ書くと、すべてのポートを拒否する実装でも条件を満たしてしまいます。

関数本体では上限を「未満」で表し、契約では要件どおり「以下」で表しました。レビューでは要件と契約を直接照合できます。2 つの式が同じ意味になることは検証器に確かめてもらいます。

## 誤りを検出できるか確かめる {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` は構文や型の誤りを検出します。`verify` は、モデルが扱うすべての入力について事後条件が成り立つかを検証します。元の `valid_port` では、証明すべき条件が 1 件あり、それが証明されたことを報告で確認してください。ソルバーを使えなかった場合、時間切れになった場合、検証対象が 0 件だった場合は、まだ結論を出せません。

今度は `policy.vr` の**関数本体だけ**で末尾の数字を変えます。`ensures` はそのままにします。式の型は依然として `Bool` です。この版に対して `verify` は `n = 65535`、`result = false` という反例を示します。手計算でも確認できます。本体は 65535 が自分自身より小さいかを調べますが、契約は等しい場合も認めています。検証器が両方の版を受理した場合は、その理由を調べてください。次に進む前に本体を元に戻します。

## 設定を再読み込みしたらどうなるか {#memory-safety-has-an-explicit-cost-model}

この関数は整数を値渡しで受け取ります。呼び出し直後にサービスが設定を差し替えても、関数は処理を続けられます。では、古い設定への参照を保存し、設定を再読み込みした後にその参照を使う場合はどうでしょうか。

Verum の [CBGR](/ja/docs/language/cbgr) は、参照にメモリ割り当ての世代とアクセス権を関連付けます。同じアドレスが新しいオブジェクトに割り当てられても、古い参照が再び有効になることはありません。通常の参照 `&T` では実行時の検査が必要になる場合があります。`&checked T` ではコンパイラが静的に安全性を確かめる必要があり、`&unsafe T` ではプログラマーがその責任を負います。ポート番号だけを渡せば、検査の際に設定オブジェクトの寿命を気にせずに済みます。

## 判定と操作を分ける {#dependencies-computation-and-architecture-answer-different-questions}

範囲内のポートでも、別のプロセスが使っている場合があります。範囲の判定は、ソケットを開く処理から切り離しておきましょう。後者には OS へのアクセスと、ポートへのバインドに失敗したことを伝える手段が必要です。Verum では `using [...]` 句で、必要なコンテキストの提供元を宣言できます。

分けておけば、ソケットを開かずに 65535 をテストできます。別のプロセスがポートを使用中のときにサービスがどう応答するかは、対象のシステムで結合テストを実行して調べます。

## 同じスクリプトを 2 通りの方法で実行する {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

[コンパイラ](/ja/docs/architecture/compilation-pipeline)は Verum バイトコード（VBC）を生成します。インタープリターはその命令を実行します。事前コンパイル（AOT）では、LLVM を介して命令をネイティブコードに変換します。両方の実行で表示されるメッセージと終了コードを比較してください。先ほどの誤りを再び入れると、どちらも同じ `assert` で停止するはずです。これで、自分のマシン上で 2 つの実行方式がこのスクリプトの操作をどう扱うかを比較できます。

## 問題を小さくして証明を再検証する {#packages-and-foundations-need-an-auditable-trust-boundary}

下限と上限の比較はすでに済んでいるとします。残る 2 つの真偽値の組み合わせは 4 通りです。このモデルを単独で `decision.vr` に保存します。

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

ソース証明ワーカーを設定した [Verum Studio](/ja/docs/tooling/studio) で **Execution options** を開きます。**Proof scope** で **Finite function contract** を選び、**Proof declaration** に `accept` と入力して **Check a declaration** を押します。[証明の再検証](/ja/docs/tooling/native-proof-replay)では、カーネルが宣言を形式的に変換した結果に対して証明を検査します。`else { false }` を `else { true }` に変えると、`lower` が偽のときは必ず契約に違反します。

このモデルには、両方の比較が偽になる組み合わせも含まれます。今回の条件でそのような整数は存在しません。一方、モデルには 1 と 65535 という境界値が登場しません。したがって `accept` の証明が正しくても、呼び出し前の数値比較に誤りが残っている可能性があります。

## エージェントと一緒に変更をレビューする {#the-platform-we-are-building}

AI エージェントに検査の変更を依頼する前に、Studio でチェックポイントを作成します。境界値の例を渡し、まず不具合を再現する例を示すように頼みます。チェックポイントからの差分を確認してください。比較式と期待値の両方が書き換えられていたら、要件そのものを変更する予定だったかを確認しましょう。

サービスが設定のバージョン 42 を保存したと応答したとします。直後に停電したら、復旧時にはどのバージョンを読み込むでしょうか。[第 2 回](/ja/blog/architecture-as-types)では、データベースへの書き込みのどの時点で保存完了と応答できるのかを考えます。[第 3 回](/ja/blog/ai-agents-tests-and-proofs)では、すべてのテストで期待どおりの値が返ってきても、エージェントによる変更を独立に検証する方法を紹介します。
