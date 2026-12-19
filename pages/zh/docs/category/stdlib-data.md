---
id: "page:/zh/docs/category/stdlib-data"
slug: "/zh/docs/category/stdlib-data"
title: "数据库、缓存与存储"
description: "Verum 文档“数据库、缓存与存储”部分下的页面索引。"
locale: "zh"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# 数据库、缓存与存储 {#databases-caching-storage}

浏览**数据库、缓存与存储**中的所有指南与参考页面：

- [core.database — Spindle 数据库框架与原生 SQLite（“loom”）](/zh/docs/stdlib/database) — Spindle——Verum 统一的多后端数据库框架（SQLite、PostgreSQL、MySQL），提供厂商中立协议、仿射事务（affine transactions）、连接池以及纯 Verum 实现的嵌入式 SQLite 引擎（“loom”）。
- [Loom — SQLite 引擎深度解析](/zh/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native 的逐层架构剖析——从 VFS 到公共 API，涵盖模块级拆解、数据流、不变量以及规范章节链接。
- [core.database.postgres — 纯 Verum PostgreSQL 驱动](/zh/docs/stdlib/database-postgres) — PostgreSQL v3 传输协议的纯 Verum 实现——无需 libpq，无需 FFI 垫片。支持仿射事务、查询取消、LISTEN/NOTIFY、COPY 流式传输、SCRAM-SHA-256 认证以及带预处理语句缓存的扩展协议。
- [core.database.mysql — 纯 Verum MySQL 8 驱动](/zh/docs/stdlib/database-mysql) — MySQL 8 二进制协议的纯 Verum 实现——无需 libmysqlclient，无需 FFI 垫片。支持仿射事务、COM_STMT_PREPARE/EXECUTE 预处理语句、caching_sha2_password 认证与 REPEATABLE READ 默认隔离级别。
- [redis](/zh/docs/stdlib/redis) — 多用途 Redis 子系统——RESP3 客户端 + 命令 + 发布/订阅（pub/sub）+ 流（streams）+ 事务 + 脚本。
- [cache](/zh/docs/stdlib/cache) — 抽象缓存子系统——CacheBackend 协议 + 具体适配器（Redis，未来支持 LRU / Memcached）。
- [storage](/zh/docs/stdlib/storage) — 抽象对象存储子系统——ObjectStore 协议 + 具体适配器（当前支持 S3 兼容存储；未来支持 GCS / Azure Blob / 本地文件系统）。
- [search](/zh/docs/stdlib/search) — 构建强类型搜索查询、消费查询结果，并将索引连接到 Meilisearch HTTP 适配器。
- [Money — 币种感知的货币数值](/zh/docs/stdlib/money) — 带有 ISO 4217 辅币单位的 Currency 类型、支持币种正确算术运算与公平分摊（fair-split）的 Money 类型，以及针对不兼容币种的显式错误处理。
