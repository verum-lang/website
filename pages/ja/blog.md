---
id: "page:/ja/blog"
slug: "/ja/blog"
ogType: "website"
title: "Verum エンジニアリングブログ"
description: "プログラミング言語 Verum の進化と活用事例を紹介します。"
locale: "ja"
canonicalId: "page:/blog"
canonicalSha256: "f6f9a602eb45d1e7"
---

# Verum エンジニアリングブログ {#verum-engineering-blog}

プログラミング言語 Verum の進化と活用事例を紹介します。

## [全入力でテストを通る AI の修正案をどうレビューするか](/ja/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum Team*

分岐条件を変えても 8 つのアサーションはすべて成功します。逆にアサーションを 1 つだけ誤ったものに変えても、証明は通ります。Verum で両方の結果を再現します。

## [キャッシュにはバージョン 42。再起動後に残るのは？](/ja/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum Team*

Verum のテストで 1 行だけ移動し、書き込みの完了を早まって通知してみます。次に、リクエストのキーだけを失ったとき、なぜ再試行でバージョン 43 が作られるのかを調べます。

## [Verum でポート番号 0 を指定できる場合とできない場合があるのはなぜか](/ja/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum Team*

標準ライブラリの 2 つの関数を比べ、上限の 65535 で起きるバグを見つけます。すべてのポートを拒否する関数でも検証を通るのはなぜでしょうか。
