---
id: "page:/ja/docs/category/stdlib-data"
slug: "/ja/docs/category/stdlib-data"
title: "データ"
description: "データ配下の Verum ドキュメントページ一覧。"
locale: "ja"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# データ {#data}

**データ** のすべてのガイドおよびリファレンスページをご覧いただけます:

- [core.database — ネイティブ SQLite（コードネーム「loom」）](/ja/docs/stdlib/database) — SQLite 3.x の純粋 Verum 再実装 — アクターベースのページャ、CBGR（ケイパビリティ付き世代参照）アリーナページキャッシュ、WAL + ロールバックジャーナル、および SMT 検証済み B-tree・WAL 不変条件を備えた 8 層ストレージスタック（L0 VFS から L7 API まで）。
- [Loom — SQLite エンジンの深掘り](/ja/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native のレイヤ別アーキテクチャ — VFS から公開 API まで、モジュール単位の内訳、データフロー、不変条件、および仕様セクションへのリンクを解説します。
- [core.database.postgres — 純粋 Verum PostgreSQL ドライバ](/ja/docs/stdlib/database-postgres) — PostgreSQL v3 ワイヤプロトコルの純粋 Verum 実装 — libpq 不要、FFI シム不要。アフィントランザクション、クエリキャンセル、LISTEN/NOTIFY、COPY ストリーミング、SCRAM-SHA-256 認証、プリペアドステートメントキャッシュ付き拡張プロトコル。
- [core.database.mysql — 純粋 Verum MySQL 8 ドライバ](/ja/docs/stdlib/database-mysql) — MySQL 8 バイナリプロトコルの純粋 Verum 実装 — libmysqlclient 不要、FFI シム不要。アフィントランザクション、COM_STMT_PREPARE/EXECUTE プリペアドステートメント、caching_sha2_password 認証、REPEATABLE READ デフォルト分離レベル。
- [Money — 通貨認識型の金額値](/ja/docs/stdlib/money) — ISO 4217 補助単位を持つ Currency 型、通貨整合的な算術演算、公平分割、および非互換通貨に対する明示的エラーを備えた Money 型。
- [storage](/ja/docs/stdlib/storage) — 抽象オブジェクトストアサブシステム — ObjectStore プロトコル + 具象アダプタ（現在は S3 互換、将来的に GCS / Azure Blob / ローカルファイルシステムに対応予定）。
- [cache](/ja/docs/stdlib/cache) — 抽象キャッシュサブシステム — CacheBackend プロトコル + 具象アダプタ（Redis、将来的に LRU / Memcached に対応予定）。
- [search](/ja/docs/stdlib/search) — 型付き検索クエリの構築、結果の消費、およびインデックスの Meilisearch HTTP アダプタへの接続。
- [redis](/ja/docs/stdlib/redis) — 多目的 Redis サブシステム — RESP3 クライアント + コマンド + pub/sub + ストリーム + トランザクション + スクリプティング。
- [archive](/ja/docs/stdlib/archive) — tar アーカイブの作成、借用されたエントリビューの検査、および完全な有界アーカイブストリームの検証。
- [configuration](/ja/docs/stdlib/configuration) — 汎用構成サブシステム — 複数フォーマット（TOML / YAML / JSON / INI / env）を横断したパース / シリアライズ / 検証 / 変換 / マージ / 補間。
