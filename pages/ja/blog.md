---
id: "page:/ja/blog"
slug: "/ja/blog"
title: "Verum エンジニアリングブログ"
description: "Verum で追う三つの事例。スクリプトの境界値、再起動で消える書き込み、出力テストをすり抜ける契約違反を調べます。"
locale: "ja"
canonicalId: "page:/blog"
canonicalSha256: "42942e0c6187d224"
---

# Verum エンジニアリングブログ {#verum-engineering-blog}

検査を通ったコードに、なぜ不具合が残るのでしょうか。まずは手元で実行できるスクリプトから始めます。各記事で一つだけ変更を加え、何を観察すれば異常に気づけるかを探ります。

## [ポート番号の検査で、Verum は何を証明できるのか](/ja/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Verum チーム*

ポート 443 は使えるのに 65535 は拒否されます。スクリプトを実行して比較演算子を一つ変え、契約に違反する入力を検証器で見つけます。

## [書き込みが完了したと言えるのはいつか](/ja/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Verum チーム*

バージョン 42 の保存完了通知を受けたのに、再起動後に読めるのは 41 です。書き込みの流れを追い、復旧テストで処理を止める箇所を選びます。

## [AI エージェントと、8 通りの正しい答えの裏で破られた契約](/ja/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Verum チーム*

AI エージェントが分岐条件を変えても、全 8 通りの出力は同じです。途中の関数呼び出しを調べると、テストが見落とした事前条件の違反が浮かび上がります。
