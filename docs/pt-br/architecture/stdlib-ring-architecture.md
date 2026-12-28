---
sidebar_position: 21
title: Arquitetura em Anéis da Biblioteca Padrão
description: A arquitetura de dependências acíclica de nove anéis do core/ da Verum, anéis coesos, perfis de runtime e o arquivo pré-compilado .vbca.
locale: "pt-br"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/pt-br/docs/architecture/stdlib-ring-architecture"
---

# Arquitetura em Anéis da Biblioteca Padrão {#standard-library-ring-architecture}

A biblioteca padrão da Verum reside em uma única árvore em camadas — `core/` — governada por uma lei de dependências verificada por máquina em `core/rings.toml` e pré-compilada antecipadamente em um arquivo de bytecode embutido (`runtime.vbca`) com um arquivo auxiliar de metadados carregado sob demanda (`runtime.core_metadata`).

Cada módulo em `core/` pertence a um de **nove anéis ordenados**, desde o vocabulário primitivo da linguagem no Anel `0` até os clientes de integração com serviços remotos no Anel `5.5`. A lei governante é simples:

> **Um módulo no anel `N` pode depender apenas de anéis `< N`, ou aciclicamente dentro do anel `N`. Arestas ascendentes nunca existem, e ciclos intra-anel são proibidos fora de anéis coesos explicitamente declarados.**

```verum
// Imports seletivos explícitos mantêm honestas as dependências de anéis inferiores:
// importar o submódulo definidor aponta para o Anel 0 em vez do guarda-chuva do Anel 2.
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## Início rápido {#quick-start}

Combine primitivas do Anel 0 (`core.base`, `core.collections.list`,
`core.text.text`) do arquivo `core/` pré-compilado em um único script
executável (o Anel 1 contém a camada `platform` — `sys`, `mem`, `target`,
`sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` — e
o Anel 2 fornece os guarda-chuvas `core.collections` e `core.text`):

```verum
/// Anel 0 (`core.base`, `core.collections.list`, `core.text.text`) trabalhando juntos em um único script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. Por que uma Biblioteca `core/` Única em Camadas {#single-layered-core}

### Modelo Mental {#mental-model}

Em vez de dividir a biblioteca padrão em crates separados `core`, `alloc` e `std` — onde protocolos e adaptadores idênticos precisam ser duplicados entre fronteiras de crates — a Verum organiza toda a biblioteca como **um único `cog` `core/` unificado** compilado em `runtime.vbca`. Subconjuntos de capacidades específicos de cada alvo são selecionados em tempo de compilação por meio de perfis `@cfg(runtime = ...)`, em vez de trocar de crates de biblioteca.

### Perfis de Runtime (`@cfg(runtime = ...)`) {#runtime-profiles-cfg-runtime}

| Perfil | Seletor `@cfg` | Configuração de Runtime (`core.runtime`) | Capacidades e Caso de Uso Alvo |
|---|---|---|---|
| Completo | `@cfg(runtime = "full")` | `FullRuntime` | Executor assíncrono com work-stealing, alocador de heap CBGR, threads do SO, driver de E/S nativo (`io_uring` / `kqueue` / `IOCP`) |
| Thread única | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | Laço de eventos assíncrono de thread única para WASM e ambientes restritos |
| Sem assincronia | `@cfg(runtime = "no_async")` | `SyncRuntime` | E/S síncrona bloqueante e threads sem escalonador assíncrono |
| Sem heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | Alocadores de pilha, arena e pool fixo (`core.runtime.stack_alloc`) sem heap dinâmico |
| Embarcado | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | Intrínsecos centrais mínimos, buffers circulares estáticos e manipulador de pânico bare-metal para microcontroladores |
| Sem runtime | `@cfg(runtime = "none")` (também modo `no_runtime`) | `core.sys.no_runtime` | Stubs síncronos (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) com zero inicialização de runtime |

Durante a pré-compilação padrão do arquivo, `crates/verum_compiler/src/module_utils.rs` exclui submódulos de arquivo restringidos a runtimes reduzidos (`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — especificamente `core/sys/embedded.vr` e `core/sys/no_runtime.vr`) para que stubs de runtime reduzido nunca colidam com tipos de runtime completo em `runtime.vbca`. Portas de SO alvo e arquitetura alvo (`@cfg(target_os = ...)`, `@cfg(target_arch = ...)`) permanecem no grafo de módulos para que a compilação cruzada sempre enxergue todas as declarações de plataforma.

### Disciplina do Prelúdio Curado {#curated-prelude-discipline}

`core/mod.vr` impõe uma lei estrita de inclusão para `core.prelude`: **um nome só entra no prelúdio se a gramática da linguagem, o verificador de tipos ou `@derive` exigir que ele esteja no escopo em toda parte**.

- O prelúdio reexporta explicitamente submódulos curados de `base` (`maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, protocolos centrais de `iterator` e construtores de intervalo, `panic`, `memory`, `cell`, `primitives`, `coercion`), `Text`, formatadores de depuração direcionados ao compilador (`text.format.{format_debug, format_debug_text}`) e `List`, `Map`, `Set` montados diretamente a partir de seus submódulos definidores no Anel `0` (`collections.{list,map,set}`).
- Utilitários de domínio, primitivas de sincronização, funções matemáticas e serviços padrão de `context` (`Database`, `Logger`, `Clock`, `FileSystem`) nunca são exportados no ambiente de forma implícita — o código os monta explicitamente, honrando o princípio de dependência explícita da Verum.

---

## 2. A Lei de Dependências dos Nove Anéis (`core/rings.toml`) {#nine-ring-dependency-law}

A organização em camadas de `core/` é declarada como dados em `core/rings.toml`. Os anéis usam índices numéricos — incluindo índices fracionários (`0.5`, `1.5`, `5.5`) — porque a lei de dependências compara apenas a ordem numérica (`ring(src) < ring(dst)`). Inserir uma fronteira semântica intermediária custa apenas uma seção TOML, sem renumerar os anéis existentes.

```mermaid
flowchart BT
    R0["Anel 0 · primitive (coeso)<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Anel 0.5 · contract<br/>context.random, base.serde"]
    R1["Anel 1 · platform (coeso)<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Anel 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Anel 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Anel 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Anel 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Anel 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Anel 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### Lista Completa de Anéis {#complete-ring-roster}

Cada módulo da biblioteca padrão e cada sobrescrita de submódulo declarados em `core/rings.toml`:

| Anel | Nome | Coeso | Módulos Declarados (`core/rings.toml`) | Papel Arquitetural |
|---|---|---|---|---|
| `0` | `primitive` | Sim (`inherited_budget = 40`) | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | Vocabulário da linguagem nomeado pela gramática, verificador de tipos, `@derive` e prelúdio |
| `0.5` | `contract` | Não | `context.random`, `base.serde` | Contratos puros de protocolos e `context` que dependem apenas do Anel `0`, sem implementação de plataforma ou E/S |
| `1` | `platform` | Sim | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | Fronteira de hardware, metadados de alvo, primitivas SIMD, syscalls, alocador CBGR, ordenação de memória, ambiente de processo e valores de endereço |
| `1.5` | `byte-primitive` | Não | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | Computação pura sobre bytes: resumos criptográficos, MACs com chave, entropia, operações em tempo constante, curvas elípticas, KDFs, cifras e AEADs |
| `2` | `data` | Não | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | Contêineres, formatação, serialização, matemática algébrica, auxiliares SIMD em nível de bytes, análise de URL, auxiliares de interrupção, E/S síncrona, relógios de parede/monotônicos, travas e algoritmos de valor |
| `3` | `runtime` | Não | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | Serviços de execução: executores assíncronos, tarefas, canais, supervisão estruturada, escopos de contexto de DI, observadores de sinais, observabilidade e matemática apoiada em runtime |
| `4` | `language-services` | Não | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | Metaprogramação em tempo de compilação, manifestos/assinatura de pacotes, pontes para o núcleo de provas, APIs de verificação, scripting embarcado e diagnósticos |
| `5` | `domain` | Não | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | Subsistemas completos de aplicação: clientes SQLite/Postgres/MySQL, rede HTTP/TLS/QUIC, segurança X.509/políticas, TUI, DSLs de CLI/shell, adaptadores |
| `5.5` | `integration-client` | Não | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | Clientes de integração com chamadas de rede que ficam estritamente acima de `net` (Anel `5`) |

:::tip{title="O Posicionamento Segue a Garantia, Não o Assunto"}
Nomes de diretórios refletem assuntos voltados ao usuário, enquanto o posicionamento em anéis reflete **garantias de dependência**. Por exemplo, `security.cipher`, `security.aead`, `security.ecc` e `security.kdf.{hkdf,pbkdf2}` residem em `core/security/` porque são algoritmos criptográficos, mas ficam no Anel `1.5` para que TLS e QUIC em `net` (Anel `5`) possam cifrar pacotes sem criar um ciclo `net <-> security`. Inversamente, `security.x509.crl_client` e `ocsp_client` realizam idas e vindas HTTP e ficam no Anel `5.5` acima de `net`, enquanto a análise offline de certificados permanece no Anel `5`.
:::

---

## 3. Anéis Coesos, `inherited_budget` e Exceções Declaradas {#cohesive-rings-and-enforcement}

### Aplicação Mecânica na CI {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py` (invocado via `make check-rings`) analisa cada instrução `mount` em `core/**/*.vr` e impõe quatro invariantes:

```bash
# Aplica a lei de anéis (saída diferente de zero em qualquer módulo sem anel, aresta ascendente, ciclo ou violação de orçamento)
python3 scripts/ci/check_core_rings.py

# Imprime o censo completo de dependências entre módulos
python3 scripts/ci/check_core_rings.py --census
```

1. **Completude**: todo arquivo `.vr` em `core/` deve resolver para um anel pelo maior prefixo declarado em `core/rings.toml`. Adicionar um novo módulo de nível superior sem atribuir seu anel falha na porta de verificação.
2. **Proibição de arestas ascendentes**: qualquer `mount` do anel `rs` para o anel `rd` com `rd > rs` falha, a menos que esteja explicitamente listado em `[exceptions]`.
3. **Aciclicidade intra-anel**: arestas entre dois módulos diferentes no *mesmo* anel (`text -> collections`, `io -> time`) são estrutura lateral legal, mas qualquer ciclo entre duas unidades posicionadas separadamente em um anel não coeso falha na porta de verificação.
4. **Visibilidade completa de `mount`**:
   - **Mounts raiz (`mount core.*;` / `mount core.{...};`)** são expandidos para os submódulos definidores exatos reexportados por `core/mod.vr`, evitando que uma reexportação na raiz contrabandeie uma aresta ascendente para centenas de arquivos.
   - **Mounts relativos com `super.`** são resolvidos contra o sistema de arquivos para que subidas entre módulos (como `mount super.super.mem.allocator.{...};`) sejam verificadas de forma idêntica a mounts absolutos.
   - **Correspondência de caminhos sensível a maiúsculas e minúsculas** garante que macOS e Linux computem arestas de módulo idênticas quando o nome de um símbolo difere apenas em capitalização de um nome de arquivo (por exemplo, `collections.List` vs. `collections/list.vr`).

### Por que o Anel `0` e o Anel `1` são Coesos {#why-ring-0-and-ring-1-are-cohesive}

Um anel só define `cohesive = true` quando seus membros são mutuamente dependentes por necessidade matemática ou de sistemas, de modo que quebrar o ciclo forçaria duplicação artificial de código:

- **Anel `0` (`primitive`)**: `Maybe.ok_or` converte para `Result` enquanto `Result.ok` converte de volta para `Maybe`; `base` e `intrinsics` dependem mutuamente um do outro; `base` usa `List`, `Map`, `Set` e `Text` em assinaturas centrais enquanto `collections.list` depende de `base.{coercion,memory,ordering}`.
- **Anel `1` (`platform`)**: operações atômicas bloqueantes em `sync.atomic` invocam syscalls futex do SO em `sys.{linux,darwin,windows}.thread`, enquanto `sys.windows.winsock2` requer `AtomicInt` para proteger a inicialização do Winsock; `intrinsics.lowlevel` lê `sys.linux.auxv` para sondar capacidades da CPU enquanto `sys` se apoia em intrínsecos de baixo nível; `mem` invoca diretamente syscalls de memória virtual de `sys`.

A verificação de ciclos pula *apenas* os anéis explicitamente marcados com `cohesive = true`. Todo outro anel (`0.5`, `1.5`, `2`, `3`, `4`, `5`, `5.5`) impõe ordenação estrita de DAG entre suas unidades posicionadas.

### Resolução pelo Prefixo Mais Longo e Sobrescritas Estreitas de Submódulos {#longest-prefix-resolution-narrow-submodule-overrides}

O anel de um arquivo é resolvido pelo **maior prefixo declarado** em `core/rings.toml`. Isso permite que um único diretório voltado ao usuário abranja múltiplos anéis de forma limpa:

- **Sobrescritas rebaixadas**: `collections.{list,map,set,slice}` e `text.{text,char,binary64}` descem para o Anel `0` enquanto contêineres especializados (`deque`, `btree`, `bloom`) e regex/formatação permanecem no Anel `2`; `sync.atomic` e `net.addr` descem para o Anel `1` enquanto mutexes ficam no Anel `2` e resolução DNS (`net.resolve`) fica no Anel `5`; `net.url` desce para o Anel `2`.
- **Sobrescritas elevadas**: `base.serde` sobe para o Anel `0.5` (protocolos de serialização não usados pelo Anel `0`), `base.env` sobe para o Anel `1` (consultas ao ambiente do SO), `simd.bytes`, `sys.interrupt` e algoritmos de valor (`base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) sobem para o Anel `2`, e `sys.signal` sobe para o Anel `3` junto com `signal`.

Como a resolução por prefixo enxerga os módulos guarda-chuva em seu próprio anel, arquivos do Anel `0` devem importar os submódulos definidores (`mount core.collections.list.List;`) em vez do guarda-chuva do Anel `2` (`mount core.collections.List;`), o que introduziria uma dependência ascendente.

### A Catraca `inherited_budget` do Anel `0` {#the-ring-0-inheritedbudget-ratchet}

A herança pelo prefixo mais longo significa que um novo arquivo criado dentro de `core/base/` ou `core/intrinsics/` entra silenciosamente no Anel `0`, a menos que receba uma sobrescrita explícita. Para evitar inchaço da fundação sem exigir entradas repetitivas para cada arquivo primitivo, `[ring.0]` declara:

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` conta cada módulo que cai no Anel `0` unicamente por herdar um prefixo pai (excluindo entradas listadas explicitamente em `ring.0.modules`). A contagem pode diminuir livremente (e o verificador sugere reduzir o orçamento para travar reduções); exceder `inherited_budget` reprova a CI e exige posicionar o novo arquivo em seu anel verdadeiro ou justificar o aumento do orçamento em `core/rings.toml`.

### Exceções Declaradas (`[exceptions]`) {#declared-exceptions-exceptions}

Quando mover uma aresta em qualquer direção degradaria a arquitetura, `core/rings.toml` permite uma entrada de escopo estreito em `[exceptions]`. Toda exceção é **impressa em destaque a cada execução do verificador** (nunca ocultada) e deve documentar tanto por que as alternativas são piores quanto qual mudança arquitetural irá aposentá-la:

| Exceção Declarada | Motivo | Caminho de Aposentadoria |
|---|---|---|
| `base.memory -> mem` | Verificações de referência CBGR no Anel `0` precisam de `AllocationHeader`, `HEADER_SIZE` e `cbgr_alloc`/`cbgr_dealloc`, enquanto `mem` depende de syscalls `mmap` do SO no Anel `1`. | Separar `mem/header.vr` livre de syscalls para o Anel `0` e vincular a alocação diretamente via intrínsecos CBGR (ou separar a validação pura de referências dos auxiliares de alocação). |
| `random.deterministic -> math.constants` | A amostragem normal de Box-Muller no Anel `1.5` requer `PI`; elevar `random.deterministic` quebra `math.{tensor,simple}` do Anel `2`, enquanto rebaixar `math.constants` alarga o Anel `1` por um único consumidor. | Extrair amostradores transcendentais ou fornecer uma constante autocontida caso o Anel `1.5` venha a ser restringido apenas a PRNGs uniformes. |
| `random.deterministic -> math.elementary` | Distribuições transcendentais (`normal_01`, `exponential`, `gamma`) exigem `sqrt`, `log`, `cos`, `sin`, `exp`, `abs` e `floor` escalares. | Pareado com `math.constants` acima. |

---

## 4. Arquivo Pré-compilado (`.vbca` v1.2) e Metadados (`VRMETA2` v51) {#precompiled-archive-and-metadata}

Compilar todos os 53 módulos de nível superior de `core/` a partir do código-fonte a cada `verum check` ou `verum build` adicionaria uma latência de inicialização a frio proibitiva. Em vez disso, a Verum pré-compila `core/` uma vez em tempo de build da cadeia de ferramentas por meio do binário autônomo `verum_stdlib_precompiler` (`crates/verum_stdlib_precompiler/src/main.rs`) e embute as saídas verificadas diretamente no binário do compilador.

### Pipeline de Compilação e Política Estrita de Publicação {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` deliberadamente não carrega nenhum arquivo embutido (quebrando o ciclo ovo-e-galinha de bootstrap). Executando em uma pilha comum de worker do SO sob `verum_common::memory_budget::BudgetedAllocator`, `precompile_stdlib` (`crates/verum_compiler/src/precompile.rs`) executa cinco estágios atômicos:

1. **Snapshot do código-fonte e verificação da requisição**: tira um snapshot de `core/` em um diretório de preparação isolado para que edições concorrentes no workspace não corrompam a compilação.
2. **Compilação VBC de bootstrap**: executa `CompilationPipeline::compile_core` em todos os 53 módulos de nível superior (mais o `prelude` inline), usando um cache persistente opcional por módulo `.vbcm` indexado pelo resumo do compilador, alvo, modo de validação e AST do módulo. Qualquer erro de compilação aborta a publicação (`!result.errors.is_empty()` reprova a geração).
3. **Releitura do arquivo e geração de auxiliares**: relê e valida o `runtime.vbca` preparado, e então emite `runtime.core_metadata` (`VRMETA2\0` v51) e `runtime.symbol_graph` (índice pré-varrido de funções/símbolos para buscas rápidas e preguiçosas no arquivo).
4. **Assinatura de recibo e publicação atômica**: registra um resumo de conteúdo BLAKE3 no recibo de geração, renomeia atomicamente todas as saídas preparadas para o local definitivo e verifica o arquivo publicado contra o recibo.
5. **Embutimento no compilador**: `crates/verum_compiler/build.rs` embute `runtime.vbca`, `runtime.core_metadata` e `runtime.symbol_graph` no segmento de dados somente leitura (`.rodata`) do executável `verum`.

### Layout em Fio: `runtime.vbca` (VBCA v1.2) e `runtime.core_metadata` (`VRMETA2\0` v51) {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — Arquivo VBC v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ CABEÇALHO (32 bytes)                                                    │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ QUADROS DE MÓDULO E PÁGINAS COMPARTILHADAS COMPACTAS (SHARED_BASE)      │
│   FRAME    (tag 0): VbcModule base independente comprimido com zstd     │
│   PAGE     (tag 1): anchor_id + tabela de linhas + patches zstd +       │
│                     BLAKE3 (32B) (VBCA 1.2 adiciona preditor delta 8B)  │
│   FOLLOWER (tag 2): índice de 4 bytes da página dona (não recursivo)    │
├─────────────────────────────────────────────────────────────────────────┤
│ ÍNDICE (em index_offset)                                                │
│   Por módulo: nome, data_offset, data_size, content_hash, índices dep   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ CABEÇALHO (64 bytes, zero-copy em .rodata)                              │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (legível em O(1) sem decodificar)              │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ DIRETÓRIO COMPACTO (MetadataDirectory zstd, decodificado < 2 ms)        │
│   TOC de shards (offset, tamanhos, BLAKE3) + índices type/protocol/fn   │
│   + marcadores de coerção + ctors de variante + consts + decls context  │
├─────────────────────────────────────────────────────────────────────────┤
│ SHARDS POR MÓDULO (quadros ModuleMetadataShard zstd contíguos)          │
│   Verificados por BLAKE3, descompressão limitada, cache OnceLock        │
└─────────────────────────────────────────────────────────────────────────┘
```

Propriedades-chave de eficiência de ambos os formatos:

- **Páginas compartilhadas VBCA v1.2 (`crates/verum_vbc/src/archive/compact.rs`)**: múltiplos módulos serializados da stdlib compartilham grandes trechos de pools de constantes, descritores de tipo e tabelas correlacionadas `(FunctionId, StringId)`. Um quadro `PAGE` toma emprestado intervalos de bytes inalterados de uma única âncora `FRAME` normal (referências nunca são recursivas), verifica a integridade com uma impressão digital BLAKE3 de página de 32 bytes ao final e aplica um preditor delta reversível com passo de 8 bytes em longas sequências de literais correlacionados sem precisar analisar tabelas VBC. Um `PageCache` seguro para threads por arquivo armazena em cache bases e páginas decodificadas para que percorrer o arquivo nunca descomprima a mesma página duas vezes.
- **`VRMETA2\0` esquema v51 carregado sob demanda (`crates/verum_types/src/core_metadata_index.rs`, `crates/verum_compiler/src/embedded_stdlib_metadata.rs`)**: na inicialização, abre o arquivo auxiliar embutido em zero-copy diretamente de `.rodata`, lê o `content_hash` de 32 bytes em tempo constante e decodifica **apenas** `MetadataDirectory` (orçamento abaixo de 2 ms, zero shards de módulo materializados). A verificação de tipos decodifica quadros individuais `ModuleMetadataShard` sob demanda — verificando o resumo BLAKE3 de cada shard e limitando a saída zstd (teto de 32 MiB por shard, teto de 16 MiB para o diretório) — eliminando a análise redundante de `core/` a cada invocação do compilador.

---

## 5. Fronteiras de Subárvores de Plataforma e Runtime {#platform-and-runtime-boundaries}

Interfaces de SO específicas de plataforma, intrínsecos `@llvm_only` específicos de arquitetura e stubs de runtime reduzido são isolados atrás de portas de módulo `@cfg` explícitas para que anéis superiores portáteis nunca vazem dependências específicas de SO:

| Subárvore | Porta `@cfg` | Responsabilidade da Fronteira |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Observadores assíncronos de sinais pertencentes ao processo apoiados em `core.sys.{linux,darwin}.signal_watch` |
| `core.sys.linux` | `@cfg(target_os = "linux")` | ABI direta de kernel `syscall` / `svc #0`, `io_uring`, `epoll`, `inotify`, `auxv`, futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | ABI suportada de `libSystem.B.dylib`, `kqueue`, `errno` do Darwin, threading Mach / `ulock` |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2, IOCP, primitivas de sincronização do Windows |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | Alocador de pilha bare-metal, buffer circular estático, manipulador de pânico abort/halt |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` e `@cfg(runtime = "embedded")` | Stubs síncronos sem runtime (`block_on`, `spawn_sync`, `SyncChannel<T>`, `NoOpMutex<T>`) |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512, CPUID, MSR, E/S por porta, registradores privilegiados (`@llvm_only`) |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE, registradores de sistema, barreiras de memória, operações de cache (`@llvm_only`) |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | Modo de terminal bruto POSIX `termios` (`[Byte; 72]` Darwin LP64 / `[Byte; 36]` Linux `TCGETS`) |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Modos de entrada/saída da Console API do Windows e esperas de handle |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | Filas de tarefas compartilhadas de work-stealing / locais para executores assíncronos |

Fachadas portáteis ficam diretamente acima dessas subárvores protegidas para que os chamadores selecionem capacidades de hardware ou de SO por meio de uma API uniforme:

```verum
// Padrão usado em core/intrinsics/lowlevel/mod.vr e core/term/raw/mod.vr:
// subárvores de plataforma são protegidas por @cfg, enquanto pontos de entrada portáteis despacham de forma limpa.
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

Observe que `core.runtime.stack_alloc` (alocadores de pilha, arena e pool fixo) deliberadamente **não** é protegido por `@cfg`: seus alocadores de buffer fixo carregam zero dependências de SO e permanecem igualmente utilizáveis em escopos de latência determinística sob o perfil de runtime `full`, bem como em alvos `no_heap` e `embedded`.

---

## Veja Também {#see-also}

- [Visão Geral da Biblioteca Padrão](/pt-br/docs/stdlib/overview) — diretório de módulos voltado ao usuário, folha de consulta de tipos semânticos e convenções de nomenclatura.
- [Convenção de Status dos Módulos da Stdlib](/pt-br/docs/stdlib/status-convention) — rótulos de conformidade (`complete`, `stable`, `partial`, `regression-only`, `undocumented`, `unverified`) e regras de evidência de auditoria.
- [Contratos de Intrínsecos, Cópia de Valor e ABI](/pt-br/docs/architecture/intrinsic-and-abi-contracts) — despacho de intrínsecos VBC, referências retornadas, cópia de valor, buffers de bytes de FFI e abaixamento por target-triple.
- [Arquitetura Sem Libc](/pt-br/docs/architecture/no-libc-architecture) — fronteiras estritas de plataforma AOT gerada e inspeção de artefatos.
- [Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode) — famílias de opcodes VBC e codificação de instruções.
- [Sistema de Módulos](/pt-br/docs/architecture/module-system) — resolução de `mount`, modificadores de visibilidade e estrutura de `cog`.
