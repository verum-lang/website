---
id: "page:/ja/blog/verum-examined"
slug: "/ja/blog/verum-examined"
title: "Verum でポート番号 0 を指定できる場合とできない場合があるのはなぜか"
description: "標準ライブラリの 2 つの関数を比べ、上限の 65535 で起きるバグを見つけます。すべてのポートを拒否する関数でも検証を通るのはなぜでしょうか。"
publishedAt: "2026-04-17"
authors: ["Verum Team"]
tags: ["scripting", "testing", "contracts", "verification"]
locale: "ja"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# Verum でポート番号 0 を指定できる場合とできない場合があるのはなぜか {#verum-examined-making-program-intent-checkable}

[Verum エンジニアリングブログ](/ja/blog) · 1 / 3 · *2026-04-17 公開 · Verum Team*

Verum の標準ライブラリで IPv4 のソケットアドレスを作るとき、ポート番号に 0 を指定すると、読み出した値も 0 になります。ところが、同じ整数をシェルの設定パーサーに渡すとエラーになります。設定値を検査する関数を書くなら、どちらの挙動に合わせるべきでしょうか。

今回の設定項目は**固定ポート**を指定するためのものです。受け付けるのは 1 以上 65535 以下のすべての整数で、それ以外は拒否します。この規則を短い関数にして標準ライブラリと比べ、わざと数字を 1 桁変えてみます。最後に、さらに重大な誤りを含む実装を検証器に渡してみましょう。これでも契約を満たすことが証明できてしまいます。

## 0 を受け付けるのはどちらの関数か {#a-language-surface-that-exposes-intent}

アドレスを作る [`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) では、ポート番号に 0 を指定できます。一方、[`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) は整数を受け取り、`Result` を返します。受け付ける値の下限は 1 です。どちらもソケットを開かずに呼び出せます。

次のコードを `ports.vr` として保存します。先頭の 1 行で[スクリプトモード](/ja/docs/getting-started/script-mode)に切り替わるので、関数の宣言と同じ階層に呼び出しも書けます。

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

アドレスから読み出した値のアサーションは成功します。インタープリターは次の各行を出力し、正常終了します。

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

比較する実装が 2 つあるのに、なぜ `expected` まで渡すのでしょうか。仮に両方とも 0 を受け付けたら、結果は一致しても、どちらも設定の規則に違反します。そこで各アサーションで、それぞれの結果をテストケースに明記した期待値と照合します。

## アサーションが失敗する直前の 1 行 {#verification-results-have-different-meanings}

`valid_port` の中だけで `n < 65536` を `n < 65535` に変え、同じコマンドを実行します。どちらの式も型は `Bool` なので、`check` は引き続き成功します。インタープリターの出力は次の 2 行で終わります。

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

`sample` の 2 番目のアサーションが失敗し、プロセスは終了コード 1 で終了します。テスト結果を読むときは、65536 の行がないことにも注目してください。ファイルに書いてあっても、今回の実行はそこまで到達していません。比較式を元に戻しましょう。

## 規則に違反する入力を検証器に探させる {#types-and-contracts-make-requirements-inspectable}

判定用の述語を別のファイル `policy.vr` に移します。[事後条件](/ja/docs/verification/contracts)には要件どおり両端を含む範囲を書きます。関数本体では上限を含まない比較のままにします。

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

検証結果に `1 proved` と表示されます。違反を示すには、本体の返す値が事後条件を満たさない整数を見つける必要があります。65536 より小さい整数の最大値は 65535 です。反対に、0 より大きい整数の最小値は 1 です。範囲の内側でも外側でも、2 つの式の値は一致します。

`ensures` はそのままにして、`policy.vr` の関数本体に先ほどと同じ変更を加えます。今度は `verify` が失敗し、次の反例を示します。

```text
n = 65535
result = false
```

検証器に渡したのは、関数と、その戻り値についての主張です。ポート番号のサンプル一覧は渡していません。タイムアウトした場合や、レポートに証明義務が 1 件もない場合は、主張の真偽は未確定のままです。

## すべてのポートを拒否しても検証を通る関数 {#packages-and-foundations-need-an-auditable-trust-boundary}

レビューで「受け付けたポート番号がすべて範囲内にあることを確認してください」と言われたとします。この要件をそのまま `weak.vr` に書いてみましょう。

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

結果はまた `1 proved` です。`!result || …` を左から読んでみてください。関数がポートを拒否すると、左辺だけですでに真になります。この実装ではどんな入力でも右辺を評価する必要がありません。

`!result ||` だけを `result ==` に置き換え、もう一度検証します。元の双方向の規則に戻すと、手元では `n = 1`、`result = false` という反例が得られました。許容範囲内のどの整数でも同じ不具合が表れます。

## テストに何を残すか {#dependencies-computation-and-architecture-answer-different-questions}

0 のテストは標準ライブラリの 2 つの呼び出しと一緒に残しましょう。この設定項目に合う API がどちらかを記録できます。上限の比較の違いを検出できる 65535 のテストも残します。新しい契約をレビューするときは、関数本体を定数に置き換えてみてください。それでも証明が通るなら、要件をどちら向きの含意で書いたのかを確かめます。

`policy.vr` で証明したのは、整数に対する述語の性質です。スクリプトでは 7 通りの入力でパーサーをテストしました。どちらも設定文字列の解析やソケットへのアドレスのバインドは行っていません。デプロイ時の確認では、実際にバインドを試し、ポートが使用中の場合に対処する必要があります。

[次の記事](/ja/blog/architecture-as-types)では、書き込み側が変更の完了を通知できるのはいつかを考えます。[第 3 回](/ja/blog/ai-agents-tests-and-proofs)では、すべての出力を保ったまま、呼び出し時の条件を破ってしまう修正を取り上げます。
