---
id: "page:/zh/docs/category/stdlib-data"
slug: "/zh/docs/category/stdlib-data"
title: "数据"
description: "数据分类下的 Verum 文档页面索引。"
locale: "zh"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "fa343c8a6b3848a5"
---

# 数据 {#data}

浏览 **数据** 中的所有指南与参考页面：

- [core.database — 原生 SQLite（代号 "loom"）](/zh/docs/stdlib/database) — SQLite 3.x 的纯 Verum 重写实现——8 层存储栈（L0 VFS 至 L7 API），具备基于 Actor 的页管理器、CBGR（基于能力与代际的引用）区域页缓存、WAL + 回滚日志以及经 SMT 验证的 B 树与 WAL 不变量。
- [Loom — SQLite 引擎深度解析](/zh/docs/stdlib/database-sqlite-architecture) — core.database.sqlite.native 的逐层架构——从 VFS 到公共 API，包含模块级拆解、数据流、不变量及对应规范章节链接。
- [core.database.postgres — 纯 Verum PostgreSQL 驱动](/zh/docs/stdlib/database-postgres) — PostgreSQL v3 线协议的纯 Verum 实现——无 libpq，无 FFI 垫片。支持仿射事务、查询取消、LISTEN/NOTIFY、COPY 流式传输、SCRAM-SHA-256 认证以及带预编译语句缓存的扩展协议。
- [core.database.mysql — 纯 Verum MySQL 8 驱动](/zh/docs/stdlib/database-mysql) — MySQL 8 二进制协议的纯 Verum 实现——无 libmysqlclient，无 FFI 垫片。支持仿射事务、COM_STMT_PREPARE/EXECUTE 预编译语句、caching_sha2_password 认证以及 REPEATABLE READ 默认隔离级别。
- [Money — 感知币种的货币值](/zh/docs/stdlib/money) — 带有 ISO 4217 辅币单位的 Currency 类型，以及具备币种正确性算术运算、公平分摊（fair-split）和跨币种不兼容显式错误的 Money 类型。
- [storage](/zh/docs/stdlib/storage) — 抽象对象存储子系统——ObjectStore 协议 + 具体适配器（当前支持 S3 兼容存储；未来将支持 GCS / Azure Blob / 本地文件系统）。
- [cache](/zh/docs/stdlib/cache) — 抽象缓存子系统——CacheBackend 协议 + 具体适配器（Redis，未来将支持 LRU / Memcached）。
- [search](/zh/docs/stdlib/search) — 构造类型化搜索查询、消费结果并将索引连接到 Meilisearch HTTP 适配器。
- [redis](/zh/docs/stdlib/redis) — 多用途 Redis 子系统——RESP3 客户端 + 命令 + 发布/订阅 + 流 + 事务 + 脚本。
- [archive](/zh/docs/stdlib/archive) — 创建 tar 归档、检查借用条目视图，并验证完整的有界归档流。
- [configuration](/zh/docs/stdlib/configuration) — 通用配置子系统——支持跨格式（TOML / YAML / JSON / INI / env）的解析、序列化、验证、转换、合并与插值。
