---
id: "page:/ja/docs/category/stdlib-data"
slug: "/ja/docs/category/stdlib-data"
title: "データベース・キャッシュ・ストレージ"
description: "「データベース・キャッシュ・ストレージ」配下の Verum ドキュメントページ一覧。"
locale: "ja"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# データベース・キャッシュ・ストレージ {#databases-caching-storage}

**データベース・キャッシュ・ストレージ**内のすべてのガイドとリファレンスページを閲覧できます：

- [core.database — Spindle データベースフレームワークとネイティブ SQLite（「loom」）](/ja/docs/stdlib/database) — Spindle — ベンダー非依存のプロトコル、アフィントランザクション、コネクションプーリング、および純粋な Verum 製の組み込み SQLite エンジン（「loom」）を備えた、Verum の統合マルチバックエンド・データベースフレームワーク（SQLite、PostgreSQL、MySQL）。
- [Loom — SQLite エンジン詳細解説](/ja/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native のレイヤー別アーキテクチャ — VFS から公開 API まで、モジュール単位の内訳、データフロー、不変条件、および仕様セクションへのリンクを網羅。
- [core.database.postgres — 純粋な Verum 製の PostgreSQL ドライバ](/ja/docs/stdlib/database-postgres) — PostgreSQL v3 ワイヤプロトコルの純粋な Verum 実装 — libpq 不要、FFI シム不要。アフィントランザクション、クエリキャンセル、LISTEN/NOTIFY、COPY ストリーミング、SCRAM-SHA-256 認証、プリペアドステートメントキャッシュ付き拡張プロトコルに対応。
- [core.database.mysql — 純粋な Verum 製の MySQL 8 ドライバ](/ja/docs/stdlib/database-mysql) — MySQL 8 バイナリプロトコルの純粋な Verum 実装 — libmysqlclient 不要、FFI シム不要。アフィントランザクション、COM_STMT_PREPARE/EXECUTE プリペアドステートメント、caching_sha2_password 認証、REPEATABLE READ デフォルト分離レベルに対応。
- [redis](/ja/docs/stdlib/redis) — 多目的 Redis サブシステム — RESP3 クライアント + コマンド + pub/sub + ストリーム + トランザクション + スクリプティング。
- [cache](/ja/docs/stdlib/cache) — 抽象キャッシュサブシステム — CacheBackend プロトコル + 具象アダプタ（Redis、将来の LRU/Memcached）。
- [storage](/ja/docs/stdlib/storage) — 抽象オブジェクトストアサブシステム — ObjectStore プロトコル + 具象アダプタ（現在は S3 互換、将来は GCS / Azure Blob / ローカルファイルシステム）。
- [search](/ja/docs/stdlib/search) — 型付き検索クエリの構築、結果の消費、およびインデックスの Meilisearch HTTP アダプタへの接続。
- [Money — 通貨対応の金額値](/ja/docs/stdlib/money) — ISO 4217 補助単位を持つ Currency 型、通貨整合性を保つ算術演算・公正分割（fair-split）・非互換通貨に対する明示的エラーを備えた Money 型。
