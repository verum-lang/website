---
sidebar_position: 1
title: Visão geral da biblioteca padrão
description: Uma biblioteca padrão Verum coerente — 53 módulos centrais organizados em uma hierarquia de dependências em 9 anéis, índice rápido de tarefas, tipos semânticos e disponibilidade em tempo de execução.
locale: "pt-br"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/pt-br/docs/stdlib/overview"
---

# Visão geral da biblioteca padrão {#standard-library-overview}

Verum distribui **uma única** biblioteca padrão — **`core`** — escrita em Verum e compilada em um arquivo VBC pré-compilado embutido (`runtime.vbca`). **Não há divisão entre `core` e `std`**: o vocabulário fundamental (`Maybe`, `Result`, `List`, `Text`), interfaces diretas de sistema operacional, concorrência estruturada, redes, bancos de dados, criptografia, matemática em Verum puro (substituindo a `libm` da libc) e primitivas de verificação vivem todos sob `core/`.

Em vez de dividir bibliotecas ao longo de uma fronteira de alocador, Verum organiza capacidades em perfis `@cfg(runtime = "...")` (`full`, `single_thread`, `no_async`, `no_heap`, `embedded` e `no_runtime` (`"none"`)) e carrega módulos sob demanda a partir de `runtime.vbca` conforme a alcançabilidade pelo seu grafo de `mount`.

## Início rápido {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // O vocabulário da linguagem (Maybe, Result, List, Map, Set, Text, Heap, assert)
    // fica disponível automaticamente por meio de core.prelude; `print` é um comando integrado do compilador.
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## Eu quero… — Índice rápido de tarefas {#i-want-to-quick-task-index}

| Tarefa | Comece aqui |
| --- | --- |
| Usar `Maybe`, `Result`, `Iterator`, `Heap`, `Shared`, `Cow`, `Cell`, retentativas, semver ou globs | [`core.base`](/pt-br/docs/stdlib/base) |
| Trabalhar com `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`, caches LRU ou grafos | [`core.collections`](/pt-br/docs/stdlib/collections) |
| Processar `Text` UTF-8, formatação, expressões regulares ou números exatos `Decimal` / `BigInt` | [`core.text`](/pt-br/docs/stdlib/text), [`core.text.numeric.decimal`](/pt-br/docs/stdlib/decimal) |
| Ler/gravar arquivos, manipular caminhos, usar stdio ou iniciar processos filhos | [`core.io`](/pt-br/docs/stdlib/io) |
| Medir `Duration`, `Instant` monotônico ou `SystemTime` de relógio de parede | [`core.time`](/pt-br/docs/stdlib/time) |
| Escrever concorrência estruturada (`Future`, tarefas, nurseries, canais, `select`, temporizadores, geradores) | [`core.async`](/pt-br/docs/stdlib/async) |
| Sincronizar threads (`Atomic*`, `Mutex`, `RwLock`, `Once`, `Barrier`, `WaitGroup`) | [`core.sync`](/pt-br/docs/stdlib/sync) |
| Configurar executores, pools de threads, alocadores de pilha/arena ou árvores de supervisão OTP | [`core.runtime`](/pt-br/docs/stdlib/runtime) |
| Injetar serviços em tempo de execução (`context`, `provide`, `using [...]`, escopos, provedores) | [`core.context`](/pt-br/docs/stdlib/context) |
| Construir um servidor HTTP/1.1, HTTP/2, HTTP/3, TLS, WebSocket ou REST (Weft) | [`core.net`](/pt-br/docs/stdlib/net), [`core.net.weft`](/pt-br/docs/stdlib/net/weft/overview), [`core.net.http2`](/pt-br/docs/stdlib/http2), [QUIC e HTTP/3](/pt-br/docs/stdlib/quic-http3) |
| Analisar JSON, CBOR, MessagePack, Base64, Hex, DER, PEM, Protobuf ou configurações TOML/YAML/INI | [`core.encoding`](/pt-br/docs/stdlib/encoding), [`core.configuration`](/pt-br/docs/stdlib/configuration), [`core.protobuf`](/pt-br/docs/stdlib/protobuf) |
| Consultar SQLite (motor em Verum puro), PostgreSQL ou MySQL com transações afins | [`core.database`](/pt-br/docs/stdlib/database), [`postgres`](/pt-br/docs/stdlib/database-postgres), [`mysql`](/pt-br/docs/stdlib/database-mysql) |
| Conectar ao Redis, armazenamento de objetos compatível com S3, caches ou MeiliSearch | [`core.redis`](/pt-br/docs/stdlib/redis), [`core.storage`](/pt-br/docs/stdlib/storage), [`core.cache`](/pt-br/docs/stdlib/cache), [`core.search`](/pt-br/docs/stdlib/search) |
| Comprimir dados (`gzip`, `zstd`, `brotli`, `lz4`) ou ler/gravar arquivos `tar` / `zip` | [`core.compress`](/pt-br/docs/stdlib/compress), [`core.archive`](/pt-br/docs/stdlib/archive) |
| Calcular hashes, MACs, valores aleatórios seguros/determinísticos ou comparações em tempo constante | [`core.hash`](/pt-br/docs/stdlib/hash), [`core.mac`](/pt-br/docs/stdlib/mac), [`core.random`](/pt-br/docs/stdlib/random), [`core.subtle`](/pt-br/docs/stdlib/subtle) |
| Criptografar, assinar (Ed25519/RSA), verificar X.509/JWT/OIDC/TUF/Sigstore ou obter segredos | [`core.security`](/pt-br/docs/stdlib/security), [visão geral de segurança](/pt-br/docs/stdlib/security/overview) |
| Construir ferramentas CLI, pipelines de shell (`sh#"..."`) ou UIs de terminal interativas | [`core.cli`](/pt-br/docs/stdlib/cli), [`core.shell`](/pt-br/docs/stdlib/shell), [`core.term`](/pt-br/docs/stdlib/term) |
| Emitir traces OpenTelemetry, métricas Prometheus, tratar sinais Unix ou inspecionar dumps de pânico | [`core.tracing`](/pt-br/docs/stdlib/tracing), [`core.metrics`](/pt-br/docs/stdlib/metrics), [`core.signal`](/pt-br/docs/stdlib/signal), [`core.diagnostics`](/pt-br/docs/stdlib/diagnostics) |
| Calcular álgebra linear, autodiff, tensores, SIMD portável ou aritmética monetária exata ISO 4217 | [`core.math`](/pt-br/docs/stdlib/math), [`core.simd`](/pt-br/docs/stdlib/simd), [`core.money`](/pt-br/docs/stdlib/money) |
| Gerar IDs UUID/ULID/NanoID/Snowflake, embutir scripts Verum ou inspecionar cogs `.vbca` | [`core.id`](/pt-br/docs/stdlib/id), [`core.script`](/pt-br/docs/stdlib/script), [`core.cog`](/pt-br/docs/stdlib/cog) |
| Escrever metaprogramas em tempo de compilação, provas formais, APIs de verificação ou checagens ATS-V | [`core.meta`](/pt-br/docs/stdlib/meta), [`core.proof`](/pt-br/docs/stdlib/proof), [`core.verify`](/pt-br/docs/stdlib/verify), [`core.architecture`](/pt-br/docs/stdlib/architecture) |

## Módulos de nível superior {#top-level-modules}

`core/` publica **53 módulos de nível superior** (51 diretórios de módulos mais `core/diagnostics.vr` e `core/signal.vr`), agrupados abaixo em 12 domínios.

### 1. Vocabulário central e memória {#1-core-vocabulary-memory}

| Módulo | Propósito |
| --- | --- |
| [`core.base`](/pt-br/docs/stdlib/base) | `Maybe`, `Result`, `Ordering`, `Iterator`, protocolos de operadores e capacidades, `Heap`, `Shared`, `Cow`, `Cell`/`RefCell`, `panic`/`assert`, `env`, `serde`, `semver`, `glob`, `retry` |
| [`core.collections`](/pt-br/docs/stdlib/collections) | `List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BTreeSet`, `BinaryHeap`, `LruCache`, `BloomFilter`, `Graph` |
| [`core.text`](/pt-br/docs/stdlib/text) | `Text` UTF-8, `Char`, `TextBuilder`, formatação, `Regex` em Verum puro, literais marcados, case-folding, numéricos exatos ([`Decimal`](/pt-br/docs/stdlib/decimal), `BigInt`, `BigDecimal`, `Rational`, `modular`) |
| [`core.mem`](/pt-br/docs/stdlib/mem) | Alocador CBGR, `AllocationHeader` de 32 bytes, `ThinRef`/`FatRef`, capacidades, épocas, hazard pointers, arenas |
| [`core.intrinsics`](/pt-br/docs/stdlib/intrinsics) | Intrínsecos do compilador: aritmética, bitwise, ponto flutuante, memória, atômicos, SIMD, runtime e operações de baixo nível específicas de arquitetura `@llvm_only` |

### 2. Sistema, E/S e tempo {#2-system-i-o-time}

| Módulo | Propósito |
| --- | --- |
| [`core.sys`](/pt-br/docs/stdlib/sys) | Bootstrap do kernel V-LLSI: syscalls diretas de SO (Linux), `libSystem` (macOS), `kernel32`/`ntdll` (Windows), `IOEngine`, MMIO, interrupções, `embedded`/`no_runtime` |
| [`core.io`](/pt-br/docs/stdlib/io) | Protocolos `Read`/`Write`/`BufRead`, `File`, `Path`, operações de sistema de arquivos, stdio, processos filhos |
| [`core.time`](/pt-br/docs/stdlib/time) | `Duration`, `Instant` monotônico, `SystemTime` de relógio de parede |
| [`core.signal`](/pt-br/docs/stdlib/signal) | Assinaturas assíncronas de sinais Unix (`linux` / `macos`) (`ctrl_c`, `terminate`, `signal_stream`, `SignalStream`) |

### 3. Concorrência, runtime e contextos {#3-concurrency-runtime-contexts}

| Módulo | Propósito |
| --- | --- |
| [`core.sync`](/pt-br/docs/stdlib/sync) | `Atomic*`, `Mutex`, `RwLock`, `Once`, `OnceLock`, `Condvar`, `Semaphore`, `Barrier`, `WaitGroup` |
| [`core.async`](/pt-br/docs/stdlib/async) | `Future`, `Task`, nurseries estruturados, canais, `select`, `join`, intervalos/temporizadores assíncronos, geradores, cancelamento |
| [`core.runtime`](/pt-br/docs/stdlib/runtime) | Perfis modulares de runtime, executor com roubo de trabalho, threads de SO e pool de threads, `ExecutionEnv`, estratégias de recuperação, árvores de supervisão OTP, alocadores de pilha/arena |
| [`core.context`](/pt-br/docs/stdlib/context) | Injeção de dependências em tempo de execução que sustenta `context`, `provide` e `using [...]`: escopos, provedores, erros de contexto, contratos de serviço padrão |

### 4. Redes e malha de serviços {#4-networking-service-mesh}

| Módulo | Propósito |
| --- | --- |
| [`core.net`](/pt-br/docs/stdlib/net) | Endereços IP/CIDR, DNS, sockets TCP/UDP/Unix, TLS 1.3, HTTP/1.1, [HTTP/2](/pt-br/docs/stdlib/http2), [QUIC e HTTP/3](/pt-br/docs/stdlib/quic-http3), WebSocket, [proxy](/pt-br/docs/stdlib/proxy), framework de servidor [Weft](/pt-br/docs/stdlib/net/weft/overview) |
| [`core.mesh`](/pt-br/docs/stdlib/mesh) | Integração de malha de serviços sem proxy: cliente Envoy xDS v3 (ADS) e cliente/CRDs Kubernetes Gateway API v1 |

### 5. Formatos de dados, compressão e configuração {#5-data-formats-compression-configuration}

| Módulo | Propósito |
| --- | --- |
| [`core.encoding`](/pt-br/docs/stdlib/encoding) | JSON (RFC 8259), JSON Pointer, JCS, CBOR, MessagePack, Base64, Base32, Hex, PEM, DER, varint |
| [`core.protobuf`](/pt-br/docs/stdlib/protobuf) | Codec do formato de transmissão Protocol Buffers e leitor em fluxo |
| [`core.compress`](/pt-br/docs/stdlib/compress) | `Codec` unificado sobre gzip, deflate, zlib, brotli, zstd e lz4 |
| [`core.archive`](/pt-br/docs/stdlib/archive) | Formatos de contêiner (`tar`/USTAR/PAX, `zip`, `ar`, `cpio`) componíveis sobre `core.compress` |
| [`core.configuration`](/pt-br/docs/stdlib/configuration) | Árvore universal `ConfigValue` entre TOML, YAML, JSON, INI e fontes de ambiente com conversão entre formatos e `LossPolicy` |

### 6. Bancos de dados, cache e armazenamento {#6-databases-caching-storage}

| Módulo | Propósito |
| --- | --- |
| [`core.database`](/pt-br/docs/stdlib/database) | Framework de cliente DB Spindle: motor SQLite em Verum puro, adaptadores [PostgreSQL](/pt-br/docs/stdlib/database-postgres) e [MySQL](/pt-br/docs/stdlib/database-mysql) com `Transaction` afim, backup online, hooks, E/S de BLOB, `LISTEN/NOTIFY` e `COPY` |
| [`core.redis`](/pt-br/docs/stdlib/redis) | Cliente RESP3, comandos tipados, pub/sub, streams, transações e scripting Lua |
| [`core.cache`](/pt-br/docs/stdlib/cache) | Protocolo abstrato `CacheBackend` com adaptadores em memória, Redis e multicamadas |
| [`core.storage`](/pt-br/docs/stdlib/storage) | Protocolo abstrato `ObjectStore` com adaptadores `MemoryObjectStore` thread-safe e compatível com S3 (SigV4) |
| [`core.search`](/pt-br/docs/stdlib/search) | Protocolo abstrato `SearchIndex` com álgebra de consultas facetadas, `MemorySearchIndex` thread-safe e adaptador Meilisearch |
| [`core.money`](/pt-br/docs/stdlib/money) | Descritores `Currency` ISO 4217, aritmética `Money` exata em unidades mínimas e divisão justa |

### 7. Criptografia, segurança e identidade {#7-cryptography-security-identity}

| Módulo | Propósito |
| --- | --- |
| [`core.hash`](/pt-br/docs/stdlib/hash) | Resumos agrupados por garantia: `checksum` (CRC-32/32C), `fast` (XXH64/MurmurHash3/FNV), `crypto` (SHA-2, SHA-3/SHAKE, BLAKE3), `legacy` (SHA-1) |
| [`core.mac`](/pt-br/docs/stdlib/mac) | Autenticação de mensagens com chave: HMAC-SHA-1/256/384/512 e Poly1305 com verificação em tempo constante |
| [`core.random`](/pt-br/docs/stdlib/random) | `secure` (CSPRNG da plataforma) vs `deterministic` (PRNG reprodutível e distribuições) |
| [`core.subtle`](/pt-br/docs/stdlib/subtle) | Comparação em tempo constante e zeramento resistente a otimizações |
| [`core.id`](/pt-br/docs/stdlib/id) | Identificadores únicos: UUID, ULID, NanoID, Snowflake |
| [`core.security`](/pt-br/docs/stdlib/security) | Suíte de segurança consolidada ([visão geral](/pt-br/docs/stdlib/security/overview)): KDFs (HKDF, PBKDF2), cifras simétricas (AES, ChaCha20), AEADs (AES-GCM, ChaCha20-Poly1305), ECC (Ed25519, X25519, P-256, ECVRF, BLS12-381), RSA, HPKE, pós-quântica (ML-KEM, ML-DSA, SLH-DSA/SPHINCS+), ZK (Halo2, STARK), X.509/PKI, JWT/COSE/OTP/WebAuthn/OIDC, TUF/Sigstore/SLSA/logs de transparência, identidade de carga de trabalho SPIFFE, gerenciadores de segredos (Vault, AWS, GCP), rótulos de fluxo de informação, regiões de memória e capacidades em tempo de execução |

### 8. Observabilidade e diagnóstico {#8-observability-diagnostics}

| Módulo | Propósito |
| --- | --- |
| [`core.tracing`](/pt-br/docs/stdlib/tracing) | `TraceId`/`SpanId` compatíveis com OpenTelemetry, `Span`, amostradores, processadores, exportadores e propagação W3C Trace Context |
| [`core.metrics`](/pt-br/docs/stdlib/metrics) | `Counter`, `UpDownCounter`, `Gauge`, `Histogram` sem bloqueio, `Registry` de cardinalidade limitada, medidores EWMA e formato textual Prometheus |
| [`core.diagnostics`](/pt-br/docs/stdlib/diagnostics) | Guarda-chuva de introspecção somente leitura em tempo de execução: `PanicReport`, `MemHeaderView`, `CallFrame`, anel de auditoria de capacidades CBGR (`CapEvent`) e `TaskInfo` assíncrono |

### 9. CLI, shell e UI de terminal {#9-cli-shell-terminal-ui}

| Módulo | Propósito |
| --- | --- |
| [`core.cli`](/pt-br/docs/stdlib/cli) | Análise declarativa de argv, argumentos com tipos de refinamento, `AppBuilder`, ajuda adaptativa, completações de shell/manpages, códigos `sysexits` |
| [`core.shell`](/pt-br/docs/stdlib/shell) | Literais marcados `sh#"..."`, escape seguro, pipelines em fluxo tipados, DSLs de comandos Git e Docker, tratamento protegido de sinais |
| [`core.term`](/pt-br/docs/stdlib/term) | Framework TUI em 7 camadas: E/S bruta (`termios`/`wincon`), eventos, estilização, renderização por célula, motor de layout, widgets, aplicações em arquitetura Elm |

### 10. Matemática e computação vetorial {#10-math-vector-compute}

| Módulo | Propósito |
| --- | --- |
| [`core.math`](/pt-br/docs/stdlib/math) | Matemática em Verum puro (substituição da `libm`), funções elementares/especiais, álgebra linear, autodiff, EDOs, otimização, tensores, redes neurais, teoria dos tipos HoTT/cúbica e frameworks formais |
| [`core.simd`](/pt-br/docs/stdlib/simd) | Tipos e operações SIMD portáveis: `Vec<T, N>`, `Mask<N>`, gather/scatter, reduções, shuffles |

### 11. Metaprogramação, ferramental e verificação {#11-metaprogramming-tooling-verification}

| Módulo | Propósito |
| --- | --- |
| [`core.meta`](/pt-br/docs/stdlib/meta) | Programação em tempo de compilação: `TokenStream`, reflexão de AST, `TypeInfo`, `BuildAssets`, `quote { ... }`, `@derive` |
| [`core.cog`](/pt-br/docs/stdlib/cog) | Ferramental de pacotes: `CogManifest` tipado, leitor de arquivos `.vbca`, envelopes de assinatura Ed25519, resolvedor de dependências |
| [`core.script`](/pt-br/docs/stdlib/script) | Scripting embutido: compilar e executar scripts Verum no próprio processo sobre o interpretador VBC |
| [`core.proof`](/pt-br/docs/stdlib/proof) | Código portador de prova, ponte com o núcleo, protocolo de reflexão e blocos de construção de táticas |
| [`core.verify`](/pt-br/docs/stdlib/verify) | API de verificação de primeira classe: níveis de verificação, tentativas de prova, certificados, checagens de coerência |
| [`core.architecture`](/pt-br/docs/stdlib/architecture) | Sistema de Tipos Arquiteturais (ATS-V): vocabulário `@arch_module` (`Foundation`, `MsfsStratum`, `Lifecycle`), tipos canônicos, catálogo de antipadrões, MTAC |

### 12. Semântica formal e fundamentos de teoria dos tipos {#12-formal-semantics-type-theory-foundations}

| Módulo | Propósito |
| --- | --- |
| [`core.types`](/pt-br/docs/stdlib/types) | Kinds polimórficos, teoria quantitativa dos tipos (QTT) e teoria dos tipos em dois níveis (2LTT) |
| [`core.logic`](/pt-br/docs/stdlib/logic) | Núcleos de lógica modal (Kripke), linear e de separação |
| [`core.concurrency`](/pt-br/docs/stdlib/concurrency) | Modelos tipados de concorrência: processos de cálculo π e tipos de sessão |
| [`core.control`](/pt-br/docs/stdlib/control) | Continuações delimitadas (`shift` / `reset`) |
| [`core.eval`](/pt-br/docs/stdlib/eval) | Álgebra de termos call-by-push-value (CBPV) |
| [`core.action`](/pt-br/docs/stdlib/action) | Dualidade Áctica/Ôntica: articulações, atuações, primitivas ε, mônadas computacionais, desenhos de lúdica, coerência de calibre |
| [`core.theory_interop`](/pt-br/docs/stdlib/theory-interop) | Registro de teorias, tradução por extensão de Kan, auditoria de coerência de descida e protocolo de intercâmbio JSON-RPC |

:::info{title="Sobre core.prelude e core/target"}
- **`core.prelude`** é definido inline dentro de `core/mod.vr` e importado automaticamente em todo módulo Verum (salvo quando suprimido com `@no_implicit_prelude`). Ele segue uma **lei estrita de inclusão na linguagem**: reexporta apenas o que a gramática, o verificador de tipos e `@derive(...)` exigem (`Maybe`, `Result`, `Ordering`, protocolos/operadores/erros centrais, o modelo `Iterator` e construtores de intervalo, auxiliares `panic`/`assert`, `Heap`/`Shared`/`Cow`/`Cell`/`RefCell`, métodos primitivos, coerções, `Text`, `format_debug`/`format_debug_text`, além de `List`/`Map`/`Set` diretamente de seus módulos definidores no Anel 0). `print` é um comando integrado do compilador em vez de uma reexportação do prelúdio, e bibliotecas como `io`, `sync`, `time`, `math` e serviços padrão de `context` são sempre montados explicitamente.
- **`target`** é atribuído ao Anel 1 em `core/rings.toml` para descritores de alvo de plataforma, enquanto o diretório `core/target/` em disco armazena artefatos locais de compilação e auditoria em vez de um módulo publicado da biblioteca padrão no nível superior.
:::

## Arquitetura em camadas {#layered-architecture}

A hierarquia de dependências da biblioteca padrão é **dados declarativos, aplicados em todo pull request**. `core/rings.toml` atribui cada módulo (e submódulo refinado) a um de **9 anéis** (`0`, `0.5`, `1`, `1.5`, `2`, `3`, `4`, `5`, `5.5`), e `scripts/ci/check_core_rings.py` verifica o grafo real de `mount` em relação a ele:

```sh
python3 scripts/ci/check_core_rings.py
```

Um mount raiz (`mount core.*;`) conta como dependência sobre toda a superfície de reexportação em `core/mod.vr`. Anéis inferiores usam mounts seletivos para os módulos definidores, de modo que nunca criem arestas ascendentes.

| Anel | Nome da camada | Membros (`core/rings.toml`) |
| --- | --- | --- |
| **0** | `primitive` *(coesivo)* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *(coesivo)* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (incluindo `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**A lei dos anéis:** um módulo no anel *N* só pode depender de anéis estritamente abaixo de *N*. Dois anéis são marcados como *coesivos* porque dependências mútuas dentro deles são intrínsecas, e não acidentais: no Anel 0, `Maybe` ↔ `Result` e `base` ↔ `intrinsics` / `collections.list` formam um único vocabulário inseparável da linguagem; no Anel 1, `sync.atomic` baseado em futex chama `sys` enquanto a inicialização de `sys` usa atômicos, e `intrinsics.lowlevel` lê tabelas de recursos de CPU de `sys` enquanto `sys` se apoia em intrínsecos.

**A alocação nos anéis segue as arestas reais de dependência, não tópicos:**

- **Vocabulário da linguagem no Anel 0:** `collections.{list, map, set, slice}` e `text.{text, char, binary64}` ficam no Anel 0 porque `base` e o prelúdio dependem diretamente deles, enquanto o restante de `collections` (árvores B, deques, caches LRU, filtros de Bloom) e `text` (regex, formatadores) permanecem no Anel 2.
- **Contratos sem dependências no Anel 0.5:** `context.random` e `base.serde` declaram protocolos e assinaturas de `context` apenas sobre tipos do Anel 0, permitindo que módulos matemáticos e de codificação do Anel 2 façam referência a eles sem depender para cima de serviços do Anel 3.
- **Fronteira de plataforma no Anel 1:** `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd` portável, `net.addr` no nível de valor e `base.env` formam a fronteira de SO e hardware; `simd.bytes` de varredura de bytes em nível mais alto, `net.url` e `sys.interrupt` ficam no Anel 2, e `sys.signal` fica no Anel 3.
- **Primitivas de bytes no Anel 1.5:** resumos, MACs, entropia, operações em tempo constante, curvas, KDFs (`hkdf`, `pbkdf2`), cifras e AEADs ficam abaixo do Anel 2 e do Anel 5 para que `collections`, `encoding`, `cog` e TLS/QUIC nunca dependam para cima da pilha completa de `security`.
- **Serviços de runtime no Anel 3:** `runtime.thread`, `runtime.pool`, `signal` e `sys.signal` ficam no Anel 3 ao lado de `async` e `runtime`, enquanto as metades de cliente em rede (`sigstore`, `tuf`, `oidc`, `secrets`, clientes de revogação `x509`, `spiffe.workload_api`, `mesh.xds.client`, `mesh.k8s`) ficam no Anel 5.5 acima de `net`.

Para a lei completa dos anéis, exceções declaradas e regras de aplicação em CI, consulte a [arquitetura de anéis da biblioteca padrão](/pt-br/docs/architecture/stdlib-ring-architecture).

## Tipos semanticamente honestos — guia de consulta rápida {#semantic-honest-types-the-cheat-sheet}

| Use isto | Não isto (em outras linguagens) |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>` (com contagem atômica de referências; rastreado pelo CBGR) |
| `Cow<T>` | `Cow<T>` (empréstimo copy-on-write, posse própria na mutação) |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## Convenções de nomenclatura {#naming-conventions}

- **Tipos:** `UpperCamelCase` (`List`, `MutexGuard`, `PanicReport`).
- **Protocolos:** `UpperCamelCase`, em formato de verbo ou capacidade (`Clone`, `Display`, `Iterator`, `Read`).
- **Funções e métodos:** `snake_case`.
- **Constantes:** `UPPER_SNAKE_CASE`.
- **Módulos:** `lower_snake_case`.

## Runtime e dependências externas {#zero-ffi}

A biblioteca padrão é escrita em Verum, e seus intrínsecos VBC são rebaixados para tratadores do interpretador (Nível 0) ou código nativo de destino (Nível 1). Programas AOT gerados têm como alvo interfaces diretas de SO, sem dependência de libc fora da ABI documentada de `libSystem` no macOS: syscalls diretas no Linux e FreeBSD, `libSystem.B.dylib` no macOS e `kernel32.dll` + `ntdll.dll` no Windows. Alguns caminhos de runtime emitidos ainda possuem violações registradas dessa fronteira. A CLI hospedeira e o interpretador podem vincular bibliotecas básicas do SO, mantendo-se autônomos em um SO compatível limpo sem instalações adicionais de terceiros.

Consulte a [arquitetura AOT sem libc](/pt-br/docs/architecture/no-libc-architecture) e os [requisitos de compilação cruzada](/pt-br/docs/tooling/build-system#cross-compilation) para o contrato completo de fronteira.

## Disponibilidade em tempo de execução e ressalvas de plataforma {#tier-specific-availability}

Todos os **53 módulos de nível superior** compilam de forma limpa para o arquivo `runtime.vbca` embutido. A disponibilidade de submódulos individuais em tempo de execução depende das portas de SO/arquitetura de destino, dos perfis de runtime e da cobertura atual de vinculação do runtime.

### Perfis de runtime (`@cfg(runtime = "...")`) {#runtime-profiles-cfg-runtime}

A biblioteca padrão é organizada em torno de seis perfis de runtime:

| Perfil | Executor assíncrono | Heap | Threads | Alvo típico |
| --- | --- | --- | --- | --- |
| `full` | Roubo de trabalho | Alocador do sistema | Threads de SO | Servidores, CLIs, apps desktop |
| `single_thread` | Cooperativo | Alocador do sistema | Thread única | WASM, hosts single-core |
| `no_async` | Nenhum (E/S bloqueante) | Alocador do sistema | Threads de SO | Ferramentas síncronas em lote |
| `no_heap` | Cooperativo | Pilha / arenas fixas | Thread única | Tempo real, segurança crítica |
| `embedded` | Nenhum | Pilha / arenas fixas | Thread única | Microcontroladores, bare metal |
| `no_runtime` (`"none"`) | Stubs | Nenhum | Thread única | Autônomo / sem runtime de SO |

:::note{title="Comportamento atual de seleção de perfis"}
A geração padrão do arquivo `runtime.vbca` exclui os módulos `embedded` e `none` (`no_runtime`) (`core/sys/embedded.vr` e `core/sys/no_runtime.vr`), compilando os demais perfis em conjunto. A seleção personalizada de perfis `@cfg(runtime = "...")` via `verum.toml` ou flags de CLI ainda não está conectada ao `verum build`; consulte [perfis de runtime](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles) para detalhes.
:::

### Subárvores condicionadas por plataforma (`@cfg`) {#platform-gated-cfg-subtrees}

| Subárvore | Porta | Notas |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Apenas fluxos de sinais Unix. |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | Vinculações de syscall / ABI específicas de SO. |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | Alocador de pilha autônomo e stubs sem runtime. |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | Intrínsecos específicos de arquitetura; itens `@llvm_only` exigem AOT Nível 1. |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | Backends de terminal bruto por plataforma. |

### Implementações de domínio em Verum puro e rebaixamentos parciais restantes {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

Implementações de domínio em Verum puro compiladas diretamente em `runtime.vbca` incluem:

- **`core.security`**: emparelhamentos e assinaturas de limiar BLS12-381 em Verum puro, ML-KEM (FIPS 203), ML-DSA (FIPS 204), SLH-DSA / SPHINCS+ (FIPS 205), Halo2 + KZG10, STARK + FRI, API de carga de trabalho SPIFFE (gRPC/HTTP/2 sobre sockets de domínio Unix) e clientes de segredos.
- **`core.net`**: pilhas de transporte QUIC (`core.net.quic`) e HTTP/3 (`core.net.h3`, `core.net.http3`) em Verum puro, enquadramento, QPACK e camadas de registro/handshake TLS 1.3.
- **`core.mesh`**: cliente Envoy xDS v3 ADS em Verum puro (`core.mesh.xds.client` sobre `core.net.http2` + `core.protobuf.wire`) e cliente Kubernetes REST / Gateway API v1 (`core.mesh.k8s` sobre `core.net.http1_client` + `core.net.tls` + `core.encoding.json`).

Rebaixamentos parciais restantes em tempo de execução:

| Módulo | Subárvore parcial | Status atual |
| --- | --- | --- |
| [`core.math`](/pt-br/docs/stdlib/math) | [`core.math.cubical`](/pt-br/docs/reference/meta-functions#empty-face-glue) | Na face vazia, `@builtin_glue_empty` armazena a base global e `@builtin_unglue` a retorna. A construção em uma face não vazia não é suportada. |
| [`core.net`](/pt-br/docs/stdlib/net) | `core.net.quic.transport.batch_io` | Os intrínsecos opcionais de caminho rápido UDP em lote do SO (`sendmmsg`/`recvmmsg`) continuam parciais; a E/S QUIC padrão por datagrama único executa em Verum puro. |

Consulte a [convenção de status](/pt-br/docs/stdlib/status-convention) e o painel de status de cada módulo antes de depender de um caminho de backend específico.

## Navegando pela stdlib {#browsing-the-stdlib}

```bash
verum doc --open                   # gera e abre a documentação HTML para o projeto atual
verum doc --format json            # saída legível por máquina
```

:::warning{title="Flags suportadas de verum doc"}
`verum doc` documenta o projeto atual (`verum.toml` + `src/`) a partir de comentários doc, não aceita argumento posicional de módulo e suporta `--open`, `--format`, `--no-deps` e `--document-private-items`. Não existe subcomando `verum api` nem flag `--search` em `verum doc`. O código-fonte da biblioteca padrão reside em `core/`.
:::

## Sistema de selos de status da stdlib {#stdlib-status-badge-system}

O painel de status de um módulo resume sua cobertura de conformidade. Leia o status em conjunto com os detalhes da API e do backend e com as limitações conhecidas. Um resultado no interpretador não estabelece paridade nativa, e um construtor bem-sucedido não estabelece correção de limpeza ou de ciclo de vida.

### Palavras-chave de status {#status-keywords}

A [convenção de status](/pt-br/docs/stdlib/status-convention#status-keywords) define cada rótulo. `unaudited` significa que nenhuma avaliação de conformidade foi publicada para a superfície; o inventário de conformidade chama isso de `undocumented`. `unverified` significa que nenhum resultado de aprovação ou falha é afirmado.

### Detalhes de cobertura {#coverage-details}

Um painel pode descrever as APIs cobertas e listar limitações específicas por área. O corpo do módulo e a auditoria de conformidade vinculada fornecem o escopo de reprodução e execução. As tabelas do módulo distinguem declarações de ciclo de vida, cobertura de backend e presença de uma suíte de testes; esses são fatos distintos.

### Atualização de status {#updating-status}

Uma mudança de cobertura requer evidência na auditoria de conformidade do módulo, seguida pelo inventário e por esta referência. Um rótulo por si só não estabelece novo comportamento. Consulte o [procedimento de atualização](/pt-br/docs/stdlib/status-convention#update-procedure).
