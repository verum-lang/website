---
id: "page:/ja/blog/architecture-as-types"
slug: "/ja/blog/architecture-as-types"
title: "書き込みが完了したと言えるのはいつか"
description: "Verum のアーキテクチャ型は、想定外のネットワーク呼び出しを検出できます。保存を通知したバージョン 42 が停電後も読めるか、障害を起こして確かめます。"
publishedAt: "2026-04-25"
authors: ["Verum Team"]
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "ja"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "81df8504bd808143"
---

# 書き込みが完了したと言えるのはいつか {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum エンジニアリングブログ](/ja/blog) · 2 / 3 · *2026-04-25 公開 · Verum Team*

クライアントに「バージョン 42 を保存しました」と表示されます。ページを再読み込みしても 42 のままです。ところがサーバーの電源が落ち、復旧後に同じクライアントで読み込むと、バージョン 41 に戻っています。

AI エージェントが保存時の待ち時間を短縮しました。データベースから永続化の完了通知が届く前に、リクエストを処理するハンドラーが成功を返すようにしたのです。ハンドラーもテストも同じキャッシュを読んでいます。テストの実行時間まで短くなりました。

## サービスは何を約束したのか {#start-with-questions-the-system-must-answer}

文書は一つで、書き込めるクライアントも一つだけです。ディスクにはバージョン 41 があります。クライアントはリクエストキー `k` を付けて新しい内容を送ります。その後の編集はありません。**クライアントがバージョン 42 の保存成功を受け取ったら、復旧後に別のクライアントがバージョン 42 を読み出したとき、送信したバイト列と完全に一致する必要があります。** ストレージは、停電してもコミット済みのデータを保持するという前提です。

応答を待つ間にタイムアウトすることもあります。それだけではコミットの成否は分かりません。このサービスでは、コミット済みなら、同じキー `k` と同じバイト列で再試行すると同じバージョン番号を返すことにします。同じキーで異なる内容が届いた場合は拒否します。

## コンパイラに見える範囲 {#what-the-compiler-actually-checks}

アーキテクチャ型を使うと、書き込みに必要な権限と、書き込む側が利用者に約束することを切り分けられます。公開処理を担うモジュールには、バージョン管理用データベースへの書き込み権限が必要です。まずは次の内容だけを `publisher.vr` に保存して宣言を検査します。

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

Verum のアーキテクチャ型システム（ATS-V）はこの要件をモジュールの `Shape` に記録します。[リファレンス](/ja/docs/architecture-types/primitives)と[型宣言](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)では、モジュール自身が必要とする権限と、外部に提供する権限を区別しています。`requires` を省くとこの制約は未指定になります。`requires = []` と明記すると、このリストで検査する権限を一切使えなくなります。

補助関数に HTTP で通知を送る処理を追加してみましょう。コンパイル時の[アーキテクチャ解析](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs)は、認識できた操作をローカルな呼び出し関係に沿って追跡し、インポートした関数について利用可能な解析結果も参照します。外向きの HTTP 通信を検出すると、上の宣言では `CapabilityEscalation` という警告が出ます。外部ライブラリの中の処理までは見えないことがあります。一方、成功応答を早めるのに追加の権限は要りません。

## 公開モジュールを三つの観点から検査する {#three-axes-three-different-obligations}

次の変更を一つずつ加えると、[それぞれ異なる検査](/ja/docs/architecture-types/orthogonality)が働きます。

| 変更 | どこで分かるか |
|---|---|
| データベースに書き込むモジュールから HTTP リクエストを送る | ATS-V が推論した権限を明示的な `requires` のリストと照合します。 |
| バージョン番号を計算する `pure fn` の中でストレージから読み出す | 関数の計算上の性質を検査すると、`IO` が純粋性と両立しないことが分かります。 |
| `using [Database]` を宣言した関数を、コンテキストを提供も引き渡しもせずに呼ぶ | コンテキストの検査で、呼び出し元にプロバイダーがあるかを調べます。 |

テスト用の `Database` が書き込みをすべて受け付け、終了時に全データを捨てる実装でも、三つの検査をすべて通る可能性があります。

## 証拠から何が言えるか {#lifecycle-labels-must-follow-evidence}

`verum arch check publisher.vr --strict --format json` を実行してください。`modules` の中の `example.publisher` を探し、`annotated` が `true` で、`shape.requires` にデータベース名が入っていることを確認します。このコマンドは宣言を検査します。ファイルに書き込み関数が一つもなくても、この例は検査を通ります。

`Lifecycle.Definition` だけを `Lifecycle.Theorem("1.0")` に置き換えて再実行すると、`CveIncomplete` というエラーで終了します。宣言には構成的な証人、検証戦略、実行可能な成果物が欠けています。これらの欄が埋まっていても、レビューで確認すべきことが残ります。証明されたのはどの命題でしょうか。

「成功を返したなら書き込みはキューに入っている」という契約なら、冒頭のハンドラーでも満たせます。[検証パイプライン](/ja/docs/architecture/verification-pipeline)が扱うのは、与えられた事後条件です。この例では、応答と、キー `k` に対応する永続化済みのレコードを結び付ける必要があります。バージョン番号とバイト列の両方が対象です。

## コミットの前後で障害を起こす {#architectural-analysis-has-a-model-boundary}

一つのトランザクションでバイト列を保存し、現在のバージョンを更新して、`k` と 42 を対応付けます。次の各時点で書き込みを止め、揮発性メモリの内容が失われた状態を再現します。その後、キャッシュを空にして新しい接続で読み出します。

| 障害の時点 | 期待する結果 |
|---|---|
| コミット前で 42 がメモリにしかない | 復旧すると 41 が読めます。すでに 42 の保存成功が届いていたら不具合です。 |
| コミットによる永続化が済み、応答はまだ届いていない | 42 が読めます。`k` で再試行すると 42 が返り、43 は作られません。 |
| 保存成功の応答が届いた後 | 再試行しなくても 42 と元のバイト列が読めます。 |

対照実験として、最初の時点でわざと成功を返します。ここでテストが失敗することを確かめてください。プロセスを再起動しただけでは OS のページキャッシュが残ることがあります。停電を再現するには、ディスクに反映されていない書き込みを破棄できる試験環境が必要です。

## 監査レポートをどう読むか {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

プロジェクトのディレクトリで次の[監査コマンド](/ja/docs/architecture-types/audit-protocol)を個別に実行します。

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

`target/audit-reports/arch-corpus.json` の `cogs` と、各項目の `annotated_mount_count` および `violations` を確認します。解析がたどるのは、アノテーション付きのモジュール間で解決できた依存関係です。構文解析に失敗したファイルやアノテーションは対象から漏れることがあります。違反がゼロでも、公開モジュールと想定した依存先が含まれているかを先に確かめましょう。

`--bundle` を指定したコマンドは、エラーで終了しても `target/audit-reports/bundle.json` を出力することがあります。`execution_status` が `completed` でも、`checks_passed` と `gates` 内の個々のエラーを確認します。`proof_status` は `no_bound_proof_evidence` です。本番のストレージドライバーが永続性の約束を守るかどうかは、このレポートだけでは分かりません。

## レビューで確認する二か所 {#the-direction-less-annotation-stronger-correspondence}

エージェントに、バージョン 42 が復旧可能になる操作と、成功を送信できる最初の行を示してもらいましょう。次に、この二つの順序を入れ替えたときにテストが失敗する様子を見せてもらいます。

[ポート番号の記事](/ja/blog/verum-examined)では、境界値の扱いを契約として記述します。[KT 予測器の例](/ja/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics)では、ある二つの系列を結合して得をしても、別の組み合わせでは損をする理由を説明します。
