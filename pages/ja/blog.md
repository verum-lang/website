---
id: "page:/ja/blog"
slug: "/ja/blog"
ogType: "website"
title: "Verum エンジニアリングブログ"
description: "Verum スクリプトのテスト、書き込みが失われた原因の調査、AI エージェントが書いたコードの契約検証を実例で紹介します。"
locale: "ja"
canonicalId: "page:/blog"
canonicalSha256: "042cf97387050aa2"
---

# Verum エンジニアリングブログ {#verum-engineering-blog}

たった 1 行の変更で生じたバグをどう見つけるか。Verum のプログラムを書き換え、関数の呼び出しをたどりながら、テストで確認できることと証明できることを探ります。

## [AI エージェントと、8 通りの正しい答えの裏で破られた契約](/ja/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum チーム*

AI エージェントが分岐条件を変えても、全 8 通りの出力は同じです。途中の関数呼び出しを調べると、テストが見落とした事前条件の違反が浮かび上がります。

## [書き込みが完了したと言えるのはいつか](/ja/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum チーム*

バージョン 42 の保存完了通知を受けたのに、再起動後に読めるのは 41 です。書き込みの流れを追い、復旧テストで処理を止める箇所を選びます。

## [ポート番号の検査で、Verum は何を証明できるのか](/ja/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum チーム*

ポート 443 は使えるのに 65535 は拒否されます。スクリプトを実行して比較演算子を一つ変え、契約に違反する入力を検証器で見つけます。
