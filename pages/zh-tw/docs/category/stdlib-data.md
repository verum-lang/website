---
id: "page:/zh-tw/docs/category/stdlib-data"
slug: "/zh-tw/docs/category/stdlib-data"
title: "資料庫、快取與儲存"
description: "「資料庫、快取與儲存」分類下的 Verum 文件頁面索引。"
locale: "zh-tw"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# 資料庫、快取與儲存 {#databases-caching-storage}

瀏覽「**資料庫、快取與儲存**」中的所有指南與參考頁面：

- [core.database — Spindle 資料庫框架與原生 SQLite（「loom」）](/zh-tw/docs/stdlib/database) — Spindle — Verum 的統一多後端資料庫框架（SQLite、PostgreSQL、MySQL），提供與廠商無關的協定、仿射（affine）交易、連線池，以及純 Verum 實作的內嵌式 SQLite 引擎（「loom」）。
- [Loom — SQLite 引擎深度解析](/zh-tw/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native 的分層架構 — 從 VFS 到公開 API，包含模組級拆解、資料流、不變量以及規格章節連結。
- [core.database.postgres — 純 Verum PostgreSQL 驅動程式](/zh-tw/docs/stdlib/database-postgres) — PostgreSQL v3 傳輸協定的純 Verum 實作 — 無 libpq、無 FFI 墊片（shim）。支援仿射交易、查詢取消、LISTEN/NOTIFY、COPY 串流、SCRAM-SHA-256 驗證，以及具備預編譯陳述式快取的擴充協定。
- [core.database.mysql — 純 Verum MySQL 8 驅動程式](/zh-tw/docs/stdlib/database-mysql) — MySQL 8 二進位協定的純 Verum 實作 — 無 libmysqlclient、無 FFI 墊片。支援仿射交易、COM_STMT_PREPARE/EXECUTE 預編譯陳述式、caching_sha2_password 驗證與 REPEATABLE READ 預設隔離等級。
- [redis](/zh-tw/docs/stdlib/redis) — 多用途 Redis 子系統 — RESP3 用戶端 + 指令 + 發布／訂閱（pub/sub）+ 串流 + 交易 + 指令碼執行。
- [cache](/zh-tw/docs/stdlib/cache) — 抽象快取子系統 — CacheBackend 協定 + 具體配接器（Redis，未來支援 LRU/Memcached）。
- [storage](/zh-tw/docs/stdlib/storage) — 抽象物件儲存子系統 — ObjectStore 協定 + 具體配接器（目前已支援 S3 相容介面；未來將支援 GCS / Azure Blob / 本機檔案系統）。
- [search](/zh-tw/docs/stdlib/search) — 建構具型別的搜尋查詢、處理結果並將索引連接至 Meilisearch HTTP 配接器。
- [Money — 具幣別感知的貨幣數值](/zh-tw/docs/stdlib/money) — 具備 ISO 4217 最小貨幣單位的 Currency 型別、支援正確幣別算術與公平分配（fair-split）的 Money 型別，以及針對不相容幣別提供明確錯誤處理。
