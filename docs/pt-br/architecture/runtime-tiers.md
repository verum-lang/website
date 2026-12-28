---
sidebar_position: 4
title: Níveis e perfis de execução
description: "Modos de execução (interpretador vs. AOT), níveis de segurança CBGR e os seis perfis de runtime segundo os quais a stdlib é organizada — com o que está implementado em cada eixo devidamente marcado."
locale: "pt-br"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/pt-br/docs/architecture/runtime-tiers"
---

# Níveis e perfis de execução {#runtime-tiers-and-profiles}

Três eixos independentes determinam como um programa Verum é executado.
Eles são frequentemente confundidos; esta página os mantém separados.

| Eixo | O que seleciona | Onde reside |
|------|-----------------|-------------|
| **Modo de execução** | VBC interpretado vs. nativo compilado antecipadamente (AOT) | `--interp` / `--aot`, `[codegen].tier` |
| **Nível de segurança CBGR** | quanta verificação de segurança de memória em tempo de execução é emitida | Sintaxe de referência e análise do compilador |
| **Perfil de runtime** | qual subconjunto do runtime o seu alvo consegue suportar | `@cfg(runtime = "...")` em tempo de compilação |

O restante desta página trata cada eixo por vez e, em seguida, descreve
como eles se combinam.

## Início rápido {#quick-start}

Execute o mesmo kernel numérico determinístico no Nível 0 (`verum run --interp`) e no Nível 1 (`verum run --aot`) para confirmar resultados bit a bit idênticos entre os níveis de execução:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Eixo 1 — Modo de execução {#axis-1-execution-mode}

O Verum oferece interpretação VBC e compilação nativa antecipada (AOT).
`verum check` verifica o código-fonte sem executá-lo; não é um terceiro
nível de execução.

| Modo | Comando | Resultado |
|---|---|---|
| Interpretador | `verum run --interp app.vr` | Compila para VBC e o executa no interpretador. |
| AOT | `verum run --aot app.vr` | Compila um executável nativo via LLVM e o executa. |
| Somente verificação | `verum check app.vr` | Relata diagnósticos do código-fonte sem executar o programa. |

Para execução de projetos, um modo explícito na CLI tem precedência sobre
`[codegen].tier`. O valor padrão do projeto é `"aot"`, inclusive quando a
seção ou sua chave `tier` é omitida. Defina `tier = "interpret"` ou passe
`--interp` para executar um projeto por meio do interpretador. `--release`
seleciona configurações de compilação; ele não sobrescreve o modo de
execução configurado.

Uma invocação explícita de arquivo como `verum run app.vr` usa o
interpretador por padrão. Use flags explícitas ao comparar backends.

**Limitação conhecida:** o comportamento do interpretador e o nativo não
são totalmente intercambiáveis. Cadeias de chamáveis genéricos, informações
de tipos importados, tratamento de pânico e limpeza de recursos próprios
ainda possuem casos com falha. Uma execução bem-sucedida no interpretador
não valida o programa nativo. Alterações pendentes no compilador não
constituem uma garantia de paridade lançada.

### Interpretador — VBC {#interpreter-vbc}

O interpretador VBC executa bytecode sem uma etapa de compilação LLVM.
Ele é útil para desenvolvimento interativo, o REPL e verificações no nível
do código-fonte. O custo de inicialização e execução depende do programa e
da quantidade de código da biblioteca padrão carregada.

O interpretador declara sua suposição de confiança na construção. Um
carregamento **leniente** destina-se a bytecode que acabou de sair do
compilador neste processo; um carregamento **validado** executa o
validador de bytecode por instrução além da verificação de hash de conteúdo
e de dependências sobre bytecode vindo de disco, rede ou de um arquivo cog
compartilhado. Veja **[Bytecode VBC → Fronteira de confiança no carregamento de módulos](/pt-br/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Camada de interceptação nativa {#native-intercept-layer}

O interpretador resolve certas chamadas da stdlib nativamente antes de
executar seus corpos em bytecode. Duas classes de superfície passam por
esta camada:

  - *Superfícies no formato de chamada de sistema* — E/S de arquivos,
    operações com variáveis de ambiente, stdin / stdout, criação de
    processos de shell, rede. O interpretador atende essas chamadas por
    meio de tratadores de runtime no lado do host. Alguns usam `std` de
    Rust e libc, incluindo rede. Isso é permitido para o interpretador do
    host, sujeito à compatibilidade da CLI em alvos limpos e à mesma
    semântica de API do AOT. Interceptação nativa não significa uma
    chamada de sistema direta; veja os [contratos separados de host e AOT](/pt-br/docs/architecture/no-libc-architecture).
  - *Fábricas canônicas da stdlib* — construtores bem conhecidos cujo
    contrato é fixo (`Path.new`, `Text.new`, `Text.with_capacity`,
    `Text.from_str`, `Text.from_char`, …). O interpretador retorna o valor
    canônico sem percorrer novamente o corpo da stdlib.

Superfícies tratadas pela camada de interceptação nativa:

| Superfície | Exemplos |
|------------|----------|
| Shell | `sh#"..."`, `sh_check`, `sh` |
| Sistema de arquivos | funções livres `core.io.fs.*` |
| Ambiente | `core.base.env.var`, `set_var`, `remove_var` |
| Stdin | `read_line`, `read_int`, `read_to_end` |
| Path / PathBuf | `Path.new`, `PathBuf.from`, métodos inerentes de caminho |
| Fábricas de Text | `Text.new`, `Text.with_capacity`, `Text.from_str`, … |
| Processo | `Process.spawn`, `Command.*` |

Essas interceptações destinam-se a implementar os mesmos contratos de API
que os corpos em bytecode. Ainda assim, um resultado no interpretador pode
exercitar uma implementação diferente da do código nativo; valide ambos
quando a distinção importar.

:::note{title="Conjunto de fallback do interpretador"}

Por projeto, o interpretador retorna `NotImplemented` para três famílias
de recursos que exigem cadeias de ferramentas nativas:

- **Despacho para GPU** — lançamento real de kernel `@device(GPU)`. Use
  `verum run --aot --gpu` ou `verum build` com o backend de GPU apropriado
  (`metal`, `cuda`, `rocm`, `vulkan`).
- **Resolução dinâmica de FFI** — busca de símbolos no estilo
  `dlopen`/`LoadLibrary`. Declarações estáticas `extern "C"` resolvidas em
  tempo de vinculação funcionam em AOT.
- **ML `vmap` / `pmap`** — JITs de kernels vetorizados/mapeados em paralelo.
  Use AOT com o caminho de compilação de operações tensoriais.

Outros recursos também exigem validação específica de backend. Em
particular, veja o [contrato atual de avaliação assíncrona](/pt-br/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

O caminho nativo abaixa o VBC através do LLVM e vincula um executável.
Use-o para avaliar implantação nativa, geração de código e comportamento de
recursos. Otimização do LLVM, suporte a alvos e configuração de vinculação
estão descritos em [geração de código](/pt-br/docs/architecture/codegen).

**Comportamento verificado:** quando a execução AOT é solicitada
explicitamente, uma falha de compilação retorna um erro em vez de executar
o código-fonte no interpretador. Para aceitação nativa, verifique o código
de saída e os diagnósticos, e confirme que um executável recém-compilado
foi executado. A saída de um fallback para o interpretador em uma
compilação anterior não valida o caminho nativo.

## Compilação em caminho duplo (CPU vs. GPU) {#dual-path-compilation-cpu-vs-gpu}

O MLIR não é um nível. Ele é usado **apenas para o caminho de GPU**. O
código de CPU é abaixado diretamente através do LLVM:

```mermaid
flowchart TD
    VBC[["Bytecode VBC"]]
    CPU["Caminho CPU<br/>VBC → LLVM IR → x86_64 / aarch64 nativo"]
    GPU["Caminho GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>gatilho:</b> @device(GPU) ou limiar de op tensorial"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Veja **[geração de código](/pt-br/docs/architecture/codegen)** para a pilha
de dialetos MLIR e os tamanhos de bloco (*tile*) por alvo.

## Por que dois modos de execução {#why-two-execution-modes}

A interpretação fornece um caminho de desenvolvimento sem compilação nativa;
o AOT produz um executável para a plataforma-alvo. Essas são as opções de
execução suportadas pela CLI. Sua disponibilidade não implica que todo
recurso da linguagem tenha cobertura idêntica nos backends.

Um MLIR JIT experimental é mantido para desenvolvimento interno. Ele não é
uma terceira opção de `--tier`. Veja [geração de código](/pt-br/docs/architecture/codegen)
para os caminhos do compilador e backends-alvo.

## Eixo 2 — Níveis de segurança CBGR {#axis-2-cbgr-safety-tiers}

A segurança de referências é independente da execução via interpretador
versus execução nativa. `ReferenceTier` e `CbgrTier` do compilador usam
três variantes:

| Referência | Nível do compilador | Obrigação de segurança |
|---|---|---|
| `&T`, `&mut T` | Nível 0 | Validação CBGR em tempo de execução onde a análise estática não puder eliminá-la. |
| `&checked T`, `&checked mut T` | Nível 1 | Tempo de vida e validade de acesso provados pelo compilador. |
| `&unsafe T`, `&unsafe mut T` | Nível 2 | O programador fornece o argumento de segurança. |

Um nível de execução chamado “Nível 1” significa, portanto, compilação
nativa, enquanto um nível de referência chamado “Nível 1” significa uma
referência provada pelo compilador. Selecionar AOT não transforma todas as
referências em referências verificadas (`checked`).

A biblioteca padrão também possui um enum de política para toda a compilação
em `core/runtime/env.vr`, exposto via `MemoryContext.cbgr_tier`. Seus
quatro nomes (`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen` e `Tier3_Unchecked`)
pertencem àquela estrutura de runtime. Eles não são as escolhas por
referência do compilador e não devem ser usados para interpretar
`&checked T` ou `&unsafe T`.

### Seleção de nível no compilador {#tier-selection-in-the-compiler}

A análise CBGR considera fatos de escape, tempo de vida, aliasing e fluxo
de controle. Uma referência gerenciada pode ser promovida quando esses fatos
provam que seus usos são seguros. Uma análise inconclusiva mantém a
verificação em tempo de execução.

`&checked T` expressa um requisito de prova; `&unsafe T` transfere a
obrigação ao programador. Nenhuma das duas anotações é uma garantia de
propriedade ou de limpeza de recursos. Veja [referências](/pt-br/docs/language/references)
para a sintaxe e as limitações atuais de tempo de vida.

## Eixo 3 — Perfis de runtime {#axis-3-runtime-profiles}

O terceiro eixo nomeia **qual subconjunto do runtime** um trecho de código
se destina a usar. A biblioteca padrão marca esses grupos com atributos
`@cfg(runtime = "…")`.

:::caution{title="Seleção de perfil de runtime"}

**Limitação conhecida:** a biblioteca padrão anota módulos com atributos
`@cfg(runtime = "...")`, mas `verum_cli` não expõe um seletor de perfil.
`TargetConfig::matches` avalia `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor` e
`feature`, e delega todas as demais chaves a um mapa `custom` preenchido
apenas via `CompilerOptions::with_cfg_custom`. `verum_cli` não possui flag
`--cfg`, e `[build]` em `Verum.toml` não possui campo `runtime` (seus campos
são `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`,
`windows_subsystem` e `strict_codegen`).

Durante a pré-compilação da biblioteca padrão, `DEFAULT_EXCLUDED_RUNTIMES =
["embedded", "none"]` em `verum_compiler::module_utils` exclui arquivos
que carregam essas duas tags de perfil pelo valor do atributo, enquanto os
quatro perfis restantes permanecem compilados no arquivo.
:::

| Perfil | Executor | Heap | Threads | Driver de E/S | Caso de uso |
|--------|----------|------|---------|---------------|-------------|
| `full` | Work-stealing | Alocador do sistema | Threads do SO | `io_uring` / `kqueue` / IOCP | Servidores, CLIs, apps desktop |
| `single_thread` | Cooperativo | Alocador do sistema | Apenas atual | Reator single-thread | WASM, navegador, embarcado single-core |
| `no_async` | — | Alocador do sistema | Threads do SO | POSIX / Windows bloqueante | Ferramentas em lote, CLIs sem futures |
| `no_heap` | Cooperativo | Apenas pilha | Apenas atual | Apenas polling | Tempo real, crítico para segurança |
| `embedded` | — | Apenas pilha | Apenas atual | Apenas MMIO / registradores | Microcontroladores, freestanding |
| `none` | — | Apenas pilha | Apenas atual | Nenhum | Sem nenhum runtime — `core/sys/no_runtime.vr` |

A imposição do perfil em tempo de compilação — como recusar vincular uma
alocação `Heap<T>` transitiva sob `no_heap` — não é realizada por
`verum build`. Escrever `runtime = "..."` sob `[build]` em `verum.toml`
não tem efeito, e `core/collections` é compilado em todos os perfis não
excluídos em vez de ser substituído por um módulo `core/stack` separado.

## Escalonador assíncrono {#async-scheduler}

O runtime utiliza um executor *work-stealing*:

- **Threads worker por núcleo**: quantidade = `num_cpus()` por padrão
  (`async_worker_threads = 0` em `[runtime]`).
- Cada worker retira sua tarefa mais recente. Um ladrão (*thief*) pega a
  tarefa mais antiga. Uma remoção bem-sucedida transfere a propriedade da
  tarefa para o chamador, que pode retê-la depois que o slot do worker é
  destruído. Quando a fila local está cheia, um envio retorna a tarefa
  submetida ao chamador.
- **Fila global**: para tarefas criadas fora do executor.
- **Reator de E/S**: uma thread conduzindo `io_uring` (Linux) / `kqueue`
  (macOS/BSD) / `IOCP` (Windows).

O runtime de tarefas transporta o contexto de execução através dos limites
das tarefas. Mantenha isso distinto da avaliação direta de `async fn`: uma
chamada ávida não se torna uma tarefa suspensível apenas por aparecer ao
lado de `.await`. Veja [async e concorrência](/pt-br/docs/language/async-concurrency).

## Memória: arena CBGR unificada {#memory-unified-cbgr-arena}

O modelo de gerenciamento de memória usa metadados CBGR para rastrear
alocações e validade de referências. Compartilhar esse modelo não torna
valores arbitrários do interpretador e do código nativo compatíveis em ABI.
Use a fronteira declarada de incorporação ou FFI ao cruzar runtimes. Veja
[detalhes internos de alocação](/pt-br/docs/language/memory-model#allocation-internals).

## Selecionando o modo de execução {#selecting-the-execution-mode}

### Por invocação {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # compila o projeto atual
```

`--interp`, `--aot` e `--tier` são seletores alternativos. Os nomes
aceitos por `--tier` são `interpret` (também `interpreter`) e `aot`.
`--tier check` é rejeitado: use o comando `check`.

### Por projeto (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot for verum run
```

Um seletor explícito na CLI sobrescreve esse valor. Omitir a seção ou a
chave `tier` ainda seleciona seu padrão, `"aot"`. As configurações mais
antigas `[profile.dev].tier` e `[profile.release].tier` são consultadas
apenas quando o valor efetivo de codegen não é reconhecido; omitir a chave
não ativa esse fallback. `[build].tier` não é a configuração de modo de
execução.

Embora o modelo de configuração também reconheça `"check"`, `verum run`
recusa `[codegen].tier = "check"` porque não pode executar uma compilação
somente de verificação.

## Custo de uma verificação CBGR, por modo de execução {#cost-of-a-cbgr-check-by-execution-mode}

Uma verificação de referência, o despacho de bytecode e o trabalho realizado
pelo programa são custos diferentes. Meça a carga de trabalho inteira no
backend selecionado antes de decidir se a eliminação da verificação de
referência importa.

### Interpretador {#interpreter}

O interpretador executa despacho de instruções e contabilização de runtime.
Um microbenchmark nativo do caminho rápido do CBGR não prevê o custo de um
acesso a campo ou chamada de método interpretados.

### AOT {#aot}

O abaixamento sensível ao nível pode omitir a validação em tempo de execução
para referências provadas. Verificações de referências gerenciadas
remanescentes ainda realizam validação. A quantidade de trabalho eliminada
depende do que a análise prova para aquele programa; não é uma porcentagem
fixa selecionada pelo perfil de depuração ou de lançamento.

### Transições entre níveis {#cross-tier-transitions}

APIs de incorporação podem cruzar uma fronteira interpretador/nativo. Suas
convenções de chamada, layouts de valor e regras de tempo de vida de
referências devem concordar; não infira uma transição de custo zero a
partir do fato de que ambos os backends consomem VBC.

## Custos de memória entre níveis {#memory-costs-across-tiers}

Ambos os backends usam o modelo de gerenciamento de memória do Verum, mas
o abaixamento e a representação em tempo de execução afetam os custos de
alocação e acesso. Faça benchmark da plataforma-alvo e da carga de trabalho
em vez de tratar um tempo de alocação ou desreferência como uma garantia
da linguagem.

### Estado compartilhado vs. por nível {#shared-vs-per-tier-state}

Caches de código e estado de especialização dependem do backend de execução.
A API escolhida determina quais recursos de runtime são compartilhados. Veja
[ambiente de execução](/pt-br/docs/architecture/execution-environment) para
as estruturas de runtime e [modelo de memória](/pt-br/docs/language/memory-model)
para propriedade e alocação.

## Veja também {#see-also}

- **[Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode)** — a IR que
  ambos os níveis compartilham.
- **[Geração de código](/pt-br/docs/architecture/codegen)** — pipeline LLVM
  AOT mais caminho duplo MLIR para GPU.
- **[Detalhes internos do CBGR](/pt-br/docs/architecture/cbgr-internals)** —
  referências entre níveis, a linha de opcodes 0x70–0x77.
- **[Stdlib → runtime](/pt-br/docs/stdlib/runtime)** — configuração de runtime.
- **[Referência → verum.toml](/pt-br/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
