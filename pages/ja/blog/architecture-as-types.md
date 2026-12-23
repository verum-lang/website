---
id: "page:/ja/blog/architecture-as-types"
slug: "/ja/blog/architecture-as-types"
title: "キャッシュにはバージョン 42。再起動後に残るのは？"
description: "Verum のテストで 1 行だけ移動し、書き込みの完了を早まって通知してみます。次に、リクエストのキーだけを失ったとき、なぜ再試行でバージョン 43 が作られるのかを調べます。"
publishedAt: "2026-04-25"
authors: ["Verum Team"]
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "ja"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# キャッシュにはバージョン 42。再起動後に残るのは？ {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum エンジニアリングブログ](/ja/blog) · 2 / 3 · *2026-04-25 公開 · Verum Team*

```text
queued cache=42 recovered=41 ack=true
```

これは、Verum のテストが失敗したときの出力です。クライアントにはバージョン 42 の保存完了が通知されました。キャッシュ経由で読めば 42 が返ります。ところが、コミット済みの行だけを参照すると 41 が返ります。

この食い違いを起こすには、コードを 1 行移動するだけで十分です。まず、コミットの後に送っていた完了通知を、コミットの前に送るようにします。次に、文書は残っても再試行の処理に必要な情報が失われる変更を試します。実験はすべてメモリ上で行い、処理を中断したときにどの状態が残るかは、こちらで明示的に決めます。

## クライアントに何を約束したか {#start-with-questions-the-system-must-answer}

文書は 1 件、書き込みを行うプロセスも 1 つです。バージョン 41 の本文は `"red"` です。キーが 7 のリクエストで本文を `"blue"` に変更します。その後の編集はありません。要件は 3 つです。

- クライアントが成功応答を受け取ったら、復旧後には本文が `"blue"` のバージョン 42 を読み出せること。
- コミット後に応答が届かず、クライアントが同じキーと本文で再試行したら、既存のバージョン 42 を再利用すること。同じキーで本文が違う場合は競合とすること。
- 処理が中断されなければ、クライアントに実際に応答が届くこと。一切応答しなければ、最初の要件は簡単に満たせてしまいます。

モデルでは、バージョン番号、キー、本文を 1 回のコミットでアトミックに保存します。キャッシュには書き込み予定の行を置きます。中断を模擬したときに書き込み側に残るのは `saved` だけです。応答を受け取ったかどうかは、クライアント側で `ack` に記録します。書き込み側に障害が発生しても、クライアントにすでに伝えた約束は消えません。

## 書き込みを 3 か所で止めてみる {#architectural-analysis-has-a-model-boundary}

空のディレクトリに `tests/recovery.vr` を作成します。`probe` を呼ぶたびに、その時点で書き込みが止まったら 2 通りの読み方で何が見えるかを調べます。そのまま実行を続けるので、同じ実行で次の中断箇所も調べられます。再試行を処理する関数に渡すのは、中断後も残る行と、届いたリクエストだけです。戻り値は次に取るべき動作を表します。

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

インタープリターは 3 行を出力し、正常終了します。

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

最初の 2 行を見比べてください。応答を待つクライアントから見ると、どちらも同じ状態です。キャッシュから読み取る側にも違いは見えません。ところが、再試行時に必要な処理は異なります。コミット前ならバージョン 42 を追加し、コミット後なら既存の 42 を再利用します。再試行時に返る番号だけをテストすると、この違いを見落としかねません。そこでアサーションでは `Append(42)` と `Reuse(42)` を区別し、バリアントとその中の値の両方を調べています。

## キャッシュから読めるだけで安心してしまう例 {#three-axes-three-different-obligations}

`main` の末尾にある `ack = true;` を `probe("queued", cache, saved, ack);` の直前に移します。後続の 2 回の呼び出しはそのまま残し、もう一度同じコマンドを実行します。

変更後も `check` は成功します。インタープリターは記事の冒頭に示した 1 行を出力し、終了コード 1 で終了します。`warm` のアサーションは成功します。`cold` はまだ 41 なので、`if ack` の中の最初のアサーションが失敗します。まさにこの間に障害が起きると、成功応答を受け取った事実だけが残り、保存したはずのデータは失われます。

この例を[プロジェクトのテスト](/ja/docs/tooling/testing)として残すには、`tests` ディレクトリと同じ階層に `Verum.toml` を追加します。

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

テストランナーはファイル全体を 1 件のテストとして認識します。応答を早めた状態では `probe` での失敗を報告します。移動した行を元に戻してテストを再実行してください。成功が 1 件になるはずです。マニフェストがないと、プログラムの実行前にテストの検出が中断します。

## キーだけを失ってみる {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

テストが成功する状態から、`saved = cache;` を `saved = Row { version: 42, key: 6, body: "blue" };` に置き換えます。インタープリターをもう一度実行します。最初の 2 行の出力は成功時とまったく同じです。今度は `Reuse(42)` を期待するアサーションが失敗します。

残った行には前のリクエストのキーが入っています。キー 7 のリクエストがもう一度届くと、`retry` は最初の分岐に入り、`Append(43)` を提案します。新たにストレージから読み出してバージョンと本文を照合しても、キーの消失は見落としてしまいます。これがリクエストの記録と処理結果を一緒にコミットする理由です。

代入を元に戻し、今度は `ack = true;` を丸ごと削除してみてください。`probe` の呼び出しは 3 回とも最後まで進みます。失敗するのは末尾の `assert(ack)` です。このアサーションが確認するのは、このプログラムで中断せずに処理が成功する経路です。実際のクライアントの待ち時間に上限を設けるなら、別のテストが必要です。

## アーキテクチャの宣言で何がわかるか {#what-the-compiler-actually-checks}

先ほどの 2 つの変更で変わったのは、処理の順序と行の中身です。どちらも書き込み権限を一切変えずに行えます。[アーキテクチャ型](/ja/docs/architecture-types/primitives)が扱う範囲を確かめるため、次の宣言を別のファイル `publisher.vr` に保存します。

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

`modules` 配列の中から `example.publisher` を探してください。`annotated` フラグが真になり、`shape.requires` には `versions` というデータベースへの書き込み権限が記録されています。このファイルには書き込み処理の実装がまったくありませんが、検査を通ります。

`Lifecycle.Definition` を `Lifecycle.Theorem("1.0")` に変更して同じコマンドを実行すると、検査器は `CveIncomplete` を報告します。このライフサイクルでは、構成的な証人、検証戦略、実行可能な成果物が必要です。ラベルを変えるだけではどれも用意できません。これらの証拠で書き込み処理のどの性質を示したいのかも、明記する必要があります。

## 実際の書き込みをどこで中断するか {#the-direction-less-annotation-stronger-correspondence}

モデルでは、代入を 1 回行うと行全体を復元できるようになります。実際のストレージをテストするときは、想定する障害が起きても行全体を復元できると契約で保証している操作を特定します。その操作の直前と直後で、それぞれ書き込み処理を一時停止します。届いた応答は書き込みプロセスの外で記録し、プロセスを中断します。それから新たに読み取り処理を開始し、バージョン、本文、再試行時の判断を確かめます。コミット後に応答が失われるケースも試してください。

この例では `fsync` は呼ばず、ファイルにも書き込みません。プロセスを再起動しても、OS のキャッシュに書き込み内容が残ることがあります。停電時の挙動を検証するには、まだストレージに書き出されていないデータを破棄できるテスト環境が必要です。また、その後の編集も許すなら、直近のリクエストのキーだけを保存しても、それ以前のリクエストの再試行は識別できません。

[ポート番号の例](/ja/blog/verum-examined)では、一見もっともな契約を役に立たない関数が満たしてしまう理由を見ました。[次の記事](/ja/blog/ai-agents-tests-and-proofs)では、すべての戻り値を確認してもレビューで見落としうる問題を取り上げます。
