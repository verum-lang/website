---
id: "page:/pt-br/docs/category/stdlib-data"
slug: "/pt-br/docs/category/stdlib-data"
title: "Bancos de Dados, Cache e Armazenamento"
description: "Índice das páginas de documentação do Verum em Bancos de Dados, Cache e Armazenamento."
locale: "pt-br"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Bancos de Dados, Cache e Armazenamento {#databases-caching-storage}

Explore todos os guias e páginas de referência em **Bancos de Dados, Cache e Armazenamento**:

- [core.database — framework de banco de dados Spindle e SQLite nativo ("loom")](/pt-br/docs/stdlib/database) — Spindle — o framework unificado de banco de dados multimotor do Verum (SQLite, PostgreSQL, MySQL) com protocolos independentes de fornecedor, transações afins, pooling e o mecanismo SQLite embarcado em Verum puro ("loom").
- [Loom — análise aprofundada do mecanismo SQLite](/pt-br/docs/stdlib/database-sqlite-architecture) — Arquitetura por camadas de core.database.sqlite.native — do VFS à API pública, com detalhamento por módulo, fluxo de dados, invariantes e links para seções da especificação.
- [core.database.postgres — driver PostgreSQL em Verum puro](/pt-br/docs/stdlib/database-postgres) — Implementação em Verum puro do protocolo de rede (wire protocol) v3 do PostgreSQL — sem libpq, sem shim de FFI. Transações afins, cancelamento de consultas, LISTEN/NOTIFY, streaming COPY, autenticação SCRAM-SHA-256 e protocolo estendido com cache de prepared statements.
- [core.database.mysql — driver MySQL 8 em Verum puro](/pt-br/docs/stdlib/database-mysql) — Implementação em Verum puro do protocolo binário do MySQL 8 — sem libmysqlclient, sem shim de FFI. Transações afins, prepared statements COM_STMT_PREPARE/EXECUTE, autenticação caching_sha2_password e isolamento padrão REPEATABLE READ.
- [redis](/pt-br/docs/stdlib/redis) — Subsistema Redis multifuncional — cliente RESP3 + comandos + pub/sub + streams + transações + scripting.
- [cache](/pt-br/docs/stdlib/cache) — Subsistema de cache abstrato — protocolo CacheBackend + adaptadores concretos (Redis, futuros LRU/Memcached).
- [storage](/pt-br/docs/stdlib/storage) — Subsistema abstrato de armazenamento de objetos — protocolo ObjectStore + adaptadores concretos (compatível com S3 hoje; GCS / Azure Blob / sistema de arquivos local no futuro).
- [search](/pt-br/docs/stdlib/search) — Construa consultas de busca tipadas, consuma resultados e conecte um índice ao adaptador HTTP do Meilisearch.
- [Money — valor monetário com reconhecimento de moeda](/pt-br/docs/stdlib/money) — Tipo Currency com unidades menores ISO 4217, tipo Money com aritmética correta por moeda, divisão justa (fair-split) e erros explícitos para moedas incompatíveis.
