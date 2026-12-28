---
sidebar_position: 5
title: Funcionamento Interno do CBGR
description: "Documentação do Verum: Funcionamento Interno do CBGR."
locale: "pt-br"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/pt-br/docs/architecture/cbgr-internals"
---

# Funcionamento Interno do CBGR {#cbgr-internals}

Esta página aborda o layout em tempo de execução, a sequência de
validação e as análises de promoção em tempo de compilação por trás
das Referências Geracionais Baseadas em Contadores (CBGR). Para o
modelo voltado ao usuário, consulte
[Linguagem → CBGR](/pt-br/docs/language/cbgr).

## Início rápido {#quick-start}

Passe um empréstimo compartilhado gerenciado (`&SlotCounter`) e um empréstimo mutável (`&mut SlotCounter`) através de fronteiras de função para observar diretamente a semântica de referências CBGR:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Estruturas de dados {#data-structures}

### AllocationHeader {#allocationheader}

32 bytes, prefixados imediatamente antes de cada carga útil no heap
rastreada pelo CBGR, alinhados em 32 bytes (**metade de uma linha de
cache de 64 bytes** em x86_64 e aarch64). Tanto o interpretador de
Nível 0 quanto o runtime AOT de Nível 1 compartilham este mesmo layout
canônico, declarado em `core/mem/header.vr` e fixado pelas constantes
de deslocamento `ALLOCATION_HEADER_*` em
`crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Deslocamento  0 (4 B) — tamanho da carga útil em bytes (excluindo o cabeçalho)
    alignment: UInt16,       // Deslocamento  4 (2 B) — alinhamento solicitado pelo usuário (validado ≤ 4096)
    base_offset: UInt16,     // Deslocamento  6 (2 B) — endereço do cabeçalho − base do malloc (folga inicial)
    generation: UInt32,      // Deslocamento  8 (4 B) — contador de geração CBGR (atômico)
    epoch_and_caps: UInt32,  // Deslocamento 12 (4 B) — empacotado: época (16 bits inferiores) + capacidades (16 bits superiores)
    type_id: UInt32,         // Deslocamento 16 (4 B) — identificador de tipo em tempo de execução
    flags: UInt32,           // Deslocamento 20 (4 B) — flags de estado da alocação
    ref_count: UInt32,       // Deslocamento 24 (4 B) — contador atômico de referências (inicia em 1)
    total: UInt32,           // Deslocamento 28 (4 B) — extensão total do malloc (folga inicial + 32 + tamanho do usuário)
};
```

`generation` (deslocamento 8) e `epoch_and_caps` (deslocamento 12)
ficam adjacentes em uma fronteira de 8 bytes para que
`load_generation_epoch_combined()` possa ler ambos em uma única carga
atômica `Acquire` de 64 bits no caminho rápido. A desalocação e a
revogação atualizam o cabeçalho com ordenação `Release`/`AcqRel` para
que a visibilidade para leitores seja garantida sem uma barreira
completa extra.

### ThinRef\<T\> {#thinref}

16 bytes (cabe em dois registradores de 64 bits). Usada para `T` de
tamanho conhecido no Nível 0 (`&T`) e no Nível 1 (`&checked T`); o
Nível 2 (`&unsafe T`) é rebaixado para um ponteiro bruto de 8 bytes.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Deslocamento  0 (8 B) — ponteiro para a carga útil do usuário (cabeçalho em ptr - 32)
    generation: UInt32,      // Deslocamento  8 (4 B) — contador de geração esperado
    epoch_and_caps: UInt32,  // Deslocamento 12 (4 B) — capacidades (bits 0–15) + época (bits 16–31)
};
```

### FatRef\<T\> {#fatref}

32 bytes (metade de uma linha de cache de 64 bytes). Usada quando `T`
não tem tamanho conhecido (fatias, objetos de protocolo `dyn`) ou para
visualizações de subfatias que carregam um deslocamento em bytes a
partir da alocação base.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Deslocamento  0 (8 B) — ponteiro para a carga útil do usuário
    generation: UInt32,        // Deslocamento  8 (4 B) — contador de geração esperado
    epoch_and_caps: UInt32,    // Deslocamento 12 (4 B) — capacidades (bits 0–15) + época (bits 16–31)
    metadata: Int,             // Deslocamento 16 (8 B) — comprimento da fatia ou ponteiro da vtable dyn
    offset_from_base: UInt32,  // Deslocamento 24 (4 B) — deslocamento em bytes a partir da alocação base (para subfatias)
    reserved: UInt32,          // Deslocamento 28 (4 B) — formato de armazenamento da fatia (0 = slots de valor, 1/2/4/8 = inteiros empacotados, 0x84/0x88 = floats empacotados)
};
```

## Sequência de verificação {#check-sequence}

Como a carga útil do usuário começa 32 bytes após `AllocationHeader`
(`HEADER_SIZE = 32`) e `generation` fica no deslocamento `+8` dentro do
cabeçalho, `header.generation` reside em **`user_ptr - 24`** (`-32 + 8`).

```verum
// Verificação conceitual de caminho rápido correspondente a core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Em x86_64, o caminho rápido da verificação de geração é rebaixado para:

```asm
    mov    rax, [rdi]                 ; carrega r.ptr (carga útil do usuário, 32 bytes após AllocationHeader)
    mov    ecx, [rax - 24]            ; carrega header.generation (deslocamento +8 dentro do cabeçalho de 32 bytes)
    cmp    ecx, [rdi + 8]             ; compara com r.generation
    jne    .uaf_handler
    ret
```

O caminho rápido de validação do CBGR tem como meta um **orçamento de
projeto de `< 15 ns`** por desreferenciação no Nível 0 (e `0 ns` de
sobrecarga de verificação para o Nível 1 `&checked T` e o Nível 2
`&unsafe T` sob AOT).

## Alocador {#allocator}

A camada de memória da biblioteca padrão (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) segue um projeto de
heap segmentado no estilo Mimalloc:

- **Segmento** (`MemSegment`): região de memória virtual de 32 MiB
  dividida em fatias de 64 KiB, com commit sob demanda (*lazily
  committed*).
- **Página**: página *slab* de 64 KiB dentro de um segmento; cada página
  atende a uma classe de tamanho.
- **Classes de tamanho** (`core/mem/size_class.vr`): 73 compartimentos
  (`BIN_COUNT = 73`) espaçados em intervalos de ~12,5% de 8 bytes até
  5 MiB, com o compartimento 73 tratando alocações diretas muito
  grandes.
- **Heap local por thread** (`AllocatorLocalHeap`): cache local por
  thread para alocação em caminho rápido livre de bloqueios (*lock-free*)
  e drenagem de liberações remotas.

Ao liberar um objeto:
1. Revoga atomicamente `header.generation` (incrementando-o e tratando
   o reinício circular por meio do avanço de época).
2. Coordena o recolhimento por meio de `core/mem/hazard.vr`:
   - `Heap<T>.drop` verifica o predicado de caminho rápido
     `hazard_domain_active()` (`TABLE != 0`). Quando nenhuma thread
     publicou um ponteiro de perigo (*hazard pointer*), ele executa
     `@intrinsic("heap_slot_drop", self.ptr)` e `cbgr_dealloc`
     diretamente; quando o domínio está ativo, delega para
     `retire_cbgr_with_drop(ptr, drop_fn)`, que revoga a geração
     (`cbgr_invalidate`, `SeqCst`) e adia tanto a destruição da carga
     útil quanto a desalocação física enquanto qualquer `HazardGuard` /
     `ThinRefGuard<T>` ativo proteger `ptr`.
   - `cbgr_dealloc` roteia por meio de `retire_cbgr_raw(ptr)`, que toma
     o caminho rápido diretamente para `cbgr_deallocate` quando nenhum
     domínio de perigo está ativo e, caso contrário, revoga a geração
     (`cbgr_invalidate`) e adia a desalocação física enquanto `ptr`
     estiver protegido por ponteiro de perigo.
   - Se a alocação de um `RetiredNode` falhar por falta de memória (OOM)
     enquanto `ptr` estiver protegido, tanto `retire_cbgr_raw` quanto
     `retire_cbgr_with_drop` mantêm a alocação revogada e não
     reclamada em vez de desenrolar a pilha a partir de `Drop` ou
     liberar um bloco protegido.

O domínio de perigo global do processo (`GLOBAL_HAZARD_DOMAIN` /
`HazardDomain`) mantém até `MAX_THREADS = 256` linhas de thread
alinhadas por linha de cache com `HAZARD_POINTERS_PER_THREAD = 8` slots
atômicos de ponteiro cada, além de uma lista de recolhimento livre de
bloqueios varrida em lotes em `RETIRED_THRESHOLD = 64` (ou sob demanda
via `force_reclaim_all()` e `cleanup_thread_hazards()`). Um leitor pode
publicar explicitamente uma alocação CBGR por meio de `acquire_hazard`,
reverificar sua origem e reter o `HazardGuard` `affine` (`ptr`,
`is_protecting`, `release`, `release_in_place`, `Drop`) até o acesso
final; um proprietário que remove uma alocação da publicação
compartilhada a passa para `retire_hazard(ptr, size)`. Leitores
protegidos e o proprietário que realiza o recolhimento devem participar
desse protocolo.

A desreferenciação verificada por meio de `ThinRef<T>.try_deref` e
`deref_thin` publica um ponteiro de perigo `SeqCst` antes de executar
a validação completa de geração e época em todos os níveis de execução
(incluindo AOT) e retorna um `ThinRefGuard<T>` `affine` com escopo
definido (`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` e `Drop`).
Descartar `ThinRefGuard<T>` chama `HazardGuard.release_in_place()`, que
limpa o slot de perigo (`SeqCst`) e executa `force_reclaim_all()` sempre
que `RETIRED_COUNT != 0`, de modo que a destruição adiada da carga útil
e a liberação física sejam reclamadas deterministicamente quando o
último guarda protetor for liberado, enquanto empréstimos derivados
permanecem estaticamente vinculados ao escopo do guarda.

## Reinício circular de geração {#generation-wraparound}

As gerações são de 32 bits (`GEN_INITIAL = 1` até
`GEN_MAX = 0xFFFF_FFFE`, reservando `0` para `GEN_UNALLOCATED`), o que
pode dar a volta após ~4,29 bilhões de alocações no mesmo slot.

**Solução**: épocas de 16 bits (`UInt16`), armazenadas nos 16 bits
inferiores de `AllocationHeader.epoch_and_caps` (deslocamento 12) e
espelhadas nos 16 bits superiores de `ThinRef.epoch_and_caps` /
`FatRef.epoch_and_caps`. Quando `AllocationHeader.increment_generation`
atinge `GEN_MAX`, ele:

1. Incrementa atomicamente a época de 16 bits por meio de um laço CAS
   em `epoch_and_caps` (preservando a máscara de capacidades nos
   16 bits superiores e entrando em pânico em caso de estouro de `UInt16`
   em `0xFFFF`, em vez de dar a volta silenciosamente e criar aliasing
   ABA).
2. Redefine `generation` de volta para `GEN_INITIAL` via CAS.
3. Notifica o gerenciador global de épocas
   (`core.mem.epoch.notify_generation_wraparound` em `core/mem/epoch.vr`).

Qualquer referência obsoleta que carregue a época anterior falha na
validação em sua próxima desreferenciação, mesmo que o contador de
geração de 32 bits atinja o mesmo valor novamente.

## Bits de capacidade {#capability-bits}

Os 8 bits inferiores do campo `capabilities` de 16 bits (16 bits
superiores de `AllocationHeader.epoch_and_caps`, 16 bits inferiores de
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) codificam um
conjunto de capacidades de memória monotonicamente atenuante
(`MemCapability` em `core/mem/capability.vr`):

| Bit | Nome | Significado |
|-----|------|-------------|
| 0 | `CAP_READ` | leituras permitidas (sempre definido para uma referência viva) |
| 1 | `CAP_WRITE` | escritas permitidas |
| 2 | `CAP_EXECUTE` | o alvo é invocável (ponteiros de função) |
| 3 | `CAP_DELEGATE` | a referência pode criar sub-referências |
| 4 | `CAP_REVOKE` | o detentor pode revogar cópias pendentes |
| 5 | `CAP_BORROWED` | trata-se de um empréstimo, não de um proprietário |
| 6 | `CAP_MUTABLE` | semântica `&mut` (acesso exclusivo) |
| 7 | `CAP_NO_ESCAPE` | dica de otimização: não pode escapar da função |

**Atenuação monotônica**: capacidades só podem ser *removidas* à medida
que uma referência é repassada — uma transformação `Database.readonly()`
limpa `CAP_WRITE` uma única vez e o resultado nunca poderá recuperá-la.
O compilador impõe isso em cada ponto de conversão, e a atenuação de
cabeçalho em tempo de execução (`AllocationHeader.attenuate_capabilities`)
aplica uma máscara atômica `fetch_and` para que threads concorrentes não
possam restaurar bits removidos.

Um despacho protegido contra escrita verifica o bit necessário:

```verum
assert(has_capability(caps, CAP_WRITE));
```

A verificação é rebaixada para um único AND bit a bit e um desvio
condicional.

## Conjunto de análises em tempo de compilação {#compile-time-analysis-suite}

As decisões de nível que permitem ao compilador emitir `&checked T` em
vez do Nível 0 padrão `&T` vêm de uma bateria de análises em
`verum_cbgr`:

| Módulo | Papel |
|--------|-------|
| `tier_analysis.rs`          | API unificada — compõe os resultados abaixo em decisões de nível por referência |
| `escape_analysis.rs`        | fluxo de dados direto; quatro estados: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | refina `Escapes` com dados de proveniência para decisões de SBGL |
| `ownership_analysis.rs`     | rastreia movimentação/empréstimo/consumo por referência |
| `concurrency_analysis.rs`   | detecção de corrida de dados orientada por `Send`/`Sync` |
| `lifetime_analysis.rs`      | verificação clássica de empréstimos |
| `nll_analysis.rs`           | tempos de vida não léxicos (inferência de regiões de granularidade fina) |
| `polonius_analysis.rs`      | rastreamento de origem no estilo Polonius para casos difíceis |
| `dominance_analysis.rs`     | promoção baseada em dominadores |
| `points_to_analysis.rs`     | grafo de apontamento (*points-to*) no estilo Andersen |
| `smt_alias_verification.rs` | provas de aliasing apoiadas por SMT quando as outras são inconclusivas |

O pipeline percorre as referências por cada análise, produzindo um
`TierAnalysisResult` que registra decisões por `RefId` juntamente com
estatísticas usadas para o relatório de distribuição de níveis do
otimizador.

### Regra de promoção {#promotion-rule}

Apenas referências classificadas como `NoEscape` são elegíveis para
promoção SBGL (*stack-backed generation-less*, em pilha sem geração).
`MayEscape` e `Escapes` permanecem no Nível 0. Quando análises
puramente sintáticas são inconclusivas, `smt_alias_verification.rs`
pergunta ao resolvedor SMT se duas referências podem apontar para o
mesmo endereço (*alias*) — qualquer coisa aquém de uma prova de
não-aliasing recai para o Nível 0.

## Orçamentos de latência {#latency-budgets}

O CBGR é projetado em torno de orçamentos rigorosos de latência e
memória voltados ao usuário:

| Operação | Orçamento de projeto | Notas |
|-----------|----------------------|-------|
| Verificação de desref. Nível 0 `&T` | `< 15 ns` | Único load-compare-branch contra `header.generation` em `[ptr - 24]` (ou carga combinada de 64 bits de `generation` + `epoch_and_caps`). |
| Desref. Nível 1 `&checked T` | `0 ns` de sobrecarga de verificação | Carga direta após promoção por análise de escape/dominância em tempo de compilação. |
| Desref. Nível 2 `&unsafe T` | `0 ns` de sobrecarga de verificação | Carga de ponteiro bruto de 8 bytes dentro de `unsafe`. |
| Sobrecarga de memória | Meta de `< 5%` | `AllocationHeader` de 32 bytes (meia linha de cache) + `ThinRef<T>` de 16 bytes. |
| Caminho rápido de alocação / liberação | Livre de bloqueios por thread | Atendido a partir de páginas de 64 KiB do `AllocatorLocalHeap` com incremento atômico de `generation` na liberação. |

## Opcodes de nível do VBC {#vbc-tier-opcodes}

Cada nível é uma instrução VBC distinta, portanto a decisão de nível é
visível até o bytecode — tanto o interpretador de Nível 0 quanto o
pipeline de rebaixamento AOT de Nível 1 leem os mesmos opcodes:

| Opcode | Mnemônico | Significado |
|--------|-----------|-------------|
| 0x70 | `Ref`           | Empréstimo imutável de Nível 0 |
| 0x71 | `RefMut`        | Empréstimo mutável de Nível 0 |
| 0x72 | `Deref`         | desreferenciação com validação CBGR |
| 0x73 | `DerefMut`      | desreferenciação mutável com validação |
| 0x74 | `ChkRef`        | verificação explícita de validação (guarda) |
| 0x75 | `RefChecked`    | Nível 1 — segurança provada pelo compilador, 0 ns de sobrecarga de verificação em AOT |
| 0x76 | `RefUnsafe`     | Nível 2 — inseguro, 0 ns de sobrecarga de verificação em AOT |
| 0x77 | `DropRef`       | descarta uma referência (apenas controle contábil) |
| 0x7A | `RefLocal`      | referência escalar local de pilha tipada (endereço `alloca` em AOT) |
| 0x7B | `RefObj`        | referência de objeto de heap tipada (repasso direto de ponteiro em AOT) |
| 0x7C | `RefCheckedMut` | Referência mutável de Nível 1 |
| 0x7D | `RefUnsafeMut`  | Referência mutável de Nível 2 |

### Comportamento dos níveis entre os modos de execução {#tier-behaviour-across-execution-modes}

| Modo                | Desref. Nível 0 | Desref. Nível 1 | Desref. Nível 2 |
|---------------------|-----------------|-----------------|-----------------|
| Interpretador de Nível 0 | verificação completa | verificação completa (segurança em primeiro lugar) | verificação completa (segurança em primeiro lugar) |
| Nível 1 AOT (LLVM, debug)   | verificação completa | carga direta | carga direta |
| Nível 1 AOT (LLVM, release) | verificação completa, elidida onde a análise de escape prova segurança | carga direta | carga direta |

O interpretador valida intencionalmente *toda* desreferenciação,
independentemente do nível — ele é o executor seguro por padrão. Os
Níveis 1 e 2 entregam seu benefício de elisão de verificação de 0 ns sob
o Nível 1 LLVM AOT, onde a verificação é provada como desnecessária
estaticamente. A execução em produção usa esses dois níveis
(interpretador VBC de Nível 0 e LLVM AOT de Nível 1, com MLIR AOT para
kernels de GPU); pontos de entrada experimentais de JIT existem em
`verum_compiler` e `verum_codegen::mlir::jit` para desenvolvimento
interativo, em vez de funcionarem como um nível de produção.

### Rebaixamento para MLIR {#mlir-lowering}

O dialeto MLIR `verum` espelha as operações CBGR do VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

No rebaixamento para LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), cada
`verum_vbc::types::CbgrTier` mapeia para o `RefTier` correspondente:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — referência gerenciada; emite
  validação completa contra o contrato de cabeçalho de `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` provado pelo
  compilador; rebaixa para uma carga direta sem verificação de geração.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` provado pelo
  programador; rebaixa para uma carga bruta não verificada.

## Threads e concorrência {#threads-and-concurrency}

O CBGR é projetado para ser livre de bloqueios no caminho rápido:

- O heap local por thread evita contenção.
- As gerações são cargas atômicas (sem necessidade de barreiras em
  x86_64 TSO).
- Ponteiros de perigo (`core/mem/hazard.vr`) protegem leitores
  concorrentes contra reclamação prematura.

Em arquiteturas com ordenação fraca (aarch64), a ordenação `Acquire`
na desreferenciação e a ordenação `Release`/`AcqRel` na liberação e
revogação fornecem a visibilidade necessária entre threads.

## Botões de configuração de análise {#analysis-configuration-knobs}

O CBGR fornece uma superfície de configuração uniforme para todos os
passes de análise estática. **Cada opção listada abaixo é respeitada
pelo código consumidor** e fixada por um teste unitário dentro do
módulo analisador correspondente — o contrato voltado ao usuário é
«defina o campo, observe a diferença».

As configurações compartilham um formato uniforme:

* Cada `*Config` carrega valores padrão adequados para produção.
* Onde a mesma configuração possui múltiplas posturas (agressiva vs.
  conservadora vs. desativada), construtores de fábrica as expõem.
* Onde existe uma struct de resultado, ela espelha os booleanos de
  configuração por meio de acessores `*()` para que construtores de
  diagnóstico nunca precisem reler o estado interno do analisador.
* Campos de limiar no estilo `min_confidence` filtram toda classe de
  aviso de forma idêntica (um passe de filtro por detector, aplicado
  centralmente).
* Campos de limite `max_*` com padrão `0` significam «ilimitado»;
  qualquer valor positivo limita o custo da análise ao preço de
  potencialmente omitir entradas na cauda truncada (documentado em
  comentários no código-fonte do analisador).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Campo                  | Padrão  | O que controla                                         |
|------------------------|---------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | Fase 1 (criação de tempo de vida por referência). Quando `false`, o analisador ignora a Fase 1 por completo; as fases seguintes veem um mapa `ref_lifetimes` vazio. Usado por integradores que importam IDs de tempo de vida de uma IR anterior. |
| `check_outlives`       | `true`  | Fase 4 (resolução de restrições). Quando `false`, o vetor de restrições ainda é exposto (chamadores que conduzem seu próprio resolvedor o consomem), mas `violations` permanece vazio e `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`  | Exposto via `LifetimeAnalysisResult.detailed_diagnostics()`. Construtores de diagnóstico o consultam para escolher entre renderização detalhada (trecho / região / cadeia) e compacta (resumo em uma linha). |
| `max_iterations`       | `1000`  | Limite superior para o laço de ponto fixo de vivacidade (*liveness*). Impede que CFGs patológicos consumam tempo de análise ilimitado. |

### `NllConfig` {#nllconfig}

| Campo                  | Padrão  | O que controla                                         |
|------------------------|---------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | Exposto via `NllAnalysisResult.two_phase_borrows_enabled()`. Construtores de diagnóstico consultam isso ao explicar uma rejeição de empréstimo em fase única — quando `false`, a mensagem pode sugerir habilitar empréstimos em duas fases como correção; quando `true`, a rejeição é estrutural. |
| `polonius_mode`        | `false` | Exposto via `NllAnalysisResult.polonius_mode()`. Marca o resultado para consumo posterior de rastreamento de origem no estilo Polonius. |
| `max_iterations`       | `1000`  | Limite superior tanto para o laço de ponto fixo de vivacidade quanto para o do resolvedor de restrições. |
| `detailed_diagnostics` | `true`  | Exposto via `NllAnalysisResult.detailed_diagnostics()` para renderização detalhada vs. compacta. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Campo                | Padrão          | O que controla                                      |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | Quando `false`, alocações `AllocationKind::Stack` são descartadas da análise (o tempo de vida na pilha é estrutural, não no estilo de heap). |
| `track_temporaries`  | `false`         | Mesmo formato de `track_stack` para `AllocationKind::Temporary` (alocações de resultado de expressão). Integradores que precisam rastreá-las optam por ativar. |
| `detect_leaks`       | `true`          | Passe de detecção de vazamentos. Quando `false`, a lista de avisos de vazamento fica vazia independentemente do estado da análise. |
| `min_confidence`     | `0.5`           | Filtra toda classe de aviso (*double-free*, *use-after-free*, vazamento) cuja `confidence` esteja abaixo do limiar. |
| `max_blocks`         | `0` (ilimitado) | Limita a travessia de blocos do CFG em `extract_allocation_sites`. Compromisso: custo de análise limitado ao preço de potencialmente omitir alocações na cauda truncada. |

### `PoloniusConfig` {#poloniusconfig}

| Campo                  | Padrão  | O que controla                                         |
|------------------------|---------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | Limite superior para o laço de ponto fixo no estilo Datalog em `compute_output_facts`. |
| `location_sensitive`   | `true`  | Exposto via `PoloniusAnalysisResult.is_location_sensitive()`. Construtores de diagnóstico consultam isso ao explicar uma rejeição de empréstimo — quando `false`, a mensagem pode sugerir habilitar a análise sensível à localização como correção; quando `true`, a rejeição é estrutural. |
| `check_moves`          | `true`  | Exposto via `PoloniusAnalysisResult.check_moves_enabled()`. Consumidores posteriores que envolvem o analisador com integração a `MoveTracker` verificam essa flag antes de consultar o rastreador — `false` suprime a classe de erro de movimentação da superfície de diagnósticos. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Campo                    | Padrão  | O que controla                                         |
|--------------------------|---------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | Análise de escape entre funções. Desativar recai para resultados conservadores por função. |
| `max_iterations`         | `100`   | Limite superior para o laço de ponto fixo interprocedural. |

### `AbstractionConfig` (abstração de predicados sensível ao caminho) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Campo                  | Padrão  | O que controla                                         |
|------------------------|---------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | Limita o nível de abstração solicitado por `abstract_predicate`. Maior → mais agressivo (menos preciso). |
| `path_threshold`       | `50`    | `merge_similar_paths` ignora o trabalho quando a contagem de caminhos está abaixo disso. |
| Controle de equivalência SMT | `true`  | Habilita a verificação de equivalência de predicados apoiada por SMT. Quando `false`, o mesclador retorna a resposta conservadora «não provadamente equivalente» sem invocar a camada SMT (o contador de estatísticas ainda é incrementado). |
| `use_subsumption`      | `true`  | Controla simetricamente as verificações de subsunção de predicados apoiadas por SMT. Exposto via `subsumption_enabled()`. |
| `use_widening`         | `true`  | Chave mestra sobre `abstract_level3`. Quando `false`, o nível 3 recai para o nível 2 (sem alargamento / *widening*) — preserva a precisão ao custo de convergência mais lenta em laços profundamente aninhados. Exposto via `widening_enabled()`. |
| `widening_threshold`   | `3`     | Quando o alargamento está habilitado: alarga após essa quantidade de iterações no mesmo hash de predicado. |
| `max_cache_size`       | `10000` | Limita os caches de abstração / equivalência / subsunção para conter o crescimento de memória em execuções longas. |
| `incremental_merging`  | `true`  | Exposto via `incremental_merging_enabled()`. Enumeradores externos que produzem listas de caminhos consultam isso para decidir se devem incorporar caminhos no mesclador à medida que são produzidos (incremental) ou acumular a lista completa e mesclar uma vez ao final. |

### `PromotionConfig` {#promotionconfig}

| Campo                  | Padrão  | O que controla                                         |
|------------------------|---------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | Chave mestra. Quando `false`, toda referência recai para `KeepManagedConservative` independentemente da análise. |
| `extra_conservative`   | `false` | Adiciona as verificações de segurança de travessia de `async`/`await` + caminho de exceção ao veredicto de promoção. `aggressive()` a limpa; `conservative()` a define. |
| `allow_heap_promotion` | `false` | Quando `false` (padrão), uma referência com `is_stack_allocated == false` recai para `KeepManagedConservative` mesmo quando a análise de dominância + escape aprova. O padrão seguro — promoções enraizadas no heap precisam de análise de vivacidade adicional que o analisador não produziu para aquela referência. `PromotionConfig::aggressive()` muda para `true`. |
| `confidence_threshold` | `0.95`  | Limiar de confiança informativo registrado na configuração de promoção. |

Construtores de conveniência:

| Construtor       | Efeito |
|------------------|--------|
| `default()`      | Habilitado com o padrão seguro de heap (sem promoção de heap). |
| `aggressive()`   | Habilitado, permite promoção de heap, limiar de confiança menor (0,80). |
| `conservative()` | Habilitado com `extra_conservative` definido e um limiar de confiança rigoroso (0,99). |
| `disabled()`     | Chave mestra desligada — toda referência permanece gerenciada. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Campo                | Padrão          | O que controla                                        |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Passe de detecção de condições de corrida. `false` retorna uma lista vazia de avisos de corrida de dados. |
| `detect_deadlocks`   | `true`          | Detecção de ciclos de bloqueio (*deadlocks*). `false` retorna uma lista vazia de avisos de deadlock. |
| `check_thread_safety`| `true`          | Varredura da superfície `Send`/`Sync`. |
| `min_confidence`     | `0.5`           | Filtra todo aviso cuja `confidence` esteja abaixo do limiar. |
| `max_accesses`       | `0` (ilimitado) | Limita a lista de acessos à memória do analisador. Uma vez atingido o limite, `extract_accesses` retorna antecipadamente. |

### `EnhancedContextConfig` (análise sensível ao contexto) {#enhancedcontextconfig-context-sensitive-analysis}

| Campo             | Padrão  | O que controla                                      |
|-------------------|---------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | Exposto via `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Análises posteriores que mantêm estado por fluxo consultam isso para decidir se devem instalar ou ignorar o mapa de estado de fluxo. |
| `adaptive_depth`  | `false` | Quando `true`, `with_config` instala um `AdaptiveDepthPolicy::new(default_depth, max_depth)` para que o slot dependente entre em ação. Exposto via `adaptive_depth_enabled()`. |
| `compression`     | `false` | Quando `true`, `with_config` instala um novo `ContextCompressor` se nenhum estiver definido; compressores personalizados preexistentes são preservados. Exposto via `compression_enabled()`. |
| `default_depth`   | `3`     | Profundidade padrão de análise usada quando `adaptive_depth == false`. Exposto via `default_depth()`. |
| `max_depth`       | `10`    | Limite superior rígido na profundidade de contexto (verificação de segurança). Exposto via `max_depth()`. |

O construtor de conveniência `EnhancedContextConfig::all_enabled()`
alterna os três booleanos para `true` e mantém os padrões de
profundidade (`3` / `10`). Chamar
`with_config(EnhancedContextConfig::all_enabled())` em um novo
`ContextSensitiveAnalyzer::new()` produz o mesmo formato efetivo do
construtor `with_all_enhancements()` — `depth_policy` + compressor são
instalados automaticamente.

### `ParallelConfig` (análise paralela sensível ao contexto) {#parallelconfig-context-sensitive-parallel-analysis}

| Campo            | Padrão | O que controla                                         |
|------------------|--------|--------------------------------------------------------|
| `threshold`      | `10`   | `should_parallelize` retorna `true` apenas quando o tamanho da entrada atinge este valor. Abaixo do limiar, `analyze_parallel` executa sequencialmente. |
| `max_threads`    | `0` (padrão do rayon) | Quando `> 0`, `analyze_parallel` instala um `rayon::ThreadPool` dedicado limitado a essa quantidade de trabalhadores durante a chamada. Falhas na construção do pool recaem para o pool global. |
| `work_stealing`  | `true` | Postura documentada. O escalonador subjacente do Rayon sempre faz roubo de trabalho (*work-stealing*); o acessor `work_stealing_enabled()` existe para diagnósticos que expõem a postura declarada. |

### `ValueTrackingConfig` (rastreamento de valores concretos para refinamento de escape) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Campo                          | Padrão  | O que controla                                     |
|--------------------------------|---------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | Escritas de valores concretos em `propagate_constant`, o caminho rápido de constante dentro de `propagate_binop` e o caminho de mesclagem para concreto em `propagate_phi`. Quando `false`, nenhum estado concreto é registrado; a dobragem de constantes posterior não vê nada. |
| `enable_range_analysis`        | `true`  | Ramo de refinamento de intervalos dentro de `propagate_binop`. Quando `false`, o cálculo de intervalos é ignorado por completo. |
| `enable_symbolic_execution`    | `true`  | Escritas de espelho simbólico em `propagate_constant`, `propagate_binop` e `propagate_phi`. Quando `false`, nenhum `SymbolicValue` é construído. |
| `max_iterations`               | `100`   | Limite de iterações da lista de trabalho em `track_concrete_values_with_config`. Limita o custo da análise em CFGs patológicos; uma vez excedido, a propagação para com quaisquer estados de bloco registrados até o momento (resultado parcial de melhor esforço). |

As três opções de domínio são independentes — optar por não usar o
rastreamento de constantes mantém o rastreamento simbólico e de
intervalos ativos (e vice-versa) para que chamadores possam construir
um perfil preciso de custo / precisão por análise. A configuração é
passada ao construir um `ValuePropagator` ou ao conduzir o analisador
de escape aprimorado; ambos respeitam o mesmo formato de
`ValueTrackingConfig` e propagam as opções uniformemente por sua lista
de trabalho.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Campo                  | Padrão      | O que controla                                      |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Nome do arquivo de origem do trecho usado nos diagnósticos renderizados. |
| `include_tier_reasons` | `true`      | Anexa o motivo do Nível 0 (tipo de escape, estado de dominância, etc.) como uma nota. |
| `confidence_threshold` | `0.7`       | Suprime avisos cuja confiança esteja abaixo do limiar. |
| `include_help`         | `true`      | Anexa a sugestão canônica de correção. |
| `include_doc_urls`     | `true`      | Anexa a URL `verum-lang.org/errors/<code>`. |

### Testes de integração interna (prova de efeito) {#wire-up-tests-proof-of-effect}

Cada opção listada acima possui um teste unitário correspondente dentro
de seu módulo analisador que afirma o efeito documentado do campo:

| Módulo                 | Testes de verificação                                            |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (tabela-verdade de 8 células sobre os três booleanos) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (tabela-verdade de 4 células sobre os dois booleanos) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (tabela-verdade de 16 células sobre os quatro booleanos, em `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Execute o inventário localmente com:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Veja também {#see-also}

- **[Stdlib → mem](/pt-br/docs/stdlib/mem)** — API voltada ao usuário.
- **[Linguagem → CBGR](/pt-br/docs/language/cbgr)** — modelo do programador.
- **[Níveis de execução](/pt-br/docs/architecture/runtime-tiers)** — CBGR entre
  interpretador / AOT.
